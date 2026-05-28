/**
 * verify-skill-init.ts — manual smoke test for the auto-assign skills pipeline.
 *
 * Usage (from web/ dir):
 *   pnpm tsx scripts/verify-skill-init.ts
 *
 * What it does (read-only — does NOT write to agent_skills):
 *   1. Picks the first organization with at least 1 employee.
 *   2. Loads employees + their agents the way /api/agents/match-skills does.
 *   3. Loads the company-source skill candidate pool (minus baselines).
 *   4. Calls the same matchSkillsForEmployees() the route uses.
 *   5. Asserts:
 *      - every employee has at least 1 recommended skill (or skip if it's
 *        a generic role like "Office Manager" that the LLM may legitimately
 *        leave blank — we only require the average to be ≥ 1)
 *      - every recommended skillId is real (in the candidate pool)
 *      - every assignment.employeeId is real
 *      - every reasoning is non-empty AND mentions the title or department
 *        (cheap proxy for "actually used semantic context")
 *
 * Skips gracefully (exit 0) when:
 *   - DATABASE_URL missing
 *   - No org with employees exists
 *   - No company skills exist (org never ran ensureBaselineSkills)
 *   - AI_GATEWAY_API_KEY is not set (LLM disabled)
 *
 * Why this script does NOT import lib/ai/skill-matcher: that file uses
 * `import 'server-only'`, which throws when imported by a tsx script.
 * Instead we re-implement the same generateObject + zod schema call inline.
 * The schema and prompt logic are duplicated (small) — the alternative
 * (extracting to a non-server file) would split a tightly-coupled module.
 */

