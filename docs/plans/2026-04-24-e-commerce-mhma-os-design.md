# E-Commerce-MultiHuman-MultiAgent-OS — 产品规格与架构设计（Phase 2 Design）

> **输入**：`2026-04-24-e-commerce-mhma-os-ideation.md` + `2026-04-24-e-commerce-mhma-os-oss-scan.md` + `PRD.md`
> **日期**：2026-04-24
> **架构原则**：默认复用开源 + 自研业务核心 + HITL 贯穿所有跨人决策

---

## 1. 架构总览（System Architecture）

```
┌─────────────────────────────────────────────────────────────────┐
│                   前端（Next.js 16 App Router）                    │
│  ┌─────────────┬──────────────┬───────────────┬──────────────┐ │
│  │ Agent 工作台 │  Dashboard   │  组织架构图   │  工作流编辑器 │ │
│  │ (shadcn AI) │ (Recharts)   │ (React Flow) │ (React Flow) │ │
│  └─────────────┴──────────────┴───────────────┴──────────────┘ │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  对话 UI（@assistant-ui/react + shadcn/ui AI elements）      ││
│  └─────────────────────────────────────────────────────────────┘│
└──────────────────────────────┬──────────────────────────────────┘
                               │
                     REST / SSE / Server Actions
                               │
┌──────────────────────────────▼──────────────────────────────────┐
│              Next.js API Routes（Route Handlers）                │
│  ┌──────────┬──────────┬──────────┬──────────┬──────────────┐  │
│  │  Auth    │  Org     │  Task    │  A2A     │  Workflow    │  │
│  │ (Better  │ Service  │ Service  │ Gateway  │ (Inngest     │  │
│  │  Auth)   │          │          │          │  Functions)  │  │
│  └──────────┴──────────┴──────────┴──────────┴──────────────┘  │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │  Agent Runtime (Vercel AI SDK v6 ToolLoopAgent)              ││
│  │  └─ HITL Tool Approval ─ Tools ─ mem0 Memory ─ pgvector RAG ││
│  └─────────────────────────────────────────────────────────────┘│
└──────────────────────────────┬──────────────────────────────────┘
                               │
┌──────────────────────────────▼──────────────────────────────────┐
│                    外部服务与数据层                                │
│  ┌──────────────┬──────────────┬──────────────┬──────────────┐ │
│  │ PostgreSQL 17│ Vercel AI    │ mem0         │ Inngest Cloud│ │
│  │ + pgvector   │ Gateway      │              │ (或自托管)   │ │
│  │ (Neon/Supa)  │              │              │              │ │
│  └──────────────┴──────────────┴──────────────┴──────────────┘ │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│         A2A Protocol 边界（外部 agent 互操作层）                  │
│  Google A2A v1.2 HTTP + JSON-RPC 2.0 + 签名 Agent Card          │
└─────────────────────────────────────────────────────────────────┘
```

---

## 2. 能力-组件映射表

| R | 能力 | 主责组件 | 复用/自研 |
|---|---|---|---|
| R1 | 身份/组织 | AuthModule + OrgModule | Better Auth + 自建 org schema |
| R2 | Agent 生命周期 | AgentModule | 自研 |
| R3 | Skill 系统 | SkillModule | 自研（Multica 借鉴） |
| R4 | 任务系统 | TaskModule | 自研（Paperclip 借鉴） |
| R5 | HITL 审批 | HITLEngine | AI SDK v6 HITL + 自建业务层 |
| R6 | A2A 通信 | A2AGateway | Google A2A v1.2 + 内部扩展 |
| R7 | 审核链 | ReviewEngine | 自研 |
| R8 | 工作流引擎 | WorkflowEngine | Inngest |
| R9 | 知识库 RAG | KnowledgeModule | pgvector + AI SDK embedMany |
| R10 | 审计日志 | AuditModule | 自研 PG append-only |
| R11 | LLM 接入 | LLMGateway | Vercel AI Gateway + AI SDK v6 |
| R12 | Per-user 记忆 | MemoryModule | mem0 |
| R13 | 成本预算 | BudgetModule | AI Gateway metering + 自建规则 |
| R14 | 组织图 | OrgChartView | React Flow + Dagre |
| R15 | 对话 UI | ChatUI | shadcn AI + assistant-ui |
| R16 | 任务流图 | TaskFlowView | React Flow |
| R17 | 工作流编辑器 | WorkflowEditor | React Flow |
| R18 | 实时通信 | RealtimeModule | SSE (MVP) → Supabase Realtime (V0.2) |
| R19 | 认证会话 | AuthModule | Better Auth（同 R1） |

