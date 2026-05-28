# Architecture Audit — Firefly

审查时间：2026-04-27 · 范围：firefly/web 全量 · 模式：只读

## Summary

整体姿态：Next.js 16 App Router 单体，路由层（app/）—UI 层（components/）—领域层（lib/）三层划分清晰；db schema 按领域切分（org / agent / task / a2a / workflow / theater / knowledge / audit）合理；server-only 边界靠 `import 'server-only'` 在 lib/ai、lib/inngest、lib/events、lib/api 等关键文件守住，组件对 db 的引用 100% 是 type-only，没有发现客户端组件直接调 drizzle 的越界。错误处理走统一 `apiError(code, msg)` + 17 种 `ApiErrorCode` 常量表，是这个项目最干净的部分。

但有两个**结构层面的隐患**最大：

1. **架构图与代码严重偏离**——架构图.md 宣称的 mem0、Qdrant、Google A2A SDK、HITL 状态机、LLM Gateway 路由、AI SDK v6 ToolLoopAgent 在源码里几乎都没落地（详见 Diagrams mismatch）。这不是一处遗漏，是七处。新成员按图理解架构会全面跑偏。
2. **服务端状态层缺失**——package.json 装了 `@tanstack/react-query` 但代码里**零引用**，所有数据获取都是组件里 `useEffect + fetch`，且大量轮询（如 sop-editor 每 8 秒、SSE + 独立 fetch 并存）。每次组件挂载就重新拉数据，没缓存、没去重、没自动刷新。再加 2-3 个新页面就会出现"同一份数据四处独立轮询"的雪崩。

## Findings

### P0 — 架构图描绘的核心组件未落地（架构与文档欺骗性偏离）

- **位置**：`firefly/架构图.md` ↔ `web/lib/`、`web/package.json`
- **问题**：架构图中「mem0 per-user 记忆」「Qdrant」「Google A2A v1.2 JSON-RPC + 签名 card」「HITL 12 点状态机」「Vercel AI Gateway 多 provider 路由」「Self-Improving Skills 三级冲突 p>c>pub」均无源码实现；package.json 装了 `mem0ai`、`@a2a-js/sdk`、`@tanstack/react-query`，源码全部零引用。
- **影响**：新成员上手按图找模块会失败；产品/演示对外承诺会与代码脱节；任何"加一个 mem0 集成"的任务会先卡在"为什么没有"的考古上。
- **证据**：
  - `Grep mem0` 在源码（排除 package.json/lockfile/env.ts 注释）匹配 0 处。
  - `Grep qdrant|Qdrant|QDRANT` 仅在 pnpm-lock.yaml 出现。
  - `Grep @a2a-js/sdk` 仅在 package.json/lockfile，`lib/a2a/` 只有 `deadlock.ts` 一个文件。
  - `Grep @tanstack/react-query` 仅在 package.json/lockfile。
  - `lib/ai/gateway.ts` 只有 23 行，仅做 env 校验 + 返回模型字符串，没有 provider 路由 / failover / token 计量。
  - `lib/env.ts` 24-25 行注释明确写："env vars the codebase doesn't actually read yet (e.g. mem0 memory, A2A agent-card JWT signing) are deliberately NOT in this schema"——开发者自己知道这事。
- **修复建议**：把架构图.md 标为"目标态"，加一份 `architecture-current.md` 描述当前真实形态；或拆 `架构图-v0.1-actual.md` 与 `架构图-v1.0-vision.md`。删除 package.json 中未引用的 4 个重型依赖（mem0ai、@a2a-js/sdk、@tanstack/react-query、@pixellab-code/pixellab）或立刻接入。
- **估时**：文档对齐 1h；依赖清理 0.5h；如要真接入 react-query 见 P1 #1。

### P1 — 服务端状态层缺失，所有数据获取走裸 fetch + useEffect

