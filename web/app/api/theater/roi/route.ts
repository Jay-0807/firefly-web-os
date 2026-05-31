import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { negotiationSessions } from '@/lib/db/schema/theater';
import { and, eq, sql, isNotNull } from 'drizzle-orm';

export const runtime = 'nodejs';

/**
 * M2 v4.11 — 协作成本 ROI 聚合
 *
 * 计算逻辑:
 *  - 基线 = sum(cost_baseline_minutes) for closed sessions (default 540 = 6×90 min)
 *  - 实际 = sum(cost_actual_minutes) — 命中先例的 session 接近 0,正常 5-15 min
 *  - 节省 = 基线 - 实际(分钟)
 *  - 金额 = 节省 × HOURLY_RATE / 60
 *
 * MVP 用估算时长 + 固定时薪。M3 用真实 thread 时间戳 + 配置时薪。
 */

const HOURLY_RATE_CNY = 120; // 固定时薪估算,后续配置化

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

  const rows = await db
    .select({
      totalBaselineMin: sql<number>`COALESCE(SUM(${negotiationSessions.costBaselineMinutes}), 0)::int`,
      totalActualMin: sql<number>`COALESCE(SUM(${negotiationSessions.costActualMinutes}), 0)::int`,
      sessionCount: sql<number>`COUNT(*)::int`,
      precedentAppliedCount: sql<number>`SUM(CASE WHEN ${negotiationSessions.outcome} = 'precedent_applied' THEN 1 ELSE 0 END)::int`,
    })
    .from(negotiationSessions)
    .where(
      and(
        eq(negotiationSessions.orgId, session.orgId),
        isNotNull(negotiationSessions.costActualMinutes),
      ),
    );

  const r = rows[0] ?? { totalBaselineMin: 0, totalActualMin: 0, sessionCount: 0, precedentAppliedCount: 0 };
  const savedMin = Math.max(0, r.totalBaselineMin - r.totalActualMin);
  const savedAmountCny = Math.round((savedMin / 60) * HOURLY_RATE_CNY);

  return NextResponse.json({
    success: true,
    data: {
      sessionCount: r.sessionCount,
      precedentAppliedCount: r.precedentAppliedCount,
      totalBaselineMinutes: r.totalBaselineMin,
      totalActualMinutes: r.totalActualMin,
      savedMinutes: savedMin,
      savedAmountCny,
      hourlyRateCny: HOURLY_RATE_CNY,
    },
  });
}
