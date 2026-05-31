import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { employees } from '@/lib/db/schema';
import { theaterMeetings, negotiationSessions } from '@/lib/db/schema/theater';
import { and, eq, inArray } from 'drizzle-orm';
import { publish } from '@/lib/event-bus';
import { recordPrecedent, recordDismissal } from '@/lib/theater/decision-recorder';
import { markEscalateAccepted, publishCommit } from '@/lib/theater/a2a-publisher';
import { resumeMeetingAfterDecision } from '@/lib/theater/meeting-runner';
import { consumeEscalationOptions } from '@/lib/theater/meeting-state';
import { createTasksFromActionItems } from '@/lib/theater/actionitems-to-tasks';
import type { ReportData } from '@/lib/theater/report-schema';

export const runtime = 'nodejs';

/**
 * M1 v4.11 — CEO 决策卡拍板(M1.hotfix: serverless-robust)
 *
 * ⚠️ serverless 设计要点:
 *   原版依赖 meeting-runner 后台 await 一个内存 resumer Promise,但 Vercel 上
 *   meeting POST 和本 /decide 是不同 serverless 实例 → 内存 Map 不共享 →
 *   resume 永远失败 → meeting 卡死不出报告。
 *   修复:/decide 自己完整 finalize(写报告 + 开 task + completed + SSE),
 *   不依赖后台 runner。resumeMeetingAfterDecision 仍调用(本地 dev 有用,
 *   serverless 无害)。
 *
 * Flow:
 *  1. 权限:发起人(meeting.initiatedBy == session.employeeId)
 *  2. 校验:status == 'escalated_pending'(否则 409)
 *  3. 写 decision_precedent + a2a accepted
 *  4. 自己 finalize:构造报告 + 开 task + status='completed' + publish completed
 *  5. publish decision.recorded
 */

