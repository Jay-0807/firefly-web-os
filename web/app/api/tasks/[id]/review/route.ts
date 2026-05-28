import { NextRequest } from 'next/server';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { tasks } from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';
import { publish } from '@/lib/event-bus';

const MAX_REVIEW_ROUNDS = 3;

const Body = z.object({
  decision: z.enum(['approve', 'reject']),
  note: z.string().max(4000).optional(),
});

// HITL point 3: the reviewer employee clicks Approve / Reject.
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  if (!['owner', 'admin', 'manager'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only managers and above can review tasks');
  }

  const { id } = await ctx.params;
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');

  const [task] = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.id, id), eq(tasks.orgId, session.orgId)))
    .limit(1);
  if (!task) return apiError('NOT_FOUND', 'Task not found');
  if (task.status !== 'under_review') {
    return apiError('CONFLICT_STATE', `Task is not under_review (current: ${task.status})`);
  }

  if (parsed.data.decision === 'reject' && parsed.data.note === undefined) {
    return apiError('VALIDATION_FAILED', 'Rejection note is required');
  }

  if (parsed.data.decision === 'approve') {
    const [updated] = await db
      .update(tasks)
      .set({ status: 'completed', reviewStatus: 'human_approved', completedAt: new Date() })
      .where(eq(tasks.id, id))
      .returning();

    await logAction({
      orgId: session.orgId,
      actorType: 'human',
      actorId: session.userId,
      action: 'task.review.approve',
      resource: 'task',
      resourceId: id,
    });
    publish({ type: 'review.human_decided', orgId: session.orgId, data: { taskId: id, decision: 'approve', reviewerId: session.employeeId } });
    publish({ type: 'task.status_changed', orgId: session.orgId, data: { taskId: id, oldStatus: 'under_review', newStatus: 'completed', actorId: session.userId } });
    return apiOk(updated);
  }

  // reject
  const newRounds = task.reviewRounds + 1;
  if (newRounds >= MAX_REVIEW_ROUNDS) {
    const [updated] = await db
      .update(tasks)
      .set({ status: 'escalated', reviewStatus: 'human_rejected', reviewRounds: newRounds })
      .where(eq(tasks.id, id))
      .returning();
    await logAction({
      orgId: session.orgId,
      actorType: 'human',
      actorId: session.userId,
      action: 'task.review.reject.escalated',
      resource: 'task',
      resourceId: id,
      payload: { note: parsed.data.note, rounds: newRounds },
    });
    publish({ type: 'task.status_changed', orgId: session.orgId, data: { taskId: id, oldStatus: 'under_review', newStatus: 'escalated', actorId: session.userId } });
    return apiOk(updated);
  }

  const [updated] = await db
    .update(tasks)
    .set({ status: 'returned', reviewStatus: 'human_rejected', reviewRounds: newRounds })
    .where(eq(tasks.id, id))
    .returning();
  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'task.review.reject',
    resource: 'task',
    resourceId: id,
    payload: { note: parsed.data.note, rounds: newRounds },
  });
  publish({ type: 'review.human_decided', orgId: session.orgId, data: { taskId: id, decision: 'reject', reviewerId: session.employeeId } });
  publish({ type: 'task.status_changed', orgId: session.orgId, data: { taskId: id, oldStatus: 'under_review', newStatus: 'returned', actorId: session.userId } });
  return apiOk(updated);
}
