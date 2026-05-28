import { NextRequest } from 'next/server';
import { asc, eq, and, inArray } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { a2aMessages, employees, agents } from '@/lib/db/schema';
import { apiError, apiOk } from '@/lib/api-server';

export async function GET(_req: NextRequest, ctx: { params: Promise<{ threadId: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  const { threadId } = await ctx.params;

  const messages = await db
    .select()
    .from(a2aMessages)
    .where(
      and(eq(a2aMessages.orgId, session.orgId), eq(a2aMessages.conversationThreadId, threadId))
    )
    .orderBy(asc(a2aMessages.createdAt));

  if (messages.length === 0) return apiError('NOT_FOUND', 'Thread not found');

  // Scope guard: non-privileged users can see only threads they participated in.
  const isPrivileged = ['owner', 'admin', 'auditor'].includes(session.role);
  const participantIds = new Set<string>();
  for (const m of messages) {
    if (m.senderEmployeeId) participantIds.add(m.senderEmployeeId);
    if (m.receiverEmployeeId) participantIds.add(m.receiverEmployeeId);
  }
  if (!isPrivileged && !participantIds.has(session.employeeId)) {
    return apiError('FORBIDDEN', 'You did not participate in this thread');
  }

  // Batch-load employee + agent names for the participants so UI doesn't fan-out per message.
  const employeeIds = Array.from(participantIds);
  const agentIds = Array.from(
    new Set(messages.flatMap((m) => [m.senderAgentId, m.receiverAgentId]).filter((x): x is string => !!x))
  );

  const [emps, ags] = await Promise.all([
    employeeIds.length
      ? db.select().from(employees).where(inArray(employees.id, employeeIds))
      : Promise.resolve([]),
    agentIds.length ? db.select().from(agents).where(inArray(agents.id, agentIds)) : Promise.resolve([]),
  ]);

  return apiOk({
    threadId,
    messages,
    employees: emps.map((e) => ({ id: e.id, name: e.name, title: e.title, avatarUrl: e.avatarUrl })),
    agents: ags.map((a) => ({ id: a.id, name: a.name, status: a.status })),
  });
}
