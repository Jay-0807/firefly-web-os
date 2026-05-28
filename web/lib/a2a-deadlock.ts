import 'server-only';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '@/lib/db/client';
import { a2aMessages, a2aDeadlocks } from '@/lib/db/schema';
import { publish } from '@/lib/event-bus';
import { logAction } from '@/lib/audit';

/**
 * Deadlock threshold: if the same `conversation_thread_id` bounces more than
 * this many turns without converging (i.e. no 'accept' / 'commit' / 'handoff'
 * resolution), we pause the thread and summon both humans.
 *
 * 6 total messages == roughly 3 back-and-forths, which matches the 3-round
 * limit documented in PRD §4.3 step [6] and the HITL-point-6 contract.
 */
const DEADLOCK_MESSAGE_THRESHOLD = 6;

/**
 * Terminal status: if the receiver accepted the most recent message, the
 * thread converged and there is no deadlock.
 */
function isConvergedStatus(s: string | null | undefined): boolean {
  return s === 'accepted';
}

export type DeadlockDetection =
  | { deadlocked: false }
  | {
      deadlocked: true;
      deadlockId: string;
      threadId: string;
      participantEmployeeIds: string[];
      rounds: number;
    };

/**
 * Inspect the thread a given message belongs to and, if it shows the "no
 * convergence after N rounds" pattern, record a deadlock event and publish
 * an SSE notification to both participants.
 *
 * Idempotent: if an open deadlock (resolvedAt IS NULL) already exists for
 * the same thread, we return it unchanged.
 */
export async function detectDeadlockForThread(args: {
  orgId: string;
  conversationThreadId: string;
}): Promise<DeadlockDetection> {
  const { orgId, conversationThreadId } = args;

  const rows = await db
    .select()
    .from(a2aMessages)
    .where(
      and(
        eq(a2aMessages.orgId, orgId),
        eq(a2aMessages.conversationThreadId, conversationThreadId)
      )
    )
    .orderBy(desc(a2aMessages.createdAt))
    .limit(20);

  if (rows.length < DEADLOCK_MESSAGE_THRESHOLD) {
    return { deadlocked: false };
  }

  // If the most recent message is already resolved by the receiver, the
  // thread converged — no deadlock even if it had many messages.
  const latest = rows[0];
  if (isConvergedStatus(latest.receiverActionStatus)) {
    return { deadlocked: false };
  }

  // Collect participants (employee ids, not agent ids — humans are the ones
  // who break deadlocks).
  const participantSet = new Set<string>();
  for (const r of rows) {
    if (r.senderEmployeeId) participantSet.add(r.senderEmployeeId);
    if (r.receiverEmployeeId) participantSet.add(r.receiverEmployeeId);
  }
  const participantEmployeeIds = Array.from(participantSet);

  // Need at least two distinct humans for a "deadlock" to be meaningful.
  if (participantEmployeeIds.length < 2) return { deadlocked: false };

  // Check for an already-open deadlock record on this thread.
  const existing = await db
    .select()
    .from(a2aDeadlocks)
    .where(
      and(
        eq(a2aDeadlocks.orgId, orgId),
        eq(a2aDeadlocks.conversationThreadId, conversationThreadId),
        sql`${a2aDeadlocks.resolvedAt} IS NULL`
      )
    )
    .limit(1);

  if (existing[0]) {
    return {
      deadlocked: true,
      deadlockId: existing[0].id,
      threadId: conversationThreadId,
      participantEmployeeIds,
      rounds: rows.length,
    };
  }

  // Synthesize a topic summary from the first message of the thread.
  const firstMessage = rows[rows.length - 1];
  const topic = firstMessage.summary ?? firstMessage.body?.slice(0, 120) ?? '(no topic)';

  const [created] = await db
    .insert(a2aDeadlocks)
    .values({
      orgId,
      conversationThreadId,
      topic,
      roundsCount: rows.length,
      participantEmployeeIds,
    })
    .returning();

  await logAction({
    orgId,
    actorType: 'system',
    actorId: created.id,
    action: 'a2a.deadlock_detected',
    resource: 'a2a_deadlock',
    resourceId: created.id,
    payload: { threadId: conversationThreadId, rounds: rows.length, participants: participantEmployeeIds },
  });

  publish({
    type: 'a2a.deadlock_detected',
    orgId,
    data: {
      threadId: conversationThreadId,
      participantEmployeeIds,
      rounds: rows.length,
    },
  });

  return {
    deadlocked: true,
    deadlockId: created.id,
    threadId: conversationThreadId,
    participantEmployeeIds,
    rounds: rows.length,
  };
}

/**
 * Mark a deadlock resolved. The resolving human chooses one of:
 *   - `accept_last`: treat the most recent message as accepted by the receiver
 *   - `drop`: abandon the thread (no winning message)
 *   - `escalate`: escalate to a higher-level human (handled by the API route)
 */
export async function resolveDeadlock(args: {
  orgId: string;
  deadlockId: string;
  resolvedByEmployeeId: string;
  action: 'accept_last' | 'drop' | 'escalate';
}) {
  const [updated] = await db
    .update(a2aDeadlocks)
    .set({
      resolvedAt: new Date(),
      resolutionBy: args.resolvedByEmployeeId,
      resolutionAction: args.action,
    })
    .where(eq(a2aDeadlocks.id, args.deadlockId))
    .returning();

  if (!updated) return null;

  if (args.action === 'accept_last') {
    const [latest] = await db
      .select()
      .from(a2aMessages)
      .where(eq(a2aMessages.conversationThreadId, updated.conversationThreadId))
      .orderBy(desc(a2aMessages.createdAt))
      .limit(1);
    if (latest) {
      await db
        .update(a2aMessages)
        .set({
          receiverActionStatus: 'accepted',
          receiverActionBy: args.resolvedByEmployeeId,
          receiverActionAt: new Date(),
        })
        .where(eq(a2aMessages.id, latest.id));
    }
  }

  await logAction({
    orgId: args.orgId,
    actorType: 'human',
    actorId: args.resolvedByEmployeeId,
    action: 'a2a.deadlock.resolve',
    resource: 'a2a_deadlock',
    resourceId: args.deadlockId,
    payload: { action: args.action },
  });

  return updated;
}
