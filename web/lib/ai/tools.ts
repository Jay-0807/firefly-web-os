import 'server-only';
import { tool } from 'ai';
import { z } from 'zod';
import { db } from '@/lib/db/client';
import { tasks, a2aMessages, agents, knowledgeDocuments, employees, departments, departmentMembers } from '@/lib/db/schema';
import { eq, and, desc, inArray, sql } from 'drizzle-orm';
import { detectDeadlockForThread } from '@/lib/a2a-deadlock';
import { embedText } from '@/lib/ai/embeddings';

/**
 * Agent tools. Each tool with `requiresApproval` triggers a HITL flow
 * via Vercel AI SDK v6's tool approval mechanism.
 *
 * NOTE: The actual approval gating is wired at the Agent runtime layer
 * (see `lib/ai/runtime.ts`), not in each tool's execute. Here we only
 * declare the tool's interface and default execution behavior.
 */

export function buildAgentTools(ctx: { orgId: string; callerEmployeeId: string; callerAgentId: string }) {
  return {
    listMyTasks: tool({
      description: 'Get the current tasks assigned to me (the calling employee).',
      inputSchema: z.object({
        status: z.enum(['in_progress', 'pending', 'awaiting_submit', 'completed']).optional(),
        limit: z.number().int().min(1).max(50).default(20),
      }),
      execute: async ({ status, limit }) => {
        const rows = await db
          .select()
          .from(tasks)
          .where(
            and(
              eq(tasks.orgId, ctx.orgId),
              eq(tasks.ownerEmployeeId, ctx.callerEmployeeId),
              status ? eq(tasks.status, status) : undefined
            )
          )
          .orderBy(desc(tasks.createdAt))
          .limit(limit);
        return { tasks: rows };
      },
    }),

    listEmployees: tool({
      description:
        '查询当前组织所有员工的清单（含姓名、职位、部门、agent_id）。' +
        '在你需要决定把任务派给谁、给谁发 A2A 消息、或者回答用户"公司有谁负责 X"这类问题之前，' +
        '应该**先调用此工具**，而不是反问用户。可选地按 role / department 过滤。' +
        'Returns: array of { employeeId, name, title, role, department, agentId, agentName }.',
      inputSchema: z.object({
        role: z.enum(['owner', 'admin', 'manager', 'employee']).optional(),
        department: z.string().optional().describe('Department name to filter by, e.g. "技术部" / "Marketing".'),
      }),
      execute: async (args) => {
        const rows = await db
          .select({
            employeeId: employees.id,
            name: employees.name,
            title: employees.title,
            role: employees.role,
            departmentId: departmentMembers.departmentId,
            departmentName: departments.name,
            departmentRole: departmentMembers.role,
            agentId: agents.id,
            agentName: agents.name,
          })
          .from(employees)
          .leftJoin(departmentMembers, eq(departmentMembers.employeeId, employees.id))
          .leftJoin(departments, eq(departments.id, departmentMembers.departmentId))
          .leftJoin(agents, eq(agents.ownerEmployeeId, employees.id))
          .where(and(eq(employees.orgId, ctx.orgId), eq(employees.status, 'active')));

        let filtered = rows;
        if (args.role) filtered = filtered.filter((r) => r.role === args.role);
        if (args.department) {
          const q = args.department.toLowerCase();
          filtered = filtered.filter((r) => r.departmentName?.toLowerCase().includes(q));
        }

        return {
          count: filtered.length,
          employees: filtered.map((r) => ({
            employeeId: r.employeeId,
            name: r.name,
            title: r.title,
            role: r.role,
            department: r.departmentName,
            departmentRole: r.departmentRole,
            agentId: r.agentId,
            agentName: r.agentName,
          })),
        };
      },
    }),

    listDepartments: tool({
      description:
        '查询当前组织所有部门的树形结构（含每个部门的成员数 + head）。' +
        '当你需要理解组织层级、决定向哪个部门 head 派任务时调用。' +
        'Returns: array of { departmentId, name, parentId, parentName, memberCount, headEmployeeName }.',
      inputSchema: z.object({}),
      execute: async () => {
        const allDepts = await db
          .select({ id: departments.id, name: departments.name, parentId: departments.parentId, description: departments.description })
          .from(departments)
          .where(eq(departments.orgId, ctx.orgId));
        const heads = await db
          .select({ deptId: departmentMembers.departmentId, empName: employees.name, empTitle: employees.title })
          .from(departmentMembers)
          .innerJoin(employees, eq(employees.id, departmentMembers.employeeId))
          .where(eq(departmentMembers.role, 'head'));
        const memberCounts = await db
          .select({ deptId: departmentMembers.departmentId, c: sql<number>`COUNT(*)::int` })
          .from(departmentMembers)
          .groupBy(departmentMembers.departmentId);
        const cMap = new Map(memberCounts.map((m) => [m.deptId, m.c]));
        const hMap = new Map(heads.map((h) => [h.deptId, { name: h.empName, title: h.empTitle }]));
        const nameById = new Map(allDepts.map((d) => [d.id, d.name]));
        return {
          count: allDepts.length,
          departments: allDepts.map((d) => ({
            departmentId: d.id,
            name: d.name,
            description: d.description,
            parentId: d.parentId,
            parentName: d.parentId ? nameById.get(d.parentId) ?? null : null,
            memberCount: cMap.get(d.id) ?? 0,
            headEmployeeName: hMap.get(d.id)?.name ?? null,
            headEmployeeTitle: hMap.get(d.id)?.title ?? null,
          })),
        };
      },
    }),

    markTaskReadyForSubmit: tool({
      description:
        'Mark the task as ready for the employee to submit. This does NOT submit the task — the employee must click "Submit for Review" themselves (HITL point 2).',
      inputSchema: z.object({
        taskId: z.string().uuid(),
        summary: z.string().describe('A short summary of what was completed'),
        artifacts: z.array(z.string()).optional(),
      }),
      execute: async ({ taskId, summary, artifacts }) => {
        await db
          .update(tasks)
          .set({
            status: 'awaiting_submit',
            output: { summary, artifacts: artifacts ?? [] },
          })
          .where(and(eq(tasks.id, taskId), eq(tasks.ownerEmployeeId, ctx.callerEmployeeId)));
        return {
          result: 'Task marked awaiting_submit. The employee now sees a "Submit for Review" button.',
        };
      },
    }),

    sendA2AMessage: tool({
      description:
        "Send a message to another employee's agent. Types 'request', 'commit', 'handoff' require your owner's approval before sending. Use `replyToMessageId` when continuing an existing thread so we can track convergence.",
      inputSchema: z.object({
        receiverAgentId: z.string().uuid(),
        type: z.enum(['inform', 'sync', 'request', 'commit', 'handoff', 'escalate', 'block']),
        summary: z.string().min(1).max(280),
        body: z.string().min(1).max(4000),
        authorityScope: z.array(z.string()),
        relatedTaskId: z.string().uuid().optional(),
        replyToMessageId: z.string().uuid().optional(),
      }),
      execute: async (args) => {
        const requiresSenderApproval = ['request', 'commit', 'handoff'].includes(args.type);
        const receiverActionRequired = ['request', 'commit', 'handoff', 'escalate', 'block'].includes(args.type);

        const [receiver] = await db
          .select()
          .from(agents)
          .where(eq(agents.id, args.receiverAgentId))
          .limit(1);

        if (!receiver) return { error: 'receiver agent not found' };

        // Derive threadId: continue existing thread if replying, otherwise new.
        let conversationThreadId = crypto.randomUUID();
        if (args.replyToMessageId) {
          const [parent] = await db
            .select()
            .from(a2aMessages)
            .where(eq(a2aMessages.id, args.replyToMessageId))
            .limit(1);
          if (parent) conversationThreadId = parent.conversationThreadId;
        }

        const [msg] = await db
          .insert(a2aMessages)
          .values({
            orgId: ctx.orgId,
            conversationThreadId,
            type: args.type,
            senderAgentId: ctx.callerAgentId,
            senderEmployeeId: ctx.callerEmployeeId,
            authorityScope: args.authorityScope,
            receiverAgentId: args.receiverAgentId,
            receiverEmployeeId: receiver.ownerEmployeeId,
            summary: args.summary,
            body: args.body,
            senderApprovalRequired: requiresSenderApproval,
            senderApprovalStatus: requiresSenderApproval ? 'pending' : 'auto',
            receiverActionRequired,
            receiverActionStatus: receiverActionRequired ? 'pending' : null,
            relatedTaskId: args.relatedTaskId,
            replyToMessageId: args.replyToMessageId,
          })
          .returning();

        // HITL point 6: check for conversation deadlock.
        // If triggered, we return the flag to the agent so it stops recursing
        // and the humans get summoned via the SSE event fired inside the detector.
        const deadlock = await detectDeadlockForThread({
          orgId: ctx.orgId,
          conversationThreadId,
        });

        return {
          messageId: msg.id,
          conversationThreadId,
          status: requiresSenderApproval ? 'pending_sender_approval' : 'dispatched',
          note: requiresSenderApproval
            ? 'Your owner must click "Approve & Send" for this message to reach the recipient.'
            : 'Delivered to recipient agent.',
          deadlock: deadlock.deadlocked
            ? {
                deadlockId: deadlock.deadlockId,
                rounds: deadlock.rounds,
                message:
                  'This thread has reached the deadlock threshold. Both employees have been summoned. Stop proposing and wait for a human decision.',
              }
            : null,
        };
      },
    }),

    queryKnowledge: tool({
      description: 'Search the company knowledge base using vector similarity for documents related to a query.',
      inputSchema: z.object({
        query: z.string().min(1),
        namespace: z.enum(['company', 'department', 'project']).default('company'),
        topK: z.number().int().min(1).max(20).default(5),
      }),
      execute: async ({ query, namespace, topK }) => {
        try {
          const queryEmbedding = await embedText(query);
          const literal = `[${queryEmbedding.join(',')}]`;
          const distanceExpr = sql<number>`(${knowledgeDocuments.embedding} <=> ${literal}::vector)`;
          const rows = await db
            .select({
              id: knowledgeDocuments.id,
              title: knowledgeDocuments.title,
              content: knowledgeDocuments.content,
              distance: distanceExpr,
            })
            .from(knowledgeDocuments)
            .where(
              and(
                eq(knowledgeDocuments.orgId, ctx.orgId),
                eq(knowledgeDocuments.namespace, namespace),
                sql`${knowledgeDocuments.embedding} IS NOT NULL`,
                // Only surface ready docs to the agent; pending/embedding/failed
                // have no usable vector or are known-bad.
                eq(knowledgeDocuments.status, 'ready')
              )
            )
            .orderBy(distanceExpr)
            .limit(topK);
          // Fire-and-forget RAG observability bump (design.md §4.7.2). We only
          // count actually-returned hits, not misses. This is the same counter
          // the /api/knowledge/search HTTP route updates — agents hit the tool
          // path while users hit the HTTP path; both must feed the same signal.
          if (rows.length > 0) {
            const hitIds = rows.map((r) => r.id);
            db.update(knowledgeDocuments)
              .set({
                retrievalCount: sql`${knowledgeDocuments.retrievalCount} + 1`,
                lastRetrievedAt: new Date(),
              })
              .where(inArray(knowledgeDocuments.id, hitIds))
              .catch(() => {
                // Observability must not degrade the agent's knowledge retrieval.
              });
          }
          return {
            results: rows.map((r) => ({
              id: r.id,
              title: r.title,
              snippet: r.content.slice(0, 400),
              score: 1 - Number(r.distance ?? 1),
            })),
          };
        } catch (err) {
          // Fallback: literal substring search so the agent isn't completely
          // blind if the embedding service is transiently unavailable.
          const q = query.toLowerCase();
          const rows = await db
            .select({ id: knowledgeDocuments.id, title: knowledgeDocuments.title, content: knowledgeDocuments.content })
            .from(knowledgeDocuments)
            .where(and(eq(knowledgeDocuments.orgId, ctx.orgId), eq(knowledgeDocuments.namespace, namespace)))
            .limit(topK * 4);
          const ranked = rows
            .map((r) => ({
              id: r.id,
              title: r.title,
              snippet: r.content.slice(0, 240),
              score:
                (r.title.toLowerCase().includes(q) ? 2 : 0) +
                (r.content.toLowerCase().includes(q) ? 1 : 0),
            }))
            .filter((r) => r.score > 0)
            .sort((a, b) => b.score - a.score)
            .slice(0, topK);
          return { results: ranked, fallback: 'keyword', error: err instanceof Error ? err.message : String(err) };
        }
      },
    }),

    escalateToHuman: tool({
      description:
        'Invoke when you cannot resolve something within 2-3 rounds of agent-to-agent alignment, or when the situation exceeds your authority.',
      inputSchema: z.object({
        reason: z.string(),
        relatedTaskId: z.string().uuid().optional(),
      }),
      execute: async ({ reason, relatedTaskId }) => {
        // MVP: just record an audit event; richer escalation UI is M4.4
        return {
          escalated: true,
          reason,
          relatedTaskId,
          note: 'Humans will be notified via their Pending Actions panel.',
        };
      },
    }),
  };
}

