import { NextRequest } from 'next/server';
import { z } from 'zod';
import { and, eq, inArray } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { agents } from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';
import { SYSTEM_PROMPT_MIN, SYSTEM_PROMPT_MAX } from '@/lib/ai/prompt-generator';

/**
 * POST /api/agents/prompts/batch-update — bulk-update agents.system_prompt.
 *
 * Contract: api.md §5.6.
 *
 * Used by PromptInitDialog after the user reviews/edits the LLM
 * recommendations from /api/agents/match-prompts. Single transaction.
 *
 * Each update is `agents.id` (not ownerEmployeeId) so the caller passes the
 * exact target. orgId scope check prevents cross-org writes.
 */

const Body = z.object({
  updates: z
    .array(
      z.object({
        agentId: z.string().uuid(),
        systemPrompt: z
          .string()
          .min(SYSTEM_PROMPT_MIN, `systemPrompt must be at least ${SYSTEM_PROMPT_MIN} chars`)
          .max(SYSTEM_PROMPT_MAX, `systemPrompt must be at most ${SYSTEM_PROMPT_MAX} chars`),
      })
    )
    .min(1)
    .max(200),
});

export async function POST(req: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  if (!['owner', 'admin', 'manager'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only owners/admins/managers can batch-update prompts');
  }

  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) {
    return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');
  }

  const updates = parsed.data.updates;
  const allAgentIds = Array.from(new Set(updates.map((u) => u.agentId)));

  // -------------------------------------------------------------------------
  // Validate every agentId is in this org. Cross-org write attempt → 403.
  // -------------------------------------------------------------------------
  const agentRows = await db
    .select({ id: agents.id })
    .from(agents)
    .where(and(eq(agents.orgId, session.orgId), inArray(agents.id, allAgentIds)));
  const validAgentIds = new Set(agentRows.map((a) => a.id));
  if (validAgentIds.size !== allAgentIds.length) {
    return apiError(
      'FORBIDDEN',
      'One or more agent IDs do not belong to your organization.'
    );
  }

  // -------------------------------------------------------------------------
  // Single transaction: per-agent update. We collect failures rather than
  // aborting the whole transaction on one bad row, because each row is
  // independent — a malformed prompt for agent X shouldn't block agent Y.
  // -------------------------------------------------------------------------
  const failed: Array<{ agentId: string; error: string }> = [];
  let updated = 0;

  await db.transaction(async (tx) => {
    for (const u of updates) {
      try {
        await tx
          .update(agents)
          .set({ systemPrompt: u.systemPrompt })
          .where(and(eq(agents.id, u.agentId), eq(agents.orgId, session.orgId)));
        updated++;
      } catch (e) {
        failed.push({
          agentId: u.agentId,
          error: e instanceof Error ? e.message : String(e),
        });
      }
    }
  });

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'agent.prompt.batch-update',
    resource: 'organization',
    resourceId: session.orgId,
    payload: {
      agentCount: updates.length,
      updated,
      failedCount: failed.length,
    },
  });

  return apiOk({ updated, failed });
}
