# E-Commerce-MultiHuman-MultiAgent-OS — API 设计（Phase 4）

> **风格**：REST (Next.js Route Handlers) + SSE（实时）+ Google A2A Protocol（agent 互操作）
> **认证**：Better Auth session cookie
> **响应格式**：JSON，错误用 `{ error: { code, message, details? } }`
> **分页**：游标分页（`?cursor=...&limit=50`）

---

## 1. 通用约定

### 1.1 Response schema

```typescript
// 成功
type ApiSuccess<T> = { data: T; meta?: { nextCursor?: string; total?: number } };

// 错误
type ApiError = {
  error: {
    code: string;        // e.g. "FORBIDDEN", "NOT_FOUND", "VALIDATION_FAILED"
    message: string;     // 人类可读
    details?: unknown;
  };
};
```

### 1.2 HTTP 状态码

| 码 | 用途 |
|---|---|
| 200 | OK |
| 201 | Created |
| 204 | No Content（删除） |
| 400 | 验证失败 |
| 401 | 未认证 |
| 403 | 无权限 |
| 404 | 不存在 |
| 409 | 冲突（e.g. 重复激活） |
| 429 | 速率限制 |
| 500 | 服务端错误 |

### 1.3 认证

- 除 `/api/auth/*` 和 `/api/a2a/well-known/*` 外，所有端点需要 Better Auth session
- 服务端中间件 `auth.api.getSession({ headers })` 校验
- 多租户：所有资源查询强制带 `orgId`

---

## 2. 认证与用户（Better Auth 内置）

Better Auth 提供：
- `POST /api/auth/sign-up/email`
- `POST /api/auth/sign-in/email`
- `POST /api/auth/sign-out`
- `GET  /api/auth/session`
- `POST /api/auth/forget-password`
- `POST /api/auth/reset-password`

OAuth（V0.2）：GitHub/Google/Microsoft providers

---

## 3. 组织管理（OrgModule）

### 3.1 Organizations

```
POST   /api/org/provision           # 首次注册后初始化组织 + 首个 employee(owner)
GET    /api/org/tree                # 扁平节点 + 部门层级，支持 ?view=department|project
```

**Request `POST /api/org/provision`**:
```typescript
{ orgName: string; userName: string }
```
**Response**:
```typescript
{ data: { org: Organization; emp: Employee } }
```

**`GET /api/org/tree?view=department|project&projectId=<uuid>`**:
- `view=department` (默认): 返回组织的完整 employees + departments + 所属关系
- `view=project&projectId=<uuid>`: 仅返回该项目成员,附 projectRole
- 缺省项目 id 时自动选一个 active 项目

> 当前用户组织信息可直接从 session 读取 (`lib/session.ts::getAppSession()`),无需独立端点。

### 3.2 Employees

```
GET    /api/employees                     # 列表
POST   /api/employees                     # 新增
GET    /api/employees/:id
PATCH  /api/employees/:id
DELETE /api/employees/:id                 # 归档（soft delete）
```

Request body (POST):
```typescript
{
  name: string;
  email: string;
  title: string;
  departmentId?: string;
  userId?: string;  // 关联 Better Auth user
}
```

### 3.3 Departments

```
GET    /api/departments                    # 树结构
POST   /api/departments
PATCH  /api/departments/:id
DELETE /api/departments/:id
POST   /api/departments/:id/members        # 添加成员
DELETE /api/departments/:id/members/:eid
```

### 3.4 Projects

```
GET    /api/projects                       # 列表，支持 ?status=active
POST   /api/projects
GET    /api/projects/:id
PATCH  /api/projects/:id
DELETE /api/projects/:id
POST   /api/projects/:id/members
DELETE /api/projects/:id/members/:eid
```

### 3.5 组织导入（核心场景 W1，拆成 parse + commit 双端点）

**为什么拆**：导入流程包含强制 HITL——AI 解析出的候选必须由管理员预览、修改、
选账号模式之后才能真正落库。单端点无法表达这种"解析≠持久化"的分离。

#### `POST /api/org/import/parse`

只调 Claude 解析,不做任何写入。

Request:
```typescript
{
  source: 'image' | 'document' | 'natural_language';
  payload: {
    imageUrl?: string;          // 公开 HTTP(S) URL
    imageDataUrl?: string;      // base64 data URL,来自浏览器拖拽/点选的本地文件
    documentText?: string;      // 任意文本 ≤ 30k 字符
    description?: string;       // 自然语言描述 ≤ 10k 字符
  };
}
```

Response:
```typescript
{
  data: {
    parseResult: {
      departments: Array<{ name: string; parent?: string; description?: string }>;
      employees: Array<{
        name: string;
        email: string;      // always lowercase ASCII (enforced by prompt)
        title: string;
        department: string;
        role: 'owner' | 'admin' | 'manager' | 'employee';
      }>;
    };
  };
}
```

图片处理:
- 前端本地文件: Canvas 压缩至 2048px 长边 → base64 data URL → JSON 传输
- 公开 URL: 直接传给 Claude Vision
- 两者都走 `generateObject` + zod schema 强结构化

#### `POST /api/org/import/commit`

把(可能已被管理员编辑过的)候选结果落库,同时按 accountMode 创建/绑定 Better Auth 账号。

Request:
```typescript
{
  departments: Array<{ name: string; parent?: string | null; description?: string | null }>;
  employees: Array<{
    name: string;
    email: string;
    title: string;
    department: string;
    role: 'owner' | 'admin' | 'manager' | 'employee';
    accountMode: 'create' | 'bind' | 'none';
    // create  → Better Auth signUpEmail,生成一次性初始密码
    // bind    → 按 email 精确匹配已存在的 user,关联 userId
    // none    → 仅作为组织记录,userId=null,无法登录
  }>;
}
```

Response:
```typescript
{
  data: {
    createdEmployeeIds: string[];
    credentials: Array<{
      employeeName: string;
      email: string;
      password?: string;          // 仅 accountMode='create' 且成功时返回,一次性
      status: 'created' | 'bound' | 'no_login' | 'error';
      error?: string;
    }>;
  };
}
```

**关键语义**:
- Commit **一次性**返回明文密码——刷新后拿不回,管理员必须当场复制/下载 CSV
- 所有 email 在 commit 前经过 `lib/auth-provisioning::normalizeEmail()` 统一小写,
  避免 "大小写导致 user 建了但 employee 找不到" 的 false negative 错误
- 单个员工的 provisioning 错误不会阻塞其他员工——逐行记录 status,管理员可重试
- commit 事务内自动为每位员工建一个 draft agent (status='draft',需管理员显式激活)

---

## 4. Agent（AgentModule）

```
GET    /api/agents                         # 列表，按 ownerEmployeeId 过滤
POST   /api/agents                         # 创建（status=draft）
GET    /api/agents/:id
PATCH  /api/agents/:id                     # 更新配置
POST   /api/agents/:id/activate            # 管理员激活（HITL 点 8）
POST   /api/agents/:id/pause               # 暂停
POST   /api/agents/:id/archive             # 归档
GET    /api/agents/:id/stats               # 统计
GET    /api/agents/:id/details             # drawer mini-dashboard 聚合（轮次 3 扩展）
```

### 4.0 GET `/api/agents/:id/details`（轮次 3 扩展）

为 `/organization` drawer 的 mini-dashboard 服务的聚合端点。一次请求拿全所有 drawer 需要的数据，避免 N 次 fetch（drawer 打开/切换员工不应该有 6 个 spinner）。

Response:

```typescript
{
  agent: {
    id, name, model, status, systemPrompt,
    representationBoundary, activatedAt, createdAt
  },
  owner: { id, name, email, title, role, avatarUrl } | null,
  skills: Array<{ id, name, description, version, source, enabled }>,
  stats: {                    // 既有
    total, inProgress, underReview, returned,
    completed, escalated, lastActivity
  },
  // —— 轮次 3 新增 ——
  weekly: {
    completedToday: number,   // tasks.completedAt >= 今日 00:00
    completedThisWeek: number,// tasks.completedAt >= 本周一 00:00
    a2aSentThisWeek: number,  // 作为 senderEmployeeId
    a2aReceivedThisWeek: number
  },
  sparkline7d: number[],      // 长度 7 的数组（旧→新），每天 task created 数；用于 drawer 顶部 sparkline
  recentTasks: Array<{        // limit 5，按 createdAt desc，过滤 status in (in_progress, awaiting_submit, under_review)
    id: string,
    title: string,
    status: string,
    createdAt: string         // ISO
  }>,
  recentActivity: Array<{     // limit 5，混合 task + a2a，按 ts desc
    kind: 'task_created' | 'task_submitted' | 'task_completed' | 'a2a_sent' | 'a2a_received',
    ts: string,               // ISO
    title: string,            // task title 或 a2a summary
    counterpart?: string      // a2a 类型时显示对方名字
  }>
}
```

