/* eslint-disable no-console */
/**
 * 西鸣 PlanA V1 Skill 注入脚本（W1 D0 任务 + 增量 ②③ - W2-W7）
 *
 * 跑法：`pnpm tsx web/scripts/seed-ximing-skills.ts` (在 web/ 目录)
 *
 * 注入：
 * - 8 个 Skill（V1 范围）→ skills 表 source='company', orgId=西鸣
 *   - 运营 Agent 内嵌 3 P0：daily-review / anomaly-detection / attribution
 *   - 营销总监 Agent 内嵌 3 P0：marketing-competitiveness / market-insight / viral-creative-analysis
 *   - AI 中控 Agent 内嵌 2 L1：field-completeness-check / work-order-generate
 * - agentSkills 关系：8 行 m:n
 *
 * Skill body 来自 vault：
 *   iteration-vault/skill-body-templates/{slug}.md
 *
 * 幂等：用 (orgId, source, name) 检查存在性，存在则跳过（如要更新走 supersedeSkill 走 skillVersions 表）
 *
 * 依赖前置：先跑 seed-ximing-org.ts（创建 org + 3 agents）
 */

import 'dotenv/config';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import { and, eq } from 'drizzle-orm';
import fs from 'node:fs';
import path from 'node:path';
import * as schema from '../lib/db/schema';

const { organizations, employees, agents, skills, agentSkills } = schema;

const ORG_SLUG = 'ximing-media-2026';

// Skill body 模板目录（由 ➁ Agent D 写入 vault）
// 注意：seed 脚本是 build-time / one-time，跑完后 body 进 DB，runtime 不依赖 vault 路径
const SKILL_BODY_DIR = path.resolve(
  __dirname,
  '../../iteration-vault/skill-body-templates'
);

type SkillDef = {
  slug: string; // Skill 表里的 name 字段
  description: string;
  agentOwnerTitle: '运营' | '营销总监' | 'AI 中控负责人';
  ruleType: string; // business_rules 表 ruleType（Skill body 中引用）
  difficulty: 'L1' | 'L2' | 'L3' | 'L4' | 'L5';
  priority: 'P0' | 'P1' | 'P2';
};

const SKILLS_TO_SEED: SkillDef[] = [
  // 运营 Agent 3 P0 Skill
  {
    slug: 'daily-review',
    description: '每日抖音/飞书日复盘 — 对照 30 天基线提取关键指标偏离',
    agentOwnerTitle: '运营',
    ruleType: 'field-spec',
    difficulty: 'L3',
    priority: 'P0',
  },
  {
    slug: 'anomaly-detection',
    description: '异常识别 — 应用 R-ANO-01..05 规则识别 GMV/ROI/CTR/进房率异常',
    agentOwnerTitle: '运营',
    ruleType: 'anomaly',
    difficulty: 'L2',
    priority: 'P0',
  },
  {
    slug: 'attribution',
    description: '异常初步归因 — 6 维分析（数据口径/动作/流量/内容/货品/营销）',
    agentOwnerTitle: '运营',
    ruleType: 'causation',
    difficulty: 'L3',
    priority: 'P0',
  },

  // 营销总监 Agent 3 P0 Skill（原 V1 1 个 + 增量 ② 2 个）
  {
    slug: 'marketing-competitiveness',
    description: '营销策略竞争力评估 — 5 维（卖点/人群/价格/表达/场景）综合判断',
    agentOwnerTitle: '营销总监',
    ruleType: 'market-competence',
    difficulty: 'L4',
    priority: 'P0',
  },
  {
    slug: 'market-insight',
    description: '市场洞察 + 人群分析（增量 ② · 2026-05-24）— 搜索词/评论/客服/竞对 4 数据源',
    agentOwnerTitle: '营销总监',
    ruleType: 'market-insight',
    difficulty: 'L4',
    priority: 'P0',
  },
  {
    slug: 'viral-creative-analysis',
    description: '全网爆量素材分析（增量 ② · 半自动版）— 业务方人填 4 标签 + AI 整理可迁移性',
    agentOwnerTitle: '营销总监',
    ruleType: 'viral-creative-migrate',
    difficulty: 'L5',
    priority: 'P0',
  },

  // AI 中控 Agent 2 L1 Skill（增量 ③）
  {
    slug: 'field-completeness-check',
    description: '字段完整性检查（增量 ③ · 2026-05-24）— 每日 08:50 cron + 缺字段拦截运营 Agent',
    agentOwnerTitle: 'AI 中控负责人',
    ruleType: 'completeness-policy',
    difficulty: 'L1',
    priority: 'P1',
  },
  {
    slug: 'work-order-generate',
    description: '工单自动生成（增量 ③ · 2026-05-24）— 异常分类 + 责任部门路由 + 飞书通知',
    agentOwnerTitle: 'AI 中控负责人',
    ruleType: 'work-order-routing',
    difficulty: 'L1',
    priority: 'P2',
  },
];

