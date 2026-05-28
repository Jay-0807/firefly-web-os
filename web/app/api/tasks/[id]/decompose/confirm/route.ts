import { NextRequest } from 'next/server';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { tasks, agents } from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';
import { publish } from '@/lib/event-bus';

// HITL point 1: the task owner confirms the decomposition before any
// subtasks become real work. Until this point, the decomposition is a draft
// stored in `tasks.decomposition` (JSONB).
const Body = z.object({
  acceptedIndices: z
    .array(z.number().int().nonnegative())
    .describe('0-based indices of the subtasks the owner accepted.')
    .min(1),
  edits: z
    .record(
      z.string(),
      z.object({
        title: z.string().optional(),
        description: z.string().optional(),
        assigneeEmployeeId: z.string().uuid().optional(),
      })
    )
    .optional(),
});

type Decomposition = {
  reasoning?: string;
  subtasks?: Array<{
    title: string;
    description: string;
    assigneeEmployeeId?: string | null;
    assigneeEmployeeEmail?: string;
    dependsOn?: number[];
  }>;
};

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

  const [parent] = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.id, id), eq(tasks.orgId, session.orgId)))
    .limit(1);
  if (!parent) return apiError('NOT_FOUND', 'Task not found');
  if (parent.ownerEmployeeId !== session.employeeId && !['owner', 'admin'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only the task owner (or an admin) can confirm decomposition');
  }
  const decomposition = parent.decomposition as Decomposition | null;
  if (!decomposition?.subtasks?.length) {
    return apiError('CONFLICT_STATE', 'No decomposition available. Call /decompose first.');
  }

  const picked = parsed.data.acceptedIndices
    .filter((i) => decomposition.subtasks && i < decomposition.subtasks.length)
    .map((i) => ({ index: i, sub: decomposition.subtasks![i] }));

  if (picked.length === 0) return apiError('VALIDATION_FAILED', 'No valid subtasks selected');

  const rootId = parent.rootTaskId ?? parent.id;

  const createdIds: string[] = [];
  for (const { index, sub } of picked) {
    const edit = parsed.data.edits?.[String(index)];
    const title = edit?.title ?? sub.title;
    const description = edit?.description ?? sub.description;
    const ownerEmployeeId = edit?.assigneeEmployeeId ?? sub.assigneeEmployeeId ?? null;

    let assigneeAgentId: string | undefined = undefined;
    if (ownerEmployeeId) {
      const [ag] = await db
        .select()
        .from(agents)
        .where(eq(agents.ownerEmployeeId, ownerEmployeeId))
        .limit(1);
      assigneeAgentId = ag?.id;
    }

    const [child] = await db
      .insert(tasks)
      .values({
        orgId: session.orgId,
        parentTaskId: parent.id,
        rootTaskId: rootId,
        title,
        description,
        ownerEmployeeId,
        assigneeAgentId,
        status: 'pending',
      })
      .returning();
    createdIds.push(child.id);

    publish({
      type: 'task.status_changed',
      orgId: session.orgId,
      data: { taskId: child.id, oldStatus: 'none', newStatus: 'pending', actorId: session.userId },
    });
  }

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'task.decompose.confirm',
    resource: 'task',
    resourceId: id,
    payload: { acceptedCount: picked.length, createdIds },
  });

  return apiOk({ parentTaskId: id, createdTaskIds: createdIds });
}
