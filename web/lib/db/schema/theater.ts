import { pgTable, text, timestamp, uuid, jsonb, integer } from 'drizzle-orm/pg-core';
import { organizations, employees } from './org';
import { agents } from './agent';

/**
 * 萤火虫剧场专用表 —— 与主平台业务表解耦
 * 用于持久化剧场内 scenarios 产生的真实事件（鞭打/会议/加班请求）
 */

export const theaterMeetings = pgTable('theater_meetings', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id, { onDelete: 'cascade' }).notNull(),
  topic: text('topic').notNull(),
  initiatedBy: uuid('initiated_by').references(() => employees.id, { onDelete: 'set null' }),
  status: text('status', { enum: ['gathering', 'discussing', 'reporting', 'completed', 'failed'] })
    .notNull()
    .default('gathering'),
  participantIds: jsonb('participant_ids').$type<string[]>().notNull().default([]),
  reportArtifactId: text('report_artifact_id'),
  startedAt: timestamp('started_at').defaultNow().notNull(),
  completedAt: timestamp('completed_at'),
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
