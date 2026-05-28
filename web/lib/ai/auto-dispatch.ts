import 'server-only';
import { eq } from 'drizzle-orm';
import { generateText, stepCountIs } from 'ai';
import { db } from '@/lib/db/client';
import { a2aMessages, agents, employees, organizations } from '@/lib/db/schema';
import { aiModel } from '@/lib/ai/gateway';
import { buildAgentSystemPrompt } from '@/lib/ai/prompts';
import { buildAgentTools } from '@/lib/ai/tools';
import { logAction } from '@/lib/audit';

/**
 * Auto-dispatch on a2a accept (api.md §4.0b).
 *
 * When the receiver employee clicks Accept on an incoming a2a message, we
 * fire-and-forget invoke the receiver's agent with a non-streaming
 * generateText call. The agent receives:
 *   - its own system prompt (buildAgentSystemPrompt)
 *   - a framing user message describing the incoming message + sender
 *   - the same tools the chat route gives (sendA2AMessage, queryKnowledge,
 *     listMyTasks, escalateToHuman, markTaskReadyForSubmit)
 * with `stopWhen: stepCountIs(4)` so the agent can read context, optionally
 * make one tool call (typically sendA2AMessage to reply), and produce a
 * final response — all without unbounded recursion.
 *
 * Architecture choice — setImmediate vs Inngest: see ideation.md §6
 * "2026-04-25 · Agent mesh 可视化 + Accept 自动派发". setImmediate keeps
 * the accept HTTP response sub-100ms and matches the existing
 * knowledge-pipeline pattern. A single dispatch is seconds-long, doesn't
 * need durable retries, and Inngest is reserved for long-running step
 * orchestration (task review, theater meetings).
 *
 * NEVER throws. All failures are logged into audit_log and swallowed —
 * this runs after the HTTP response has already been sent.
 */
export async function runReceiverAutoDispatch(messageId: string, orgId: string): Promise<void> {
  try {
    // ---- 1. Load context ----
    const [msg] = await db
      .select()
      .from(a2aMessages)
      .where(eq(a2aMessages.id, messageId))
      .limit(1);
    if (!msg || msg.orgId !== orgId) return;
    if (!msg.receiverAgentId || !msg.receiverEmployeeId) {
      await safeLog(orgId, messageId, 'a2a.auto_dispatch.skipped', {
        reason: 'no-receiver-binding',
      });
      return;
    }

    const [receiverAgent] = await db
      .select()
      .from(agents)
      .where(eq(agents.id, msg.receiverAgentId))
      .limit(1);
    if (!receiverAgent) {
      await safeLog(orgId, messageId, 'a2a.auto_dispatch.skipped', {
        reason: 'receiver-agent-not-found',
      });
      return;
    }
    if (receiverAgent.status !== 'active') {
      await safeLog(orgId, messageId, 'a2a.auto_dispatch.skipped', {
        reason: `receiver-agent-${receiverAgent.status}`,
      });
      return;
    }

    const [receiverEmployee] = await db
      .select()
      .from(employees)
      .where(eq(employees.id, msg.receiverEmployeeId))
      .limit(1);
    if (!receiverEmployee) {
      await safeLog(orgId, messageId, 'a2a.auto_dispatch.skipped', {
        reason: 'receiver-employee-not-found',
      });
      return;
    }

    const [org] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.id, orgId))
      .limit(1);
    if (!org) return;

    // Sender info — best-effort. Falls back to "another teammate" when the
    // sender employee was deleted (set null cascade).
    let senderName = 'another teammate';
    let senderTitle: string | null = null;
    if (msg.senderEmployeeId) {
      const [s] = await db
        .select()
        .from(employees)
        .where(eq(employees.id, msg.senderEmployeeId))
        .limit(1);
      if (s) {
        senderName = s.name;
        senderTitle = s.title;
      }
    }

    // ---- 2. Build prompts ----
    const system = buildAgentSystemPrompt({
      agent: receiverAgent,
      owner: receiverEmployee,
      organization: org,
    });

    const titleSuffix = senderTitle ? `（${senderTitle}）` : '';
    const userPrompt = [
      `你（${receiverAgent.name}，${receiverEmployee.name} 的代表）刚刚收到一条来自 ${senderName}${titleSuffix} 的 ${msg.type.toUpperCase()} 消息。`,
      ``,
      `标题：${msg.summary ?? '(无)'}`,
      `正文：${msg.body ?? '(无)'}`,
      `会话 thread id：${msg.conversationThreadId}`,
      `原消息 id：${messageId}`,
      ``,
      `请阅读并决定如何处理。可用工具：`,
      `- sendA2AMessage（用 replyToMessageId='${messageId}' 在同一 thread 回复 sender）`,
      `- queryKnowledge（查公司知识库）`,
      `- listMyTasks（查自己的待办）`,
      `- escalateToHuman（自己拿不准时召唤人）`,
      ``,
      `若你认为只需要确认收到、无需进一步动作，调用 sendA2AMessage type='inform' 简短回复即可。`,
      `若你的回复是承诺/请求/移交（commit/request/handoff），sender approval 会自动触发——你不需要绕过。`,
      `保持简洁。回复完成后给一个 1 句话的处理总结。`,
    ].join('\n');

    const tools = buildAgentTools({
      orgId,
      callerEmployeeId: receiverEmployee.id,
      callerAgentId: receiverAgent.id,
    });

    // ---- 3. Run agent (non-streaming, capped at 4 steps) ----
    const startedAt = Date.now();
    const result = await generateText({
      model: aiModel(receiverAgent.model),
      system,
      prompt: userPrompt,
      tools,
      stopWhen: stepCountIs(4),
    });

    const elapsedMs = Date.now() - startedAt;
    const toolCallCount = result.steps.reduce((acc, step) => acc + step.toolCalls.length, 0);

    await safeLog(orgId, messageId, 'a2a.auto_dispatch.complete', {
      receiverAgentId: receiverAgent.id,
      receiverEmployeeId: receiverEmployee.id,
      steps: result.steps.length,
      toolCallCount,
      finishReason: result.finishReason,
      elapsedMs,
    });
  } catch (err) {
    // Fire-and-forget — never let a dispatch failure cascade. Persist into
    // audit_log so this is debuggable.
    await safeLog(orgId, messageId, 'a2a.auto_dispatch.failed', {
      error: err instanceof Error ? err.message : String(err),
      stack: err instanceof Error ? err.stack?.slice(0, 1000) : undefined,
    });
  }
}

async function safeLog(
  orgId: string,
  messageId: string,
  action: string,
  payload: Record<string, unknown>
): Promise<void> {
  try {
    await logAction({
      orgId,
      actorType: 'system',
      actorId: messageId,
      action,
      resource: 'a2a_message',
      resourceId: messageId,
      payload,
    });
  } catch {
    // audit log itself failed — nothing more we can do from background
  }
}
