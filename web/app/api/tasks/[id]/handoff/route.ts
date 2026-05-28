import { NextRequest } from 'next/server';
import { z } from 'zod';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { tasks, sops, agents, a2aMessages, employees } from '@/lib/db/schema';
import type { SopGraph } from '@/lib/db/schema/workflow';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';
import { publish } from '@/lib/event-bus';
import { randomUUID } from 'node:crypto';

/**
 * POST /api/tasks/:id/handoff
 *
 * HITL point 11 (W7a, MVP — see ideation §6 + api.md §6.4).
 *
 * Dispatches the upstream task's output to one or more downstream SOP nodes.
 * For each accepted target this:
 *   1. creates a new in_progress `tasks` row owned by the target employee
 *   2. inserts an `a2a_messages` row of type=handoff (sender pre-approved,
 *      receiver action pending) linking upstream to downstream
 *   3. publishes task.status_changed + a2a.message.created
 *
 * The reviewer's POST /review approve call is a separate roundtrip — the
 * frontend orchestrates handoff → review so a partial-failure handoff does
 * not silently complete the upstream task.
 */
const Body = z.object({
  targets: z
    .array(
      z.object({
        employeeId: z.string().uuid(),
        sopNodeId: z.string().uuid(),
      })
    )
    .min(1)
    .max(20),
  note: z.string().max(2000).optional(),
});

const ALLOWED_UPSTREAM_STATUSES = [
  'in_progress',
  'awaiting_submit',
  'under_review',
  'completed',
] as const;

type TaskStatus =
  | 'pending'
  | 'in_progress'
  | 'awaiting_submit'
  | 'under_review'
  | 'returned'
  | 'completed'
  | 'escalated'
  | 'cancelled';

const DUPLICATE_BLOCKING_STATUSES: readonly TaskStatus[] = [
  'pending',
  'in_progress',
  'awaiting_submit',
  'under_review',
] as const;

