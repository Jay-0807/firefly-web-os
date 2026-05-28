import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { employees } from '@/lib/db/schema';
import { theaterOvertimeRequests } from '@/lib/db/schema/theater';
import { and, eq } from 'drizzle-orm';
import { publish } from '@/lib/event-bus';

export const runtime = 'nodejs';

const DecideSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  note: z.string().max(500).optional(),
});

const CEO_TITLE_RE = /CEO|Owner|总裁|创始人/i;

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return NextResponse.json({ success: false, error: { code: 'UNAUTHENTICATED', message: '请先登录' } }, { status: 401 });
  }

  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const parsed = DecideSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: { code: 'BAD_REQUEST', message: '参数不合规' } }, { status: 400 });
  }

  const [self] = await db
    .select()
    .from(employees)
    .where(and(eq(employees.id, session.employeeId), eq(employees.orgId, session.orgId)));
  if (!self) {
    return NextResponse.json({ success: false, error: { code: 'TENANT_MISMATCH', message: '会话员工不存在' } }, { status: 403 });
  }
  const isCEO = self.role === 'owner' || CEO_TITLE_RE.test(self.title ?? '');
  if (!isCEO) {
    return NextResponse.json({ success: false, error: { code: 'NOT_CEO', message: '仅 CEO 可决策加班申请' } }, { status: 403 });
  }

  const [existing] = await db
    .select()
    .from(theaterOvertimeRequests)
    .where(and(eq(theaterOvertimeRequests.id, id), eq(theaterOvertimeRequests.orgId, session.orgId)));
  if (!existing) {
    return NextResponse.json({ success: false, error: { code: 'NOT_FOUND', message: '加班申请不存在' } }, { status: 404 });
  }
  if (existing.status !== 'pending') {
    return NextResponse.json({ success: false, error: { code: 'ALREADY_DECIDED', message: '该申请已被决定' } }, { status: 409 });
  }

  await db
    .update(theaterOvertimeRequests)
    .set({
      status: parsed.data.decision === 'approve' ? 'approved' : 'rejected',
      decidedAt: new Date(),
      decidedBy: session.employeeId,
      decidedNote: parsed.data.note ?? null,
    })
    .where(eq(theaterOvertimeRequests.id, id));

  publish({
    type: 'theater.overtime.decided',
    orgId: session.orgId,
    data: { requestId: id, decision: parsed.data.decision },
  });
  publish({
    type: 'employee.notification',
    orgId: session.orgId,
    data: {
      toEmployeeId: existing.fromEmployeeId,
      message: parsed.data.decision === 'approve' ? '你的加班申请已批准' : '你的加班申请已驳回',
      severity: parsed.data.decision === 'approve' ? 'info' : 'warn',
    },
  });

  return NextResponse.json({ success: true, data: { requestId: id, decision: parsed.data.decision } });
}