字段语义：
- `sparkline7d` 用 Postgres `date_trunc('day', tasks.created_at)` 聚合，按 agent 过滤
- `recentTasks` 与 `stats.inProgress + underReview` 概念一致，但是给出**具体题目**而非数字
- `recentActivity` 是**事件流**，混合 task lifecycle + a2a 收发，给管理员"这个员工最近在干什么"的瞥视

权限：与 `GET /api/agents/:id` 同——同 org 即可读。无写操作。

### 4.0a GET `/api/agents/:id/threads`（2026-04-25 新增 — agent mesh 视图）

为 my-agent 工作台 Tab 2（Agent 间对话）服务的聚合端点。返回**该 agent 参与过的所有 a2a thread**（作为 sender 或 receiver），按最近活跃排序，每个 thread 附带最新一条消息 + 参与方姓名 + 消息总数。

权限：
- agent 的 owner employee → 可查
- session.role ∈ owner/admin/auditor → 可查（监督场景）
- 其他 → 403

Response:

```typescript
{
  agentId: string,
  threads: Array<{
    threadId: string,
    messageCount: number,
    lastActiveAt: string,         // ISO
    latest: {
      id: string,
      type: 'inform' | 'sync' | 'request' | 'commit' | 'handoff' | 'escalate' | 'block',
      summary: string | null,
      senderEmployeeName: string | null,
      senderAgentName: string | null,
      receiverEmployeeName: string | null,
      receiverAgentName: string | null,
      isMine: boolean,           // sender = 这个 agent
      kind: string | null,        // structuredData.kind（'sop_meeting' | 'sop_meeting_synthesis' | null）
      sopName: string | null,     // 仅当 kind 系列存在
    },
  }>,
}
```

实现要点：
- DISTINCT conversation_thread_id WHERE orgId AND (senderAgentId=:id OR receiverAgentId=:id)
- 对每个 thread 取 ORDER BY createdAt DESC LIMIT 1（在内存里 group 也可以；线上数据量小）
- 批量 join employees + agents 取名字（一次性 query）
- 不分页（MVP — 单个 agent 通常 < 100 个 thread）

### 4.0b POST `/api/a2a/messages/:id/accept` 行为变更（2026-04-25）

**变更**：accept 决策成功 update 后，**fire-and-forget 触发 receiver agent 的非交互式 chat**。这是把 W5 协议层闭环延伸到运行时闭环的关键修复。

**Body schema 扩展**：
```typescript
{
  decision: 'accept' | 'reject',
  note?: string,           // ≤2000 chars
  autoDispatch?: boolean,  // 默认 true；仅在 accept 决策下生效
}
```

**新增逻辑**（accept 分支末尾）：
```typescript
if (parsed.data.decision === 'accept' && parsed.data.autoDispatch !== false) {
  setImmediate(() => {
    void runReceiverAutoDispatch(id, session.orgId);
  });
}
return apiOk(updated);
```

`runReceiverAutoDispatch` 在 `lib/ai/auto-dispatch.ts` 实现：
1. SELECT 该 a2a message + receiver agent + receiver employee + organization + sender employee（拼 framing 用）
2. receiver agent 缺失或 status !== 'active' → 写 audit log "skipped" + return（不是错误）
3. system = `buildAgentSystemPrompt({ agent: receiver, owner: receiverEmployee, organization })`
4. user prompt（framing）：
   ```
   你（{receiverAgent.name}，{receiverEmployee.name} 的代表）刚刚收到一条来自 {senderEmployee.name}（{senderEmployee.title}）的 {type.toUpperCase()} 消息。
   
   标题：{summary}
   正文：{body}
   会话 thread id：{threadId}
   原消息 id：{messageId}
   
   请阅读并决定如何处理。可用工具：
   - sendA2AMessage（用 replyToMessageId={messageId} 回复 sender）
   - queryKnowledge（查公司知识库）
   - listMyTasks（查自己的待办）
   - escalateToHuman（自己拿不准时召唤人）
   
   若你认为只需要确认收到、无需进一步动作，调用 sendA2AMessage type='inform' 简短回复即可。
   若你的回复是承诺/请求/移交，注意 sender approval 会自动触发——你不需要绕过。
   ```
5. `await generateText({ model: aiModel(receiver.model), system, prompt, tools: buildAgentTools({ orgId, callerEmployeeId: receiverEmployee.id, callerAgentId: receiver.id }), stopWhen: stepCountIs(4) })`
6. logAction: `a2a.auto_dispatch.complete` payload `{ steps, toolCallCount, finishReason }`
7. **永不 throw**——所有 catch 都进 logAction `a2a.auto_dispatch.failed`

**死循环兜底**：sendA2AMessage tool 内既有 `detectDeadlockForThread` 调用不绕过；auto-dispatch 路径下 receiver 触发的回复仍走该 detector。

**HITL 不破**：receiver agent 若调 sendA2AMessage type='request'/'commit'/'handoff'，tool 内 `requiresSenderApproval` 会自动设 senderApprovalStatus='pending'——receiver 的 owner（即 receiver employee）必须 HITL 批准才能真发出。auto-dispatch 不绕过任何 HITL 点。

**架构选择 setImmediate vs Inngest**：选 setImmediate。理由：(a) knowledge-pipeline 已是同模式；(b) ideation §6 多次披露"MVP 不引 Inngest 给即时任务，避免依赖反转"；(c) 单次 dispatch 数秒级，不需要 retry/durable 队列。Inngest 当前仅 task-review/theater-meeting/theater-overload 在用——前者是任务审核（需要 step 编排），后两者是 firefly-theater 范畴。

**设计漂移**：见 ideation §6 "2026-04-25 · Agent mesh 可视化 + Accept 自动派发 + 团队讨论 transcript 持久化" 完整记录。

### 4.1 Agent chat（流式对话）

```
POST   /api/agents/:id/chat
```

Request:
```typescript
{
  messages: UIMessage[];   // AI SDK v6 UIMessage 格式
  taskId?: string;         // 关联任务
  attachments?: Attachment[];
}
```

Response: **SSE 流**（AI SDK v6 `toUIMessageStreamResponse`）

服务端实现骨架：
```typescript
import { streamText, ToolLoopAgent } from 'ai';

const agent = new ToolLoopAgent({
  model: 'anthropic/claude-sonnet-4.6',  // via AI Gateway
  system: buildSystemPrompt(agentConfig, employee),
  tools: {
    // 业务工具
    submitTaskForReview: { ... },
    sendA2AMessage: { ... },      // 需要 HITL 审批
    queryKnowledge: { ... },
    ...
  },
  // AI SDK v6 HITL 审批
  toolApproval: {
    beforeCall: async (call) => {
      if (call.tool.requiresApproval) {
        return { action: 'pending_user_approval', approvalContext: {...} };
      }
      return { action: 'proceed' };
    }
  }
});
return agent.streamText({ messages }).toUIMessageStreamResponse();
```

**权限**：当前 chat 端点是 **owner-only** —— `agent.ownerEmployeeId !== session.employeeId → 403`。这是 L1 语义（"我和我自己的 agent"）的契约。跨员工对话用 §4.1b 的只读端点。

### 4.1b POST `/api/agents/:id/chat-readonly`（2026-04-25 新增 — Tab 2 重构）

为 my-agent Tab 2「我↔其他员工 agent 直对话」服务（ui.md §4.4 重构）。**只读语义层 L2** — 调用者可以是 receiver agent owner 之外的同 org 员工，但 agent 不能调用任何会改状态的工具。

**与 §4.1 的差异表**：

| 维度 | §4.1 `/chat`（owner-only） | §4.1b `/chat-readonly`（cross-employee） |
|---|---|---|
| 调用者权限 | 必须是 agent owner | 同 org 任意 active employee（排除 owner 自己——自问应走 §4.1） |
| receiver agent 状态 | 必须 `active` | 必须 `active` |
| system prompt | `buildAgentSystemPrompt` | 同 + **prepend** 只读 banner（caller 身份 + 写操作禁令） |
| tool 集合 | `buildAgentTools`（含 sendA2AMessage / markTaskReadyForSubmit / escalateToHuman / queryKnowledge / listMyTasks） | **`buildReadOnlyAgentTools`**（仅 `queryKnowledge` + `listReceiverTasks`） |
| stepCountIs | 10 | 3（限制 1 工具调用 + 1 回答） |
| 持久化 | UI 客户端按需 | **零** chat 持久化；audit_log 一条 `agents.chat_readonly.opened` |
| 进 a2a_messages | ❌ | ❌（与 §4.1 同） |

