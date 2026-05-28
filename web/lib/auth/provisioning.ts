import 'server-only';
import { eq } from 'drizzle-orm';
import { APIError } from 'better-auth/api';
import { headers } from 'next/headers';
import { auth } from './server';
import { db } from '../db/client';
import { user as userTable } from '../db/schema';

export type ProvisionResult =
  | { kind: 'created'; userId: string; email: string; password: string }
  | { kind: 'bound'; userId: string; email: string }
  | { kind: 'no_login'; email: string }
  | { kind: 'error'; email: string; message: string };

/**
 * Better Auth stores emails lowercase internally. If we sign up with
 * "Foo@Bar" and then look up by the raw string, the WHERE clause misses
 * the row and we falsely report "user not found" even though the account
 * was created successfully. Normalize before touching the DB.
 */
export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/**
 * Create a Better Auth user for an employee and return the cleartext password
 * ONCE, so the admin can hand it to the employee. Password is hashed before
 * storage — we never persist the cleartext.
 */
export async function createUserForEmployee(args: {
  email: string;
  name: string;
  initialPassword: string;
}): Promise<ProvisionResult> {
  const email = normalizeEmail(args.email);

  // If a Better Auth user with this email already exists (the org/save flow
  // is wipe + re-insert at the employees layer but the user table is sticky
  // — re-saving the same draft after fixing one row would otherwise fail
  // every untouched row with "email already in use"), bind to that user
  // instead of trying to sign them up a second time. The cleartext password
  // is intentionally NOT returned in this branch — the original signup's
  // password is the source of truth and we don't store it.
  const [existing] = await db.select().from(userTable).where(eq(userTable.email, email)).limit(1);
  if (existing) {
    return { kind: 'bound', userId: existing.id, email };
  }

  try {
    const h = await headers();
    await auth.api.signUpEmail({
      body: {
        email,
        password: args.initialPassword,
        name: args.name,
      },
      headers: h,
    });
    const [u] = await db.select().from(userTable).where(eq(userTable.email, email)).limit(1);
    if (!u) {
      return { kind: 'error', email, message: 'User record not found after sign-up' };
    }
    return { kind: 'created', userId: u.id, email, password: args.initialPassword };
  } catch (e) {
    const msg = e instanceof APIError ? e.message : e instanceof Error ? e.message : String(e);
    // Race: user was created between our pre-check and the signUp call.
    // Treat it the same as the pre-check hit and bind.
    const looksLikeAlreadyExists =
      /already.*(exists|use|taken|registered)|EXISTS|EMAIL_TAKEN|USER_EXISTS/i.test(msg);
    if (looksLikeAlreadyExists) {
      const [u] = await db.select().from(userTable).where(eq(userTable.email, email)).limit(1);
      if (u) return { kind: 'bound', userId: u.id, email };
    }
    return { kind: 'error', email, message: msg };
  }
}

/**
 * Bind an existing Better Auth user to an employee by email lookup.
 * Returns 'error' if no such user.
 */
export async function bindExistingUser(rawEmail: string): Promise<ProvisionResult> {
  const email = normalizeEmail(rawEmail);
  const [u] = await db.select().from(userTable).where(eq(userTable.email, email)).limit(1);
  if (!u) {
    return { kind: 'error', email, message: 'No existing account with this email' };
  }
  return { kind: 'bound', userId: u.id, email };
}
