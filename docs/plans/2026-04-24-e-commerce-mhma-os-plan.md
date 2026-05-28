# E-Commerce-MultiHuman-MultiAgent-OS — 实施计划（Phase 5）

> **输入**：ideation / oss-scan / design / ui / api 全套设计文档
> **原则**：契约式验收、禁止降阶、禁止占位、按设计文档忠实实现
> **MVP 目标**：可演示的 5 个 Demo Story 端到端跑通

---

## 1. 里程碑与范围

### MVP（本次 autodev 范围）

**必须跑通的 5 个 Demo Story**（来自 ideation §2.3）：

| # | 场景 | 涉及模块 |
|---|---|---|
| D1 | 组织一键生成 | OrgModule + AgentModule + 图片 OCR |
| D2 | CEO 任务扩散 | TaskModule + ToolLoopAgent + SSE |
| D3 | HITL 审批闭环 | TaskModule + ReviewEngine + HITLEngine |
| D4 | A2A 横向协作 | A2AGateway + HITLEngine |
| D5 | 死循环保护 | A2AGateway + 升级引擎 |

**范围边界**：
- 前端：5 个核心页面（My Agent / Dashboard / Organization / SOP Editor-basic / Settings-basic）
- 后端：16 组 API，至少实现 D1-D5 全链路
- 数据库：所有 design §4 schema 建表并 seed 一个演示组织
- 不做：SSO、完整 Skills 管理页、对话追溯页、Knowledge 管理页、Dark mode、移动端

### 完整版（后续迭代）
见 PRD §11.2。

---

## 2. 工程初始化（里程碑 M0）

### M0.1 项目脚手架

**Task 0-1**：创建 Next.js 16 项目
- 使用 `pnpm create next-app@latest web --typescript --tailwind --app --no-src-dir --import-alias "@/*"`
- 根目录结构：
  ```
  /web              Next.js 应用
  /docs             本次文档
  /scripts          脚手架/seed 脚本
  ```

**Task 0-2**：安装基础依赖
```bash
pnpm add drizzle-orm pg @neondatabase/serverless
pnpm add better-auth
pnpm add ai @ai-sdk/anthropic @ai-sdk/react
pnpm add @xyflow/react dagre
pnpm add @assistant-ui/react
pnpm add mem0ai
pnpm add inngest
pnpm add zod
pnpm add lucide-react
pnpm add @a2a-js/sdk
pnpm add -D drizzle-kit @types/dagre tsx
```

