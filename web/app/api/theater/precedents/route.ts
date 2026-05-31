import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { employees } from '@/lib/db/schema';
import { decisionPrecedents } from '@/lib/db/schema/theater';
import { and, desc, eq } from 'drizzle-orm';

export const runtime = 'nodejs';

/**
 * M1 v4.11 — 决策先例列表
 *
 * 用途:bootstrap + ConversationPanel.PrecedentList 渲染。
 * 权限:仅本 org。
 * 默认返 active limit=10,按 created_at desc。
 */
export async function GET(req: Request) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return NextResponse.json(
      { success: false, error: { code: 'UNAUTHENTICATED', message: '请先登录' } },
      { status: 401 },
    );
  }

  const url = new URL(req.url);
  const limit = Math.min(Math.max(parseInt(url.searchParams.get('limit') ?? '10', 10) || 10, 1), 50);
  const status = (url.searchParams.get('status') ?? 'active') as 'active' | 'superseded';

  const rows = await db
    .select({
      id: decisionPrecedents.id,
      question: decisionPrecedents.question,
      chosenOption: decisionPrecedents.chosenOption,
      decidedBy: decisionPrecedents.decidedBy,
      createdAt: decisionPrecedents.createdAt,
      scope: decisionPrecedents.scope,
    })
    .from(decisionPrecedents)
    .where(and(eq(decisionPrecedents.orgId, session.orgId), eq(decisionPrecedents.status, status)))
    .orderBy(desc(decisionPrecedents.createdAt))
    .limit(limit);

  // 拉 decidedBy → name
  const empIds = Array.from(new Set(rows.map((r) => r.decidedBy)));
  const empRows = empIds.length
    ? await db.select({ id: employees.id, name: employees.name }).from(employees).where(
        eq(employees.orgId, session.orgId),
      )
    : [];
  const nameById = new Map(empRows.map((e) => [e.id, e.name]));

  return NextResponse.json({
    success: true,
    data: rows.map((r) => ({
      id: r.id,
      question: r.question,
      chosenOption: r.chosenOption,
      decidedByName: nameById.get(r.decidedBy) ?? '未知',
      decidedAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt,
      scope: r.scope,
    })),
  });
}
