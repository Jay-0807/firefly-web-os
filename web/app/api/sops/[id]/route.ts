import { NextRequest } from 'next/server';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { sops } from '@/lib/db/schema';
import type { SopGraph } from '@/lib/db/schema/workflow';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  const { id } = await ctx.params;
  const [row] = await db
    .select()
    .from(sops)
    .where(and(eq(sops.id, id), eq(sops.orgId, session.orgId)))
    .limit(1);
  if (!row) return apiError('NOT_FOUND', 'SOP not found');
  return apiOk(row);
}

const UpdateBody = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().max(2000).nullable().optional(),
  graph: z
    .object({
      nodes: z.array(z.unknown()),
      edges: z.array(z.unknown()),
    })
    .optional(),
});

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  if (!['owner', 'admin', 'manager'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only managers and above can edit SOPs');
  }

  const { id } = await ctx.params;
  const parsed = UpdateBody.safeParse(await req.json());
  if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');

  const [existing] = await db
    .select()
    .from(sops)
    .where(and(eq(sops.id, id), eq(sops.orgId, session.orgId)))
    .limit(1);
  if (!existing) return apiError('NOT_FOUND', 'SOP not found');
  if (existing.status === 'archived') return apiError('CONFLICT_STATE', 'Archived SOP cannot be edited');

  const patch: Partial<{ name: string; description: string | null; graph: SopGraph; version: number; status: 'draft' | 'published' | 'archived' }> = {};
  if (parsed.data.name !== undefined) patch.name = parsed.data.name;
  if (parsed.data.description !== undefined) patch.description = parsed.data.description;
  if (parsed.data.graph !== undefined) {
    patch.graph = parsed.data.graph as unknown as SopGraph;
    patch.version = existing.version + 1;
    patch.status = 'draft'; // Graph changes force back to draft.
  }

  const [updated] = await db.update(sops).set(patch).where(eq(sops.id, id)).returning();

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'sop.update',
    resource: 'sop',
    resourceId: id,
    payload: { fieldsTouched: Object.keys(patch) },
  });

  return apiOk(updated);
}

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  if (!['owner', 'admin'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only owners/admins can archive SOPs');
  }
  const { id } = await ctx.params;
  const [updated] = await db
    .update(sops)
    .set({ status: 'archived' })
    .where(and(eq(sops.id, id), eq(sops.orgId, session.orgId)))
    .returning();
  if (!updated) return apiError('NOT_FOUND', 'SOP not found');
  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'sop.archive',
    resource: 'sop',
    resourceId: id,
  });
  return apiOk(updated);
}
