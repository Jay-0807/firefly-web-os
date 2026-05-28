import { NextRequest } from 'next/server';
import { z } from 'zod';
import { and, desc, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { knowledgeDocuments } from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';
import { runEmbedPipeline } from '@/lib/ai/knowledge-pipeline';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }

  const url = new URL(req.url);
  const namespace = url.searchParams.get('namespace');
  const scopeId = url.searchParams.get('scopeId');

  const conditions = [eq(knowledgeDocuments.orgId, session.orgId)];
  if (namespace === 'company' || namespace === 'department' || namespace === 'project') {
    conditions.push(eq(knowledgeDocuments.namespace, namespace));
  }
  if (scopeId) conditions.push(eq(knowledgeDocuments.scopeId, scopeId));

  const rows = await db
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
    .where(and(...conditions))
    .orderBy(desc(knowledgeDocuments.createdAt))
    .limit(200);

  return apiOk(rows);
}

const CreateBody = z.object({
  namespace: z.enum(['company', 'department', 'project']),
  scopeId: z.string().uuid().optional(),
  title: z.string().min(1).max(280),
  content: z.string().min(1).max(100_000),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(req: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }

  const parsed = CreateBody.safeParse(await req.json());
  if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');

  if (
    parsed.data.namespace === 'company' &&
    !['owner', 'admin'].includes(session.role)
  ) {
    return apiError('FORBIDDEN', 'Only owners/admins can publish to the company namespace');
  }

  // Two-phase pipeline (design.md §4.7.1):
  //   1. Insert row as `status='pending'` and respond immediately.
  //   2. Kick off the embed pipeline fire-and-forget — row transitions to
  //      `embedding` -> `ready`|`failed`, frontend polls GET /api/knowledge/:id.
  const [row] = await db
    .insert(knowledgeDocuments)
    .values({
      orgId: session.orgId,
      namespace: parsed.data.namespace,
      scopeId: parsed.data.scopeId ?? null,
      title: parsed.data.title,
      content: parsed.data.content,
      metadata: parsed.data.metadata ?? null,
      status: 'pending',
    })
    .returning({
      id: knowledgeDocuments.id,
      namespace: knowledgeDocuments.namespace,
      title: knowledgeDocuments.title,
      createdAt: knowledgeDocuments.createdAt,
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
    action: 'knowledge.create',
    resource: 'knowledge_document',
    resourceId: row.id,
    payload: { namespace: row.namespace, title: row.title },
  });

  // Fire-and-forget — we intentionally do NOT await. Errors are persisted
  // into the row (status=failed, errorMessage) inside runEmbedPipeline.
  void runEmbedPipeline(row.id, session.orgId);

  return apiOk(row);
}
