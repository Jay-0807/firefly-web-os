/**
 * verify-prompt-init.ts — manual smoke test for the auto-init system prompts
 * pipeline. Sister of verify-skill-init.ts.
 *
 * Usage (from web/ dir):
 *   pnpm tsx scripts/verify-prompt-init.ts
 *
 * What it does (read-only — does NOT write to agents.system_prompt):
 *   1. Picks the first organization with at least 1 employee + agent.
 *   2. Loads employees + agents + bound skills + dept (the way the route does).
 *   3. Calls generateObject with the same prompt + schema as the production
 *      lib/ai/prompt-generator.ts (we re-implement inline because the helper
 *      uses `import 'server-only'`).
 *   4. Asserts:
 *      - every employee has a generation
 *      - every systemPrompt length is in [200, 2000]
 *      - every reasoning is non-empty
 *      - every systemPrompt contains the 4 mandatory section markers
 *        (identity / responsibilities / decision style / boundary keywords)
 *      - HITL is referenced (commit / handoff / 跨员工 / approval)
 *   5. Prints CEO's prompt (or first employee's) excerpt for human eyeball.
 *
 * Skips gracefully (exit 0) when DATABASE_URL or AI_GATEWAY_API_KEY is missing.
 *
 * On Windows, an "Assertion failed" banner from libuv may appear AFTER the
 * PASS line during interpreter shutdown. Rely on "PASS" not the exit code.
 */

