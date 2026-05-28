import { sql } from 'drizzle-orm';
import { requireSession, UnauthenticatedError } from '@/lib/session';
import { db } from '@/lib/db/client';
import { apiError, apiOk } from '@/lib/api-server';

// Dashboard 轮次 2: stats endpoint now returns current + previous + 7-day
// sparklines so the UI can render trend badges and mini charts without a
// second request. Contract: docs/plans/2026-04-24-e-commerce-mhma-os-api.md §11.1.
export async function GET() {
  let session;
  try {
    session = await requireSession();
  } catch (e) {
    if (e instanceof UnauthenticatedError) return apiError('UNAUTHENTICATED', 'Sign in required');
    throw e;
  }

  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const startOfYesterday = new Date(startOfToday);
  startOfYesterday.setDate(startOfYesterday.getDate() - 1);
  // Sparkline: last 7 days ending yesterday. We fetch day-bucket counts
  // via date_trunc. Day index 0 = 7 days ago, 6 = yesterday.
  const sparkStart = new Date(startOfToday);
  sparkStart.setDate(sparkStart.getDate() - 7);

  // Step D batch-2 P5: collapse 12 count queries into 3 (one per table)
  // using FILTER (WHERE …). Same data, ~75% fewer DB round-trips, less
  // pressure on the connection pool (esp. Neon serverless).

  // --- agents counts (current + previous active) ---
  const agentsCountP = db.execute(sql`
    select
      count(*) filter (where status = 'active')::int as c_active,
      count(*) filter (where status = 'active' and created_at < ${startOfToday})::int as p_active
    from agents
    where org_id = ${session.orgId}
  `);

  // --- tasks counts (3 current + 3 previous) ---
  const tasksCountP = db.execute(sql`
    select
      count(*) filter (where created_at >= ${startOfToday})::int as c_today,
      count(*) filter (where status = 'under_review')::int as c_under_review,
      count(*) filter (where status = 'completed')::int as c_completed,
      count(*) filter (where created_at >= ${startOfYesterday} and created_at < ${startOfToday})::int as p_today,
      count(*) filter (where status = 'under_review' and created_at < ${startOfToday})::int as p_under_review,
      count(*) filter (where status = 'completed' and completed_at < ${startOfToday})::int as p_completed
    from tasks
    where org_id = ${session.orgId}
  `);

  // --- a2a counts (2 current + 2 previous) ---
  const a2aCountP = db.execute(sql`
    select
      count(*) filter (where sender_approval_status = 'pending')::int as c_pending_sender,
      count(*) filter (where receiver_action_status = 'pending')::int as c_pending_receiver,
      count(*) filter (where sender_approval_status = 'pending' and created_at < ${startOfToday})::int as p_pending_sender,
      count(*) filter (where receiver_action_status = 'pending' and created_at < ${startOfToday})::int as p_pending_receiver
    from a2a_messages
    where org_id = ${session.orgId}
  `);

  // --- SPARKLINES: 7-day daily counts, oldest → yesterday ---
  // Query returns rows { day: Date, n: number } for each metric. We fill
  // missing days with 0 in JS. Run in parallel with the count queries above.
  const [agentsCountRes, tasksCountRes, a2aCountRes, sparkTasks, sparkCompleted, sparkUnderReview, sparkAgents] = await Promise.all([
    agentsCountP,
    tasksCountP,
    a2aCountP,
    db.execute<{ day: string; n: number }>(sql`
      select to_char(date_trunc('day', created_at), 'YYYY-MM-DD') as day,
             count(*)::int as n
      from tasks
      where org_id = ${session.orgId}
        and created_at >= ${sparkStart}
        and created_at < ${startOfToday}
      group by 1
      order by 1
    `),
    db.execute<{ day: string; n: number }>(sql`
      select to_char(date_trunc('day', completed_at), 'YYYY-MM-DD') as day,
             count(*)::int as n
      from tasks
      where org_id = ${session.orgId}
        and status = 'completed'
        and completed_at >= ${sparkStart}
        and completed_at < ${startOfToday}
      group by 1
      order by 1
    `),
    db.execute<{ day: string; n: number }>(sql`
      select to_char(date_trunc('day', created_at), 'YYYY-MM-DD') as day,
             count(*)::int as n
      from tasks
      where org_id = ${session.orgId}
        and status = 'under_review'
        and created_at >= ${sparkStart}
        and created_at < ${startOfToday}
      group by 1
      order by 1
    `),
    db.execute<{ day: string; n: number }>(sql`
      select to_char(date_trunc('day', created_at), 'YYYY-MM-DD') as day,
             count(*)::int as n
      from agents
      where org_id = ${session.orgId}
        and created_at >= ${sparkStart}
        and created_at < ${startOfToday}
      group by 1
      order by 1
    `),
  ]);

  const dayKeys: string[] = [];
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(sparkStart);
    d.setDate(sparkStart.getDate() + i);
    dayKeys.push(d.toISOString().slice(0, 10));
  }

  // Drizzle's db.execute returns a result object with `.rows` on postgres-js.
  // We normalise defensively — on some adapters it's an array directly.
  function toRows<T>(res: unknown): T[] {
    if (Array.isArray(res)) return res as T[];
    if (res && typeof res === 'object' && 'rows' in res) {
      return (res as { rows: T[] }).rows;
    }
    return [];
  }

  const num = (v: unknown): number => (typeof v === 'number' ? v : Number(v ?? 0)) || 0;

  const fill = (res: unknown): number[] => {
    const rows = toRows<{ day: string; n: number }>(res);
    const map = new Map(rows.map((r) => [r.day, num(r.n)]));
    return dayKeys.map((k) => map.get(k) ?? 0);
  };

  // First row of each FILTER-grouped count query.
  const a = toRows<Record<string, number | string | null>>(agentsCountRes)[0] ?? {};
  const t = toRows<Record<string, number | string | null>>(tasksCountRes)[0] ?? {};
  const m = toRows<Record<string, number | string | null>>(a2aCountRes)[0] ?? {};

  return apiOk({
    current: {
      activeAgents: num(a.c_active),
      tasksToday: num(t.c_today),
      underReview: num(t.c_under_review),
      completedTotal: num(t.c_completed),
      a2aPendingSender: num(m.c_pending_sender),
      a2aPendingReceiver: num(m.c_pending_receiver),
    },
    previous: {
      activeAgents: num(a.p_active),
      tasksToday: num(t.p_today),
      underReview: num(t.p_under_review),
      completedTotal: num(t.p_completed),
      a2aPendingSender: num(m.p_pending_sender),
      a2aPendingReceiver: num(m.p_pending_receiver),
    },
    sparklines: {
      tasksToday: fill(sparkTasks),
      completedTotal: fill(sparkCompleted),
      underReview: fill(sparkUnderReview),
      activeAgents: fill(sparkAgents),
    },
  });
}
