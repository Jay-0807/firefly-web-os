import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { employees } from '@/lib/db/schema';
import { theaterNudges } from '@/lib/db/schema/theater';
import { eq, and } from 'drizzle-orm';
import { publish } from '@/lib/event-bus';

const NudgeRequestSchema = z.object({
  toEmployeeId: z.string().min(1),
  messagePreset: z.enum(['gentle', 'firm', 'urgent']).default('gentle'),
});

// 玩梗:老板鞭策 = 礼貌地询问进度
const PRESET_MESSAGES: Record<'gentle' | 'firm' | 'urgent', string> = {
  gentle: '老板礼貌地询问了你的进度~',
  firm: '老板特别关心你的进度,请尽快汇报',
  urgent: '老板想优先了解一下你的工作进展',
};

const CEO_TITLE_RE = /CEO|Owner|总裁|创始人/i;

export async function POST(req: Request) {
  let session;
  try {
    session = await requireSession();
  } catch {
    return NextResponse.json(
      { success: false, error: { code: 'UNAUTHENTICATED', message: '请先登录' } },
      { status: 401 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = NudgeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: { code: 'BAD_REQUEST', message: '参数不合规' } },
      { status: 400 },
    );
  }

  const [self] = await db
    .select()
    .from(employees)
    .where(and(eq(employees.id, session.employeeId), eq(employees.orgId, session.orgId)));
  if (!self) {
    return NextResponse.json(
      { success: false, error: { code: 'TENANT_MISMATCH', message: '会话员工不存在' } },
      { status: 403 },
    );
  }
  const isCEO = self.role === 'owner' || CEO_TITLE_RE.test(self.title ?? '');
  if (!isCEO) {
    return NextResponse.json(
      { success: false, error: { code: 'NOT_CEO', message: '仅 CEO 可使用鞭子' } },
      { status: 403 },
    );
  }

  const [target] = await db
    .select()
    .from(employees)
    .where(and(eq(employees.id, parsed.data.toEmployeeId), eq(employees.orgId, session.orgId)));
  if (!target) {
    return NextResponse.json(
      { success: false, error: { code: 'EMPLOYEE_NOT_FOUND', message: '目标员工不存在' } },
      { status: 404 },
    );
  }

  const message = PRESET_MESSAGES[parsed.data.messagePreset];

  // 持久化到 theater_nudges 表(后续可在主应用查历史)
  const [nudge] = await db
    .insert(theaterNudges)
    .values({
      orgId: session.orgId,
      fromEmployeeId: session.employeeId,
      toEmployeeId: parsed.data.toEmployeeId,
      preset: parsed.data.messagePreset,
      message,
    })
    .returning();
  const nudgeId = nudge.id;

  publish({
    type: 'theater.nudge.sent',
    orgId: session.orgId,
    data: { nudgeId, fromEmployeeId: session.employeeId, toEmployeeId: parsed.data.toEmployeeId, message },
  });
  publish({
    type: 'employee.notification',
    orgId: session.orgId,
    data: { toEmployeeId: parsed.data.toEmployeeId, message, severity: 'info' },
  });

  return NextResponse.json({ success: true, data: { nudgeId, deliveredToClient: true } });
}
