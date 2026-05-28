# Runbook — 0005_add_business_indexes

Migration: `web/drizzle/0005_add_business_indexes.sql`
Audit reference: `docs/audit-staging-2026-04-27/performance.md` § P0-1
Plan reference: `docs/plans/2026-05-15-p0-fix-plan.md` (Task F1 / T1)

## What this migration does

Adds **16 secondary indexes** to 7 business tables that were previously seq-scanned by every dashboard / inbox / org-tree query. All `CREATE INDEX` statements use `CONCURRENTLY IF NOT EXISTS` so they do not lock the table.

| Table | Index | Purpose |
|---|---|---|
| employees | `employees_org_idx` | List employees in an org |
| employees | `employees_org_role_idx` | Filter by role inside org (owner/admin/etc.) |
| agents | `agents_org_status_idx` | Dashboard agent counts by status |
| agents | `agents_owner_idx` | Lookup agent by owner employee |
| tasks | `tasks_org_status_idx` | Dashboard COUNT(status) |
| tasks | `tasks_org_created_idx` | Recent-tasks feed (DESC) |
| tasks | `tasks_assignee_created_idx` | Agent timeline (DESC) |
| a2a_messages | `a2a_org_created_idx` | Org-wide message feed (DESC) |
| a2a_messages | `a2a_thread_created_idx` | Conversation thread view |
| a2a_messages | `a2a_sender_idx` | Sent-by-me inbox |
| a2a_messages | `a2a_receiver_idx` | Received-by-me inbox |
| a2a_messages | `a2a_sender_approval_pending_idx` | **Partial** — pending sender-approval list (`WHERE sender_approval_required = true`) |
| department_members | `dept_members_emp_idx` | Reverse lookup: employee -> departments |
| department_members | `dept_members_dept_idx` | Forward lookup: department -> members |
| agent_skills | `agent_skills_skill_idx` | Reverse lookup: skill -> assigned agents |
| skills | `skills_org_source_idx` | Org skill library filtered by source (public/company/personal) |

## Recommended deployment window

- **Best**: low-traffic window (China timezone weeknight 00:30 – 04:00 local time)
- Each `CREATE INDEX CONCURRENTLY` may take **5–10 minutes per index** on tables with millions of rows, but does NOT block reads or writes (it does take a brief `SHARE UPDATE EXCLUSIVE` lock at start/end which conflicts only with other DDL on the same table — safe vs. application traffic).
- For the current staging volume (a few thousand rows / table) total wall-clock is expected **< 30 seconds**.

## CONCURRENTLY behavior — what to expect

1. Each statement runs sequentially. The drizzle migrator wraps the whole file in a single transaction *by default* — but `CREATE INDEX CONCURRENTLY` **cannot** run inside a transaction block.

   **IMPORTANT**: confirm with whoever runs migrations that `scripts/migrate.ts` either:
   - splits statements at the `--> statement-breakpoint` markers and runs each outside an explicit transaction, **or**
   - run this migration manually via `psql -f web/drizzle/0005_add_business_indexes.sql`.

   If drizzle-orm's migrator wraps the file in `BEGIN/COMMIT`, you will see `ERROR: CREATE INDEX CONCURRENTLY cannot run inside a transaction block`. In that case, fall back to running it through `psql` directly.

2. If a `CREATE INDEX CONCURRENTLY` fails midway, the index is left in `INVALID` state. Drop it (`DROP INDEX CONCURRENTLY <name>;`) and re-run that single statement. The `IF NOT EXISTS` clause makes the rest of the migration idempotent.

3. To inspect invalid indexes:
   ```sql
   SELECT indexrelid::regclass AS index_name, indisvalid
   FROM pg_index
   WHERE NOT indisvalid;
   ```

## Rollback

If the indexes need to be dropped (e.g., disk pressure, unexpected planner regression):

