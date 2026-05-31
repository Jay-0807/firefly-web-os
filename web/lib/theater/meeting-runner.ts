import 'server-only';
import { z } from 'zod';
import { db } from '@/lib/db/client';
import { employees, agents } from '@/lib/db/schema';
import { theaterMeetings, negotiationSessions } from '@/lib/db/schema/theater';
import { eq, inArray } from 'drizzle-orm';
import { generateText, generateObject } from 'ai';
import { aiModel } from '@/lib/ai/gateway';
import { publish } from '@/lib/event-bus';
import { ReportSchema } from './report-schema';
import { getPersona } from './personas';
import { assignSpritesToEmployees } from './sprite-mapping';
import { getTopicTemplate, type TopicTemplate } from './topic-schema';
import { prepareSkillContexts, type SkillContext } from './skill-loader';
import {
  publishMeetingCreated,
  publishSpoken,
  publishCommit,
  publishEscalate,
} from './a2a-publisher';
import { recordAutoResolved } from './decision-recorder';
import { createTasksFromActionItems } from './actionitems-to-tasks';
import { cacheEscalationOptions } from './meeting-state';
import { findMatchingPrecedent, type MatchedPrecedent } from './precedent-matcher';

const DEFAULT_MAX_ROUNDS = 8;
const ESCALATE_AFTER_ROUNDS = 6;
const MAX_TOTAL_ROUNDS = 12;
const TOKEN_BUDGET = 30_000;
const SPEAKER_DELAY_MS = 1500;
const GATHER_DELAY_MS = 6000;
const ESCALATE_KEYWORDS_RE = /(无法决定|需要老板|需要 CEO|需要拍板|不能擅自|拿不定主意)/;

export type MeetingRunArgs = {
  orgId: string;
  meetingId: string;
  topic: string;
  participantIds: string[];
  templateId?: string | null;
};

type Participant = {
  id: string;
  name: string;
  title: string | null;
  role: string | null;
  spriteId: string;
  agentId: string | null;
  agentSystemPrompt: string | null;
};

export type EscalationOption = {
  label: 'A' | 'B' | 'C';
  text: string;
  risk: string;
  recommended: boolean;
};

/**
 * M1 v4.11 暂停-恢复机制:
 *   meeting 升级时 await new Promise(resolve => pendingResumers.set(meetingId, resolve))
 *   /decide endpoint 处理完后 call pendingResumers.get(meetingId)?.(decisionPayload)
 *
 *   Map value 是 resolver,接受 { dismissed, chosenLabel, sessionId, chosenText }。
 *   meeting-runner 拿到后决定:resumes 出报告 / dismissed 跳过 reporting 直接关闭
 */
type ResumePayload =
  | { dismissed: false; chosenLabel: 'A' | 'B' | 'C'; chosenText: string; precedentId: string }
  | { dismissed: true };

const pendingMeetingResumers = new Map<string, (payload: ResumePayload) => void>();

export function resumeMeetingAfterDecision(meetingId: string, payload: ResumePayload): boolean {
  const resolver = pendingMeetingResumers.get(meetingId);
  if (!resolver) return false;
  pendingMeetingResumers.delete(meetingId);
  resolver(payload);
  return true;
}

/**
 * 会议讨论编排器(M1 v4.11 — 接入 skill 注入 / a2a 写入 / 升级状态机)。
 */
