import { NextRequest } from 'next/server';
import { and, eq, inArray } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { tasks, sops, agents, employees } from '@/lib/db/schema';
import type { SopGraph } from '@/lib/db/schema/workflow';
import { apiError, apiOk } from '@/lib/api-server';

/**
 * GET /api/tasks/:id/handoff-suggestion
 *
 * HITL point 11 (W7a, MVP — see ideation §6 "W7 拆分" + api.md §6.4).
 *
 * Returns the downstream SOP nodes (and their assigned agents/owners) so the
 * reviewer can decide who picks up the work next. The reviewer triggers this
 * before clicking Approve; the actual handoff goes through POST /handoff.
 *
 * Returns { suggestion: null } when:
 *   - the task has no sopNodeId (free-form work, not part of any SOP)
 *   - we cannot find a published SOP containing that node
 *   - every outgoing edge points at an `end` node (the SOP is finished)
 *
 * If a downstream node has no assignedAgentIds, it is still returned with an
 * empty `assignedAgents` array so the UI can prompt the reviewer to wire one
 * up in the SOP editor.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  const { id } = await ctx.params;

  const [task] = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.id, id), eq(tasks.orgId, session.orgId)))
    .limit(1);
  if (!task) return apiError('NOT_FOUND', 'Task not found');

  // Permission: task owner or any reviewer (manager+) — same gate as POST /review.
  const isOwner = task.ownerEmployeeId === session.employeeId;
  const isReviewer = ['owner', 'admin', 'manager'].includes(session.role);
  if (!isOwner && !isReviewer) {
    return apiError('FORBIDDEN', 'Not allowed to view handoff suggestion');
  }

  if (!task.sopNodeId) {
    return apiOk({ suggestion: null });
  }

  // Find the published SOP containing this node. Org-level published SOPs are
  // few (single-digit in MVP), so a JS-side find is fine — avoids drizzle's
  // jsonb path operator quirks.
  const publishedSops = await db
    .select()
    .from(sops)
    .where(and(eq(sops.orgId, session.orgId), eq(sops.status, 'published')));

  let owningSop: typeof publishedSops[number] | null = null;
  let currentNode: SopGraph['nodes'][number] | null = null;
  for (const sop of publishedSops) {
    const node = sop.graph.nodes.find((n) => n.id === task.sopNodeId);
    if (node) {
      owningSop = sop;
      currentNode = node;
      break;
    }
  }
  if (!owningSop || !currentNode) {
    return apiOk({ suggestion: null });
  }

  const downstreamNodeIds = owningSop.graph.edges
    .filter((e) => e.source === currentNode!.id)
    .map((e) => e.target);

  const downstreamNodes = downstreamNodeIds
    .map((nid) => owningSop!.graph.nodes.find((n) => n.id === nid))
    .filter((n): n is NonNullable<typeof n> => Boolean(n))
    .filter((n) => n.type !== 'end' && n.type !== 'start'); // drop terminals

  if (downstreamNodes.length === 0) {
    return apiOk({ suggestion: null });
  }

  // Hydrate assigned agents → owner employee for each node. Collect all agentIds
  // across all downstream nodes in one pass to do a single batched fetch.
  const allAgentIds = Array.from(
    new Set(
      downstreamNodes.flatMap((n) => (n.data.assignedAgentIds ?? []) as string[])
    )
  );

  type AgentWithOwner = {
    agentId: string;
    agentName: string;
    ownerEmployeeId: string;
    ownerName: string;
    ownerEmail: string;
  };
  let agentMap = new Map<string, AgentWithOwner>();
  if (allAgentIds.length > 0) {
    const rows = await db
      .select({
        agentId: agents.id,
        agentName: agents.name,
        ownerEmployeeId: agents.ownerEmployeeId,
        ownerName: employees.name,
        ownerEmail: employees.email,
      })
      .from(agents)
      .innerJoin(employees, eq(agents.ownerEmployeeId, employees.id))
      .where(and(inArray(agents.id, allAgentIds), eq(agents.orgId, session.orgId)));
    agentMap = new Map(rows.map((r) => [r.agentId, r]));
  }

  const downstreamPayload = downstreamNodes.map((n) => {
    const ids = (n.data.assignedAgentIds ?? []) as string[];
    return {
      nodeId: n.id,
      label: n.data.label,
      type: n.type,
      assignedAgents: ids
        .map((aid) => agentMap.get(aid))
        .filter((a): a is AgentWithOwner => Boolean(a)),
    };
  });

  return apiOk({
    suggestion: {
      upstream: {
        taskId: task.id,
        title: task.title,
        output: task.output,
      },
      downstreamNodes: downstreamPayload,
    },
  });
}