function summarizeOutput(output: unknown): string {
  if (output == null) return '';
  if (typeof output === 'string') return output.slice(0, 500);
  try {
    return JSON.stringify(output).slice(0, 500);
  } catch {
    return String(output).slice(0, 500);
  }
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  const { id } = await ctx.params;

  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) {
    return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');
  }

  const [task] = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.id, id), eq(tasks.orgId, session.orgId)))
    .limit(1);
  if (!task) return apiError('NOT_FOUND', 'Task not found');

  // Permission: task owner or any reviewer (manager+).
  const isOwner = task.ownerEmployeeId === session.employeeId;
  const isReviewer = ['owner', 'admin', 'manager'].includes(session.role);
  if (!isOwner && !isReviewer) {
    return apiError('FORBIDDEN', 'Not allowed to dispatch handoff');
  }

  if (!ALLOWED_UPSTREAM_STATUSES.includes(task.status as typeof ALLOWED_UPSTREAM_STATUSES[number])) {
    return apiError('CONFLICT_STATE', `Cannot dispatch handoff while task is ${task.status}`);
  }

  if (!task.sopNodeId) {
    return apiError('CONFLICT_STATE', 'Task is not part of any SOP');
  }

  // Load owning SOP + verify all target sopNodeIds are legitimate downstream
  // neighbours of the upstream node (defense in depth — frontend should only
  // ever send these, but a malicious caller could craft any uuid).
  const publishedSops = await db
    .select()
    .from(sops)
    .where(and(eq(sops.orgId, session.orgId), eq(sops.status, 'published')));

  let owningSop: typeof publishedSops[number] | null = null;
  let currentNode: SopGraph['nodes'][number] | null = null;
  for (const sop of publishedSops) {
    const node = sop.graph.nodes.find((n) => n.id === task.sopNodeId);
    if (node) {
      owningSop = sop;
      currentNode = node;
      break;
    }
  }
  if (!owningSop || !currentNode) {
    return apiError('CONFLICT_STATE', 'Task SOP node not found in any published SOP');
  }

  const allowedTargetNodeIds = new Set(
    owningSop.graph.edges
      .filter((e) => e.source === currentNode!.id)
      .map((e) => e.target)
  );

  for (const t of parsed.data.targets) {
    if (!allowedTargetNodeIds.has(t.sopNodeId)) {
      return apiError(
        'VALIDATION_FAILED',
        `sopNodeId ${t.sopNodeId} is not a downstream neighbour of the task's node`
      );
    }
  }

  // Resolve receiver agents up-front (one per target employee).
  const targetEmployeeIds = Array.from(new Set(parsed.data.targets.map((t) => t.employeeId)));
  const receiverAgentRows = targetEmployeeIds.length
    ? await db
        .select({ id: agents.id, ownerEmployeeId: agents.ownerEmployeeId })
        .from(agents)
        .where(
          and(
            eq(agents.orgId, session.orgId),
            inArray(agents.ownerEmployeeId, targetEmployeeIds)
          )
        )
    : [];
  const agentByEmployee = new Map(receiverAgentRows.map((r) => [r.ownerEmployeeId, r.id]));

  // Verify target employees exist in this org (silently drop strangers).
  const targetEmployeeRows = targetEmployeeIds.length
    ? await db
        .select({ id: employees.id })
        .from(employees)
        .where(
          and(eq(employees.orgId, session.orgId), inArray(employees.id, targetEmployeeIds))
        )
    : [];
  const validEmployeeIds = new Set(targetEmployeeRows.map((r) => r.id));

  const upstreamSummary = summarizeOutput(task.output);
  const handoffNote = parsed.data.note?.trim();

  type Result = {
    employeeId: string;
    sopNodeId: string;
    status: 'dispatched' | 'skipped_duplicate' | 'no_agent' | 'unknown_employee' | 'failed';
    newTaskId?: string;
    a2aMessageId?: string;
    reason?: string;
  };
  const results: Result[] = [];

  await db.transaction(async (tx) => {
    for (const target of parsed.data.targets) {
      if (!validEmployeeIds.has(target.employeeId)) {
        results.push({ ...target, status: 'unknown_employee', reason: 'Employee not in this org' });
        continue;
      }

      // Duplicate check inside the tx so two concurrent dispatches cannot both
      // win. Postgres's READ COMMITTED is the default — fine here because the
      // overlap window is small and the worst case (a duplicate slipping in)
      // is harmless: the receiver just sees two cards instead of one.
      const dupes = await tx
        .select({ id: tasks.id })
        .from(tasks)
        .where(
          and(
            eq(tasks.orgId, session.orgId),
            eq(tasks.ownerEmployeeId, target.employeeId),
            eq(tasks.sopNodeId, target.sopNodeId),
            inArray(tasks.status, DUPLICATE_BLOCKING_STATUSES)
          )
        )
        .limit(1);

      if (dupes.length > 0) {
        results.push({
          ...target,
          status: 'skipped_duplicate',
          reason: 'Recipient already has an active task on this node',
        });
        continue;
      }

      const downstreamLabel =
        owningSop!.graph.nodes.find((n) => n.id === target.sopNodeId)?.data.label ?? 'next step';
      const receiverAgentId = agentByEmployee.get(target.employeeId) ?? null;

      try {
        const [newTask] = await tx
          .insert(tasks)
          .values({
            orgId: session.orgId,
            parentTaskId: task.id,
            rootTaskId: task.rootTaskId ?? task.id,
            title: `→ ${downstreamLabel}`,
            description: `Handoff from: ${task.title}`,
            ownerEmployeeId: target.employeeId,
            assigneeAgentId: receiverAgentId,
            status: 'in_progress',
            sopNodeId: target.sopNodeId,
            // Decomposition jsonb is the canonical place for "where did this
            // task come from" provenance — already used by /decompose. Reusing
            // it keeps the lineage queryable from one column.
            decomposition: {
              source: 'handoff',
              upstreamTaskId: task.id,
              upstreamOutput: task.output,
              dispatchedBy: session.employeeId,
              note: handoffNote ?? null,
            },
          })
          .returning({ id: tasks.id });

        const threadId = randomUUID();
        const summary =
          handoffNote && handoffNote.length > 0
            ? handoffNote
            : `Handoff to ${downstreamLabel}: ${task.title}`;

        const [newMsg] = await tx
          .insert(a2aMessages)
          .values({
            orgId: session.orgId,
            conversationThreadId: threadId,
            type: 'handoff',
            senderAgentId: task.assigneeAgentId,
            senderEmployeeId: task.ownerEmployeeId,
            authorityScope: ['handoff'],
            receiverAgentId,
            receiverEmployeeId: target.employeeId,
            summary,
            body: upstreamSummary,
            structuredData: {
              upstreamTaskId: task.id,
              upstreamOutput: task.output,
              downstreamSopNodeId: target.sopNodeId,
              newTaskId: newTask.id,
            },
            senderApprovalRequired: true,
            senderApprovalStatus: 'approved',
            senderApprovalBy: session.employeeId,
            senderApprovalAt: new Date(),
            receiverActionRequired: true,
            receiverActionStatus: 'pending',
            relatedTaskId: newTask.id,
            relatedSopNodeId: target.sopNodeId,
          })
          .returning({ id: a2aMessages.id });

        results.push({
          ...target,
          status: 'dispatched',
          newTaskId: newTask.id,
          a2aMessageId: newMsg.id,
        });
      } catch (err) {
        results.push({
          ...target,
          status: 'failed',
          reason: err instanceof Error ? err.message : String(err),
        });
        // Re-throw to abort the entire transaction — the alternative (silently
        // continuing) would leave a partial mesh and the reviewer's UI in a
        // confusing state.
        throw err;
      }
    }
  });

  // Out-of-tx side effects (events, audit). These are best-effort: failure
  // here would not roll the dispatched tasks back, so we keep them lightweight.
  // sql tag silence: imported even when not used yet.
  void sql;

  let dispatched = 0;
  let skipped = 0;
  for (const r of results) {
    if (r.status === 'dispatched') {
      dispatched++;
      publish({
        type: 'task.status_changed',
        orgId: session.orgId,
        data: {
          taskId: r.newTaskId!,
          oldStatus: '',
          newStatus: 'in_progress',
          actorId: session.userId,
        },
      });
      publish({
        type: 'a2a.message.created',
        orgId: session.orgId,
        data: {
          messageId: r.a2aMessageId!,
          threadId: r.a2aMessageId!,
          senderEmployeeId: task.ownerEmployeeId ?? '',
          receiverEmployeeId: r.employeeId,
          summary: handoffNote ?? `Handoff: ${task.title}`,
          type: 'handoff',
        },
      });
    } else if (r.status === 'skipped_duplicate') {
      skipped++;
    }
  }

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'task.handoff.dispatch',
    resource: 'task',
    resourceId: id,
    payload: { results, note: handoffNote ?? null },
  });

  const partial = results.some(
    (r) => r.status === 'failed' || r.status === 'no_agent' || r.status === 'unknown_employee'
  );

  return apiOk(
    {
      dispatched,
      skipped_duplicate: skipped,
      results,
    },
    partial ? { partialFailure: true } : undefined
  );
}
