import { z } from 'zod';

/**
 * Pure (no server-only) schema + prompt builders for SOP generation.
 *
 * Lives under lib/sop/ instead of lib/ai/ so it can be imported by Node-side
 * verify scripts without tripping the `server-only` marker that lib/ai/ uses
 * to keep AI Gateway secrets out of the client bundle.
 */

export const SOP_NODE_TYPES = [
  'start',
  'end',
  'serial',
  'parallel',
  'race',
  'review_gate',
  'approval_gate',
] as const;

export const EDGE_LABEL_VOCAB = [
  'notify',
  'review',
  'approve',
  'reject',
  'send result',
  'handoff',
  'escalate',
  'sync',
] as const;

export const SopGenerationNodeSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.enum(SOP_NODE_TYPES),
  position: z.object({ x: z.number(), y: z.number() }),
  data: z.object({
    label: z.string().min(1).max(80),
    assignedAgentIds: z.array(z.string()).max(8).optional(),
    description: z.string().max(280).optional(),
  }),
});

export const SopGenerationEdgeSchema = z.object({
  id: z.string().min(1).max(64),
  source: z.string().min(1),
  target: z.string().min(1),
  label: z.string().max(40).optional(),
});

export const SopGraphSchema = z.object({
  nodes: z.array(SopGenerationNodeSchema).min(2).max(40),
  edges: z.array(SopGenerationEdgeSchema).min(1).max(80),
});

export type GeneratedSopGraph = z.infer<typeof SopGraphSchema>;

export type OrgContextSummary = {
  employees: Array<{
    id: string;
    name: string;
    title: string | null;
    role: string;
    departmentName: string | null;
  }>;
  agents: Array<{
    id: string;
    name: string;
    ownerEmployeeId: string;
    ownerName: string;
    status: string;
  }>;
};

export function buildSopGenerationSystemPrompt(): string {
  return [
    `You design SOPs (Standard Operating Procedures) for an organization.`,
    `Your output is a directed acyclic graph (DAG) of work nodes connected by directed edges.`,
    ``,
    `# Node types (use exact strings)`,
    `- start: exactly ONE per graph. id MUST be "start". No incoming edges.`,
    `- end: exactly ONE per graph. id MUST be "end". No outgoing edges.`,
    `- serial: a single step done by one or more agents.`,
    `- parallel: a fan-out — its outgoing edges run at the same time.`,
    `- race: a fan-out — first one to finish wins.`,
    `- review_gate: an agent (or human) reviews the upstream output before passing.`,
    `- approval_gate: a human must explicitly approve.`,
    ``,
    `# Edge labels`,
    `Edges represent the *behavior* between steps. Pick from this vocabulary or omit:`,
    EDGE_LABEL_VOCAB.map((v) => `  - "${v}"`).join('\n'),
    ``,
    `# Hard rules`,
    `1. Exactly one start node and one end node. Every other node must be reachable from start AND able to reach end.`,
    `2. NO CYCLES. The graph is a DAG.`,
    `3. assignedAgentIds MUST be drawn from the agent ids supplied to you. Do not invent ids. Empty list is OK if no good match.`,
    `4. Position nodes with a vertical layout: start at y=0, increasing y for downstream. Spread x to avoid overlap.`,
    `5. Node labels are concrete actions ("Contact customer", "Approve contract"). Keep <= 60 chars.`,
    `6. Aim for 4-12 nodes for clarity. Don't pad.`,
  ].join('\n');
}

export function buildSopGenerationUserPrompt(args: {
  name: string;
  description: string;
  org: OrgContextSummary;
  retryHint?: string | null;
}): string {
  const { name, description, org, retryHint } = args;
  const lines: string[] = [];
  lines.push(`# SOP request`);
  lines.push(`Name: ${name}`);
  lines.push(`Description:`);
  lines.push(description);
  lines.push('');
  lines.push(`# Available employees (id · name · title · role · dept)`);
  if (org.employees.length === 0) {
    lines.push(`(none)`);
  } else {
    for (const e of org.employees.slice(0, 80)) {
      lines.push(
        `- ${e.id} · ${e.name} · ${e.title ?? '(no title)'} · ${e.role} · ${e.departmentName ?? '(no dept)'}`
      );
    }
  }
  lines.push('');
  lines.push(`# Available agents (id · name · owner · status)`);
  if (org.agents.length === 0) {
    lines.push(`(none — return assignedAgentIds = [] for every node)`);
  } else {
    for (const a of org.agents.slice(0, 80)) {
      lines.push(`- ${a.id} · ${a.name} · ${a.ownerName} · ${a.status}`);
    }
  }
  lines.push('');
  if (retryHint) {
    lines.push(`# Previous attempt failed validation`);
    lines.push(retryHint);
    lines.push(`Fix these issues. Output a complete corrected graph.`);
  } else {
    lines.push(
      `Output the SopGraph that best satisfies this request. Use real agent ids from the list above.`
    );
  }
  return lines.join('\n');
}