**无能力缺失**：19/19 必需能力都有主责组件，无重叠。

---

## 3. 技术栈

### 前端

| 层 | 技术 | 理由 |
|---|---|---|
| 框架 | **Next.js 16**（App Router）| Vercel 生态、SSR/SSG、Server Actions |
| UI 库 | **React 19** | Next 16 配套 |
| 样式 | **Tailwind CSS v4** | shadcn 默认 |
| 组件 | **shadcn/ui + Radix UI** | copy-paste 哲学，完全可控 |
| 对话 UI | **@assistant-ui/react + shadcn AI elements** | AI SDK v6 深度集成 |
| 图引擎 | **@xyflow/react (React Flow)** | 组织图/工作流/任务流一库多用 |
| 图表 | **Recharts** | shadcn 内置 |
| 状态 | **Zustand + React Query** | 轻量 + server state |
| 表单 | **react-hook-form + zod** | shadcn 标准 |
| 语言 | TypeScript 5.x | 严格模式 |

### 后端

| 层 | 技术 | 理由 |
|---|---|---|
| 运行时 | **Node.js 24 (Vercel Fluid Compute)** | Next.js API Routes 原生 |
| ORM | **Drizzle ORM** | TS 原生，类型安全，零依赖 |
| 数据库 | **PostgreSQL 17 + pgvector** | 关系 + JSONB + 向量一体 |
| 托管 | **Neon**（MVP） / Supabase（V0.2 需要 Realtime 时） | Serverless Postgres |
| 认证 | **Better Auth** | 自托管 + RBAC + organizations |
| AI 接入 | **Vercel AI SDK v6 + AI Gateway** | ToolLoopAgent + HITL + 多 provider |
| 工作流 | **Inngest** | serverless DAG + step function |
| 记忆 | **mem0** | per-user/session/agent 三级 scope |
| A2A | **Google A2A TypeScript SDK v1.2** | 开放标准 |

### 基础设施

| 层 | 技术 |
|---|---|
| 部署 | Vercel（前端 + API） + Neon（DB） + Inngest Cloud |
| CI/CD | GitHub Actions → Vercel Preview / Production |
| 日志 | Vercel 日志 + 结构化 JSON |
| 可观测 | OpenTelemetry → Vercel Observability |

---

## 4. 数据模型（Drizzle Schema 骨架）

### 4.1 身份与组织（R1）

```typescript
// users: Better Auth 内置表（email, password, sessions）

// organizations: 多租户
export const organizations = pgTable('organizations', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').unique().notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

// employees: 扩展 Better Auth 的 member，加业务字段
//
// 关键点：
//   - userId 是可空 text（不是 uuid）。Better Auth 的 user.id 是 cuid 字符串,
//     且导入时允许 accountMode='none'——员工纯粹作为组织记录存在,不关联任何
//     登录账号,userId 为 null 是合法状态。
//   - email 需要存在员工表上(而不仅仅通过 user.email 访问),因为 bind/create
//     任一模式都要按 email 去 Better Auth user 表匹配,并且 account_mode='none'
//     时没有对应 user 行。
//   - role 是业务角色（RBAC),对应 PRD §8.1 的 5 个角色之一。
export const employees = pgTable('employees', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').references(() => user.id, { onDelete: 'set null' }), // nullable
  orgId: uuid('org_id').references(() => organizations.id).notNull(),
  name: text('name').notNull(),
  email: text('email').notNull(),        // always lowercase, matches user.email when bound
  title: text('title'),
  avatarUrl: text('avatar_url'),
  status: text('status', { enum: ['active', 'archived'] }).default('active').notNull(),
  role: text('role', {
    enum: ['owner', 'admin', 'manager', 'employee', 'auditor'],
  }).default('employee').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// departments: 部门（稳定结构）
export const departments = pgTable('departments', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id).notNull(),
  parentId: uuid('parent_id'),   // self-ref for 层级
  name: text('name').notNull(),
  description: text('description'),
});

// department_members: 部门成员
export const departmentMembers = pgTable('department_members', {
  departmentId: uuid('department_id').references(() => departments.id),
  employeeId: uuid('employee_id').references(() => employees.id),
  role: text('role').$type<'head' | 'member'>().default('member'),
}, (t) => ({ pk: primaryKey(t.departmentId, t.employeeId) }));

// projects: 项目（动态组织）
export const projects = pgTable('projects', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id).notNull(),
  name: text('name').notNull(),
  description: text('description'),
  status: text('status').$type<'planning' | 'active' | 'done' | 'archived'>().default('planning'),
  startAt: timestamp('start_at'),
  endAt: timestamp('end_at'),
});

// project_members: 项目成员（多对多 + 角色）
export const projectMembers = pgTable('project_members', {
  projectId: uuid('project_id').references(() => projects.id),
  employeeId: uuid('employee_id').references(() => employees.id),
  role: text('role'),  // e.g. "lead", "contributor", "reviewer"
}, (t) => ({ pk: primaryKey(t.projectId, t.employeeId) }));
```

