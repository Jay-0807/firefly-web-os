import { NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { knowledgeDocuments } from '@/lib/db/schema';
import { apiError, apiOk } from '@/lib/api-server';
import { logAction } from '@/lib/audit';
import { runEmbedPipeline } from '@/lib/ai/knowledge-pipeline';

export const runtime = 'nodejs';

// POST /api/knowledge/:id/reindex — re-run the embed pipeline on an existing
// doc (used by the failed-card "Retry" button; api.md §9.3).
//
// Does not accept a body; status field alone moves the doc back into the
// pipeline. Returns immediately after the row transitions to `pending`.
export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  const { id } = await ctx.params;

  const [existing] = await db
    .select({
      id: knowledgeDocuments.id,
      orgId: knowledgeDocuments.orgId,
      namespace: knowledgeDocuments.namespace,
    })
    .from(knowledgeDocuments)
    .where(and(eq(knowledgeDocuments.id, id), eq(knowledgeDocuments.orgId, session.orgId)))
    .limit(1);
  if (!existing) return apiError('NOT_FOUND', 'Document not found');
  if (existing.namespace === 'company' && !['owner', 'admin'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only owners/admins can reindex company knowledge');
  }

  await db
    .update(knowledgeDocuments)
    .set({ status: 'pending', errorMessage: null, updatedAt: new Date() })
    .where(eq(knowledgeDocuments.id, id));

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'knowledge.reindex',
    resource: 'knowledge_document',
    resourceId: id,
  });

  void runEmbedPipeline(id, session.orgId);

  return apiOk({ id, status: 'pending' });
}
