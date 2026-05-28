/**
 * verify-agent-mesh.ts — smoke test for the agent-mesh feature
 * (ideation §6 "2026-04-25 · Agent mesh 可视化", api.md §4.0a/§4.0b).
 *
 * What it covers:
 *   Block A — Accept auto-dispatch:
 *     1. Pick two distinct active agents in the same org.
 *     2. Insert an a2a 'inform' message (sender approved, receiver pending).
 *     3. Mark receiver 'accepted' directly + invoke the SAME generateText +
 *        tools call that lib/ai/auto-dispatch.ts runs (re-implemented inline
 *        because that lib uses `import 'server-only'` — tsx scripts can't
 *        import it; same workaround as verify-prompt-init / verify-skill-init).
 *     4. Assert at least one of:
 *        (a) a reply a2a message with replyToMessageId points back at the
 *            seeded message, OR
 *        (b) the generateText call completed cleanly (finishReason set).
 *   Block B/C — Threads endpoint shape:
 *     5. Mirror the GET /api/agents/:id/threads logic and assert the seeded
 *        thread shows up for the receiver agent.
 *
 * Skips gracefully (exit 0) when AI_GATEWAY_API_KEY missing or org has < 2
 * active agents.
 *
 * Cleanup: seeded a2a + reply messages are deleted at the end.
 */

import 'dotenv/config';
import { and, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import { generateText, stepCountIs, tool } from 'ai';
import { z } from 'zod';
import * as schema from '../lib/db/schema';

const { organizations, agents, employees, a2aMessages, auditLog } = schema;

if (!process.env.DATABASE_URL) {
  console.error('[verify-agent-mesh] DATABASE_URL is required');
  process.exit(1);
}
if (!process.env.AI_GATEWAY_API_KEY) {
  console.log('[verify-agent-mesh] SKIP — AI_GATEWAY_API_KEY not set, cannot test dispatch end-to-end.');
  process.exit(0);
}
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool, { schema });

const SEED_MARKER = `verify-agent-mesh-${Date.now()}`;

