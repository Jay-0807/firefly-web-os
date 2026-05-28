import 'server-only';
import { generateObject, generateText } from 'ai';
import { aiModel, DEFAULT_AGENT_MODEL } from './gateway';
import {
  SopGraphSchema,
  buildSopGenerationSystemPrompt,
  buildSopGenerationUserPrompt,
  type OrgContextSummary,
} from '@/lib/sop/generation-schema';
import { type GenerateSopResult } from './sop-generator';
import { validateDag, summarizeIssues } from '@/lib/sop/dag-validation';
import type { SopGraph, SopNodeType } from '@/lib/db/schema/workflow';
import { db } from '@/lib/db/client';
import { a2aMessages } from '@/lib/db/schema';

/**
 * Team-discussion mode — api.md §8.6.
 *
 * Sequence: each manager-level participant speaks once (generateText),
 * then a synthesizer (the CEO/owner) calls generateObject against the
 * full transcript to emit the SopGraph.
 *
 * Implemented as an async generator so the SSE route can stream events
 * without buffering the whole transcript first.
 */

export type DiscussionParticipant = {
  agentId: string;
  agentName: string;
  ownerEmployeeId: string;
  ownerName: string;
  role: 'ceo' | 'manager';
  // Optional persona text the synth can use; defaults to title.
  systemPrompt?: string | null;
  title: string | null;
};

export type DiscussionEvent =
  | { kind: 'meeting_start'; participants: Array<Omit<DiscussionParticipant, 'systemPrompt'>>; topic: string }
  | { kind: 'agent_speech'; speakerAgentId: string; speakerName: string; role: 'ceo' | 'manager'; content: string }
  | { kind: 'ceo_synthesis_start' }
  | { kind: 'complete'; graph: SopGraph; warnings: string[] }
  | { kind: 'error'; message: string };

export type RunDiscussionArgs = {
  name: string;
  description: string;
  imageDataUrl?: string | null;
  org: OrgContextSummary;
  participants: DiscussionParticipant[]; // first participant with role='ceo' synthesizes
  signal?: AbortSignal;
  /**
   * When set, every manager speech and the final CEO synthesis are persisted
   * into a2a_messages under a shared meeting threadId. This makes the team
   * discussion visible from the my-agent "Agent Mesh" tab. See api.md §8.6.1
   * and ideation §6 "2026-04-25 · Agent mesh 可视化". Pass undefined to
   * keep the legacy stream-only behavior (e.g. for offline tests).
   */
  orgId?: string;
};

function buildManagerPersona(p: DiscussionParticipant, topic: string, transcript: string): string {
  return [
    `You are ${p.ownerName}, ${p.title ?? 'a manager'} of this organization.`,
    `Your AI representative is named "${p.agentName}".`,
    p.systemPrompt ? `Your operating context: ${p.systemPrompt}` : '',
    ``,
    `# Meeting topic`,
    `The team is designing an SOP for: ${topic}`,
    ``,
    `# What you should do`,
    `Speak ONE turn from your role's perspective. Be concrete and decisive — propose specific steps,`,
    `flag risks, suggest who should own which step. 2-4 sentences max. Do NOT output a full graph;`,
    `that is the CEO's synthesis job at the end. Stay in character.`,
    ``,
    transcript ? `# Discussion so far\n${transcript}` : `# You are the first speaker.`,
  ]
    .filter(Boolean)
    .join('\n');
}

function buildCeoSynthesisSystemPrompt(): string {
  return [
    buildSopGenerationSystemPrompt(),
    ``,
    `# Additional context`,
    `You are the CEO synthesizing a team discussion into a final SOP graph.`,
    `Honour the proposals and ownership decisions raised by your managers in the transcript.`,
    `Where managers disagreed, make the decision and reflect it in the graph (e.g. add a review_gate).`,
  ].join('\n');
}

