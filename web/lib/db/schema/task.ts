import { pgTable, text, timestamp, uuid, jsonb, integer, index } from 'drizzle-orm/pg-core';
import { organizations, employees } from './org';
import { agents } from './agent';

export const tasks = pgTable(
  'tasks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orgId: uuid('org_id').references(() => organizations.id, { onDelete: 'cascade' }).notNull(),
    parentTaskId: uuid('parent_task_id'),
    rootTaskId: uuid('root_task_id'),
    title: text('title').notNull(),
    description: text('description'),
    ownerEmployeeId: uuid('owner_employee_id').references(() => employees.id, { onDelete: 'set null' }),
    assigneeAgentId: uuid('assignee_agent_id').references(() => agents.id, { onDelete: 'set null' }),
    status: text('status', {
      enum: [
        'pending',
        'in_progress',
        'awaiting_submit',
        'under_review',
        'returned',
        'completed',
        'escalated',
        'cancelled',
      ],
    }).default('pending').notNull(),
    reviewStatus: text('review_status', {
      enum: ['not_started', 'ai_proposed_pass', 'ai_proposed_fail', 'human_approved', 'human_rejected', 'review_failed'],
    }).default('not_started'),
    reviewRounds: integer('review_rounds').default(0).notNull(),
    sopNodeId: uuid('sop_node_id'),
    // M1 v4.11:theater meeting actionItems 自动开 task 时记录来源 meeting,用于追溯
    sourceMeetingId: uuid('source_meeting_id'),
    output: jsonb('output'),
    budgetTokens: integer('budget_tokens'),
    consumedTokens: integer('consumed_tokens').default(0).notNull(),
    decomposition: jsonb('decomposition'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    submittedAt: timestamp('submitted_at'),
    completedAt: timestamp('completed_at'),
  },
  (t) => ({
    orgStatusIdx: index('tasks_org_status_idx').on(t.orgId, t.status),
    orgCreatedIdx: index('tasks_org_created_idx').on(t.orgId, t.createdAt.desc()),
    assigneeCreatedIdx: index('tasks_assignee_created_idx').on(t.assigneeAgentId, t.createdAt.desc()),
  })
);
