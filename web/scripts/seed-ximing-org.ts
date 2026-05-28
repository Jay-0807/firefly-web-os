/* eslint-disable no-console */
/**
 * 西鸣科技新媒体中心 org 注入脚本（W1 D0 任务）
 *
 * 跑法：`pnpm tsx web/scripts/seed-ximing-org.ts` (在 web/ 目录)
 *
 * 注入：
 * - 1 org: 西鸣科技新媒体中心
 * - 5 departments: 新媒体中心 / 内容营销中心 / 直播中心 / 供应链管理中心 / Agent 监管中心
 * - 5 employees: 5 角色（按 ADR-001 映射 firefly system role + employee.title 双层）
 * - 3 agents: 运营 Agent / 营销总监 Agent / AI 中控 Agent (V1 范围)
 *   - 各自 representationBoundary 按 r4 第 2 维"人工保留点"配置
 *
 * 跑完后下一步：seed-ximing-skills.ts 注入 6 P0 Skill + 2 L1 Skill
 *
 * 幂等：如果同 slug 的 org 已存在，跳过（按 slug 唯一约束）
 */

import 'dotenv/config';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import { eq } from 'drizzle-orm';
import * as schema from '../lib/db/schema';
import { DEFAULT_AGENT_MODEL } from '../lib/ai/models';

const { organizations, employees, departments, departmentMembers, agents } = schema;

const ORG_SLUG = 'ximing-media-2026';
const ORG_NAME = '西鸣科技新媒体中心';

