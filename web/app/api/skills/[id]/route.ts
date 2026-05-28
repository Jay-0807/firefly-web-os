import { NextRequest } from 'next/server';
import { z } from 'zod';
import { and, eq, isNull, or } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { skills, agentSkills, agents, skillVersions } from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';

const SLUG_RE = /^[a-z][a-z0-9-]{0,63}$/;

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  const { id } = await ctx.params;
  const [row] = await db
    .select()
    .from(skills)
    .where(and(eq(skills.id, id), or(eq(skills.orgId, session.orgId), isNull(skills.orgId))))
    .limit(1);
  if (!row) return apiError('NOT_FOUND', 'Skill not found');

  // Jobs critique §3 P1 #6 — surface the "who actually uses this skill"
  // list so the delete warning can list them by name instead of the vague
  // "any agent bound to it will lose this capability".
  const assigned = await db
    .select({
      agentId: agents.id,
      agentName: agents.name,
      enabled: agentSkills.enabled,
    })
    .from(agentSkills)
    .innerJoin(agents, eq(agents.id, agentSkills.agentId))
    .where(and(eq(agentSkills.skillId, id), eq(agents.orgId, session.orgId)))
    .limit(50);

  return apiOk({
    ...row,
    assignedAgents: assigned.map((a) => ({ id: a.agentId, name: a.agentName, enabled: a.enabled })),
  });
}

const UpdateBody = z.object({
  name: z.string().regex(SLUG_RE, 'Name must be lowercase slug').optional(),
  description: z.string().max(500).nullable().optional(),
  body: z.string().min(1).max(50_000).optional(),
  frontmatter: z.record(z.string(), z.unknown()).optional(),
  changeSummary: z.string().max(200).optional(),
});

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  const { id } = await ctx.params;
  const parsed = UpdateBody.safeParse(await req.json());
  if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');

  const [existing] = await db
    .select()
    .from(skills)
    .where(and(eq(skills.id, id), eq(skills.orgId, session.orgId)))
    .limit(1);
  if (!existing) return apiError('NOT_FOUND', 'Skill not found');

  // Public skills are immutable from the org
  if (existing.source === 'public') {
    return apiError('FORBIDDEN', 'Public skills cannot be edited in place. Create a personal override instead.');
  }
  if (existing.source === 'company' && !['owner', 'admin'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only owners/admins can edit company skills');
  }

  // Jobs critique §3 P0 #3 — rename collision check.  If renaming, ensure
  // no other skill in the same org+source already has the target name.
  if (parsed.data.name !== undefined && parsed.data.name !== existing.name) {
    const [dup] = await db
      .select({ id: skills.id })
      .from(skills)
      .where(
        and(
          eq(skills.orgId, session.orgId),
          eq(skills.source, existing.source),
          eq(skills.name, parsed.data.name)
        )
      )
      .limit(1);
    if (dup) {
      return apiError('VALIDATION_FAILED', `A ${existing.source} skill named "${parsed.data.name}" already exists.`);
    }
  }

  // Jobs critique §3 P1 #6 — snapshot the *current* state before mutation
  // so Versions tab can show history + revert.  We only snapshot when the
  // body changes (and therefore version bumps); renames/description-only
  // edits don't produce a new version.
  const bodyChanged = parsed.data.body !== undefined && parsed.data.body !== existing.body;
  if (bodyChanged) {
    await db.insert(skillVersions).values({
      skillId: existing.id,
      version: existing.version,
      name: existing.name,
      description: existing.description,
      body: existing.body,
      frontmatter: existing.frontmatter,
      changeSummary: parsed.data.changeSummary ?? null,
      createdBy: session.employeeId,
    });
  }

  const patch: Partial<{ name: string; description: string | null; body: string; frontmatter: unknown; version: number }> = {};
  if (parsed.data.name !== undefined) patch.name = parsed.data.name;
  if (parsed.data.description !== undefined) patch.description = parsed.data.description;
  if (parsed.data.body !== undefined) {
    patch.body = parsed.data.body;
    if (bodyChanged) patch.version = existing.version + 1;
  }
  if (parsed.data.frontmatter !== undefined) patch.frontmatter = parsed.data.frontmatter;

  const [updated] = await db.update(skills).set(patch).where(eq(skills.id, id)).returning();

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'skill.update',
    resource: 'skill',
    resourceId: id,
    payload: { fieldsTouched: Object.keys(patch) },
  });

  return apiOk(updated);
}

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  if (!['owner', 'admin'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only owners/admins can delete skills');
  }
  const { id } = await ctx.params;
  const result = await db
    .delete(skills)
    .where(and(eq(skills.id, id), eq(skills.orgId, session.orgId)))
    .returning();
  if (result.length === 0) return apiError('NOT_FOUND', 'Skill not found');

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'skill.delete',
    resource: 'skill',
    resourceId: id,
  });
  return apiOk({ deleted: id });
}