### 4.2 Agent（R2）

```typescript
export const agents = pgTable('agents', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownerEmployeeId: uuid('owner_employee_id').references(() => employees.id).unique().notNull(), // 1:1
  orgId: uuid('org_id').references(() => organizations.id).notNull(),
  name: text('name').notNull(),
  model: text('model').notNull(), // e.g. "anthropic/claude-sonnet-4.6"
  systemPrompt: text('system_prompt'),
  status: text('status').$type<'draft' | 'active' | 'paused' | 'archived'>().default('draft'),
  representationBoundary: jsonb('representation_boundary').$type<RepresentationBoundary>(),
  createdAt: timestamp('created_at').defaultNow(),
  activatedAt: timestamp('activated_at'),
});

type RepresentationBoundary = {
  canDo: string[];          // e.g. ["read_data", "propose", "inform"]
  requiresApproval: string[]; // e.g. ["commit", "request", "handoff"]
  forbidden: string[];       // e.g. ["sign_contract", "send_external_email"]
};
```

### 4.3 Skill（R3）

```typescript
export const skills = pgTable('skills', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id),
  source: text('source').$type<'public' | 'company' | 'personal'>().notNull(),
  name: text('name').notNull(),
  description: text('description'),
  frontmatter: jsonb('frontmatter'),  // Anthropic Agent Skills 格式
  body: text('body'),                  // markdown body
  version: integer('version').default(1),
  createdBy: uuid('created_by').references(() => employees.id),
  createdAt: timestamp('created_at').defaultNow(),
});

export const agentSkills = pgTable('agent_skills', {
  agentId: uuid('agent_id').references(() => agents.id),
  skillId: uuid('skill_id').references(() => skills.id),
  enabled: boolean('enabled').default(true),
  overrideOf: uuid('override_of'), // 如果这条 skill 是 override 另一条
}, (t) => ({ pk: primaryKey(t.agentId, t.skillId) }));
```

### 4.4 任务（R4）

```typescript
export const tasks = pgTable('tasks', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id).notNull(),
  parentTaskId: uuid('parent_task_id'),  // goal ancestry
  rootTaskId: uuid('root_task_id'),      // 根任务 ID
  title: text('title').notNull(),
  description: text('description'),
  ownerEmployeeId: uuid('owner_employee_id').references(() => employees.id),
  assigneeAgentId: uuid('assignee_agent_id').references(() => agents.id),
  status: text('status').$type<TaskStatus>().notNull().default('pending'),
  reviewStatus: text('review_status').$type<ReviewStatus>(),
  reviewRounds: integer('review_rounds').default(0),
  sopNodeId: uuid('sop_node_id'),
  output: jsonb('output'),
  budgetTokens: integer('budget_tokens'),
  consumedTokens: integer('consumed_tokens').default(0),
  createdAt: timestamp('created_at').defaultNow(),
  submittedAt: timestamp('submitted_at'),
  completedAt: timestamp('completed_at'),
});

type TaskStatus =
  | 'pending'          // 刚创建
  | 'in_progress'      // 执行中
  | 'awaiting_submit'  // Agent 说完成，等员工提交
  | 'under_review'     // 审核中
  | 'returned'         // 被退回
  | 'completed'        // 通过
  | 'escalated'        // 升级了
  | 'cancelled';

type ReviewStatus =
  | 'not_started'
  | 'ai_proposed_pass'
  | 'ai_proposed_fail'
  | 'human_approved'
  | 'human_rejected';
```