function loadSkillBody(slug: string): string {
  const p = path.join(SKILL_BODY_DIR, `${slug}.md`);
  if (!fs.existsSync(p)) {
    throw new Error(
      `Skill body markdown not found: ${p}\n` +
        `跑此脚本前 ➁ Agent D 必须先把 8 份模板写到 ${SKILL_BODY_DIR}/`
    );
  }
  return fs.readFileSync(p, 'utf-8');
}

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is required');
    process.exit(1);
  }

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool, { schema });

  // ───── 1. 找西鸣 org ─────
  const [org] = await db.select().from(organizations).where(eq(organizations.slug, ORG_SLUG));
  if (!org) {
    throw new Error(`org slug="${ORG_SLUG}" 不存在，先跑 seed-ximing-org.ts`);
  }
  console.log(`[ok] 西鸣 org id=${org.id.slice(0, 8)}...`);

  // ───── 2. 找 3 个 Agent（按 owner.title 反查 agent）─────
  const allEmps = await db.select().from(employees).where(eq(employees.orgId, org.id));
  const empByTitle = new Map(allEmps.map((e) => [e.title, e]));

  const allAgents = await db.select().from(agents).where(eq(agents.orgId, org.id));
  const agentByOwnerTitle = new Map<string, (typeof allAgents)[number]>();
  for (const a of allAgents) {
    const owner = allEmps.find((e) => e.id === a.ownerEmployeeId);
    if (owner?.title) agentByOwnerTitle.set(owner.title, a);
  }

  if (!agentByOwnerTitle.get('运营') || !agentByOwnerTitle.get('营销总监') || !agentByOwnerTitle.get('AI 中控负责人')) {
    throw new Error('缺少 3 个 V1 Agent，先跑 seed-ximing-org.ts');
  }

  // ───── 3. 注入 8 个 Skill + agentSkills m:n ─────
  for (const def of SKILLS_TO_SEED) {
    const existing = await db
      .select()
      .from(skills)
      .where(and(eq(skills.orgId, org.id), eq(skills.source, 'company'), eq(skills.name, def.slug)));

    let skillRow;
    if (existing[0]) {
      skillRow = existing[0];
      console.log(`[skip] skill "${def.slug}" 已存在`);
    } else {
      const body = loadSkillBody(def.slug);
      [skillRow] = await db
        .insert(skills)
        .values({
          orgId: org.id,
          source: 'company',
          name: def.slug,
          description: def.description,
          frontmatter: {
            name: def.slug,
            description: def.description,
            version: 1,
            ruleType: def.ruleType,
            difficulty: def.difficulty,
            priority: def.priority,
            agentOwnerTitle: def.agentOwnerTitle,
            // Skill body 通过 business_rules 表注入业务规则（ADR-006）
            // runtime 调用前 fetch business_rules WHERE rule_type=ruleType + format 进 prompt
          },
          body,
        })
        .returning();
      console.log(`[ok] skill "${def.slug}" (${def.difficulty} ${def.priority})`);
    }

    // agentSkills m:n
    const agent = agentByOwnerTitle.get(def.agentOwnerTitle);
    if (!agent) {
      console.warn(`[warn] agent owner title "${def.agentOwnerTitle}" not found, skip agentSkills`);
      continue;
    }
    await db
      .insert(agentSkills)
      .values({ agentId: agent.id, skillId: skillRow.id, enabled: true })
      .onConflictDoNothing();
  }

  await pool.end();

  console.log(`\n✓ 西鸣 Skill seed 完成（${SKILLS_TO_SEED.length} Skill + 8 agentSkills 关系）`);
  console.log(`  下一步：`);
  console.log(`    1. 跑 business_rules seed 脚本（待 W1 D0 写）→ 业务方填阈值`);
  console.log(`    2. drizzle-kit generate → 生成 business_rules + 任何 schema 改动 migration`);
  console.log(`    3. 启动 Inngest cron （field-completeness-check 每日 08:50）→ W7 实施时配置`);
}

main().catch((err) => {
  console.error('[fatal]', err);
  process.exit(1);
});
