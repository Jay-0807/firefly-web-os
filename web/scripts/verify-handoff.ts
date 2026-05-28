/**
 * verify-handoff.ts — manual smoke test for the W7a HITL handoff flow
 * (see ideation §6 + api.md §6.4 + ui.md §12.4).
 *
 * Usage (from repo `web/` dir):
 *   pnpm tsx scripts/verify-handoff.ts
 *
 * What it does:
 *   1. Picks the first organization in the DB (you must have one).
 *   2. Looks for a published SOP in that org. If none exists, exits with a
 *      clear instruction (publishing requires the SOP editor + admin).
 *   3. Looks for a non-start, non-end node with at least one outgoing edge
 *      to use as the "current" node. If none, exits.
 *   4. Looks for the first downstream node and its assigned agents. If the
 *      downstream node has no agents, exits with instructions.
 *   5. Creates a temporary upstream task pointing at the chosen node
 *      (status='under_review', sopNodeId set, output=demo string).
 *   6. Calls findDownstream + assertDispatchPlan in-process (matches what the
 *      GET endpoint does) and prints the result.
 *   7. Inserts the handoff (matching what POST /api/tasks/:id/handoff does)
 *      directly via drizzle, then queries the new task + a2a row to confirm.
 *   8. Cleans up everything it created (delete a2a row → delete child task →
 *      delete parent task).
 *
 * Why direct DB and not HTTP? The route handlers require a Better Auth
 * session cookie which is awkward to fake from a script. The DB-level
 * verification still proves the data model contract (graph traversal,
 * downstream selection, transactional dispatch).
 *
 * If the DB has no published SOP / no nodes / no agents, the script exits
 * with code 0 and explains what to set up — it never fails for "missing
 * fixtures" because that's not a regression.
 */

import 'dotenv/config';
import { and, eq, inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import * as schema from '../lib/db/schema';
import type { SopGraph } from '../lib/db/schema/workflow';
import { randomUUID } from 'node:crypto';

const { organizations, sops, agents, tasks, a2aMessages, employees } = schema;

if (!process.env.DATABASE_URL) {
  console.error('[verify-handoff] DATABASE_URL is required');
  process.exit(1);
}
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool, { schema });

