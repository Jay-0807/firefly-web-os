import { NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { employees } from '@/lib/db/schema';
import { apiError, apiOk } from '@/lib/api-server';
import { logAction } from '@/lib/audit';
import { auth } from '@/lib/auth/server';
import { generateDraftPassword } from '@/lib/utils/draft-password';

/**
 * Admin-triggered password reset for a managed employee.
 *
 * This is NOT the self-service "forgot password → email magic link" flow
 * (settings contract §4 covers only self-service `change-password` which
 * requires the *current* password). The organization provisioning model
 * is: admins create employee rows with initial passwords (see
 * `auth-provisioning.ts#createUserForEmployee`) and hand them out IRL. When
 * a member forgets their password, an admin regenerates one here and
 * passes it on through a trusted channel.
 *
 * We bypass the `change-password` endpoint on purpose — that endpoint
 * requires knowing the current password, which is exactly what's lost.
 * Instead we reach through `auth.$context` to the internal adapter, hash
 * the new password with Better Auth's own hasher (not our own bcrypt) and
 * overwrite the credential account row. This matches the path Better Auth
 * takes internally for reset-password-via-token, minus the email token.
 *
 * Returns the cleartext password ONCE so the admin can copy/paste it to
 * the employee. We never persist the cleartext anywhere.
 */
export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  if (!['owner', 'admin'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only owners/admins can reset member passwords');
  }

  const { id } = await ctx.params;
  const [emp] = await db
    .select()
    .from(employees)
    .where(and(eq(employees.id, id), eq(employees.orgId, session.orgId)))
    .limit(1);
  if (!emp) return apiError('NOT_FOUND', 'Employee not found');
  if (!emp.userId) {
    return apiError('CONFLICT_STATE', 'This member has no linked login account');
  }

  const newPassword = generateDraftPassword();
  const authCtx = await auth.$context;
  const accounts = await authCtx.internalAdapter.findAccounts(emp.userId);
  const credential = accounts.find((a) => a.providerId === 'credential' && a.password);
  if (!credential) {
    return apiError('CONFLICT_STATE', 'This member signs in via SSO, not password');
  }
  const passwordHash = await authCtx.password.hash(newPassword);
  await authCtx.internalAdapter.updateAccount(credential.id, { password: passwordHash });

  // Invalidate all existing sessions so any open tabs are kicked out.
  await authCtx.internalAdapter.deleteSessions(emp.userId);

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'employee.reset_password',
    resource: 'employee',
    resourceId: id,
  });

  return apiOk({ password: newPassword, email: emp.email });
}