export async function runMeetingDiscussion(args: MeetingRunArgs): Promise<void> {
  const { orgId, meetingId, topic, participantIds, templateId } = args;
  console.log(
    `[meeting-runner] start meetingId=${meetingId} topic="${topic}" participants=${participantIds.length}` +
      (templateId ? ` template=${templateId}` : ''),
  );

  const startedAt = Date.now();

  try {
    const template = templateId ? getTopicTemplate(templateId) : null;
    const participants = await loadParticipants(participantIds);
    if (participants.length === 0) {
      throw new Error('no participants loaded');
    }

    // 1) 启动:发起人 inform + 创建 negotiation_session
    const initiator = participants.find((p) => p.role === 'owner') ?? participants[0];
    await publishMeetingCreated({
      orgId,
      meetingId,
      topic,
      initiator: { id: initiator.id, agentId: initiator.agentId, name: initiator.name },
    });

    // M1 v4.11 hotfix:try/catch 兜底让 meeting 主流程继续(sessionId=null,后续 skip)
    // 关键:**省略 topicEmbedding 字段**,绕过 drizzle vector customType 对 null 的
    // 序列化 bug(否则 insert 崩,session 行写不进去,cost/outcome 全丢)
    let sessionId: string | null = null;
    try {
      const [session] = await db
        .insert(negotiationSessions)
        .values({
          orgId,
          threadId: meetingId,
          topic,
          participants: participants.map((p) => ({
            employeeId: p.id,
            name: p.name,
            spriteId: p.spriteId,
          })),
        })
        .returning({ id: negotiationSessions.id });
      sessionId = session?.id ?? null;
    } catch (e) {
      console.error('[meeting-runner] negotiation_sessions insert failed:', e);
    }

    // 2) 加载 skill contexts(skill 注入策略 — PRD §4.1)
    const skillCtxs = await prepareSkillContexts(orgId, participantIds, topic);

    // 2.5) M2 v4.11 — 先例预对齐:查同 org active 先例,余弦 < 0.3 视为同类议题
    const matchedPrecedent = await findMatchingPrecedent(orgId, topic);
    if (matchedPrecedent && sessionId) {
      console.log(`[meeting-runner] precedent applied, skipping round-robin`);
      const { outdated } = await runWithPrecedent({
        orgId,
        meetingId,
        sessionId,
        topic,
        participants,
        initiator,
        matched: matchedPrecedent,
        skillCtxs,
      });
      // M3:agent 标记"情况已变" → 不照搬,回落正常 round-robin 重新讨论
      // (session.applied_precedent_id 已记,/decide 写新先例时会建 supersede 演进链)
      if (!outdated) {
        return;
      }
      console.log(`[meeting-runner] precedent outdated, falling through to full discussion`);
    }

    // 等 NPC 走到位
    await sleep(GATHER_DELAY_MS);
    await db.update(theaterMeetings).set({ status: 'discussing' }).where(eq(theaterMeetings.id, meetingId));

    const transcript: Array<{ round: number; speaker: Participant; content: string }> = [];
    let totalTokens = 0;
    const maxRounds = template?.maxRounds ?? DEFAULT_MAX_ROUNDS;

    // Round 1:round-robin 全员开场
    for (const p of participants) {
      const content = await speakAsParticipant({
        participant: p,
        topic,
        template,
        transcript,
        round: 1,
        skillContext: skillCtxs.get(p.id) ?? null,
      });
      transcript.push({ round: 1, speaker: p, content });
      totalTokens += estimateTokens(content);
      publishSpeak(orgId, meetingId, 1, p, content);
      await publishSpoken({
        orgId,
        meetingId,
        speaker: { id: p.id, agentId: p.agentId },
        content,
        round: 1,
      });
      await sleep(SPEAKER_DELAY_MS);
    }

    // Round 2+:moderator 挑下一个发言者,直到收敛/超轮/超预算/升级
    let round = 2;
    let converged = false;
    let escalated = false;

    while (round <= MAX_TOTAL_ROUNDS && !converged && !escalated && totalTokens < TOKEN_BUDGET) {
      const decision = await moderatorChooseNext({
        participants,
        topic,
        template,
        transcript,
        round,
      });

      if (decision.converged) {
        converged = true;
        console.log(`[meeting-runner] moderator says converged at round=${round}`);
        break;
      }

      const next =
        participants.find((p) => p.id === decision.nextSpeakerId) ??
        participants[round % participants.length];
      const content = await speakAsParticipant({
        participant: next,
        topic,
        template,
        transcript,
        round,
        moderatorPrompt: decision.reasoning,
        skillContext: skillCtxs.get(next.id) ?? null,
      });
      transcript.push({ round, speaker: next, content });
      totalTokens += estimateTokens(content);
      publishSpeak(orgId, meetingId, round, next, content);
      await publishSpoken({
        orgId,
        meetingId,
        speaker: { id: next.id, agentId: next.agentId },
        content,
        round,
      });
      await sleep(SPEAKER_DELAY_MS);

      // 升级检测:round >= 6 且(moderator 未收敛 OR keyword 命中)
      if (
        round >= ESCALATE_AFTER_ROUNDS &&
        (ESCALATE_KEYWORDS_RE.test(content) ||
          (round >= maxRounds && !converged))
      ) {
        console.log(`[meeting-runner] triggering escalation at round=${round}`);
        const resumePayload = await escalateAndAwaitDecision({
          orgId,
          meetingId,
          sessionId,
          topic,
          participants,
          transcript,
          initiator,
        });

        if (resumePayload.dismissed) {
          console.log('[meeting-runner] CEO dismissed, ending meeting');
          escalated = true;
          await db
            .update(theaterMeetings)
            .set({ status: 'escalated_dismissed', completedAt: new Date() })
            .where(eq(theaterMeetings.id, meetingId));
          publish({ type: 'theater.meeting.completed', orgId, data: { meetingId, report: emptyReport(topic) } });
          return;
        }

        // CEO 拍板 → meeting 进入 reporting → 用 chosenOption 拼接最后一轮 commit
        transcript.push({
          round: round + 1,
          speaker: initiator,
          content: `老板拍板:${resumePayload.chosenText}`,
        });
        await db
          .update(theaterMeetings)
          .set({ status: 'reporting' })
          .where(eq(theaterMeetings.id, meetingId));
        escalated = true; // 标记走"升级后收敛"路径
        converged = true;
        break;
      }

      round++;
    }

    console.log(
      `[meeting-runner] discussion phase ended rounds=${round - 1} converged=${converged} escalated=${escalated} tokens=${totalTokens}`,
    );

    // 出报告
    if (!escalated) {
      await db
        .update(theaterMeetings)
        .set({ status: 'reporting' })
        .where(eq(theaterMeetings.id, meetingId));
    }

    const transcriptText = transcript
      .map(
        (t) => `第${t.round}轮 ${t.speaker.name}(${t.speaker.title ?? t.speaker.spriteId}): ${t.content}`,
      )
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

    // ActionItems → tasks(M1 关键同步点)
    const taskIds = await createTasksFromActionItems({
      orgId,
      meetingId,
      participants: participants.map((p) => ({ id: p.id, role: p.role })),
      actionItems: report.actionItems,
    });
    console.log(`[meeting-runner] created ${taskIds.length} tasks from actionItems`);

    // a2a commit
    await publishCommit({
      orgId,
      meetingId,
      summary: report.summary.slice(0, 500),
    });

    // negotiation_session outcome
    if (sessionId && !escalated) {
      await recordAutoResolved({ sessionId });
    }
    // 升级路径的 outcome 已经在 decide endpoint 里设了

    const finalStatus = escalated ? 'escalated_resolved' : 'completed';
    const actualMinutes = Math.max(1, Math.round((Date.now() - startedAt) / 60000));
    if (sessionId) {
      try {
        await db
          .update(negotiationSessions)
          .set({ rounds: round - 1, costActualMinutes: actualMinutes })
          .where(eq(negotiationSessions.id, sessionId));
      } catch (e) {
        console.error('[meeting-runner] update session metrics failed:', e);
      }
    }

    await db
      .update(theaterMeetings)
      .set({
        status: finalStatus,
        reportArtifactId: JSON.stringify(report),
        completedAt: new Date(),
      })
      .where(eq(theaterMeetings.id, meetingId));

    publish({
      type: 'theater.meeting.completed',
      orgId,
      data: { meetingId, report },
    });
    console.log(`[meeting-runner] completed meetingId=${meetingId} status=${finalStatus}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[meeting-runner] failed meetingId=${meetingId}:`, msg);
    await db
      .update(theaterMeetings)
      .set({ status: 'failed' })
      .where(eq(theaterMeetings.id, meetingId))
      .catch(() => {});
    publish({
      type: 'theater.meeting.failed',
      orgId,
      data: { meetingId, error: msg },
    });
    // 清理可能挂着的 resumer
    pendingMeetingResumers.delete(meetingId);
  }
}

