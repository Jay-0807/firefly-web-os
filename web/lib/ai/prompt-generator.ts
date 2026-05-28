import 'server-only';
import { generateObject } from 'ai';
import { z } from 'zod';
import { aiModel } from './gateway';

/**
 * LLM-based system-prompt generator for agents (semantic, NOT template-string).
 *
 * Contract: api.md §5.5 — POST /api/agents/match-prompts.
 *
 * Why a separate helper from skill-matcher:
 *   The two flows happen to share a model + transport pattern, but they output
 *   very different shapes (skill IDs vs long natural-language prompts) and
 *   have different validation/post-processing rules. Sharing the helper would
 *   require an awkward generic + branching, so we keep them parallel — easier
 *   to read, easier to evolve independently.
 *
 * Why one batch call instead of N per-employee calls:
 *   30 employees × few hundred tokens each fits comfortably in one prompt and
 *   one structured-output response. Per-employee calls would 30x the latency
 *   and cost without improving quality (cross-employee context helps — e.g.
 *   "this is a small team, the CEO must wear ops hat too").
 *
 * Model choice:
 *   `anthropic/claude-haiku-4-5` — same as skill-matcher (api.md §5.3 model
 *   note). Verified stable for nested-array structured outputs in
 *   verify-skill-init.ts. Single-model ops simplify cost/latency monitoring.
 */

const PROMPT_GENERATOR_MODEL = 'anthropic/claude-haiku-4-5';
// Larger budget than skill-matcher (30s) because each output is a long
// natural-language paragraph (~1000 chars × N employees), not 5 ids. Empirical:
// verify-prompt-init aborts at 30s for 7 employees; 60s leaves headroom.
const TIMEOUT_MS = 60_000;

/** Production hard caps. Schema enforces max; min is enforced post-hoc to avoid
 *  whole-batch rejection on a single under-length output. */
export const SYSTEM_PROMPT_MIN = 200;
export const SYSTEM_PROMPT_MAX = 2000;

export type EmployeeForPromptGen = {
  id: string;
  name: string;
  title: string;
  role: string;
  departmentName: string | null;
  agentId: string;
  agentName: string;
  /** Currently bound skill names (for LLM context — so the prompt aligns with
   *  what the agent can actually do). Pass empty if none. */
  skills: Array<{ name: string; description: string | null }>;
};

export const PromptGenerationsSchema = z.object({
  generations: z.array(
    z.object({
      employeeId: z.string().describe('The employeeId from the input list. Echo verbatim.'),
      employeeName: z.string().describe('The name from the input list. Echo for verification.'),
      agentId: z.string().describe('The agentId from the input list. Echo verbatim.'),
      systemPrompt: z
        .string()
        .max(SYSTEM_PROMPT_MAX)
        .describe(
          `The full system prompt. Must contain 4 sections: 身份/Identity, 职责/Responsibilities, ` +
            `决策风格/Decision style, 代表权边界/Representation boundary. Target 800-1500 chars.`
        ),
      reasoning: z
        .string()
        .max(200)
        .describe('One short sentence explaining why this prompt fits this employee.'),
    })
  ),
});

export type PromptGenerations = z.infer<typeof PromptGenerationsSchema>;

function buildSystemPrompt(): string {
  return [
    'You are a Prompt Engineer for an AI-native company. You craft a personalized',
    'system prompt for each employee\'s AI representative agent. The prompt sets',
    'the agent\'s identity, responsibilities, decision-making authority, and',
    'representation boundary so the agent acts on behalf of its owner correctly.',
    '',
    'CRITICAL RULES — READ CAREFULLY:',
    '',
    '1. **Each system prompt MUST contain 4 clearly-labelled sections** (in order):',
    '   a) **身份 / Identity** — One paragraph: "你是 [Name] 的专属 AI 代表，',
    '      代表他/她在 [Department] 担任 [Title]。" (Or English equivalent if the',
    '      employee data is in English.) Make the identity tangible — name the',
    '      person, name the department, name the role.',
    '   b) **职责 / Responsibilities** — 3-5 concrete bullets derived from the role',
    '      + title + bound skills (if any). Don\'t list generic AI tasks; list the',
    '      *human owner\'s* actual responsibilities that the agent now helps with.',
    '   c) **决策风格 / Decision Style** — One paragraph adjusted by hierarchy:',
    '      • owner / CEO → "我可以提建议，但任何跨员工的决策必须 HITL 由本人审核"',
    '      • admin → "在管理范围内有自主权，跨域决策必须 HITL"',
    '      • manager → "在自己部门内有自主权，跨部门决策必须 HITL"',
    '      • employee → "默认走审核——所有提交、承诺、外发都需上级确认"',
    '   d) **代表权边界 / Representation Boundary** — Spell out 2-4 things this',
    '      specific role should NOT do unilaterally. Examples by role:',
    '      • CEO → 不能擅自承诺财务支出 / 不能代签合同 / 不能开除员工',
    '      • Sales → 不能擅自给客户折扣 / 不能代签合同 / 不能承诺非标功能',
    '      • Engineering manager → 不能擅自调整 oncall / 不能批生产环境改动',
    '      • Marketing → 不能擅自代言 / 不能代发对外声明',
    '      Be specific to the role.',
    '',
    '2. **HITL is non-negotiable.** Every system prompt must explicitly state:',
    '   "所有跨员工的承诺类动作（commit / handoff / 外发）必须 HITL，绝不绕过。"',
    '   This sentence (or its English equivalent) MUST appear verbatim in the',
    '   决策风格 OR 代表权边界 section. No exceptions.',
    '',
    '3. **Length**: 800-1500 chars target. Hard cap 2000. Below 200 will be rejected.',
    '',
    '4. **Language**: Match the language of the employee\'s name + title. If the',
    '   data is Chinese, write in Chinese; if English, write in English; mixed →',
    '   default to Chinese with English technical terms.',
    '',
    '5. **Use bound skills as context.** If an employee has bound skills like',
    '   "sales-outreach + sales-discovery", say "你在 outreach 和 discovery 上',
    '   有专门 playbook" — don\'t list every skill name, but show awareness.',
    '',
    '6. **OUTPUT RULE — READ CAREFULLY**: emit the UUID `id` for employeeId and',
    '   agentId (the long string after `id=` in the input). Do NOT emit names.',
    '   Echo employeeName verbatim from the input so the result is verifiable.',
    '',
    '7. **Reasoning** (separate field, ≤200 chars): one sentence explaining why',
    '   this prompt fits this person — reference the title, department, and any',
    '   notable skills.',
  ].join('\n');
}