- **位置**：`web/components/**/*.tsx`（19 个组件 66 处 `fetch('/api/...`）
- **问题**：完全不用 react-query/swr。组件里大量 `useEffect(() => { fetch(...).then(setState) }, [])`，重复挂载就重复拉。`sop-editor.tsx` 同时跑 `/api/org/tree` 一次性 fetch + `/api/sops/:id/runtime` 8s 轮询；`right-rail.tsx` 13 处 fetch；同一份数据（org tree、users/me、agents）在 8 个组件被独立请求。
- **影响**：再加 2-3 个共享 org tree 的页面会出现"同时打 5 次 /api/org/tree"；切 tab 闪白；状态同步靠手动调用上层 setState（`org-chart.tsx` 1054 行就是这种状态接力的产物）。
- **证据**：
  - `web/components/workflows/sop-editor.tsx:480-500`：8 秒 setInterval 轮询 `/api/sops/:id/runtime`，无去抖、无 ETag。
  - `web/components/my-agent/right-rail.tsx`：13 处 fetch 调用。
  - 既装了 react-query 又一次都没 import，是装了忘了。
- **修复建议**：选择一个：(a) 真用 react-query，建 `lib/queries/` 集中 query key + fetcher，组件改成 `useQuery`；(b) 用 Next.js Server Components + `fetch()` cache + `revalidatePath`，把客户端 fetch 改造成 RSC + Server Action。建议 (a)：成本更小、和现有 'use client' 边界冲突小。
- **估时**：选 (a) 改造 12 个高频 endpoint 约 1.5-2 天。

### P1 — 单一 server action 形同虚设，所有写操作走 API route

- **位置**：`web/app/actions/locale.ts`（仅此一个 server action）
- **问题**：Next.js App Router 推荐表单/写操作走 server action，整个项目只有 locale 一个。所有写操作（保存 SOP、创建 task、A2A 消息）走 `/api/.../route.ts`，组件 fetch 后手动处理 200/401/403/409。`apiError` 表 17 种 code 客户端要分别 switch。
- **影响**：表单提交不能用 `useFormStatus`、`useActionState`、`useOptimistic`；客户端要重复写 try/catch + toast.error 模板；类型在 API route handler 与组件之间靠 fetch JSON 隐式契约对齐，schema 改字段无类型保护。
- **证据**：
  - `Grep 'use server'` 仅 1 个匹配（`app/actions/locale.ts`）。
  - `app/api/` 下有 ~30 个 route.ts。
  - 每个写操作组件都重复 fetch + apiError 分支判断。
- **修复建议**：把 19 个写操作（保存 SOP、提交 task、批准 A2A 等）逐步迁移成 server action，保留 query 走 API。或保持现状但用 `zod-form-data` + 共享类型契约文件，至少做静态对齐。
- **估时**：渐进迁移，每个写操作 0.5-1h；优先改 5 个高频表单（agent prompt、sop save、task submit）共 4h。

### P1 — 巨型客户端组件（995 / 1054 行）业务逻辑泄漏到 UI

- **位置**：
  - `web/components/workflows/sop-editor.tsx` 995 行
  - `web/components/organization/org-chart.tsx` 1054 行
- **问题**：sop-editor.tsx 里包含 SopNode 渲染 + 7 种 nodeType 分支（TYPE_ICONS / TYPE_I18N_KEYS / PALETTE_DESC_KEYS / RUNTIME_STYLES / NODE_TYPES / EDGE_TYPES / ADDABLE_TYPES）+ undo/redo 历史栈 + dirty hash 计算 + 8s 轮询 + 键盘快捷键 + DAG 校验调用。`addNewNodeType` 时要在该文件至少 4 处加分支，并同步改 db schema、i18n、validation、generator。
- **影响**：添加新 SopNodeType 的扩展点是 8 个不同位置（你的任务清单第 4 条要回答的"添加新 SOP node type 的代价"）。任何视觉改动先要懂 DAG 算法。
- **证据**：
  - `lib/db/schema/workflow.ts` 定义 7 种 SopNodeType 字面量。
  - `Grep SopNodeType` 在 9 个文件出现，包括 i18n、generator、wizard、editor、drawer。
  - sop-editor.tsx 行 101-129 有三组 `Record<SopNodeType, ...>` 静态映射。
