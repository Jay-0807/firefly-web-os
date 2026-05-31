import 'server-only';
import { db } from '@/lib/db/client';
import { tasks } from '@/lib/db/schema';

/**
 * M1 v4.11 — Meeting report 的 actionItems 自动开 task
 *
 * Why this exists:
 *  meeting 报告的 actionItems 之前只是 JSON blob,没人去做。
 *  这是 PRD 第 3 大同步缺口 — 决议挂空中。
 *
 * Critical rules(对应 RULES.md 红线 2):
 *  - LLM 给的 ownerEmployeeId 可能 hallucinate → 必须约束到参会者列表
 *  - hallucinate 时 fallback CEO,再 fallback 第一个参会者,**不报错**
 *  - 全部 try/catch,task 写入失败不阻塞 meeting 主流程
 */

export type ActionItemInput = {
  ownerEmployeeId: string; // 可能 hallucinate
  description: string;
  deadline?: string | null; // ISO 字符串或 null
};

export type ParticipantInfo = {
  id: string;
  role: string | null; // 'owner' 表示 CEO
};

export async function createTasksFromActionItems(args: {
  orgId: string;
  meetingId: string;
  participants: ParticipantInfo[];
  actionItems: ActionItemInput[];
}): Promise<string[]> {
  const taskIds: string[] = [];
  const validIds = new Set(args.participants.map((p) => p.id));
  const ceo = args.participants.find((p) => p.role === 'owner');
  const fallback1 = ceo ?? args.participants[0];

  if (!fallback1) {
    console.warn('[actionitems-to-tasks] no participants, skip all actionItems');
    return taskIds;
  }

  for (const item of args.actionItems) {
    try {
      // owner 严格约束到参会者
      let ownerId: string;
      if (validIds.has(item.ownerEmployeeId)) {
        ownerId = item.ownerEmployeeId;
      } else {
        console.warn(
          `[actionitems-to-tasks] hallucinated owner=${item.ownerEmployeeId.slice(0, 8)}, fallback to ${fallback1.id.slice(0, 8)}`,
        );
        ownerId = fallback1.id;
      }

      // 把 deadline 拼到 description 里(task 表当前没有 deadline 列,M1 surgical 不加列)
      const description = item.deadline ? `${item.description}\n截止: ${item.deadline}` : item.description;

      const [row] = await db
        .insert(tasks)
        .values({
          orgId: args.orgId,
          title: item.description.slice(0, 200),
          description,
          ownerEmployeeId: ownerId,
          status: 'pending',
          sourceMeetingId: args.meetingId,
        })
        .returning({ id: tasks.id });

      taskIds.push(row.id);
    } catch (e) {
      console.error('[actionitems-to-tasks] insert failed:', e);
    }
  }

  console.log(
    `[actionitems-to-tasks] created ${taskIds.length}/${args.actionItems.length} tasks for meeting=${args.meetingId.slice(0, 8)}`,
  );
  return taskIds;
}
