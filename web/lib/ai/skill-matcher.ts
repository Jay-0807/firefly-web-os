import 'server-only';
import { generateObject } from 'ai';
import { z } from 'zod';
import { aiModel } from './gateway';

/**
 * LLM-based skill matcher (semantic, NOT string-matching).
 *
 * Contract: api.md §5.3 — POST /api/agents/match-skills.
 *
 * Why semantic-only:
 *   The user's product requirement is explicit: "不能按照字符匹配，可能有的
 *   岗位两个名字不是完全一样的但是其实概念是一样的" (no string matching;
 *   different titles can mean the same thing). We give the model both lists
 *   in one shot and let it reason about the mapping. String fallback is
 *   forbidden — if the LLM is unavailable the endpoint returns 500.
 *
 * Why one batch call instead of N per-employee calls:
 *   30 employees × 30 candidate skills fits comfortably in one prompt and
 *   one structured-output response. Per-employee calls would 30x the
 *   latency and cost without improving quality (cross-employee context
 *   helps — e.g. "this is the only sales person, so they need both
 *   outreach and discovery skills, not just one").
 *
 * Model choice:
 *   `google/gemini-2.5-flash` — cheap & fast for this kind of structured
 *   classification work. The prompt is < 4k tokens and the response is
 *   bounded by the schema (max 5 skills × max ~30 employees).
 */

// 2026-04-25: Switched from google/gemini-2.5-flash → anthropic/claude-haiku-4-5
// after verify-skill-init.ts found gemini-flash routinely fails the strict zod
// schema for nested arrays of structured assignments (~7 employees × 5 skill ids
// each). Claude Haiku 4.5 produces well-formed structured output every run we
// tested and is comparably priced. See verify script log for evidence.
const SKILL_MATCHER_MODEL = 'anthropic/claude-haiku-4-5';
const TIMEOUT_MS = 30_000;

export type EmployeeForMatching = {
  id: string;
  name: string;
  title: string;
  role: string;
  departmentName: string | null;
};

export type SkillForMatching = {
  id: string;
  name: string;
  description: string | null;
};

export const SkillAssignmentsSchema = z.object({
  assignments: z.array(
    z.object({
      employeeId: z.string().describe('The employeeId from the input list. Echo verbatim.'),
      employeeName: z.string().describe('The name from the input list. Echo for verification.'),
      employeeTitle: z.string().describe('The title from the input list. Echo for verification.'),
      skillIds: z
        .array(z.string())
        .max(5)
        .describe(
          'IDs of recommended skills from the candidate pool. ≤5 per person. Quality over quantity.'
        ),
      reasoning: z
        .string()
        .max(200)
        .describe(
          'One short sentence explaining WHY these skills fit this person — reference the title semantics.'
        ),
    })
  ),
});

export type SkillAssignments = z.infer<typeof SkillAssignmentsSchema>;

function buildSystemPrompt(): string {
  return [
    'You are a Skills Librarian for an AI-native company. You assign relevant',
    'skills (markdown playbooks) to each employee based on their job title and',
    'department, so their AI agent can perform their job effectively.',
    '',
    'CRITICAL RULES:',
    '1. Match by SEMANTIC role / responsibility, not by string similarity.',
    '   "VP Sales" and "销售总监" and "Sales Director" and "Head of Sales" all',
    '   refer to the same role and should receive the same skills.',
    '   "PM" and "Product Manager" and "产品经理" and "产品负责人" likewise.',
    '   Cross-language and acronym variants must be unified.',
    '2. Pick at most 5 skills per person. Quality over quantity.',
    '   Prefer skills that match their core responsibility (sales-outreach for',
    '   sales people) over generic ones (every CEO does not need every C-suite skill).',
    '3. Some skills are baseline (task-triage, approval-request, daily-briefing,',
    '   handoff-to-human, policy-enforcement) — these are already auto-bound to',
    '   every agent. DO NOT recommend them.',
    '4. If a skill clearly does NOT match any employee in the input, do not',
    '   force-fit it — skip. It is fine to leave a generic "Office Manager"',
    '   role with only baseline skills.',
    '5. **OUTPUT RULE — READ CAREFULLY**: in skillIds[], emit the UUID `id` value',
    '   (the long string after `id=` in the candidate list, e.g.',
    '   `7c1f0b84-2a3d-4e5f-8c91-1234567890ab`). Do **NOT** emit the human-readable',
    '   `name` field (e.g. `sales-outreach`). Names are for your reasoning; ids',
    '   are what we store. Same rule for employeeId — emit the UUID, not the name.',
    '6. Echo employeeName and employeeTitle verbatim from the input so the',
    '   result is verifiable by humans.',
    '7. Reasoning must be ≤200 chars and reference the role semantics — e.g.',
    '   "She is the Sales Director, so she needs outreach + discovery + CS handoff."',
  ].join('\n');
}

function buildUserPrompt(args: {
  employees: EmployeeForMatching[];
  candidatePool: SkillForMatching[];
}): string {
  const { employees, candidatePool } = args;

  const empLines = employees
    .map(
      (e) =>
        `- id=${e.id} | name="${e.name}" | title="${e.title || '(no title)'}" | role="${e.role}" | dept="${e.departmentName ?? '(none)'}"`
    )
    .join('\n');

  const skillLines = candidatePool
    .map((s) => `- id=${s.id} | name="${s.name}" | desc="${s.description ?? '(no description)'}"`)
    .join('\n');

  return [
    'EMPLOYEES (assign skills to each one):',
    empLines,
    '',
    'CANDIDATE SKILLS (pick from these IDs only):',
    skillLines,
    '',
    'For EACH employee, return: employeeId, employeeName, employeeTitle, skillIds (≤5),',
    'and a one-sentence reasoning. Use semantic matching — see system rules.',
    'Skip the 5 baseline skills (task-triage / approval-request / daily-briefing /',
    'handoff-to-human / policy-enforcement) since they are already bound.',
  ].join('\n');
}

export async function matchSkillsForEmployees(args: {
  employees: EmployeeForMatching[];
  candidatePool: SkillForMatching[];
}): Promise<SkillAssignments> {
  const { employees, candidatePool } = args;

  if (employees.length === 0 || candidatePool.length === 0) {
    return { assignments: [] };
  }

  // AbortController for timeout — generateObject inside the AI SDK respects
  // the underlying fetch signal so this terminates the network call cleanly.
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);

  try {
    const { object } = await generateObject({
      model: aiModel(SKILL_MATCHER_MODEL),
      schema: SkillAssignmentsSchema,
      system: buildSystemPrompt(),
      prompt: buildUserPrompt({ employees, candidatePool }),
      abortSignal: ac.signal,
    });

    // Defensive: filter out skill IDs the model hallucinated.
    const validSkillIds = new Set(candidatePool.map((s) => s.id));
    const validEmpIds = new Set(employees.map((e) => e.id));
    const cleaned = object.assignments
      .filter((a) => validEmpIds.has(a.employeeId))
      .map((a) => ({
        ...a,
        skillIds: a.skillIds.filter((sid) => validSkillIds.has(sid)),
      }));

    return { assignments: cleaned };
  } finally {
    clearTimeout(timer);
  }
}

export const SKILL_MATCHER_MODEL_ID = SKILL_MATCHER_MODEL;
export const SKILL_MATCHER_TIMEOUT_MS = TIMEOUT_MS;
