import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db/client';
import { employees } from '@/lib/db/schema';
import { theaterOvertimeRequests } from '@/lib/db/schema/theater';
import { and, eq } from 'drizzle-orm';
import { publish } from '@/lib/event-bus';

export const runtime = 'nodejs';

// Internal-only endpoint：由 Inngest overload-detector 触发
const InternalRequestSchema = z.object({
  orgId: z.string().uuid(),
  fromEmployeeId: z.string().uuid(),
  reason: z.string(),
  triggerContext: z.object({
    taskCountLast7d: z.number(),
    tokenUsageLast10min: z.number(),
    continuousWorkMin: z.number(),
  }),
});

export async function POST(req: Request) {
  // 简单 Bearer token 鉴权（避免外部调用）
  const authHeader = req.headers.get('authorization') ?? '';
  const internalToken = process.env.INTERNAL_API_TOKEN ?? 'theater-internal-default';
  if (!authHeader.includes(internalToken)) {
    return NextResponse.json({ success: false, error: { code: 'FORBIDDEN', message: '内部接口禁外访' } }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = InternalRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: { code: 'BAD_REQUEST', message: '参数不合规' } }, { status: 400 });
  }

  const { orgId, fromEmployeeId, reason, triggerContext } = parsed.data;

  const [emp] = await db
    .select()
    .from(employees)
    .where(and(eq(employees.id, fromEmployeeId), eq(employees.orgId, orgId)));
  if (!emp) {
    return NextResponse.json({ success: false, error: { code: 'EMPLOYEE_NOT_FOUND', message: '员工不存在' } }, { status: 404 });
  }

  const [request] = await db
    .insert(theaterOvertimeRequests)
    .values({
      orgId,
      fromEmployeeId,
      reason,
      triggerContext,
      status: 'pending',
    })
    .returning();

  publish({
    type: 'theater.overtime.walking',
    orgId,
    data: { requestId: request.id, fromEmployeeId },
  });

  return NextResponse.json({ success: true, data: { requestId: request.id } });
}
