/* eslint-disable no-console */
/**
 * Ad-hoc 一次性 migration 应用脚本(M1 v4.11,2026-05-28)
 *
 * Why this exists:
 *  - 沿用 0006 的 ad-hoc 模式(避免触动 0005 CREATE INDEX CONCURRENTLY 的事务问题)
 *  - 不动 __drizzle_migrations 表
 *
 * What this does:
 *  - 跑 0007_decision_memory.sql:
 *      * CREATE TABLE negotiation_sessions
 *      * CREATE TABLE decision_precedents (含 pgvector embedding 列)
 *      * ALTER TABLE tasks ADD COLUMN source_meeting_id
 *      * 3 indexes
 *  - 全部用 IF NOT EXISTS,幂等
 *
 * Rollback:
 *  - DROP TABLE decision_precedents, negotiation_sessions CASCADE
 *  - ALTER TABLE tasks DROP COLUMN source_meeting_id
 *  - 或 Neon Dashboard → Restore from PITR
 *
 * 跑法: pnpm tsx scripts/apply-migration-0007.ts (在 web/ 目录)
 */
import 'dotenv/config';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { sql } from 'drizzle-orm';
import { Pool } from '@neondatabase/serverless';
import fs from 'node:fs';
import path from 'node:path';

const MIGRATION_FILE = path.resolve(__dirname, '../drizzle/0007_decision_memory.sql');

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is required');
    process.exit(1);
  }

  if (!fs.existsSync(MIGRATION_FILE)) {
    console.error(`Migration file not found: ${MIGRATION_FILE}`);
    process.exit(1);
  }

  const migrationSQL = fs.readFileSync(MIGRATION_FILE, 'utf-8');
  console.log(`[0007] Loaded migration file (${migrationSQL.length} chars)`);

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool);

  // 分语句执行(SQL 是 idempotent 的,逐条避免事务问题)
  // 先逐行剥离整行 `--` 注释(否则开头注释块会跟第一条 CREATE TABLE 黏成
  // 一段、整段以 `--` 开头被误过滤,导致表没建后续索引全失败),再按分号拆。
  const cleaned = migrationSQL
    .split('\n')
    .map((line) => (line.trim().startsWith('--') ? '' : line))
    .join('\n');
  const statements = cleaned
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  let ok = 0;
  let skipped = 0;
  for (const stmt of statements) {
    try {
      await db.execute(sql.raw(stmt));
      const preview = stmt.slice(0, 60).replace(/\s+/g, ' ');
      console.log(`[ok] ${preview}...`);
      ok++;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (/already exists|duplicate/i.test(msg)) {
        skipped++;
      } else {
        console.error(`[fail] ${stmt.slice(0, 80)}...`);
        console.error(`        ${msg}`);
        process.exit(1);
      }
    }
  }

  console.log(`\n[0007] Done. ok=${ok} skipped=${skipped}`);
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
