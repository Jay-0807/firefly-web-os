import 'server-only';
import { db } from '@/lib/db/client';
import { employees, agents } from '@/lib/db/schema';
import { theaterMeetings } from '@/lib/db/schema/theater';
import { eq, inArray } from 'drizzle-orm';
import { generateText, generateObject } from 'ai';
import { aiModel } from '@/lib/ai/gateway';
import { publish } from '@/lib/event-bus';
import { ReportSchema } from './report-schema';

const ROUNDS = 4;

export type MeetingRunArgs = {
  orgId: string;
  meetingId: string;
  topic: string;
  participantIds: string[];
};

/**
 * 会议讨论纯逻辑（无 Inngest step 依赖）
 *  - 6s 等待 NPC 走到位
 *  - 4 轮 × N 参与者 generateText
 *  - generateObject 结构化报告
 *  - 通过 SSE publish 推流到前端
 *
 * Inngest function 和 API 兜底（dev 缺 INNGEST_EVENT_KEY 时）都调用这个。
 */
export async function runMeetingDiscussion(args: MeetingRunArgs): Promise<void> {
  const { orgId, meetingId, topic, participantIds } = args;
  console.log(
    `[meeting-runner] start meetingId=${meetingId} topic="${topic}" participants=${participantIds.length}`,
  );

  const emps = await db
    .select()
    .from(employees)
    .where(inArray(employees.id, participantIds));
  const ags = await db
    .select()
    .from(agents)
    .where(inArray(agents.ownerEmployeeId, participantIds));
  const participants = emps.map((e) => ({
    ...e,
    agent: ags.find((a) => a.ownerEmployeeId === e.id) ?? null,
  }));

  // 等 NPC 走到位
  await new Promise((r) => setTimeout(r, 6000));

  await db
    .update(theaterMeetings)
    .set({ status: 'discussing' })
    .where(eq(theaterMeetings.id, meetingId));

  const transcript: Array<{
    round: number;
    speaker: (typeof participants)[number];
    content: string;
  }> = [];

  for (let round = 1; round <= ROUNDS; round++) {
    for (const p of participants) {
      const sys = [
        `你是 ${p.name},公司的 ${p.title ?? '员工'}。`,
        p.agent?.systemPrompt ?? '',
        `当前在公司会议上讨论:"${topic}"。`,
        round === 1
          ? '请用 1-2 句中文表达你这个角色对该主题的初始立场。'
          : `这是第 ${round} 轮发言。请基于前面发言用 1-2 句中文回应、补充、或反对。`,
        '保持你的角色视角,简洁有力。',
      ]
        .filter(Boolean)
        .join('\n');
      const history = transcript.map((t) => `${t.speaker.name}:${t.content}`).join('\n');

      const res = await generateText({
        model: aiModel(),
        system: sys,
        prompt: history ? `已有发言:\n${history}\n\n请发言:` : '请开始发言:',
        temperature: 0.7,
      });
      const content = res.text;

      transcript.push({ round, speaker: p, content });
      console.log(
        `[meeting-runner] r${round} ${p.name}: ${content.slice(0, 40)}${content.length > 40 ? '...' : ''}`,
      );

      publish({
        type: 'theater.meeting.transcript',
        orgId,
        data: {
          meetingId,
          round,
          speakerEmployeeId: p.id,
          chunk: content,
          isFinal: true,
        },
      });
      await new Promise((r) => setTimeout(r, 1500));
    }
  }

  await db
    .update(theaterMeetings)
    .set({ status: 'reporting' })
    .where(eq(theaterMeetings.id, meetingId));

  const transcriptText = transcript
    .map((t) => `第${t.round}轮 ${t.speaker.name} (${t.speaker.title}): ${t.content}`)
    .join('\n');
  const reportRes = await generateObject({
    model: aiModel(),
    schema: ReportSchema,
    system:
      '你是会议记录助手,根据多轮多人讨论生成结构化中文会议报告。所有 owner 字段必须使用提供的 employee id。',
    prompt: `主题:${topic}\n\n参会者:${participants
      .map((p) => `${p.name}(${p.id})`)
      .join(', ')}\n\n讨论:\n${transcriptText}\n\n请输出结构化报告。`,
    temperature: 0.2,
  });
  const report = reportRes.object;

  await db
    .update(theaterMeetings)
    .set({
      status: 'completed',
      reportArtifactId: JSON.stringify(report),
      completedAt: new Date(),
    })
    .where(eq(theaterMeetings.id, meetingId));

  publish({
    type: 'theater.meeting.completed',
    orgId,
    data: { meetingId, report },
  });
  console.log(`[meeting-runner] completed meetingId=${meetingId}`);
}