**Request**：
```typescript
{
  messages: UIMessage[];   // AI SDK v6 UIMessage
}
```

**Response**：SSE 流（同 §4.1）。

**错误**：
- `UNAUTHENTICATED` 401 — 无 session
- `NOT_FOUND` 404 — receiver agent 不存在或不在同 org
- `FORBIDDEN` 403 — caller === receiver.ownerEmployeeId（自己问自己应走 Tab 1）
- `AGENT_NOT_ACTIVE` 400 — receiver agent paused/archived

**只读 banner（system prompt 注入）**：

```text
[只读模式 / READ-ONLY MODE]
当前是 {callerName}（来自 {callerDept}）与你的临时只读对话。
你只能：回答问题、说明工作进度、提供事实信息、给出建议。
**严格禁止**：调用任何会创建/修改/发送的工具（sendA2AMessage / markTaskReadyForSubmit / 等）。
你的 tool 集合本来就只暴露只读工具——即使用户要求执行操作，也礼貌拒绝并建议他/她去 /messages 走 A2A 流程发起正式请求。
```

**为什么不只靠 prompt 自律 — 必须工具集物理隔离**：LLM 可能受 prompt injection / 用户花式劝说而违反 system prompt。物理上只挂只读工具是双保险：即使 LLM 被劝服"我现在要调 sendA2AMessage"，工具不存在调用会失败。这是安全 by construction，符合 CLAUDE.md "禁止静默 fallback / 设计即契约"。

**lib/ai/tools.ts 新增 `buildReadOnlyAgentTools(ctx)`**：

```typescript
export function buildReadOnlyAgentTools(ctx: {
  orgId: string;
  callerEmployeeId: string;        // 仅用于 audit/log
  callerName: string;              // 仅用于错误信息
  receiverEmployeeId: string;      // listReceiverTasks 的 owner
}) {
  return {
    queryKnowledge: tool({ /* 复用现有 — 纯 SELECT */ }),
    listReceiverTasks: tool({
      description: '列出 receiver employee 自己当前在做的任务（让 caller 了解进度）',
      inputSchema: z.object({
        status: z.enum(['in_progress', 'awaiting_submit']).optional(),
        limit: z.number().int().min(1).max(10).default(5),
      }),
      execute: async ({ status, limit }) => {
        const rows = await db.select().from(tasks).where(
          and(
            eq(tasks.orgId, ctx.orgId),
            eq(tasks.ownerEmployeeId, ctx.receiverEmployeeId),
            status ? eq(tasks.status, status) : undefined,
          )
        ).orderBy(desc(tasks.createdAt)).limit(limit);
        return { tasks: rows.map(r => ({ id: r.id, title: r.title, status: r.status, createdAt: r.createdAt })) };
      },
    }),
  };
}
```

**显式不暴露**：`sendA2AMessage` / `markTaskReadyForSubmit` / `escalateToHuman`。

**审计**：在 streamText 启动前 `logAction({ orgId, actorType: 'human', actorId: callerEmployeeId, action: 'agents.chat_readonly.opened', resource: 'agent', resourceId: agentId, payload: { callerName, receiverEmployeeId, receiverAgentName, messageCount: messages.length } })`。失败不阻塞 chat。

**设计漂移记录**：见 ideation.md §6 "2026-04-25 · Tab 2 重构（A2AThreadPanel → CrossAgentChatPanel）+ 新增 chat-readonly 只读端点"。

---

## 5. Skills（SkillModule）

```
GET    /api/skills                         # ?source=company|personal|public
POST   /api/skills
GET    /api/skills/:id
PATCH  /api/skills/:id                     # 新 version
DELETE /api/skills/:id                     # 弃用
POST   /api/skills/:id/assign/:agentId     # 绑定到 agent
DELETE /api/skills/:id/assign/:agentId

# 2026-04-25 新增（自动初始化员工技能）
POST   /api/agents/match-skills            # LLM 语义匹配，返回推荐（不写库）
POST   /api/agents/skills/batch-assign     # 批量 upsert agent_skills
```

Skill 格式（Anthropic Agent Skills 兼容）：
```
---
name: sales-cold-outreach
description: B2B cold outreach call script
version: 2
---

# Sales Cold Outreach Script

## Instructions
...
```

### 5.1 公共预置技能库（lib/skills-default.ts）

`ensureBaselineSkills(tx, orgId)` 在 `/api/org/save` 事务里被调用，把 ~30 条预置 markdown skill 以 `source='company' + orgId=<thisOrg>` 形式 idempotent 插入。覆盖角色（每角色 1-3 条）：

- **C-suite**: ceo-strategy / cfo-budget / cto-architecture / coo-ops / cmo-brand
- **销售**: sales-outreach / sales-discovery-call / customer-success-onboarding
- **市场**: marketing-campaign / brand-messaging / content-editorial / growth-experiment
- **工程**: engineering-tech-spec / backend-api-review / frontend-ui-review / devops-deploy / qa-testplan / security-incident
- **产品**: product-prd / product-design-critique / ui-ux-spec
- **运营**: ops-process / customer-support-triage
- **职能**: hr-job-spec / recruiting-screen / finance-month-close / legal-contract-review / it-support-ticket / admin-purchase-order

每条 skill body 是 100-300 字 markdown，含 `## 触发条件` + `## 任务步骤` + `## 输出标准` 三段结构。`source='company'` 而非 `source='public'`：保留现有 RBAC 与 override 链不变（personal > company > public），允许管理员事后编辑。

### 5.2 默认绑定（defaultSkillsForRole）

`/api/org/save` 写新 employee 时调 `defaultSkillsForRole(role)` 拿默认绑定列表——所有角色至少绑 task-triage + handoff-to-human 这两条 baseline。**不**做岗位语义匹配——那是 §5.3 的工作（HITL 触发，非自动）。

### 5.3 POST /api/agents/match-skills（2026-04-25 新增）

**权限**：owner | admin | manager（与 batch-assign 同）。其他角色 403。

**Request body**：
```typescript
{
  employeeIds?: string[];   // 可选；不传 = 当前 org 所有 status='active' 员工
}
```

**前置校验**：
- 候选 employees 必须在 session.orgId
- LLM 候选池 = source='company' + orgId=session.orgId 的所有 skill
- 候选池为空 → 返回 `{ data: { assignments: [] }, meta: { warning: 'no_company_skills' } }`，前端提示
- AI_GATEWAY_API_KEY 未配 → 返回 `{ error: { code: 'INTERNAL_ERROR', message: 'AI disabled' } }` 500

**处理流**：
1. 拉 employees + 各自 agent.id（join agents on ownerEmployeeId）+ 现有 agent_skills（用于排除已绑过的）
2. 拉候选池 skills（id / name / description）
3. 构造 system prompt：明确"按职责语义而非字符串匹配"+ 每人 ≤5 个 + reasoning ≤200 字
4. 单次 `generateObject({ model: aiModel('anthropic/claude-haiku-4-5'), schema: AssignmentsSchema, system, prompt })`，30s timeout（AbortController）

   **模型选择记录**：原方案选 `google/gemini-2.5-flash`（更便宜），但 verify-skill-init 实测 gemini-flash 在嵌套结构化输出（assignments[].skillIds[] 套两层）下经常 throw "response did not match schema"。Claude Haiku 4.5 在同 prompt 下稳定通过 zod schema，价格相近，故切换。Gateway 端口可后续无 code 更换。
5. 后处理：过滤掉已绑定的 skillId（避免推荐重复）+ 验证返回的 skillId 都在候选池

**Zod schema**：
```ts
const AssignmentsSchema = z.object({
  assignments: z.array(z.object({
    employeeId: z.string(),
    employeeName: z.string(),       // verification echo
    employeeTitle: z.string(),
    skillIds: z.array(z.string()).max(5),
    reasoning: z.string().max(200),
  })),
});
```

