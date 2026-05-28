import 'server-only';
import { generateObject } from 'ai';
import { aiModel, DEFAULT_AGENT_MODEL } from './gateway';
import { validateDag, summarizeIssues } from '@/lib/sop/dag-validation';
import {
  SopGraphSchema,
  buildSopGenerationSystemPrompt,
  buildSopGenerationUserPrompt,
  type GeneratedSopGraph,
  type OrgContextSummary,
} from '@/lib/sop/generation-schema';
import type { SopGraph, SopNodeType } from '@/lib/db/schema/workflow';

/**
 * AI SOP graph generator (single-agent path).
 *
 * Contract: api.md §8.5 — `POST /api/sops/generate-from-prompt`.
 * Output graph passes `validateDag` (start/end cardinality, no cycles,
 * reachability, no islands). On the first attempt being structurally invalid
 * we feed the issue list back into the model for a single retry.
 *
 * The model sees real org context (active employees + active agents) so the
 * `assignedAgentIds` it produces are real ids that the editor can resolve.
 *
 * The pure schema + prompt builders live in lib/sop/generation-schema.ts so
 * the verify script can re-use them without tripping `server-only`.
 */

export {
  SopGraphSchema,
  buildSopGenerationSystemPrompt,
  buildSopGenerationUserPrompt,
  type GeneratedSopGraph,
  type OrgContextSummary,
};

export type GenerateSopArgs = {
  name: string;
  description: string;
  imageDataUrl?: string | null;
  org: OrgContextSummary;
};

export type GenerateSopResult = {
  graph: SopGraph;
  warnings: string[];
};

export async function generateSop(args: GenerateSopArgs): Promise<GenerateSopResult> {
  const { name, description, imageDataUrl, org } = args;
  const validAgentIds = new Set(org.agents.map((a) => a.id));

  async function attempt(retryHint: string | null): Promise<GeneratedSopGraph> {
    const system = buildSopGenerationSystemPrompt();
    const userText = buildSopGenerationUserPrompt({ name, description, org, retryHint });

    if (imageDataUrl) {
      const { object } = await generateObject({
        model: aiModel(DEFAULT_AGENT_MODEL),
        schema: SopGraphSchema,
        system,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image', image: imageDataUrl },
              { type: 'text', text: userText },
            ],
          },
        ],
      });
      return object;
    }

    const { object } = await generateObject({
      model: aiModel(DEFAULT_AGENT_MODEL),
      schema: SopGraphSchema,
      system,
      prompt: userText,
    });
    return object;
  }

  let candidate = await attempt(null);
  let v = validateDag(candidate as unknown as SopGraph);

  if (!v.ok) {
    const hint = summarizeIssues(v.issues);
    candidate = await attempt(hint);
    v = validateDag(candidate as unknown as SopGraph);
    if (!v.ok) {
      const err = new Error(`SOP generation failed validation after retry: ${summarizeIssues(v.issues)}`);
      (err as Error & { issues?: unknown }).issues = v.issues;
      throw err;
    }
  }

  const warnings: string[] = [];
  let strippedAny = false;
  const cleanedNodes = candidate.nodes.map((n) => {
    if (!n.data.assignedAgentIds || n.data.assignedAgentIds.length === 0) return n;
    const real = n.data.assignedAgentIds.filter((id) => validAgentIds.has(id));
    if (real.length !== n.data.assignedAgentIds.length) {
      strippedAny = true;
    }
    return { ...n, data: { ...n.data, assignedAgentIds: real } };
  });
  if (strippedAny) {
    warnings.push('Some agent ids referenced by the AI were not active in this org and were dropped.');
  }

  const graph: SopGraph = {
    nodes: cleanedNodes.map((n) => ({
      id: n.id,
      type: n.type as SopNodeType,
      position: n.position,
      data: {
        label: n.data.label,
        assignedAgentIds:
          n.data.assignedAgentIds && n.data.assignedAgentIds.length > 0 ? n.data.assignedAgentIds : undefined,
      },
    })),
    edges: candidate.edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      label: e.label,
    })),
  };

  return { graph, warnings };
}
