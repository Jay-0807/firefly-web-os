/* eslint-disable no-console */
/**
 * Ad-hoc 一次性 migration 应用脚本（W1 D0 task，2026-05-28）
 *
 * Why this exists:
 * - drizzle-kit migrate 会把整个 0005 + 0006 包在事务里
 * - 0005_add_business_indexes.sql 含 CREATE INDEX CONCURRENTLY (不能在事务里跑)
 * - 0005 runbook 说"用 psql 手动跑"，但 psql 在本机 Windows 没装
 *
 * What this does:
 * - 只跑 0006 SQL (CREATE TABLE business_rules + ALTER agents.status + 2 FK + 2 indexes)
 * - 用 IF NOT EXISTS 让脚本幂等
 * - 不动 __drizzle_migrations 表（drizzle 历史保留给 W1 周一团队用 psql 跑 0005 时统一处理）
 *
 * 已知技术债：
 * - 未来跑 drizzle-kit migrate 会重试 0005 失败（不影响业务）
 * - 0005 16 indexes 若 DB 没有，将由 W1 周一团队用 psql 0005.sql 手动补
 *
 * Rollback:
 * - DROP TABLE business_rules CASCADE  (会带走 FK / indexes)
 * - 或 Neon Dashboard → Restore from PITR
 */
import 'dotenv/config';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { sql } from 'drizzle-orm';
import { Pool } from '@neondatabase/serverless';
import fs from 'node:fs';
import path from 'node:path';

const MIGRATION_FILE = path.resolve(__dirname, '../drizzle/0006_fine_ted_forrester.sql');

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is required');
    process.exit(1);
  }

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool);

  // ───── 1. 检查 business_rules 是否已存在 ─────
  const exists = await db.execute(sql`
    SELECT EXISTS (
      SELECT FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = 'business_rules'
    ) AS has_table;
  `);
  const hasTable = (exists.rows[0] as { has_table: boolean }).has_table;
  if (hasTable) {
    console.log('[skip] business_rules 表已存在，不重复创建（IF NOT EXISTS 保护）');
  }

  // ───── 2. 读 0006 SQL 文件 ─────
  if (!fs.existsSync(MIGRATION_FILE)) {
    throw new Error(`Migration file not found: ${MIGRATION_FILE}`);
  }
  const rawSql = fs.readFileSync(MIGRATION_FILE, 'utf-8');

  // ───── 3. 按 statement-breakpoint 拆 statements ─────
  const statements = rawSql
    .split('--> statement-breakpoint')
    .map((s) => s.trim())
    .filter(Boolean);

  console.log(`[info] 0006 共 ${statements.length} 个 statement`);

  // ───── 4. 逐个跑（每个 statement 自己一个 implicit transaction）─────
  let okCount = 0;
  let skipCount = 0;
  for (let i = 0; i < statements.length; i++) {
    const stmt = statements[i];
    const preview = stmt.slice(0, 80).replace(/\s+/g, ' ');
    try {
      await db.execute(sql.raw(stmt));
      console.log(`[ok]   stmt ${i + 1}/${statements.length}: ${preview}...`);
      okCount++;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      // FK / unique 已存在不算错（业务规则数据保留）
      if (
        msg.includes('already exists') ||
        msg.includes('duplicate') ||
        msg.includes('relation') && msg.includes('exists')
      ) {
        console.log(`[skip] stmt ${i + 1}/${statements.length}: 已存在 (${preview}...)`);
        skipCount++;
      } else {
        console.error(`[err]  stmt ${i + 1}/${statements.length}: ${msg}`);
        console.error(`       SQL: ${stmt}`);
        throw err;
      }
    }
  }

  await pool.end();

  console.log(`\n✓ Migration 0006 应用完成`);
  console.log(`  ok=${okCount} skip=${skipCount} total=${statements.length}`);
  console.log(`  下一步：pnpm tsx scripts/seed-ximing-org.ts`);
}

main().catch((err) => {
  console.error('[fatal]', err instanceof Error ? err.message : err);
  process.exit(1);
});