### 4.5 A2A 消息（R6）

```typescript
export const a2aMessages = pgTable('a2a_messages', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id).notNull(),
  conversationThreadId: uuid('conversation_thread_id').notNull(),
  type: text('type').$type<A2AMessageType>().notNull(),
  // Sender
  senderAgentId: uuid('sender_agent_id').references(() => agents.id),
  senderEmployeeId: uuid('sender_employee_id').references(() => employees.id),
  authorityScope: jsonb('authority_scope').$type<string[]>(),
  // Receiver
  receiverAgentId: uuid('receiver_agent_id').references(() => agents.id),
  receiverEmployeeId: uuid('receiver_employee_id').references(() => employees.id),
  // Content
  summary: text('summary'),
  body: text('body'),
  structuredData: jsonb('structured_data'),
  // Approval
  senderApprovalRequired: boolean('sender_approval_required').default(false),
  senderApprovalStatus: text('sender_approval_status').$type<ApprovalStatus>(),
  senderApprovalBy: uuid('sender_approval_by').references(() => employees.id),
  // Action
  receiverActionRequired: boolean('receiver_action_required').default(false),
  receiverActionStatus: text('receiver_action_status').$type<ActionStatus>(),
  deadline: timestamp('deadline'),
  // Links
  relatedTaskId: uuid('related_task_id'),
  relatedSopNodeId: uuid('related_sop_node_id'),
  replyToMessageId: uuid('reply_to_message_id'),
  // Audit
  confidenceScore: real('confidence_score'),
  createdAt: timestamp('created_at').defaultNow(),
});

type A2AMessageType =
  | 'inform'    // 同步信息
  | 'sync'      // 对齐
  | 'request'   // 请求
  | 'commit'    // 承诺
  | 'handoff'   // 交接
  | 'escalate'  // 升级
  | 'block';    // 阻塞

type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'auto';
type ActionStatus = 'pending' | 'accepted' | 'rejected' | 'expired';
```

### 4.6 SOP / 工作流（R8）

```typescript
export const sops = pgTable('sops', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id).notNull(),
  name: text('name').notNull(),
  version: integer('version').default(1),
  status: text('status').$type<'draft' | 'published' | 'archived'>().default('draft'),
  graph: jsonb('graph'), // DAG 定义 (nodes + edges)
  inngestFunctionId: text('inngest_function_id'), // Inngest 函数 ID
});

export const sopNodes = pgTable('sop_nodes', {
  id: uuid('id').defaultRandom().primaryKey(),
  sopId: uuid('sop_id').references(() => sops.id),
  nodeType: text('node_type').$type<SopNodeType>().notNull(),
  config: jsonb('config'),
});

type SopNodeType =
  | 'serial'
  | 'parallel'
  | 'race'
  | 'review_gate'       // 强制 HITL 审核
  | 'approval_gate';    // 强制 HITL 审批
```

### 4.7 知识库（R9）

```typescript
export const knowledgeDocuments = pgTable('knowledge_documents', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id).notNull(),
  namespace: text('namespace').$type<'company' | 'department' | 'project'>().notNull(),
  scopeId: uuid('scope_id'), // dept/project id（company 时 null）
  title: text('title').notNull(),
  content: text('content').notNull(),
  embedding: vector('embedding', { dimensions: 1536 }),
  metadata: jsonb('metadata'),
  // V1.1 扩展（轮次 1 补契约）
  status: text('status').$type<'pending' | 'embedding' | 'ready' | 'failed'>().default('pending').notNull(),
  errorMessage: text('error_message'),
  retrievalCount: integer('retrieval_count').default(0).notNull(),
  lastRetrievedAt: timestamp('last_retrieved_at'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
```

#### 4.7.1 V1.1 两阶段 embedding 流水线（Jobs 轮次 1 补契约）

