import { NextRequest } from 'next/server';
import { z } from 'zod';
import { desc, eq, and, isNull, or, sql, inArray } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { skills, agentSkills } from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';

// Jobs critique §3 P1 #5 — override chain. Given the same skill `name`,
// personal beats company beats public (as the subtitle has promised all
// along but never reflected in UI).  We compute this in-memory post-fetch
// because the scale is <=200 rows and the logic is clearer than a CTE.
type SkillSource = 'public' | 'company' | 'personal';

function computeOverrides<T extends { id: string; name: string; source: SkillSource }>(
  rows: T[]
): Array<T & { overriddenBy: { id: string; source: SkillSource } | null }> {
  const byName = new Map<string, T[]>();
  for (const r of rows) {
    const list = byName.get(r.name) ?? [];
    list.push(r);
    byName.set(r.name, list);
  }
  const rank: Record<SkillSource, number> = { personal: 3, company: 2, public: 1 };
  return rows.map((r) => {
    const siblings = byName.get(r.name) ?? [];
    const winner = siblings.reduce((best, cur) => (rank[cur.source] > rank[best.source] ? cur : best));
    return {
      ...r,
      overriddenBy: winner.id === r.id ? null : { id: winner.id, source: winner.source },
    };
  });
}

export async function GET(req: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  const url = new URL(req.url);
  const source = url.searchParams.get('source');

  const conditions = [
    or(eq(skills.orgId, session.orgId), isNull(skills.orgId)),
  ];
  if (source === 'company' || source === 'personal' || source === 'public') {
    conditions.push(eq(skills.source, source));
  }

  // Step D batch-2 P6: skip the body column on the list endpoint —
  // body is up to 50KB per row and never displayed in the list grid.
  // We still emit `body: ''` in the response so the client `Skill` type
  // (which has `body: string`) doesn't break; the editor pulls the real
  // body from the detail endpoint /api/skills/:id when a row is opened.
  const rows = await db
    .select({
      id: skills.id,
      orgId: skills.orgId,
      name: skills.name,
      description: skills.description,
      source: skills.source,
      version: skills.version,
      body: sql<string>`''`,
      frontmatter: skills.frontmatter,
      createdAt: skills.createdAt,
      createdBy: skills.createdBy,
    })
    .from(skills)
    .where(and(...conditions))
    .orderBy(desc(skills.createdAt))
    .limit(200);

  // Jobs critique §3 P1 #4 — bind-count per skill (agents currently using
  // this skill with enabled=true).  Single aggregate query keyed on
  // the ids we just fetched, then merged client-side.
  const counts = rows.length
    ? await db
        .select({
          skillId: agentSkills.skillId,
          count: sql<number>`count(*)::int`,
        })
        .from(agentSkills)
        .where(and(inArray(agentSkills.skillId, rows.map((r) => r.id)), eq(agentSkills.enabled, true)))
        .groupBy(agentSkills.skillId)
    : [];
  const countMap = new Map(counts.map((c) => [c.skillId, Number(c.count)]));

  const enriched = computeOverrides(
    rows.map((r) => ({ ...r, agentCount: countMap.get(r.id) ?? 0 }))
  );

  return apiOk(enriched);
}

// Jobs critique §3 P0 #3 — slug validation matches Anthropic Skills spec
// (lowercase, alnum + hyphens, must start with a letter, 1..64 chars).  The
// client validates at blur-time too, but we enforce here as the source of
// truth so API callers (eventual CLI) cannot bypass.
const SLUG_RE = /^[a-z][a-z0-9-]{0,63}$/;

const CreateBody = z.object({
  name: z.string().regex(SLUG_RE, 'Name must be lowercase slug (letters, digits, hyphens; must start with a letter; max 64 chars)'),
  description: z.string().max(500).optional(),
  source: z.enum(['company', 'personal']).default('company'),
  body: z.string().min(1).max(50_000),
  frontmatter: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(req: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }

  const parsed = CreateBody.safeParse(await req.json());
  if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');

  // Permission: company-level skill authoring requires admin+; personal is fine for any employee.
  if (parsed.data.source === 'company' && !['owner', 'admin'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only owners/admins can create company-level skills');
  }

  // Jobs critique §3 P0 #3 — duplicate-name check within the same org+source
  // scope.  Personal/company overrides of a public name are fine (and are
  // exactly what the override chain is for), so we only reject collisions
  // *inside* the org+source the caller is creating into.
  const [duplicate] = await db
    .select({ id: skills.id })
    .from(skills)
    .where(
      and(
        eq(skills.orgId, session.orgId),
        eq(skills.source, parsed.data.source),
        eq(skills.name, parsed.data.name)
      )
    )
    .limit(1);
  if (duplicate) {
    return apiError('VALIDATION_FAILED', `A ${parsed.data.source} skill named "${parsed.data.name}" already exists in this workspace.`);
  }

  const [row] = await db
    .insert(skills)
    .values({
      orgId: session.orgId,
      source: parsed.data.source,
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      body: parsed.data.body,
      frontmatter: parsed.data.frontmatter ?? { name: parsed.data.name, version: 1 },
      version: 1,
      createdBy: session.employeeId,
    })
    .returning();

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'skill.create',
    resource: 'skill',
    resourceId: row.id,
    payload: { name: row.name, source: row.source },
  });

  return apiOk(row);
}
