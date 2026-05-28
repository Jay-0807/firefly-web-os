import { NextRequest } from 'next/server';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { requireSession, UnauthenticatedError } from '@/lib/session';
import { db } from '@/lib/db/client';
import { employees, agents } from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';

const UpdateBody = z.object({
  name: z.string().min(1).max(120).optional(),
  title: z.string().max(120).nullable().optional(),
  role: z.enum(['owner', 'admin', 'manager', 'employee', 'auditor']).optional(),
  avatarUrl: z.string().url().nullable().optional(),
  status: z.enum(['active', 'archived']).optional(),
});

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch (e) {
    if (e instanceof UnauthenticatedError) return apiError('UNAUTHENTICATED', 'Sign in required');
    throw e;
  }
  const { id } = await ctx.params;
  const parsed = UpdateBody.safeParse(await req.json());
  if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');

  const selfEdit = id === session.employeeId;
  const isPrivileged = ['owner', 'admin'].includes(session.role);
  if (!selfEdit && !isPrivileged) {
    return apiError('FORBIDDEN', 'You can only edit your own record (or be an admin)');
  }
  // Only admins can change role
  if (parsed.data.role !== undefined && !isPrivileged) {
    return apiError('FORBIDDEN', 'Only owners/admins can change roles');
  }

  const patch: Partial<{ name: string; title: string | null; role: 'owner' | 'admin' | 'manager' | 'employee' | 'auditor'; avatarUrl: string | null; status: 'active' | 'archived' }> = {};
  if (parsed.data.name !== undefined) patch.name = parsed.data.name;
  if (parsed.data.title !== undefined) patch.title = parsed.data.title;
  if (parsed.data.role !== undefined) patch.role = parsed.data.role;
  if (parsed.data.avatarUrl !== undefined) patch.avatarUrl = parsed.data.avatarUrl;
  if (parsed.data.status !== undefined) patch.status = parsed.data.status;

  const [updated] = await db
    .update(employees)
    .set(patch)
    .where(and(eq(employees.id, id), eq(employees.orgId, session.orgId)))
    .returning();
  if (!updated) return apiError('NOT_FOUND', 'Employee not found');

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'employee.update',
    resource: 'employee',
    resourceId: id,
    payload: { fieldsTouched: Object.keys(patch) },
  });

  return apiOk(updated);
}

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch (e) {
    if (e instanceof UnauthenticatedError) return apiError('UNAUTHENTICATED', 'Sign in required');
    throw e;
  }
  if (!['owner', 'admin'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only owners/admins can archive members');
  }
  const { id } = await ctx.params;
  if (id === session.employeeId) return apiError('CONFLICT_STATE', 'You cannot archive yourself');

  const [archived] = await db
    .update(employees)
    .set({ status: 'archived' })
    .where(and(eq(employees.id, id), eq(employees.orgId, session.orgId)))
    .returning();
  if (!archived) return apiError('NOT_FOUND', 'Employee not found');

  // Also archive the associated agent.
  await db.update(agents).set({ status: 'archived' }).where(eq(agents.ownerEmployeeId, id));

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'employee.archive',
    resource: 'employee',
    resourceId: id,
  });
  return apiOk(archived);
}
