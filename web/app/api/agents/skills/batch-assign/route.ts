import { NextRequest } from 'next/server';
import { z } from 'zod';
import { and, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { agents, agentSkills, skills } from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';

/**
 * POST /api/agents/skills/batch-assign — bulk-upsert agent_skills.
 *
 * Contract: api.md §5.4.
 *
 * Used by SkillInitDialog after the user reviews/edits the LLM
 * recommendations. Replaces the N×M round-trip story (would need
 * 30 employees × 5 skills = 150 fetches via /api/skills/[id]/assign/[agentId]).
 *
 * Empty skillIds for a given agent = "leave this agent alone" (NOT a delete).
 * Removing skills happens via the existing DELETE /api/skills/[id]/assign/[agentId].
 */

const Body = z.object({
  assignments: z
    .array(
      z.object({
        agentId: z.string().uuid(),
        skillIds: z.array(z.string().uuid()),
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
    return apiError('FORBIDDEN', 'Only owners/admins/managers can batch-assign skills');
  }

  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');

  // Filter out empty skillIds rows (caller's signal to leave that agent alone).
  const work = parsed.data.assignments.filter((a) => a.skillIds.length > 0);
  if (work.length === 0) {
    return apiOk({ upserted: 0, perAgent: [] });
  }

  // -------------------------------------------------------------------------
  // Validate every agentId is in this org and every skillId is allowed.
  // -------------------------------------------------------------------------
  const allAgentIds = Array.from(new Set(work.map((w) => w.agentId)));
  const allSkillIds = Array.from(new Set(work.flatMap((w) => w.skillIds)));

  // Cap to avoid pathological payloads.
  if (work.reduce((s, w) => s + w.skillIds.length, 0) > 500) {
    return apiError(
      'VALIDATION_FAILED',
      'Too many (agent, skill) pairs in one batch — split into smaller calls.'
    );
  }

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

  // Skill validity: company/personal must match orgId; public must have null orgId.
  const skillRows = await db
    .select({ id: skills.id, source: skills.source, orgId: skills.orgId })
    .from(skills)
    .where(
      and(
        inArray(skills.id, allSkillIds),
        or(eq(skills.orgId, session.orgId), isNull(skills.orgId))
      )
    );
  const validSkillIds = new Set(skillRows.map((s) => s.id));
  if (validSkillIds.size !== allSkillIds.length) {
    return apiError(
      'FORBIDDEN',
      'One or more skill IDs are not accessible to your organization.'
    );
  }

  // -------------------------------------------------------------------------
  // Single transaction: per agent, find existing bindings → insert missing,
  // re-enable disabled. We don't delete anything here.
  // -------------------------------------------------------------------------
  let upsertedTotal = 0;
  const perAgentCounts: Array<{ agentId: string; assigned: number }> = [];

  await db.transaction(async (tx) => {
    for (const w of work) {
      const existing = await tx
        .select({ skillId: agentSkills.skillId, enabled: agentSkills.enabled })
        .from(agentSkills)
        .where(
          and(eq(agentSkills.agentId, w.agentId), inArray(agentSkills.skillId, w.skillIds))
        );
      const existingMap = new Map(existing.map((r) => [r.skillId, r.enabled]));

      let added = 0;
      const toInsert: Array<{ agentId: string; skillId: string; enabled: boolean }> = [];
      const toReEnable: string[] = [];
      for (const sid of w.skillIds) {
        if (!existingMap.has(sid)) {
          toInsert.push({ agentId: w.agentId, skillId: sid, enabled: true });
          added++;
        } else if (existingMap.get(sid) === false) {
          toReEnable.push(sid);
          added++;
        }
        // else: already bound + enabled, no-op
      }

      if (toInsert.length > 0) {
        await tx.insert(agentSkills).values(toInsert);
      }
      if (toReEnable.length > 0) {
        await tx
          .update(agentSkills)
          .set({ enabled: true })
          .where(
            and(eq(agentSkills.agentId, w.agentId), inArray(agentSkills.skillId, toReEnable))
          );
      }

      upsertedTotal += added;
      perAgentCounts.push({ agentId: w.agentId, assigned: added });
    }
  });

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'skill.batch-assign',
    resource: 'organization',
    resourceId: session.orgId,
    payload: {
      agentCount: work.length,
      upserted: upsertedTotal,
    },
  });

  return apiOk({
    upserted: upsertedTotal,
    perAgent: perAgentCounts,
  });
}

// Silence unused `sql` import if drizzle types ever get tighter; keeping it
// imported for potential future ON CONFLICT optimization without re-import.
void sql;
