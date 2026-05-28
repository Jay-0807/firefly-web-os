import { desc, eq, and, gte, inArray } from 'drizzle-orm';
import { z } from 'zod';
import type { NextRequest } from 'next/server';
import { requireSession, UnauthenticatedError } from '@/lib/session';
import { db } from '@/lib/db/client';
import { tasks, employees, agents } from '@/lib/db/schema';
import { apiError, apiOk } from '@/lib/api-server';

// Dashboard 轮次 2: accept ?range=24h|7d|30d (default 7d). Contract: api.md §11.2.
const RANGE_SCHEMA = z.enum(['24h', '7d', '30d']).catch('7d');
const RANGE_MS: Record<z.infer<typeof RANGE_SCHEMA>, number> = {
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000,
};

export async function GET(req: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch (e) {
    if (e instanceof UnauthenticatedError) return apiError('UNAUTHENTICATED', 'Sign in required');
    throw e;
  }

  const url = new URL(req.url);
  const rawRange = url.searchParams.get('range') ?? '7d';
  const parseResult = RANGE_SCHEMA.safeParse(rawRange);
  if (!parseResult.success) {
    return apiError('VALIDATION_FAILED', `Invalid range: ${rawRange}`);
  }
  const range = parseResult.data;

  const since = new Date(Date.now() - RANGE_MS[range]);
  const rows = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.orgId, session.orgId), gte(tasks.createdAt, since)))
    .orderBy(desc(tasks.createdAt))
    .limit(80);

  const employeeIds = Array.from(
    new Set(rows.map((r) => r.ownerEmployeeId).filter((x): x is string => !!x))
  );
  const agentIds = Array.from(
    new Set(rows.map((r) => r.assigneeAgentId).filter((x): x is string => !!x))
  );

  const [emps, ags] = await Promise.all([
    employeeIds.length
      ? db.select().from(employees).where(inArray(employees.id, employeeIds))
      : Promise.resolve([]),
    agentIds.length ? db.select().from(agents).where(inArray(agents.id, agentIds)) : Promise.resolve([]),
  ]);

  const empById = new Map(emps.map((e) => [e.id, { name: e.name, title: e.title, avatarUrl: e.avatarUrl }]));
  const agentById = new Map(ags.map((a) => [a.id, { name: a.name, status: a.status }]));

  return apiOk({
    range,
    nodes: rows.map((r) => ({
      id: r.id,
      title: r.title,
      status: r.status,
      reviewStatus: r.reviewStatus,
      reviewRounds: r.reviewRounds,
      parentTaskId: r.parentTaskId,
      owner: r.ownerEmployeeId ? empById.get(r.ownerEmployeeId) ?? null : null,
      assignee: r.assigneeAgentId ? agentById.get(r.assigneeAgentId) ?? null : null,
      createdAt: r.createdAt,
    })),
    edges: rows
      .filter((r) => r.parentTaskId)
      .map((r) => ({ id: `e-${r.parentTaskId}-${r.id}`, source: r.parentTaskId!, target: r.id })),
  });
}
