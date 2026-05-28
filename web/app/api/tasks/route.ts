import { NextRequest } from 'next/server';
import { z } from 'zod';
import { and, desc, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { tasks, agents } from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';
import { publish } from '@/lib/event-bus';

export async function GET(req: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  const url = new URL(req.url);
  const status = url.searchParams.get('status');
  const ownerEmployeeId = url.searchParams.get('ownerEmployeeId');
  const scope = url.searchParams.get('scope'); // 'me' | 'all'

  const VALID_STATUSES = [
    'pending',
    'in_progress',
    'awaiting_submit',
    'under_review',
    'returned',
    'completed',
    'escalated',
    'cancelled',
  ] as const;
  type TaskStatus = (typeof VALID_STATUSES)[number];

  const conditions = [eq(tasks.orgId, session.orgId)];
  if (status && (VALID_STATUSES as readonly string[]).includes(status)) {
    conditions.push(eq(tasks.status, status as TaskStatus));
  }
  if (scope === 'me' || ownerEmployeeId === 'me') {
    conditions.push(eq(tasks.ownerEmployeeId, session.employeeId));
  } else if (ownerEmployeeId) {
    conditions.push(eq(tasks.ownerEmployeeId, ownerEmployeeId));
  }

  const rows = await db
    .select()
    .from(tasks)
    .where(and(...conditions))
    .orderBy(desc(tasks.createdAt))
    .limit(50);

  return apiOk(rows);
}

const CreateBody = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(4000).optional(),
  assigneeAgentId: z.string().uuid().optional(),
  parentTaskId: z.string().uuid().optional(),
  budgetTokens: z.number().int().positive().optional(),
});

export async function POST(req: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }

  const parsed = CreateBody.safeParse(await req.json());
  if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');

  let ownerEmployeeId = session.employeeId;
  let assigneeAgentId = parsed.data.assigneeAgentId;

  if (assigneeAgentId) {
    const [ag] = await db
      .select()
      .from(agents)
      .where(and(eq(agents.id, assigneeAgentId), eq(agents.orgId, session.orgId)))
      .limit(1);
    if (!ag) return apiError('NOT_FOUND', 'Assignee agent not found');
    ownerEmployeeId = ag.ownerEmployeeId;
  } else {
    // default: assign to the caller's own agent
    const [myAgent] = await db
      .select()
      .from(agents)
      .where(eq(agents.ownerEmployeeId, session.employeeId))
      .limit(1);
    assigneeAgentId = myAgent?.id;
  }

  const rootTaskId = parsed.data.parentTaskId ?? undefined;

  const [row] = await db
    .insert(tasks)
    .values({
      orgId: session.orgId,
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      ownerEmployeeId,
      assigneeAgentId,
      parentTaskId: parsed.data.parentTaskId ?? null,
      rootTaskId: rootTaskId ?? null,
      status: 'pending',
      budgetTokens: parsed.data.budgetTokens ?? null,
    })
    .returning();

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'task.create',
    resource: 'task',
    resourceId: row.id,
    payload: { title: row.title },
  });

  publish({
    type: 'task.status_changed',
    orgId: session.orgId,
    data: { taskId: row.id, oldStatus: 'none', newStatus: 'pending', actorId: session.userId },
  });

  return apiOk(row);
}