import 'dotenv/config';
import { eq, and, inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import { generateObject } from 'ai';
import { z } from 'zod';
import * as schema from '../lib/db/schema';

const {
  organizations,
  employees,
  agents,
  agentSkills,
  skills,
  departments,
  departmentMembers,
} = schema;

// Mirror lib/ai/prompt-generator.ts. Update both together if changed.
const PROMPT_GENERATOR_MODEL = 'anthropic/claude-haiku-4-5';
const TIMEOUT_MS = 90_000; // verify gives the LLM more headroom than production (60s).
const SYSTEM_PROMPT_MIN = 200;
const SYSTEM_PROMPT_MAX = 2000;

if (!process.env.DATABASE_URL) {
  console.log('[verify-prompt-init] DATABASE_URL not set — skipping.');
  process.exit(0);
}
if (!process.env.AI_GATEWAY_API_KEY) {
  console.log('[verify-prompt-init] AI_GATEWAY_API_KEY not set — skipping (LLM disabled).');
  process.exit(0);
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool, { schema });

const PromptGenerationsSchema = z.object({
  generations: z.array(
    z.object({
      employeeId: z.string(),
      employeeName: z.string(),
      agentId: z.string(),
      systemPrompt: z.string().max(SYSTEM_PROMPT_MAX),
      reasoning: z.string().max(200),
    })
  ),
});

function buildSystemPromptInline(): string {
  // Kept in sync with lib/ai/prompt-generator.ts buildSystemPrompt(). If you
  // change the production prompt, update this too — verify becomes meaningless
  // if it tests a different prompt than what ships.
  return [
    'You are a Prompt Engineer for an AI-native company. You craft a personalized',
    "system prompt for each employee's AI representative agent. The prompt sets",
    "the agent's identity, responsibilities, decision-making authority, and",
    'representation boundary so the agent acts on behalf of its owner correctly.',
    '',
    'CRITICAL RULES — READ CAREFULLY:',
    '',
    '1. **Each system prompt MUST contain 4 clearly-labelled sections** (in order):',
    '   a) **身份 / Identity** — One paragraph: "你是 [Name] 的专属 AI 代表，',
    '      代表他/她在 [Department] 担任 [Title]。"',
    '   b) **职责 / Responsibilities** — 3-5 concrete bullets.',
    '   c) **决策风格 / Decision Style** — One paragraph adjusted by hierarchy.',
    '   d) **代表权边界 / Representation Boundary** — Spell out 2-4 things this',
    '      role should NOT do unilaterally.',
    '',
    '2. **HITL is non-negotiable.** Every system prompt must explicitly state:',
    '   "所有跨员工的承诺类动作（commit / handoff / 外发）必须 HITL，绝不绕过。"',
    '',
    '3. **Length**: 800-1500 chars target. Hard cap 2000. Below 200 will be rejected.',
    '',
    '4. **Language**: Match the language of the employee data.',
    '',
    '5. **Use bound skills as context.**',
    '',
    '6. Echo employeeName / agentId from the input (UUIDs, not names).',
    '',
    '7. Reasoning ≤200 chars referencing title, department, skills.',
  ].join('\n');
}

async function main() {
  // 1. Find first org with at least one active employee
  const orgs = await db.select().from(organizations).limit(20);
  let chosenOrgId: string | null = null;
  let chosenOrgName: string = '';
  for (const o of orgs) {
    const [emp] = await db
      .select()
      .from(employees)
      .where(and(eq(employees.orgId, o.id), eq(employees.status, 'active')))
      .limit(1);
    if (emp) {
      chosenOrgId = o.id;
      chosenOrgName = o.name;
      break;
    }
  }
  if (!chosenOrgId) {
    console.log('[verify-prompt-init] No org with active employees — skipping.');
    process.exit(0);
  }
  console.log(`[verify-prompt-init] Using orgId=${chosenOrgId} name="${chosenOrgName}"`);

  // 2. Load employees + agents + dept names + skills
  const empRows = await db
    .select({
      id: employees.id,
      name: employees.name,
      title: employees.title,
      role: employees.role,
    })
    .from(employees)
    .where(and(eq(employees.orgId, chosenOrgId), eq(employees.status, 'active')));

  if (empRows.length === 0) {
    console.log('[verify-prompt-init] Org has no active employees — skipping.');
    process.exit(0);
  }
  console.log(`[verify-prompt-init] Loaded ${empRows.length} employees.`);

  const memberRows = await db
    .select({
      employeeId: departmentMembers.employeeId,
      departmentName: departments.name,
    })
    .from(departmentMembers)
    .innerJoin(departments, eq(departments.id, departmentMembers.departmentId))
    .where(inArray(departmentMembers.employeeId, empRows.map((e) => e.id)));
  const deptByEmp = new Map(memberRows.map((m) => [m.employeeId, m.departmentName]));

  const agentRows = await db
    .select({
      agentId: agents.id,
      agentName: agents.name,
      ownerEmployeeId: agents.ownerEmployeeId,
    })
    .from(agents)
    .where(
      and(eq(agents.orgId, chosenOrgId), inArray(agents.ownerEmployeeId, empRows.map((e) => e.id)))
    );
  const agentByEmp = new Map(agentRows.map((a) => [a.ownerEmployeeId, a]));

  const skillRows = agentRows.length
    ? await db
        .select({
          agentId: agentSkills.agentId,
          name: skills.name,
          description: skills.description,
        })
        .from(agentSkills)
        .innerJoin(skills, eq(skills.id, agentSkills.skillId))
        .where(
          and(
            inArray(
              agentSkills.agentId,
              agentRows.map((a) => a.agentId)
            ),
            eq(agentSkills.enabled, true)
          )
        )
    : [];
  const skillsByAgent = new Map<string, Array<{ name: string; description: string | null }>>();
  for (const r of skillRows) {
    const list = skillsByAgent.get(r.agentId) ?? [];
    list.push({ name: r.name, description: r.description });
    skillsByAgent.set(r.agentId, list);
  }

  const empForGen = empRows
    .map((e) => {
      const a = agentByEmp.get(e.id);
      if (!a) return null;
      return {
        id: e.id,
        name: e.name,
        title: e.title ?? '',
        role: e.role,
        departmentName: deptByEmp.get(e.id) ?? null,
        agentId: a.agentId,
        agentName: a.agentName,
        skills: skillsByAgent.get(a.agentId) ?? [],
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  if (empForGen.length === 0) {
    console.log('[verify-prompt-init] No employees have agents — skipping.');
    process.exit(0);
  }
  console.log(`[verify-prompt-init] ${empForGen.length} employees ready for generation.`);

  // 3. Build user prompt + call LLM
  const empLines = empForGen
    .map((e) => {
      const sk = e.skills.length > 0 ? e.skills.map((s) => s.name).join(', ') : '(none)';
      return [
        `- id=${e.id}`,
        `  name="${e.name}"`,
        `  title="${e.title || '(no title)'}"`,
        `  role="${e.role}"`,
        `  dept="${e.departmentName ?? '(none)'}"`,
        `  agentId=${e.agentId}`,
        `  agentName="${e.agentName}"`,
        `  boundSkills=[${sk}]`,
      ].join('\n');
    })
    .join('\n\n');
  const userPrompt = [
    `ORGANIZATION: ${chosenOrgName}`,
    '',
    'EMPLOYEES (generate one personalized system prompt for each):',
    empLines,
    '',
    'For EACH employee, return: employeeId, employeeName, agentId, systemPrompt',
    '(800-1500 chars target, with the 4 mandatory sections), and a one-sentence',
    'reasoning. Use semantic context — title, role, department, bound skills —',
    'to make each prompt distinctly fit that person.',
  ].join('\n');

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
  let result;
  try {
    const startT = Date.now();
    result = await generateObject({
      model: PROMPT_GENERATOR_MODEL,
      schema: PromptGenerationsSchema,
      system: buildSystemPromptInline(),
      prompt: userPrompt,
      abortSignal: ac.signal,
    });
    console.log(`[verify-prompt-init] LLM call took ${Date.now() - startT}ms.`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error('[verify-prompt-init] LLM call failed:', msg);
    if (e instanceof Error && (e as { cause?: unknown }).cause) {
      console.error('[verify-prompt-init] cause:', (e as { cause?: unknown }).cause);
    }
    if (e && typeof e === 'object' && 'response' in e) {
      console.error('[verify-prompt-init] response:', (e as { response?: unknown }).response);
    }
    process.exit(1);
  } finally {
    clearTimeout(timer);
  }

  const generations = result.object.generations;

  // 4. Assertions
  console.log('\n[verify-prompt-init] Assertions:');

  const validEmpIds = new Set(empForGen.map((e) => e.id));
  const validAgentIds = new Set(empForGen.map((e) => e.agentId));

  // a) every employeeId is real
  const badEmp = generations.filter((g) => !validEmpIds.has(g.employeeId));
  if (badEmp.length > 0) {
    console.error(
      `  X ${badEmp.length} generation(s) had unknown employeeId:`,
      badEmp.map((g) => g.employeeId)
    );
    process.exit(1);
  }
  // b) every agentId is real
  const badAgent = generations.filter((g) => !validAgentIds.has(g.agentId));
  if (badAgent.length > 0) {
    console.error(`  X ${badAgent.length} generation(s) had unknown agentId.`);
    process.exit(1);
  }
  console.log(`  OK All ${generations.length} generations map to real employees + agents.`);

  // c) every employee got a generation
  const missing = empForGen.filter((e) => !generations.some((g) => g.employeeId === e.id));
  if (missing.length > 0) {
    console.error(
      `  X ${missing.length} employee(s) missing a generation:`,
      missing.map((e) => e.name)
    );
    process.exit(1);
  }
  console.log(`  OK Every employee has a generation.`);

  // d) length in range
  const tooShort = generations.filter((g) => g.systemPrompt.length < SYSTEM_PROMPT_MIN);
  const tooLong = generations.filter((g) => g.systemPrompt.length > SYSTEM_PROMPT_MAX);
  if (tooShort.length > 0) {
    console.error(
      `  X ${tooShort.length} prompt(s) too short (< ${SYSTEM_PROMPT_MIN}):`,
      tooShort.map((g) => `${g.employeeName}=${g.systemPrompt.length}`)
    );
    process.exit(1);
  }
  if (tooLong.length > 0) {
    console.error(
      `  X ${tooLong.length} prompt(s) too long (> ${SYSTEM_PROMPT_MAX}):`,
      tooLong.map((g) => `${g.employeeName}=${g.systemPrompt.length}`)
    );
    process.exit(1);
  }
  const avg = Math.round(
    generations.reduce((s, g) => s + g.systemPrompt.length, 0) / generations.length
  );
  console.log(
    `  OK Every prompt is in [${SYSTEM_PROMPT_MIN}, ${SYSTEM_PROMPT_MAX}] chars (avg ${avg}).`
  );

  // e) reasoning non-empty
  const emptyReason = generations.filter((g) => g.reasoning.trim().length === 0);
  if (emptyReason.length > 0) {
    console.error(
      `  X ${emptyReason.length} reasoning(s) empty:`,
      emptyReason.map((g) => g.employeeName)
    );
    process.exit(1);
  }
  console.log(`  OK Every reasoning string is non-empty.`);

  // f) 4-section keyword check (per prompt). Identity / responsibilities /
  //    decision-style / boundary — accept ZH or EN markers.
  const sectionKeywords = {
    identity: /身份|identity|你是|代表|representative/i,
    responsibilities: /职责|responsibilit|duties|duty/i,
    decisionStyle: /决策|decision|authority|自主/i,
    boundary: /代表权|边界|boundary|限制|不能|forbid|must.*not/i,
  };
  const hitlMarker = /HITL|跨员工|人工审核|approval|cross.*employee|approve|审核|by the human/i;
  const failures: string[] = [];
  for (const g of generations) {
    const text = g.systemPrompt;
    const missingSections: string[] = [];
    for (const [key, re] of Object.entries(sectionKeywords)) {
      if (!re.test(text)) missingSections.push(key);
    }
    if (missingSections.length > 0) {
      failures.push(`${g.employeeName}: missing sections [${missingSections.join(', ')}]`);
    }
    if (!hitlMarker.test(text)) {
      failures.push(`${g.employeeName}: no HITL reference`);
    }
  }
  if (failures.length > 0) {
    console.error(`  X Section/HITL keyword failures:`);
    for (const f of failures) console.error(`     · ${f}`);
    process.exit(1);
  }
  console.log(`  OK Every prompt contains the 4 section markers + HITL reference.`);

  // g) Spot check: print CEO's (or first owner role's) prompt excerpt
  const owner = generations.find((g) => {
    const e = empForGen.find((x) => x.id === g.employeeId);
    return e?.role === 'owner';
  });
  const sample = owner ?? generations[0];
  console.log('\n[verify-prompt-init] Sample (CEO/owner if available):');
  console.log(`  employee: ${sample.employeeName}`);
  console.log(`  reasoning: ${sample.reasoning}`);
  console.log(`  prompt excerpt (first 200 chars):`);
  console.log(`    ${sample.systemPrompt.slice(0, 200).replace(/\n/g, '\\n')}…`);
  console.log(`  prompt length: ${sample.systemPrompt.length} chars`);

  console.log('\n[verify-prompt-init] PASS');
  try {
    await pool.end();
  } catch {
    // ignore
  }
  process.exit(0);
}

main().catch((e) => {
  console.error('[verify-prompt-init] FATAL:', e);
  process.exit(1);
});
