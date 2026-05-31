import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { employees } from '@/lib/db/schema';
import { theaterMeetings } from '@/lib/db/schema/theater';
import { and, eq, ne } from 'drizzle-orm';
import { publish } from '@/lib/event-bus';
import { inngest } from '@/lib/inngest/client';
import { runMeetingDiscussion } from '@/lib/theater/meeting-runner';
import { getTopicTemplate } from '@/lib/theater/topic-schema';
import { assignSpritesToEmployees } from '@/lib/theater/sprite-mapping';

export const runtime = 'nodejs';

const RequestSchema = z.object({
  topic: z.string().min(3).max(100),
  templateId: z.string().min(1).max(64).optional(),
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

  const { topic, templateId, participantHint } = parsed.data;
  const template = templateId ? getTopicTemplate(templateId) : null;

  // 拉除 CEO 外所有员工
  const empRows = await db
    .select()
    .from(employees)
    .where(and(eq(employees.orgId, session.orgId), ne(employees.id, session.employeeId)));

  let selected: typeof empRows;
  if (template) {
    // 按模板 sprite 选员工 —— sprite 分配必须和 bootstrap 一致
    // 注:assignSpritesToEmployees 接收"全量员工"(含 CEO)才能正确锁定 'ceo' sprite,
    // 这里 empRows 已经把 CEO 排除了,所以追加一次查询补回 CEO 让映射稳定
    const ceoRow = await db
      .select()
      .from(employees)
      .where(and(eq(employees.orgId, session.orgId), eq(employees.id, session.employeeId)));
    const allEmps = [...ceoRow, ...empRows];
    const spriteMap = assignSpritesToEmployees(allEmps);

    const wanted = new Set(template.participantSpriteIds);
    selected = empRows.filter((e) => {
      const sprite = spriteMap.get(e.id);
      return sprite ? wanted.has(sprite) : false;
    });
  } else if (participantHint) {
    selected = empRows.filter((e) => participantHint.includes(e.id));
  } else {
    // 兜底:自定义议题没法精准选人,优先 lead 角色 + 不够则补一般员工到 6 人
    // (旧版只过滤 title 关键词导致很多 org 只选到 1-2 人 — 见 27cd38d 后用户反馈)
    const LEAD_RE = /VP|总监|经理|主管|CTO|COO|CEO|总裁|lead|head/i;
    const leads = empRows.filter((e) => LEAD_RE.test(e.title ?? ''));
    const others = empRows.filter((e) => !LEAD_RE.test(e.title ?? ''));
    selected = [...leads, ...others].slice(0, 6);
  }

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
  void inngest;
  console.log(
    `[theater/meeting] kicking off inline runner topic="${topic}" template=${templateId ?? '-'} participants=${selected.length}`,
  );
  runMeetingDiscussion({
    orgId: session.orgId,
    meetingId: meeting.id,
    topic,
    participantIds: selected.map((e) => e.id),
    templateId: templateId ?? null,
  }).catch((e) => console.error('[theater/meeting] inline runner failed:', e));

  // 广播 SSE,让前端 Phaser 触发 walk-in 动画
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
      expectedRounds: template?.maxRounds ?? 8,
    },
  });
}