**Response 200**：
```typescript
{
  data: {
    assignments: Array<{
      employeeId: string;
      employeeName: string;
      employeeTitle: string;
      agentId: string | null;       // null 当 employee 还没 draft agent（理论不发生）
      currentSkillIds: string[];    // 已绑定的 skillId（用于前端展示"已有 N 条"）
      recommendedSkillIds: string[];
      reasoning: string;
    }>;
    candidatePool: Array<{ id: string; name: string; description: string | null }>;
  };
}
```

**Errors**：`UNAUTHENTICATED` 401 / `FORBIDDEN` 403 / `INTERNAL_ERROR` 500（LLM gateway 错误 / timeout）

### 5.4 POST /api/agents/skills/batch-assign（2026-04-25 新增）

**权限**：owner | admin | manager。

**Request body**：
```typescript
{
  assignments: Array<{
    agentId: string;
    skillIds: string[];     // upsert（enabled=true）；空数组 = 不动该 agent
  }>;
}
```

**校验**：
- 每个 agentId 必须 orgId=session.orgId
- 每个 skillId 必须 (orgId=session.orgId AND source IN ('company','personal')) OR (orgId IS NULL AND source='public')
- 单次 ≤200 个 (agent, skill) 对，超过 400 `VALIDATION_FAILED`

**事务行为**：
1. 单 db.transaction：对每个 (agentId, skillId) 跑 upsert（如已存在则 set enabled=true，不存在则 insert）
2. 写一条 audit log `skill.batch-assign` payload={ agentCount, totalAssignments }

**Response 200**：
```typescript
{
  data: {
    upserted: number;          // 总实际新增/启用条数
    perAgent: Array<{ agentId: string; assigned: number }>;
  };
}
```

**Errors**：`UNAUTHENTICATED` 401 / `FORBIDDEN` 403 / `VALIDATION_FAILED` 400 / `INTERNAL_ERROR` 500

### 5.5 POST /api/agents/match-prompts（2026-04-25 新增）

**目的**：与 §5.3 对称，但**生成 system prompt 而不是 skill ids**。返回推荐 + reasoning，不写库；HITL 在 PromptInitDialog 编辑后调 §5.6 batch-update 写入。

**权限**：owner | admin | manager。

**Request body**：
```typescript
{
  employeeIds?: string[];   // 可选；不传 = 当前 org 所有 status='active' 员工
}
```

**前置校验**：
- 候选 employees 必须在 session.orgId
- AI_GATEWAY_API_KEY 未配 → 500 `INTERNAL_ERROR: AI disabled`

**处理流**：
1. 拉 employees + 各自 agent.id（join agents on ownerEmployeeId）+ 已绑 skills（join agentSkills + skills，用于 LLM 上下文）+ 部门 + 组织 name
2. 构造 system prompt：明确 4 段结构 + HITL 强制（"所有跨员工承诺类动作必须 HITL"）
3. 单次 `generateObject({ model: aiModel('anthropic/claude-haiku-4-5'), schema: GenerationsSchema, system, prompt })`，**60s timeout**（AbortController）— 比 §5.3 skill-matcher 的 30s 高，因为每条输出是长自然语言段落（~1000 字 × N 员工），verify 实测 30s 在 7 员工就 abort
4. 后处理：truncate >2000 → 2000；过滤 employeeId 不在白名单

**模型选择记录**：与 §5.3 完全对称，复用 `anthropic/claude-haiku-4-5`。一致的好处：单一运维路径、统一 fallback、token cost 对账简单。

**Zod schema**：
```ts
const GenerationsSchema = z.object({
  generations: z.array(z.object({
    employeeId: z.string(),
    employeeName: z.string(),     // verification echo
    agentId: z.string(),
    systemPrompt: z.string().max(2000),  // min 在后处理校验，避免 schema fail
    reasoning: z.string().max(200),
  })),
});
```

**System prompt 4 段结构（必须）**：
1. **身份**：`你是 [employee name] 的专属 AI 代表，代表他/她在 [部门] 担任 [职位]。`
2. **职责**：基于 role + title 列出 3-5 条具体职责。如有 skills 上下文，贴合实际能力
3. **决策风格**：根据角色层级（owner / admin / manager / employee）调整自主决策权范围：
   - owner / CEO：可提建议，但**跨人决策必须 HITL**
   - manager：在自己部门内有更多自主权，跨部门 HITL
   - employee：默认走审核
4. **代表权边界**（representation boundary）：明确"我代表 X 时不能做 X 不会做的事"——CEO agent 不能擅自承诺财务支出（HITL）；销售 agent 不能擅自给客户折扣（HITL）

强调：**所有跨员工的承诺类动作（commit / handoff）必须 HITL，绝不绕过**。

**Response 200**：
```typescript
{
  data: {
    generations: Array<{
      employeeId: string;
      employeeName: string;
      employeeTitle: string;
      agentId: string;
      currentSystemPrompt: string | null;   // 已有 prompt（用于"恢复推荐"对比）
      recommendedSystemPrompt: string;
      reasoning: string;
    }>;
    orgName: string;
  };
}
```

**Errors**：`UNAUTHENTICATED` 401 / `FORBIDDEN` 403 / `INTERNAL_ERROR` 500（LLM gateway 错误 / timeout）

### 5.6 POST /api/agents/prompts/batch-update（2026-04-25 新增）

**目的**：与 §5.4 对称的 batch 写库端点。HITL 通过后由 PromptInitDialog 调用。

**权限**：owner | admin | manager。

**Request body**：
```typescript
{
  updates: Array<{
    agentId: string;          // uuid
    systemPrompt: string;     // 200-2000 字（zod 强制）
  }>;
}
```

**校验**：
- 每个 agentId 必须 orgId=session.orgId（跨 org 写 → 403）
- 每个 systemPrompt ∈ [200, 2000] 字符
- 单次 ≤200 个 update，超过 → `VALIDATION_FAILED`

**事务行为**：
1. 单 db.transaction：逐条 `update agents set system_prompt = ? where id = ?`
2. 写一条 audit log `agent.prompt.batch-update` payload={ agentCount, updated }

**Response 200**：
```typescript
{
  data: {
    updated: number;
    failed: Array<{ agentId: string; error: string }>;  // 部分失败时填充
  };
}
```

**Errors**：`UNAUTHENTICATED` 401 / `FORBIDDEN` 403 / `VALIDATION_FAILED` 400 / `INTERNAL_ERROR` 500

### 5.7 buildAgentSystemPrompt 行为变更（2026-04-25 修复）

**背景**：原 `lib/ai/prompts.ts:buildAgentSystemPrompt` **完全忽略** `agent.systemPrompt` db 字段——它在每次 chat 调用时动态拼装"你是 X 的代表"模板。这意味着 §5.6 写到 db 的个性化 prompt 永远不会被 chat 路径用到。

**修复**：当 `agent.systemPrompt` 非空时，把"# Your Role"段落替换成 db 的内容。其他段落（Representation Authority / Core Operating Rules / Active Skills / Task Context）保留不变——这些是动态/工具相关的、不能被覆盖。

**影响范围**：
- `app/api/agents/[id]/chat/route.ts` chat 路径——立即受益
- `lib/inngest/functions/theater-meeting.ts` / `lib/ai/sop-discussion.ts` / `app/api/theater/dialogue/route.ts`——这些已经直接读 db.systemPrompt，无需修改

---

## 6. 任务（TaskModule）

### 6.1 基础 CRUD

```
GET    /api/tasks                          # ?status=&ownerEmployeeId=&sopId=
POST   /api/tasks
GET    /api/tasks/:id                      # 含 children/parent
PATCH  /api/tasks/:id
DELETE /api/tasks/:id                      # 取消
GET    /api/tasks/:id/tree                 # goal ancestry
```

### 6.2 HITL 关键端点

```
POST   /api/tasks/:id/submit               # HITL 点 2：员工提交审核
POST   /api/tasks/:id/review               # HITL 点 3：上级审批
POST   /api/tasks/:id/escalate             # HITL 点 7：超限升级
GET    /api/tasks/:id/handoff-suggestion   # HITL 点 11：approve 前查下游建议（轮次 4 新增）
POST   /api/tasks/:id/handoff              # HITL 点 11：approve 时手动派下游（轮次 4 新增）
```

Submit request:
```typescript
{
  output: unknown;
  employeeConfirmation: true;     // 必须 true
  note?: string;
}
```

Submit 逻辑：
1. 校验 `task.status == 'awaiting_submit'`
2. 设置 `task.status = 'under_review'`, `task.submittedAt = now`
3. 触发 Inngest 函数 `task/submitted` 开启 AI 审阅
4. 写审计日志
5. SSE 推送

