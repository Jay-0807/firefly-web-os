import { NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { a2aMessages } from '@/lib/db/schema';
import { apiError, apiOk } from '@/lib/api-server';
import { logAction } from '@/lib/audit';
import { publish } from '@/lib/event-bus';

// HITL point 4: sender employee approves outgoing A2A message
export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  const { id } = await ctx.params;

  const [msg] = await db
    .select()
    .from(a2aMessages)
    .where(and(eq(a2aMessages.id, id), eq(a2aMessages.orgId, session.orgId)))
    .limit(1);
  if (!msg) return apiError('NOT_FOUND', 'Message not found');
  if (msg.senderEmployeeId !== session.employeeId) {
    return apiError('FORBIDDEN', 'Only the sender owner can approve');
  }
  if (msg.senderApprovalStatus !== 'pending') {
    return apiError('CONFLICT_STATE', 'Message is not awaiting sender approval');
  }

  const [updated] = await db
    .update(a2aMessages)
    .set({
      senderApprovalStatus: 'approved',
      senderApprovalBy: session.employeeId,
      senderApprovalAt: new Date(),
    })
    .where(eq(a2aMessages.id, id))
    .returning();

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'a2a.approve',
    resource: 'a2a_message',
    resourceId: id,
  });

  publish({
    type: 'a2a.message.approved',
    orgId: session.orgId,
    data: { messageId: id },
  });
  if (msg.receiverEmployeeId) {
    publish({
      type: 'a2a.message.received',
      orgId: session.orgId,
      data: { messageId: id, receiverEmployeeId: msg.receiverEmployeeId },
    });
  }

  return apiOk(updated);
}