/* --- M2 v4.11 — 先例预对齐快路径 ----------------------------------------- */

async function runWithPrecedent(args: {
  orgId: string;
  meetingId: string;
  sessionId: string;
  topic: string;
  participants: Participant[];
  initiator: Participant;
  matched: MatchedPrecedent;
  skillCtxs: Map<string, SkillContext>;
}): Promise<{ outdated: boolean }> {
  const { orgId, meetingId, sessionId, topic, participants, initiator, matched, skillCtxs } = args;

  // 1) 推 SSE precedent_applied(让前端弹"流程在长出来"对比卡)
  publish({
    type: 'theater.meeting.precedent_applied',
    orgId,
    data: {
      meetingId,
      precedentId: matched.id,
      precedentQuestion: matched.question,
      chosenOption: matched.chosenOption,
      decidedByName: matched.decidedByName,
      decidedAt: matched.createdAt,
      distance: matched.distance,
    },
  });

  // 2) 等 NPC 走到位(同正常流程,~6s)
  await sleep(GATHER_DELAY_MS);
  await db
    .update(theaterMeetings)
    .set({ status: 'discussing' })
    .where(eq(theaterMeetings.id, meetingId));

  // 3) 每人 1 句"对齐发言"(全员同步注入先例上下文,不开 6 轮)
  const transcript: Array<{ round: number; speaker: Participant; content: string }> = [];
  const precedentSegment =
    `上次同类议题"${matched.question.slice(0, 50)}"由 ${matched.decidedByName} 拍板:` +
    `选了方案 ${matched.chosenOption.label}「${matched.chosenOption.text.slice(0, 80)}」。` +
    (matched.rationale ? ` 理由:${matched.rationale.slice(0, 100)}` : '') +
    ' 本次会议应基于这条已沉淀的规则对齐立场。';

  for (const p of participants) {
    const persona = getPersona(p.spriteId);
    const personaBody = p.agentSystemPrompt?.trim() || persona.systemPrompt;
    const skillCtx = skillCtxs.get(p.id);
    const skillSegment = skillCtx
      ? `你被认证的能力:${skillCtx.skillSummaries}`
      : '';

    const sys = [
      `你叫 ${p.name},职位 ${p.title ?? persona.role}。`,
      personaBody,
      skillSegment,
      `公司已有的决策先例:${precedentSegment}`,
      `当前议题:"${topic}"。`,
      '请用 1 句中文(≤60 字)表态:' +
        '若你认为现在的情况跟上次相比已经发生实质变化、这条旧规则不该照搬,' +
        '请明确以"情况已变:"开头说明原因(会触发重新讨论);' +
        '否则表示你同意按规则对齐执行,并补充你这个角色视角下的具体落地动作。',
    ]
      .filter(Boolean)
      .join('\n');

    let content = '';
    try {
      const res = await generateText({
        model: aiModel(),
        system: sys,
        prompt: `${p.name},请表态:`,
        temperature: 0.5,
      });
      content = res.text.trim();
    } catch (e) {
      console.error('[runWithPrecedent] generateText failed:', e);
      content = `${p.name}:同意按上次规则对齐执行。`;
    }
    transcript.push({ round: 1, speaker: p, content });
    publishSpeak(orgId, meetingId, 1, p, content);
    await publishSpoken({
      orgId,
      meetingId,
      speaker: { id: p.id, agentId: p.agentId },
      content,
      round: 1,
    });
    await sleep(SPEAKER_DELAY_MS);
  }

  // 3.5) M3 — "情况已变"检测:任一 agent 在对齐发言里标记 → 不照搬旧规则,回落正常讨论
  const OUTDATED_RE = /情况已变|情况不同|这次不一样|不再适用|需要重新|跟上次不同|不该照搬/;
  const flagged = transcript.find((t) => OUTDATED_RE.test(t.content));
  if (flagged) {
    console.log(
      `[runWithPrecedent] ${flagged.speaker.name} 标记"情况已变" → 重协商,回落正常 round-robin`,
    );
    // 记 applied_precedent_id 让 /decide 时建演进链(新先例 supersede 旧的);
    // outcome 留 null、session 不关 —— 让回落的正常流程接管收尾。
    try {
      await db
        .update(negotiationSessions)
        .set({ appliedPrecedentId: matched.id })
        .where(eq(negotiationSessions.id, sessionId));
    } catch (e) {
      console.error('[runWithPrecedent] mark applied_precedent_id failed:', e);
    }
    return { outdated: true };
  }

  // 4) 出"复用版"报告 — chosenOption 作为唯一 actionItem
  await db
    .update(theaterMeetings)
    .set({ status: 'reporting' })
    .where(eq(theaterMeetings.id, meetingId));

  const report = {
    summary: `命中先例:${matched.question.slice(0, 50)}。各部门按 ${matched.decidedByName} 上次拍板的方案 ${matched.chosenOption.label} 对齐执行,无需重新讨论。`,
    decisions: [{ text: matched.chosenOption.text, agreed: true }],
    actionItems: [
      {
        ownerEmployeeId: initiator.id,
        description: `执行先例:${matched.chosenOption.text.slice(0, 160)}`,
        deadline: null,
      },
    ],
    dissents: [],
  };

  await createTasksFromActionItems({
    orgId,
    meetingId,
    participants: participants.map((p) => ({ id: p.id, role: p.role })),
    actionItems: report.actionItems,
  });

  await publishCommit({
    orgId,
    meetingId,
    summary: `命中先例 ${matched.id.slice(0, 8)}, 直接对齐`,
  });

  await db
    .update(negotiationSessions)
    .set({
      outcome: 'precedent_applied',
      appliedPrecedentId: matched.id,
      closedAt: new Date(),
      rounds: 1,
    })
    .where(eq(negotiationSessions.id, sessionId));

  await db
    .update(theaterMeetings)
    .set({
      status: 'completed',
      reportArtifactId: JSON.stringify(report),
      completedAt: new Date(),
    })
    .where(eq(theaterMeetings.id, meetingId));

  publish({ type: 'theater.meeting.completed', orgId, data: { meetingId, report } });
  console.log(`[meeting-runner] completed via precedent_applied meetingId=${meetingId}`);
  return { outdated: false };
}

