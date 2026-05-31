import { pgTable, text, timestamp, uuid, jsonb, integer, customType } from 'drizzle-orm/pg-core';
import { organizations, employees } from './org';
import { agents } from './agent';

/**
 * 萤火虫剧场专用表 —— 与主平台业务表解耦
 * 用于持久化剧场内 scenarios 产生的真实事件（鞭打/会议/加班请求）
 */

// pgvector 1536 维列,与 knowledge.ts 同源(本文件独立持有避免跨 schema 依赖)
// Requires: CREATE EXTENSION IF NOT EXISTS vector; (已在 0000 migration 加过)
const vector1536 = customType<{ data: number[]; driverData: string }>({
  dataType() {
    return 'vector(1536)';
  },
  toDriver(value) {
    return `[${value.join(',')}]`;
  },
  fromDriver(value) {
    if (typeof value !== 'string') return value as unknown as number[];
    return JSON.parse(value);
  },
});

export const theaterMeetings = pgTable('theater_meetings', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id, { onDelete: 'cascade' }).notNull(),
  topic: text('topic').notNull(),
  initiatedBy: uuid('initiated_by').references(() => employees.id, { onDelete: 'set null' }),
  // M1 v4.11:status enum 加 escalated_* 3 个值,支持升级状态机
  status: text('status', {
    enum: [
      'gathering',
      'discussing',
      'reporting',
      'completed',
      'failed',
      'escalated_pending',
      'escalated_resolved',
      'escalated_dismissed',
    ],
  })
    .notNull()
    .default('gathering'),
  participantIds: jsonb('participant_ids').$type<string[]>().notNull().default([]),
  reportArtifactId: text('report_artifact_id'),
  startedAt: timestamp('started_at').defaultNow().notNull(),
  completedAt: timestamp('completed_at'),
});

/**
 * 协商会话(M1 v4.11)
 *  - 跟 theater_meetings 1:1 关系(thread_id == meetingId)
 *  - 持有 topic_embedding 用于 M2 先例预对齐(M1 写 null)
 *  - cost_baseline_minutes = 6 人 × 90 min 默认 540;outcome 4 值
 */
export const negotiationSessions = pgTable('negotiation_sessions', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id, { onDelete: 'cascade' }).notNull(),
  threadId: uuid('thread_id').notNull(), // == theater_meetings.id
  topic: text('topic').notNull(),
  topicEmbedding: vector1536('topic_embedding'),
  participants: jsonb('participants').$type<Array<{ employeeId: string; name: string; spriteId: string }>>().notNull().default([]),
  rounds: integer('rounds').default(0).notNull(),
  outcome: text('outcome', {
    enum: ['auto_resolved', 'precedent_applied', 'escalated_resolved', 'escalated_dismissed'],
  }),
  appliedPrecedentId: uuid('applied_precedent_id'), // M2 才用,M1 null
  costBaselineMinutes: integer('cost_baseline_minutes').default(540).notNull(),
  costActualMinutes: integer('cost_actual_minutes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  closedAt: timestamp('closed_at'),
});

/**
 * 决策先例(M1 v4.11 — "好被定义"的真实沉淀)
 *  - decided_by NOT NULL → 责任锚点,任何时候能回答"AI 出错谁负责"
 *  - embedding M1 写 null(占位),M2 接入真实 OpenAI/Claude embed
 *  - status: active → superseded 链,supersedes_id 形成规则演进链
 *  - scope jsonb: {departmentId?: ..., projectId?: ..., timeWindowDays?: ...}
 */
export const decisionPrecedents = pgTable('decision_precedents', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id, { onDelete: 'cascade' }).notNull(),
  sessionId: uuid('session_id').references(() => negotiationSessions.id, { onDelete: 'set null' }),
  question: text('question').notNull(),
  options: jsonb('options').$type<Array<{ label: string; text: string; risk: string; recommended: boolean }>>().notNull(),
  chosenOption: jsonb('chosen_option').$type<{ label: string; text: string }>().notNull(),
  rationale: text('rationale'),
  // 责任锚点:必须真人 employee,任何时候可追溯"AI 出错谁负责"
  decidedBy: uuid('decided_by').references(() => employees.id, { onDelete: 'restrict' }).notNull(),
  embedding: vector1536('embedding'), // M2 才查,M1 写 null
  status: text('status', { enum: ['active', 'superseded'] }).default('active').notNull(),
  supersedesId: uuid('supersedes_id'), // 规则演进链
  scope: jsonb('scope'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const theaterAgentSnapshots = pgTable('theater_agent_snapshots', {
  id: uuid('id').defaultRandom().primaryKey(),
  agentId: uuid('agent_id').references(() => agents.id, { onDelete: 'cascade' }).notNull(),
  state: text('state', { enum: ['idle', 'working', 'discussing', 'overloaded'] }).notNull(),
  tokenUsageLast10m: integer('token_usage_last_10m').default(0).notNull(),
  continuousWorkMin: integer('continuous_work_min').default(0).notNull(),
  snapshotAt: timestamp('snapshot_at').defaultNow().notNull(),
});

export const theaterNudges = pgTable('theater_nudges', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id, { onDelete: 'cascade' }).notNull(),
  fromEmployeeId: uuid('from_employee_id').references(() => employees.id, { onDelete: 'set null' }),
  toEmployeeId: uuid('to_employee_id').references(() => employees.id, { onDelete: 'cascade' }).notNull(),
  preset: text('preset', { enum: ['gentle', 'firm', 'urgent'] }).notNull().default('gentle'),
  message: text('message').notNull(),
  sentAt: timestamp('sent_at').defaultNow().notNull(),
  acknowledgedAt: timestamp('acknowledged_at'),
});

export const theaterOvertimeRequests = pgTable('theater_overtime_requests', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id, { onDelete: 'cascade' }).notNull(),
  fromEmployeeId: uuid('from_employee_id').references(() => employees.id, { onDelete: 'cascade' }).notNull(),
  reason: text('reason').notNull(),
  triggerContext: jsonb('trigger_context')
    .$type<{ taskCountLast7d: number; tokenUsageLast10min: number; continuousWorkMin: number }>()
    .notNull(),
  status: text('status', { enum: ['pending', 'approved', 'rejected'] }).notNull().default('pending'),
  decidedAt: timestamp('decided_at'),
  decidedBy: uuid('decided_by').references(() => employees.id, { onDelete: 'set null' }),
  decidedNote: text('decided_note'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const theaterDialogueThreads = pgTable('theater_dialogue_threads', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id, { onDelete: 'cascade' }).notNull(),
  initiatorEmployeeId: uuid('initiator_employee_id').references(() => employees.id, { onDelete: 'cascade' }).notNull(),
  partnerEmployeeId: uuid('partner_employee_id').references(() => employees.id, { onDelete: 'cascade' }).notNull(),
  partnerAgentId: uuid('partner_agent_id').references(() => agents.id, { onDelete: 'cascade' }).notNull(),
  startedAt: timestamp('started_at').defaultNow().notNull(),
  lastActiveAt: timestamp('last_active_at').defaultNow().notNull(),
});

export const theaterDialogueMessages = pgTable('theater_dialogue_messages', {
  id: uuid('id').defaultRandom().primaryKey(),
  threadId: uuid('thread_id').references(() => theaterDialogueThreads.id, { onDelete: 'cascade' }).notNull(),
  fromKind: text('from_kind', { enum: ['user', 'agent'] }).notNull(),
  content: text('content').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
