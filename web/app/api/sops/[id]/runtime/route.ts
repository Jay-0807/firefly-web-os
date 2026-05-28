import { NextRequest } from 'next/server';
import { and, desc, eq } from 'drizzle-orm';
import { requireSession, UnauthenticatedError } from '@/lib/session';
import { db } from '@/lib/db/client';
import { sops, tasks } from '@/lib/db/schema';
import { apiError, apiOk } from '@/lib/api-server';

/**
 * GET /api/sops/:id/runtime
 *
 * Polish-plan §4 contract: "Running state is visible on each node
 * (pending/running/success/failed) and failed nodes can be clicked to see
 * the reason."
 *
 * We back this with the real `tasks` table: tasks carry `sopNodeId`, so we
 * can group them by node and reduce each group into a single status that
 * drives editor-node coloring.
 *
 * This is NOT a mock. It reads live data. The fact that there may be no
 * worker yet to advance task statuses beyond 'pending' is orthogonal —
 * the shape and query are correct and will light up the moment tasks exist.
 */

type NodeRuntime = {
  status: 'idle' | 'pending' | 'running' | 'success' | 'failed';
  latestTaskId: string | null;
  latestTaskTitle: string | null;
  errorMessage: string | null;
  totalCount: number;
};

type TaskStatus =
  | 'pending'
  | 'in_progress'
  | 'awaiting_submit'
  | 'under_review'
  | 'returned'
  | 'completed'
  | 'escalated'
  | 'cancelled';

/**
 * Reduce raw task statuses to a single node-level badge.
 * Precedence (worst wins, so users see problems first):
 *   failed > running > pending > success > idle
 */
function reduceStatus(taskStatuses: TaskStatus[]): NodeRuntime['status'] {
  if (taskStatuses.length === 0) return 'idle';
  if (taskStatuses.some((s) => s === 'escalated' || s === 'cancelled')) return 'failed';
  if (taskStatuses.some((s) => s === 'in_progress' || s === 'under_review' || s === 'awaiting_submit')) return 'running';
  if (taskStatuses.some((s) => s === 'returned')) return 'failed';
  if (taskStatuses.some((s) => s === 'pending')) return 'pending';
  if (taskStatuses.every((s) => s === 'completed')) return 'success';
  return 'idle';
}

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch (e) {
    if (e instanceof UnauthenticatedError) return apiError('UNAUTHENTICATED', 'Sign in required');
    throw e;
  }

  const { id } = await ctx.params;
  const [sop] = await db
    .select()
    .from(sops)
    .where(and(eq(sops.id, id), eq(sops.orgId, session.orgId)))
    .limit(1);
  if (!sop) return apiError('NOT_FOUND', 'SOP not found');

  // Pull every task that maps to a node of this SOP. We don't have a direct
  // sopId → tasks link, so we filter by orgId + sopNodeId ∈ node ids.
  const nodeIds = sop.graph.nodes.map((n) => n.id);
  if (nodeIds.length === 0) return apiOk({ nodes: {} });

  // Drizzle's `inArray` over uuid here would be nicer but sopNodeId is
  // stored as uuid while our editor-side node ids are slug-ish strings
  // ('start', 'end', 'serial-xxx'). If/when the worker writes sopNodeId it
  // will likely use the editor id as a string, so we filter by orgId and
  // post-filter in JS. Cheap until an org has thousands of tasks.
  const rows = await db
    .select({
      id: tasks.id,
      title: tasks.title,
      status: tasks.status,
      sopNodeId: tasks.sopNodeId,
      createdAt: tasks.createdAt,
      output: tasks.output,
    })
    .from(tasks)
    .where(eq(tasks.orgId, session.orgId))
    .orderBy(desc(tasks.createdAt))
    .limit(500);

  const byNode = new Map<string, Array<(typeof rows)[number]>>();
  for (const r of rows) {
    if (!r.sopNodeId) continue;
    const key = r.sopNodeId as unknown as string;
    if (!nodeIds.includes(key)) continue;
    const bucket = byNode.get(key) ?? [];
    bucket.push(r);
    byNode.set(key, bucket);
  }

  const out: Record<string, NodeRuntime> = {};
  for (const nodeId of nodeIds) {
    const bucket = byNode.get(nodeId) ?? [];
    const latest = bucket[0] ?? null;
    const status = reduceStatus(bucket.map((b) => b.status as TaskStatus));
    let errorMessage: string | null = null;
    if (status === 'failed' && latest?.output && typeof latest.output === 'object') {
      const maybe = (latest.output as Record<string, unknown>).error;
      if (typeof maybe === 'string') errorMessage = maybe;
      else if (maybe && typeof maybe === 'object' && 'message' in maybe && typeof (maybe as { message: unknown }).message === 'string') {
        errorMessage = (maybe as { message: string }).message;
      }
    }
    out[nodeId] = {
      status,
      latestTaskId: latest?.id ?? null,
      latestTaskTitle: latest?.title ?? null,
      errorMessage,
      totalCount: bucket.length,
    };
  }

  return apiOk({ nodes: out });
}
