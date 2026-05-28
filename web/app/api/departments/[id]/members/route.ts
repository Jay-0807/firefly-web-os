import { NextRequest } from 'next/server';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { departmentMembers, departments } from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';

const Body = z.object({
  employeeId: z.string().uuid(),
  role: z.enum(['head', 'member']).default('member'),
});

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  if (!['owner', 'admin'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only owners/admins can manage department membership');
  }
  const { id } = await ctx.params;
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');

  const [dept] = await db
    .select()
    .from(departments)
    .where(and(eq(departments.id, id), eq(departments.orgId, session.orgId)))
    .limit(1);
  if (!dept) return apiError('NOT_FOUND', 'Department not found');

  const existing = await db
    .select()
    .from(departmentMembers)
    .where(
      and(
        eq(departmentMembers.departmentId, id),
        eq(departmentMembers.employeeId, parsed.data.employeeId)
      )
    )
    .limit(1);

  if (existing.length > 0) {
    const [updated] = await db
      .update(departmentMembers)
      .set({ role: parsed.data.role })
      .where(
        and(
          eq(departmentMembers.departmentId, id),
          eq(departmentMembers.employeeId, parsed.data.employeeId)
        )
      )
      .returning();
    return apiOk(updated);
  }

  const [row] = await db
    .insert(departmentMembers)
    .values({ departmentId: id, employeeId: parsed.data.employeeId, role: parsed.data.role })
    .returning();
  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'department.member.add',
    resource: 'department',
    resourceId: id,
    payload: { employeeId: parsed.data.employeeId, role: parsed.data.role },
  });
  return apiOk(row);
}