Review request:
```typescript
{
  decision: 'approve' | 'reject';
  note?: string;             // 退回时必填
  humanReviewer: string;     // employeeId
}
```

Review 逻辑：
1. 校验权限（当前用户是否为审核者）
2. 如果 approve → `task.status = 'completed'`，触发 SOP 下一节点
3. 如果 reject → `task.reviewRounds++`
   - if rounds < 3 → `task.status = 'returned'`
   - if rounds >= 3 → 自动调用 escalate
4. SSE 推送

### 6.3 任务拆解（W2 场景）

```
POST   /api/tasks/:id/decompose            # Agent 产出拆解建议
POST   /api/tasks/:id/decompose/confirm    # HITL 点 1：下达者确认
```

### 6.4 HITL 下游派单（2026-04-25 轮次 4 新增，部分兑现 W7）

> 背景：W7（SOP 全自动执行引擎）整体仍 ❌ V0.2，但 ideation §2.2 拆出 **W7a（HITL 派下游）** 提前到 MVP。原因：用户原话明确指出"approve 时应当把结果发给下一节点的 agent"。全自动违反产品哲学（agents propose, people decide），故落地为 **HITL 提示**——approve 前弹 dialog 让 reviewer 选派给谁。

#### `GET /api/tasks/:id/handoff-suggestion`

读 task → 检查 `sopNodeId` → 查 published SOP graph → 找 outgoing edges 的 target 节点 → 返回 agent 候选。

Response：
```typescript
{
  data: {
    suggestion: {
      upstream: {
        taskId: string;
        title: string;
        output: unknown | null;
      };
      downstreamNodes: Array<{
        nodeId: string;
        label: string;
        type: 'serial' | 'parallel' | 'race' | 'review_gate' | 'approval_gate';  // 'end' 不返回
        assignedAgents: Array<{
          agentId: string;
          agentName: string;
          ownerEmployeeId: string;
          ownerName: string;
          ownerEmail: string;
        }>;
      }>;
    } | null;
  }
}
```

边界（均返回 `{ suggestion: null }`）：
- task 无 `sopNodeId`
- 找不到 published SOP 包含该 nodeId（org 内的 published SOP 全扫，JS 侧 find）
- 所有下游节点都是 `end` 类型
- task 不属于当前 user 的 org（403 NOT_FOUND）

下游节点 `assignedAgents` 为空 → 仍返回该节点（前端展示 "No agents assigned" 引导跳 SOP 编辑器）

权限：task owner OR manager+

#### `POST /api/tasks/:id/handoff`

Body：
```typescript
{
  targets: Array<{ employeeId: string; sopNodeId: string }>;
  note?: string;  // 可选，用户附言，写入 a2a summary
}
```

Response（HTTP 200，可能 partialFailure）：
```typescript
{
  data: {
    dispatched: number;
    skipped_duplicate: number;
    results: Array<{
      employeeId: string;
      status: 'dispatched' | 'skipped_duplicate' | 'no_agent' | 'failed';
      newTaskId?: string;
      a2aMessageId?: string;
      reason?: string;
    }>;
  };
  meta?: { partialFailure: true };
}
```

行为（事务）：
1. 校验 task 存在 + 同 org
2. 校验 task.status ∈ {`in_progress`, `awaiting_submit`, `under_review`, `completed`}（approve 流可在前后调用）
3. 校验权限：session.employeeId === task.ownerEmployeeId OR session.role ∈ {owner, admin, manager}
4. 校验 target.sopNodeId 在 task 当前 SOP 的下游集合中（防绕过 dialog 派任意节点）
5. 对每个 target：
   - 查重：`tasks where ownerEmployeeId == target.employeeId AND sopNodeId == target.sopNodeId AND status IN (pending, in_progress, awaiting_submit, under_review)` → 跳过（status=`skipped_duplicate`）
   - 否则：
     - 创建新 `tasks` 行：`parentTaskId=:id`、`rootTaskId=task.rootTaskId ?? task.id`、`sopNodeId=target.sopNodeId`、`ownerEmployeeId=target.employeeId`、`assigneeAgentId=该 employee 的 agent.id`、`status='in_progress'`、`title="→ {downstream label}"`、`description="Handoff from: {upstream title}"`、`output=null`、`decomposition={ source: 'handoff', upstreamTaskId: :id, upstreamOutput: task.output }`
     - 创建 `a2a_messages` 行：`type='handoff'`、`senderApprovalRequired=true`、`senderApprovalStatus='approved'`、`senderApprovalBy=session.employeeId`、`senderApprovalAt=now`、`senderEmployeeId=task.ownerEmployeeId`、`receiverEmployeeId=target.employeeId`、`senderAgentId=task.assigneeAgentId`、`receiverAgentId=新 task 的 assigneeAgentId`、`receiverActionRequired=true`、`receiverActionStatus='pending'`、`conversationThreadId=newRandomUUID`、`relatedTaskId=newTaskId`、`relatedSopNodeId=target.sopNodeId`、`summary=note ?? "Handoff to {label}: {upstream title}"`、`body=task.output 摘要`、`structuredData={ upstreamTaskId, upstreamOutput, downstreamSopNodeId, newTaskId }`、`authorityScope=['handoff']`
6. publish 事件：每条 dispatched 发 `task.status_changed` (newTaskId, '', 'in_progress') + `a2a.message.created`
7. 写审计日志 `task.handoff.dispatch`

错误码：`UNAUTHENTICATED`、`FORBIDDEN`、`NOT_FOUND`、`CONFLICT_STATE`、`VALIDATION_FAILED`

> **注**：本端点不在 review/route.ts 内嵌——保持 review 单一职责，前端编排顺序：`POST /handoff` →（成功后）`POST /review approve`。失败时不 approve，task 留 under_review，用户可重试或在 dialog 选 "Skip handoff & complete" 走旧路径。

---

## 7. A2A 通信（A2AGateway）⭐

### 7.1 内部 A2A（本产品 agent 之间）

```
POST   /api/a2a/send                       # 发送消息（等待发送方审批）
GET    /api/a2a/messages                   # 列表（?threadId=&senderEmployeeId=&type=）
GET    /api/a2a/messages/:id
POST   /api/a2a/messages/:id/approve       # HITL 点 4：发送方审批
POST   /api/a2a/messages/:id/accept        # HITL 点 5：接收方接受
POST   /api/a2a/messages/:id/reject        # HITL 点 5：接收方拒绝
GET    /api/a2a/threads/:threadId          # 整条对话链
```

Send request:
```typescript
{
  type: 'inform' | 'sync' | 'request' | 'commit' | 'handoff' | 'escalate' | 'block';
  senderAgentId: string;
  receiverAgentId: string;
  summary: string;
  body: string;
  structuredData?: unknown;
  authorityScope: string[];
  relatedTaskId?: string;
  relatedSopNodeId?: string;
  replyToMessageId?: string;
}
```

Send 行为：
1. 判断 `type` 是否需要 sender 审批：
   - `inform`/`sync` → 直接发送（`senderApprovalStatus: 'auto'`）
   - `request`/`commit`/`handoff` → `senderApprovalStatus: 'pending'`，UI 弹提示
2. 如果是 `inform`/`sync`，立即推送到接收方 agent 队列
3. 死循环检测：查询同一 threadId 的消息数量
   - if 同 topic 3 轮未收敛 → 创建 `deadlock_event`，通知双方员工

### 7.2 A2A 外部互操作（Google A2A Protocol v1.2）

遵循官方标准：

```
GET    /.well-known/agent-card.json        # Public agent card (JWT-signed)
POST   /a2a/rpc                            # JSON-RPC 2.0 endpoint
```

Well-known agent card（Google A2A v1.2 格式）:
```json
{
  "protocolVersion": "1.2",
  "name": "E-Commerce-MultiHuman-MultiAgent-OS Organization Agent",
  "description": "Multi-agent organizational platform",
  "capabilities": {
    "streaming": true,
    "pushNotifications": false,
    "extensions": ["e-commerce-multihuman-multiagent-os/v1"]
  },
  "endpoints": {
    "rpc": "https://your-domain.com/a2a/rpc"
  },
  "signature": "..."
}
```

JSON-RPC methods（A2A v1.2 标准）:
- `tasks/send`
- `tasks/get`
- `tasks/cancel`
- `tasks/pushNotification/set`
- + 自定义扩展：`orgneuralmesh/message/send`

---

