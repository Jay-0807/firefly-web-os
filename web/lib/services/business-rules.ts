/**
 * business-rules service — 运行时 fetch + CRUD + prompt 注入
 *
 * 设计原则（ADR-006 + r4 第 1 维）：
 * - 所有 Agent / Skill 调用前必须 fetch 最新规则（不缓存超过 60s）
 * - 业务方改阈值 → 改 DB → 下次 fetch 立即生效（热更新，不 deploy）
 * - fetchBusinessRules() 是 hot path，必须用 orgTypeIdx 命中
 *
 * 使用示例（Skill 调用前）：
 *   const rules = await fetchBusinessRules({ orgId, ruleType: 'anomaly' });
 *   const promptCtx = formatRulesForPrompt(rules);
 *   await llm.chat({ system: SKILL_BODY + '\n\n' + promptCtx, ... });
 */

import 'server-only';
import { and, eq, isNull, or, desc } from 'drizzle-orm';
import { db } from '@/lib/db/client';
import { businessRules } from '@/lib/db/schema';

export type BusinessRule = typeof businessRules.$inferSelect;
export type NewBusinessRule = typeof businessRules.$inferInsert;

/**
 * Fetch 当前生效的某类规则
 *
 * @param orgId    — 客户组织
 * @param ruleType — 'anomaly' | 'causation' | 'market-competence' | 'market-insight' | ...
 * @param taskId   — 可选；如填则同时拉 scope='task' 的覆盖规则（task 级别覆盖 global）
 *
 * @returns 已按 enabledFrom desc 排序的规则数组（同 ruleType+name 取最新版本）
 */
export async function fetchBusinessRules(opts: {
  orgId: string;
  ruleType: string;
  taskId?: string;
}): Promise<BusinessRule[]> {
  const { orgId, ruleType, taskId } = opts;

  const rows = await db
    .select()
    .from(businessRules)
    .where(
      and(
        eq(businessRules.orgId, orgId),
        eq(businessRules.ruleType, ruleType),
        // 启用区间内 = enabledTo IS NULL（未停用）
        isNull(businessRules.enabledTo),
        // scope='global' 总是包含；scope='task' 仅当 taskId 匹配
        taskId
          ? or(
              eq(businessRules.scope, 'global'),
              and(eq(businessRules.scope, 'task'), eq(businessRules.scopeTaskId, taskId))
            )
          : eq(businessRules.scope, 'global')
      )
    )
    .orderBy(desc(businessRules.enabledFrom));

  // 去重：同 ruleType + name 取最新版本（scope='task' 优先于 scope='global'）
  const seen = new Set<string>();
  const result: BusinessRule[] = [];
  for (const r of rows) {
    const key = `${r.name}::${r.scope === 'task' ? 'task' : 'global'}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(r);
    }
  }
  return result;
}

/**
 * 把规则数组格式化成 LLM prompt 注入用的 markdown 段落
 *
 * Skill body 中会写：「业务规则参见 business_rules WHERE rule_type='anomaly'」
 * runtime 把这段替换成 formatRulesForPrompt() 输出的实际规则列表
 */
export function formatRulesForPrompt(rules: BusinessRule[]): string {
  if (rules.length === 0) {
    return '## 业务规则\n（暂无配置规则，按 Skill body 默认逻辑判断）';
  }
  const lines = ['## 业务规则（runtime 从 business_rules 表注入）'];
  for (const r of rules) {
    const id = `R-${r.ruleType.toUpperCase()}-${r.id.slice(0, 8)}`;
    const scope = r.scope === 'task' ? '（任务覆盖）' : '';
    const source = r.source ? `（出处: ${r.source}）` : '';
    lines.push(`- **${id}** ${r.name}${scope}：${JSON.stringify(r.threshold)}${source}`);
  }
  return lines.join('\n');
}

/**
 * 创建新规则（业务方在 UI 上加规则时调用）
 *
 * 注意：若同 ruleType + name + scope 已存在，调 supersedeRule 而不是 createRule
 */
export async function createRule(rule: NewBusinessRule): Promise<BusinessRule> {
  const [row] = await db.insert(businessRules).values(rule).returning();
  return row;
}

/**
 * 替换旧规则（业务方改阈值时）— 停用上一版 + 创建新版
 *
 * 不直接 update — 保留历史用于回滚 + 审计
 */
export async function supersedeRule(opts: {
  orgId: string;
  ruleType: string;
  name: string;
  newThreshold: unknown;
  newSource?: string;
  createdBy: string;
}): Promise<BusinessRule> {
  // 1. 停用上一版
  await db
    .update(businessRules)
    .set({ enabledTo: new Date() })
    .where(
      and(
        eq(businessRules.orgId, opts.orgId),
        eq(businessRules.ruleType, opts.ruleType),
        eq(businessRules.name, opts.name),
        isNull(businessRules.enabledTo)
      )
    );

  // 2. 找上一版 version 自增
  const [previous] = await db
    .select({ version: businessRules.version })
    .from(businessRules)
    .where(
      and(
        eq(businessRules.orgId, opts.orgId),
        eq(businessRules.ruleType, opts.ruleType),
        eq(businessRules.name, opts.name)
      )
    )
    .orderBy(desc(businessRules.version))
    .limit(1);

  const newVersion = previous ? previous.version + 1 : 1;

  // 3. 创建新版
  const [row] = await db
    .insert(businessRules)
    .values({
      orgId: opts.orgId,
      ruleType: opts.ruleType,
      name: opts.name,
      threshold: opts.newThreshold,
      source: opts.newSource,
      version: newVersion,
      createdBy: opts.createdBy,
    })
    .returning();
  return row;
}

/**
 * 软删除规则（停用，不实际删除）— 用于业务方"暂时关闭某规则"场景
 */
export async function archiveRule(ruleId: string): Promise<void> {
  await db
    .update(businessRules)
    .set({ enabledTo: new Date() })
    .where(eq(businessRules.id, ruleId));
}

/**
 * 拉历史版本（业务方"看上一版规则"或回滚用）
 */
export async function fetchRuleHistory(opts: {
  orgId: string;
  ruleType: string;
  name?: string;
}): Promise<BusinessRule[]> {
  const conditions = [eq(businessRules.orgId, opts.orgId), eq(businessRules.ruleType, opts.ruleType)];
  if (opts.name) conditions.push(eq(businessRules.name, opts.name));

  return db
    .select()
    .from(businessRules)
    .where(and(...conditions))
    .orderBy(desc(businessRules.enabledFrom));
}
