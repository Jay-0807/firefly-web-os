import { NextRequest } from 'next/server';
import { z } from 'zod';
import { and, eq, inArray } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import {
  agents,
  agentSkills,
  employees,
  skills,
  departments,
  departmentMembers,
  organizations,
} from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';
import {
  generatePromptsForEmployees,
  type EmployeeForPromptGen,
} from '@/lib/ai/prompt-generator';

/**
 * POST /api/agents/match-prompts — LLM-generated personalized system prompts.
 *
 * Contract: api.md §5.5.
 *
 * Returns RECOMMENDATIONS only. Does NOT write to agents.system_prompt — the
 * user must review/edit/confirm in PromptInitDialog (ui.md §6.11), then call
 * /api/agents/prompts/batch-update to persist.
 *
 * Why split match → batch-update (mirrors match-skills + batch-assign):
 *   1. The user product requirement is HITL: the user must be able to read +
 *      edit each prompt before it lands in the DB.
 *   2. LLM occasionally over-generalizes ("you are a helpful assistant…");
 *      a textarea preview lets the human catch and fix that.
 *   3. Decoupling the read (match) and write (batch-update) lets retries on
 *      either side happen independently.
 */

const Body = z.object({
  employeeIds: z.array(z.string().uuid()).optional(),
});

export async function POST(req: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  if (!['owner', 'admin', 'manager'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only owners/admins/managers can run prompt initialization');
  }

  let body: z.infer<typeof Body>;
  try {
    const json = await req.json().catch(() => ({}));
    const parsed = Body.safeParse(json);
    if (!parsed.success) {
      return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');
    }
    body = parsed.data;
  } catch {
    body = {};
  }

  // -------------------------------------------------------------------------
  // Pull employees + agents + bound skills + dept + org name.
  // -------------------------------------------------------------------------
  const empConditions = [eq(employees.orgId, session.orgId), eq(employees.status, 'active')];
  if (body.employeeIds && body.employeeIds.length > 0) {
    empConditions.push(inArray(employees.id, body.employeeIds));
  }

  const empRows = await db
    .select({
      id: employees.id,
      name: employees.name,
      title: employees.title,
      role: employees.role,
    })
    .from(employees)
    .where(and(...empConditions));

  if (empRows.length === 0) {
    return apiOk({ generations: [], orgName: '' }, { warning: 'no_employees' });
  }

  const memberRows = await db
    .select({
      employeeId: departmentMembers.employeeId,
      departmentName: departments.name,
    })
    .from(departmentMembers)
    .innerJoin(departments, eq(departments.id, departmentMembers.departmentId))
    .where(inArray(departmentMembers.employeeId, empRows.map((e) => e.id)));
  const deptByEmp = new Map(memberRows.map((m) => [m.employeeId, m.departmentName]));

  const agentRows = await db
    .select({
      agentId: agents.id,
      agentName: agents.name,
      ownerEmployeeId: agents.ownerEmployeeId,
      currentSystemPrompt: agents.systemPrompt,
    })
    .from(agents)
    .where(
      and(eq(agents.orgId, session.orgId), inArray(agents.ownerEmployeeId, empRows.map((e) => e.id)))
    );
  const agentByEmp = new Map(agentRows.map((a) => [a.ownerEmployeeId, a]));

  // Bound-skill names per agent (used as LLM context for richer prompts).
  const skillBindings = agentRows.length
    ? await db
        .select({
          agentId: agentSkills.agentId,
          skillName: skills.name,
          skillDescription: skills.description,
        })
        .from(agentSkills)
        .innerJoin(skills, eq(skills.id, agentSkills.skillId))
        .where(
          and(
            inArray(
              agentSkills.agentId,
              agentRows.map((a) => a.agentId)
            ),
            eq(agentSkills.enabled, true)
          )
        )
    : [];
  const skillsByAgent = new Map<string, Array<{ name: string; description: string | null }>>();
  for (const row of skillBindings) {
    const list = skillsByAgent.get(row.agentId) ?? [];
    list.push({ name: row.skillName, description: row.skillDescription });
    skillsByAgent.set(row.agentId, list);
  }

  const [orgRow] = await db
    .select({ name: organizations.name })
    .from(organizations)
    .where(eq(organizations.id, session.orgId))
    .limit(1);
  const orgName = orgRow?.name ?? 'the organization';

  // -------------------------------------------------------------------------
  // Build the matcher input. Skip employees that have no agent (shouldn't
  // happen in practice — org/save creates one per employee — but defend).
  // -------------------------------------------------------------------------
  const empForGen: EmployeeForPromptGen[] = [];
  for (const e of empRows) {
    const agentInfo = agentByEmp.get(e.id);
    if (!agentInfo) continue;
    empForGen.push({
      id: e.id,
      name: e.name,
      title: e.title ?? '',
      role: e.role,
      departmentName: deptByEmp.get(e.id) ?? null,
      agentId: agentInfo.agentId,
      agentName: agentInfo.agentName,
      skills: skillsByAgent.get(agentInfo.agentId) ?? [],
    });
  }

  if (empForGen.length === 0) {
    return apiOk({ generations: [], orgName }, { warning: 'no_agents' });
  }

  // -------------------------------------------------------------------------
  // Call the generator. Errors propagate as INTERNAL_ERROR.
  // -------------------------------------------------------------------------
  let result;
  try {
    result = await generatePromptsForEmployees({
      employees: empForGen,
      organization: { name: orgName },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return apiError('INTERNAL_ERROR', `Prompt generation failed: ${msg}`);
  }

  // -------------------------------------------------------------------------
  // Merge generator output with current systemPrompt (so client can show diff
  // / allow "restore to recommended" later).
  // -------------------------------------------------------------------------
  const genByEmp = new Map(result.generations.map((g) => [g.employeeId, g]));
  const out = empForGen.map((e) => {
    const g = genByEmp.get(e.id);
    const agentInfo = agentByEmp.get(e.id)!;
    return {
      employeeId: e.id,
      employeeName: e.name,
      employeeTitle: e.title,
      agentId: e.agentId,
      currentSystemPrompt: agentInfo.currentSystemPrompt ?? null,
      recommendedSystemPrompt: g?.systemPrompt ?? '',
      reasoning: g?.reasoning ?? '',
    };
  });

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'agent.prompt.match.run',
    resource: 'organization',
    resourceId: session.orgId,
    payload: {
      employeeCount: empForGen.length,
      generationsReturned: result.generations.length,
      avgPromptChars:
        result.generations.length > 0
          ? Math.round(
              result.generations.reduce((s, g) => s + g.systemPrompt.length, 0) /
                result.generations.length
            )
          : 0,
    },
  });

  return apiOk({ generations: out, orgName });
}