## 8. SOP / 工作流（WorkflowEngine）

```
GET    /api/sops                           # 列表
POST   /api/sops                           # 新建
GET    /api/sops/:id
PATCH  /api/sops/:id                       # 编辑（新 version）
POST   /api/sops/:id/publish               # 发布（HITL 点 9：管理员审批）
POST   /api/sops/:id/archive
GET    /api/sops/:id/runtime               # 运行态聚合（轮询 8s）

# 智能生成（轮次 3 新增；ui.md §7.4）
POST   /api/sops/generate-from-prompt           # 单 agent generateObject
POST   /api/sops/generate-from-prompt/discuss   # 团队讨论 SSE stream
```

SOP Graph 格式（React Flow 兼容）:
```typescript
{
  nodes: Array<{
    id: string;
    type: 'start' | 'end' | 'serial' | 'parallel' | 'race' | 'review_gate' | 'approval_gate';
    position: { x: number; y: number };
    data: {
      label: string;
      assignedAgents: string[];
      config: Record<string, unknown>;
      inputSchema?: JSONSchema;
      outputSchema?: JSONSchema;
    };
  }>;
  edges: Array<{
    id: string;
    source: string;
    target: string;
    label?: string;        // 行为标签（"通知" / "审核" / "发送" 等）— 轮次 3 新增；ui.md §7.3.2
  }>;
}
```

> **2026-04-25 轮次 4 注**：完整 Inngest SOP 执行引擎仍 ❌ V0.2（W7b）。MVP 通过 §6.4 的 HITL handoff 端点实现"approve 时手动派下游 agent"——见 ideation §2.2 W7a/W7b 拆分。

### 8.5 POST /api/sops/generate-from-prompt（单 agent 模式）

权限：`owner | admin | manager`。

**Request body**：
```typescript
{
  name: string;                          // 1..200
  description: string;                   // 1..2000，必填（驱动 LLM 推理）
  imageDataUrl?: string;                 // 可选；data:image/png;base64,XXXX...（≤2MB after compress）
}
```

**处理流**：
1. 拉组织上下文（所有 active employees + departments + 已激活 agents → 紧凑 JSON 列表，每条 ≤200 chars）
2. 构造 system prompt：明确 SOP 节点类型语义、edges.label 约定（通知 / 审核 / 发送 / approve / reject 等）、节点 assignedAgentIds 必须取自传入的 agent id 列表
3. 调 `generateObject({ model, schema: SopGraphSchema, system, prompt, messages? })`，imageDataUrl 走 `messages: [{ role:'user', content:[{type:'image',image},{type:'text',text}]}]`
4. 跑 `validateDag(graph)`：若 not ok，把 issues 喂回 LLM 再尝试一次（带 "previous attempt failed because: ..."）
5. 仍 not ok → 返回 `VALIDATION_FAILED` 含 issues
6. ok → 返回 `{ data: { graph: SopGraph, warnings?: string[] } }`，warnings 包括"使用了 N 个未激活的 agent"等软提示

**Zod schema 节选**：
```ts
const SopGraphSchema = z.object({
  nodes: z.array(z.object({
    id: z.string(),
    type: z.enum(['start','end','serial','parallel','race','review_gate','approval_gate']),
    position: z.object({ x: z.number(), y: z.number() }),
    data: z.object({
      label: z.string().min(1).max(80),
      assignedAgentIds: z.array(z.string().uuid()).optional(),
    }),
  })).min(2).max(40),
  edges: z.array(z.object({
    id: z.string(),
    source: z.string(),
    target: z.string(),
    label: z.string().max(40).optional(),
  })),
});
```

**Response success（200）**：
```typescript
{ data: { graph: SopGraph, warnings: string[] } }
```

**Errors**：
- `VALIDATION_FAILED` 400 — body 不合法 / LLM 两次都生成不合法 graph
- `FORBIDDEN` 403 — 角色不足
- `INTERNAL_ERROR` 500 — LLM Gateway 错误

### 8.6 POST /api/sops/generate-from-prompt/discuss（团队讨论 SSE）

权限：`owner | admin | manager`。

**Request body**：同 §8.5 + 自动从组织内拉 ceo + 至少 3 个 manager-level agent（按 employee.role 选）。

**前置校验**：可参会 agent < 4（CEO + 3 manager）→ 400 `VALIDATION_FAILED { code: 'NOT_ENOUGH_PARTICIPANTS' }`

**Response**：`Content-Type: text/event-stream`，SSE frames：

```
event: meeting_start
data: {"participants":[{"agentId":"...","name":"CEO Sara","role":"ceo"},...]}

event: agent_speech
data: {"speakerAgentId":"...","speakerName":"COO Eric","role":"manager","content":"..."}

event: ceo_synthesis_start
data: {}

event: complete
data: {"graph": SopGraph, "warnings": [...]}

event: error
data: {"message":"..."}
```

**处理流**（无 inngest，纯 SSE generator）：
1. `meeting_start` 立即推送
2. 顺序 for-each manager：`generateText({ model, system: managerPersonaPrompt, prompt: topic + 累积发言摘要 })`，每个 manager 大约 4-8s。完成 → `agent_speech` 推送
3. CEO 综合：`ceo_synthesis_start` → `generateObject({ schema: SopGraphSchema, system: ceoSynthesisPrompt, prompt: topic + 全部 manager 发言 })` → `validateDag` → 失败重试一次
4. 成功 → `complete` 推送 graph + 关闭 stream
5. 任何 step 失败 → `error` 推送 + 关闭 stream

**SSE 实现细节**：Next.js 16 Route Handler 返回 `new Response(readable, { headers: 'Content-Type: text/event-stream, Cache-Control: no-cache, Connection: keep-alive' })`，readable 是 `ReadableStream<Uint8Array>`。每帧 `event: X\ndata: ...\n\n`，必须 flush。

**安全/超时**：
- 整体最多 90s（90s 后 `error: timeout` + 关闭）
- 单 agent generate 最多 30s

**显式不实现（V0.2）**：
- ~~transcript 持久化~~ → **2026-04-25 已前置回 MVP**（见下）
- 用户中途追问 / 投票 / 替换参会人
- meeting 重看（meeting 复用 a2a thread 视图，本身就是"重看会议"——不再需要单独 meetingId 持久化）

> **2026-04-25 注**：本端点是 firefly-theater design.md §7.1 "S1 CEO 主持会议"的最小子集。完整 inngest 流式版本仍归 firefly-theater + W7b 范畴。

### 8.6.1 Transcript 持久化为 a2a 消息（2026-04-25 新增）

**变更**：原 8.6 末段"transcript 持久化 V0.2"在用户首次看到 SOP 生成模式时立即被否决（用户原话："讨论的结果会出现在会话记录中"）。本次提前实现。

**写入策略**（`lib/ai/sop-discussion.ts` 内联）：

- 单次会议生成 `meetingThreadId = crypto.randomUUID()`，贯穿全程
- 每个 `agent_speech` yield **之前** await db.insert(a2aMessages) 一条：
  ```typescript
  {
    orgId,
    conversationThreadId: meetingThreadId,
    type: 'sync',
    senderAgentId: speaker.agentId,
    senderEmployeeId: speaker.ownerEmployeeId,
    receiverAgentId: ceo.agentId,           // 视作"汇报给主持人"
    receiverEmployeeId: ceo.ownerEmployeeId,
    authorityScope: ['meeting:speak'],
    summary: trimmed.slice(0, 100),
    body: trimmed,
    structuredData: {
      kind: 'sop_meeting',
      sopName: name,
      sopDescription: description,
      participantAgentIds: participants.map(p => p.agentId),
      meetingPhase: 'discussion',
      speakerRole: speaker.role,
      speakerTitle: speaker.title,
    },
    senderApprovalRequired: false,
    senderApprovalStatus: 'auto',
    receiverActionRequired: false,
  }
  ```
- `complete` yield **之前**追加一条 synthesis 消息：
  ```typescript
  {
    ...同上,
    senderAgentId: ceo.agentId,             // 自给自足：主持人总结陈词
    senderEmployeeId: ceo.ownerEmployeeId,
    receiverAgentId: ceo.agentId,
    receiverEmployeeId: ceo.ownerEmployeeId,
    authorityScope: ['meeting:synthesize'],
    summary: `已综合团队意见，生成 SOP：${name}（${graph.nodes.length} 节点）`,
    body: `节点：${graph.nodes.map(n => n.data.label).join(' → ')}`,
    structuredData: {
      kind: 'sop_meeting_synthesis',
      sopName: name,
      participantAgentIds: ...,
      meetingPhase: 'synthesis',
      nodeCount: graph.nodes.length,
      edgeCount: graph.edges.length,
    },
  }
  ```

