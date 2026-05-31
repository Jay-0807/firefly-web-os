import 'server-only';
import { db } from '@/lib/db/client';
import { a2aMessages } from '@/lib/db/schema';
import { eq, and } from 'drizzle-orm';

/**
 * M1 v4.11 — Theater meeting 全程写 a2a_messages 表
 *
 * Why this exists:
 *  之前 meeting 报告只是 JSON blob,a2a 协议根本不知道这场会发生过。
 *  这是 PRD 第 2 大同步缺口 — meeting 不进 a2a 表 → a2a deadlock detection /
 *  escalation 链 / 跨会议责任追溯全部失效。
 *
 * Hooks(5 处):
 *  1. publishMeetingCreated   — meeting 创建      type='inform'
 *  2. publishSpoken           — 每轮发言          type='sync'
 *  3. publishCommit           — meeting 收敛       type='commit'
 *  4. publishEscalate         — 6 轮升级           type='escalate' + requiresHumanApproval=true
 *  5. publishDecided          — CEO 拍板          update escalate.receiverActionStatus='accepted'
 *
 * Critical rules(对应 RULES.md 红线 3):
 *  - 任何 publish 失败都 try/catch + console.error,**不阻塞 meeting 主流程**
 *  - threadId 用 meetingId(逻辑统一,跨表联查)
 */

export type PublisherParticipant = {
  id: string;
  agentId: string | null;
  name?: string;
};

export async function publishMeetingCreated(args: {
  orgId: string;
  meetingId: string;
  topic: string;
  initiator: PublisherParticipant;
}): Promise<void> {
  try {
    await db.insert(a2aMessages).values({
      orgId: args.orgId,
      conversationThreadId: args.meetingId,
      type: 'inform',
      senderEmployeeId: args.initiator.id,
      senderAgentId: args.initiator.agentId,
      summary: `会议召集:${args.topic.slice(0, 200)}`,
    });
  } catch (e) {
    console.error('[a2a-publisher] publishMeetingCreated failed:', e);
  }
}

export async function publishSpoken(args: {
  orgId: string;
  meetingId: string;
  speaker: PublisherParticipant;
  content: string;
  round: number;
}): Promise<void> {
  try {
    await db.insert(a2aMessages).values({
      orgId: args.orgId,
      conversationThreadId: args.meetingId,
      type: 'sync',
      senderEmployeeId: args.speaker.id,
      senderAgentId: args.speaker.agentId,
      summary: `R${args.round} ${args.content.slice(0, 200)}`,
      body: args.content,
    });
  } catch (e) {
    console.error('[a2a-publisher] publishSpoken failed:', e);
  }
}

export async function publishCommit(args: {
  orgId: string;
  meetingId: string;
  summary: string;
}): Promise<void> {
  try {
    await db.insert(a2aMessages).values({
      orgId: args.orgId,
      conversationThreadId: args.meetingId,
      type: 'commit',
      summary: args.summary.slice(0, 500),
    });
  } catch (e) {
    console.error('[a2a-publisher] publishCommit failed:', e);
  }
}

export async function publishEscalate(args: {
  orgId: string;
  meetingId: string;
  ceoEmployeeId: string;
  ceoAgentId: string | null;
  summary: string;
}): Promise<string | null> {
  try {
    const [row] = await db
      .insert(a2aMessages)
      .values({
        orgId: args.orgId,
        conversationThreadId: args.meetingId,
        type: 'escalate',
        receiverEmployeeId: args.ceoEmployeeId,
        receiverAgentId: args.ceoAgentId,
        summary: args.summary.slice(0, 500),
        senderApprovalRequired: true,
        senderApprovalStatus: 'pending',
        receiverActionRequired: true,
        receiverActionStatus: 'pending',
      })
      .returning({ id: a2aMessages.id });
    return row?.id ?? null;
  } catch (e) {
    console.error('[a2a-publisher] publishEscalate failed:', e);
    return null;
  }
}

/**
 * CEO 拍板后调用 — 把 meeting 的 escalate 消息标 accepted。
 * 必须按 threadId + type='escalate' 查最新一条(可能未来一场会议升级多次)。
 */
export async function markEscalateAccepted(args: {
  meetingId: string;
  decidedByEmployeeId: string;
  dismissed?: boolean;
}): Promise<void> {
  try {
    const status = args.dismissed ? 'rejected' : 'accepted';
    await db
      .update(a2aMessages)
      .set({
        receiverActionStatus: status,
        receiverActionBy: args.decidedByEmployeeId,
        receiverActionAt: new Date(),
        senderApprovalStatus: args.dismissed ? 'rejected' : 'approved',
        senderApprovalBy: args.decidedByEmployeeId,
        senderApprovalAt: new Date(),
      })
      .where(
        and(
          eq(a2aMessages.conversationThreadId, args.meetingId),
          eq(a2aMessages.type, 'escalate'),
        ),
      );
  } catch (e) {
    console.error('[a2a-publisher] markEscalateAccepted failed:', e);
  }
}
