import { NextRequest } from 'next/server';
import { z } from 'zod';
import { and, eq, inArray } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { apiError, handleZodError } from '@/lib/api-server';
import { db } from '@/lib/db/client';
import { agents, employees } from '@/lib/db/schema';
import { loadOrgContextForSop } from '@/lib/sop/org-context';
import { runSopDiscussion, type DiscussionParticipant } from '@/lib/ai/sop-discussion';

/**
 * POST /api/sops/generate-from-prompt/discuss — team-discussion SSE.
 * Contract: api.md §8.6.
 *
 * Streams `meeting_start` → N×`agent_speech` → `ceo_synthesis_start` →
 * `complete` (with graph). Errors arrive as `event: error`. Stream closes
 * after `complete` or `error`.
 */

const Body = z.object({
  name: z.string().min(1).max(200),
  description: z.string().min(1).max(2000),
  imageDataUrl: z
    .string()
    .max(8 * 1024 * 1024)
    .regex(/^data:image\/(png|jpeg|webp|gif);base64,/)
    .optional(),
});

const MIN_PARTICIPANTS = 2; // 1 CEO + at least 1 manager
const MAX_MANAGERS = 4;

function sseFrame(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export async function POST(req: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  if (!['owner', 'admin', 'manager'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only managers and above can generate SOPs');
  }

  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return apiError('VALIDATION_FAILED', 'Invalid JSON body');
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');

  // Pick participants from the org: prefer owner+admin as CEO, manager-role as
  // mid-level. Each must have an active agent (status='active').
  const emps = await db
    .select()
    .from(employees)
    .where(and(eq(employees.orgId, session.orgId), eq(employees.status, 'active')));

  const ceoCandidates = emps.filter((e) => e.role === 'owner' || e.role === 'admin');
  const managerCandidates = emps.filter((e) => e.role === 'manager');

  // Load active agents for these employees in one shot
  const candidateIds = [...ceoCandidates, ...managerCandidates].map((e) => e.id);
  if (candidateIds.length === 0) {
    return apiError(
      'VALIDATION_FAILED',
      'NOT_ENOUGH_PARTICIPANTS',
      { detail: 'No owner/admin/manager employees in this org. Activate more agents to use team-discussion mode.' }
    );
  }
  const ags = await db
    .select()
    .from(agents)
    .where(and(eq(agents.orgId, session.orgId), inArray(agents.ownerEmployeeId, candidateIds)));
  const agentByOwner = new Map<string, (typeof ags)[number]>();
  for (const a of ags) {
    if (a.status === 'active') agentByOwner.set(a.ownerEmployeeId, a);
  }

  const ceo = ceoCandidates.find((e) => agentByOwner.has(e.id));
  const managersWithAgent = managerCandidates.filter((e) => agentByOwner.has(e.id)).slice(0, MAX_MANAGERS);

  if (!ceo || managersWithAgent.length < 1 || (1 + managersWithAgent.length) < MIN_PARTICIPANTS) {
    return apiError(
      'VALIDATION_FAILED',
      'NOT_ENOUGH_PARTICIPANTS',
      {
        detail: `Need at least 1 active CEO/admin agent and 1 active manager agent. Found CEO: ${ceo ? 'yes' : 'no'}, managers: ${managersWithAgent.length}.`,
      }
    );
  }

  const ceoAgent = agentByOwner.get(ceo.id)!;
  const participants: DiscussionParticipant[] = [
    {
      agentId: ceoAgent.id,
      agentName: ceoAgent.name,
      ownerEmployeeId: ceo.id,
      ownerName: ceo.name,
      role: 'ceo',
      title: ceo.title,
      systemPrompt: ceoAgent.systemPrompt,
    },
    ...managersWithAgent.map((m) => {
      const a = agentByOwner.get(m.id)!;
      return {
        agentId: a.id,
        agentName: a.name,
        ownerEmployeeId: m.id,
        ownerName: m.name,
        role: 'manager' as const,
        title: m.title,
        systemPrompt: a.systemPrompt,
      };
    }),
  ];

  const org = await loadOrgContextForSop(session.orgId);

  // Wire client disconnect → AbortController so an in-flight LLM call can stop
  const ac = new AbortController();
  req.signal.addEventListener('abort', () => ac.abort(), { once: true });

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const encoder = new TextEncoder();
      const send = (event: string, data: unknown) => {
        try {
          controller.enqueue(encoder.encode(sseFrame(event, data)));
        } catch {
          // controller already closed
        }
      };

      // Hard timeout — 90s per contract
      const timeoutId = setTimeout(() => {
        send('error', { message: 'Discussion timed out (90s).' });
        ac.abort();
        try {
          controller.close();
        } catch {
          /* */
        }
      }, 90_000);

      try {
        for await (const ev of runSopDiscussion({
          name: parsed.data.name,
          description: parsed.data.description,
          imageDataUrl: parsed.data.imageDataUrl ?? null,
          org,
          participants,
          signal: ac.signal,
          // Persist transcript as a2a meeting thread — see api.md §8.6.1.
          orgId: session.orgId,
        })) {
          send(ev.kind, ev);
          if (ev.kind === 'complete' || ev.kind === 'error') {
            clearTimeout(timeoutId);
            try {
              controller.close();
            } catch {
              /* */
            }
            return;
          }
        }
        // Generator returned without complete/error — defensive close
        clearTimeout(timeoutId);
        try {
          controller.close();
        } catch {
          /* */
        }
      } catch (err) {
        clearTimeout(timeoutId);
        const msg = err instanceof Error ? err.message : String(err);
        send('error', { message: msg });
        try {
          controller.close();
        } catch {
          /* */
        }
      }
    },
    cancel() {
      ac.abort();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