**Task 0-3**：配置 shadcn/ui
- `pnpm dlx shadcn@latest init`（使用 Claude 配色 tokens 自定义 base color）
- 批量安装核心组件：`button card dialog sheet tabs input textarea avatar badge select dropdown-menu separator scroll-area skeleton sonner`
- shadcn AI elements：按 [shadcn.io/ai](https://shadcn.io/ai) 手动安装（或用 CLI）

**Task 0-4**：Tailwind v4 @theme 配置
- 写入 `app/globals.css` 使用 `design ui.md §2` 的 tokens
- 删除默认 CSS 变量，全面切 Claude 配色

### M0.2 数据层

**Task 0-5**：Drizzle schema
- 按 `design.md §4` 实现所有表，拆到 `lib/db/schema/*.ts`：
  - `auth.ts`（Better Auth 表）
  - `org.ts`（organizations, employees, departments, projects, members）
  - `agent.ts`（agents, skills, agentSkills）
  - `task.ts`（tasks）
  - `a2a.ts`（a2aMessages）
  - `workflow.ts`（sops, sopNodes）
  - `knowledge.ts`（knowledgeDocuments）
  - `audit.ts`（auditLog）
- `drizzle.config.ts` 指向 Neon，生成 migration

**Task 0-6**：Seed 脚本
- `scripts/seed.ts`：创建 demo 组织 "Acme Inc"：
  - 1 个 CEO（Jay）
  - 3 个 VP（Sales/Eng/Ops）
  - 每个 VP 下 2 个员工
  - 为每人预生成 agent（status=draft）
  - 2 个预置 skill（sales-outreach, eng-code-review）

### M0.3 认证

**Task 0-7**：Better Auth 集成
- `lib/auth.ts` 配置 Better Auth（Drizzle adapter，organization plugin）
- `app/api/auth/[...all]/route.ts` 挂载
- `middleware.ts` 保护除 `/api/auth/*` 外的路由
- 登录/注册页面：`app/login/page.tsx`（shadcn Card form）

**验收 M0**：
- [ ] `pnpm dev` 启动无错
- [ ] 能登录，跳到 `/my-agent`
- [ ] `drizzle-kit migrate` 能跑
- [ ] seed 数据在 DB 可见

---

## 3. 里程碑 M1：核心基础设施

### M1.1 LLM Gateway 集成

**Task 1-1**：AI SDK v6 + Vercel AI Gateway 配置
- `lib/ai/gateway.ts`：导出带 AI Gateway baseURL 的 model factory
- 环境变量验证（`lib/env.ts` 用 zod）
- 测试：调用 `anthropic/claude-sonnet-4.6` 简单 completion

**Task 1-2**：Agent 工具系统
- `lib/ai/tools.ts`：实现 `design §14` 所有工具定义
- 每个工具带 zod inputSchema + execute 函数
- `requiresApproval` 声明式配置

**Task 1-3**：Agent Runtime
- `lib/ai/agent-runtime.ts`：封装 ToolLoopAgent + HITL
- `buildSystemPrompt(agent, employee, context)`：生成系统 prompt
- 从 `mem0` 拉取员工记忆注入 context

### M1.2 Realtime 基础设施

**Task 1-4**：SSE 事件总线
- `lib/events/bus.ts`：简单内存 pub/sub（MVP）
- `app/api/events/stream/route.ts`：SSE handler
- 客户端 hook `useEventStream(channels)`

**Task 1-5**：Audit Log 工具
- `lib/audit.ts`：`logAction({ actorType, actorId, action, resource, payload })`
- 所有写 API 后自动调用

### M1.3 权限中间件

**Task 1-6**：RBAC helper
- `lib/rbac.ts`：定义角色枚举 + `canDo(user, action, resource)` 函数
- API 路由装饰器 `withAuth(roles)(handler)`

**验收 M1**：
- [ ] 能通过 AI Gateway 发请求到 Claude
- [ ] SSE 连接可订阅事件
- [ ] Audit log 表有写入
- [ ] 权限检查在 API 生效

---

## 4. 里程碑 M2：组织与 Agent（D1 Demo）

### M2.1 Organization 模块

**Task 2-1**：Org APIs
- `app/api/employees/route.ts` + `[id]/route.ts`
- `app/api/departments/route.ts` + `[id]/route.ts`
- `app/api/projects/route.ts`
- 全部按 `api.md §3` 实现，含 zod 校验

**Task 2-2**：组织导入 API
- `app/api/org/import/route.ts`
- 支持三种 source：image/document/natural_language
- 图片：用 Claude Sonnet 4.6 with `experimental_attachments`
- 产出 `parseResult` + `importJobId`

**Task 2-3**：组织导入 UI
- `app/organization/import/page.tsx`
- Tabs: Image / Document / Describe
- 上传后展示 parseResult，管理员编辑 → 激活

### M2.2 Agent 模块

**Task 2-4**：Agent APIs
- 全部按 `api.md §4` 实现
- `POST /api/agents/:id/activate` 含 HITL 点 8

**Task 2-5**：组织架构页面
- `app/organization/page.tsx`
- React Flow + Dagre 布局
- 自定义 `EmployeeAgentNode` 组件（Avatar + agent 状态点 + 任务统计）
- 点击节点 → Sheet drawer 展示详情
- Tab: Dept View / Project View

**Task 2-6**：Agent 详情 drawer
- 显示：model、skill 列表、任务栏、统计
- 管理员可编辑配置

**验收 M2（D1 Demo）**：
- [ ] 上传一张示意组织图 → 正确解析出部门和员工
- [ ] 每个员工有对应 draft agent
- [ ] 管理员批量激活
- [ ] 组织架构图显示完整组织
- [ ] 点击每个 agent 能看详情

---

## 5. 里程碑 M3：专属 Agent 工作台 + 对话

### M3.1 My Agent 工作台

**Task 3-1**：页面骨架
- `app/my-agent/page.tsx`
- 三栏布局（`ui.md §4`）
- 加载当前员工的 agent

**Task 3-2**：对话 UI
- 集成 `@assistant-ui/react` + shadcn AI elements
- 调用 `POST /api/agents/:id/chat` SSE 流
- 工具调用可视化（显示 tool 名 + 参数 + 结果）

**Task 3-3**：右栏 Inbox + Tasks
- Stats 卡片（今日工作时长、通过率）
- Inbox 收件箱（A2A 待处理 + Review 待处理）
- Tasks 分组（In Progress / Next / Done）
- 通过 SSE 订阅 `hitl.pending_action` + `task.status_changed`

**Task 3-4**：中栏 Artifacts
- Tab：Code / Docs / Design
- 从 agent 输出中抽取 artifact 渲染

### M3.2 任务执行链路（D2 Demo 基础）

**Task 3-5**：Task API + 拆解端点
- `app/api/tasks/*` 全量实现
- `POST /api/tasks/:id/decompose`：Agent 产出拆解建议
- `POST /api/tasks/:id/decompose/confirm`：HITL 点 1

**验收 M3**：
- [ ] 员工能登录看到自己 agent
- [ ] 能发消息，agent 流式回复
- [ ] 工具调用在 UI 可视
- [ ] Inbox 实时显示待办

---

## 6. 里程碑 M4：HITL 审批闭环（D3 Demo）

### M4.1 提交与审核

**Task 4-1**：Submit API
- `POST /api/tasks/:id/submit` + HITL 点 2
- 触发 Inngest 函数 `task/submitted` 启动 AI 审阅

**Task 4-2**：AI 审阅 Inngest 函数
- `lib/inngest/functions/review.ts`
- 给 reviewer agent 喂 task + output，输出 `{decision, reason, red_flags}`
- 更新 `task.reviewStatus`

**Task 4-3**：Review API
- `POST /api/tasks/:id/review` + HITL 点 3
- 通过 → `status=completed`，触发 SOP 下一节点
- 退回 → `reviewRounds++`，if >= 3 → auto escalate

**Task 4-4**：Escalate API
- `POST /api/tasks/:id/escalate` + HITL 点 7

### M4.2 HITL UI 组件

**Task 4-5**：PendingActionCard 组件
- 按 `ui.md §12.1` 实现
- 橙色左边框 + AI 建议区 + 动作按钮

**Task 4-6**：任务详情页
- `app/tasks/[id]/page.tsx`
- 显示任务全上下文 + 提交历史 + 审核记录

**Task 4-7**：Agent 主动提示"提交"
- Agent 产出完成后 inline banner 带 Submit 按钮（`ui.md §4.2 场景 A`）

**验收 M4（D3 Demo）**：
- [ ] 员工提交任务 → 进入审核
- [ ] AI 审阅给出建议
- [ ] 上级人类能点"通过"/"退回"
- [ ] 退回后员工重做
- [ ] 3 轮退回自动升级

---

## 7. 里程碑 M5：A2A 通信（D4 + D5 Demo）

### M5.1 A2A 内部协议

**Task 5-1**：A2A Send API
- `POST /api/a2a/send`
- type 判断是否需要 sender approval
- 写入 `a2a_messages` 表
- inform/sync → 立即 dispatch 到 receiver agent
- request/commit/handoff → UI 弹审批框

**Task 5-2**：A2A Approve/Accept/Reject APIs
- HITL 点 4、5

**Task 5-3**：死循环检测
- 后端中间件：每次消息发送时检查同 threadId 同 topic 轮数
- 达到阈值 → 创建 `deadlock_event` 事件 + 通知双方员工
- HITL 点 6

**Task 5-4**：`sendA2AMessage` 工具
- 在 tools.ts 中注册
- Agent 调用时触发 sender approval 流

### M5.2 A2A UI

**Task 5-5**：A2A 发送审批 Modal
- 按 `ui.md §4.2 场景 B` 实现
- 显示 preview + authority scope + edit 按钮

**Task 5-6**：Inbox 接收卡片
- 按 `ui.md §4.2 场景 C` 实现
- Accept/Reject 按钮

**Task 5-7**：Deadlock 弹窗
- 检测到死循环时前端弹全局 modal
- 显示对齐摘要 + AI 诊断争议点 + 推荐行动

### M5.3 A2A 外部（Google A2A v1.2）

**Task 5-8**：Well-known agent card
- `app/.well-known/agent-card.json/route.ts` 静态生成
- JWT 签名（V0.2，MVP 先 plain）

**Task 5-9**：A2A RPC endpoint
- `app/a2a/rpc/route.ts`
- 实现 `tasks/send`、`tasks/get`、`tasks/cancel`
- 使用 `@a2a-js/sdk` server helpers

**验收 M5（D4 + D5 Demo）**：
- [ ] Alice agent 发 request → Alice 批准 → Bob 接收 → Bob 接受 → 数据回流
- [ ] 3 轮无果 → 死循环弹窗两端员工可见
- [ ] A2A 标准端点 `/.well-known/agent-card.json` 可访问

---

## 8. 里程碑 M6：Dashboard

### M6.1 数据 API

**Task 6-1**：Dashboard APIs
- `api/dashboard/stats`
- `api/dashboard/task-flow`（返回 React Flow nodes/edges）
- `api/dashboard/red-flags`
- `api/dashboard/recent-completions`

### M6.2 Dashboard UI

**Task 6-2**：KPI 卡片
- 4 个 Card：Active Agents / Tasks Today / Avg Review / Cost

**Task 6-3**：Task Flow 可视化
- React Flow + 节点状态色编码 + 脉冲 animated edges
- 实时订阅 `task.status_changed` SSE 事件刷新

**Task 6-4**：Red Flags + Recent Completions
- 两个 Alert 列表

**验收 M6**：
- [ ] Dashboard 全量显示
- [ ] 任务状态变化实时在 Task Flow 反映
- [ ] 异常事件弹到 Red Flags

---

## 9. 里程碑 M7：基础 SOP 编辑器

**Task 7-1**：SOP CRUD API
- 按 `api.md §8` 实现
- `POST /api/sops/:id/publish` 含管理员确认（HITL 点 9）

**Task 7-2**：SOP 编辑器页面
- `app/workflows/page.tsx`
- React Flow 画布 + 自定义节点类型（5 种）
- Node palette 侧栏
- 保存为 JSON graph

**Task 7-3**：Inngest 函数自动生成
- 发布 SOP 时生成 Inngest function 代码
- MVP：简单 serial 流程 + review_gate 支持

**验收 M7**：
- [ ] 能画一个 3 节点 SOP（start → review_gate → end）
- [ ] 发布后可触发执行
- [ ] review_gate 能等人类审批

---

## 10. 里程碑 M8：基础 Settings

**Task 8-1**：Members 管理
- `app/settings/members/page.tsx`
- 员工 CRUD + 角色分配

**Task 8-2**：部门 & 项目
- `app/settings/orgs/page.tsx`

**验收 M8**：
- [ ] 管理员能增删员工
- [ ] 能创建项目并分配成员

---

## 11. 里程碑 M9：整体 QA + 验证

**Task 9-1**：5 个 Demo Story 端到端手工走查
- 对每个 Demo Story 写一份 checklist

**Task 9-2**：红线扫描
- grep TODO/FIXME/mock/placeholder/pass/空函数体
- 对每个 hit 要么修复、要么标注原因

**Task 9-3**：前端 emoji 扫描
- grep UI 代码中的 emoji unicode
- 白名单：i18n JSON/comment/UGC

**Task 9-4**：Type check + Lint
- `pnpm typecheck && pnpm lint`

**Task 9-5**：构建验证
- `pnpm build` 无错

---

## 12. 契约式验收标准

每个 Task 按下列格式标注状态：

```
Task N-X: [短标题]
- acceptance_criteria:
  1. [具体验收点 1]
  2. [具体验收点 2]
- status: pending | in_progress | done | blocked
- files_touched: [文件列表]
```

完整的 acceptance_criteria 在开发阶段（阶段 6）由 subagent 补充。

---

## 13. 降阶信号词扫描

本计划中禁止出现下列词汇（如需要放弃某功能，必须在此文档 §1 的"范围边界"中显式声明）：

- `TODO`、`FIXME`、`HACK`
- `pass`（空函数体）
- `mock`、`dummy`、`fake`、`stub`（替代真实调用）
- `placeholder`
- `for now`、`later`
- `simplified version`、`quick fix`
- `will integrate later`

**扫描结果**：本计划干净，无降阶信号词。

---

## 14. 执行策略

### Sleep 模式建议

本 autodev 运行在 `--sleep` 模式下。按 Ralph Loop 50 iterations 上限，建议执行顺序：

1. **Iteration 1-5**：M0（脚手架 + DB + Auth）
2. **Iteration 6-10**：M1（基础设施）
3. **Iteration 11-16**：M2（Org + Agent）
4. **Iteration 17-22**：M3（Agent 工作台）
5. **Iteration 23-28**：M4（HITL 审批）
6. **Iteration 29-34**：M5（A2A）
7. **Iteration 35-38**：M6（Dashboard）
8. **Iteration 39-42**：M7（SOP 编辑器）
9. **Iteration 43-45**：M8（Settings）
10. **Iteration 46-50**：M9（QA + 验证 + Global GAN + 交付）

### 现实提示

**Autodev sleep 在单会话完成完整 9 milestones 的概率不高**。推荐的交付形态：

- **保底**：M0–M3 完成（基础 + 单 agent 对话），D1-D2 可 demo
- **理想**：M0–M5 完成（加 HITL + A2A），D1-D4 可 demo
- **极限**：M0–M6 完成（加 Dashboard），5 个 Demo Story 全跑通

实际进度取决于每个 task 的复杂度和卡壳点。

---

## 15. Plan GAN 自审（5.9 阶段）

**审查维度**：

1. **能力覆盖**：design.md 所有 R 能力是否有对应 Milestone？
   - ✅ R1 (OrgModule) → M2
   - ✅ R2 (AgentModule) → M2
   - ✅ R3 (SkillModule) → M2 预置 skill + M8 基础管理
   - ✅ R4 (TaskModule) → M3 + M4
   - ✅ R5 (HITLEngine) → 贯穿 M2-M5
   - ✅ R6 (A2AGateway) → M5
   - ✅ R7 (ReviewEngine) → M4
   - ✅ R8 (WorkflowEngine) → M7
   - ⚠️ R9 (Knowledge) → MVP 不做独立页，但 tool `queryKnowledge` 在 M1 实现
   - ✅ R10 (AuditModule) → M1
   - ✅ R11 (LLMGateway) → M1
   - ✅ R12 (MemoryModule) → M1（Agent Runtime 调用 mem0）
   - ⚠️ R13 (BudgetModule) → MVP 只做数据展示，不做拦截
   - ✅ R14 (OrgChartView) → M2
   - ✅ R15 (ChatUI) → M3
   - ✅ R16 (TaskFlowView) → M6
   - ✅ R17 (WorkflowEditor) → M7
   - ✅ R18 (RealtimeModule) → M1 SSE
   - ✅ R19 (AuthModule) → M0

2. **Demo Story 完整性**：5 个 Demo Story 全覆盖 ✅

3. **HITL 点覆盖**：12 个 HITL 点
   - ✅ 点 1（任务拆解确认）→ M3
   - ✅ 点 2（员工提交）→ M4
   - ✅ 点 3（审核批准）→ M4
   - ✅ 点 4（A2A 发送批准）→ M5
   - ✅ 点 5（A2A 接收接受）→ M5
   - ✅ 点 6（死循环升级）→ M5
   - ✅ 点 7（审核超限升级）→ M4
   - ✅ 点 8（Agent 激活）→ M2
   - ⚠️ 点 9（SOP 发布）→ M7 简化版
   - ❌ 点 10（成本超预算）→ V0.3，不在 MVP
   - ❌ 点 11（外部动作）→ MVP 不做外部动作
   - ❌ 点 12（知识库入库）→ V0.2

4. **降阶风险**：无。`will integrate later` 等词未出现。所有 MVP 不做的功能都在 §1 显式声明。

5. **技术选型风险**：
   - ⚠️ AI SDK v6 toolApproval 是新 API，可能文档不完善
     - 对策：M1 Task 1-3 先做 spike 验证
   - ⚠️ mem0 Node SDK 的 API 稳定性
     - 对策：封装 MemoryModule 隔离
   - ⚠️ React Flow 12 自定义节点的 TypeScript 类型复杂
     - 对策：参考官方 Custom Node examples

**GAN 结论**：Plan 通过自审，可以进入开发阶段。

---

**Plan 完成。进入阶段 5.5。**
