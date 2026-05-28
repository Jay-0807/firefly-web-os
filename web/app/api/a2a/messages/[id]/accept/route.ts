import { NextRequest } from 'next/server';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { a2aMessages } from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';
import { runReceiverAutoDispatch } from '@/lib/ai/auto-dispatch';

// HITL point 5: receiver employee accepts or rejects an A2A request.
//
// On accept (with autoDispatch !== false), the receiver agent is fired
// non-interactively with the framing of the incoming message. See
// api.md §4.0b and lib/ai/auto-dispatch.ts.
const Body = z.object({
  decision: z.enum(['accept', 'reject']),
  note: z.string().max(2000).optional(),
  autoDispatch: z.boolean().optional(),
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

  const [msg] = await db
    .select()
    .from(a2aMessages)
    .where(and(eq(a2aMessages.id, id), eq(a2aMessages.orgId, session.orgId)))
    .limit(1);
  if (!msg) return apiError('NOT_FOUND', 'Message not found');
  if (msg.receiverEmployeeId !== session.employeeId) {
    return apiError('FORBIDDEN', 'Only the receiver owner can accept or reject');
  }
  if (!msg.receiverActionRequired) {
    return apiError('CONFLICT_STATE', 'This message does not require recipient action');
  }
  if (msg.receiverActionStatus !== 'pending') {
    return apiError('CONFLICT_STATE', 'Already actioned');
  }

  const [updated] = await db
    .update(a2aMessages)
    .set({
      receiverActionStatus: parsed.data.decision === 'accept' ? 'accepted' : 'rejected',
      receiverActionBy: session.employeeId,
      receiverActionAt: new Date(),
    })
    .where(eq(a2aMessages.id, id))
    .returning();

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: `a2a.${parsed.data.decision}`,
    resource: 'a2a_message',
    resourceId: id,
    payload: { note: parsed.data.note },
  });

  // Fire-and-forget: invoke the receiver agent non-interactively so the
  // accepted message actually reaches the agent runtime, not just the DB.
  // Default ON; callers may pass autoDispatch:false to opt out (e.g. tests).
  if (parsed.data.decision === 'accept' && parsed.data.autoDispatch !== false) {
    setImmediate(() => {
      void runReceiverAutoDispatch(id, session.orgId);
    });
  }

  return apiOk(updated);
}