type RepresentationBoundary = {
  canDo: string[];
  requiresApproval: string[];
  forbidden: string[];
};

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is required');
    process.exit(1);
  }

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool, { schema });

  // ───── 1. Org（幂等）─────
  let org = (await db.select().from(organizations).where(eq(organizations.slug, ORG_SLUG)))[0];
  if (org) {
    console.log(`[skip] org "${ORG_NAME}" 已存在 (id=${org.id.slice(0, 8)}...)`);
  } else {
    [org] = await db.insert(organizations).values({ name: ORG_NAME, slug: ORG_SLUG }).returning();
    console.log(`[ok] org "${ORG_NAME}" id=${org.id.slice(0, 8)}...`);
  }

  // ───── 2. Departments ─────
  // PDF V2.2 §4.1 8 个岗位 Agent 分布在 4-5 个部门，V1 只用前 2 个，预建 5 个备 Phase 2
  const deptDefs = [
    { name: '新媒体中心', description: '运营/项目负责人 + 新媒体中心负责人' },
    { name: '内容营销中心', description: '营销总监 + 编导/素材负责人 + 达人/星图负责人' },
    { name: '直播中心', description: '直播间负责人（Phase 2）' },
    { name: '供应链管理中心', description: '供应链负责人（Phase 2 候选）' },
    { name: 'Agent 监管中心', description: 'AI 中控负责人' },
  ];
  type DepartmentRow = typeof departments.$inferSelect;
  const deptByName = new Map<string, DepartmentRow>();
  for (const def of deptDefs) {
    const existing = await db
      .select()
      .from(departments)
      .where(eq(departments.orgId, org.id));
    const found = existing.find((d) => d.name === def.name);
    if (found) {
      deptByName.set(def.name, found);
      continue;
    }
    const [dept] = await db
      .insert(departments)
      .values({ orgId: org.id, name: def.name, description: def.description })
      .returning();
    deptByName.set(def.name, dept);
    console.log(`[ok] dept "${def.name}"`);
  }

  // ───── 3. Employees（ADR-001 角色映射）─────
  // 5 角色，每个角色 1 个测试员工
  const roster = [
    {
      name: '陈 CEO',
      title: 'CEO',
      email: 'ceo@ximing.test',
      role: 'owner' as const,
      dept: null,
    },
    {
      name: '李营销',
      title: '营销总监',
      email: 'marketing-director@ximing.test',
      role: 'manager' as const,
      dept: '内容营销中心',
    },
    {
      name: '张媒体',
      title: '新媒体中心负责人',
      email: 'media-lead@ximing.test',
      role: 'manager' as const,
      dept: '新媒体中心',
    },
    {
      name: '王运营',
      title: '运营',
      email: 'ops@ximing.test',
      role: 'employee' as const, // 注意：运营 = employee，不能 review task
      dept: '新媒体中心',
    },
    {
      name: '周 AI 中控',
      title: 'AI 中控负责人',
      email: 'ai-control@ximing.test',
      role: 'admin' as const,
      dept: 'Agent 监管中心',
    },
  ];

  type EmployeeRow = typeof employees.$inferSelect;
  const createdEmployees = new Map<string, EmployeeRow>();
  for (const r of roster) {
    const existing = await db
      .select()
      .from(employees)
      .where(eq(employees.email, r.email));
    let emp: EmployeeRow;
    if (existing[0]) {
      emp = existing[0];
      console.log(`[skip] employee "${r.name}" 已存在`);
    } else {
      [emp] = await db
        .insert(employees)
        .values({
          orgId: org.id,
          name: r.name,
          email: r.email,
          title: r.title,
          role: r.role,
        })
        .returning();
      console.log(`[ok] employee "${r.name}" (${r.role} + title="${r.title}")`);
    }
    createdEmployees.set(r.title, emp);

    if (r.dept) {
      const deptRow = deptByName.get(r.dept);
      if (deptRow) {
        // 幂等 — 用 onConflictDoNothing
        await db
          .insert(departmentMembers)
          .values({
            departmentId: deptRow.id,
            employeeId: emp.id,
            role: r.role === 'manager' ? 'head' : 'member',
          })
          .onConflictDoNothing();
      }
    }
  }

  // ───── 4. Agents（V1 三个 Agent + representationBoundary）─────
  const ops = createdEmployees.get('运营');
  const md = createdEmployees.get('营销总监');
  const aiCtrl = createdEmployees.get('AI 中控负责人');
  if (!ops || !md || !aiCtrl) {
    throw new Error('expected 运营 / 营销总监 / AI 中控负责人 employees not found');
  }

  const opsBoundary: RepresentationBoundary = {
    // 运营 Agent：只整理 + 提建议 + handoff，绝不拍预算/价格/品类
    canDo: ['read_data', 'propose', 'inform', 'sync'],
    requiresApproval: ['handoff'],
    forbidden: ['adjust_budget', 'change_price', 'change_category', 'change_activity_cadence'],
  };

  const mdBoundary: RepresentationBoundary = {
    // 营销总监 Agent：可建议 + commit 营销方向，但不拍 4 类强制人工事项
    canDo: ['read_data', 'propose', 'inform', 'sync'],
    requiresApproval: ['request', 'commit', 'handoff'],
    forbidden: ['adjust_budget', 'change_price_mechanism', 'change_category', 'change_activity_cadence_major'],
  };

  const aiCtrlBoundary: RepresentationBoundary = {
    // AI 中控 Agent V1 轻量+版：只读 + 生成工单（不能直接 close 工单）
    canDo: ['read_data', 'propose'],
    requiresApproval: ['inform', 'sync'],
    forbidden: ['close_work_order_silently', 'modify_task_data', 'archive_audit_log'],
  };

  const agentDefs = [
    {
      ownerEmployeeId: ops.id,
      name: '运营 Agent',
      systemPrompt:
        '你是西鸣科技新媒体中心运营 AI 助手，每天 09:00 跑日复盘 → 异常识别 → 归因 → 营销判断请求 4 步闭环。涉及预算 / 价格 / 品类 / 活动节奏 → 不输出结论，传给营销总监 Agent。',
      representationBoundary: opsBoundary,
    },
    {
      ownerEmployeeId: md.id,
      name: '营销总监 Agent',
      systemPrompt:
        '你是西鸣科技内容营销中心营销总监 AI 助手，接收运营 Agent 的营销判断请求，并行跑 3 P0 Skill（market-insight + viral-creative + 营销策略竞争力评估）综合输出营销方向建议。涉及调品类 / 改人群 / 改价格机制 / 改活动节奏 → force-human chip 触发。',
      representationBoundary: mdBoundary,
    },
    {
      ownerEmployeeId: aiCtrl.id,
      name: 'AI 中控 Agent',
      systemPrompt:
        '你是西鸣 AI 中控负责人助手（V1 轻量+版），跑 4 件事：日志收集 + 案例存表 + 字段完整性检查 (每日 08:50 cron) + 工单生成（异常时）。仅观测 + 路由，不主动调整业务规则。',
      representationBoundary: aiCtrlBoundary,
    },
  ];

  for (const def of agentDefs) {
    const existing = await db
      .select()
      .from(agents)
      .where(eq(agents.ownerEmployeeId, def.ownerEmployeeId));
    if (existing[0]) {
      console.log(`[skip] agent "${def.name}" 已存在 (owner: ${def.ownerEmployeeId.slice(0, 8)}...)`);
      continue;
    }
    await db.insert(agents).values({
      orgId: org.id,
      ownerEmployeeId: def.ownerEmployeeId,
      name: def.name,
      model: DEFAULT_AGENT_MODEL, // ADR-007: 统一 sonnet-4.6
      systemPrompt: def.systemPrompt,
      status: 'active',
      representationBoundary: def.representationBoundary,
    });
    console.log(`[ok] agent "${def.name}"`);
  }

  await pool.end();
  console.log('\n✓ 西鸣 org seed 完成');
  console.log(`  org_id  = ${org.id}`);
  console.log(`  下一步：pnpm tsx web/scripts/seed-ximing-skills.ts`);
}

main().catch((err) => {
  console.error('[fatal]', err);
  process.exit(1);
});
