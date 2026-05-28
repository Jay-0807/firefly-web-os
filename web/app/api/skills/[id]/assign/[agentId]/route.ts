import { NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { agents, agentSkills, skills } from '@/lib/db/schema';
import { apiError, apiOk } from '@/lib/api-server';
import { logAction } from '@/lib/audit';

export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string; agentId: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  const { id, agentId } = await ctx.params;

  const [agent] = await db.select().from(agents).where(and(eq(agents.id, agentId), eq(agents.orgId, session.orgId))).limit(1);
  if (!agent) return apiError('NOT_FOUND', 'Agent not found');

  const [skill] = await db.select().from(skills).where(eq(skills.id, id)).limit(1);
  if (!skill) return apiError('NOT_FOUND', 'Skill not found');

  // Agent owner can assign personal skills to their own agent; admins can assign anything.
  const isOwner = agent.ownerEmployeeId === session.employeeId;
  const isPrivileged = ['owner', 'admin'].includes(session.role);
  if (!isOwner && !isPrivileged) {
    return apiError('FORBIDDEN', 'You can only assign skills to your own agent');
  }
  if (skill.source === 'personal' && !isOwner) {
    return apiError('FORBIDDEN', 'Personal skills can only be assigned by their owner');
  }

  const existing = await db
    .select()
    .from(agentSkills)
    .where(and(eq(agentSkills.agentId, agentId), eq(agentSkills.skillId, id)))
    .limit(1);
  if (existing.length > 0) {
    const [updated] = await db
      .update(agentSkills)
      .set({ enabled: true })
      .where(and(eq(agentSkills.agentId, agentId), eq(agentSkills.skillId, id)))
      .returning();
    return apiOk(updated);
  }

  const [row] = await db
    .insert(agentSkills)
    .values({ agentId, skillId: id, enabled: true })
    .returning();

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'skill.assign',
    resource: 'agent_skill',
    resourceId: agentId,
    payload: { skillId: id },
  });

  return apiOk(row);
}

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string; agentId: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  const { id, agentId } = await ctx.params;

  const [agent] = await db.select().from(agents).where(and(eq(agents.id, agentId), eq(agents.orgId, session.orgId))).limit(1);
  if (!agent) return apiError('NOT_FOUND', 'Agent not found');

  const isOwner = agent.ownerEmployeeId === session.employeeId;
  const isPrivileged = ['owner', 'admin'].includes(session.role);
  if (!isOwner && !isPrivileged) return apiError('FORBIDDEN', 'Not allowed');

  await db
    .delete(agentSkills)
    .where(and(eq(agentSkills.agentId, agentId), eq(agentSkills.skillId, id)));

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'skill.unassign',
    resource: 'agent_skill',
    resourceId: agentId,
    payload: { skillId: id },
  });
  return apiOk({ unassigned: true });
}
