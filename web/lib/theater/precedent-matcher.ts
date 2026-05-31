import 'server-only';
import { db } from '@/lib/db/client';
import { decisionPrecedents } from '@/lib/db/schema';
import { employees } from '@/lib/db/schema';
import { sql, eq, and } from 'drizzle-orm';
import { embedText } from '@/lib/ai/embeddings';

/**
 * M2 v4.11 — 先例预对齐检索
 *
 * 触发点:meeting-runner 启动时,在 round-robin 开始前查同 org 的 active 先例。
 * 命中条件:余弦距离 < THRESHOLD(默认 0.3,后续 pilot 调)
 * 命中后:meeting 跳过 6 轮 round-robin,直接 1 轮"对齐发言"出报告,outcome='precedent_applied'
 *
 * 关键设计:
 *  - 第 1 个调 embedText(topic)— 慢则慢,但比烧 8 轮 LLM 便宜得多
 *  - cos_distance 用 pgvector 操作符 `<=>`
 *  - 返回 top-1 即可(M2 不做多先例融合,M3 才考虑)
 */

const PRECEDENT_COSINE_THRESHOLD = 0.3; // < 0.3 视为同类议题

export type MatchedPrecedent = {
  id: string;
  question: string;
  chosenOption: { label: string; text: string };
  rationale: string | null;
  decidedByEmployeeId: string;
  decidedByName: string;
  createdAt: string;
  distance: number;
};

export async function findMatchingPrecedent(
  orgId: string,
  topic: string,
): Promise<MatchedPrecedent | null> {
  try {
    const queryEmbedding = await embedText(topic);
    // 使用 pgvector 余弦距离操作符 `<=>` (内置)
    // SELECT ... ORDER BY embedding <=> $1 ASC LIMIT 1
    const embedLiteral = `[${queryEmbedding.join(',')}]`;
    const rows = await db
      .select({
        id: decisionPrecedents.id,
        question: decisionPrecedents.question,
        chosenOption: decisionPrecedents.chosenOption,
        rationale: decisionPrecedents.rationale,
        decidedBy: decisionPrecedents.decidedBy,
        createdAt: decisionPrecedents.createdAt,
        distance: sql<number>`embedding <=> ${embedLiteral}::vector`.as('distance'),
      })
      .from(decisionPrecedents)
      .where(
        and(
          eq(decisionPrecedents.orgId, orgId),
          eq(decisionPrecedents.status, 'active'),
          sql`embedding IS NOT NULL`,
        ),
      )
      .orderBy(sql`distance ASC`)
      .limit(1);

    if (rows.length === 0) {
      console.log('[precedent-matcher] no active precedent in org');
      return null;
    }
    const top = rows[0];
    if (top.distance > PRECEDENT_COSINE_THRESHOLD) {
      console.log(`[precedent-matcher] best match distance=${top.distance.toFixed(3)} > threshold ${PRECEDENT_COSINE_THRESHOLD}, no apply`);
      return null;
    }

    // 拉 decidedByName
    const [decider] = await db
      .select({ name: employees.name })
      .from(employees)
      .where(eq(employees.id, top.decidedBy))
      .limit(1);

    console.log(
      `[precedent-matcher] MATCH precedent=${top.id.slice(0, 8)} distance=${top.distance.toFixed(3)} decidedBy=${decider?.name ?? '?'}`,
    );

    return {
      id: top.id,
      question: top.question,
      chosenOption: top.chosenOption as { label: string; text: string },
      rationale: top.rationale,
      decidedByEmployeeId: top.decidedBy,
      decidedByName: decider?.name ?? '未知',
      createdAt: top.createdAt instanceof Date ? top.createdAt.toISOString() : String(top.createdAt),
      distance: top.distance,
    };
  } catch (e) {
    console.error('[precedent-matcher] failed, skipping precedent application:', e);
    return null;
  }
}