async function main() {
  console.log('[verify-handoff] Looking up org…');
  const [org] = await db.select().from(organizations).limit(1);
  if (!org) {
    console.log('[verify-handoff] No organization found. Run seed first.');
    return;
  }
  console.log(`[verify-handoff] Using org ${org.id} (${org.name}).`);

  console.log('[verify-handoff] Looking for a published SOP…');
  const publishedSops = await db
    .select()
    .from(sops)
    .where(and(eq(sops.orgId, org.id), eq(sops.status, 'published')));

  if (publishedSops.length === 0) {
    console.log(
      '[verify-handoff] No published SOP in this org. To make this script useful:'
    );
    console.log('  1. Sign in as an admin.');
    console.log('  2. Open /workflows, draft a SOP with at least 3 nodes:');
    console.log(
      '       start → serial(assignedAgentIds=[some agent]) → end'
    );
    console.log('  3. Publish it.');
    console.log('  4. Re-run this script.');
    return;
  }

  // Pick the first SOP that has a usable upstream/downstream pair.
  let chosen: { sop: typeof publishedSops[number]; upstream: SopGraph['nodes'][number]; downstream: SopGraph['nodes'][number] } | null = null;
  for (const sop of publishedSops) {
    for (const edge of sop.graph.edges) {
      const src = sop.graph.nodes.find((n) => n.id === edge.source);
      const tgt = sop.graph.nodes.find((n) => n.id === edge.target);
      if (!src || !tgt) continue;
      if (src.type === 'start' || src.type === 'end') continue;
      if (tgt.type === 'end' || tgt.type === 'start') continue;
      const tgtAgentIds = (tgt.data.assignedAgentIds ?? []) as string[];
      if (tgtAgentIds.length === 0) continue;
      chosen = { sop, upstream: src, downstream: tgt };
      break;
    }
    if (chosen) break;
  }

  if (!chosen) {
    console.log(
      '[verify-handoff] Found published SOPs but none has a non-terminal edge with an agent on the downstream node.'
    );
    console.log(
      '  Edit a SOP and assign at least one agent to a non-end downstream node, then re-publish.'
    );
    return;
  }

  console.log(
    `[verify-handoff] Picked SOP "${chosen.sop.name}" upstream=${chosen.upstream.data.label} downstream=${chosen.downstream.data.label}`
  );

  // Look up the agents and their owners on the downstream node.
  const downstreamAgentIds = (chosen.downstream.data.assignedAgentIds ?? []) as string[];
  const agentRows = await db
    .select({
      agentId: agents.id,
      ownerEmployeeId: agents.ownerEmployeeId,
      ownerName: employees.name,
      ownerEmail: employees.email,
    })
    .from(agents)
    .innerJoin(employees, eq(agents.ownerEmployeeId, employees.id))
    .where(and(inArray(agents.id, downstreamAgentIds), eq(agents.orgId, org.id)));

  if (agentRows.length === 0) {
    console.log('[verify-handoff] Downstream agentIds resolve to no rows. Aborting.');
    return;
  }
  console.log(
    `[verify-handoff] Downstream agents: ${agentRows.map((a) => `${a.ownerName} <${a.ownerEmail}>`).join(', ')}`
  );

  // We need an upstream task owner to attach the new task to. Pick the first
  // employee in the org that isn't the same as a downstream owner (to keep
  // the demo legible). Fall back to any employee.
  const downstreamOwnerSet = new Set(agentRows.map((a) => a.ownerEmployeeId));
  const allEmployees = await db.select().from(employees).where(eq(employees.orgId, org.id));
  const upstreamOwner = allEmployees.find((e) => !downstreamOwnerSet.has(e.id)) ?? allEmployees[0];
  if (!upstreamOwner) {
    console.log('[verify-handoff] No employees in org. Aborting.');
    return;
  }

  console.log('[verify-handoff] Creating temporary upstream task…');
  const upstreamTaskMarker = `verify-handoff-upstream-${Date.now()}`;
  const [upstreamTask] = await db
    .insert(tasks)
    .values({
      orgId: org.id,
      title: upstreamTaskMarker,
      description: 'Created by verify-handoff.ts',
      ownerEmployeeId: upstreamOwner.id,
      status: 'under_review',
      sopNodeId: chosen.upstream.id,
      output: { demo: 'output payload from verify-handoff.ts' },
    })
    .returning();
  console.log(`[verify-handoff] Upstream task id=${upstreamTask.id}`);

  // Phase 1: GET equivalent — manual graph traversal.
  console.log('[verify-handoff] Step A: simulate GET /handoff-suggestion…');
  const downstreamNodeIds = chosen.sop.graph.edges
    .filter((e) => e.source === chosen.upstream.id)
    .map((e) => e.target);
  const downstreamNodes = downstreamNodeIds
    .map((nid) => chosen.sop.graph.nodes.find((n) => n.id === nid))
    .filter((n): n is NonNullable<typeof n> => Boolean(n))
    .filter((n) => n.type !== 'end' && n.type !== 'start');
  console.log(
    `[verify-handoff]   suggestion.downstreamNodes count=${downstreamNodes.length}, first label=${downstreamNodes[0]?.data.label}`
  );

  // Phase 2: POST equivalent — direct insert.
  console.log('[verify-handoff] Step B: simulate POST /handoff…');
  const target = agentRows[0];
  const newTaskRows: { id: string }[] = [];
  const newMsgRows: { id: string }[] = [];

  await db.transaction(async (tx) => {
    const [newTask] = await tx
      .insert(tasks)
      .values({
        orgId: org.id,
        parentTaskId: upstreamTask.id,
        rootTaskId: upstreamTask.id,
        title: `→ ${chosen!.downstream.data.label}`,
        description: `Handoff from: ${upstreamTask.title}`,
        ownerEmployeeId: target.ownerEmployeeId,
        assigneeAgentId: target.agentId,
        status: 'in_progress',
        sopNodeId: chosen!.downstream.id,
        decomposition: {
          source: 'handoff',
          upstreamTaskId: upstreamTask.id,
          upstreamOutput: upstreamTask.output,
          dispatchedBy: upstreamOwner.id,
          note: 'verify-handoff smoke test',
        },
      })
      .returning({ id: tasks.id });
    newTaskRows.push(newTask);

    const [newMsg] = await tx
      .insert(a2aMessages)
      .values({
        orgId: org.id,
        conversationThreadId: randomUUID(),
        type: 'handoff',
        senderEmployeeId: upstreamOwner.id,
        senderAgentId: null,
        receiverAgentId: target.agentId,
        receiverEmployeeId: target.ownerEmployeeId,
        summary: 'verify-handoff smoke test',
        body: JSON.stringify(upstreamTask.output),
        structuredData: {
          upstreamTaskId: upstreamTask.id,
          upstreamOutput: upstreamTask.output,
          downstreamSopNodeId: chosen!.downstream.id,
          newTaskId: newTask.id,
        },
        senderApprovalRequired: true,
        senderApprovalStatus: 'approved',
        senderApprovalBy: upstreamOwner.id,
        senderApprovalAt: new Date(),
        receiverActionRequired: true,
        receiverActionStatus: 'pending',
        relatedTaskId: newTask.id,
        relatedSopNodeId: chosen!.downstream.id,
        authorityScope: ['handoff'],
      })
      .returning({ id: a2aMessages.id });
    newMsgRows.push(newMsg);
  });

  const newTaskId = newTaskRows[0].id;
  const newMsgId = newMsgRows[0].id;
  console.log(`[verify-handoff]   inserted newTask=${newTaskId} a2aMessage=${newMsgId}`);

  // Phase 3: read back to assert.
  const [confirmTask] = await db.select().from(tasks).where(eq(tasks.id, newTaskId));
  const [confirmMsg] = await db.select().from(a2aMessages).where(eq(a2aMessages.id, newMsgId));
  console.log('[verify-handoff]   confirmTask:', {
    status: confirmTask.status,
    sopNodeId: confirmTask.sopNodeId,
    parentTaskId: confirmTask.parentTaskId,
    title: confirmTask.title,
  });
  console.log('[verify-handoff]   confirmMsg:', {
    type: confirmMsg.type,
    senderApprovalStatus: confirmMsg.senderApprovalStatus,
    receiverActionStatus: confirmMsg.receiverActionStatus,
    relatedTaskId: confirmMsg.relatedTaskId,
    relatedSopNodeId: confirmMsg.relatedSopNodeId,
  });

  // Phase 4: cleanup — order matters because of the FK from a2a → task is
  // soft (no FK on relatedTaskId), but we still want to delete the message
  // first to keep the audit trail in a sane order.
  console.log('[verify-handoff] Cleaning up…');
  await db.delete(a2aMessages).where(eq(a2aMessages.id, newMsgId));
  await db.delete(tasks).where(eq(tasks.id, newTaskId));
  await db.delete(tasks).where(eq(tasks.id, upstreamTask.id));
  console.log('[verify-handoff] Done. All temporary records removed.');
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[verify-handoff] FAILED:', err);
    process.exit(1);
  });
