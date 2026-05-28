import { NextRequest } from 'next/server';
import { z } from 'zod';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { knowledgeDocuments } from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { embedText } from '@/lib/ai/embeddings';

export const runtime = 'nodejs';

const Body = z.object({
  query: z.string().min(1).max(2000),
  namespace: z.enum(['company', 'department', 'project']).optional(),
  scopeId: z.string().uuid().optional(),
  topK: z.number().int().min(1).max(20).default(5),
});

export async function POST(req: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }

  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');

  const queryEmbedding = await embedText(parsed.data.query);
  const queryLiteral = `[${queryEmbedding.join(',')}]`;

  // pgvector cosine distance: lower = closer
  const distanceExpr = sql<number>`(${knowledgeDocuments.embedding} <=> ${queryLiteral}::vector)`;

  const conditions = [
    eq(knowledgeDocuments.orgId, session.orgId),
    sql`${knowledgeDocuments.embedding} IS NOT NULL`,
    // Only search docs that have finished embedding; `pending`/`embedding`
    // rows have no vector yet, `failed` rows are explicitly excluded.
    eq(knowledgeDocuments.status, 'ready'),
  ];
  if (parsed.data.namespace) {
    conditions.push(eq(knowledgeDocuments.namespace, parsed.data.namespace));
  }
  if (parsed.data.scopeId) {
    conditions.push(eq(knowledgeDocuments.scopeId, parsed.data.scopeId));
  }

  const rows = await db
    .select({
      id: knowledgeDocuments.id,
      namespace: knowledgeDocuments.namespace,
      title: knowledgeDocuments.title,
      content: knowledgeDocuments.content,
      distance: distanceExpr,
    })
    .from(knowledgeDocuments)
    .where(and(...conditions))
    .orderBy(distanceExpr)
    .limit(parsed.data.topK);

  // Fire-and-forget RAG observability bump (design.md §4.7.2). We only count
  // actually-returned hits, not misses. Errors here must not affect the
  // search response.
  if (rows.length > 0) {
    const hitIds = rows.map((r) => r.id);
    db.update(knowledgeDocuments)
      .set({
        retrievalCount: sql`${knowledgeDocuments.retrievalCount} + 1`,
        lastRetrievedAt: new Date(),
      })
      .where(inArray(knowledgeDocuments.id, hitIds))
      .catch(() => {
        // Intentionally swallowed — observability must not degrade search.
      });
  }

  return apiOk(
    rows.map((r) => ({
      id: r.id,
      namespace: r.namespace,
      title: r.title,
      snippet: r.content.slice(0, 400),
      score: 1 - Number(r.distance ?? 1), // cosine similarity
    }))
  );
}
