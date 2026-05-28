import { NextRequest } from 'next/server';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { tasks } from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';
import { publish } from '@/lib/event-bus';
import { inngest } from '@/lib/inngest/client';

const Body = z.object({
  output: z.unknown().optional(),
  employeeConfirmation: z.literal(true),
  note: z.string().max(2000).optional(),
});

// HITL point 2: the employee (not the agent) clicks Submit.
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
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
  if (task.ownerEmployeeId !== session.employeeId) {
    return apiError('FORBIDDEN', 'Only the task owner can submit');
  }
  if (!['in_progress', 'awaiting_submit', 'returned'].includes(task.status)) {
    return apiError('CONFLICT_STATE', `Cannot submit task in status ${task.status}`);
  }

  const [updated] = await db
    .update(tasks)
    .set({
      status: 'under_review',
      reviewStatus: 'not_started',
      submittedAt: new Date(),
      output: (parsed.data.output as object | undefined) ?? task.output,
    })
    .where(eq(tasks.id, id))
    .returning();

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'task.submit',
    resource: 'task',
    resourceId: id,
    payload: { note: parsed.data.note },
  });

  publish({ type: 'task.submitted', orgId: session.orgId, data: { taskId: id, employeeId: session.employeeId } });
  publish({
    type: 'task.status_changed',
    orgId: session.orgId,
    data: { taskId: id, oldStatus: task.status, newStatus: 'under_review', actorId: session.userId },
  });

  // Dispatch the AI reviewer via Inngest (HITL step 3 prep: AI proposes,
  // human decides). If Inngest is not configured the SDK will surface the
  // error to audit_log but the task stays in `under_review` so a human can
  // still approve it manually.
  try {
    await inngest.send({
      name: 'task/submitted',
      data: {
        orgId: session.orgId,
        taskId: id,
        submittedByEmployeeId: session.employeeId,
      },
    });
  } catch (err) {
    await logAction({
      orgId: session.orgId,
      actorType: 'system',
      actorId: id,
      action: 'task.submit.inngest_dispatch_failed',
      resource: 'task',
      resourceId: id,
      payload: { error: err instanceof Error ? err.message : String(err) },
    });
  }

  return apiOk(updated);
}
