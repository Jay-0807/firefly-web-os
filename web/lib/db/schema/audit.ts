import { pgTable, text, timestamp, uuid, jsonb, index } from 'drizzle-orm/pg-core';
import { organizations } from './org';

export const auditLog = pgTable(
  'audit_log',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orgId: uuid('org_id').references(() => organizations.id, { onDelete: 'cascade' }).notNull(),
    actorType: text('actor_type', { enum: ['human', 'agent', 'system'] }).notNull(),
    // text, not uuid — actors come from multiple ID spaces:
    //   human  → Better Auth user id (cuid-like text)
    //   agent  → agents.id (uuid)
    //   system → any identifier we choose
    actorId: text('actor_id').notNull(),
    action: text('action').notNull(),
    resource: text('resource').notNull(),
    // Same reasoning: resource_id may be a user id, uuid, thread id, etc.
    resourceId: text('resource_id'),
    payload: jsonb('payload'),
    ip: text('ip'),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    orgTimeIdx: index('audit_log_org_time_idx').on(t.orgId, t.createdAt),
  })
);
