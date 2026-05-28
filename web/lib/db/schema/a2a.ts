import { pgTable, text, timestamp, uuid, jsonb, boolean, real, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { organizations, employees } from './org';
import { agents } from './agent';

export const a2aMessages = pgTable(
  'a2a_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orgId: uuid('org_id').references(() => organizations.id, { onDelete: 'cascade' }).notNull(),
    conversationThreadId: uuid('conversation_thread_id').notNull(),
    type: text('type', {
      enum: ['inform', 'sync', 'request', 'commit', 'handoff', 'escalate', 'block'],
    }).notNull(),

    // Sender
    senderAgentId: uuid('sender_agent_id').references(() => agents.id, { onDelete: 'set null' }),
    senderEmployeeId: uuid('sender_employee_id').references(() => employees.id, { onDelete: 'set null' }),
    authorityScope: jsonb('authority_scope').$type<string[]>(),

    // Receiver
    receiverAgentId: uuid('receiver_agent_id').references(() => agents.id, { onDelete: 'set null' }),
    receiverEmployeeId: uuid('receiver_employee_id').references(() => employees.id, { onDelete: 'set null' }),

    // Content
    summary: text('summary'),
    body: text('body'),
    structuredData: jsonb('structured_data'),

    // Sender approval (HITL point 4)
    senderApprovalRequired: boolean('sender_approval_required').default(false).notNull(),
    senderApprovalStatus: text('sender_approval_status', {
      enum: ['pending', 'approved', 'rejected', 'auto'],
    }),
    senderApprovalBy: uuid('sender_approval_by').references(() => employees.id, { onDelete: 'set null' }),
    senderApprovalAt: timestamp('sender_approval_at'),

    // Receiver action (HITL point 5)
    receiverActionRequired: boolean('receiver_action_required').default(false).notNull(),
    receiverActionStatus: text('receiver_action_status', {
      enum: ['pending', 'accepted', 'rejected', 'expired'],
    }),
    receiverActionBy: uuid('receiver_action_by').references(() => employees.id, { onDelete: 'set null' }),
    receiverActionAt: timestamp('receiver_action_at'),

    deadline: timestamp('deadline'),

    // Links
    relatedTaskId: uuid('related_task_id'),
    relatedSopNodeId: uuid('related_sop_node_id'),
    replyToMessageId: uuid('reply_to_message_id'),

    // Audit
    confidenceScore: real('confidence_score'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    orgCreatedIdx: index('a2a_org_created_idx').on(t.orgId, t.createdAt.desc()),
    threadCreatedIdx: index('a2a_thread_created_idx').on(t.conversationThreadId, t.createdAt),
    senderIdx: index('a2a_sender_idx').on(t.senderEmployeeId),
    receiverIdx: index('a2a_receiver_idx').on(t.receiverEmployeeId),
    // Partial index — only rows requiring sender approval; lets the
    // pending-approval inbox query avoid scanning auto-approved traffic.
    senderApprovalPendingIdx: index('a2a_sender_approval_pending_idx')
      .on(t.orgId, t.senderApprovalStatus)
      .where(sql`sender_approval_required = true`),
  })
);

export const a2aDeadlocks = pgTable('a2a_deadlocks', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id, { onDelete: 'cascade' }).notNull(),
  conversationThreadId: uuid('conversation_thread_id').notNull(),
  topic: text('topic'),
  roundsCount: real('rounds_count').notNull(),
  participantEmployeeIds: jsonb('participant_employee_ids').$type<string[]>().notNull(),
  resolutionBy: uuid('resolution_by').references(() => employees.id, { onDelete: 'set null' }),
  resolutionAction: text('resolution_action'),
  resolvedAt: timestamp('resolved_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