- **修复建议**：建 `lib/sop/node-registry.ts`，把每个 nodeType 的 icon、i18n key、palette desc、runtime style、addable、validator 集中到一个 entry。SopEditor 从 registry 派生表，新增 nodeType 改 1 处。把 SopNode 渲染拆出独立文件，把 dirty hash + history 抽到 `useSopEditorHistory` hook。
- **估时**：1.5 天（registry 0.5d + 拆组件 1d）。

### P1 — Inngest 任务无显式重试 / 失败兜底策略

- **位置**：`web/lib/inngest/functions/{task-review,theater-meeting,theater-overload}.ts`
- **问题**：3 个 inngest function 都用默认 retry 配置（Inngest 默认 4 次指数退避），没有 `retries` 字段、没有 `onFailure` handler、没有死信队列。`task-review.ts` 步骤 `run-ai-review` 失败会无限退避到 4 次后静默放弃，`tasks.reviewStatus` 永远停在 `not_started`，前端无任何提示。
- **影响**：AI review 在 LLM 限流时会有大量任务卡在 under_review 永不可见；theater meeting 中途失败 transcript 不完整也无报告；运维要靠去 Inngest 控制台手翻才能发现。
- **证据**：
  - `task-review.ts` `inngest.createFunction({ id, name }, ...)` 配置只有 id+name，无 retries/onFailure。
  - `Grep throw new Error|catch \(e in lib/inngest/functions` 仅 1 处。
  - `task-review.ts:82-96` 仅对"找不到 reviewer"做了静默 skip + 审计日志，对"AI 调用失败"完全裸跑。
- **修复建议**：每个 function 显式 `{ retries: 3, onFailure: async ({event, error}) => { await persistFailure(...); publish({type:'review.failed', ...}) } }`；为 `tasks.reviewStatus` 加 `'review_failed'` 枚举值。
- **估时**：4h。

### P1 — Theater 状态四处存储，对齐机制薄弱

- **位置**：`web/lib/theater/{store.ts, bus.ts}` + `lib/db/schema/theater.ts` + `lib/events/bus.ts` + Phaser scene state
- **问题**：theater 模块同一份"agent 状态"分布在四处：(1) Postgres `theater_meetings` 表、(2) `lib/events/bus.ts` 内存 pub/sub、(3) `lib/theater/store.ts` zustand client store、(4) Phaser `OfficeWorldScene` 内部 state。同步靠 SSE 事件推送 `theater.agent.state`，事件丢一个客户端就掉队。无 reconcile 机制（无定期全量 sync）。
- **影响**：刷新前后状态可能不一致；多 tab 打开 theater 状态可能漂移；events bus 是单实例内存（`lib/events/bus.ts:8` 注释自己说了"MVP-simple"），多 region 部署直接失效。
- **证据**：
  - `lib/events/bus.ts:5-9` 注释："In-memory event bus for SSE fanout. MVP-simple pub/sub — suitable for single-instance deployment. For multi-region (V0.2+), swap with Supabase Realtime / Redis pub/sub."
  - `lib/theater/store.ts` zustand 全 client，`bus.ts` 全 server，`store.ts` 与 db schema 字段名不完全对齐（`agentDisplayName` vs `agents.name`）。
- **修复建议**：(a) 把"权威态"明确收敛到 db，client store 只缓存最近一次 SSE；增加 SSE 重连后调一次 `/api/theater/snapshot` 全量对齐。(b) 把 bus.ts 抽象成 interface，预留 redis 实现位。
- **估时**：1 天。

### P2 — A2A 协议命名误导，实际是内部消息表