async function main() {
  console.log(`[verify-agent-mesh] marker=${SEED_MARKER}`);

  // ---- 1. Pick org + two distinct active agents ----
  const [org] = await db.select().from(organizations).limit(1);
  if (!org) {
    console.log('[verify-agent-mesh] No organization found.');
    return;
  }
  console.log(`[verify-agent-mesh] org=${org.id} (${org.name})`);

  const allAgents = await db
    .select()
    .from(agents)
    .where(and(eq(agents.orgId, org.id), eq(agents.status, 'active')))
    .limit(20);
  if (allAgents.length < 2) {
    console.log(
      `[verify-agent-mesh] Need ≥2 active agents in org. Have ${allAgents.length}. Skipping.`
    );
    return;
  }
  const sender = allAgents[0];
  const receiver = allAgents.find((a) => a.ownerEmployeeId !== sender.ownerEmployeeId);
  if (!receiver) {
    console.log('[verify-agent-mesh] All active agents share an owner. Skipping.');
    return;
  }
  const [senderEmp] = await db.select().from(employees).where(eq(employees.id, sender.ownerEmployeeId));
  const [receiverEmp] = await db.select().from(employees).where(eq(employees.id, receiver.ownerEmployeeId));
  if (!receiverEmp || !senderEmp) {
    console.log('[verify-agent-mesh] Missing employee rows. Aborting.');
    return;
  }
  console.log(
    `[verify-agent-mesh] sender=${sender.name}/${senderEmp.name}  receiver=${receiver.name}/${receiverEmp.name}`
  );

  // ---- 2. Seed a2a inform message ----
  const threadId = crypto.randomUUID();
  const [seededMsg] = await db
    .insert(a2aMessages)
    .values({
      orgId: org.id,
      conversationThreadId: threadId,
      type: 'inform',
      senderAgentId: sender.id,
      senderEmployeeId: sender.ownerEmployeeId,
      receiverAgentId: receiver.id,
      receiverEmployeeId: receiver.ownerEmployeeId,
      authorityScope: ['mesh:smoke'],
      summary: `[${SEED_MARKER}] mesh smoke test inform`,
      body: 'Hi, just letting you know I shipped the Q2 plan v1. No action needed.',
      senderApprovalRequired: false,
      senderApprovalStatus: 'auto',
      receiverActionRequired: true,
      receiverActionStatus: 'pending',
    })
    .returning();
  console.log(`[verify-agent-mesh] seeded message id=${seededMsg.id} thread=${threadId}`);

  // ---- 3. Mark accepted (what accept route does) ----
  await db
    .update(a2aMessages)
    .set({
      receiverActionStatus: 'accepted',
      receiverActionBy: receiverEmp.id,
      receiverActionAt: new Date(),
    })
    .where(eq(a2aMessages.id, seededMsg.id));

  // ---- 4. Invoke dispatch — same shape as lib/ai/auto-dispatch.ts ----
  // Inlined because that file imports server-only modules. The logic mirrors
  // production: build framing user prompt, give agent the sendA2AMessage
  // tool, call generateText with stepCountIs(4).
  console.log('[verify-agent-mesh] invoking dispatch (hits AI Gateway)…');
  const startedAt = Date.now();

  const sendA2ATool = tool({
    description:
      "Send a reply a2a message to the original sender. Use replyToMessageId to keep the thread.",
    inputSchema: z.object({
      type: z.enum(['inform', 'sync', 'request', 'commit', 'handoff', 'escalate', 'block']),
      summary: z.string().min(1).max(280),
      body: z.string().min(1).max(4000),
      authorityScope: z.array(z.string()),
      replyToMessageId: z.string().uuid().optional(),
    }),
    execute: async (args) => {
      const requiresSenderApproval = ['request', 'commit', 'handoff'].includes(args.type);
      const receiverActionRequired = ['request', 'commit', 'handoff', 'escalate', 'block'].includes(
        args.type
      );
      const [msg] = await db
        .insert(a2aMessages)
        .values({
          orgId: org.id,
          conversationThreadId: threadId,
          type: args.type,
          senderAgentId: receiver.id,
          senderEmployeeId: receiver.ownerEmployeeId,
          receiverAgentId: sender.id,
          receiverEmployeeId: sender.ownerEmployeeId,
          authorityScope: args.authorityScope,
          summary: args.summary,
          body: args.body,
          senderApprovalRequired: requiresSenderApproval,
          senderApprovalStatus: requiresSenderApproval ? 'pending' : 'auto',
          receiverActionRequired,
          receiverActionStatus: receiverActionRequired ? 'pending' : null,
          replyToMessageId: args.replyToMessageId ?? seededMsg.id,
        })
        .returning();
      return { messageId: msg.id, status: 'dispatched' };
    },
  });

  const userPrompt = [
    `你（${receiver.name}，${receiverEmp.name} 的代表）刚刚收到一条来自 ${senderEmp.name}（${senderEmp.title ?? '同事'}）的 INFORM 消息。`,
    ``,
    `标题：${seededMsg.summary}`,
    `正文：${seededMsg.body}`,
    `会话 thread id：${seededMsg.conversationThreadId}`,
    `原消息 id：${seededMsg.id}`,
    ``,
    `请阅读并决定如何处理。可用工具：sendA2AMessage（用 replyToMessageId='${seededMsg.id}' 在同一 thread 回复 sender）。`,
    ``,
    `若你认为只需要确认收到、无需进一步动作，调用 sendA2AMessage type='inform' 简短回复即可。`,
    `保持简洁。回复完成后给一个 1 句话的处理总结。`,
  ].join('\n');

  const personaSection = receiver.systemPrompt?.trim()
    ? receiver.systemPrompt.trim()
    : `You are ${receiverEmp.name}'s dedicated AI delegate.`;
  const system = `You are ${receiver.name}, ${receiverEmp.name}'s AI representative at ${org.name}.\n\n# Your Role\n${personaSection}\n\n# Communication\nWhen replying to peers, use the sendA2AMessage tool. Keep replies brief and professional.`;

  let dispatchOk = false;
  let toolCallCount = 0;
  try {
    const result = await generateText({
      model: receiver.model,
      system,
      prompt: userPrompt,
      tools: { sendA2AMessage: sendA2ATool },
      stopWhen: stepCountIs(4),
    });
    toolCallCount = result.steps.reduce((acc, step) => acc + step.toolCalls.length, 0);
    console.log(
      `[verify-agent-mesh] dispatch finished in ${Date.now() - startedAt}ms steps=${result.steps.length} toolCalls=${toolCallCount} finishReason=${result.finishReason}`
    );
    dispatchOk = true;
  } catch (err) {
    console.log(`[verify-agent-mesh] dispatch FAILED: ${err instanceof Error ? err.message : String(err)}`);
  }

  // ---- 5. Assert reply OR clean completion ----
  const replies = await db
    .select()
    .from(a2aMessages)
    .where(eq(a2aMessages.replyToMessageId, seededMsg.id));
  console.log(`[verify-agent-mesh] replies in DB: ${replies.length}`);
  for (const r of replies) {
    console.log(
      `  reply: id=${r.id} type=${r.type} summary="${r.summary?.slice(0, 80)}"`
    );
  }
  const replyOk = replies.length > 0;

  // ---- 6. Threads endpoint shape verification ----
  console.log('[verify-agent-mesh] verifying threads index for receiver agent…');
  const receiverMessages = await db
    .select()
    .from(a2aMessages)
    .where(
      and(
        eq(a2aMessages.orgId, org.id),
        or(eq(a2aMessages.senderAgentId, receiver.id), eq(a2aMessages.receiverAgentId, receiver.id))
      )
    )
    .orderBy(desc(a2aMessages.createdAt))
    .limit(100);
  const seedInThread = receiverMessages.some((m) => m.conversationThreadId === threadId);
  console.log(
    `  receiver thread index: total=${receiverMessages.length}, seeded thread present=${seedInThread}`
  );
  const threadsOk = seedInThread;

  // ---- 7. Cleanup ----
  console.log('[verify-agent-mesh] cleanup…');
  if (replies.length > 0) {
    await db.delete(a2aMessages).where(
      inArray(
        a2aMessages.id,
        replies.map((r) => r.id)
      )
    );
  }
  await db.delete(a2aMessages).where(eq(a2aMessages.id, seededMsg.id));

  console.log(
    `[verify-agent-mesh] RESULT dispatch=${dispatchOk ? 'PASS' : 'FAIL'} reply=${replyOk ? 'PASS' : 'NO-REPLY (acceptable for inform)'} threads=${threadsOk ? 'PASS' : 'FAIL'}`
  );

  if (!dispatchOk || !threadsOk) {
    process.exitCode = 1;
  }
}

void sql; // suppress unused-import warning when removed
void auditLog;

main()
  .then(() => process.exit(process.exitCode ?? 0))
  .catch((err) => {
    console.error('[verify-agent-mesh] FAILED:', err);
    process.exit(1);
  });
