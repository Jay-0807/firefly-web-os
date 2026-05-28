import { NextRequest } from 'next/server';
import { eq, inArray } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import {
  departments,
  employees,
  departmentMembers,
  agents,
  projects,
  projectMembers,
} from '@/lib/db/schema';
import { apiError, apiOk } from '@/lib/api-server';

export async function GET(req: NextRequest) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return apiError('UNAUTHENTICATED', 'Sign in required');
  }

  const url = new URL(req.url);
  const view = url.searchParams.get('view') ?? 'department'; // 'department' | 'project'
  const projectId = url.searchParams.get('projectId');

  const [depts, emps, projectsList] = await Promise.all([
    db.select().from(departments).where(eq(departments.orgId, session.orgId)),
    db.select().from(employees).where(eq(employees.orgId, session.orgId)),
    db.select().from(projects).where(eq(projects.orgId, session.orgId)),
  ]);

  const empIds = emps.map((e) => e.id);
  const [members, ags, pMembers] = await Promise.all([
    empIds.length > 0
      ? db.select().from(departmentMembers).where(inArray(departmentMembers.employeeId, empIds))
      : Promise.resolve([]),
    empIds.length > 0
      ? db.select().from(agents).where(inArray(agents.ownerEmployeeId, empIds))
      : Promise.resolve([]),
    empIds.length > 0
      ? db.select().from(projectMembers).where(inArray(projectMembers.employeeId, empIds))
      : Promise.resolve([]),
  ]);

  const agentByEmp = new Map(ags.map((a) => [a.ownerEmployeeId, a]));
  const memberByEmp = new Map(members.map((m) => [m.employeeId, m]));

  const baseNodes = emps.map((emp) => {
    const member = memberByEmp.get(emp.id);
    const agent = agentByEmp.get(emp.id);
    return {
      id: emp.id,
      employee: {
        id: emp.id,
        name: emp.name,
        title: emp.title,
        email: emp.email,
        avatarUrl: emp.avatarUrl,
        role: emp.role,
      },
      agent: agent
        ? {
            id: agent.id,
            name: agent.name,
            status: agent.status,
            model: agent.model,
          }
        : null,
      departmentId: member?.departmentId ?? null,
      departmentRole: member?.role ?? null,
      projectIds: pMembers.filter((pm) => pm.employeeId === emp.id).map((pm) => pm.projectId),
    };
  });

  if (view === 'project') {
    const activeProjectId =
      projectId ??
      projectsList.find((p) => p.status === 'active')?.id ??
      projectsList[0]?.id ??
      null;
    const filtered = activeProjectId
      ? baseNodes.filter((n) => n.projectIds.includes(activeProjectId))
      : [];
    const projectMemberRoles = new Map(
      pMembers
        .filter((pm) => pm.projectId === activeProjectId)
        .map((pm) => [pm.employeeId, pm.role])
    );
    return apiOk({
      view: 'project',
      departments: depts,
      projects: projectsList,
      activeProjectId,
      nodes: filtered.map((n) => ({
        ...n,
        projectRole: projectMemberRoles.get(n.employee.id) ?? null,
      })),
    });
  }

  return apiOk({
    view: 'department',
    departments: depts,
    projects: projectsList,
    nodes: baseNodes,
  });
}
