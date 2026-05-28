import { NextRequest } from 'next/server';
import { and, desc, eq, gte, inArray, or, sql } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { agents, employees, skills, agentSkills, tasks, a2aMessages } from '@/lib/db/schema';
import { apiError, apiOk } from '@/lib/api-server';

/**
 * Read-detail endpoint for the org-chart node drawer.
 *
 * Returns the agent config, owner employee, bound skills, aggregate task
 * stats (counts by status + last activity), and (轮次 3 扩展) the data
 * needed for the drawer's mini-dashboard:
 *   - weekly: completedToday/ThisWeek + a2aSent/ReceivedThisWeek
 *   - sparkline7d: tasks-created per day for the last 7 days (oldest → newest)
 *   - recentTasks: 5 most recent in_progress / awaiting_submit / under_review
 *   - recentActivity: 5 most recent mixed events (task lifecycle + a2a)
 *
 * One request, no N+1. The drawer should not show six concurrent spinners.
 */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }

  const { id } = await ctx.params;

  const [agent] = await db
    .select()
    .from(agents)
    .where(and(eq(agents.id, id), eq(agents.orgId, session.orgId)))
    .limit(1);
  if (!agent) return apiError('NOT_FOUND', 'Agent not found');

  // Step D batch-2 S3: only the agent's owner or org-privileged roles
  // (owner/admin/auditor) get the full prompt + a2a stats. Other employees
  // see a redacted view — same agent metadata, but no system prompt and
  // no a2a counts (which would otherwise enable peer-on-peer surveillance).
  const isOwner = agent.ownerEmployeeId === session.employeeId;
  const isPrivileged = ['owner', 'admin', 'auditor'].includes(session.role);
  const canSeeSensitive = isOwner || isPrivileged;

  const [owner] = await db
    .select({
      id: employees.id,
      name: employees.name,
      email: employees.email,
      title: employees.title,
      role: employees.role,
      avatarUrl: employees.avatarUrl,
    })
    .from(employees)
    .where(eq(employees.id, agent.ownerEmployeeId))
    .limit(1);

  const boundSkills = await db
    .select({
      id: skills.id,
      name: skills.name,
      description: skills.description,
      version: skills.version,
      source: skills.source,
      enabled: agentSkills.enabled,
    })
    .from(agentSkills)
    .innerJoin(skills, eq(skills.id, agentSkills.skillId))
    .where(eq(agentSkills.agentId, id));

  // Task stats for tasks this agent is assigned to
  const statusCounts = await db
    .select({
      status: tasks.status,
      count: sql<number>`count(*)::int`,
    })
    .from(tasks)
    .where(and(eq(tasks.orgId, session.orgId), eq(tasks.assigneeAgentId, id)))
    .groupBy(tasks.status);

  const [lastActive] = await db
    .select({ createdAt: tasks.createdAt })
    .from(tasks)
    .where(and(eq(tasks.orgId, session.orgId), eq(tasks.assigneeAgentId, id)))
    .orderBy(desc(tasks.createdAt))
    .limit(1);

  const stats = {
    total: statusCounts.reduce((s, r) => s + r.count, 0),
    inProgress:
      (statusCounts.find((s) => s.status === 'in_progress')?.count ?? 0) +
      (statusCounts.find((s) => s.status === 'pending')?.count ?? 0) +
      (statusCounts.find((s) => s.status === 'awaiting_submit')?.count ?? 0),
    underReview: statusCounts.find((s) => s.status === 'under_review')?.count ?? 0,
    returned: statusCounts.find((s) => s.status === 'returned')?.count ?? 0,
    completed: statusCounts.find((s) => s.status === 'completed')?.count ?? 0,
    escalated: statusCounts.find((s) => s.status === 'escalated')?.count ?? 0,
    lastActivity: lastActive?.createdAt ?? null,
  };

  // ----- 轮次 3 mini-dashboard 聚合 -----

  const now = new Date();
  // Today 00:00 in UTC. Acceptable for a 7-day rolling window — stats
  // shown to admins, not strict accounting.
  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  // ISO week start (Monday). For "this week" semantics; aligns with most
  // weekly retrospectives.
  const dayOfWeek = (todayStart.getUTCDay() + 6) % 7; // Mon=0, Sun=6
  const weekStart = new Date(todayStart);
  weekStart.setUTCDate(weekStart.getUTCDate() - dayOfWeek);
  // 7-day sparkline window: oldest day = today - 6
  const sparkStart = new Date(todayStart);
  sparkStart.setUTCDate(sparkStart.getUTCDate() - 6);

  // Completed today / this week — count tasks with completedAt in window.
  const [completedTodayRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(tasks)
    .where(
      and(
        eq(tasks.orgId, session.orgId),
        eq(tasks.assigneeAgentId, id),
        eq(tasks.status, 'completed'),
        gte(tasks.completedAt, todayStart)
      )
    );

  const [completedThisWeekRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(tasks)
    .where(
      and(
        eq(tasks.orgId, session.orgId),
        eq(tasks.assigneeAgentId, id),
        eq(tasks.status, 'completed'),
        gte(tasks.completedAt, weekStart)
      )
    );

  // A2A traffic this week (this employee as sender / receiver).
  // owner.id is the employee id, not the agent id. A2A is recorded by
  // employee for the sender/receiver-Employee fields.
  const ownerEmpId = owner?.id ?? agent.ownerEmployeeId;
  const [a2aSentRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(a2aMessages)
    .where(
      and(
        eq(a2aMessages.orgId, session.orgId),
        eq(a2aMessages.senderEmployeeId, ownerEmpId),
        gte(a2aMessages.createdAt, weekStart)
      )
    );
  const [a2aReceivedRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(a2aMessages)
    .where(
      and(
        eq(a2aMessages.orgId, session.orgId),
        eq(a2aMessages.receiverEmployeeId, ownerEmpId),
        gte(a2aMessages.createdAt, weekStart)
      )
    );

  const weekly = {
    completedToday: completedTodayRow?.count ?? 0,
    completedThisWeek: completedThisWeekRow?.count ?? 0,
    a2aSentThisWeek: a2aSentRow?.count ?? 0,
    a2aReceivedThisWeek: a2aReceivedRow?.count ?? 0,
  };

  // Sparkline: tasks created per day for the last 7 days. Use date_trunc
  // to bucket then materialize an oldest→newest array on the JS side
  // (Postgres returns only days with data).
  const sparklineRows = await db
    .select({
      day: sql<string>`date_trunc('day', ${tasks.createdAt})::date::text`,
      count: sql<number>`count(*)::int`,
    })
    .from(tasks)
    .where(
      and(
        eq(tasks.orgId, session.orgId),
        eq(tasks.assigneeAgentId, id),
        gte(tasks.createdAt, sparkStart)
      )
    )
    .groupBy(sql`date_trunc('day', ${tasks.createdAt})`);

  const sparkMap = new Map<string, number>();
  for (const r of sparklineRows) sparkMap.set(r.day, r.count);
  const sparkline7d: number[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(todayStart);
    d.setUTCDate(d.getUTCDate() - i);
    const key = d.toISOString().slice(0, 10);
    sparkline7d.push(sparkMap.get(key) ?? 0);
  }

  // Recent active tasks (5 most recent of the actively-worked statuses).
  const recentTasksRaw = await db
    .select({
      id: tasks.id,
      title: tasks.title,
      status: tasks.status,
      createdAt: tasks.createdAt,
    })
    .from(tasks)
    .where(
      and(
        eq(tasks.orgId, session.orgId),
        eq(tasks.assigneeAgentId, id),
        inArray(tasks.status, ['in_progress', 'awaiting_submit', 'under_review', 'returned'])
      )
    )
    .orderBy(desc(tasks.createdAt))
    .limit(5);

  const recentTasks = recentTasksRaw.map((t) => ({
    id: t.id,
    title: t.title,
    status: t.status,
    createdAt: (t.createdAt instanceof Date ? t.createdAt : new Date(t.createdAt)).toISOString(),
  }));

  // Recent activity: union of (a) recent task lifecycle events using whichever
  // timestamp is latest, and (b) recent a2a messages this employee participated
  // in. We pull a few extra and trim to 5 by ts desc on the JS side — simpler
  // than a Postgres UNION with mixed shapes.
  const recentTaskEvents = await db
    .select({
      id: tasks.id,
      title: tasks.title,
      status: tasks.status,
      createdAt: tasks.createdAt,
      submittedAt: tasks.submittedAt,
      completedAt: tasks.completedAt,
    })
    .from(tasks)
    .where(and(eq(tasks.orgId, session.orgId), eq(tasks.assigneeAgentId, id)))
    .orderBy(desc(tasks.createdAt))
    .limit(10);

  const recentA2A = await db
    .select({
      id: a2aMessages.id,
      type: a2aMessages.type,
      summary: a2aMessages.summary,
      createdAt: a2aMessages.createdAt,
      senderEmployeeId: a2aMessages.senderEmployeeId,
      receiverEmployeeId: a2aMessages.receiverEmployeeId,
    })
    .from(a2aMessages)
    .where(
      and(
        eq(a2aMessages.orgId, session.orgId),
        or(eq(a2aMessages.senderEmployeeId, ownerEmpId), eq(a2aMessages.receiverEmployeeId, ownerEmpId))
      )
    )
    .orderBy(desc(a2aMessages.createdAt))
    .limit(10);

  // Look up counterpart employee names for recentA2A in one query.
  const counterpartIds = new Set<string>();
  for (const m of recentA2A) {
    const cp = m.senderEmployeeId === ownerEmpId ? m.receiverEmployeeId : m.senderEmployeeId;
    if (cp) counterpartIds.add(cp);
  }
  const counterpartRows = counterpartIds.size
    ? await db
        .select({ id: employees.id, name: employees.name })
        .from(employees)
        .where(inArray(employees.id, Array.from(counterpartIds)))
    : [];
  const counterpartName = new Map(counterpartRows.map((r) => [r.id, r.name]));

  type ActivityItem = {
    kind: 'task_created' | 'task_submitted' | 'task_completed' | 'a2a_sent' | 'a2a_received';
    ts: string;
    title: string;
    counterpart?: string;
  };
  const activity: ActivityItem[] = [];
  for (const t of recentTaskEvents) {
    if (t.completedAt) {
      activity.push({
        kind: 'task_completed',
        ts: (t.completedAt instanceof Date ? t.completedAt : new Date(t.completedAt)).toISOString(),
        title: t.title,
      });
    }
    if (t.submittedAt) {
      activity.push({
        kind: 'task_submitted',
        ts: (t.submittedAt instanceof Date ? t.submittedAt : new Date(t.submittedAt)).toISOString(),
        title: t.title,
      });
    }
    activity.push({
      kind: 'task_created',
      ts: (t.createdAt instanceof Date ? t.createdAt : new Date(t.createdAt)).toISOString(),
      title: t.title,
    });
  }
  for (const m of recentA2A) {
    const isSender = m.senderEmployeeId === ownerEmpId;
    const cp = isSender ? m.receiverEmployeeId : m.senderEmployeeId;
    activity.push({
      kind: isSender ? 'a2a_sent' : 'a2a_received',
      ts: (m.createdAt instanceof Date ? m.createdAt : new Date(m.createdAt)).toISOString(),
      title: m.summary ?? m.type,
      counterpart: cp ? counterpartName.get(cp) ?? undefined : undefined,
    });
  }
  activity.sort((a, b) => (a.ts < b.ts ? 1 : -1));
  const recentActivity = activity.slice(0, 5);

  return apiOk({
    agent: {
      id: agent.id,
      name: agent.name,
      model: agent.model,
      status: agent.status,
      systemPrompt: canSeeSensitive ? agent.systemPrompt : null,
      representationBoundary: canSeeSensitive ? agent.representationBoundary : null,
      activatedAt: agent.activatedAt,
      createdAt: agent.createdAt,
    },
    owner,
    skills: boundSkills,
    // Step D batch-2 R6 follow-up: tighten the redaction. The original S3 fix
    // hid systemPrompt + a2a counts but left sparkline7d + recentTasks open.
    // Those leak "what is this employee working on this week" via task-load
    // shape and recent task titles — same peer-on-peer surveillance vector
    // S3 was meant to close. Aggregate `stats` (lifetime counts) stays open
    // since it's basically a directory-level metric, not a daily fingerprint.
    stats,
    weekly: canSeeSensitive
      ? weekly
      : { ...weekly, a2aSentThisWeek: 0, a2aReceivedThisWeek: 0 },
    sparkline7d: canSeeSensitive ? sparkline7d : new Array(7).fill(0),
    recentTasks: canSeeSensitive ? recentTasks : [],
    recentActivity: canSeeSensitive ? recentActivity : [],
  });
}
