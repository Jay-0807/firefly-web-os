import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { employees } from '@/lib/db/schema';
import { decisionPrecedents } from '@/lib/db/schema/theater';
import { and, eq } from 'drizzle-orm';

export const runtime = 'nodejs';

/**
 * M3 — 决策先例详情
 *
 * gotcha ③:显式选列**排除 embedding (vector 1536)**,否则 neon serverless
 * driver 序列化 vector 会 "Failed query"。
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let session;
  try {
    session = await requireSession();
  } catch {
    return NextResponse.json(
      { success: false, error: { code: 'UNAUTHENTICATED', message: '请先登录' } },
      { status: 401 },
    );
  }

  const [row] = await db
    .select({
      id: decisionPrecedents.id,
      question: decisionPrecedents.question,
      options: decisionPrecedents.options,
      chosenOption: decisionPrecedents.chosenOption,
      rationale: decisionPrecedents.rationale,
      decidedBy: decisionPrecedents.decidedBy,
      status: decisionPrecedents.status,
      supersedesId: decisionPrecedents.supersedesId,
      scope: decisionPrecedents.scope,
      createdAt: decisionPrecedents.createdAt,
    })
    .from(decisionPrecedents)
    .where(and(eq(decisionPrecedents.id, id), eq(decisionPrecedents.orgId, session.orgId)))
    .limit(1);

  if (!row) {
    return NextResponse.json(
      { success: false, error: { code: 'NOT_FOUND', message: '先例不存在' } },
      { status: 404 },
    );
  }

  const [decider] = await db
    .select({ name: employees.name })
    .from(employees)
    .where(eq(employees.id, row.decidedBy))
    .limit(1);

  // 撤回权限:CEO(owner)或原决策人
  const canRevoke = session.role === 'owner' || row.decidedBy === session.employeeId;

  return NextResponse.json({
    success: true,
    data: {
      id: row.id,
      question: row.question,
      options: row.options,
      chosenOption: row.chosenOption,
      rationale: row.rationale,
      decidedByName: decider?.name ?? '未知',
      decidedAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
      status: row.status,
      supersedesId: row.supersedesId,
      scope: row.scope,
      canRevoke,
    },
  });
}
