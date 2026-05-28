import { NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { sops } from '@/lib/db/schema';
import type { SopGraph } from '@/lib/db/schema/workflow';
import { apiError, apiOk } from '@/lib/api-server';
import { logAction } from '@/lib/audit';
import { validateDag, summarizeIssues } from '@/lib/sop/dag-validation';

// HITL point 9: SOP publish requires an explicit click by a manager+.
// The click flips status to 'published', freezes the version, and records
// an immutable audit entry.
export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  if (!['owner', 'admin', 'manager'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only managers and above can publish SOPs');
  }

  const { id } = await ctx.params;
  const [existing] = await db
    .select()
    .from(sops)
    .where(and(eq(sops.id, id), eq(sops.orgId, session.orgId)))
    .limit(1);
  if (!existing) return apiError('NOT_FOUND', 'SOP not found');
  if (existing.status === 'published') return apiOk(existing); // idempotent

  // Full DAG structural validation (polish-plan §4): start/end cardinality,
  // cycle detection, reachability, no islands. Returns the full issue list
  // so the client can highlight each offending node.
  const graph = existing.graph as SopGraph;
  const validation = validateDag(graph);
  if (!validation.ok) {
    return apiError('VALIDATION_FAILED', summarizeIssues(validation.issues), {
      issues: validation.issues,
    });
  }

  const inngestFunctionId = `sop-${id}-v${existing.version}`;
  const [updated] = await db
    .update(sops)
    .set({ status: 'published', publishedAt: new Date(), inngestFunctionId })
    .where(eq(sops.id, id))
    .returning();

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'sop.publish',
    resource: 'sop',
    resourceId: id,
    payload: { version: existing.version, inngestFunctionId },
  });

  return apiOk(updated);
}
