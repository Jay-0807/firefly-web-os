import { NextRequest } from 'next/server';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { departments } from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';

const UpdateBody = z.object({
  name: z.string().min(1).max(120).optional(),
  description: z.string().max(1000).nullable().optional(),
  parentId: z.string().uuid().nullable().optional(),
});

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  if (!['owner', 'admin'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only owners/admins can edit departments');
  }
  const { id } = await ctx.params;
  const parsed = UpdateBody.safeParse(await req.json());
  if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');
  if (parsed.data.parentId && parsed.data.parentId === id) {
    return apiError('VALIDATION_FAILED', 'A department cannot be its own parent');
  }

  const patch: Partial<{ name: string; description: string | null; parentId: string | null }> = {};
  if (parsed.data.name !== undefined) patch.name = parsed.data.name;
  if (parsed.data.description !== undefined) patch.description = parsed.data.description;
  if (parsed.data.parentId !== undefined) patch.parentId = parsed.data.parentId;

  const [updated] = await db
    .update(departments)
    .set(patch)
    .where(and(eq(departments.id, id), eq(departments.orgId, session.orgId)))
    .returning();
  if (!updated) return apiError('NOT_FOUND', 'Department not found');

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'department.update',
    resource: 'department',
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
    return apiError('FORBIDDEN', 'Only owners/admins can delete departments');
  }
  const { id } = await ctx.params;
  const result = await db
    .delete(departments)
    .where(and(eq(departments.id, id), eq(departments.orgId, session.orgId)))
    .returning();
  if (result.length === 0) return apiError('NOT_FOUND', 'Department not found');
  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'department.delete',
    resource: 'department',
    resourceId: id,
  });
  return apiOk({ deleted: id });
}