export async function* runSopDiscussion(args: RunDiscussionArgs): AsyncGenerator<DiscussionEvent, void, void> {
  const { name, description, imageDataUrl, org, participants, signal, orgId } = args;
  const topic = `${name} — ${description}`;

  // One thread id for the entire meeting — every manager speech + the CEO
  // synthesis share it. The a2a thread view (and my-agent mesh tab) renders
  // them as one conversation.
  const meetingThreadId = crypto.randomUUID();
  const persistEnabled = typeof orgId === 'string' && orgId.length > 0;
  const participantAgentIds = participants.map((p) => p.agentId);

  async function persistMeetingMessage(input: {
    senderAgentId: string;
    senderEmployeeId: string;
    receiverAgentId: string;
    receiverEmployeeId: string;
    summary: string;
    body: string;
    authorityScope: string[];
    structuredData: Record<string, unknown>;
  }): Promise<void> {
    if (!persistEnabled) return;
    try {
      await db.insert(a2aMessages).values({
        orgId: orgId!,
        conversationThreadId: meetingThreadId,
        type: 'sync',
        senderAgentId: input.senderAgentId,
        senderEmployeeId: input.senderEmployeeId,
        receiverAgentId: input.receiverAgentId,
        receiverEmployeeId: input.receiverEmployeeId,
        authorityScope: input.authorityScope,
        summary: input.summary,
        body: input.body,
        structuredData: input.structuredData,
        senderApprovalRequired: false,
        senderApprovalStatus: 'auto',
        receiverActionRequired: false,
      });
    } catch {
      // Persistence is best-effort. The discussion stream itself must not
      // fail because of a transcript write error — the SSE consumer can
      // always fall back to its in-memory transcript.
    }
  }

  // Validate at least 1 CEO + 1 manager
  const ceo = participants.find((p) => p.role === 'ceo');
  const managers = participants.filter((p) => p.role === 'manager');
  if (!ceo) {
    yield { kind: 'error', message: 'No CEO participant available to synthesize the SOP.' };
    return;
  }
  if (managers.length < 1) {
    yield { kind: 'error', message: 'Need at least one manager participant for a team discussion.' };
    return;
  }

  // Speakers: managers first, then CEO opens the floor by listening (no opening turn)
  const speakers = managers; // 1..N managers each speak once

  const stripped = participants.map((p) => ({
    agentId: p.agentId,
    agentName: p.agentName,
    ownerEmployeeId: p.ownerEmployeeId,
    ownerName: p.ownerName,
    role: p.role,
    title: p.title,
  }));

  yield { kind: 'meeting_start', participants: stripped, topic };

  let transcript = '';

  for (const speaker of speakers) {
    if (signal?.aborted) {
      yield { kind: 'error', message: 'Discussion was cancelled.' };
      return;
    }
    try {
      const sys = buildManagerPersona(speaker, topic, transcript);
      const { text } = await generateText({
        model: aiModel(DEFAULT_AGENT_MODEL),
        system: sys,
        prompt: `Speak now.`,
        temperature: 0.7,
        abortSignal: signal,
      });
      const trimmed = text.trim();
      transcript += `\n${speaker.ownerName} (${speaker.title ?? speaker.role}): ${trimmed}`;

      // Persist this manager speech as a 'sync' a2a message addressed to the
      // CEO (treated as the meeting host). See api.md §8.6.1. Direct
      // db.insert (not sendA2AMessage tool) to skip the deadlock detector,
      // since meeting messages legitimately exceed the 6-message threshold.
      // Step D batch-2 P8: fire-and-forget. User already saw the streamed
      // agent_speech below, no reason to block the next speaker on the DB
      // insert. Errors logged but never propagate.
      void persistMeetingMessage({
        senderAgentId: speaker.agentId,
        senderEmployeeId: speaker.ownerEmployeeId,
        receiverAgentId: ceo.agentId,
        receiverEmployeeId: ceo.ownerEmployeeId,
        summary: trimmed.slice(0, 100),
        body: trimmed,
        authorityScope: ['meeting:speak'],
        structuredData: {
          kind: 'sop_meeting',
          sopName: name,
          sopDescription: description,
          participantAgentIds,
          meetingPhase: 'discussion',
          speakerRole: speaker.role,
          speakerTitle: speaker.title,
          meetingThreadId,
        },
      }).catch((err) => console.error('[sop-discussion] persist speaker failed:', err));

      yield {
        kind: 'agent_speech',
        speakerAgentId: speaker.agentId,
        speakerName: speaker.ownerName,
        role: speaker.role,
        content: trimmed,
      };
    } catch (err) {
      yield {
        kind: 'error',
        message: `Speech from ${speaker.ownerName} failed: ${err instanceof Error ? err.message : String(err)}`,
      };
      return;
    }
  }

  // CEO synthesis
  yield { kind: 'ceo_synthesis_start' };

  const userPrompt = [
    buildSopGenerationUserPrompt({ name, description, org, retryHint: null }),
    ``,
    `# Discussion transcript (managers speaking on this topic)`,
    transcript.trim() || '(no managers spoke)',
    ``,
    `Synthesize a SopGraph that incorporates the team's proposals.`,
  ].join('\n');

  let result: GenerateSopResult;
  try {
    const sys = buildCeoSynthesisSystemPrompt();

    async function attempt(retryHint: string | null) {
      const promptWithHint = retryHint
        ? `${userPrompt}\n\n# Previous attempt failed validation\n${retryHint}\nFix it.`
        : userPrompt;

      if (imageDataUrl) {
        const { object } = await generateObject({
          model: aiModel(DEFAULT_AGENT_MODEL),
          schema: SopGraphSchema,
          system: sys,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'image', image: imageDataUrl },
                { type: 'text', text: promptWithHint },
              ],
            },
          ],
          abortSignal: signal,
        });
        return object;
      }
      const { object } = await generateObject({
        model: aiModel(DEFAULT_AGENT_MODEL),
        schema: SopGraphSchema,
        system: sys,
        prompt: promptWithHint,
        abortSignal: signal,
      });
      return object;
    }

    let candidate = await attempt(null);
    let v = validateDag(candidate as unknown as SopGraph);
    if (!v.ok) {
      candidate = await attempt(summarizeIssues(v.issues));
      v = validateDag(candidate as unknown as SopGraph);
      if (!v.ok) {
        yield { kind: 'error', message: `Synthesized SOP failed validation: ${summarizeIssues(v.issues)}` };
        return;
      }
    }

    const validAgentIds = new Set(org.agents.map((a) => a.id));
    const warnings: string[] = [];
    let strippedAny = false;
    const cleanedNodes = candidate.nodes.map((n) => {
      if (!n.data.assignedAgentIds || n.data.assignedAgentIds.length === 0) return n;
      const real = n.data.assignedAgentIds.filter((id) => validAgentIds.has(id));
      if (real.length !== n.data.assignedAgentIds.length) strippedAny = true;
      return { ...n, data: { ...n.data, assignedAgentIds: real } };
    });
    if (strippedAny) warnings.push('Some agent ids from the discussion were not active and were dropped.');

    result = {
      graph: {
        nodes: cleanedNodes.map((n) => ({
          id: n.id,
          type: n.type as SopNodeType,
          position: n.position,
          data: {
            label: n.data.label,
            assignedAgentIds: n.data.assignedAgentIds && n.data.assignedAgentIds.length > 0 ? n.data.assignedAgentIds : undefined,
          },
        })),
        edges: candidate.edges.map((e) => ({
          id: e.id,
          source: e.source,
          target: e.target,
          label: e.label,
        })),
      },
      warnings,
    };
  } catch (err) {
    yield {
      kind: 'error',
      message: `Synthesis failed: ${err instanceof Error ? err.message : String(err)}`,
    };
    return;
  }

  // Persist the CEO synthesis as a self-addressed 'sync' message — the
  // meeting host's closing remarks, kept inside the same meeting thread so
  // every participant's mesh tab can re-read what was decided. See
  // api.md §8.6.1 for the sender/receiver semantics.
  const synthesisSummary = `已综合团队意见，生成 SOP：${name}（${result.graph.nodes.length} 节点 · ${result.graph.edges.length} 边）`;
  const synthesisBody = [
    `节点：${result.graph.nodes.map((n) => n.data.label).join(' → ')}`,
    result.warnings.length > 0 ? `警告：${result.warnings.join('; ')}` : null,
  ]
    .filter(Boolean)
    .join('\n');
  // Step D batch-2 P8: synthesis persist also fire-and-forget — same reason
  // as the per-speaker insert above; the synthesis text is already yielded.
  void persistMeetingMessage({
    senderAgentId: ceo.agentId,
    senderEmployeeId: ceo.ownerEmployeeId,
    receiverAgentId: ceo.agentId,
    receiverEmployeeId: ceo.ownerEmployeeId,
    summary: synthesisSummary,
    body: synthesisBody,
    authorityScope: ['meeting:synthesize'],
    structuredData: {
      kind: 'sop_meeting_synthesis',
      sopName: name,
      sopDescription: description,
      participantAgentIds,
      meetingPhase: 'synthesis',
      nodeCount: result.graph.nodes.length,
      edgeCount: result.graph.edges.length,
      meetingThreadId,
    },
  }).catch((err) => console.error('[sop-discussion] persist synthesis failed:', err));

  yield { kind: 'complete', graph: result.graph, warnings: result.warnings };
}
