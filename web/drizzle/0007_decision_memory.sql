-- Migration 0007: Decision Memory (M1 v4.11)
-- 决策记忆能力变更 + Theater 同步联动
--
-- What this does:
--  1. 扩展 theater_meetings.status enum 加 escalated_pending / escalated_resolved / escalated_dismissed
--  2. CREATE TABLE negotiation_sessions
--  3. CREATE TABLE decision_precedents (含 pgvector embedding 列)
--  4. ALTER TABLE tasks 加 source_meeting_id (nullable uuid)
--  5. 索引:precedents.status / precedents.embedding (ivfflat for M2)
--
-- Rollback: DROP TABLE decision_precedents, negotiation_sessions; ALTER ... DROP COLUMN source_meeting_id;
--          (status enum 无法降级,但旧值仍兼容)

-- 1. theater_meetings.status enum 扩展(text 列无 enum 约束,只是 schema 标注变化,不需要 ALTER)
--    Postgres 端没有 enum type,纯 text + drizzle 端校验 → 无 ALTER

-- 2. negotiation_sessions
CREATE TABLE IF NOT EXISTS "negotiation_sessions" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
    "thread_id" uuid NOT NULL,
    "topic" text NOT NULL,
    "topic_embedding" vector(1536),
    "participants" jsonb NOT NULL DEFAULT '[]'::jsonb,
    "rounds" integer NOT NULL DEFAULT 0,
    "outcome" text,
    "applied_precedent_id" uuid,
    "cost_baseline_minutes" integer NOT NULL DEFAULT 540,
    "cost_actual_minutes" integer,
    "created_at" timestamp NOT NULL DEFAULT now(),
    "closed_at" timestamp
);

CREATE INDEX IF NOT EXISTS "negotiation_sessions_org_idx"
    ON "negotiation_sessions" ("org_id");

CREATE INDEX IF NOT EXISTS "negotiation_sessions_thread_idx"
    ON "negotiation_sessions" ("thread_id");

-- 3. decision_precedents
CREATE TABLE IF NOT EXISTS "decision_precedents" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "org_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
    "session_id" uuid REFERENCES "negotiation_sessions"("id") ON DELETE SET NULL,
    "question" text NOT NULL,
    "options" jsonb NOT NULL,
    "chosen_option" jsonb NOT NULL,
    "rationale" text,
    -- 责任锚点:必须真人 employee,ON DELETE RESTRICT 防员工删了规则还在
    "decided_by" uuid NOT NULL REFERENCES "employees"("id") ON DELETE RESTRICT,
    "embedding" vector(1536),
    "status" text NOT NULL DEFAULT 'active',
    "supersedes_id" uuid,
    "scope" jsonb,
    "created_at" timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "decision_precedents_org_status_idx"
    ON "decision_precedents" ("org_id", "status");

-- M2 用 ivfflat 余弦相似度索引 — M1 不查也建好,避免 M2 重新加索引锁表
-- (M1 表很小,建索引几乎瞬时;若已有数据再建索引会扫表,但 M1 阶段不会)
CREATE INDEX IF NOT EXISTS "decision_precedents_embedding_idx"
    ON "decision_precedents" USING ivfflat ("embedding" vector_cosine_ops)
    WITH (lists = 100);

-- 4. tasks.source_meeting_id
ALTER TABLE "tasks" ADD COLUMN IF NOT EXISTS "source_meeting_id" uuid;

CREATE INDEX IF NOT EXISTS "tasks_source_meeting_idx"
    ON "tasks" ("source_meeting_id")
    WHERE "source_meeting_id" IS NOT NULL;
