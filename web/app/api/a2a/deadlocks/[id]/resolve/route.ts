import { NextRequest } from 'next/server';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { a2aDeadlocks } from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { resolveDeadlock } from '@/lib/a2a-deadlock';

// HITL point 6: a human participant (or an admin) resolves the deadlock.
const Body = z.object({
  action: z.enum(['accept_last', 'drop', 'escalate']),
  note: z.string().max(2000).optional(),
});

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

  const [lock] = await db
    .select()
    .from(a2aDeadlocks)
    .where(and(eq(a2aDeadlocks.id, id), eq(a2aDeadlocks.orgId, session.orgId)))
    .limit(1);
  if (!lock) return apiError('NOT_FOUND', 'Deadlock not found');
  if (lock.resolvedAt) return apiError('CONFLICT_STATE', 'Deadlock already resolved');

  const participants = lock.participantEmployeeIds ?? [];
  const isParticipant = participants.includes(session.employeeId);
  const isPrivileged = ['owner', 'admin'].includes(session.role);
  if (!isParticipant && !isPrivileged) {
    return apiError('FORBIDDEN', 'Only participants or admins can resolve this deadlock');
  }

  const updated = await resolveDeadlock({
    orgId: session.orgId,
    deadlockId: id,
    resolvedByEmployeeId: session.employeeId,
    action: parsed.data.action,
  });

  return apiOk(updated);
}
