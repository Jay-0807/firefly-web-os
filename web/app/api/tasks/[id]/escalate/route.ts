import { NextRequest } from 'next/server';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { tasks, employees } from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';
import { publish } from '@/lib/event-bus';

const Body = z.object({
  reason: z.string().min(1).max(2000),
  // Optional: target employee to escalate to. Defaults to the first org owner.
  targetEmployeeId: z.string().uuid().optional(),
});

// HITL point 7: manually escalate a task to a higher-level human when the
// caller (reviewer or owner) decides AI/agent back-and-forth has failed.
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
  if (task.status === 'completed' || task.status === 'cancelled') {
    return apiError('CONFLICT_STATE', `Cannot escalate a ${task.status} task`);
  }

  // Resolve target: explicit id > first org owner
  let targetEmployeeId = parsed.data.targetEmployeeId ?? null;
  if (!targetEmployeeId) {
    const [owner] = await db
      .select()
      .from(employees)
      .where(and(eq(employees.orgId, session.orgId), eq(employees.role, 'owner')))
      .limit(1);
    targetEmployeeId = owner?.id ?? null;
  }

  const [updated] = await db
    .update(tasks)
    .set({
      status: 'escalated',
      ownerEmployeeId: targetEmployeeId ?? task.ownerEmployeeId,
    })
    .where(eq(tasks.id, id))
    .returning();

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'task.escalate',
    resource: 'task',
    resourceId: id,
    payload: {
      reason: parsed.data.reason,
      targetEmployeeId,
      previousOwnerEmployeeId: task.ownerEmployeeId,
    },
  });

  publish({
    type: 'task.status_changed',
    orgId: session.orgId,
    data: { taskId: id, oldStatus: task.status, newStatus: 'escalated', actorId: session.userId },
  });

  return apiOk(updated);
}