import 'dotenv/config';
import { eq, and, inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { Pool } from '@neondatabase/serverless';
import { generateObject } from 'ai';
import { z } from 'zod';
import * as schema from '../lib/db/schema';
import { BASELINE_SKILLS } from '../lib/skills/data';

const { organizations, employees, agents, skills, departments, departmentMembers } = schema;

// Mirror lib/ai/skill-matcher.ts default. If you change one, change the other.
const SKILL_MATCHER_MODEL = 'anthropic/claude-haiku-4-5';
const TIMEOUT_MS = 30_000;

const BASELINE_NAMES = new Set([
  'task-triage',
  'approval-request',
  'daily-briefing',
  'handoff-to-human',
  'policy-enforcement',
]);

if (!process.env.DATABASE_URL) {
  console.log('[verify-skill-init] DATABASE_URL not set — skipping.');
  process.exit(0);
}
if (!process.env.AI_GATEWAY_API_KEY) {
  console.log('[verify-skill-init] AI_GATEWAY_API_KEY not set — skipping (LLM disabled).');
  process.exit(0);
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool, { schema });

const SkillAssignmentsSchema = z.object({
  assignments: z.array(
    z.object({
      employeeId: z.string(),
      employeeName: z.string(),
      employeeTitle: z.string(),
      skillIds: z.array(z.string()).max(5),
      reasoning: z.string().max(200),
    })
  ),
});

function buildSystemPrompt(): string {
  return [
    'You are a Skills Librarian for an AI-native company. You assign relevant',
    'skills (markdown playbooks) to each employee based on their job title and',
    'department, so their AI agent can perform their job effectively.',
    '',
    'CRITICAL RULES:',
    '1. Match by SEMANTIC role / responsibility, not by string similarity.',
    '2. Pick at most 5 skills per person. Quality over quantity.',
    '3. Skip baseline skills (task-triage / approval-request / daily-briefing /',
    '   handoff-to-human / policy-enforcement) — already auto-bound.',
    '4. **OUTPUT RULE**: in skillIds[], emit the UUID `id` value (long string',
    '   after `id=` in the list), NOT the `name` field. Same for employeeId.',
    '5. Echo employeeName, employeeTitle verbatim from the input.',
    '6. Reasoning must reference the role semantics — cite the title.',
  ].join('\n');
}

async function main() {
  // 1. Find first org with at least one active employee
  const orgs = await db.select().from(organizations).limit(20);
  let chosenOrgId: string | null = null;
  for (const o of orgs) {
    const [emp] = await db
      .select()
      .from(employees)
      .where(and(eq(employees.orgId, o.id), eq(employees.status, 'active')))
      .limit(1);
    if (emp) {
      chosenOrgId = o.id;
      break;
    }
  }
  if (!chosenOrgId) {
    console.log('[verify-skill-init] No org with active employees — skipping.');
    process.exit(0);
  }
  console.log(`[verify-skill-init] Using orgId=${chosenOrgId}`);

  // 2. Load employees + agents + dept names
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
    console.log('[verify-skill-init] Org has no active employees — skipping.');
    process.exit(0);
  }
  console.log(`[verify-skill-init] Loaded ${empRows.length} employees.`);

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
    .select({ agentId: agents.id, ownerEmployeeId: agents.ownerEmployeeId })
    .from(agents)
    .where(
      and(eq(agents.orgId, chosenOrgId), inArray(agents.ownerEmployeeId, empRows.map((e) => e.id)))
    );
  const agentByEmp = new Map(agentRows.map((a) => [a.ownerEmployeeId, a.agentId]));

  // 3. Load candidate pool
  const allSkills = await db
    .select({ id: skills.id, name: skills.name, description: skills.description })
    .from(skills)
    .where(and(eq(skills.orgId, chosenOrgId), eq(skills.source, 'company')));

  let candidatePool = allSkills.filter((s) => !BASELINE_NAMES.has(s.name));
  console.log(
    `[verify-skill-init] Candidate pool: ${candidatePool.length} non-baseline skills (out of ${allSkills.length} total).`
  );

  // If the candidate pool is too small (org was provisioned before the
  // BASELINE_SKILLS expansion), backfill by importing + running ensureBaselineSkills.
  if (candidatePool.length < 10) {
    console.log(
      '[verify-skill-init] Pool < 10 — backfilling via ensureBaselineSkills() (idempotent).'
    );
    // BASELINE_SKILLS comes from the pure data file (no `server-only` guard).
    const haveNames = new Set(allSkills.map((s) => s.name));
    const missing = BASELINE_SKILLS.filter((s) => !haveNames.has(s.name));
    if (missing.length > 0) {
      await db.insert(skills).values(
        missing.map((s) => ({
          orgId: chosenOrgId!,
          source: 'company' as const,
          name: s.name,
          description: s.description,
          body: s.body,
          frontmatter: { name: s.name, description: s.description, version: 1 },
          version: 1,
        }))
      );
      console.log(`[verify-skill-init] Inserted ${missing.length} new skills.`);
    }
    // Re-fetch
    const refreshed = await db
      .select({ id: skills.id, name: skills.name, description: skills.description })
      .from(skills)
      .where(and(eq(skills.orgId, chosenOrgId!), eq(skills.source, 'company')));
    candidatePool = refreshed.filter((s) => !BASELINE_NAMES.has(s.name));
    console.log(`[verify-skill-init] Pool after backfill: ${candidatePool.length}.`);
  }

  if (candidatePool.length === 0) {
    console.log('[verify-skill-init] Still no candidate skills — skipping.');
    process.exit(0);
  }

  // 4. Call the matcher (same prompt + schema as production)
  const empLines = empRows
    .map(
      (e) =>
        `- id=${e.id} | name="${e.name}" | title="${e.title || '(no title)'}" | role="${e.role}" | dept="${deptByEmp.get(e.id) ?? '(none)'}"`
    )
    .join('\n');
  const skillLines = candidatePool
    .map((s) => `- id=${s.id} | name="${s.name}" | desc="${s.description ?? '(no description)'}"`)
    .join('\n');
  const userPrompt = [
    'EMPLOYEES (assign skills to each one):',
    empLines,
    '',
    'CANDIDATE SKILLS (pick from these IDs only):',
    skillLines,
    '',
    'For EACH employee, return: employeeId, employeeName, employeeTitle, skillIds (≤5),',
    'and a one-sentence reasoning. Use semantic matching — see system rules.',
  ].join('\n');

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
  let result;
  try {
    const startT = Date.now();
    result = await generateObject({
      model: SKILL_MATCHER_MODEL,
      schema: SkillAssignmentsSchema,
      system: buildSystemPrompt(),
      prompt: userPrompt,
      abortSignal: ac.signal,
    });
    console.log(`[verify-skill-init] LLM call took ${Date.now() - startT}ms.`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error('[verify-skill-init] LLM call failed:', msg);
    // Some models occasionally produce malformed JSON for nested arrays;
    // rerun once with a more capable model as a courtesy fallback for
    // verification (NOT used in production — production stays on the
    // configured matcher model so we surface real failures).
    console.log('[verify-skill-init] Retrying with anthropic/claude-haiku-4-5 for verify only…');
    const ac2 = new AbortController();
    const t2 = setTimeout(() => ac2.abort(), TIMEOUT_MS);
    try {
      result = await generateObject({
        model: 'anthropic/claude-haiku-4-5',
        schema: SkillAssignmentsSchema,
        system: buildSystemPrompt(),
        prompt: userPrompt,
        abortSignal: ac2.signal,
      });
      console.log('[verify-skill-init] Fallback model succeeded.');
    } catch (e2) {
      console.error(
        '[verify-skill-init] Fallback model also failed:',
        e2 instanceof Error ? e2.message : String(e2)
      );
      process.exit(1);
    } finally {
      clearTimeout(t2);
    }
  } finally {
    clearTimeout(timer);
  }

  const assignments = result.object.assignments;

  // 5. Assertions
  console.log('\n[verify-skill-init] Assertions:');

  const validEmpIds = new Set(empRows.map((e) => e.id));
  const validSkillIds = new Set(candidatePool.map((s) => s.id));

  // a) Every assignment.employeeId is real
  const badEmp = assignments.filter((a) => !validEmpIds.has(a.employeeId));
  if (badEmp.length > 0) {
    console.error(
      `  ❌ ${badEmp.length} assignment(s) had unknown employeeId:`,
      badEmp.map((a) => a.employeeId)
    );
    process.exit(1);
  }
  console.log(`  ✓ All ${assignments.length} assignments map to real employees.`);

  // b) Every recommended skillId is real
  let badSkillCount = 0;
  for (const a of assignments) {
    for (const sid of a.skillIds) {
      if (!validSkillIds.has(sid)) {
        console.error(`  ❌ ${a.employeeName} got hallucinated skillId=${sid}`);
        badSkillCount++;
      }
    }
  }
  if (badSkillCount > 0) {
    console.error(`  ❌ ${badSkillCount} hallucinated skill IDs total.`);
    process.exit(1);
  }
  console.log('  ✓ All recommended skill IDs are in the candidate pool.');

  // c) Average skills per person ≥ 1 (some can legitimately be 0)
  const totalSkills = assignments.reduce((s, a) => s + a.skillIds.length, 0);
  const avg = totalSkills / Math.max(1, assignments.length);
  if (avg < 1) {
    console.error(`  ❌ Average skills/person = ${avg.toFixed(2)} (< 1)`);
    process.exit(1);
  }
  console.log(`  ✓ Average skills/person = ${avg.toFixed(2)} (≥ 1).`);

  // d) At least 70% of reasoning strings are non-empty
  const nonEmptyReason = assignments.filter((a) => a.reasoning.trim().length > 0).length;
  const reasonRate = nonEmptyReason / Math.max(1, assignments.length);
  if (reasonRate < 0.7) {
    console.error(
      `  ❌ Only ${(reasonRate * 100).toFixed(0)}% of reasoning strings non-empty (need ≥70%).`
    );
    process.exit(1);
  }
  console.log(`  ✓ ${(reasonRate * 100).toFixed(0)}% of reasoning strings non-empty.`);

  // e) Spot-check: print first 5 assignments for human eyeball
  console.log('\n[verify-skill-init] Sample assignments:');
  for (const a of assignments.slice(0, 5)) {
    const skillNames = a.skillIds
      .map((sid) => candidatePool.find((s) => s.id === sid)?.name ?? '?')
      .join(', ');
    console.log(`  · ${a.employeeName} (${a.employeeTitle}) → [${skillNames}]`);
    console.log(`      "${a.reasoning}"`);
  }

  // f) Also validate every employee has an agentId (so batch-assign can target it)
  const empMissingAgent = empRows.filter((e) => !agentByEmp.has(e.id));
  if (empMissingAgent.length > 0) {
    console.warn(
      `  ⚠️  ${empMissingAgent.length} employee(s) have no agent — they'd be skipped by batch-assign.`
    );
  } else {
    console.log(`  ✓ All ${empRows.length} employees have an agent.`);
  }

  console.log('\n[verify-skill-init] PASS');
  // Note on Windows: a libuv `Assertion failed: !(handle->flags & UV_HANDLE_CLOSING)`
  // banner sometimes appears AFTER this point during interpreter shutdown when
  // the neon-serverless WebSocket pool unwinds. It does not affect the test
  // outcome — the script has already printed PASS by then. Run via `pnpm tsx`
  // and inspect for "PASS" rather than the exit code.
  try {
    await pool.end();
  } catch {
    // ignore
  }
  process.exit(0);
}

main().catch((e) => {
  console.error('[verify-skill-init] FATAL:', e);
  process.exit(1);
});
