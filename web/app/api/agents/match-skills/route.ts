import { NextRequest } from 'next/server';
import { z } from 'zod';
import { and, eq, inArray } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import {
  agents,
  agentSkills,
  employees,
  skills,
  departments,
  departmentMembers,
} from '@/lib/db/schema';
import { apiError, apiOk, handleZodError } from '@/lib/api-server';
import { logAction } from '@/lib/audit';
import {
  matchSkillsForEmployees,
  type EmployeeForMatching,
  type SkillForMatching,
} from '@/lib/ai/skill-matcher';

/**
 * POST /api/agents/match-skills — LLM semantic skill matching.
 *
 * Contract: api.md §5.3.
 *
 * Returns RECOMMENDATIONS only. Does NOT write to agent_skills — the user
 * must review/edit/confirm in the SkillInitDialog, then call
 * /api/agents/skills/batch-assign to persist.
 *
 * Why split match → batch-assign:
 *   1. The user's product requirement explicitly demands an HITL preview
 *      step — see ideation §6 drift entry.
 *   2. LLM output occasionally hallucinates titles or picks too-broad
 *      skills; humans need an undo before commit.
 */

const Body = z.object({
  employeeIds: z.array(z.string().uuid()).optional(),
});

// Skip recommending the 5 baseline skills (they're already bound by
// defaultSkillsForRole at org-save time). The matcher prompt also tells the
// LLM to skip them; this is the belt-and-suspenders enforcement.
const BASELINE_NAMES = new Set([
  'task-triage',
  'approval-request',
  'daily-briefing',
  'handoff-to-human',
  'policy-enforcement',
]);

export async function POST(req: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }
  if (!['owner', 'admin', 'manager'].includes(session.role)) {
    return apiError('FORBIDDEN', 'Only owners/admins/managers can run skill matching');
  }

  let body: z.infer<typeof Body>;
  try {
    const json = await req.json().catch(() => ({}));
    const parsed = Body.safeParse(json);
    if (!parsed.success) return handleZodError(parsed.error) ?? apiError('VALIDATION_FAILED', 'Invalid input');
    body = parsed.data;
  } catch {
    body = {};
  }

  // -------------------------------------------------------------------------
  // Pull employees + their agents + existing skill bindings (one query each).
  // -------------------------------------------------------------------------
  const empConditions = [eq(employees.orgId, session.orgId), eq(employees.status, 'active')];
  if (body.employeeIds && body.employeeIds.length > 0) {
    empConditions.push(inArray(employees.id, body.employeeIds));
  }

  const empRows = await db
    .select({
      id: employees.id,
      name: employees.name,
      title: employees.title,
      role: employees.role,
    })
    .from(employees)
    .where(and(...empConditions));

  if (empRows.length === 0) {
    return apiOk({ assignments: [], candidatePool: [] }, { warning: 'no_employees' });
  }

  // Department lookup (one row per employee — first dept membership).
  const memberRows = await db
    .select({
      employeeId: departmentMembers.employeeId,
      departmentName: departments.name,
    })
    .from(departmentMembers)
    .innerJoin(departments, eq(departments.id, departmentMembers.departmentId))
    .where(inArray(departmentMembers.employeeId, empRows.map((e) => e.id)));
  const deptByEmp = new Map(memberRows.map((m) => [m.employeeId, m.departmentName]));

  // Agent + existing skill bindings.
  const agentRows = await db
    .select({
      agentId: agents.id,
      ownerEmployeeId: agents.ownerEmployeeId,
    })
    .from(agents)
    .where(
      and(eq(agents.orgId, session.orgId), inArray(agents.ownerEmployeeId, empRows.map((e) => e.id)))
    );
  const agentByEmp = new Map(agentRows.map((a) => [a.ownerEmployeeId, a.agentId]));

  const existingSkills = agentRows.length
    ? await db
        .select({ agentId: agentSkills.agentId, skillId: agentSkills.skillId })
        .from(agentSkills)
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
  const currentByAgent = new Map<string, string[]>();
  for (const row of existingSkills) {
    const list = currentByAgent.get(row.agentId) ?? [];
    list.push(row.skillId);
    currentByAgent.set(row.agentId, list);
  }

  // -------------------------------------------------------------------------
  // Pull candidate skill pool (company-source for this org, minus baselines).
  // -------------------------------------------------------------------------
  const allCompanySkills = await db
    .select({
      id: skills.id,
      name: skills.name,
      description: skills.description,
    })
    .from(skills)
    .where(and(eq(skills.orgId, session.orgId), eq(skills.source, 'company')));

  const candidatePool: SkillForMatching[] = allCompanySkills.filter((s) => !BASELINE_NAMES.has(s.name));

  if (candidatePool.length === 0) {
    return apiOk(
      {
        assignments: empRows.map((e) => ({
          employeeId: e.id,
          employeeName: e.name,
          employeeTitle: e.title ?? '',
          agentId: agentByEmp.get(e.id) ?? null,
          currentSkillIds: [],
          recommendedSkillIds: [],
          reasoning: '',
        })),
        candidatePool: [],
      },
      { warning: 'no_company_skills' }
    );
  }

  // -------------------------------------------------------------------------
  // Call the matcher (LLM, semantic). Errors propagate as INTERNAL_ERROR.
  // -------------------------------------------------------------------------
  const empForMatcher: EmployeeForMatching[] = empRows.map((e) => ({
    id: e.id,
    name: e.name,
    title: e.title ?? '',
    role: e.role,
    departmentName: deptByEmp.get(e.id) ?? null,
  }));

  let matched;
  try {
    matched = await matchSkillsForEmployees({
      employees: empForMatcher,
      candidatePool,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return apiError('INTERNAL_ERROR', `Skill matching failed: ${msg}`);
  }

  // -------------------------------------------------------------------------
  // Merge matcher output with current bindings + missing-row fallback.
  // -------------------------------------------------------------------------
  const matchByEmp = new Map(matched.assignments.map((a) => [a.employeeId, a]));
  const out = empRows.map((e) => {
    const m = matchByEmp.get(e.id);
    const agentId = agentByEmp.get(e.id) ?? null;
    const current = agentId ? currentByAgent.get(agentId) ?? [] : [];
    return {
      employeeId: e.id,
      employeeName: e.name,
      employeeTitle: e.title ?? '',
      agentId,
      currentSkillIds: current,
      // Filter out any skills the employee already has bound.
      recommendedSkillIds: (m?.skillIds ?? []).filter((sid) => !current.includes(sid)),
      reasoning: m?.reasoning ?? '',
    };
  });

  await logAction({
    orgId: session.orgId,
    actorType: 'human',
    actorId: session.userId,
    action: 'skill.match.run',
    resource: 'organization',
    resourceId: session.orgId,
    payload: {
      employeeCount: empRows.length,
      candidatePoolSize: candidatePool.length,
      totalRecommended: out.reduce((s, r) => s + r.recommendedSkillIds.length, 0),
    },
  });

  return apiOk({
    assignments: out,
    candidatePool,
  });
}
