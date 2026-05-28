/**
 * verify-sop-meeting-persist.ts — schema/contract test for SOP team-discussion
 * transcript persistence (api.md §8.6.1, ideation §6).
 *
 * What this verifies (pure data-layer, no LLM):
 *   1. We can write the meeting message shape that lib/ai/sop-discussion.ts
 *      writes — including the structuredData jsonb with kind/sopName/etc.
 *   2. The shape is queryable by `structuredData->>'kind' = 'sop_meeting'`,
 *      which is what the my-agent mesh tab thread list relies on (see
 *      web/components/my-agent/a2a-thread-panel.tsx and
 *      web/app/api/agents/[id]/threads/route.ts).
 *   3. sender = manager + receiver = CEO is renderable from the existing
 *      thread detail page (we don't render — we just confirm both agents +
 *      employees exist + are linkable).
 *   4. The synthesis row (sender = CEO + receiver = CEO) sits in the same
 *      thread as the manager speeches.
 *
 * Why no LLM call: the LLM path is already covered by verify-sop-generation.ts.
 * The new contract being introduced in this iteration is the persistence
 * shape, not the LLM behavior. Combining both into one script would slow
 * iteration loops (LLM call ~30-60s) and double-cover what's already tested.
 *
 * Cleanup: deletes everything it inserts.
 */

import 'dotenv/config';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import * as schema from '../lib/db/schema';

const { organizations, agents, employees, a2aMessages } = schema;

if (!process.env.DATABASE_URL) {
  console.error('[verify-meeting] DATABASE_URL is required');
  process.exit(1);
}
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool, { schema });

