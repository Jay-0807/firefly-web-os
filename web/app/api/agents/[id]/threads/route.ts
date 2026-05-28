import { NextRequest } from 'next/server';
import { and, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { requireSession, UnauthenticatedError } from '@/lib/session';
import { db } from '@/lib/db/client';
import { agents, employees, a2aMessages } from '@/lib/db/schema';
import { apiError, apiOk } from '@/lib/api-server';

/**
 * GET /api/agents/:id/threads — agent mesh thread index (api.md §4.0a).
 *
 * Returns every a2a conversation thread this agent has participated in
 * (as sender OR receiver), with the latest message + counterpart names +
 * total message count. Sorted by lastActiveAt desc.
 *
 * Auth:
 *   - Owner of the agent (always)
 *   - owner / admin / auditor org role (oversight)
 */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch (e) {
    if (e instanceof UnauthenticatedError) return apiError('UNAUTHENTICATED', 'Sign in required');
    throw e;
  }

  const { id } = await ctx.params;

  const [agent] = await db
    .select()
    .from(agents)
    .where(and(eq(agents.id, id), eq(agents.orgId, session.orgId)))
    .limit(1);
  if (!agent) return apiError('NOT_FOUND', 'Agent not found');

  const isPrivileged = ['owner', 'admin', 'auditor'].includes(session.role);
  if (!isPrivileged && agent.ownerEmployeeId !== session.employeeId) {
    return apiError('FORBIDDEN', 'You can only view your own agent mesh');
  }

  // ---- 1. Pull recent messages with column projection (Step D batch-2 P4) ----
  // Trim to just the columns the response shape needs. The full row used to
  // pull body / authorityScope / 8 approval+action fields / deadline /
  // relatedTaskId etc. — ~5x the bytes per row.
  const agentParticipated = and(
    eq(a2aMessages.orgId, session.orgId),
    or(eq(a2aMessages.senderAgentId, id), eq(a2aMessages.receiverAgentId, id)),
  );

  // 500 is enough headroom for an active agent's recent activity; counts
  // come from a separate SQL group-by (step 2b) so they're accurate even
  // when older messages exceed this limit.
  const messages = await db
    .select({
      id: a2aMessages.id,
      conversationThreadId: a2aMessages.conversationThreadId,
      type: a2aMessages.type,
      summary: a2aMessages.summary,
      structuredData: a2aMessages.structuredData,
      senderAgentId: a2aMessages.senderAgentId,
      senderEmployeeId: a2aMessages.senderEmployeeId,
      receiverAgentId: a2aMessages.receiverAgentId,
      receiverEmployeeId: a2aMessages.receiverEmployeeId,
      createdAt: a2aMessages.createdAt,
    })
    .from(a2aMessages)
    .where(agentParticipated)
    .orderBy(desc(a2aMessages.createdAt))
    .limit(500);

  // ---- 2. First-wins per thread (DESC ordering → first hit is latest) ----
  type Msg = (typeof messages)[number];
  const latestByThread = new Map<string, Msg>();
  for (const m of messages) {
    if (!latestByThread.has(m.conversationThreadId)) {
      latestByThread.set(m.conversationThreadId, m);
    }
  }

  // ---- 2b. SQL GROUP BY for accurate per-thread counts (not capped by 500) ----
  const countRows = await db
    .select({
      threadId: a2aMessages.conversationThreadId,
      count: sql<number>`count(*)::int`,
    })
    .from(a2aMessages)
    .where(agentParticipated)
    .groupBy(a2aMessages.conversationThreadId);
  const countByThread = new Map(countRows.map((r) => [r.threadId, r.count]));

  // ---- 3. Batch-fetch participant employee + agent names ----
  const employeeIds = new Set<string>();
  const agentIds = new Set<string>();
  for (const m of messages) {
    if (m.senderEmployeeId) employeeIds.add(m.senderEmployeeId);
    if (m.receiverEmployeeId) employeeIds.add(m.receiverEmployeeId);
    if (m.senderAgentId) agentIds.add(m.senderAgentId);
    if (m.receiverAgentId) agentIds.add(m.receiverAgentId);
  }

  const [emps, ags] = await Promise.all([
    employeeIds.size
      ? db
          .select({ id: employees.id, name: employees.name })
          .from(employees)
          .where(inArray(employees.id, Array.from(employeeIds)))
      : Promise.resolve([]),
    agentIds.size
      ? db
          .select({ id: agents.id, name: agents.name })
          .from(agents)
          .where(inArray(agents.id, Array.from(agentIds)))
      : Promise.resolve([]),
  ]);
  const empName = new Map(emps.map((e) => [e.id, e.name]));
  const agName = new Map(ags.map((a) => [a.id, a.name]));

  // ---- 4. Shape per-thread response ----
  type StructuredKindLike = {
    kind?: unknown;
    sopName?: unknown;
  };
  const threads = Array.from(latestByThread.entries())
    .map(([threadId, latest]) => {
      const sd = (latest.structuredData ?? null) as StructuredKindLike | null;
      const kind = sd && typeof sd.kind === 'string' ? sd.kind : null;
      const sopName = sd && typeof sd.sopName === 'string' ? sd.sopName : null;
      return {
        threadId,
        messageCount: countByThread.get(threadId) ?? 0,
        lastActiveAt: latest.createdAt.toISOString(),
        latest: {
          id: latest.id,
          type: latest.type,
          summary: latest.summary,
          senderEmployeeName: latest.senderEmployeeId ? empName.get(latest.senderEmployeeId) ?? null : null,
          senderAgentName: latest.senderAgentId ? agName.get(latest.senderAgentId) ?? null : null,
          receiverEmployeeName: latest.receiverEmployeeId ? empName.get(latest.receiverEmployeeId) ?? null : null,
          receiverAgentName: latest.receiverAgentId ? agName.get(latest.receiverAgentId) ?? null : null,
          isMine: latest.senderAgentId === id,
          kind,
          sopName,
        },
      };
    })
    .sort((a, b) => (a.lastActiveAt < b.lastActiveAt ? 1 : -1));

  return apiOk({ agentId: id, threads });
}
