import 'server-only';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { db } from '@/lib/db/client';
import { env } from '@/lib/env';

/**
 * Build socialProviders dynamically: only register a provider if both its
 * CLIENT_ID and CLIENT_SECRET are actually present. This means ops can roll
 * out SSO per-provider by just setting the env vars — no code change needed.
 */
function buildSocialProviders() {
  const providers: Record<string, { clientId: string; clientSecret: string }> = {};
  if (env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET) {
    providers.github = { clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET };
  }
  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
    providers.google = { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET };
  }
  return providers;
}

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: 'pg',
  }),
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
    minPasswordLength: 8,
  },
  socialProviders: buildSocialProviders(),
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge: 60 * 60 * 24, // 1 day
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5, // 5 minutes
    },
  },
  // Enable self-service account deletion so `authClient.deleteUser()` from
  // the "My Account" tab reaches the built-in `/api/auth/delete-user` route.
  // Without `user.deleteUser.enabled=true` the endpoint returns 403 (see
  // better-auth/src/api/routes/update-user.mjs:263).
  //
  // We skip `sendDeleteAccountVerification` — the contract requires the user
  // to type their account name in the client, which is a stronger commitment
  // than clicking an email link. `beforeDelete` hard-blocks org owners so
  // "last admin deletes themselves" can never orphan a workspace.
  user: {
    deleteUser: {
      enabled: true,
      beforeDelete: async (user) => {
        const { APIError } = await import('better-auth/api');
        const { employees } = await import('../db/schema');
        const { eq, and } = await import('drizzle-orm');
        const [emp] = await db
          .select()
          .from(employees)
          .where(and(eq(employees.userId, user.id), eq(employees.status, 'active')))
          .limit(1);
        if (emp && emp.role === 'owner') {
          throw new APIError('BAD_REQUEST', {
            message:
              'You are the workspace owner. Transfer ownership to another member before deleting your account.',
          });
        }
      },
    },
  },
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
});

export type Auth = typeof auth;