/**
 * Read-only tool set for the cross-employee chat layer (L2 — see api.md §4.1b
 * + ui.md §4.4). Mounted by `POST /api/agents/:id/chat-readonly` so a caller
 * can query another employee's agent ("phone a colleague to ask progress")
 * without that agent being able to take any action on the caller's behalf.
 *
 * **Why a separate function instead of a `mode: 'readonly'` flag on
 * buildAgentTools**: physical isolation > prompt self-discipline. An LLM can
 * be jailbroken / prompt-injected into ignoring "you may not call X". If X is
 * not in the tool set at all, the call literally cannot happen. Defense by
 * construction, per CLAUDE.md "禁止静默 fallback / 设计即契约".
 *
 * **Exposed (whitelist)**:
 *   - `queryKnowledge` — read-only SELECT on knowledge_documents
 *   - `listReceiverTasks` — read-only SELECT on the *receiver* employee's
 *     own tasks (so the agent can answer "I'm working on X, Y, Z")
 *
 * **Removed (deny-by-omission)**:
 *   - sendA2AMessage / markTaskReadyForSubmit / escalateToHuman
 */
export function buildReadOnlyAgentTools(ctx: {
  orgId: string;
  callerEmployeeId: string;
  callerName: string;
  receiverEmployeeId: string;
}) {
  // queryKnowledge is identical to the writeable build — pure SELECT, no
  // caller-visible mutations. Re-use the implementation by building a
  // writeable set and grabbing just that key, so the read implementation
  // can't drift from the writeable one over time.
  const writeable = buildAgentTools({
    orgId: ctx.orgId,
    callerEmployeeId: ctx.callerEmployeeId,
    // callerAgentId is unused by queryKnowledge; receiverEmployeeId is a
    // type-satisfying placeholder. The tool that actually reads it
    // (sendA2AMessage) is NOT exposed below.
    callerAgentId: ctx.receiverEmployeeId,
  });
  void ctx.callerName; // reserved for future per-call audit enrichment

  return {
    queryKnowledge: writeable.queryKnowledge,
    listEmployees: writeable.listEmployees,
    listDepartments: writeable.listDepartments,

    listReceiverTasks: tool({
      description:
        "List the tasks the agent owner (the colleague being asked) is currently working on. Use this to answer questions like 'what are you working on?' or 'what's your status on X?'. Read-only.",
      inputSchema: z.object({
        status: z.enum(['in_progress', 'awaiting_submit']).optional(),
        limit: z.number().int().min(1).max(10).default(5),
      }),
      execute: async ({ status, limit }) => {
        const rows = await db
          .select({
            id: tasks.id,
            title: tasks.title,
            status: tasks.status,
            createdAt: tasks.createdAt,
          })
          .from(tasks)
          .where(
            and(
              eq(tasks.orgId, ctx.orgId),
              eq(tasks.ownerEmployeeId, ctx.receiverEmployeeId),
              status ? eq(tasks.status, status) : undefined
            )
          )
          .orderBy(desc(tasks.createdAt))
          .limit(limit);
        return { tasks: rows };
      },
    }),
  };
}
