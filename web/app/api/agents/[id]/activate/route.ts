import { NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { agents } from '@/lib/db/schema';
import { apiError, apiOk } from '@/lib/api-server';
import { logAction } from '@/lib/audit';
import { publish } from '@/lib/event-bus';

export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }

  if (!['owner', 'admin'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only owners/admins can activate agents');
  }

  const { id } = await ctx.params;

  const [agent] = await db
    .select()
    .from(agents)
    .where(and(eq(agents.id, id), eq(agents.orgId, session.orgId)))
    .limit(1);
  if (!agent) return apiError('NOT_FOUND', 'Agent not found');
  if (agent.status === 'active') return apiOk({ agent, note: 'already active' });

  const [updated] = await db
    .update(agents)
    .set({ status: 'active', activatedAt: new Date() })
    .where(eq(agents.id, id))
    .returning();

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'agent.activate',
    resource: 'agent',
    resourceId: id,
  });

  publish({ type: 'agent.status_changed', orgId: session.orgId, data: { agentId: id, status: 'active' } });

  return apiOk({ agent: updated });
}
