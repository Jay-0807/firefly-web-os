/**
 * Step D batch-2 C1 (regression follow-up): plain-Node-importable constants.
 *
 * `lib/ai/gateway.ts` is server-only (it pulls `env` which calls
 * `import 'server-only'` transitively). Standalone Node scripts (db:seed,
 * verify-*.ts) crash if they touch it. This file holds just the model
 * literals so both server code and Node scripts can import the same source
 * of truth without dragging in the runtime gateway.
 *
 * Keep the SQL default in `lib/db/schema/agent.ts` in sync with
 * DEFAULT_AGENT_MODEL below — Drizzle SQL defaults can't import JS values.
 */

export const DEFAULT_AGENT_MODEL = 'anthropic/claude-sonnet-4.6';
export const DEFAULT_REVIEWER_MODEL = 'anthropic/claude-sonnet-4.6';
export const DEFAULT_OCR_MODEL = 'anthropic/claude-sonnet-4.6';