**为什么不走 `sendA2AMessage` tool**：那条路径会触发 `detectDeadlockForThread`——会议消息数 > 6 时（4 manager × 1 round + synthesis = 5 条已接近）误报"协议未收敛"。直接 db.insert 跳过 detector，符合设计（讨论性质 ≠ 协议争执）。

**为什么 sender/receiver 全部用真实 agent+employee id（不用 null）**：
- a2a thread 视图 (`/messages/[threadId]/page.tsx` + 新 `A2AThreadPanel`) 依赖 sender/receiver 渲染头像、姓名、Lifecycle
- 用 null 会让"agent 间对话"视图渲染破损（"Unknown → Unknown"）
- 1-to-1 schema 复用语义清晰：manager 汇报给 CEO（合理），CEO 自己写综合（自给自足，合理）

**HITL 不污染**：`senderApprovalStatus='auto'` + `receiverActionRequired=false` → my-agent 右栏 inbox 的 pending 区不会出现这些消息。它们只在 thread 列表 + thread 详情中可见。

**discuss route 改动**：调用 `runSopDiscussion({ ...existing, orgId: session.orgId })` 透传。`RunDiscussionArgs` 类型加 `orgId: string`。

**验证**：`web/scripts/verify-sop-meeting-persist.ts` 跑一次小 SOP（"customer onboarding"），断言 `SELECT count(*) FROM a2a_messages WHERE structuredData->>'kind' IN ('sop_meeting','sop_meeting_synthesis') AND conversation_thread_id = :meetingThreadId` ≥ manager 数 + 1。

### 8.1 SOP 执行（Inngest 集成）

发布时自动生成 Inngest 函数：

```typescript
// 自动生成
export const sopCustomerOnboarding = inngest.createFunction(
  { id: 'sop-customer-onboarding-v2' },
  { event: 'sop/customer-onboarding/start' },
  async ({ event, step }) => {
    // 每个节点变成一个 step
    const result1 = await step.run('contact-customer', async () => {
      return await dispatchToAgent({ agentId: 'xxx', task: 'contact' });
    });

    // review_gate：等人类审批事件
    const reviewEvent = await step.waitForEvent('task.reviewed', {
      match: 'data.taskId',
      timeout: '7d',
    });

    // ...
  }
);
```

---

## 9. 知识库（KnowledgeModule）

```
GET    /api/knowledge                      # ?namespace=&scopeId=
POST   /api/knowledge                      # 手敲 markdown 创建（两阶段 embed）
POST   /api/knowledge/upload               # multipart FormData 上传（.md/.txt）
POST   /api/knowledge/embed                # 手动触发 embedding（legacy, 待废弃）
POST   /api/knowledge/:id/reindex          # 重跑 embedding（失败/陈旧 doc）
GET    /api/knowledge/:id
PATCH  /api/knowledge/:id
DELETE /api/knowledge/:id
POST   /api/knowledge/search               # 向量 + 关键词检索（fire-and-forget 累加 retrieval_count）
```

### 9.1 两阶段 embedding 契约

POST / PATCH 为**同步**路径，仅插入/更新 row 并把 `status` 置为 `pending`，然后 `void runEmbedPipeline(id)` 不 await，**立即** 201/200 响应。前端据响应中 `status` 字段开启轮询：

```typescript
// POST /api/knowledge
Request:  { namespace, title, content, scopeId?, metadata? };
Response: {
  id, namespace, title, createdAt,
  status: 'pending' | 'embedding' | 'ready' | 'failed',  // 新
  errorMessage: string | null                             // 新
};
```

GET /:id 与 GET / 返回扩展：

```typescript
{
  id, namespace, scopeId, title, content, metadata, createdAt,
  status, errorMessage,
  retrievalCount: number,         // 累计被 agent 命中次数
  lastRetrievedAt: string | null, // ISO 时间戳
  updatedAt: string,
}
```

### 9.2 POST /api/knowledge/upload（新）

```typescript
Content-Type: multipart/form-data
Form fields:
  file:      .md | .txt, <= 5MB
  namespace: 'company' | 'department' | 'project'
  scopeId?:  uuid
Response:    同 POST /api/knowledge
Errors:      UNSUPPORTED_FILE_TYPE (PDF / DOCX 本轮显式不支持)
             FILE_TOO_LARGE
```

上传进度条**由前端 XHR `xhr.upload.onprogress`** 驱动，route handler 本身只处理完整 request；取消用 `xhr.abort()`。

### 9.3 POST /api/knowledge/:id/reindex（新）

```typescript
Request:  (无 body)
Response: { id, status: 'pending' | 'embedding' | 'ready' | 'failed' }
```

权限：`namespace='company'` 要 owner/admin，其余同 PATCH。fire-and-forget `runEmbedPipeline(id)` 然后立即响应。

### 9.4 Search 行为微调

```typescript
Request:  { query: string; namespace?: string; topK?: number };
Response: { data: Array<{ id; namespace; title; snippet; score }> };
```

查询返回后 fire-and-forget：

```sql
UPDATE knowledge_documents
SET retrieval_count = retrieval_count + 1, last_retrieved_at = now()
WHERE id = ANY($topK_ids);
```

Agent 调用 tool `queryKnowledge` 时内部走此端点，计数逻辑同在 `web/lib/ai/tools.ts#knowledgeSearch.execute`。

---

## 10. 实时通信（RealtimeModule）

### 10.1 SSE 事件流

```
GET    /api/events/stream                  # SSE，带 session auth
```

Query params: `?channels=tasks,a2a,review,sop`

事件格式：
```typescript
event: task.status_changed
data: { taskId, oldStatus, newStatus, actorId, timestamp }

event: a2a.message.received
data: { messageId, threadId, senderAgentId, receiverAgentId, summary, timestamp }

event: a2a.deadlock_detected
data: { threadId, participants, topic, roundsCount }

event: review.ai_proposed
data: { taskId, proposal: 'pass' | 'fail', reason }

event: hitl.pending_action
data: { actionId, actionType, employeeId, contextSnippet }
```

### 10.2 Inngest Webhooks

```
POST   /api/inngest                        # Inngest serve endpoint
```

承载所有工作流函数。

---

## 11. Dashboard 数据

```
GET    /api/dashboard/stats                # KPI 卡片数据（含趋势 + sparkline，见 §11.1）
GET    /api/dashboard/task-flow            # Task flow 图数据（nodes+edges，支持 ?range=，见 §11.2）
GET    /api/dashboard/red-flags            # 异常列表
GET    /api/dashboard/recent-completions   # 近期完成
```

### 11.1 GET /api/dashboard/stats 响应（Dashboard 轮次 2 扩展）

**动机**：critique P0 #1（每个 stat card 加趋势对比）+ P1 #7（每个 stat 加 7 天 sparkline）要求响应里直接带对比值与日序列，前端不做第二次 fetch。

```jsonc
{
  "ok": true,
  "data": {
    "current": {
      "activeAgents": 12,
      "tasksToday": 47,
      "underReview": 8,
      "completedTotal": 341,
      "a2aPendingSender": 3,
      "a2aPendingReceiver": 5
    },
    "previous": {
      "activeAgents": 11,       // 昨日 0:00 时刻快照（近似用 created_at < today_start AND status='active'）
      "tasksToday": 42,         // 昨日 [00:00, 24:00) 创建的任务数
      "underReview": 6,         // 昨日 0:00 时刻仍处于 under_review 的数量（近似）
      "completedTotal": 335,    // 昨日 0:00 时刻的累计 completed 快照（completed_at < today_start）
      "a2aPendingSender": 2,    // 昨日 0:00 时刻仍 pending 的数量（近似）
      "a2aPendingReceiver": 4
    },
    "sparklines": {
      "tasksToday":     [5, 8, 12, 9, 14, 11, 7],   // 过去 7 天每日 created 数，顺序：7 天前 → 昨天
      "completedTotal": [2, 3, 5, 4, 6, 4, 3],      // 每日新增 completed 数（不是累计）
      "underReview":    [1, 2, 1, 3, 2, 4, 2],      // 每日新增 under_review
      "activeAgents":   [10, 10, 11, 11, 11, 12, 12]// 每日结束时 active 数（近似）
    }
  }
}
```

