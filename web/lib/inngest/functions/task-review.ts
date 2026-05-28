import { and, eq } from 'drizzle-orm';
import { inngest } from '../client';
import { db } from '@/lib/db/client';
import { tasks, agents, employees, departments, departmentMembers } from '@/lib/db/schema';
import { runAiReview } from '@/lib/ai/review';
import { logAction } from '@/lib/audit';
import { publish } from '@/lib/event-bus';

/**
 * When a task is submitted for review (HITL point 2 fired), run the AI
 * reviewer agent to produce a recommendation, then persist it so the reviewer
 * human sees AI's suggestion before they make the final call (HITL point 3).
 */
export const reviewSubmittedTask = inngest.createFunction(
  {
    id: 'review-submitted-task',
    name: 'Run AI review for a submitted task',
    // P0/F2 (audit §P1): Anthropic 限流时 task-review 会无限退避、tasks.reviewStatus
    // 永远停在 'not_started' → 前端无任何提示 → 西鸣验收期所有任务卡死。
    // 加 retries 让 transient 限流自愈；retries 耗尽走 onFailure，把
    // reviewStatus 切到 'review_failed'，写 audit log，发 SSE，让人工接管。
    // ⚠️ retries=3 在持续限流场景会放大 LLM 费用——监控里需盯 review_failed/小时。
    retries: 3,
    onFailure: async ({ event, error }) => {
      // Inngest 给 onFailure 的 event 是 `inngest/function.failed` 包装事件，
      // 原始 trigger event 在 event.data.event 上。
      const original = (event.data as { event: { data: { orgId: string; taskId: string } } }).event;
      const orgId = original.data.orgId;
      const taskId = original.data.taskId;
      const errStr = String(error instanceof Error ? error.message : error).slice(0, 500);

      // 不要 throw —— onFailure 抛出会触发 dead letter 并丢失下面这些副作用。
      try {
        await db
          .update(tasks)
          .set({ reviewStatus: 'review_failed' })
          .where(eq(tasks.id, taskId));
      } catch (e) {
        console.error('[task-review.onFailure] update reviewStatus failed', e);
      }

      try {
        await logAction({
          orgId,
          actorType: 'system',
          actorId: taskId,
          action: 'task.review_failed',
          resource: 'task',
          resourceId: taskId,
          payload: { error: errStr },
        });
      } catch (e) {
        console.error('[task-review.onFailure] logAction failed', e);
      }

      try {
        publish({
          type: 'review.failed',
          orgId,
          data: { taskId, error: errStr },
        });
      } catch (e) {
        console.error('[task-review.onFailure] publish failed', e);
      }
    },
  },
  { event: 'task/submitted' },
  async ({ event, step }) => {
    const { orgId, taskId } = event.data;

    // -------------------------------------------------------------
    // Step 1: load task + owner + reviewer context
    // -------------------------------------------------------------
    const context = await step.run('load-review-context', async () => {
      const [task] = await db
        .select()
        .from(tasks)
        .where(and(eq(tasks.orgId, orgId), eq(tasks.id, taskId)))
        .limit(1);
      if (!task) throw new Error(`task ${taskId} not found`);

      const [owner] = task.ownerEmployeeId
        ? await db.select().from(employees).where(eq(employees.id, task.ownerEmployeeId)).limit(1)
        : [null];

      // Find reviewer = department head of owner's primary department.
      // Fallback: any admin/owner in the org.
      let reviewerEmployee: typeof employees.$inferSelect | null = null;
      if (owner) {
        const memberships = await db
          .select()
          .from(departmentMembers)
          .where(eq(departmentMembers.employeeId, owner.id));
        for (const m of memberships) {
          const [head] = await db
            .select({ emp: employees })
            .from(departmentMembers)
            .innerJoin(departments, eq(departmentMembers.departmentId, departments.id))
            .innerJoin(employees, eq(departmentMembers.employeeId, employees.id))
            .where(
              and(
                eq(departmentMembers.departmentId, m.departmentId),
                eq(departmentMembers.role, 'head')
              )
            )
            .limit(1);
          if (head && head.emp.id !== owner.id) {
            reviewerEmployee = head.emp;
            break;
          }
        }
      }
      if (!reviewerEmployee) {
        const orgLeaders = await db
          .select()
          .from(employees)
          .where(and(eq(employees.orgId, orgId), eq(employees.role, 'owner')))
          .limit(1);
        reviewerEmployee = orgLeaders[0] ?? null;
      }

      const [reviewerAgent] = reviewerEmployee
        ? await db
            .select()
            .from(agents)
            .where(eq(agents.ownerEmployeeId, reviewerEmployee.id))
            .limit(1)
        : [null];

      return { task, owner, reviewerEmployee, reviewerAgent };
    });

    if (!context.reviewerEmployee || !context.reviewerAgent) {
      // No reviewer resolvable — record and stop. Task stays in under_review
      // so a human owner/admin will see it in the dashboard and resolve manually.
      await step.run('log-no-reviewer', async () => {
        await logAction({
          orgId,
          actorType: 'system',
          actorId: taskId,
          action: 'task.review.no_reviewer_found',
          resource: 'task',
          resourceId: taskId,
        });
      });
      return { skipped: 'no-reviewer' };
    }

    // -------------------------------------------------------------
    // Step 2: run AI review
    // -------------------------------------------------------------
    const review = await step.run('run-ai-review', async () => {
      return runAiReview({
        reviewerAgentName: context.reviewerAgent!.name,
        reviewerEmployeeName: context.reviewerEmployee!.name,
        reviewerTitle: context.reviewerEmployee!.title ?? 'Reviewer',
        subordinateName: context.owner?.name ?? 'Unknown employee',
        taskTitle: context.task.title,
        taskDescription: context.task.description ?? '',
        output: context.task.output,
      });
    });

    // -------------------------------------------------------------
    // Step 3: persist + publish
    // -------------------------------------------------------------
    await step.run('persist-review', async () => {
      await db
        .update(tasks)
        .set({
          reviewStatus: review.decision === 'pass' ? 'ai_proposed_pass' : 'ai_proposed_fail',
        })
        .where(eq(tasks.id, taskId));

      await logAction({
        orgId,
        actorType: 'agent',
        actorId: context.reviewerAgent!.id,
        action: 'task.review.ai_proposed',
        resource: 'task',
        resourceId: taskId,
        payload: review,
      });
    });

    publish({
      type: 'review.ai_proposed',
      orgId,
      data: {
        taskId,
        proposal: review.decision,
        reason: review.reason,
      },
    });

    return {
      taskId,
      decision: review.decision,
      confidence: review.confidence,
      reviewerEmployeeId: context.reviewerEmployee.id,
    };
  }
);
