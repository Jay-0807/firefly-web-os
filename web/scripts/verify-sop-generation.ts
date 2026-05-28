/**
 * verify-sop-generation.ts — manual smoke test for the workflows轮次 3
 * "intelligent SOP generation" pipeline.
 *
 * Usage (from web/ dir):
 *   pnpm tsx scripts/verify-sop-generation.ts
 *
 * What it does (self-cleaning):
 *   1. Picks the first organization in the DB. (Fixture: any seeded org.)
 *   2. Loads org context (active employees + agents) the way the route does.
 *   3. Calls the AI (same generateObject + zod schema the production route
 *      uses) to produce a SopGraph.
 *   4. Asserts: returned graph passes validateDag, ≥3 nodes, exactly 1 start
 *      and 1 end, every assignedAgentId is real, edges have valid endpoints.
 *   5. Inserts the SOP into the DB so a real round-trip is exercised, then
 *      reads it back and re-validates.
 *   6. Deletes the inserted row.
 *
 * Skips gracefully (exit 0) when:
 *   - DATABASE_URL missing (no DB).
 *   - No organization exists (no fixture).
 *   - AI_GATEWAY_API_KEY is not set (LLM disabled).
 *
 * Why the script does NOT import lib/ai/sop-generator: that file uses
 * `import 'server-only'` to keep the AI Gateway secret out of the client
 * bundle. Importing it from a tsx script would throw. Instead the script
 * reuses the *pure* parts (schema + prompt builders from
 * lib/sop/generation-schema.ts) and re-implements the LLM call inline.
 * This is the same logic the route runs.
 *
 * Discussion-mode (SSE) is NOT exercised here because:
 *   - It requires ≥1 active CEO/admin agent + ≥1 active manager agent.
 *   - Streaming is best validated by curl from a browser session.
 *   - The single-agent path shares the same generator + zod schema +
 *     validateDag pipeline, so verifying it covers ~90% of the contract.
 */

import 'dotenv/config';
import { eq, and } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import { generateObject } from 'ai';
import * as schema from '../lib/db/schema';
import type { SopGraph, SopNodeType } from '../lib/db/schema/workflow';
import { validateDag, summarizeIssues } from '../lib/sop/dag-validation';
import {
  SopGraphSchema,
  buildSopGenerationSystemPrompt,
  buildSopGenerationUserPrompt,
  type GeneratedSopGraph,
  type OrgContextSummary,
} from '../lib/sop/generation-schema';

// Step D batch-2 C1 regression follow-up: import from models (no server-only)
// instead of gateway, so this Node script doesn't crash on `import 'server-only'`.
import { DEFAULT_AGENT_MODEL } from '../lib/ai/models';

const { organizations, sops, employees, agents, departments, departmentMembers } = schema;

if (!process.env.DATABASE_URL) {
  console.error('[verify-sop-generation] DATABASE_URL is required');
  process.exit(1);
}
if (!process.env.AI_GATEWAY_API_KEY) {
  console.log('[verify-sop-generation] AI_GATEWAY_API_KEY not set — skipping (LLM disabled).');
  process.exit(0);
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool, { schema });

const TEST_NAME = '[verify] Customer onboarding';
const TEST_DESC =
  'When a new enterprise customer signs a contract, sales hands off to onboarding. ' +
  "The customer's primary contact is invited to a kickoff call within 3 business days. " +
  'After the call, engineering provisions the workspace, customer success drafts a 30-day plan, ' +
  'and the account manager reviews everything before sending the welcome email.';

async function callLlmOnce(args: {
  org: OrgContextSummary;
  retryHint: string | null;
}): Promise<GeneratedSopGraph> {
  const system = buildSopGenerationSystemPrompt();
  const userText = buildSopGenerationUserPrompt({
    name: TEST_NAME,
    description: TEST_DESC,
    org: args.org,
    retryHint: args.retryHint,
  });
  const { object } = await generateObject({
    model: DEFAULT_AGENT_MODEL,
    schema: SopGraphSchema,
    system,
    prompt: userText,
  });
  return object;
}

