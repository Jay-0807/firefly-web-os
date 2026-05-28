import { NextRequest } from 'next/server';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { knowledgeDocuments } from '@/lib/db/schema';
import { apiError, apiOk } from '@/lib/api-server';
import { logAction } from '@/lib/audit';
import { runEmbedPipeline } from '@/lib/ai/knowledge-pipeline';

export const runtime = 'nodejs';

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB — matches the zod content ceiling (~100k chars → ~400 KB in practice, but a 5MB cap fits long SOPs with margin)

// POST /api/knowledge/upload — multipart FormData upload (api.md §9.2).
//
// Supported now: .md / .txt (decoded via `File.text()`, zero deps).
// Not supported this round: PDF / DOCX → returns UNSUPPORTED_FILE_TYPE with an
// error message the UI surfaces as "Coming soon". See ideation.md §6
// (Knowledge 轮次 1 displacement disclosure).
//
// Upload progress is driven by the client's XMLHttpRequest (`upload.onprogress`)
// — the server just processes the complete request as usual.
export async function POST(req: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return apiError('VALIDATION_FAILED', 'Expected multipart/form-data');
  }

  const file = form.get('file');
  const namespaceRaw = form.get('namespace');
  const scopeIdRaw = form.get('scopeId');

  if (!(file instanceof File)) {
    return apiError('VALIDATION_FAILED', 'Missing file field');
  }
  if (typeof namespaceRaw !== 'string' || !['company', 'department', 'project'].includes(namespaceRaw)) {
    return apiError('VALIDATION_FAILED', 'Invalid namespace');
  }
  const namespace = namespaceRaw as 'company' | 'department' | 'project';
  const scopeId =
    typeof scopeIdRaw === 'string' && /^[0-9a-f-]{36}$/i.test(scopeIdRaw) ? scopeIdRaw : null;

  if (namespace === 'company' && !['owner', 'admin'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only owners/admins can publish to the company namespace');
  }

  if (file.size > MAX_BYTES) {
    return apiError('VALIDATION_FAILED', `File too large (max ${MAX_BYTES / 1024 / 1024} MB)`);
  }

  // Dispatch by file extension — we do NOT trust the browser-reported MIME
  // because on Windows it's frequently missing for .md files.
  const name = file.name || 'untitled';
  const lower = name.toLowerCase();
  let content: string;
  if (lower.endsWith('.md') || lower.endsWith('.markdown') || lower.endsWith('.txt')) {
    content = await file.text();
  } else if (lower.endsWith('.pdf') || lower.endsWith('.docx') || lower.endsWith('.doc')) {
    return apiError(
      'UNSUPPORTED_FILE_TYPE',
      'PDF and DOCX upload are coming soon. For now, please upload .md or .txt, or paste the content in "Write manually".',
    );
  } else {
    return apiError(
      'UNSUPPORTED_FILE_TYPE',
      'Only .md and .txt files are supported right now.',
    );
  }

  if (content.trim().length === 0) {
    return apiError('VALIDATION_FAILED', 'File is empty');
  }
  // Trim to the same 100k cap as the manual-write path keeps in zod.
  if (content.length > 100_000) {
    content = content.slice(0, 100_000);
  }

  const title = name.replace(/\.[^.]+$/, '').slice(0, 280) || 'Untitled';

  const [row] = await db
    .insert(knowledgeDocuments)
    .values({
      orgId: session.orgId,
      namespace,
      scopeId,
      title,
      content,
      metadata: { source: 'upload', fileName: name, fileSize: file.size },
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
    action: 'knowledge.upload',
    resource: 'knowledge_document',
    resourceId: row.id,
    payload: { namespace, title, fileName: name, bytes: file.size },
  });

  void runEmbedPipeline(row.id, session.orgId);

  return apiOk(row);
}
