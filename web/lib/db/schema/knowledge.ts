import { pgTable, text, timestamp, uuid, jsonb, integer, customType } from 'drizzle-orm/pg-core';
import { organizations } from './org';

// pgvector column type for 1536-dim embeddings (OpenAI / Claude compatible).
// Requires: CREATE EXTENSION IF NOT EXISTS vector; (added in the initial migration)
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

// V1.1 Jobs 轮次 1 补契约（design.md §4.7, §4.7.1, §4.7.2）：
//  - status: 两阶段 embedding 流水线可见状态
//  - errorMessage: failed 时展示给用户（非静默）
//  - retrievalCount / lastRetrievedAt: 把 agent RAG 命中写回，让卡片展示"被用过"信号
export const KNOWLEDGE_STATUS = ['pending', 'embedding', 'ready', 'failed'] as const;
export type KnowledgeStatus = (typeof KNOWLEDGE_STATUS)[number];

export const knowledgeDocuments = pgTable('knowledge_documents', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id, { onDelete: 'cascade' }).notNull(),
  namespace: text('namespace', { enum: ['company', 'department', 'project'] }).notNull(),
  scopeId: uuid('scope_id'),
  title: text('title').notNull(),
  content: text('content').notNull(),
  embedding: vector1536('embedding'),
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  // V1.1 extensions
  status: text('status', { enum: KNOWLEDGE_STATUS }).default('pending').notNull(),
  errorMessage: text('error_message'),
  retrievalCount: integer('retrieval_count').default(0).notNull(),
  lastRetrievedAt: timestamp('last_retrieved_at'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
