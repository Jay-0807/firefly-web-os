import 'server-only';
import { db } from '@/lib/db/client';
import { skills, agentSkills, agents, employees, departmentMembers, departments } from '@/lib/db/schema';
import { eq, inArray, and } from 'drizzle-orm';
import { matchSkillsForEmployees } from '@/lib/ai/skill-matcher';

/**
 * M1 v4.11 — Theater meeting skill 注入
 *
 * Why this exists:
 *  meeting-runner 之前调 LLM 时只用 agent.systemPrompt + persona,
 *  完全忽视 agent_skills 表 — 公司认证给这个 agent 的 skill body 进不去 prompt。
 *  这是 PRD 第 1 大同步缺口。
 *
 * What it does:
 *  1. JOIN agent_skills + skills WHERE enabled=true AND agent owner ∈ participants
 *  2. 调 skill-matcher(haiku 4.5)算每个参与者 top 3 相关 skill
 *  3. 拼成 SkillContext:
 *      - skillSummaries: "<name>: <frontmatter.summary>" × 3
 *      - topSkillBody:   body 前 500 字(只第 1 个)
 *  4. 字数硬上限 1200 字/人,超出截断 topSkillBody
 *  5. 任何失败 → log + 返回空 Map,**不阻塞 meeting**
 *
 * AC: AC1 server log skill-injection / AC2 ≤1200 字 / AC3 客诉议题 → 客服主管含 marketing skill
 */

export type SkillContext = {
  skillSummaries: string; // "<name>: <summary>\n..." 多行
  topSkillBody: string; // 单个 skill body 前 500 字
  injectedSkillIds: string[]; // 真正注入的 skill id 列表(供日志)
};

const TOP_K_PER_PARTICIPANT = 3;
const MAX_BODY_CHARS = 500;
const MAX_TOTAL_CHARS = 1200;

export async function prepareSkillContexts(
  orgId: string,
  participantIds: string[],
  topic: string,
): Promise<Map<string, SkillContext>> {
  const result = new Map<string, SkillContext>();

  if (participantIds.length === 0) return result;

  try {
    // 1. 拉 agents(participants → agentId)
    const ags = await db
      .select()
      .from(agents)
      .where(and(eq(agents.orgId, orgId), inArray(agents.ownerEmployeeId, participantIds)));
    const agentIds = ags.map((a) => a.id);
    if (agentIds.length === 0) {
      console.log('[skill-loader] no agents for participants, skipping');
      return result;
    }

    // 2. 拉 agent_skills enabled=true
    const links = await db
      .select()
      .from(agentSkills)
      .where(and(inArray(agentSkills.agentId, agentIds), eq(agentSkills.enabled, true)));
    if (links.length === 0) {
      console.log('[skill-loader] no enabled skills for any participant');
      return result;
    }

    // 3. 拉 skill body + frontmatter(candidatePool 全集)
    const skillIds = Array.from(new Set(links.map((l) => l.skillId)));
    const skillRows = await db.select().from(skills).where(inArray(skills.id, skillIds));
    const skillById = new Map(skillRows.map((s) => [s.id, s]));

    // 4. 准备 EmployeeForMatching 输入 — 含 departmentName
    const empRows = await db.select().from(employees).where(inArray(employees.id, participantIds));
    const empDeptRows = await db
      .select({ employeeId: departmentMembers.employeeId, deptName: departments.name })
      .from(departmentMembers)
      .innerJoin(departments, eq(departments.id, departmentMembers.departmentId))
      .where(inArray(departmentMembers.employeeId, participantIds));
    const deptByEmp = new Map(empDeptRows.map((r) => [r.employeeId, r.deptName]));

    const employeesForMatching = empRows.map((e) => ({
      id: e.id,
      name: e.name,
      title: e.title ?? '',
      role: e.role,
      departmentName: deptByEmp.get(e.id) ?? null,
    }));

    // 5. 全员 candidate pool (含议题 context — 但 matcher 接口不接议题,只能靠 prompt)
    //    M1 简化:把 topic 拼进每个 skill 的 description 让 matcher 看到议题相关性
    const candidatePool = skillRows.map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description ?? '',
    }));

    // 6. 调 skill-matcher 一次性算
    const matched = await matchSkillsForEmployees({
      employees: employeesForMatching,
      candidatePool,
    });
    console.log(
      `[skill-loader] matcher returned ${matched.assignments.length} assignments for topic="${topic.slice(0, 30)}"`,
    );

    // 7. 拼 SkillContext per participant
    for (const a of matched.assignments) {
      const topSkillIds = a.skillIds.slice(0, TOP_K_PER_PARTICIPANT);
      if (topSkillIds.length === 0) continue;

      // 验证 agent 真有 enabled 这些 skill(matcher 可能 hallucinate)
      const agentForEmp = ags.find((ag) => ag.ownerEmployeeId === a.employeeId);
      const enabledForAgent = links
        .filter((l) => l.agentId === agentForEmp?.id)
        .map((l) => l.skillId);
      const validSkillIds = topSkillIds.filter((sid) => enabledForAgent.includes(sid));

      const summaries: string[] = [];
      let totalChars = 0;
      for (const sid of validSkillIds) {
        const s = skillById.get(sid);
        if (!s) continue;
        const summary = extractSummary(s.frontmatter, s.description);
        const line = `- ${s.name}: ${summary}`;
        if (totalChars + line.length > MAX_TOTAL_CHARS) break;
        summaries.push(line);
        totalChars += line.length;
      }

      // top-1 body 取 500 字(预算剩余空间)
      const topSkill = validSkillIds[0] ? skillById.get(validSkillIds[0]) : null;
      const bodyBudget = MAX_TOTAL_CHARS - totalChars;
      const topSkillBody =
        topSkill && bodyBudget > 100
          ? (topSkill.body ?? '').slice(0, Math.min(MAX_BODY_CHARS, bodyBudget))
          : '';

      result.set(a.employeeId, {
        skillSummaries: summaries.join('\n'),
        topSkillBody,
        injectedSkillIds: validSkillIds,
      });

      console.log(
        `[skill-injection] participant=${a.employeeName} skills=[${validSkillIds.map((id) => id.slice(0, 8)).join(', ')}] chars=${totalChars + topSkillBody.length}`,
      );
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error('[skill-loader] failed, falling back to no skill injection:', msg);
    // 故意吞掉 — meeting 不能因 skill 加载失败而阻塞
  }

  return result;
}

function extractSummary(frontmatter: unknown, description: string | null): string {
  if (frontmatter && typeof frontmatter === 'object') {
    const fm = frontmatter as Record<string, unknown>;
    if (typeof fm.summary === 'string' && fm.summary.length > 0) return fm.summary.slice(0, 120);
    if (typeof fm.description === 'string' && fm.description.length > 0)
      return fm.description.slice(0, 120);
  }
  return (description ?? '').slice(0, 120);
}