/* --- 升级 + 等待 CEO 决策 ----------------------------------------------- */

async function escalateAndAwaitDecision(args: {
  orgId: string;
  meetingId: string;
  sessionId: string | null;
  topic: string;
  participants: Participant[];
  transcript: Array<{ round: number; speaker: Participant; content: string }>;
  initiator: Participant;
}): Promise<ResumePayload> {
  const { orgId, meetingId, sessionId, topic, participants, transcript, initiator } = args;

  // 1) 生成 3 方案 + dissents
  const escalationSchema = z.object({
    options: z
      .array(
        z.object({
          label: z.enum(['A', 'B', 'C']),
          text: z.string().max(120),
          risk: z.string().max(120),
          recommended: z.boolean(),
        }),
      )
      .length(3),
    dissents: z
      .array(
        z.object({
          byEmployeeId: z.string(),
          reason: z.string().max(200),
        }),
      )
      .max(4),
  });

  let options: EscalationOption[] = [];
  let dissents: Array<{ byEmployeeId: string; reason: string }> = [];
  try {
    const res = await generateObject({
      model: aiModel(),
      schema: escalationSchema,
      system:
        '你是会议主持,基于已有发言总结出 3 个候选决策方案(A/B/C,简短文本,各自风险)与主要分歧。其中 1 个标 recommended=true。',
      prompt: `主题:${topic}\n\n参会者 ids:${participants.map((p) => p.id).join(', ')}\n\n已有讨论:\n${transcript
        .map((t) => `第${t.round}轮 ${t.speaker.name}: ${t.content}`)
        .join('\n')}\n\n请输出 3 个候选方案与分歧。`,
      temperature: 0.3,
    });
    options = res.object.options;
    dissents = res.object.dissents;
  } catch (e) {
    console.error('[meeting-runner] failed to generate escalation options:', e);
    options = [
      { label: 'A', text: '维持现状,2 周后复盘', risk: '风险积累', recommended: false },
      { label: 'B', text: '立即采取激进措施', risk: '成本不可控', recommended: false },
      { label: 'C', text: '折中方案,有限投入 + 监控', risk: '速度慢', recommended: true },
    ];
    dissents = [];
  }

  // 缓存 options 让 /decide 读到
  cacheEscalationOptions(meetingId, options);

  // 2) 写 a2a escalate + update meeting status
  await publishEscalate({
    orgId,
    meetingId,
    ceoEmployeeId: initiator.id,
    ceoAgentId: initiator.agentId,
    summary: `升级:${topic}`,
  });
  await db
    .update(theaterMeetings)
    .set({ status: 'escalated_pending' })
    .where(eq(theaterMeetings.id, meetingId));

  // 3) publish SSE escalated
  publish({
    type: 'theater.meeting.escalated',
    orgId,
    data: {
      meetingId,
      options,
      dissents,
      summonedEmployeeId: initiator.id,
    },
  });

  // 4) 挂起等待 /decide
  console.log(`[meeting-runner] awaiting CEO decision for meetingId=${meetingId}`);
  return new Promise<ResumePayload>((resolve) => {
    pendingMeetingResumers.set(meetingId, resolve);
    // 30 分钟超时兜底:自动 dismissed
    setTimeout(() => {
      if (pendingMeetingResumers.has(meetingId)) {
        console.warn(`[meeting-runner] timeout waiting decision for ${meetingId}, dismissed`);
        pendingMeetingResumers.delete(meetingId);
        resolve({ dismissed: true });
      }
    }, 30 * 60 * 1000);
  });
}

