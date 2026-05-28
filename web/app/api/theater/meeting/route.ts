import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { employees, agents } from '@/lib/db/schema';
import { theaterMeetings } from '@/lib/db/schema/theater';
import { and, eq, ne } from 'drizzle-orm';
import { publish } from '@/lib/event-bus';
import { inngest } from '@/lib/inngest/client';
import { runMeetingDiscussion } from '@/lib/theater/meeting-runner';

export const runtime = 'nodejs';

const RequestSchema = z.object({
  topic: z.string().min(3).max(100),
  participantHint: z.array(z.string().uuid()).optional(),
});

export async function POST(req: Request) {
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
      { success: false, error: { code: 'TOPIC_INVALID', message: '主题长度需 3-100 字' } },
      { status: 400 },
    );
  }

  const { topic, participantHint } = parsed.data;

  // Participant selection: 简化版 — 取所有非 CEO 员工的前 5 个（含部门 lead 优先）
  // 真实生产可换 embedding 相似度匹配
  const empRows = await db
    .select()
    .from(employees)
    .where(and(eq(employees.orgId, session.orgId), ne(employees.id, session.employeeId)));
  const candidates = participantHint
    ? empRows.filter((e) => participantHint.includes(e.id))
    : empRows.filter((e) => /VP|总监|经理|主管|CTO|COO|总裁/i.test(e.title ?? ''));
  const selected = candidates.slice(0, 5);

  if (selected.length === 0) {
    return NextResponse.json(
      { success: false, error: { code: 'NO_PARTICIPANTS', message: '找不到合适的参会者' } },
      { status: 400 },
    );
  }

  const [meeting] = await db
    .insert(theaterMeetings)
    .values({
      orgId: session.orgId,
      topic,
      initiatedBy: session.employeeId,
      status: 'gathering',
      participantIds: selected.map((e) => e.id),
    })
    .returning();

  // 启动 AI 讨论:**临时强制 inline**(跳过 Inngest)
  // 原因:Inngest dev server 异步执行 step 时,publish 的 in-memory 订阅者 Map 可能不在
  // 同一 module 实例,导致 SSE 收不到 transcript。inline 在 API 同请求上下文 publish 稳定。
  // TODO 调试:查 Inngest step callback 是否能访问 SSE subscriber
  void inngest; // 暂时不用,保留 import 防止 lint 报错
  console.log('[theater/meeting] kicking off inline runner (forced, background)');
  runMeetingDiscussion({
    orgId: session.orgId,
    meetingId: meeting.id,
    topic,
    participantIds: selected.map((e) => e.id),
  }).catch((e) => console.error('[theater/meeting] inline runner failed:', e));

  // 广播 SSE，让前端 Phaser 触发 walk-in 动画
  publish({
    type: 'theater.meeting.gathering',
    orgId: session.orgId,
    data: {
      meetingId: meeting.id,
      topic,
      participantIds: selected.map((e) => e.id),
    },
  });

  return NextResponse.json({
    success: true,
    data: {
      meetingId: meeting.id,
      selectedParticipants: selected.map((e) => ({
        employeeId: e.id,
        name: e.name,
        title: e.title ?? '',
      })),
      expectedRounds: 4,
    },
  });
}
