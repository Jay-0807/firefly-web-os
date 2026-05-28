import { inngest } from '../client';
import { db } from '@/lib/db/client';
import { employees, agents } from '@/lib/db/schema';
import { theaterMeetings } from '@/lib/db/schema/theater';
import { eq, inArray } from 'drizzle-orm';
import { generateText, generateObject } from 'ai';
import { aiModel } from '@/lib/ai/gateway';
import { publish } from '@/lib/event-bus';
import { logAction } from '@/lib/audit';
import { z } from 'zod';

const ROUNDS = 4;

const ReportSchema = z.object({
  summary: z.string().describe('3-5 sentence Chinese summary'),
  decisions: z.array(z.object({ text: z.string(), agreed: z.boolean() })),
  actionItems: z.array(
    z.object({
      ownerEmployeeId: z.string(),
      description: z.string(),
      deadline: z.string().nullable(),
    }),
  ),
  dissents: z.array(z.object({ byEmployeeId: z.string(), reason: z.string() })),
});

export const theaterMeetingDiscussion = inngest.createFunction(
  {
    id: 'theater-meeting-discussion',
    // P0/F2 (audit §P1): 会议跑到一半 LLM 限流时 status 永远停在 'discussing' →
    // 剧场前端 NPC 站在原地、用户以为程序卡死。retries 给 transient 失败自愈机会；
    // 耗尽后 onFailure 把 status 切到 'failed' + audit + SSE，前端可显示"会议中断"。
    // ⚠️ retries=3 在持续限流场景会放大 LLM 费用——监控里需盯 theater.meeting.failed/小时。
    retries: 3,
    onFailure: async ({ event, error }) => {
      const original = (event.data as {
        event: { data: { orgId: string; meetingId: string; topic: string; participantIds: string[] } };
      }).event;
      const orgId = original.data.orgId;
      const meetingId = original.data.meetingId;
      const errStr = String(error instanceof Error ? error.message : error).slice(0, 500);

      try {
        await db
          .update(theaterMeetings)
          .set({ status: 'failed', completedAt: new Date() })
          .where(eq(theaterMeetings.id, meetingId));
      } catch (e) {
        console.error('[theater-meeting.onFailure] update status failed', e);
      }

      try {
        await logAction({
          orgId,
          actorType: 'system',
          actorId: meetingId,
          action: 'theater.meeting_failed',
          resource: 'theater_meeting',
          resourceId: meetingId,
          payload: { error: errStr },
        });
      } catch (e) {
        console.error('[theater-meeting.onFailure] logAction failed', e);
      }

      try {
        publish({
          type: 'theater.meeting.failed',
          orgId,
          data: { meetingId, error: errStr },
        });
      } catch (e) {
        console.error('[theater-meeting.onFailure] publish failed', e);
      }
    },
  },
  { event: 'theater/meeting.start' },
  async ({ event, step }) => {
    const { orgId, meetingId, topic, participantIds } = event.data;

    const participants = await step.run('load-participants', async () => {
      const emps = await db
        .select()
        .from(employees)
        .where(inArray(employees.id, participantIds));
      const ags = await db
        .select()
        .from(agents)
        .where(inArray(agents.ownerEmployeeId, participantIds));
      return emps.map((e) => ({
        ...e,
        agent: ags.find((a) => a.ownerEmployeeId === e.id) ?? null,
      }));
    });

    await step.sleep('walk-in-delay', '6s'); // 等 NPC 走到位

    await step.run('mark-discussing', () =>
      db.update(theaterMeetings).set({ status: 'discussing' }).where(eq(theaterMeetings.id, meetingId)),
    );

    const transcript: Array<{ round: number; speaker: typeof participants[number]; content: string }> = [];

    for (let round = 1; round <= ROUNDS; round++) {
      for (const p of participants) {
        const content = await step.run(`r${round}-${p.id}`, async () => {
          const sys = [
            `你是 ${p.name}，公司的 ${p.title ?? '员工'}。`,
            p.agent?.systemPrompt ?? '',
            `当前在公司会议上讨论："${topic}"。`,
            round === 1
              ? '请用 1-2 句中文表达你这个角色对该主题的初始立场。'
              : `这是第 ${round} 轮发言。请基于前面发言用 1-2 句中文回应、补充、或反对。`,
            '保持你的角色视角，简洁有力。',
          ]
            .filter(Boolean)
            .join('\n');
          const history = transcript
            .map((t) => `${t.speaker.name}：${t.content}`)
            .join('\n');
          const res = await generateText({
            model: aiModel(),
            system: sys,
            prompt: history ? `已有发言：\n${history}\n\n请发言：` : '请开始发言：',
            temperature: 0.7,
          });
          return res.text;
        });

        transcript.push({ round, speaker: p, content });

        await step.run(`r${round}-${p.id}-publish`, async () =>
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
          }),
        );
        await step.sleep(`r${round}-${p.id}-pause`, '1.5s');
      }
    }

    await step.run('mark-reporting', () =>
      db.update(theaterMeetings).set({ status: 'reporting' }).where(eq(theaterMeetings.id, meetingId)),
    );

    const report = await step.run('report-agent', async () => {
      const transcriptText = transcript
        .map((t) => `第${t.round}轮 ${t.speaker.name} (${t.speaker.title}): ${t.content}`)
        .join('\n');
      const res = await generateObject({
        model: aiModel(),
        schema: ReportSchema,
        system:
          '你是会议记录助手，根据多轮多人讨论生成结构化中文会议报告。所有 owner 字段必须使用提供的 employee id。',
        prompt: `主题：${topic}\n\n参会者：${participants.map((p) => `${p.name}(${p.id})`).join(', ')}\n\n讨论：\n${transcriptText}\n\n请输出结构化报告。`,
        temperature: 0.2,
      });
      return res.object;
    });

    await step.run('save-report', () =>
      db
        .update(theaterMeetings)
        .set({
          status: 'completed',
          reportArtifactId: JSON.stringify(report),
          completedAt: new Date(),
        })
        .where(eq(theaterMeetings.id, meetingId)),
    );

    await step.run('publish-completed', () =>
      publish({
        type: 'theater.meeting.completed',
        orgId,
        data: { meetingId, report },
      }),
    );

    return { meetingId, transcriptLength: transcript.length };
  },
);
