import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { decisionPrecedents } from '@/lib/db/schema/theater';
import { and, eq } from 'drizzle-orm';

export const runtime = 'nodejs';

/**
 * M3 — 撤回决策先例(标 status='superseded')
 *
 * 权限:CEO(role='owner')或原决策人(decided_by)。否则 403。
 * 效果:precedent-matcher 已 WHERE status='active',撤回后自动不再命中。
 * 幂等:已 superseded 直接返回成功。
 */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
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

  // 显式选列(排除 embedding vector)
  const [row] = await db
    .select({
      id: decisionPrecedents.id,
      decidedBy: decisionPrecedents.decidedBy,
      status: decisionPrecedents.status,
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

  // 权限:CEO 或原决策人
  if (session.role !== 'owner' && row.decidedBy !== session.employeeId) {
    return NextResponse.json(
      { success: false, error: { code: 'FORBIDDEN', message: '只有 CEO 或原决策人能撤回这条规则' } },
      { status: 403 },
    );
  }

  // 幂等:已撤回直接成功
  if (row.status === 'superseded') {
    return NextResponse.json({ success: true, data: { id, status: 'superseded', alreadyDone: true } });
  }

  await db
    .update(decisionPrecedents)
    .set({ status: 'superseded' })
    .where(eq(decisionPrecedents.id, id));

  return NextResponse.json({ success: true, data: { id, status: 'superseded' } });
}