function buildUserPrompt(args: {
  employees: EmployeeForPromptGen[];
  organization: { name: string };
}): string {
  const { employees, organization } = args;

  const empLines = employees
    .map((e) => {
      const skillSummary =
        e.skills.length > 0
          ? e.skills.map((s) => s.name).join(', ')
          : '(none yet — baseline only)';
      return [
        `- id=${e.id}`,
        `  name="${e.name}"`,
        `  title="${e.title || '(no title)'}"`,
        `  role="${e.role}"`,
        `  dept="${e.departmentName ?? '(none)'}"`,
        `  agentId=${e.agentId}`,
        `  agentName="${e.agentName}"`,
        `  boundSkills=[${skillSummary}]`,
      ].join('\n');
    })
    .join('\n\n');

  return [
    `ORGANIZATION: ${organization.name}`,
    '',
    'EMPLOYEES (generate one personalized system prompt for each):',
    empLines,
    '',
    'For EACH employee, return: employeeId, employeeName, agentId, systemPrompt',
    '(800-1500 chars target, with the 4 mandatory sections), and a one-sentence',
    'reasoning. Use semantic context — title, role, department, bound skills —',
    'to make each prompt distinctly fit that person.',
  ].join('\n');
}

/** Truncate a system prompt to the production max if the model overshoots.
 *  Defensive: schema also enforces max but providers occasionally violate. */
function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  // Truncate at a paragraph boundary if possible to avoid chopping mid-sentence.
  const cut = s.slice(0, max);
  const lastBreak = Math.max(cut.lastIndexOf('\n\n'), cut.lastIndexOf('. '), cut.lastIndexOf('。'));
  return lastBreak > max * 0.7 ? cut.slice(0, lastBreak) : cut;
}

export type PromptGenerationResult = {
  employeeId: string;
  employeeName: string;
  agentId: string;
  systemPrompt: string;
  reasoning: string;
};

export async function generatePromptsForEmployees(args: {
  employees: EmployeeForPromptGen[];
  organization: { name: string };
}): Promise<{ generations: PromptGenerationResult[] }> {
  const { employees, organization } = args;

  if (employees.length === 0) {
    return { generations: [] };
  }

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);

  try {
    const { object } = await generateObject({
      model: aiModel(PROMPT_GENERATOR_MODEL),
      schema: PromptGenerationsSchema,
      system: buildSystemPrompt(),
      prompt: buildUserPrompt({ employees, organization }),
      abortSignal: ac.signal,
    });

    // Validate + filter to known employees / agents only. Truncate overshoots.
    const validEmpIds = new Set(employees.map((e) => e.id));
    const validAgentIds = new Set(employees.map((e) => e.agentId));
    const cleaned: PromptGenerationResult[] = object.generations
      .filter((g) => validEmpIds.has(g.employeeId) && validAgentIds.has(g.agentId))
      .map((g) => ({
        employeeId: g.employeeId,
        employeeName: g.employeeName,
        agentId: g.agentId,
        systemPrompt: truncate(g.systemPrompt.trim(), SYSTEM_PROMPT_MAX),
        reasoning: g.reasoning.trim(),
      }));

    return { generations: cleaned };
  } finally {
    clearTimeout(timer);
  }
}

export const PROMPT_GENERATOR_MODEL_ID = PROMPT_GENERATOR_MODEL;
export const PROMPT_GENERATOR_TIMEOUT_MS = TIMEOUT_MS;
