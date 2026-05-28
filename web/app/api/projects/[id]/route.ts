import { NextRequest } from 'next/server';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { projects, projectMembers } from '@/lib/db/schema';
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
    .from(projects)
    .where(and(eq(projects.id, id), eq(projects.orgId, session.orgId)))
    .limit(1);
  if (!row) return apiError('NOT_FOUND', 'Project not found');
  const members = await db.select().from(projectMembers).where(eq(projectMembers.projectId, id));
  return apiOk({ ...row, members });
}

const UpdateBody = z.object({
  name: z.string().min(1).max(160).optional(),
  description: z.string().max(2000).nullable().optional(),
  status: z.enum(['planning', 'active', 'done', 'archived']).optional(),
  startAt: z.string().datetime().nullable().optional(),
  endAt: z.string().datetime().nullable().optional(),
});

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  if (!['owner', 'admin', 'manager'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only managers and above can edit projects');
  }
  const { id } = await ctx.params;
  const parsed = UpdateBody.safeParse(await req.json());
  if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');

  const patch: Partial<{ name: string; description: string | null; status: 'planning' | 'active' | 'done' | 'archived'; startAt: Date | null; endAt: Date | null }> = {};
  if (parsed.data.name !== undefined) patch.name = parsed.data.name;
  if (parsed.data.description !== undefined) patch.description = parsed.data.description;
  if (parsed.data.status !== undefined) patch.status = parsed.data.status;
  if (parsed.data.startAt !== undefined)
    patch.startAt = parsed.data.startAt ? new Date(parsed.data.startAt) : null;
  if (parsed.data.endAt !== undefined)
    patch.endAt = parsed.data.endAt ? new Date(parsed.data.endAt) : null;

  const [updated] = await db
    .update(projects)
    .set(patch)
    .where(and(eq(projects.id, id), eq(projects.orgId, session.orgId)))
    .returning();
  if (!updated) return apiError('NOT_FOUND', 'Project not found');

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'project.update',
    resource: 'project',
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
    return apiError('FORBIDDEN', 'Only owners/admins can archive projects');
  }
  const { id } = await ctx.params;
  const [archived] = await db
    .update(projects)
    .set({ status: 'archived' })
    .where(and(eq(projects.id, id), eq(projects.orgId, session.orgId)))
    .returning();
  if (!archived) return apiError('NOT_FOUND', 'Project not found');
  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'project.archive',
    resource: 'project',
    resourceId: id,
  });
  return apiOk(archived);
}