原先 POST /api/knowledge 是**同步**等待 embed 返回才响应——前端按钮文案 `embedding...` 只在 fetch 期间显示，fetch 返回就关 dialog，是**假反馈**（critique §3）。V1.1 改为：

1. **同步段**：POST/PATCH → insert row `status='pending'` + 立即响应 201（返回含 status 的完整 row）
2. **异步段**（fire-and-forget）：共享 `runEmbedPipeline(docId)`（`web/lib/ai/knowledge-pipeline.ts`）→ `UPDATE SET status='embedding'` → `embedText(title+content)` → 成功 `UPDATE SET status='ready', embedding=...`；失败 `UPDATE SET status='failed', errorMessage=err.message`
3. **前端轮询**：卡片发现 `status ∈ {pending, embedding}` 时 1.5s 一次 `GET /api/knowledge/:id`，直到 status 转终态
4. **失败重试**：新端点 `POST /api/knowledge/[id]/reindex` 重新调用 `runEmbedPipeline`，供失败卡片"Retry"按钮用（critique §3 P0 #3）

MVP 用 `setImmediate` + `void runEmbedPipeline(id).catch(...)` 不引 Inngest；长期若 embedding 耗时长（百 MB 文档）或需要重试队列，再迁移到 Inngest job（route.ts 已声明 `export const runtime = 'nodejs'`）。

#### 4.7.2 V1.1 RAG 可观测性（retrieval 计数）

原先用户看完卡片不知道"这个 doc 有没有被 agent 用过"——UI 零 agent 信号（critique §1 P0）。V1.1：

- `web/lib/ai/tools.ts#knowledgeSearch.execute` 和 `web/app/api/knowledge/search/route.ts` 查询完成后 fire-and-forget `UPDATE knowledge_documents SET retrieval_count=retrieval_count+1, last_retrieved_at=now() WHERE id = ANY($1)`（只为实际返回的 topK 命中，不为 miss）
- 卡片右上角展示 `<StatusBadge>` + 副行 "N retrievals · 2h ago" 或 "Not yet retrieved"（ideation 原话"agent 从没检索过考虑删除"终于有 UI 依据）

### 4.8 审计日志（R10）

```typescript
export const auditLog = pgTable('audit_log', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id).notNull(),
  actorType: text('actor_type').$type<'human' | 'agent' | 'system'>().notNull(),
  actorId: uuid('actor_id').notNull(),
  action: text('action').notNull(), // e.g. "task.submit", "a2a.send", "review.approve"
  resource: text('resource').notNull(),
  resourceId: uuid('resource_id'),
  payload: jsonb('payload'),
  ip: text('ip'),
  userAgent: text('user_agent'),
  createdAt: timestamp('created_at').defaultNow(),
});
// Index on (org_id, created_at DESC) for efficient query
```

---

## 5. 核心 API 端点（预览，详细见 api.md）

| 类别 | 端点 | 方法 | 说明 |
|---|---|---|---|
| Auth | `/api/auth/*` | - | Better Auth 内置 |
| Org | `/api/org/import` | POST | 上传组织图/文档，生成候选 agent 骨架 |
| Org | `/api/org/tree` | GET | 获取组织架构树 |
| Agent | `/api/agents` | GET/POST | 列表/创建 |
| Agent | `/api/agents/:id/activate` | POST | 激活（管理员点击） |
| Agent | `/api/agents/:id/chat` | POST | 对话（SSE 流式） |
| Task | `/api/tasks` | GET/POST | 列表/创建 |
| Task | `/api/tasks/:id/submit` | POST | 员工提交审核（HITL 点 2） |
| Task | `/api/tasks/:id/review` | POST | 审核批准/退回（HITL 点 3） |
| A2A | `/api/a2a/send` | POST | 发送消息（含 sender 审批） |
| A2A | `/api/a2a/messages/:id/approve` | POST | 发送方审批（HITL 点 4） |
| A2A | `/api/a2a/messages/:id/accept` | POST | 接收方接受（HITL 点 5） |
| A2A | `/api/a2a/well-known/agent-card` | GET | A2A 标准 agent card |
| SOP | `/api/sops` | CRUD | SOP 管理 |
| Skill | `/api/skills` | CRUD | Skill 管理 |
| Knowledge | `/api/knowledge/*` | CRUD | 知识库管理 |
| Dashboard | `/api/dashboard/tasks` | GET | 任务流数据 |
| Realtime | `/api/events/stream` | GET (SSE) | 实时事件流 |

