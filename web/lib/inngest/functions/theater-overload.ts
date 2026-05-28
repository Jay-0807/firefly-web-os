import { inngest } from '../client';
import { db } from '@/lib/db/client';
import { employees, agents, tasks, organizations } from '@/lib/db/schema';
import { theaterOvertimeRequests } from '@/lib/db/schema/theater';
import { and, eq, gte, sql } from 'drizzle-orm';
import { publish } from '@/lib/event-bus';

const COOLDOWN_HOURS = 24;
const MIN_TASK_RATIO = 1.5; // top worker 完成任务数需 >= 平均的 1.5 倍

/**
 * 每分钟扫描所有租户的过劳员工：
 * - 找出近 7 天完成任务数最多的员工
 * - 若超均值 1.5×，且 24h 内未触发过 overtime → 创建加班申请
 * - 同时 publish theater.agent.state 让前端实时变红
 */
export const theaterOverloadDetector = inngest.createFunction(
  {
    id: 'theater-overload-detector',
    // P0/F2 (audit §P1): 这是 cron，单次失败不致命（下一分钟会再跑），但连续失败
    // 意味着过劳检测瘫痪 —— 西鸣验收期没人会注意到。retries 抗 transient
    // (DB blip / 网络抖动)；耗尽后 onFailure 不去标某张表（cron 跨租户、无单一
    // 对象），但要给运营广播一条"检测器异常"，让人去看 Inngest 控制台。
    // ⚠️ retries=3 在 LLM/DB 持续故障场景会放大压力——监控里需盯失败率。
    retries: 3,
    onFailure: async ({ event, error }) => {
      const errStr = String(error instanceof Error ? error.message : error).slice(0, 500);
      console.error('[theater-overload.onFailure] detector exhausted retries', errStr);

      // Cron 没有触发它的具体 orgId（它本身扫 organizations），所以 audit 和
      // SSE 都无法定向到单一租户。把失败信号广播到一个特殊 orgId='*'，订阅
      // 端可以决定是否展示给运维管理员；同时不做 audit 写入（audit 要 orgId）。
      try {
        publish({
          type: 'theater.overload.failed',
          orgId: '*',
          data: { error: errStr },
        });
      } catch (e) {
        console.error('[theater-overload.onFailure] publish failed', e);
      }

      // 显式不要 throw —— 会触发 dead letter，下一分钟的 cron tick 是
      // 我们更想要的"自愈"机制。
      void event;
    },
  },
  { cron: 'TZ=UTC */1 * * * *' }, // 每分钟
  async ({ step }) => {
    const orgs = await step.run('list-orgs', () => db.select().from(organizations));

    for (const org of orgs) {
      const empRows = await step.run(`emps-${org.id}`, () =>
        db.select().from(employees).where(eq(employees.orgId, org.id)),
      );
      if (empRows.length === 0) continue;

      const since = new Date(Date.now() - 7 * 24 * 3600 * 1000);
      const completionsByEmp = await step.run(`completions-${org.id}`, async () => {
        const rows = await db
          .select({
            ownerEmployeeId: tasks.ownerEmployeeId,
            count: sql<number>`count(*)::int`,
          })
          .from(tasks)
          .where(
            and(
              eq(tasks.orgId, org.id),
              eq(tasks.status, 'completed'),
              gte(tasks.completedAt, since),
            ),
          )
          .groupBy(tasks.ownerEmployeeId);
        return rows;
      });
      if (completionsByEmp.length === 0) continue;

      let top = completionsByEmp[0];
      for (const r of completionsByEmp) {
        if ((r.count ?? 0) > (top.count ?? 0)) top = r;
      }
      if (!top.ownerEmployeeId) continue;

      const totalCompleted = completionsByEmp.reduce((s, r) => s + (r.count ?? 0), 0);
      const avg = totalCompleted / Math.max(1, empRows.length);
      if ((top.count ?? 0) < avg * MIN_TASK_RATIO || (top.count ?? 0) < 3) continue;

      // 24h cooldown
      const cooldownSince = new Date(Date.now() - COOLDOWN_HOURS * 3600 * 1000);
      const recent = await step.run(`cooldown-${top.ownerEmployeeId}`, () =>
        db
          .select()
          .from(theaterOvertimeRequests)
          .where(
            and(
              eq(theaterOvertimeRequests.orgId, org.id),
              eq(theaterOvertimeRequests.fromEmployeeId, top.ownerEmployeeId!),
              gte(theaterOvertimeRequests.createdAt, cooldownSince),
            ),
          ),
      );
      if (recent.length > 0) continue;

      const reason = `近 7 天完成任务数 ${top.count}（团队均值 ${avg.toFixed(1)} 的 ${((top.count ?? 0) / Math.max(1, avg)).toFixed(1)} 倍）`;
      await step.run(`insert-overtime-${top.ownerEmployeeId}`, async () => {
        const [r] = await db
          .insert(theaterOvertimeRequests)
          .values({
            orgId: org.id,
            fromEmployeeId: top.ownerEmployeeId!,
            reason,
            triggerContext: {
              taskCountLast7d: top.count ?? 0,
              tokenUsageLast10min: 0,
              continuousWorkMin: 0,
            },
            status: 'pending',
          })
          .returning();
        publish({
          type: 'theater.overtime.walking',
          orgId: org.id,
          data: { requestId: r.id, fromEmployeeId: top.ownerEmployeeId! },
        });
        return r.id;
      });

      // 同步把这个员工 agent state 标为 overloaded
      const [emp] = empRows.filter((e) => e.id === top.ownerEmployeeId);
      if (emp) {
        const [a] = await db.select().from(agents).where(eq(agents.ownerEmployeeId, emp.id));
        if (a) {
          publish({
            type: 'theater.agent.state',
            orgId: org.id,
            data: { agentId: a.id, employeeId: emp.id, state: 'overloaded' },
          });
        }
      }
    }
    return { ok: true };
  },
);
