import 'server-only';
import { eq, and } from 'drizzle-orm';
import { db } from '@/lib/db/client';
import {
  agents,
  employees,
  departments,
  departmentMembers,
} from '@/lib/db/schema';
import type { OrgContextSummary } from '@/lib/ai/sop-generator';

/**
 * Load active employees + active agents for an org and shape them into the
 * compact summary the SOP generator expects.
 *
 * Used by both POST /api/sops/generate-from-prompt and the team-discussion
 * SSE endpoint. Single round-trip to the DB; no N+1.
 */
export async function loadOrgContextForSop(orgId: string): Promise<OrgContextSummary> {
  const [emps, ags, depts, deptMembers] = await Promise.all([
    db.select().from(employees).where(and(eq(employees.orgId, orgId), eq(employees.status, 'active'))),
    db.select().from(agents).where(eq(agents.orgId, orgId)),
    db.select().from(departments).where(eq(departments.orgId, orgId)),
    db
      .select({
        departmentId: departmentMembers.departmentId,
        employeeId: departmentMembers.employeeId,
      })
      .from(departmentMembers)
      .innerJoin(departments, eq(departmentMembers.departmentId, departments.id))
      .where(eq(departments.orgId, orgId)),
  ]);

  const deptName = new Map<string, string>();
  for (const d of depts) deptName.set(d.id, d.name);

  // employeeId -> first department name (cheap; orgs in MVP have few cross-dept members)
  const empDept = new Map<string, string>();
  for (const m of deptMembers) {
    if (!empDept.has(m.employeeId)) {
      const dn = deptName.get(m.departmentId);
      if (dn) empDept.set(m.employeeId, dn);
    }
  }

  const empById = new Map<string, (typeof emps)[number]>();
  for (const e of emps) empById.set(e.id, e);

  return {
    employees: emps.map((e) => ({
      id: e.id,
      name: e.name,
      title: e.title,
      role: e.role,
      departmentName: empDept.get(e.id) ?? null,
    })),
    agents: ags.map((a) => {
      const owner = empById.get(a.ownerEmployeeId);
      return {
        id: a.id,
        name: a.name,
        ownerEmployeeId: a.ownerEmployeeId,
        ownerName: owner?.name ?? '(unknown)',
        status: a.status,
      };
    }),
  };
}
