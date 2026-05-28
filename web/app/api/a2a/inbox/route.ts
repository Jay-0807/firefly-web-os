import { desc, eq, or, and } from 'drizzle-orm';
import { requireSession, UnauthenticatedError } from '@/lib/session';
import { db } from '@/lib/db/client';
import { a2aMessages } from '@/lib/db/schema';
import { apiError, apiOk } from '@/lib/api-server';

export async function GET() {
  let session;
  try {
    session = await requireSession();
  } catch (e) {
    if (e instanceof UnauthenticatedError) return apiError('UNAUTHENTICATED', 'Sign in required');
    throw e;
  }

  const rows = await db
    .select()
    .from(a2aMessages)
    .where(
      and(
        eq(a2aMessages.orgId, session.orgId),
        or(
          eq(a2aMessages.senderEmployeeId, session.employeeId),
          eq(a2aMessages.receiverEmployeeId, session.employeeId)
        )
      )
    )
    .orderBy(desc(a2aMessages.createdAt))
    .limit(100);

  const pendingSender = rows.filter(
    (r) => r.senderEmployeeId === session.employeeId && r.senderApprovalStatus === 'pending'
  );
  const pendingReceiver = rows.filter(
    (r) =>
      r.receiverEmployeeId === session.employeeId &&
      r.senderApprovalStatus !== 'pending' &&
      r.senderApprovalStatus !== 'rejected' &&
      r.receiverActionRequired &&
      r.receiverActionStatus === 'pending'
  );
  const recent = rows.slice(0, 20);

  return apiOk({
    viewerEmployeeId: session.employeeId,
    pendingSenderApproval: pendingSender,
    pendingReceiverAction: pendingReceiver,
    recent,
  });
}
