import { pgTable, text, timestamp, uuid, jsonb, boolean, integer, primaryKey, index } from 'drizzle-orm/pg-core';
import { organizations, employees } from './org';

export type RepresentationBoundary = {
  canDo: string[];
  requiresApproval: string[];
  forbidden: string[];
};

export const agents = pgTable(
  'agents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerEmployeeId: uuid('owner_employee_id').references(() => employees.id, { onDelete: 'cascade' }).notNull().unique(),
    orgId: uuid('org_id').references(() => organizations.id, { onDelete: 'cascade' }).notNull(),
    name: text('name').notNull(),
    // Step D batch-2 C1: keep this literal in sync with DEFAULT_AGENT_MODEL in
    // lib/ai/gateway.ts. Drizzle SQL defaults can't import JS constants.
    model: text('model').notNull().default('anthropic/claude-sonnet-4.6'),
    systemPrompt: text('system_prompt'),
    // Default 'active' so the operator doesn't have to click "activate" after
    // every org save. The 'draft' enum value is retained for back-compat with
    // historical rows (and for any future UI that pre-creates agents); paused
    // / archived are still meaningful (admin-controlled lifecycle).
    status: text('status', { enum: ['draft', 'active', 'paused', 'archived'] }).default('active').notNull(),
    representationBoundary: jsonb('representation_boundary').$type<RepresentationBoundary>().default({
      canDo: ['read_data', 'propose', 'inform', 'sync'],
      requiresApproval: ['request', 'commit', 'handoff'],
      forbidden: ['sign_contract', 'send_external_email'],
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    activatedAt: timestamp('activated_at'),
  },
  (t) => ({
    orgStatusIdx: index('agents_org_status_idx').on(t.orgId, t.status),
    ownerIdx: index('agents_owner_idx').on(t.ownerEmployeeId),
  })
);

export const skills = pgTable(
  'skills',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orgId: uuid('org_id').references(() => organizations.id, { onDelete: 'cascade' }),
    source: text('source', { enum: ['public', 'company', 'personal'] }).notNull(),
    name: text('name').notNull(),
    description: text('description'),
    frontmatter: jsonb('frontmatter'),
    body: text('body').notNull(),
    version: integer('version').default(1).notNull(),
    createdBy: uuid('created_by').references(() => employees.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => ({
    orgSourceIdx: index('skills_org_source_idx').on(t.orgId, t.source),
  })
);

export const agentSkills = pgTable(
  'agent_skills',
  {
    agentId: uuid('agent_id').references(() => agents.id, { onDelete: 'cascade' }).notNull(),
    skillId: uuid('skill_id').references(() => skills.id, { onDelete: 'cascade' }).notNull(),
    enabled: boolean('enabled').default(true).notNull(),
    overrideOf: uuid('override_of'),
    assignedAt: timestamp('assigned_at').defaultNow().notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.agentId, t.skillId] }),
    skillIdx: index('agent_skills_skill_idx').on(t.skillId),
  })
);

// Jobs critique §3 P1 #6 — version history snapshots.
// On every PATCH of a skill body, the *previous* row state is cloned here
// before the live row is bumped. That way rollback = pick a snapshot and
// write its body/frontmatter back to the live row (creating yet another
// snapshot of the intermediate state, so history stays linear).
export const skillVersions = pgTable('skill_versions', {
  id: uuid('id').defaultRandom().primaryKey(),
  skillId: uuid('skill_id').references(() => skills.id, { onDelete: 'cascade' }).notNull(),
  version: integer('version').notNull(),
  name: text('name').notNull(),
  description: text('description'),
  body: text('body').notNull(),
  frontmatter: jsonb('frontmatter'),
  changeSummary: text('change_summary'),
  createdBy: uuid('created_by').references(() => employees.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
