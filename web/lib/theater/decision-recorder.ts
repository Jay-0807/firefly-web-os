import 'server-only';
import { db } from '@/lib/db/client';
import { negotiationSessions, decisionPrecedents } from '@/lib/db/schema';
import { eq, sql } from 'drizzle-orm';
import { embedText } from '@/lib/ai/embeddings';

/**
 * M1 v4.11 — 决策先例落库
 *
 * Why this exists:
 *  CEO 拍板后,这条决定必须被结构化沉淀(question + 各方案 + 被选方案 + 决策人 + 理由),
 *  否则未来无法被复用(M2 预对齐),也无法回答"谁拍的板"。
 *
 * Critical rules(对应 RULES.md 红线 1):
 *  - decided_by NOT NULL 强制真人 employee
 *  - embedding M1 写 null(占位),M2 接入真实 OpenAI/Claude embed
 */

export type DecisionOption = {
  label: string; // 'A' | 'B' | 'C'
  text: string;
  risk: string;
  recommended: boolean;
};

export async function recordPrecedent(args: {
  orgId: string;
  sessionId: string | null; // negotiation_session.id
  question: string;
  options: DecisionOption[];
  chosenLabel: 'A' | 'B' | 'C';
  rationale: string | null;
  decidedByEmployeeId: string;
}): Promise<string> {
  const chosen = args.options.find((o) => o.label === args.chosenLabel) ?? args.options[0];

  // M2 v4.11:生成 embedding(失败不阻塞,fallback null)
  // 关键护栏:embedText 即使不抛错,也可能因生产 AI Gateway 配置问题返回
  // 非 1536 维向量 → insert 时 vector 列维度不匹配会崩。这里严格校验维度,
  // 只有恰好 1536 维才写,否则 null(M1 本就不依赖 embedding,M2 才查)。
  let embedding: number[] | null = null;
  try {
    const vec = await embedText(`${args.question}\n${chosen.text}`);
    if (Array.isArray(vec) && vec.length === 1536) {
      embedding = vec;
    } else {
      console.warn(`[decision-recorder] embedding 维度异常 (${vec?.length}),存 null`);
    }
  } catch (e) {
    console.error('[decision-recorder] embed failed, falling back null:', e);
  }

  // 关键:insert 时**完全省略 embedding 字段**,绕过 drizzle vector customType
  // 对 null 的序列化 bug(它把 null 转成空串 '' → pgvector 拒绝 → insert 崩)。
  // 省略字段 = DB default(null)。embedding 若有效,下面用原生 sql 单独补写。
  const [row] = await db
    .insert(decisionPrecedents)
    .values({
      orgId: args.orgId,
      sessionId: args.sessionId,
      question: args.question,
      options: args.options,
      chosenOption: { label: chosen.label, text: chosen.text },
      rationale: args.rationale?.slice(0, 500) ?? null,
      decidedBy: args.decidedByEmployeeId,
      status: 'active',
      scope: null,
    })
    .returning({ id: decisionPrecedents.id });

  // embedding 用原生 sql 单独写(M2 预对齐用),绕过 drizzle customType;失败不阻塞
  if (embedding) {
    try {
      const vecLiteral = `[${embedding.join(',')}]`;
      await db.execute(
        sql`UPDATE decision_precedents SET embedding = ${vecLiteral}::vector WHERE id = ${row.id}`,
      );
    } catch (e) {
      console.error('[decision-recorder] embedding update failed (non-blocking):', e);
    }
  }

  // M3 规则演进链:若本场是"情况已变"重协商(session.applied_precedent_id 被
  // runWithPrecedent 提前设成了被重协商的旧先例),则新先例 supersede 旧先例。
  // 必须在下面 update session 覆盖 applied_precedent_id 之前读取旧值。
  if (args.sessionId) {
    try {
      const [sess] = await db
        .select({ applied: negotiationSessions.appliedPrecedentId })
        .from(negotiationSessions)
        .where(eq(negotiationSessions.id, args.sessionId))
        .limit(1);
      const oldPrecedentId = sess?.applied ?? null;
      if (oldPrecedentId && oldPrecedentId !== row.id) {
        // 新先例指向旧先例(演进链)
        await db
          .update(decisionPrecedents)
          .set({ supersedesId: oldPrecedentId })
          .where(eq(decisionPrecedents.id, row.id));
        // 旧先例标 superseded(以后不再被命中)
        await db
          .update(decisionPrecedents)
          .set({ status: 'superseded' })
          .where(eq(decisionPrecedents.id, oldPrecedentId));
        console.log(`[decision-recorder] 演进链:新先例 ${row.id.slice(0, 8)} supersede 旧 ${oldPrecedentId.slice(0, 8)}`);
      }
    } catch (e) {
      console.error('[decision-recorder] supersede chain failed (non-blocking):', e);
    }
  }

  // 同步标记 session outcome
  if (args.sessionId) {
    try {
      await db
        .update(negotiationSessions)
        .set({ outcome: 'escalated_resolved', appliedPrecedentId: row.id, closedAt: new Date() })
        .where(eq(negotiationSessions.id, args.sessionId));
    } catch (e) {
      console.error('[decision-recorder] update session outcome failed:', e);
    }
  }

  return row.id;
}

/**
 * 标记 session 为 dismissed(CEO 否决)。
 */
export async function recordDismissal(args: { sessionId: string }): Promise<void> {
  try {
    await db
      .update(negotiationSessions)
      .set({ outcome: 'escalated_dismissed', closedAt: new Date() })
      .where(eq(negotiationSessions.id, args.sessionId));
  } catch (e) {
    console.error('[decision-recorder] recordDismissal failed:', e);
  }
}

/**
 * Meeting 自然收敛(无升级)时调用,标记 outcome='auto_resolved'。
 */
export async function recordAutoResolved(args: { sessionId: string }): Promise<void> {
  try {
    await db
      .update(negotiationSessions)
      .set({ outcome: 'auto_resolved', closedAt: new Date() })
      .where(eq(negotiationSessions.id, args.sessionId));
  } catch (e) {
    console.error('[decision-recorder] recordAutoResolved failed:', e);
  }
}
