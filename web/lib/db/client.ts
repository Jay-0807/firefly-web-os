import 'server-only';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import { env } from '@/lib/env';
import * as schema from './schema';

export type Db = ReturnType<typeof drizzle<typeof schema>>;

/**
 * Lazy DB client using Neon's serverless driver.
 *
 * Why the Neon driver rather than `pg`? Testing showed that `pg` 8.x closes
 * the connection unexpectedly against Neon's pooler endpoint (the `-pooler`
 * host). The `@neondatabase/serverless` driver speaks the same wire protocol
 * but handles Neon's TLS/WebSocket quirks correctly. It also works over HTTP
 * for one-shot queries which is faster on Vercel Functions.
 *
 * Non-Neon Postgres (Supabase, Railway, self-hosted) → swap this file back to
 * `drizzle-orm/node-postgres` + `pg`. The rest of the codebase is unchanged.
 *
 * Build-time safety: Pool is instantiated lazily so `next build` doesn't need
 * DATABASE_URL at compile time. Runtime first-access creates the pool; every
 * subsequent access reuses it through a transparent Proxy.
 */
let _db: Db | null = null;
function getDb(): Db {
  if (_db) return _db;
  const pool = new Pool({ connectionString: env.DATABASE_URL });
  _db = drizzle(pool, { schema });
  return _db;
}

export const db = new Proxy({} as Db, {
  get(_target, prop: string | symbol) {
    const real = getDb() as unknown as Record<string | symbol, unknown>;
    const value = real[prop];
    if (typeof value === 'function') {
      return value.bind(real);
    }
    return value;
  },
});