/* --- helpers (largely unchanged) ----------------------------------------- */

async function loadParticipants(participantIds: string[]): Promise<Participant[]> {
  const emps = await db.select().from(employees).where(inArray(employees.id, participantIds));
  const ags = await db.select().from(agents).where(inArray(agents.ownerEmployeeId, participantIds));
  const spriteMap = assignSpritesToEmployees(emps);
  return emps.map((e) => {
    const a = ags.find((x) => x.ownerEmployeeId === e.id) ?? null;
    return {
      id: e.id,
      name: e.name,
      title: e.title ?? null,
      role: e.role ?? null,
      spriteId: spriteMap.get(e.id) ?? 'ops',
      agentId: a?.id ?? null,
      agentSystemPrompt: a?.systemPrompt ?? null,
    };
  });
}

function formatHistory(
  transcript: Array<{ round: number; speaker: Participant; content: string }>,
): string {
  if (transcript.length === 0) return '';
  return transcript.map((t) => `第${t.round}轮 ${t.speaker.name}:${t.content}`).join('\n');
}

async function speakAsParticipant(args: {
  participant: Participant;
  topic: string;
  template: TopicTemplate | null;
  transcript: Array<{ round: number; speaker: Participant; content: string }>;
  round: number;
  moderatorPrompt?: string;
  skillContext?: SkillContext | null;
}): Promise<string> {
  const { participant: p, topic, template, transcript, round, moderatorPrompt, skillContext } = args;
  const persona = getPersona(p.spriteId);

  // 优先级:DB agent.systemPrompt > 静态 persona prompt
  const personaBody = p.agentSystemPrompt?.trim() || persona.systemPrompt;

  const skillSegment = skillContext
    ? [
        '你在公司被认证的能力(skill list):',
        skillContext.skillSummaries,
        skillContext.topSkillBody ? `\n相关 skill 内容片段:\n${skillContext.topSkillBody}` : '',
      ]
        .filter(Boolean)
        .join('\n')
    : '';

  const systemSegments = [
    `你叫 ${p.name},职位 ${p.title ?? persona.role}。`,
    personaBody,
    skillSegment,
    `当前在公司会议室讨论:"${topic}"。`,
    template ? `会议背景:${template.initialQuestion}` : '',
    round === 1
      ? '这是第 1 轮开场。请用 1-2 句中文(不超过 80 字)表达你的初始立场或最关心的点。'
      : `这是第 ${round} 轮。请基于前面发言用 1-2 句中文(不超过 80 字)回应、补充、或反驳。`,
    moderatorPrompt ? `主持人给你的提示:${moderatorPrompt}` : '',
    '保持你的角色视角,简洁有力。',
  ].filter(Boolean);
  const sys = systemSegments.join('\n');

  const history = formatHistory(transcript);
  const userPrompt = history ? `已有发言:\n${history}\n\n${p.name},请发言:` : `${p.name},请开场发言:`;

  const res = await generateText({
    model: aiModel(),
    system: sys,
    prompt: userPrompt,
    temperature: 0.7,
  });
  return res.text.trim();
}

