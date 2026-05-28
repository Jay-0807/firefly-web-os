import { NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { departmentMembers } from '@/lib/db/schema';
import { apiError, apiOk } from '@/lib/api-server';
import { logAction } from '@/lib/audit';

export async function DELETE(
  _req: NextRequest,
  ctx: { params: Promise<{ id: string; employeeId: string }> }
) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  if (!['owner', 'admin'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only owners/admins can manage department membership');
  }
  const { id, employeeId } = await ctx.params;
  const result = await db
    .delete(departmentMembers)
    .where(and(eq(departmentMembers.departmentId, id), eq(departmentMembers.employeeId, employeeId)))
    .returning();
  if (result.length === 0) return apiError('NOT_FOUND', 'Member not found');
  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'department.member.remove',
    resource: 'department',
    resourceId: id,
    payload: { employeeId },
  });
  return apiOk({ removed: employeeId });
}