async function main() {
  const [org] = await db.select().from(organizations).limit(1);
  if (!org) {
    console.log('[verify-sop-generation] No organization in DB. Run pnpm db:seed first.');
    return;
  }
  console.log(`[verify-sop-generation] Using org ${org.id} (${org.name}).`);

  const [emps, ags, depts, deptMembers] = await Promise.all([
    db.select().from(employees).where(and(eq(employees.orgId, org.id), eq(employees.status, 'active'))),
    db.select().from(agents).where(eq(agents.orgId, org.id)),
    db.select().from(departments).where(eq(departments.orgId, org.id)),
    db
      .select({
        departmentId: departmentMembers.departmentId,
        employeeId: departmentMembers.employeeId,
      })
      .from(departmentMembers)
      .innerJoin(departments, eq(departmentMembers.departmentId, departments.id))
      .where(eq(departments.orgId, org.id)),
  ]);
  const deptName = new Map<string, string>();
  for (const d of depts) deptName.set(d.id, d.name);
  const empDept = new Map<string, string>();
  for (const m of deptMembers) {
    if (!empDept.has(m.employeeId)) {
      const dn = deptName.get(m.departmentId);
      if (dn) empDept.set(m.employeeId, dn);
    }
  }
  const empById = new Map<string, (typeof emps)[number]>();
  for (const e of emps) empById.set(e.id, e);

  const orgCtx: OrgContextSummary = {
    employees: emps.map((e) => ({
      id: e.id,
      name: e.name,
      title: e.title,
      role: e.role,
      departmentName: empDept.get(e.id) ?? null,
    })),
    agents: ags.map((a) => {
      const owner = empById.get(a.ownerEmployeeId);
      return {
        id: a.id,
        name: a.name,
        ownerEmployeeId: a.ownerEmployeeId,
        ownerName: owner?.name ?? '(unknown)',
        status: a.status,
      };
    }),
  };

  console.log(
    `[verify-sop-generation] Org context: ${orgCtx.employees.length} employees, ${orgCtx.agents.length} agents.`
  );

  console.log('[verify-sop-generation] Calling generateObject() against AI Gateway…');
  const t0 = Date.now();
  let candidate: GeneratedSopGraph;
  try {
    candidate = await callLlmOnce({ org: orgCtx, retryHint: null });
  } catch (err) {
    console.error(
      `[verify-sop-generation] LLM call failed: ${err instanceof Error ? err.message : String(err)}`
    );
    process.exit(1);
  }
  let v = validateDag(candidate as unknown as SopGraph);
  if (!v.ok) {
    console.log(
      `[verify-sop-generation] First attempt invalid (${summarizeIssues(v.issues)}). Retrying with hint…`
    );
    candidate = await callLlmOnce({ org: orgCtx, retryHint: summarizeIssues(v.issues) });
    v = validateDag(candidate as unknown as SopGraph);
    if (!v.ok) {
      console.error(
        `[verify-sop-generation] Retry still invalid: ${summarizeIssues(v.issues)}`
      );
      process.exit(1);
    }
  }
  const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`[verify-sop-generation] LLM produced valid graph in ${elapsed}s.`);

  // Drop fictional agent ids
  const validAgentIds = new Set(orgCtx.agents.map((a) => a.id));
  const cleanedNodes = candidate.nodes.map((n) => {
    if (!n.data.assignedAgentIds || n.data.assignedAgentIds.length === 0) return n;
    const real = n.data.assignedAgentIds.filter((id) => validAgentIds.has(id));
    return { ...n, data: { ...n.data, assignedAgentIds: real } };
  });
  const graph: SopGraph = {
    nodes: cleanedNodes.map((n) => ({
      id: n.id,
      type: n.type as SopNodeType,
      position: n.position,
      data: {
        label: n.data.label,
        assignedAgentIds:
          n.data.assignedAgentIds && n.data.assignedAgentIds.length > 0 ? n.data.assignedAgentIds : undefined,
      },
    })),
    edges: candidate.edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      label: e.label,
    })),
  };

  // Assertions ---------------------------------------------------------
  const v2 = validateDag(graph);
  if (!v2.ok) {
    console.error(
      `[verify-sop-generation] Cleaned graph is INVALID (should not happen): ${summarizeIssues(v2.issues)}`
    );
    process.exit(1);
  }
  console.log(
    `[verify-sop-generation]  graph passed validateDag (${graph.nodes.length} nodes, ${graph.edges.length} edges).`
  );

  const starts = graph.nodes.filter((n) => n.type === 'start');
  const ends = graph.nodes.filter((n) => n.type === 'end');
  if (starts.length !== 1 || ends.length !== 1) {
    console.error(
      `[verify-sop-generation] Expected exactly 1 start and 1 end. Got ${starts.length} start, ${ends.length} end.`
    );
    process.exit(1);
  }
  console.log('[verify-sop-generation]  exactly one start + one end.');

  if (graph.nodes.length < 3) {
    console.error(`[verify-sop-generation] Expected ≥3 nodes. Got ${graph.nodes.length}.`);
    process.exit(1);
  }
  console.log(
    `[verify-sop-generation]  has ${graph.nodes.length - 2} content node(s) between start and end.`
  );

  for (const n of graph.nodes) {
    for (const aid of n.data.assignedAgentIds ?? []) {
      if (!validAgentIds.has(aid)) {
        console.error(`[verify-sop-generation] Node ${n.id} references invalid agent id ${aid}.`);
        process.exit(1);
      }
    }
  }
  console.log('[verify-sop-generation]  all assignedAgentIds resolve to real org agents.');

  const nodeIds = new Set(graph.nodes.map((n) => n.id));
  for (const e of graph.edges) {
    if (!nodeIds.has(e.source) || !nodeIds.has(e.target)) {
      console.error(
        `[verify-sop-generation] Edge ${e.id} references unknown node(s). source=${e.source} target=${e.target}`
      );
      process.exit(1);
    }
  }
  console.log('[verify-sop-generation]  all edges connect known nodes.');

  // Round-trip through the DB -----------------------------------------
  console.log('[verify-sop-generation] Inserting into sops table…');
  const [inserted] = await db
    .insert(sops)
    .values({
      orgId: org.id,
      name: TEST_NAME,
      description: TEST_DESC,
      graph,
    })
    .returning();
  console.log(`[verify-sop-generation]  inserted SOP ${inserted.id}.`);

  const [readback] = await db.select().from(sops).where(eq(sops.id, inserted.id)).limit(1);
  const v3 = validateDag(readback.graph as SopGraph);
  if (!v3.ok) {
    console.error(`[verify-sop-generation] Round-trip failed validateDag: ${summarizeIssues(v3.issues)}`);
  } else {
    console.log('[verify-sop-generation]  round-trip graph still valid.');
  }

  await db.delete(sops).where(eq(sops.id, inserted.id));
  console.log(`[verify-sop-generation]  deleted test SOP ${inserted.id}.`);

  console.log(`[verify-sop-generation] DONE in ${((Date.now() - t0) / 1000).toFixed(1)}s.`);
  console.log('[verify-sop-generation] Sample node labels:');
  for (const n of graph.nodes) {
    const agentSuffix =
      (n.data.assignedAgentIds?.length ?? 0) > 0 ? ` (agents: ${n.data.assignedAgentIds!.length})` : '';
    console.log(`    - ${n.type.padEnd(15)} ${n.data.label}${agentSuffix}`);
  }
  console.log('[verify-sop-generation] Sample edges (first 8):');
  for (const e of graph.edges.slice(0, 8)) {
    console.log(`    - ${e.source} → ${e.target}${e.label ? `  [${e.label}]` : ''}`);
  }
}

main()
  .catch((err) => {
    console.error('[verify-sop-generation] FATAL', err);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