```sql
DROP INDEX CONCURRENTLY IF EXISTS employees_org_idx;
DROP INDEX CONCURRENTLY IF EXISTS employees_org_role_idx;
DROP INDEX CONCURRENTLY IF EXISTS agents_org_status_idx;
DROP INDEX CONCURRENTLY IF EXISTS agents_owner_idx;
DROP INDEX CONCURRENTLY IF EXISTS skills_org_source_idx;
DROP INDEX CONCURRENTLY IF EXISTS agent_skills_skill_idx;
DROP INDEX CONCURRENTLY IF EXISTS tasks_org_status_idx;
DROP INDEX CONCURRENTLY IF EXISTS tasks_org_created_idx;
DROP INDEX CONCURRENTLY IF EXISTS tasks_assignee_created_idx;
DROP INDEX CONCURRENTLY IF EXISTS a2a_org_created_idx;
DROP INDEX CONCURRENTLY IF EXISTS a2a_thread_created_idx;
DROP INDEX CONCURRENTLY IF EXISTS a2a_sender_idx;
DROP INDEX CONCURRENTLY IF EXISTS a2a_receiver_idx;
DROP INDEX CONCURRENTLY IF EXISTS a2a_sender_approval_pending_idx;
DROP INDEX CONCURRENTLY IF EXISTS dept_members_emp_idx;
DROP INDEX CONCURRENTLY IF EXISTS dept_members_dept_idx;
```

These DROPs are also non-blocking. After dropping you must also revert the schema TS files and the `_journal.json` entry so subsequent `drizzle-kit generate` runs do not re-emit the indexes.

## Verification — EXPLAIN ANALYZE before/after

Run these on staging **before** the migration (capture the plan) and **after** (confirm index scan). All three should switch from `Seq Scan` to `Index Scan` / `Bitmap Index Scan`.

Substitute `'<org_uuid>'`, `'<thread_uuid>'`, and `'<agent_uuid>'` with real values from the staging dataset.

### 1. tasks — recent task feed (dashboard, /api/dashboard/stats)

```sql
EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT id, title, status, assignee_agent_id, created_at
FROM tasks
WHERE org_id = '<org_uuid>'
ORDER BY created_at DESC
LIMIT 20;
```

Expected: `Index Scan using tasks_org_created_idx`. Buffers should be far lower than the pre-migration seq scan.

### 2. a2a_messages — conversation thread view

```sql
EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT id, type, sender_employee_id, receiver_employee_id, summary, created_at
FROM a2a_messages
WHERE conversation_thread_id = '<thread_uuid>'
ORDER BY created_at ASC;
```

Expected: `Index Scan using a2a_thread_created_idx`.

### 3. agents — active agents in an org (dashboard COUNT)

```sql
EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT id, name, status, owner_employee_id
FROM agents
WHERE org_id = '<org_uuid>' AND status = 'active';
```

Expected: `Index Scan using agents_org_status_idx`.

### Bonus — partial index sanity check

```sql
EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT id, type, sender_employee_id, sender_approval_status, created_at
FROM a2a_messages
WHERE org_id = '<org_uuid>'
  AND sender_approval_required = TRUE
  AND sender_approval_status = 'pending';
```

Expected: `Index Scan using a2a_sender_approval_pending_idx` (NOT `a2a_org_created_idx`). If Postgres doesn't pick this index, run `ANALYZE a2a_messages;` first — partial indexes need accurate stats.

## Post-migration checklist

- [ ] All 16 indexes exist and `indisvalid = true` (see SQL snippet above).
- [ ] Three EXPLAIN ANALYZE queries above show Index Scan, not Seq Scan.
- [ ] `pg_stat_user_indexes` shows non-zero `idx_scan` for the new indexes after 24h of normal traffic. Indexes with zero hits after a week are candidates for removal.
- [ ] Disk usage: each btree index is roughly `(rows × (key_width + 8B))`. For staging volume this is negligible (< 100 MB total). Re-check on production.