async function main() {
  const [org] = await db.select().from(organizations).limit(1);
  if (!org) {
    console.log('[verify-meeting] No organization found.');
    return;
  }

  // ---- 1. Pick CEO + at least 1 manager ----
  const emps = await db
    .select()
    .from(employees)
    .where(and(eq(employees.orgId, org.id), eq(employees.status, 'active')));
  const ceoEmp = emps.find((e) => e.role === 'owner' || e.role === 'admin');
  const managerEmps = emps.filter((e) => e.role === 'manager').slice(0, 3);

  if (!ceoEmp || managerEmps.length < 1) {
    console.log(
      `[verify-meeting] Need ≥1 owner/admin + ≥1 manager. Have ceo=${!!ceoEmp}, managers=${managerEmps.length}.`
    );
    return;
  }

  const allParticipantIds = [ceoEmp.id, ...managerEmps.map((m) => m.id)];
  const ags = await db
    .select()
    .from(agents)
    .where(and(eq(agents.orgId, org.id), inArray(agents.ownerEmployeeId, allParticipantIds)));
  const agentByOwner = new Map(ags.map((a) => [a.ownerEmployeeId, a]));
  const ceoAgent = agentByOwner.get(ceoEmp.id);
  if (!ceoAgent) {
    console.log('[verify-meeting] CEO has no agent. Skipping.');
    return;
  }
  const managerAgents = managerEmps
    .map((m) => ({ emp: m, agent: agentByOwner.get(m.id) }))
    .filter((x): x is { emp: typeof managerEmps[number]; agent: typeof ceoAgent } => Boolean(x.agent));
  if (managerAgents.length === 0) {
    console.log('[verify-meeting] No managers with agents. Skipping.');
    return;
  }

  console.log(
    `[verify-meeting] org=${org.name} ceo=${ceoEmp.name} managers=${managerAgents.map((m) => m.emp.name).join(', ')}`
  );

  // ---- 2. Insert meeting messages (mirror lib/ai/sop-discussion.ts shape) ----
  const meetingThreadId = crypto.randomUUID();
  const sopName = `verify-meeting-${Date.now()}`;
  const sopDescription = 'Smoke test for transcript persistence shape.';
  const participantAgentIds = [ceoAgent.id, ...managerAgents.map((m) => m.agent.id)];

  console.log(`[verify-meeting] meetingThreadId=${meetingThreadId}`);

  const inserted: { id: string }[] = [];

  for (const m of managerAgents) {
    const speech = `[${m.emp.name}] 我建议先把客户对接和安全合规并行，再做培训交付。`;
    const [row] = await db
      .insert(a2aMessages)
      .values({
        orgId: org.id,
        conversationThreadId: meetingThreadId,
        type: 'sync',
        senderAgentId: m.agent.id,
        senderEmployeeId: m.emp.id,
        receiverAgentId: ceoAgent.id,
        receiverEmployeeId: ceoEmp.id,
        authorityScope: ['meeting:speak'],
        summary: speech.slice(0, 100),
        body: speech,
        structuredData: {
          kind: 'sop_meeting',
          sopName,
          sopDescription,
          participantAgentIds,
          meetingPhase: 'discussion',
          speakerRole: 'manager',
          speakerTitle: m.emp.title,
          meetingThreadId,
        },
        senderApprovalRequired: false,
        senderApprovalStatus: 'auto',
        receiverActionRequired: false,
      })
      .returning({ id: a2aMessages.id });
    inserted.push(row);
  }

  // Synthesis row — sender = CEO, receiver = CEO (self-addressed)
  const [synthRow] = await db
    .insert(a2aMessages)
    .values({
      orgId: org.id,
      conversationThreadId: meetingThreadId,
      type: 'sync',
      senderAgentId: ceoAgent.id,
      senderEmployeeId: ceoEmp.id,
      receiverAgentId: ceoAgent.id,
      receiverEmployeeId: ceoEmp.id,
      authorityScope: ['meeting:synthesize'],
      summary: `已综合团队意见，生成 SOP：${sopName}（5 节点 · 5 边）`,
      body: '节点：start → 客户对接 → 安全合规 → 培训交付 → end',
      structuredData: {
        kind: 'sop_meeting_synthesis',
        sopName,
        sopDescription,
        participantAgentIds,
        meetingPhase: 'synthesis',
        nodeCount: 5,
        edgeCount: 5,
        meetingThreadId,
      },
      senderApprovalRequired: false,
      senderApprovalStatus: 'auto',
      receiverActionRequired: false,
    })
    .returning({ id: a2aMessages.id });
  inserted.push(synthRow);

  console.log(`[verify-meeting] inserted ${inserted.length} messages`);

  // ---- 3. Query: structuredData->>'kind' filter ----
  const fetched = await db
    .select()
    .from(a2aMessages)
    .where(
      and(
        eq(a2aMessages.orgId, org.id),
        eq(a2aMessages.conversationThreadId, meetingThreadId),
        sql`${a2aMessages.structuredData}->>'kind' IN ('sop_meeting','sop_meeting_synthesis')`
      )
    );
  console.log(`[verify-meeting] structuredData filter returned ${fetched.length} rows`);

  // ---- 4. Threads index lookup for one of the manager agents ----
  // (Mirrors GET /api/agents/:id/threads)
  const firstMgr = managerAgents[0];
  const threadProbe = await db
    .select()
    .from(a2aMessages)
    .where(
      and(
        eq(a2aMessages.orgId, org.id),
        eq(a2aMessages.conversationThreadId, meetingThreadId)
      )
    );
  const mgrInThread = threadProbe.some(
    (m) => m.senderAgentId === firstMgr.agent.id || m.receiverAgentId === firstMgr.agent.id
  );
  console.log(
    `[verify-meeting] manager ${firstMgr.emp.name} appears in thread: ${mgrInThread}`
  );
  const ceoInThread = threadProbe.some(
    (m) => m.senderAgentId === ceoAgent.id || m.receiverAgentId === ceoAgent.id
  );
  console.log(`[verify-meeting] ceo ${ceoEmp.name} appears in thread: ${ceoInThread}`);

  // ---- 5. Validate shape ----
  const expectedMin = managerAgents.length + 1; // managers + synthesis
  const shapeOk =
    fetched.length === expectedMin &&
    fetched.every((m) => {
      const sd = m.structuredData as { kind?: string; sopName?: string; meetingPhase?: string };
      return sd && typeof sd.kind === 'string' && sd.sopName === sopName;
    });

  console.log(`[verify-meeting] expected ${expectedMin}, actual ${fetched.length}, shape ${shapeOk ? 'PASS' : 'FAIL'}`);
  console.log(`[verify-meeting] HITL non-pollution: senderApprovalStatus all 'auto'? ${fetched.every((m) => m.senderApprovalStatus === 'auto')}`);
  console.log(`[verify-meeting] HITL non-pollution: receiverActionRequired all false? ${fetched.every((m) => m.receiverActionRequired === false)}`);

  // ---- 6. Cleanup ----
  await db.delete(a2aMessages).where(
    inArray(
      a2aMessages.id,
      inserted.map((r) => r.id)
    )
  );
  console.log(`[verify-meeting] cleaned up ${inserted.length} messages`);

  const allOk = shapeOk && mgrInThread && ceoInThread;
  console.log(`[verify-meeting] RESULT ${allOk ? 'PASS' : 'FAIL'}`);
  if (!allOk) process.exitCode = 1;
}

main()
  .then(() => process.exit(process.exitCode ?? 0))
  .catch((err) => {
    console.error('[verify-meeting] FAILED:', err);
    process.exit(1);
  });