---

## 6. 关键业务流程（MVP 实现细节）

### 6.1 组织 Onboarding 流程

```
用户上传组织图 → POST /api/org/import
  ├─ 图片：用 Vision LLM（Claude Sonnet）OCR + 解析
  ├─ 文档：文本抽取 + LLM 结构化
  └─ 自然语言：LLM 直接解析
↓
生成候选实体列表（Department, Employee）
↓
写入 DB 状态为 draft，同时为每个 Employee 生成候选 Agent (status: draft)
↓
管理员审阅页面：
  ├─ 修改部门/员工
  ├─ 配置每个 agent 的模型和 skill
  └─ 点击"激活"按钮 → 批量 POST /api/agents/:id/activate
↓
Agent 状态 → active，可开始接任务
```

### 6.2 任务生命周期（含 HITL）

```
[1] CEO/员工下达任务
    POST /api/tasks → Task(status: pending)
↓
[2] Agent 拆解 + 推荐分派方案（Vercel AI SDK ToolLoopAgent）
    → 返回建议，UI 显示"是否确认拆解"
    → 下达者【点击确认】(HITL 点 1)
↓
[3] 系统分派子任务到对应 agent
    Task(status: in_progress)
    触发 Inngest 函数开始执行
↓
[4] 员工 + 自己 agent 协作
    在专属工作台对话 + 产出
↓
[5] Agent 判定"完成"
    Task(status: awaiting_submit)
    UI 显示"提交审核"按钮
    → 员工【点击提交】(HITL 点 2)
    Task(status: under_review)
↓
[6] 上级 agent 审阅
    产出建议 {status: pass|fail, reason: ..., red_flags: []}
    Task(reviewStatus: ai_proposed_pass | ai_proposed_fail)
↓
[7] 上级员工审批
    UI 显示 AI 建议 + 任务产出 + 审批按钮
    → 员工【点击通过】或【退回 + 批注】(HITL 点 3)
↓
[8] 分支：
    - 通过 → Task(status: completed)，触发 SOP 下一节点
    - 退回 → Task(status: returned)，reviewRounds++
      - 未超限 → 返回步骤 [4]
      - 超限 (≥3) → 自动升级 (HITL 点 7)
```

### 6.3 A2A 通信流程（跨 agent 协作）

```
[1] Alice 的 agent 判定需要 Bob 的数据
    决定消息类型：
      - 只要数据 → type: request
      - 做承诺 → type: commit
↓
[2] 生成消息草稿
    A2AMessage(senderApprovalRequired: true, status: pending)
↓
[3] Alice 收到通知："你的 agent 想发一条 request 给 Bob"
    → Alice【点击批准发送】(HITL 点 4)
    A2AMessage(senderApprovalStatus: approved)
↓
[4] 消息送达 Bob 的 agent + UI 通知 Bob
    → Bob【点击接受】或【拒绝】(HITL 点 5)
    A2AMessage(receiverActionStatus: accepted | rejected)
↓
[5] 如果 accepted：
    Bob 的 agent 生成回复 → 进入对齐
    同一 conversationThreadId 下往返
↓
[6] 对齐检测：
    if (same thread round > 3 && unresolved) {
      触发死循环保护 (HITL 点 6)
      UI 通知双方："召唤你和 Bob 对齐"
    }
```

---

## 7. 部署策略

### 7.1 MVP 部署

| 组件 | 平台 | 备注 |
|---|---|---|
| 前端 + API | **Vercel**（Fluid Compute） | Node.js 24，300s 超时 |
| 数据库 | **Neon** Serverless Postgres | pgvector 原生支持 |
| AI 路由 | **Vercel AI Gateway** | 自动记账、failover |
| 工作流 | **Inngest Cloud** 免费层 | 或自托管 |
| 记忆 | **mem0 Cloud**（MVP） | V0.2 自托管 |
| 认证 | Better Auth 自托管（Next.js 内） | 无独立服务 |
| 对象存储 | **Vercel Blob** | 上传的组织图/文档 |
| 部署方式 | GitHub → Vercel 自动部署 | Preview + Prod |

