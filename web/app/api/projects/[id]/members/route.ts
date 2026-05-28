import { NextRequest } from 'next/server';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { projectMembers, projects } from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';

const Body = z.object({
  employeeId: z.string().uuid(),
  role: z.string().max(60).default('contributor'),
});

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  if (!['owner', 'admin', 'manager'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only managers and above can manage project membership');
  }
  const { id } = await ctx.params;
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');

  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, id), eq(projects.orgId, session.orgId)))
    .limit(1);
  if (!project) return apiError('NOT_FOUND', 'Project not found');

  const existing = await db
    .select()
    .from(projectMembers)
    .where(
      and(eq(projectMembers.projectId, id), eq(projectMembers.employeeId, parsed.data.employeeId))
    )
    .limit(1);

  if (existing.length > 0) {
    const [updated] = await db
      .update(projectMembers)
      .set({ role: parsed.data.role })
      .where(
        and(eq(projectMembers.projectId, id), eq(projectMembers.employeeId, parsed.data.employeeId))
      )
      .returning();
    return apiOk(updated);
  }

  const [row] = await db
    .insert(projectMembers)
    .values({ projectId: id, employeeId: parsed.data.employeeId, role: parsed.data.role })
    .returning();
  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'project.member.add',
    resource: 'project',
    resourceId: id,
    payload: { employeeId: parsed.data.employeeId, role: parsed.data.role },
  });
  return apiOk(row);
}
