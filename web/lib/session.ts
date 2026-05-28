import 'server-only';
import { headers } from 'next/headers';
import { auth } from '@/lib/auth/server';
import { db } from '@/lib/db/client';
import { employees } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';

export type AppSession = {
  userId: string;
  userName: string;
  userEmail: string;
  employeeId: string;
  orgId: string;
  role: 'owner' | 'admin' | 'manager' | 'employee' | 'auditor';
};

/**
 * Load the current Better Auth session and resolve it to an app-level
 * session carrying employeeId + orgId + role.
 */
export async function getAppSession(): Promise<AppSession | null> {
  const h = await headers();
  const session = await auth.api.getSession({ headers: h });
  if (!session?.user) return null;

  const [emp] = await db
    .select()
    .from(employees)
    .where(eq(employees.userId, session.user.id))
    .limit(1);

  if (!emp) return null;

  return {
    userId: session.user.id,
    userName: session.user.name,
    userEmail: session.user.email,
    employeeId: emp.id,
    orgId: emp.orgId,
    role: emp.role,
  };
}

/**
 * Step D batch-2 S6: typed error so route handlers can distinguish a missing
 * session from a real DB / network failure. Old `catch {}` paths used to
 * swallow Drizzle errors as "401 unauthenticated" — masking incidents and
 * letting attackers create DB pressure that looked like normal unauth traffic.
 *
 * Recommended catch shape in route handlers:
 *
 *     try { session = await requireSession(); }
 *     catch (e) {
 *       if (e instanceof UnauthenticatedError) return apiError('UNAUTHENTICATED', e.message);
 *       throw e;  // let other failures bubble up to Next.js (→ 500)
 *     }
 */
export class UnauthenticatedError extends Error {
  constructor(msg: string = 'UNAUTHENTICATED') {
    super(msg);
    this.name = 'UnauthenticatedError';
  }
}

export async function requireSession(): Promise<AppSession> {
  const s = await getAppSession();
  if (!s) throw new UnauthenticatedError();
  return s;
}