### 7.2 环境变量

```bash
# 数据库
DATABASE_URL=postgres://...
DIRECT_URL=postgres://...  # migrations

# Better Auth
BETTER_AUTH_SECRET=...
BETTER_AUTH_URL=...

# AI
AI_GATEWAY_API_KEY=...
ANTHROPIC_API_KEY=...  # fallback

# mem0
MEM0_API_KEY=...

# Inngest
INNGEST_EVENT_KEY=...
INNGEST_SIGNING_KEY=...

# A2A
A2A_SIGNING_KEY=...  # 用于签名 agent card
```

### 7.3 CI/CD

- GitHub Actions → `pnpm lint && pnpm typecheck && pnpm test`
- Vercel Preview：PR 自动部署
- Vercel Production：main 分支自动部署
- Drizzle migrations：`pnpm db:migrate` 在部署钩子中

---

## 8. 安全与合规

### 8.1 认证与授权

- Better Auth session + httpOnly cookie
- RBAC 中间件：每个 API 路由声明所需角色
- A2A 消息强制 sender identity 签名（后端签发，agent 不能伪造）

### 8.2 提示注入防护

- A2A 消息强制 schema 校验
- Agent 系统 prompt 模板化，user input 严格标注
- 外部动作（邮件/签约）通过受限工具层，不允许直调

### 8.3 数据加密

- 传输：TLS 1.3
- 存储：Neon 默认 AES-256
- 敏感字段（`representation_boundary`, `a2a_messages.body`）可选字段级加密（V0.3）

### 8.4 审计

- 所有写操作记录到 `audit_log`
- A2A 消息永久留存
- 对话内容默认不用于训练（opt-in 才可用）

---

## 9. 非功能性要求对齐

| 指标 | 目标 | 验证方式 |
|---|---|---|
| Agent 工作台首屏 | < 1.5s | Lighthouse CI |
| A2A 消息延迟 | < 2s | 集成测试 |
| Dashboard 更新延迟 | < 3s | 端到端测试 |
| MVP 并发上限 | 500 员工/租户 | 负载测试（V0.4） |
| 审计日志保留 | 永久 + 冷归档 | PG append-only + S3 |

---

## 10. 模块间依赖图

```
AuthModule ─────────┐
                    │
OrgModule ──────────┼─── 基础层（MVP 必需）
AgentModule ────────┤
SkillModule ────────┘
         │
         ▼
TaskModule ─────────┐
WorkflowEngine ─────┤
ReviewEngine ───────┼─── 业务层
A2AGateway ─────────┤
HITLEngine ─────────┘
         │
         ▼
MemoryModule ───────┐
KnowledgeModule ────┼─── 能力增强层
LLMGateway ─────────┤
BudgetModule ───────┘
         │
         ▼
AuditModule ────────┐
RealtimeModule ─────┴─── 基础设施层
```

---

## 11. 风险与缓解（对齐 PRD §12）

与 PRD 一致，此处不重复，仅增补与 design.md 相关的技术选型风险：

| 风险 | 缓解 |
|---|---|
| Inngest Cloud 依赖 | 准备自托管 docker-compose 配置作 fallback（但不是降阶，是 opt-in） |
| mem0 API 依赖 | V0.2 切换到 self-hosted mem0 open-source 版本 |
| React Flow 12 breaking changes | 固定 minor 版本，订阅 release notes |
| A2A Protocol v1.3 breaking | 封装 A2AGateway 内部，升级集中处理 |

---

## 12. 对下一阶段的 Hand-off

**阶段 3（UI/UX）需要产出**：
- Claude 配色完整 design token
- 8 个页面的线框图（MVP 4 个为主）
- shadcn/ui 组件对 Paperclip 风格的改造指南
- Agent 对话 UI 的 Claude Code 风格 spec

**阶段 4（API）需要产出**：
- 全部 API 端点的详细 schema（含请求/响应）
- A2A 消息 JSON-RPC 2.0 格式
- SSE 事件流的 event 类型枚举

---

**Design 完成。**
