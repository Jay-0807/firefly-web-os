import type { SopGraph } from '@/lib/db/schema/workflow';

/**
 * DAG structural validation — shared by the frontend editor and the backend
 * publish route. Contract: polish-plan §4 requires cycle detection + start/end
 * reachability + no-islands before publish is allowed.
 *
 * These are pure functions with no React / server-only deps so they can run
 * in both environments.
 */

export type DagValidationIssue = {
  code:
    | 'missing_start'
    | 'missing_end'
    | 'multiple_start'
    | 'multiple_end'
    | 'no_edges'
    | 'cycle'
    | 'unreachable_from_start'
    | 'cannot_reach_end'
    | 'island';
  message: string;
  /** Node ids implicated by the issue, if any. Empty means structural/global. */
  nodeIds: string[];
};

export type DagValidationResult = {
  ok: boolean;
  issues: DagValidationIssue[];
};

type GraphLike = Pick<SopGraph, 'nodes' | 'edges'>;

function adjacency(graph: GraphLike) {
  const out = new Map<string, string[]>();
  const incoming = new Map<string, string[]>();
  for (const n of graph.nodes) {
    out.set(n.id, []);
    incoming.set(n.id, []);
  }
  for (const e of graph.edges) {
    out.get(e.source)?.push(e.target);
    incoming.get(e.target)?.push(e.source);
  }
  return { out, incoming };
}

/**
 * Would adding an edge source -> target introduce a cycle?
 *
 * Frontend uses this inside onConnect to reject the edge instantly —
 * cheaper than accepting, running full validation, and rolling back.
 */
export function wouldCreateCycle(
  graph: GraphLike,
  source: string,
  target: string
): boolean {
  if (source === target) return true; // self-loop
  const { out } = adjacency(graph);
  // If there's already a path target -> ... -> source, adding source -> target
  // closes the cycle. DFS from target looking for source.
  const visited = new Set<string>();
  const stack = [target];
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === source) return true;
    if (visited.has(cur)) continue;
    visited.add(cur);
    const nexts = out.get(cur) ?? [];
    for (const n of nexts) stack.push(n);
  }
  return false;
}

/**
 * Detect cycles in the existing graph via DFS. Returns the set of node ids
 * participating in any cycle (may include nodes on multiple cycles).
 */
function findCycleNodes(graph: GraphLike): string[] {
  const { out } = adjacency(graph);
  const WHITE = 0;
  const GRAY = 1;
  const BLACK = 2;
  const color = new Map<string, number>();
  for (const n of graph.nodes) color.set(n.id, WHITE);

  const cycleNodes = new Set<string>();

  function dfs(start: string) {
    const path: string[] = [];
    const iter: Array<{ id: string; i: number }> = [{ id: start, i: 0 }];
    color.set(start, GRAY);
    path.push(start);
    while (iter.length) {
      const top = iter[iter.length - 1];
      const children = out.get(top.id) ?? [];
      if (top.i >= children.length) {
        color.set(top.id, BLACK);
        iter.pop();
        path.pop();
        continue;
      }
      const child = children[top.i++];
      const c = color.get(child) ?? WHITE;
      if (c === GRAY) {
        // cycle found — mark path from `child` onwards
        const idx = path.indexOf(child);
        if (idx >= 0) for (let i = idx; i < path.length; i++) cycleNodes.add(path[i]);
        cycleNodes.add(child);
      } else if (c === WHITE) {
        color.set(child, GRAY);
        path.push(child);
        iter.push({ id: child, i: 0 });
      }
    }
  }

  for (const n of graph.nodes) {
    if ((color.get(n.id) ?? WHITE) === WHITE) {
      dfs(n.id);
    }
  }
  return Array.from(cycleNodes);
}

function bfsReachable(graph: GraphLike, startId: string, reverse = false): Set<string> {
  const { out, incoming } = adjacency(graph);
  const seen = new Set<string>();
  const q = [startId];
  while (q.length) {
    const cur = q.shift()!;
    if (seen.has(cur)) continue;
    seen.add(cur);
    const nexts = (reverse ? incoming : out).get(cur) ?? [];
    for (const n of nexts) q.push(n);
  }
  return seen;
}

/**
 * Full publish-gate validation. Contract (polish-plan §4):
 * - exactly one start, exactly one end
 * - at least one edge
 * - no cycles (DAG)
 * - every non-start node reachable from start
 * - every non-end node can reach end
 * - no isolated nodes (islands)
 */
export function validateDag(graph: GraphLike): DagValidationResult {
  const issues: DagValidationIssue[] = [];
  const starts = graph.nodes.filter((n) => n.type === 'start');
  const ends = graph.nodes.filter((n) => n.type === 'end');

  if (starts.length === 0) {
    issues.push({ code: 'missing_start', message: 'Graph has no start node', nodeIds: [] });
  } else if (starts.length > 1) {
    issues.push({
      code: 'multiple_start',
      message: `Graph has ${starts.length} start nodes — exactly one is required`,
      nodeIds: starts.map((n) => n.id),
    });
  }
  if (ends.length === 0) {
    issues.push({ code: 'missing_end', message: 'Graph has no end node', nodeIds: [] });
  } else if (ends.length > 1) {
    issues.push({
      code: 'multiple_end',
      message: `Graph has ${ends.length} end nodes — exactly one is required`,
      nodeIds: ends.map((n) => n.id),
    });
  }

  if (graph.edges.length === 0 && graph.nodes.length > 1) {
    issues.push({
      code: 'no_edges',
      message: 'Graph has no edges — start and end must be connected',
      nodeIds: [],
    });
  }

  const cycleNodes = findCycleNodes(graph);
  if (cycleNodes.length > 0) {
    issues.push({
      code: 'cycle',
      message: `Cycle detected through ${cycleNodes.length} node(s) — SOPs must be acyclic`,
      nodeIds: cycleNodes,
    });
  }

  if (starts.length === 1 && ends.length === 1) {
    const startId = starts[0].id;
    const endId = ends[0].id;

    const reachableFromStart = bfsReachable(graph, startId);
    const canReachEnd = bfsReachable(graph, endId, true);

    const unreachable = graph.nodes
      .filter((n) => n.id !== startId && !reachableFromStart.has(n.id))
      .map((n) => n.id);
    const deadEnds = graph.nodes
      .filter((n) => n.id !== endId && !canReachEnd.has(n.id))
      .map((n) => n.id);

    if (unreachable.length > 0) {
      issues.push({
        code: 'unreachable_from_start',
        message: `${unreachable.length} node(s) unreachable from start`,
        nodeIds: unreachable,
      });
    }
    if (deadEnds.length > 0) {
      issues.push({
        code: 'cannot_reach_end',
        message: `${deadEnds.length} node(s) cannot reach end`,
        nodeIds: deadEnds,
      });
    }

    // Island = node both unreachable AND cannot reach end. This is the
    // disconnected-component case. Report separately because UX calls for
    // highlighting them differently.
    const islands = graph.nodes
      .filter(
        (n) =>
          n.id !== startId &&
          n.id !== endId &&
          !reachableFromStart.has(n.id) &&
          !canReachEnd.has(n.id)
      )
      .map((n) => n.id);
    if (islands.length > 0) {
      issues.push({
        code: 'island',
        message: `${islands.length} orphan node(s) — not connected to start or end`,
        nodeIds: islands,
      });
    }
  }

  return { ok: issues.length === 0, issues };
}

/** Human-friendly summary of all issues for a toast. */
export function summarizeIssues(issues: DagValidationIssue[]): string {
  if (issues.length === 0) return '';
  return issues.map((i) => i.message).join(' · ');
}
