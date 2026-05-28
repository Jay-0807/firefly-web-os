import 'server-only';
import { and, eq, inArray } from 'drizzle-orm';
import { skills } from '../db/schema';
import { BASELINE_SKILLS, BASELINE_SKILL_COUNT } from './data';

/**
 * Server-only wrapper around the pure data export in `./skills-default-data`.
 *
 * Two tiers (defined in the data file):
 * 1. **baseline (5 skills)** — role-agnostic capabilities every agent needs on
 *    day one (triage, approval drafting, handoff, daily briefing, policy
 *    enforcement). `defaultSkillsForRole(role)` returns this set so every
 *    employee's draft agent ships with non-empty skills.
 * 2. **role-archetype (~30 skills)** — domain playbooks covering common
 *    company functions (sales / marketing / engineering / product / ops /
 *    HR / finance / legal). NOT auto-bound by role — the user runs the
 *    "auto-assign skills" interaction (org toolbar → SkillInitDialog) which
 *    calls `POST /api/agents/match-skills`. The LLM does **semantic matching**
 *    (a Sales Director ≡ VP Sales ≡ 销售总监 → all map to outreach +
 *    discovery skills), not string matching. See ideation.md §6 drift entry.
 *
 * All skills are persisted as `source='company' + orgId=<thisOrg>` (not
 * `source='public'`) so:
 *   - The existing override chain (personal > company > public) keeps working
 *   - Admins can edit / version each skill in /skills without touching shared
 *     state
 *   - Multi-tenant isolation is unchanged
 */

export { BASELINE_SKILL_COUNT };

/**
 * Ensure the baseline + role-archetype company skills exist for this org.
 * Idempotent — safe to call repeatedly. Returns a name→id map so the caller
 * can attach specific skills to specific agents.
 *
 * Note: this writes ALL skills (~30) but only the `roles`-tagged ones are
 * auto-bound by `defaultSkillsForRole`. The role-archetype skills sit in
 * the candidate pool until the user runs the auto-assign HITL flow.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
export async function ensureBaselineSkills(
  tx: any,
  orgId: string
): Promise<Map<string, string>> {
  const names = BASELINE_SKILLS.map((s) => s.name);
  const existing = await tx
    .select({ id: skills.id, name: skills.name })
    .from(skills)
    .where(and(eq(skills.orgId, orgId), eq(skills.source, 'company'), inArray(skills.name, names)));

  const idByName = new Map<string, string>();
  for (const row of existing) idByName.set(row.name, row.id);

  const missing = BASELINE_SKILLS.filter((s) => !idByName.has(s.name));
  if (missing.length > 0) {
    const inserted = await tx
      .insert(skills)
      .values(
        missing.map((s) => ({
          orgId,
          source: 'company' as const,
          name: s.name,
          description: s.description,
          body: s.body,
          frontmatter: { name: s.name, description: s.description, version: 1 },
          version: 1,
        }))
      )
      .returning({ id: skills.id, name: skills.name });
    for (const row of inserted) idByName.set(row.name, row.id);
  }

  return idByName;
}

/**
 * Which baseline skills should bind to an agent whose owner has `role`.
 * Only returns the Tier-1 baseline (5 skills). Role-archetype skills
 * are bound deliberately via the auto-assign HITL flow, not by role.
 */
export function defaultSkillsForRole(
  role: 'owner' | 'admin' | 'manager' | 'employee'
): string[] {
  return BASELINE_SKILLS.filter((s) => s.roles.includes(role)).map((s) => s.name);
}