const RequestSchema = z
  .object({
    decisionOption: z.enum(['A', 'B', 'C']).optional(),
    rationale: z.string().max(500).optional(),
    dismissed: z.boolean().optional().default(false),
    // 前端把决策卡上看到的真实 3 方案传回(serverless 内存缓存跨实例不可靠,
    // 客户端回传保证先例文本保真)
    clientOptions: z
      .array(
        z.object({
          label: z.enum(['A', 'B', 'C']),
          text: z.string().max(300),
          risk: z.string().max(300).optional().default(''),
          recommended: z.boolean().optional().default(false),
        }),
      )
      .optional(),
  })
  .refine((d) => d.dismissed || !!d.decisionOption, {
    message: 'decisionOption is required unless dismissed=true',
  });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: meetingId } = await params;

  let session;
  try {
    session = await requireSession();
  } catch {
    return NextResponse.json(
      { success: false, error: { code: 'UNAUTHENTICATED', message: '请先登录' } },
      { status: 401 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = RequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: { code: 'INVALID', message: parsed.error.issues[0]?.message ?? '参数不合法' } },
      { status: 422 },
    );
  }
  const { decisionOption, rationale, dismissed, clientOptions } = parsed.data;

  try {
    // 1) 拉 meeting
    const [meeting] = await db
      .select()
      .from(theaterMeetings)
      .where(and(eq(theaterMeetings.id, meetingId), eq(theaterMeetings.orgId, session.orgId)));
    if (!meeting) {
      return NextResponse.json(
        { success: false, error: { code: 'NOT_FOUND', message: 'meeting 不存在' } },
        { status: 404 },
      );
    }

    // 2) 权限
    if (meeting.initiatedBy !== session.employeeId) {
      return NextResponse.json(
        { success: false, error: { code: 'FORBIDDEN', message: '只有发起会议的 CEO 能拍板' } },
        { status: 403 },
      );
    }

    // 3) 状态校验(允许 escalated_pending;幂等:已 resolved 直接返回成功避免前端报错)
    if (meeting.status === 'completed' || meeting.status === 'escalated_resolved') {
      return NextResponse.json({ success: true, data: { precedentId: null, recordedAt: new Date().toISOString(), alreadyDecided: true } });
    }
    if (meeting.status !== 'escalated_pending') {
      return NextResponse.json(
        { success: false, error: { code: 'CONFLICT', message: `meeting 当前状态 ${meeting.status},无法拍板` } },
        { status: 409 },
      );
    }

    // 4) 找 session — 必须显式只选 id,**不能 SELECT ***!
    //    negotiation_sessions 有 topic_embedding (vector 1536) 列,neon
    //    serverless driver 在 SELECT * 带 vector 列时会 "Failed query"。
    //    (bootstrap 同理排除 source_meeting_id。)局部 try/catch 让查询失败时
    //    sessionId=null 优雅降级,不阻塞拍板 finalize。
    let sessionId: string | null = null;
    try {
      const [sessionRow] = await db
        .select({ id: negotiationSessions.id })
        .from(negotiationSessions)
        .where(eq(negotiationSessions.threadId, meetingId))
        .limit(1);
      sessionId = sessionRow?.id ?? null;
    } catch (e) {
      console.error('[decide] negotiation_sessions lookup failed, sessionId=null:', e);
    }

    // 5) options 来源优先级:客户端回传(最可靠) > 内存缓存 > 兜底
    const options =
      (clientOptions && clientOptions.length === 3
        ? clientOptions.map((o) => ({
            label: o.label,
            text: o.text,
            risk: o.risk ?? '',
            recommended: o.recommended ?? false,
          }))
        : null) ??
      consumeEscalationOptions(meetingId) ?? [
        { label: 'A' as const, text: '方案 A', risk: '', recommended: false },
        { label: 'B' as const, text: '方案 B', risk: '', recommended: false },
        { label: 'C' as const, text: '方案 C', risk: '', recommended: true },
      ];

    // 拉参会者(用于 task owner 校验)
    const participantIds = Array.isArray(meeting.participantIds) ? meeting.participantIds : [];
    const participantRows = participantIds.length
      ? await db
          .select({ id: employees.id, role: employees.role })
          .from(employees)
          .where(inArray(employees.id, participantIds))
      : [];
    const participants = participantRows.map((p) => ({ id: p.id, role: p.role }));

    /* ---------------- 否决分支 ---------------- */
    if (dismissed) {
      if (sessionId) await recordDismissal({ sessionId });
      await markEscalateAccepted({ meetingId, decidedByEmployeeId: session.employeeId, dismissed: true });
      const dismissReport: ReportData = {
        summary: `议题"${meeting.topic}"经讨论后,老板否决了所有方案,需要重新评估。`,
        decisions: [],
        actionItems: [],
        dissents: [],
      };
      await db
        .update(theaterMeetings)
        .set({ status: 'completed', reportArtifactId: JSON.stringify(dismissReport), completedAt: new Date() })
        .where(eq(theaterMeetings.id, meetingId));
      publish({ type: 'theater.meeting.completed', orgId: session.orgId, data: { meetingId, report: dismissReport } });
      resumeMeetingAfterDecision(meetingId, { dismissed: true });
      return NextResponse.json({ success: true, data: { precedentId: null, recordedAt: new Date().toISOString() } });
    }

    /* ---------------- 拍板分支 ---------------- */
    const question = `${meeting.topic}`;
    const chosenText = options.find((o) => o.label === decisionOption)?.text ?? '';

    // 5a) 写先例(责任锚点)
    const precedentId = await recordPrecedent({
      orgId: session.orgId,
      sessionId,
      question,
      options,
      chosenLabel: decisionOption!,
      rationale: rationale ?? null,
      decidedByEmployeeId: session.employeeId,
    });

    // 5b) a2a accepted
    await markEscalateAccepted({ meetingId, decidedByEmployeeId: session.employeeId, dismissed: false });

    // 5c) 决策人 name
    const [decider] = await db
      .select({ name: employees.name })
      .from(employees)
      .where(eq(employees.id, session.employeeId))
      .limit(1);
    const decidedByName = decider?.name ?? '老板';

    // 5d) 构造报告 + 开 task(serverless-robust:decide 自己 finalize,不靠后台 runner)
    const report: ReportData = {
      summary: `老板就"${meeting.topic}"拍板:采纳方案 ${decisionOption}「${chosenText}」。${rationale ? ` 理由:${rationale}` : ''}`,
      decisions: [{ text: chosenText, agreed: true }],
      actionItems: [
        {
          ownerEmployeeId: session.employeeId,
          description: `执行老板决策:${chosenText}`.slice(0, 200),
          deadline: null,
        },
      ],
      dissents: [],
    };
    await createTasksFromActionItems({
      orgId: session.orgId,
      meetingId,
      participants: participants.length ? participants : [{ id: session.employeeId, role: 'owner' }],
      actionItems: report.actionItems,
    });
    await publishCommit({ orgId: session.orgId, meetingId, summary: report.summary.slice(0, 500) });

    // 5e) meeting completed
    await db
      .update(theaterMeetings)
      .set({ status: 'completed', reportArtifactId: JSON.stringify(report), completedAt: new Date() })
      .where(eq(theaterMeetings.id, meetingId));

    // 5f) SSE:先推 decision.recorded(决策先例区 + 金色闪光),再推 completed(报告卡)
    publish({
      type: 'theater.decision.recorded',
      orgId: session.orgId,
      data: {
        meetingId,
        precedentId,
        question,
        chosenOption: { label: decisionOption!, text: chosenText },
        decidedByName,
      },
    });
    publish({ type: 'theater.meeting.completed', orgId: session.orgId, data: { meetingId, report } });

    // 本地 dev 若后台 runner 在等,顺便唤醒(serverless 无害)
    resumeMeetingAfterDecision(meetingId, {
      dismissed: false,
      chosenLabel: decisionOption!,
      chosenText,
      precedentId,
    });

    return NextResponse.json({
      success: true,
      data: { precedentId, recordedAt: new Date().toISOString() },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    // drizzle/neon 把真正的 postgres 错误放在 e.cause,e.message 只是 "Failed query"
    // 包装。把 cause 链全展开,定位真因(NOT NULL / FK / 类型 等)。
    const causes: string[] = [];
    let cur: unknown = e;
    for (let i = 0; i < 4 && cur && typeof cur === 'object'; i++) {
      const c = (cur as { cause?: unknown }).cause;
      if (!c) break;
      const cm = c instanceof Error ? `${c.message}` : String(c);
      const code = (c as { code?: string }).code;
      const detail = (c as { detail?: string }).detail;
      const constraint = (c as { constraint?: string }).constraint;
      causes.push([cm, code && `code=${code}`, detail && `detail=${detail}`, constraint && `constraint=${constraint}`].filter(Boolean).join(' '));
      cur = c;
    }
    const causeStr = causes.length ? ` || CAUSE: ${causes.join(' <- ')}` : '';
    console.error(`[decide] failed meetingId=${meetingId}:`, msg, causeStr);
    return NextResponse.json(
      { success: false, error: { code: 'DECIDE_FAILED', message: `拍板处理失败: ${msg}${causeStr}` } },
      { status: 500 },
    );
  }
}
