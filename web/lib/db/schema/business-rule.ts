import { pgTable, text, timestamp, uuid, jsonb, integer, real, index } from 'drizzle-orm/pg-core';
import { organizations, employees } from './org';

/**
 * business_rules — 业务规则表（ADR-006，西鸣 PlanA V1 + 增量 ②③ 落地）
 *
 * 设计原则（r4 第 1 维 "业务规则显性化"）：
 * - 所有 Agent / Skill 用到的阈值 / 维度 / 评估标准 → 进 DB（不写在 .ts 代码里）
 * - Skill body markdown 引用规则（如 "参见 business_rules WHERE rule_type='anomaly'"）
 * - runtime Skill 调用前 fetch 规则注入 prompt context → 热更新（改 DB 立即生效，不需 deploy）
 *
 * rule_type 枚举（V1 + 增量 ②③ 已知）：
 * - 'field-spec'             — 字段口径（CONFIRM-01）
 * - 'completeness-policy'    — 数据完整性策略（增量 ③ field-completeness Skill）
 * - 'anomaly'                — 异常识别（CONFIRM-05）
 * - 'causation'              — 归因 6 维（CONFIRM-06）
 * - 'market-competence'      — 营销策略竞争力 5 维（CONFIRM-07）
 * - 'market-insight'         — 市场洞察判定（增量 ② market-insight Skill）
 * - 'viral-creative-migrate' — 爆款可迁移性（增量 ② viral-creative Skill）
 * - 'work-order-routing'     — 工单路由（增量 ③ work-order Skill）
 * - 'sla-policy'             — SLA 配置（增量 ③）
 * - 'force-human-keyword'    — 强制人工触发关键词（MF-01）
 *
 * scope:
 * - 'global'  → 整个 org 通用（默认）
 * - 'task'    → 单个 task 实例覆盖（scope_task_id 填 task.id）
 *
 * 版本管理（同 skillVersions 模式）：
 * - 不直接 update — 创建新 row 时 set 上一版 enabled_to = now()
 * - 历史记录全保留，回滚 = 重新 enable 旧版本
 */
export const businessRules = pgTable(
  'business_rules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orgId: uuid('org_id').references(() => organizations.id, { onDelete: 'cascade' }).notNull(),
    /** 规则类型，见上面 rule_type 枚举注释 */
    ruleType: text('rule_type').notNull(),
    /** 规则名（人类可读），如 "ROI 环比下降异常阈值" */
    name: text('name').notNull(),
    /** 全局 or 单任务覆盖 */
    scope: text('scope', { enum: ['global', 'task'] }).default('global').notNull(),
    /** scope='task' 时填，scope='global' 时为 null */
    scopeTaskId: uuid('scope_task_id'),
    /**
     * 规则主体（jsonb），结构由 ruleType 决定。例：
     * - rule_type='anomaly': { metric: 'roi', op: '<', value: -0.2, period: 'wow' }
     * - rule_type='causation': { dimension: 'data-spec', sub_factors: [...] }
     * - rule_type='market-competence': { dimension: 'audience', criteria: [...] }
     */
    threshold: jsonb('threshold'),
    /** 规则来源标注（r4 第 3 维），如 "CONFIRM-05 业务方校准" / "PDF V2.2 §5.3" */
    source: text('source'),
    /** 可选数值边界（用于 UI slider 等） */
    min: real('min'),
    max: real('max'),
    /** 规则版本（同 ruleType + scope 内自增） */
    version: integer('version').default(1).notNull(),
    /** 启用区间 - enabledFrom 必填，enabledTo 为 null 表示当前生效 */
    enabledFrom: timestamp('enabled_from').defaultNow().notNull(),
    enabledTo: timestamp('enabled_to'),
    /** 谁创建（业务方修改阈值时记录） */
    createdBy: uuid('created_by').references(() => employees.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    /** 按 orgId + ruleType 拉某类规则（runtime Skill 调用前最常用 query） */
    orgTypeIdx: index('business_rules_org_type_idx').on(t.orgId, t.ruleType),
    /** 按 enabledFrom 时间序拉历史（业务方查阅 / 回滚用） */
    enabledIdx: index('business_rules_enabled_idx').on(t.orgId, t.ruleType, t.enabledFrom.desc()),
  })
);
