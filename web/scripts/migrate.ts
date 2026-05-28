/* eslint-disable no-console */
/**
 * pnpm db:migrate — apply Drizzle migrations using the Neon serverless driver.
 *
 * Why not `drizzle-kit migrate` directly?
 * The `pg` driver (which drizzle-kit uses by default) closes the connection
 * unexpectedly against Neon's pooler endpoint. Tested three times. The Neon
 * serverless driver speaks the same wire protocol but handles Neon's TLS
 * quirks correctly, so we drive the migrator ourselves.
 *
 * For non-Neon Postgres (Supabase, Railway, self-hosted) you can bypass this
 * script and run `npx drizzle-kit migrate` directly — it'll work with `pg`.
 */
import 'dotenv/config';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { migrate } from 'drizzle-orm/neon-serverless/migrator';
import { Pool } from '@neondatabase/serverless';

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is not set in .env');
    process.exit(1);
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool);
  await migrate(db, { migrationsFolder: './drizzle' });
  console.log('[ok] migrations applied');
  await pool.end();
}

main().catch((e) => {
  console.error('[migrate] failed:', e);
  process.exit(1);
});
