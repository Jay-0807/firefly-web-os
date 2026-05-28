import { NextRequest } from 'next/server';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { knowledgeDocuments } from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';
import { runEmbedPipeline } from '@/lib/ai/knowledge-pipeline';

export const runtime = 'nodejs';

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  const { id } = await ctx.params;
  const [row] = await db
    .select({
      id: knowledgeDocuments.id,
      namespace: knowledgeDocuments.namespace,
      scopeId: knowledgeDocuments.scopeId,
      title: knowledgeDocuments.title,
      content: knowledgeDocuments.content,
      metadata: knowledgeDocuments.metadata,
      createdAt: knowledgeDocuments.createdAt,
      status: knowledgeDocuments.status,
      errorMessage: knowledgeDocuments.errorMessage,
      retrievalCount: knowledgeDocuments.retrievalCount,
      lastRetrievedAt: knowledgeDocuments.lastRetrievedAt,
      updatedAt: knowledgeDocuments.updatedAt,
    })
    .from(knowledgeDocuments)
    .where(and(eq(knowledgeDocuments.id, id), eq(knowledgeDocuments.orgId, session.orgId)))
    .limit(1);
  if (!row) return apiError('NOT_FOUND', 'Document not found');
  return apiOk(row);
}

const UpdateBody = z.object({
  title: z.string().min(1).max(280).optional(),
  content: z.string().min(1).max(100_000).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  const { id } = await ctx.params;
  const parsed = UpdateBody.safeParse(await req.json());
  if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');

  const [existing] = await db
    .select()
    .from(knowledgeDocuments)
    .where(and(eq(knowledgeDocuments.id, id), eq(knowledgeDocuments.orgId, session.orgId)))
    .limit(1);
  if (!existing) return apiError('NOT_FOUND', 'Document not found');
  if (existing.namespace === 'company' && !['owner', 'admin'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only owners/admins can edit company knowledge');
  }

  const patch: Partial<{
    title: string;
    content: string;
    metadata: unknown;
    status: 'pending' | 'embedding' | 'ready' | 'failed';
    errorMessage: string | null;
    updatedAt: Date;
  }> = { updatedAt: new Date() };
  const titleChanged = parsed.data.title !== undefined && parsed.data.title !== existing.title;
  const contentChanged = parsed.data.content !== undefined && parsed.data.content !== existing.content;

  if (parsed.data.title !== undefined) patch.title = parsed.data.title;
  if (parsed.data.content !== undefined) patch.content = parsed.data.content;
  if (parsed.data.metadata !== undefined) patch.metadata = parsed.data.metadata;

  // When content/title changed we reset the status so the UI knows the
  // embedding is stale until the new pipeline run finishes.
  if (titleChanged || contentChanged) {
    patch.status = 'pending';
    patch.errorMessage = null;
  }

  const [updated] = await db
    .update(knowledgeDocuments)
    .set(patch)
    .where(eq(knowledgeDocuments.id, id))
    .returning({
      id: knowledgeDocuments.id,
      title: knowledgeDocuments.title,
      namespace: knowledgeDocuments.namespace,
      status: knowledgeDocuments.status,
      errorMessage: knowledgeDocuments.errorMessage,
      retrievalCount: knowledgeDocuments.retrievalCount,
      lastRetrievedAt: knowledgeDocuments.lastRetrievedAt,
      updatedAt: knowledgeDocuments.updatedAt,
    });

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'knowledge.update',
    resource: 'knowledge_document',
    resourceId: id,
    payload: { fieldsTouched: Object.keys(patch) },
  });

  if (titleChanged || contentChanged) {
    void runEmbedPipeline(id, session.orgId);
  }

  return apiOk(updated);
}

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  const { id } = await ctx.params;
  const [existing] = await db
    .select()
    .from(knowledgeDocuments)
    .where(and(eq(knowledgeDocuments.id, id), eq(knowledgeDocuments.orgId, session.orgId)))
    .limit(1);
  if (!existing) return apiError('NOT_FOUND', 'Document not found');
  if (existing.namespace === 'company' && !['owner', 'admin'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only owners/admins can delete company knowledge');
  }
  await db.delete(knowledgeDocuments).where(eq(knowledgeDocuments.id, id));
  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'knowledge.delete',
    resource: 'knowledge_document',
    resourceId: id,
  });
  return apiOk({ deleted: id });
}