- **位置**：`web/lib/db/schema/a2a.ts`、`web/lib/a2a/deadlock.ts`、`web/app/api/a2a/`
- **问题**：架构图说"Google A2A v1.2 JSON-RPC + 签名 agent card"，实际 schema 是普通的 `a2a_messages` 表（sender/receiver/type/body），路由是 RESTful（`/api/a2a/messages`、`/api/a2a/threads`），没有 JSON-RPC 2.0 envelope，没有 agent card 注册中心，没有签名校验。`@a2a-js/sdk` 装了不用。
- **影响**：以"a2a"命名给读代码的人造成"这是协议实现"的错觉；如果未来真要符合 Google A2A 1.2，要么改名要么重写。
- **证据**：`lib/a2a/` 目录只有 `deadlock.ts` 一个文件；api 路由是 REST 不是 RPC；schema 字段是数据库视角不是协议视角。
- **修复建议**：把 `lib/a2a` → `lib/messages` 或 `lib/inter-agent`；保留 schema 表名兼容；在文档里写清楚"内部受 A2A 启发的简化版"。
- **估时**：3h（重命名 + 文档）。

### P2 — db schema 紧耦合 UI（jsonb 反模式）

- **位置**：`web/lib/db/schema/workflow.ts:11`（`graph: jsonb('graph').$type<SopGraph>()`）、`agent.ts:22`（`representationBoundary: jsonb`）
- **问题**：SopGraph 是 ReactFlow 的渲染态结构（含 `position: {x,y}`），直接存进 db 的 jsonb 列。UI 改个 layout 算法就要改 schema 类型；后端任何"按节点查"操作都要 jsonb path 查询，无法走索引。
- **影响**：无法在 SQL 层做"找出所有引用了 agent X 的 SOP 节点"这种查询；UI 改造（如换图引擎）影响 db 层。
- **证据**：`workflow.ts:26-37` SopGraphNode 含 position；jsonb 列没有 GIN 索引。
- **修复建议**：拆 `sop_nodes` / `sop_edges` 关系表 + 单独 `sop_layouts` 表存 UI 坐标；jsonb 只留真正的 schema 灵活字段（inputSchema/outputSchema）。
- **估时**：2 天（含迁移）。

### P2 — 没有 error.tsx / global-error.tsx / not-found.tsx

- **位置**：`web/app/`
- **问题**：App Router 的错误边界完全没有。任何 page.tsx 抛错走默认 Next.js 错误页，没有品牌一致的 fallback、没有 reset 按钮、没有错误日志上报钩子。
- **影响**：生产环境用户撞到错误是空白页或 Next 默认黑底白字。
- **证据**：`find app -name "error.tsx" -o -name "global-error.tsx" -o -name "not-found.tsx"` 0 结果。
- **修复建议**：加 `app/error.tsx`、`app/global-error.tsx`、`app/not-found.tsx`，三层错误边界。
- **估时**：2h。

### P2 — Prompt 模板硬编码 + 中英混排，无版本化

- **位置**：`web/lib/ai/prompts.ts`（100 行 string template）、`web/lib/inngest/functions/theater-meeting.ts:58-67`（中文 prompt）、`web/lib/ai/{review,sop-discussion,sop-generator,prompt-generator,knowledge-pipeline}.ts`
- **问题**：Prompt 散落在 7 个 lib/ai 文件 + 1 个 inngest function；同一个 agent 的 system prompt 在 `lib/ai/prompts.ts` 和 theater-meeting 里语气、字段都不一样；中英文混排（`prompts.ts` 英文为主，`theater-meeting.ts` 中文为主）；无版本号、无 A/B 切换。
- **影响**：调 prompt 要 grep 8 个文件；产品同学想 A/B 测试只能改代码 + 部署。
- **证据**：`Grep '@/lib/ai/'` 在 inngest functions 仅引 gateway/review，prompt 是各 function 内嵌字符串。
- **修复建议**：建 `lib/ai/prompt-templates/{agent.system, theater.discussion, review.judge, sop.generate}.ts`，每个导出 `{ version: '1.0', render(args): string }`；inngest function 调 template 而非内嵌。
- **估时**：1 天。