**实现约束**：
- `previous` 用"昨日同口径"，不是"上周同期"（前端可选择 vs yesterday / vs last week，后端只给昨天；last week 为 P2）
- `sparklines` 固定长度 7，顺序从最早到昨日，缺失日期补 0
- 后端用 `date_trunc('day', created_at AT TIME ZONE 'UTC')` 聚合；时区策略在 V0.2 接入用户时区偏好
- 单次响应额外增加约 6 条并行 SQL（每个 sparkline 1 条 + 4 条 previous 快照），仍在 Promise.all 内
- 向后兼容：前端仍可读旧字段 → 不保留旧平铺字段，这是 breaking change（dashboard 是唯一消费者），同步更新前端

### 11.2 GET /api/dashboard/task-flow 查询参数（Dashboard 轮次 2 扩展）

**动机**：critique P0 #3（移除硬编码 7 天，允许用户切换 24h / 7d / 30d）。

**Query 参数**：
- `range` (可选)：`'24h' | '7d' | '30d'`，默认 `'7d'`，用 zod 校验，非法值返回 `VALIDATION_FAILED`

**实现约束**：
- `sinceMs` 映射：`{ '24h': 86400_000, '7d': 604800_000, '30d': 2_592_000_000 }`
- 其它逻辑不变；节点上限仍为 80（30d 可能遇到，前端默认 7d 可避免）
- SSE 触发 refetch 不携带 range，前端自行记忆并传回

---

## 12. 审计日志

```
GET    /api/audit-log                      # ?actor=&action=&resource=&from=&to=
GET    /api/audit-log/export               # CSV/JSON 导出（V0.2）
```

---

## 13. 成本预算

```
GET    /api/budget/current                 # 当前消耗 + 剩余
GET    /api/budget/breakdown               # 按 agent/employee/dept
PATCH  /api/budget                         # 设置预算
```

---

## 14. 工具函数（Agent tool 定义）

Agent 可调用的内部工具（Vercel AI SDK v6 tool 定义）：

```typescript
export const tools = {
  submitTaskForReview: tool({
    description: 'Submit the current task output for review. Requires employee confirmation.',
    inputSchema: z.object({ taskId: z.string(), output: z.unknown() }),
    requiresApproval: true,  // HITL 点 2
    execute: async ({ taskId, output }) => { /* POST /api/tasks/:id/submit */ }
  }),

  sendA2AMessage: tool({
    description: 'Send an agent-to-agent message to another employee\'s agent.',
    inputSchema: z.object({
      receiverAgentId: z.string(),
      type: z.enum(['inform', 'sync', 'request', 'commit', 'handoff', 'escalate', 'block']),
      summary: z.string(),
      body: z.string(),
      authorityScope: z.array(z.string()),
    }),
    requiresApproval: (args) =>
      ['request', 'commit', 'handoff'].includes(args.type),  // HITL 点 4
    execute: async (args) => { /* POST /api/a2a/send */ }
  }),

  queryKnowledge: tool({
    description: 'Search the company knowledge base.',
    inputSchema: z.object({ query: z.string(), namespace: z.string().optional() }),
    execute: async ({ query, namespace }) => { /* POST /api/knowledge/search */ }
  }),

  listMyTasks: tool({
    description: 'Get my current tasks (in progress, pending, completed).',
    inputSchema: z.object({ status: z.enum(['in_progress', 'pending', 'completed']).optional() }),
    execute: async () => { /* GET /api/tasks?ownerEmployeeId=me */ }
  }),

  getOrgChart: tool({
    description: 'Get the organizational structure.',
    inputSchema: z.object({}),
    execute: async () => { /* GET /api/departments */ }
  }),
};
```

---

## 15. 错误码目录

| code | HTTP | 说明 |
|---|---|---|
| `UNAUTHENTICATED` | 401 | 未登录 |
| `FORBIDDEN` | 403 | 权限不足 |
| `NOT_FOUND` | 404 | 资源不存在 |
| `VALIDATION_FAILED` | 400 | 请求参数错 |
| `CONFLICT_STATE` | 409 | 状态冲突 |
| `BUDGET_EXCEEDED` | 429 | 预算超限 |
| `APPROVAL_REQUIRED` | 200 | 需要 HITL 审批（特殊：非错误） |
| `DEADLOCK_DETECTED` | 200 | A2A 死循环触发 |
| `AGENT_NOT_ACTIVE` | 409 | Agent 未激活 |
| `REVIEW_MAX_ROUNDS` | 409 | 审核轮次用尽，必须升级 |

---

## 16. Rate Limits

- 每员工每分钟最多 30 条 A2A `inform`/`sync`（防 agent 洪水）
- 每 agent 每小时最多 100 次 chat（可配置）
- Login 失败 5 次后 lock 15 分钟

---

## 17. 版本策略

- 所有 API 默认 v1，路径不带 `/v1`（MVP）
- 破坏性变更走 `/api/v2/*`，v1 保留 6 个月

---

## 18. 组织架构草稿保存（2026-04-24 新增，polish-plan §1）

### 18.1 背景

原设计把"解析 → 写库 + 注册账号"塞在 `POST /api/org/import/commit` 一个端点内。根据 ideation §6 设计漂移，现拆成两步：
1. 导入产物 = 草稿，前端保存到 `draft-store`（zustand + localStorage），不调本端点
2. 用户在 `/organization` 页面编辑完成后点击"保存"，调用本新增端点

### 18.2 `POST /api/org/save`

**请求体**（完整草稿）：
```ts
{
  departments: Array<{ id: string; name: string; parentId: string | null }>;
  employees: Array<{
    id: string;                 // 前端生成的稳定 id
    name: string;
    title: string | null;
    email: string;
    role: 'owner' | 'admin' | 'manager' | 'member';
    departmentId: string | null;
    accountMode: 'create' | 'bind' | 'none';
    password?: string;          // accountMode='create' 时必填，前端生成的预览密码
    projectRole?: string | null;
  }>;
  projects?: Array<{ id: string; name: string; status: string }>;
}
```

**响应体**：
```ts
{
  ok: true,
  results: Array<{
    employeeId: string;
    status: 'created' | 'bound' | 'no_login' | 'error';
    userId?: string;
    error?: { code: string; message: string };
  }>;
  partialFailure: boolean;
}
```

**行为**：
- 在单个 DB 事务内依次：`signUpEmail`（若 `accountMode='create'`）→ 插入 `departments` / `employees` / `department_members` / `agents` / `agent_skills`
- 任一非 `CONFLICT_STATE` 错误（网络/db 异常）→ 整体事务回滚，HTTP 500 + `error.code = SAVE_FAILED`
- 部分邮箱冲突等可容忍错误 → 该员工 status='error' 标红，其余正常入库，HTTP 200 + `partialFailure=true`
- 成功后服务端再次查询返回最新 tree（避免前端重新 fetch）

**错误码追加**：
- `SAVE_FAILED` 500 保存事务整体失败
- `PARTIAL_FAILURE` 200 部分节点失败

**Owner-is-CEO 不变量（2026-04-25 加固）**：

服务端在写库前会强制保证签到的操作者（current Better Auth user）一定以 `role='owner'` 出现在 employees 表里：

1. 若 draft 中有 employee 的 `email` 等于操作者的 email（normalized），则把那行强制改为 `role='owner' + accountMode='bind'`，绑给现有 user（不要 signUp 新 user）。draft 里其它 `role='owner'` 的 row 自动降级为 `'manager'`。
2. 若 draft 完全没有匹配的 row，则**自动 prepend** 一条 CEO row：`{ role: 'owner', name: session.userName, email: session.userEmail, title: 'CEO', accountMode: 'bind' }`，draft 里其它 `role='owner'` 的 row 自动降级为 `'manager'`。

理由：LLM 解析的组织图常常不包含"正在打字的 CEO"自己；保护逻辑保证 import 数据缺失不会导致操作者被自己挤出 employees 表（导致 `/my-agent` 拿不到 agent、所有 server-only 端点 throw UNAUTHENTICATED 等连锁故障）。客户端**不需要**手动注入这一行——服务端是真实唯一来源。

### 18.3 `POST /api/org/import/commit`（废弃路径）

原端点保留但写库/注册逻辑已移除；仅返回校验后的草稿 JSON。前端导入流 Step 3 改为"把草稿写入 draft-store + 跳回 /organization"，不再调用本端点。

### 18.4 `GET /api/org/tree`（无变更）

已有端点，前端挂载时调用作为 `savedSnapshot` 基线。

---

**API 完成。**
