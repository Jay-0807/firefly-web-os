import { NextRequest } from 'next/server';
import { z } from 'zod';
import { and, desc, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { skills, skillVersions } from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';

export const runtime = 'nodejs';

// Jobs critique §3 P1 #6 — version history + revert.
// GET lists snapshots.  POST (revert) copies a snapshot's body back onto
// the live row, going through the normal PATCH-equivalent path so the
// *current* state is itself snapshot'd first.  That keeps history linear.

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  const { id } = await ctx.params;

  // Confirm the caller has visibility on the live skill before exposing
  // its history (public skills are visible to everyone; org skills only
  // to their org).
  const [skill] = await db
    .select()
    .from(skills)
    .where(eq(skills.id, id))
    .limit(1);
  if (!skill) return apiError('NOT_FOUND', 'Skill not found');
  if (skill.orgId && skill.orgId !== session.orgId) {
    return apiError('NOT_FOUND', 'Skill not found');
  }

  const history = await db
    .select()
    .from(skillVersions)
    .where(eq(skillVersions.skillId, id))
    .orderBy(desc(skillVersions.version))
    .limit(50);

  // Synthesise a head marker so the UI can show "v{current} (current)" at
  // the top of the list, keyed on the live row, without polluting the
  // actual history table.
  return apiOk({
    current: {
      version: skill.version,
      name: skill.name,
      description: skill.description,
      body: skill.body,
      createdAt: skill.createdAt,
    },
    history,
  });
}

const RevertBody = z.object({
  version: z.number().int().positive(),
  changeSummary: z.string().max(200).optional(),
});

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  const { id } = await ctx.params;

  const parsed = RevertBody.safeParse(await req.json());
  if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');

  const [live] = await db
    .select()
    .from(skills)
    .where(and(eq(skills.id, id), eq(skills.orgId, session.orgId)))
    .limit(1);
  if (!live) return apiError('NOT_FOUND', 'Skill not found');

  if (live.source === 'public') {
    return apiError('FORBIDDEN', 'Public skills cannot be reverted.');
  }
  if (live.source === 'company' && !['owner', 'admin'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only owners/admins can revert company skills.');
  }

  const [snap] = await db
    .select()
    .from(skillVersions)
    .where(and(eq(skillVersions.skillId, id), eq(skillVersions.version, parsed.data.version)))
    .limit(1);
  if (!snap) return apiError('NOT_FOUND', `Version v${parsed.data.version} not found`);

  // Preserve the currently-live state before overwriting it, so the user
  // can roll forward again if they change their mind.
  await db.insert(skillVersions).values({
    skillId: live.id,
    version: live.version,
    name: live.name,
    description: live.description,
    body: live.body,
    frontmatter: live.frontmatter,
    changeSummary: parsed.data.changeSummary ?? `Pre-revert snapshot (reverting to v${parsed.data.version})`,
    createdBy: session.employeeId,
  });

  const [updated] = await db
    .update(skills)
    .set({
      name: snap.name,
      description: snap.description,
      body: snap.body,
      frontmatter: snap.frontmatter,
      version: live.version + 1,
    })
    .where(eq(skills.id, id))
    .returning();

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'skill.revert',
    resource: 'skill',
    resourceId: id,
    payload: { toVersion: snap.version, newLiveVersion: updated.version },
  });

  return apiOk(updated);
}
