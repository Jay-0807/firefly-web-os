import { NextResponse } from 'next/server';
import { db } from '@/lib/db/client';
import { employees, departments, departmentMembers, agents, tasks } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';
import { assignSpritesToEmployees, CEO_TITLE_RE } from '@/lib/theater/sprite-mapping';

export async function GET() {
  let session;
  try {
    session = await requireSession();
  } catch {
    return NextResponse.json(
      { success: false, error: { code: 'UNAUTHENTICATED', message: '请先登录' } },
      { status: 401 },
    );
  }

  // Step D batch-2 P1: scope departmentMembers to this org via an innerJoin
  // on employees. Previously this was a `.from(departmentMembers)` with no
  // where — a cross-tenant full-table scan that also leaked another org's
  // membership rows into the JS-side filter (caught by empIdSet.has).
  const [empRows, deptRows, deptMemberRows, agentRows, taskRows] = await Promise.all([
    db.select().from(employees).where(eq(employees.orgId, session.orgId)),
    db.select().from(departments).where(eq(departments.orgId, session.orgId)),
    db
      .select({
        employeeId: departmentMembers.employeeId,
        departmentId: departmentMembers.departmentId,
      })
      .from(departmentMembers)
      .innerJoin(employees, eq(employees.id, departmentMembers.employeeId))
      .where(eq(employees.orgId, session.orgId)),
    db.select().from(agents).where(eq(agents.orgId, session.orgId)),
    // M1 v4.11 hotfix:显式 select 只取 bootstrap 需要的字段,排除 source_meeting_id
    // 防止 migration 0007 未跑时 drizzle SELECT * 引用不存在的列导致 500
    db
      .select({
        id: tasks.id,
        orgId: tasks.orgId,
        title: tasks.title,
        status: tasks.status,
        ownerEmployeeId: tasks.ownerEmployeeId,
        assigneeAgentId: tasks.assigneeAgentId,
        createdAt: tasks.createdAt,
      })
      .from(tasks)
      .where(eq(tasks.orgId, session.orgId))
      .limit(50),
  ]);

  const empIdSet = new Set(empRows.map((e) => e.id));
  const empDept = new Map<string, string>();
  for (const m of deptMemberRows) {
    if (empIdSet.has(m.employeeId)) empDept.set(m.employeeId, m.departmentId);
  }

  const empAgent = new Map<string, { id: string; name: string }>();
  for (const a of agentRows) {
    empAgent.set(a.ownerEmployeeId, { id: a.id, name: a.name });
  }

  const viewer = empRows.find((e) => e.id === session.employeeId);
  const isCEO = !!viewer && CEO_TITLE_RE.test(viewer.title ?? '') || viewer?.role === 'owner';

  // sprite 分配单一来源:web/lib/theater/sprite-mapping.ts(meeting/route 也用)
  const empSpriteMap = assignSpritesToEmployees(empRows);

  const departmentMembersAcc = new Map<string, string[]>();
  for (const [empId, deptId] of empDept) {
    if (!departmentMembersAcc.has(deptId)) departmentMembersAcc.set(deptId, []);
    departmentMembersAcc.get(deptId)!.push(empId);
  }

  const tasksByEmployee = new Map<string, number>();
  const agentToOwner = new Map<string, string>();
  for (const a of agentRows) agentToOwner.set(a.id, a.ownerEmployeeId);
  for (const t of taskRows) {
    const owner = t.ownerEmployeeId ?? (t.assigneeAgentId ? agentToOwner.get(t.assigneeAgentId) : undefined);
    if (owner && t.status === 'in_progress') {
      tasksByEmployee.set(owner, (tasksByEmployee.get(owner) ?? 0) + 1);
    }
  }

  return NextResponse.json({
    success: true,
    data: {
      viewer: {
        employeeId: viewer?.id ?? '',
        employeeName: viewer?.name ?? session.userName ?? '',
        title: viewer?.title ?? '',
        avatarFileId: null,
        isCEO,
      },
      employees: empRows.map((e) => {
        const a = empAgent.get(e.id);
        return {
          id: e.id,
          name: e.name,
          title: e.title ?? '',
          departmentId: empDept.get(e.id) ?? null,
          agentId: a?.id ?? '',
          agentDisplayName: a?.name ?? `${e.name} 的 Agent`,
          characterSpriteId: empSpriteMap.get(e.id) ?? 'ops',
          state: 'idle' as const,
          currentTaskCount: tasksByEmployee.get(e.id) ?? 0,
        };
      }),
      departments: deptRows.map((d) => ({
        id: d.id,
        slug: d.id.slice(0, 8),
        nameZh: d.name,
        roomSpriteId: 'operations',
        memberEmployeeIds: departmentMembersAcc.get(d.id) ?? [],
      })),
      tasks: taskRows.map((t) => {
        const owner = t.ownerEmployeeId ?? (t.assigneeAgentId ? agentToOwner.get(t.assigneeAgentId) ?? '' : '');
        const status: 'pending' | 'in_progress' | 'completed' =
          t.status === 'completed' ? 'completed' : t.status === 'in_progress' ? 'in_progress' : 'pending';
        return {
          id: t.id,
          title: t.title,
          status,
          assignedToEmployeeId: owner,
          createdAt: t.createdAt ? new Date(t.createdAt).toISOString() : new Date().toISOString(),
        };
      }),
      conversations: [],
      manifestUrl: '/theater/manifest.json',
      assetVersion: '2',
    },
  });
}
