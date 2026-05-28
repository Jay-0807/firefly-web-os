import { pgTable, text, timestamp, uuid, jsonb, integer } from 'drizzle-orm/pg-core';
import { organizations } from './org';

export const sops = pgTable('sops', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id, { onDelete: 'cascade' }).notNull(),
  name: text('name').notNull(),
  description: text('description'),
  version: integer('version').default(1).notNull(),
  status: text('status', { enum: ['draft', 'published', 'archived'] }).default('draft').notNull(),
  graph: jsonb('graph').$type<SopGraph>().notNull(),
  inngestFunctionId: text('inngest_function_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  publishedAt: timestamp('published_at'),
});

export type SopNodeType =
  | 'start'
  | 'end'
  | 'serial'
  | 'parallel'
  | 'race'
  | 'review_gate'
  | 'approval_gate';

export type SopGraphNode = {
  id: string;
  type: SopNodeType;
  position: { x: number; y: number };
  data: {
    label: string;
    assignedAgentIds?: string[];
    config?: Record<string, unknown>;
    inputSchema?: unknown;
    outputSchema?: unknown;
  };
};

export type SopGraphEdge = {
  id: string;
  source: string;
  target: string;
  /**
   * Edge label — represents the *behavior* on the arrow ("notify" / "review" /
   * "send result" / "approve" / etc). Persisted into the jsonb `graph` column;
   * no migration needed. Added in workflows轮次 3 (2026-04-25). See
   * api.md §8 SOP Graph 格式 + ui.md §7.3.2.
   */
  label?: string;
};

export type SopGraph = {
  nodes: SopGraphNode[];
  edges: SopGraphEdge[];
};
