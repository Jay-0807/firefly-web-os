import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { a2aDeadlocks, a2aMessages } from '@/lib/db/schema';
import { apiError, apiOk } from '@/lib/api-server';

/**
 * List open deadlocks where the current employee is a participant.
 * Owners/admins see all open deadlocks in the org.
 */
export async function GET() {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }

  const isPrivileged = ['owner', 'admin'].includes(session.role);

  const rows = await db
    .select()
    .from(a2aDeadlocks)
    .where(
      and(
        eq(a2aDeadlocks.orgId, session.orgId),
        sql`${a2aDeadlocks.resolvedAt} IS NULL`
      )
    )
    .orderBy(desc(a2aDeadlocks.createdAt))
    .limit(50);

  const visible = isPrivileged
    ? rows
    : rows.filter((r) => (r.participantEmployeeIds ?? []).includes(session.employeeId));

  // Attach last message summary for each deadlock
  const threadIds = visible.map((r) => r.conversationThreadId);
  const lastMessages = threadIds.length
    ? await db
        .select()
        .from(a2aMessages)
        .where(
          and(
            eq(a2aMessages.orgId, session.orgId),
            inArray(a2aMessages.conversationThreadId, threadIds)
          )
        )
        .orderBy(desc(a2aMessages.createdAt))
    : [];
  const lastByThread = new Map<string, (typeof lastMessages)[number]>();
  for (const m of lastMessages) {
    if (!lastByThread.has(m.conversationThreadId)) {
      lastByThread.set(m.conversationThreadId, m);
    }
  }

  return apiOk(
    visible.map((r) => ({
      ...r,
      latestMessage: lastByThread.get(r.conversationThreadId) ?? null,
    }))
  );
}
