import 'server-only';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db/client';
import { knowledgeDocuments } from '@/lib/db/schema';
import { embedText } from '@/lib/ai/embeddings';
import { logAction } from '@/lib/audit';

// Two-phase embedding pipeline (design.md §4.7.1). Callers:
//  - POST /api/knowledge           (fire-and-forget after insert)
//  - PATCH /api/knowledge/[id]     (when content/title changed)
//  - POST /api/knowledge/[id]/reindex
//
// Contract:
//  1. Transitions row -> `embedding`.
//  2. Calls embedText(title + content).
//  3. On success: writes embedding + `status = 'ready'`, clears errorMessage.
//  4. On failure: writes `status = 'failed'` + errorMessage; keeps old embedding (if any).
//
// Never throws — it's always invoked as fire-and-forget from HTTP handlers.
// Errors are persisted into the row (errorMessage) and into audit_log.
export async function runEmbedPipeline(docId: string, orgId: string): Promise<void> {
  try {
    const [row] = await db
      .select({
        id: knowledgeDocuments.id,
        orgId: knowledgeDocuments.orgId,
        title: knowledgeDocuments.title,
        content: knowledgeDocuments.content,
      })
      .from(knowledgeDocuments)
      .where(eq(knowledgeDocuments.id, docId))
      .limit(1);

    if (!row || row.orgId !== orgId) {
      return; // doc was deleted or cross-org access — silently stop
    }

    await db
      .update(knowledgeDocuments)
      .set({ status: 'embedding', errorMessage: null, updatedAt: new Date() })
      .where(eq(knowledgeDocuments.id, docId));

    const embedding = await embedText(`${row.title}\n\n${row.content}`);

    await db
      .update(knowledgeDocuments)
      .set({
        embedding,
        status: 'ready',
        errorMessage: null,
        updatedAt: new Date(),
      })
      .where(eq(knowledgeDocuments.id, docId));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    try {
      await db
        .update(knowledgeDocuments)
        .set({
          status: 'failed',
          errorMessage: message.slice(0, 500),
          updatedAt: new Date(),
        })
        .where(eq(knowledgeDocuments.id, docId));
      await logAction({
        orgId,
        actorType: 'system',
        actorId: docId,
        action: 'knowledge.embed_failed',
        resource: 'knowledge_document',
        resourceId: docId,
        payload: { error: message },
      });
    } catch {
      // Both the UPDATE and audit log failed — nothing else to do from a
      // fire-and-forget context. Row may be stuck at `embedding`; the next
      // reindex call will overwrite the state.
    }
  }
}