### P3 — i18n 仍有少量 hardcoded 中文

- **位置**：`web/components/theater/scene/{OfficeWorldScene,Character}.ts`、`web/components/messages/lifecycle-capsule.tsx`、`web/components/theater/MeetingTopicBar.tsx`
- **问题**：Phaser scene 文件里中文（"提交"、"加载中"等）以及部分 UI 文案没走 next-intl。
- **证据**：`Grep '提交|保存|加载中|...'` 在 4 个文件命中。
- **修复建议**：搬到 `i18n/messages/zh.json` + `en.json`。
- **估时**：3h。

### P3 — components/ 子目录命名风格不统一

- **位置**：`web/components/theater/`（PascalCase：`ConversationPanel.tsx`）vs 其他（kebab-case：`agent-detail-drawer.tsx`）
- **问题**：theater 子目录用 PascalCase，其他全 kebab-case。
- **修复建议**：统一为 kebab-case 与 Next.js 社区惯例对齐。
- **估时**：1h。

## Diagrams mismatch（架构图.md vs 实际代码）

| 架构图声称 | 实际代码 |
|---|---|
| "Per-user 记忆 mem0 user/sess/agent scope" | `mem0ai` 在 package.json，源码 0 引用 |
| "Google A2A v1.2 (LF) JSON-RPC 2.0 + 签名 card" | `lib/a2a/` 只有 deadlock.ts；REST 风格 `/api/a2a/messages`；无 JSON-RPC envelope；无 agent card；`@a2a-js/sdk` 0 引用 |
| "RAG pgvector + embedMany 三层命名空间 + 检索计数" | `lib/ai/embeddings.ts` 存在；schema 中 `knowledgeDocuments` 含向量字段；但"三层命名空间"和"检索计数"未在代码看到 |
| "HITL 审批引擎 AI SDK v6 HITL 原语 + 12 点状态机" | `lib/ai/tools.ts` 注释里写"actual approval gating wired at the Agent runtime layer (see lib/ai/runtime.ts)"——但 `lib/ai/runtime.ts` **不存在**；HITL 12 点散落在各 schema 字段 + apiError code，无中心状态机 |
| "LLM 路由 Vercel AI Gateway 多 provider 字符串路由 + token 计量 + failover" | `lib/ai/gateway.ts` 23 行，只做 env 校验返回模型字符串；无 failover、无 token 计量、无多 provider |
| "Self-Improving Skills + 三级冲突 p > c > pub" | `skill_versions` 表存在；冲突解析（personal > company > public）的实现位置未发现专门 resolver 文件 |
| "Vercel AI SDK v6 ToolLoopAgent" | 实际用 `streamText({ tools, stopWhen: stepCountIs(10) })`；非 ToolLoopAgent class |
| "应用层 4 个核心可视化模块由同一图引擎驱动" | dashboard 用自定义 task-flow-graph；workflows 用 @xyflow/react；organization 用 @xyflow/react；theater 用 Phaser 4。**4 个不同的引擎**，不是同一个 |
| "Tailwind v4 + shadcn/ui AI elements + @assistant-ui/react" | Tailwind v4 ✓ shadcn ✓ `@assistant-ui/react` 不在 package.json |

## Out of scope

- 安全审计（XSS/CSRF/RBAC 越权细节）—— 走 security-review skill。
- 性能基准（DB 索引覆盖、N+1 query、bundle size）—— 需要运行时 profiling。
- 测试覆盖率 / e2e 完整度 —— 走 acceptance-testing skill。
- 具体 SQL migration 文件审查（`drizzle/` 内容未深入）。
- Phaser scene 渲染逻辑细节、Inngest 控制台运行时配置。
- 代码风格一致性 / typo / lint 配置。
- 移动端响应式断点。
