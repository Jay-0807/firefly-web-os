import { NextResponse } from 'next/server';
import { db } from '@/lib/db/client';
import { employees, departments, departmentMembers, agents, tasks } from '@/lib/db/schema';
import { eq } from 'drizzle-orm';
import { requireSession } from '@/lib/session';

const SPRITE_BY_TITLE: Record<string, string> = {
  CEO: 'ceo',
  Owner: 'ceo',
  '总裁': 'ceo',
  '创始人': 'ceo',
  COO: 'coo',
  '运营 VP': 'coo',
  '运营VP': 'coo',
  '运营专员': 'ops',
  '产品经理': 'pm',
  '设计师': 'designer',
  CTO: 'cto',
  '技术 VP': 'cto',
  '技术VP': 'cto',
  '工程师': 'engineer',
  '营销经理': 'marketer',
  '客服主管': 'service',
  '物流经理': 'warehouse',
};

const FALLBACK_SPRITES = ['ops', 'pm', 'designer', 'engineer', 'marketer', 'service', 'warehouse'];

function pickSprite(title: string | null, fallbackIdx: number): string {
  if (!title) return FALLBACK_SPRITES[fallbackIdx % FALLBACK_SPRITES.length];
  return SPRITE_BY_TITLE[title] ?? FALLBACK_SPRITES[fallbackIdx % FALLBACK_SPRITES.length];
}

const CEO_TITLE_RE = /CEO|Owner|总裁|创始人/i;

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
    db.select().from(tasks).where(eq(tasks.orgId, session.orgId)).limit(50),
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

  // 去重：同一个 sprite 只用 1 次（manifest 有 10 个 sprite）
  // 0) 先把 'ceo' sprite 锁给真正的 CEO（role='owner' 或 title 匹配 CEO_TITLE_RE）
  //    避免 CEO 的 title 不在 SPRITE_BY_TITLE 表里时被 fallback 到 'ops' 等其他 sprite
  // 1) 剩下的员工按 title 严格分配优先 sprite
  // 2) 已用过的 sprite 替换为下一个未用 sprite（按 SPRITE_ORDER 顺序）
  const SPRITE_ORDER = ['ceo', 'coo', 'ops', 'pm', 'designer', 'cto', 'engineer', 'marketer', 'service', 'warehouse'];
  const empSpriteMap = new Map<string, string>();
  const usedSprites = new Set<string>();

  const ceoEmp = empRows.find(
    (e) => e.role === 'owner' || CEO_TITLE_RE.test(e.title ?? ''),
  );
  if (ceoEmp) {
    empSpriteMap.set(ceoEmp.id, 'ceo');
    usedSprites.add('ceo');
  }

  empRows.forEach((emp, idx) => {
    if (empSpriteMap.has(emp.id)) return; // CEO 已预分配
    let sprite = pickSprite(emp.title, idx);
    if (usedSprites.has(sprite)) {
      sprite = SPRITE_ORDER.find((s) => !usedSprites.has(s)) ?? sprite;
    }
    usedSprites.add(sprite);
    empSpriteMap.set(emp.id, sprite);
  });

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