async function moderatorChooseNext(args: {
  participants: Participant[];
  topic: string;
  template: TopicTemplate | null;
  transcript: Array<{ round: number; speaker: Participant; content: string }>;
  round: number;
}): Promise<{ nextSpeakerId: string; reasoning: string; converged: boolean }> {
  const { participants, topic, template, transcript, round } = args;

  const speakCount = new Map<string, number>();
  for (const t of transcript) speakCount.set(t.speaker.id, (speakCount.get(t.speaker.id) ?? 0) + 1);
  const rosterText = participants
    .map((p) => {
      const n = speakCount.get(p.id) ?? 0;
      return `- ${p.name} (id=${p.id}, ${p.title ?? p.spriteId}) 已发言 ${n} 次`;
    })
    .join('\n');
  const lastFew = transcript.slice(-4);
  const lastText = lastFew
    .map((t) => `第${t.round}轮 ${t.speaker.name}: ${t.content}`)
    .join('\n');

  const participantIdList = participants.map((p) => p.id);
  const nextSpeakerSchema = z.object({
    nextSpeakerId: z
      .string()
      .describe(`必须是参会者的 employee id,从这些中选:${participantIdList.join(', ')}`),
    reasoning: z.string().describe('1 句话说明为什么选 ta(或为什么议题已收敛)'),
    converged: z
      .boolean()
      .describe('议题是否已达成可拍板的共识(下一步不需要更多发言)。true 时会议结束'),
  });

  const res = await generateObject({
    model: aiModel(),
    schema: nextSpeakerSchema,
    system: [
      '你是会议主持人(扮演 CEO),负责决定下一个发言者并判断议题是否已收敛。',
      '收敛标准:已出现可执行的决策 OR 已分配 owner OR 主要分歧已浮出且 CEO 已能拍板。',
      '不要让同一人连续发言;轮流让不同视角的人补充。',
      template ? `参考的收敛信号:${template.convergenceHints.join(' / ')}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
    prompt: `议题:"${topic}"
当前是第 ${round} 轮。

参会者:
${rosterText}

最近发言:
${lastText}

请输出:nextSpeakerId(必须是 id 列表里的一个) + reasoning + converged。`,
    temperature: 0.3,
  });

  if (!participantIdList.includes(res.object.nextSpeakerId)) {
    const fallback = participants
      .slice()
      .sort((a, b) => (speakCount.get(a.id) ?? 0) - (speakCount.get(b.id) ?? 0))[0];
    return {
      nextSpeakerId: fallback.id,
      reasoning: res.object.reasoning,
      converged: res.object.converged,
    };
  }
  return res.object;
}

function publishSpeak(
  orgId: string,
  meetingId: string,
  round: number,
  speaker: Participant,
  content: string,
) {
  console.log(
    `[meeting-runner] r${round} ${speaker.name}: ${content.slice(0, 40)}${content.length > 40 ? '...' : ''}`,
  );

  if (speaker.agentId) {
    publish({
      type: 'theater.agent.state',
      orgId,
      data: { agentId: speaker.agentId, employeeId: speaker.id, state: 'discussing' },
    });
  }

  publish({
    type: 'theater.meeting.transcript',
    orgId,
    data: { meetingId, round, speakerEmployeeId: speaker.id, chunk: content, isFinal: true },
  });

  if (speaker.agentId) {
    publish({
      type: 'theater.agent.state',
      orgId,
      data: { agentId: speaker.agentId, employeeId: speaker.id, state: 'idle' },
    });
  }
}

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 2.5);
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function emptyReport(topic: string) {
  return {
    summary: `议题"${topic}"经讨论后,老板暂未拍板(否决/超时)。`,
    decisions: [],
    actionItems: [],
    dissents: [],
  };
}
