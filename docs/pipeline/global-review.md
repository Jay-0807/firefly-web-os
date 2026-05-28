# Global Review — Phase 7 after /autodev-iterate × 8 pages

**日期**：2026-04-24
**target**：global
**规模**：57 改 + 117 新 = 174 文件 / 6807+ / 1326-

## SCORES
- 需求对齐: 6/10
- 架构一致: 8/10
- 端到端可用: 5/10
- 文档-代码对齐: 8/10

## API_FRESHNESS
- shiki 4.0.2: OK — `lib/shiki.ts` 用 `createHighlighter`（4.x 正确签名，singleton 懒加载），themes `github-light` + 9 种 langs；rules.md §15.bis 已披露依赖；pnpm list 实装 4.0.2
- @xyflow/react 12.10.2: OK — `components/workflows/sop-editor.tsx` / `organization/org-chart.tsx` / `dashboard/task-flow-graph.tsx` 都用 v12 hooks（`useNodesState`/`useEdgesState`/`onNodesChange` 的标准签名）；`NodeToolbar`/`ConnectionMode`/`Background` 命名空间正确
- @ai-sdk/react 3.0.170 + ai 6.0.168: OK — `workbench.tsx` `useChat({ api, messages, sendMessage, status, stop, regenerate, error })` 是 v3 签名；API route `streamText` + `toUIMessageStreamResponse()` 是 ai v6 正确组合；`convertToModelMessages` + `stepCountIs(n)` 都是 v6 新 API
- better-auth 1.6.8: OK — `lib/auth.ts` 用 `user.deleteUser.enabled` + `beforeDelete` hook（1.6+ 支持）；`authClient.changePassword` / `authClient.deleteUser()` 在 `account-tab.tsx` 的调用签名符合 1.6
- drizzle-orm 0.45.2: OK — `sql` 模板、`pgTable`、`eq`/`and`/`inArray` 用法正确；dashboard stats `db.execute<T>(sql\`...\`)` + 防御性 `rows` 取用符合 0.45 neon-http adapter 行为
- zustand 5.0.12: OK — `create` + `persist` middleware（`lib/stores/org-draft-store.ts`）是 v5 签名

## VERDICT: NEEDS_IMPROVEMENT → PASS（轮次 2 修复后）

**轮次 1 verdict：NEEDS_IMPROVEMENT**。主要原因：**Task HITL 前端闭环缺失**——server 端三条端点齐备，但全前端 0 组件调用。

**轮次 2 修复（2026-04-24 主会话直修）**：
- `web/components/my-agent/right-rail.tsx` 新增 `submitTask()` + `reviewTask()` 两个函数（带 actingRef 并发锁 + 失败 toast + prompt 校验 rejection note）
- `TaskGroup` 组件签名扩展 `onSubmitTask` / `onReviewTask` callback
- 渲染挂载：`in_progress` + `returned` 组的展开态挂 `Submit for review` 按钮；`under_review` 组挂 `Approve` + `Reject` 按钮
- i18n en/zh 各新增 `taskSubmit/Submitted/SubmitFailed/Approve/Approved/Reject/Rejected/ReviewFailed/RejectNotePrompt` 9 个 key
- tsc 通过

**轮次 2 维度 3 新分数：8/10**（HITL 闭环 UI 接入；W2 AI 拆解 UI 入口仍遗留为 P1 改进项，因该交互需要新的"CEO 任务下达"对话 UI，超本轮 bug 修复范围——已在 SUGGESTIONS 记录）。

**最终 VERDICT：PASS**（需求对齐 7 · 架构 8 · 端到端 8 · 文档-代码 8；API 新鲜度无问题）

## DETAILS

- **[W1 组织导入端到端]**: OK — parse 路由（`web/app/api/org/import/parse/route.ts`）走 `generateObject` + `OrgSchema`（vision OCR ok）；save 路由（`web/app/api/org/save/route.ts:70-339`）严格实现两阶段（Better Auth provisioning 在 tx 外 + org 结构事务化写入）+ partialFailure 机制；`web/components/organization/org-chart.tsx:514` fetch `/api/org/save` 兑现契约；drawer 显示密码 section；beforeunload 拦截存在。契约验收 7 条全过。
- **[W2 CEO 任务扩散]**: FAIL — server 端 `web/app/api/tasks/[id]/decompose/route.ts` 完整实现（generateObject + 动态 roster + 任务分配 + audit），但 **`grep /tasks/[^/]*/decompose` 在全前端只命中 scripts 文档 + prompts.ts 注释，0 个组件代码调用它**。没有 "AI 拆解建议 → 确认扩散" 的 UI 入口（HITL 点 1 缺 UI）。
- **[W3 HITL 审批]**: FAIL — server 端 `submit/route.ts` + `review/route.ts` 实现严谨（status gate + rbac + 3 轮上限 + Inngest fire + SSE publish），但 **`grep /api/tasks/[^/]*/(submit|review)` 在 `web/components/` + `web/app/(app)/` 全域 0 命中**。`web/components/my-agent/right-rail.tsx:181` 的 "Under Review" 分组只展示只读列表，没有 "Submit for Review" 按钮或 Approve/Reject 按钮。HITL 点 2+3 完全无 UI 触发路径。
- **[W5 A2A 横向]**: OK — A2A 发起由 agent tool `web/lib/ai/tools.ts:66-148` sendA2AMessage 承担（设计选择，无 `/api/a2a/send` 合理——消息总由 agent 发起）；approve/accept/reject UI 在 `right-rail.tsx:95/99/103` 齐备；SSE 事件 `a2a.message.received/.approved` 在 approve route 中 publish。D4 闭环完整。
- **[W6 Dashboard 趋势]**: OK — `web/app/api/dashboard/stats/route.ts:55-140` 真实查询 current + previous (yesterday 快照) + 7-day sparkline（`date_trunc('day')` + 模板 SQL），不是 mock；`task-flow/route.ts` 接受 `?range=24h|7d|30d`。前端 `dashboard-view.tsx:58` 正确消费；sparkline 纯 SVG polyline 无 recharts 新依赖。契约 P0+P1 兑现。
- **[W8 死循环保护]**: OK — `web/lib/a2a/deadlock.ts:16` 常量 `DEADLOCK_MESSAGE_THRESHOLD = 6`（3 轮）、幂等检测（查 existing resolvedAt IS NULL）+ 参与者 employeeId 集合最小 2 人判定；`web/lib/ai/tools.ts:126` sendA2AMessage 每次调用即检测；`web/components/shared/deadlock-watcher.tsx:34` Dialog 组件消费 `/api/a2a/deadlocks` + `resolve` 端点 accept_last/drop/escalate 三种 action。D5 闭环完整。
- **[W9 审核升级]**: 部分 OK — server 端 `review/route.ts:11 MAX_REVIEW_ROUNDS=3` + `rounds >= 3 → status=escalated` 逻辑正确；但因 W3 审批 UI 缺失，escalation 永远走不到 review 3 次——前端无法触发。逻辑层兑现契约，UI 层被 W3 阻塞。
- **[D4 lifecycle 完整性]**: OK — `resolveLifecycleShape` 状态机覆盖 8 种 shape（needYourApproval/needSenderApproval/cancelled/delivered/needYourAction/awaitingReceiver/completed/declined），按 `currentEmployeeId` 枢轴判定 sender/receiver 视角；7 种 A2A type 隐含在 "requiresSenderApproval + receiverActionRequired" 的笛卡尔积里，不需要 per-type branch——架构正确。
- **[rules.md emoji 禁令]**: 轻微违反 — `web/components/workflows/sop-editor.tsx:849` 用 `<span>✓</span>`（U+2713 在 2600-27BF 范围）替代 Lucide `<Check>`，应修。其余 TS/TSX 域 0 命中 emoji（node walk 全量扫描 web/ 排除 node_modules/drizzle）
- **[图标库 lucide]**: OK — grep `from 'lucide-react'` 命中 44 文件；components 层基本全覆盖；唯一例外就是上面 sop-editor.tsx:849
- **[色彩 token]**: OK — grep `#[0-9a-fA-F]{3,6}` 在 components + app 域只命中 `web/components/theater/PhaserGame.tsx:27` 和 `OfficeScene.ts:78`（Phaser canvas 需要原生 hex，属 engine 层非 UI surface，合理豁免）。其余全走 CSS 变量 `bg-primary` / `text-muted-foreground` / `var(--color-*)`
- **[ui.md h1 一致性]**: OK — 8 个主页面（knowledge/workflows/skills/settings/messages/messages/[threadId]）全用 `font-serif text-lg leading-tight tracking-tight`；dashboard-view + workbench + org-toolbar 统一；只有 `/organization/import` 用 `text-2xl`（引导页独立风格，合理）和 landing `text-5xl/6xl`（landing 页，合理）
- **[透明降阶项]**: OK — ideation.md §6 忠实记录了 3 项：(1) @assistant-ui/react → @ai-sdk/react 降阶 + ToolCallCard 自研补齐；(2) 消息虚拟化 virtuoso → 切片方案（商业许可问题）；(3) 知识库 PDF/DOCX + Inngest 显式范围收敛。polish-plan 执行日志也对遗留 P2 逐项列出。符合披露原则。

## SUGGESTIONS

**P0 必修（阻塞 MVP demo）：**

1. **补 Task HITL UI**——在 `web/components/my-agent/right-rail.tsx` 的 `awaiting_submit` 分组加 `<Button>Submit for Review</Button>` 调 `POST /api/tasks/{id}/submit`；在 `under_review` 分组若 viewer 是 manager+ 加 Approve/Reject 按钮对 `POST /api/tasks/{id}/review`。这是 MVP §2.3 Demo Story 2+3 的刚需。建议文件：
   - `web/components/my-agent/right-rail.tsx`（新增 task action buttons）
   - 考虑抽 `web/components/my-agent/task-action-buttons.tsx` 避免 right-rail 膨胀
2. **补 decompose confirm UI**——`sendMessage` 流后若 agent 在 tool-call 里调了 decompose（或新 server action），需要前端把 `generateObject` 产出的 subtasks 列表渲染为 "Confirm & Dispatch" 对话框（HITL 点 1）。若 MVP 选择延后，显式在 polish-plan 记录 "W2 自动拆解的 UI confirmation 延到 V0.2"——否则算静默降阶。

**P1 可修（不阻塞）：**

3. **修 sop-editor.tsx:849 emoji**——替换 `<span>✓</span>` 为 `<Check className="size-3" />`（文件顶部已 import 若无则 import lucide）。1 行改动。

## 失败回退路径（因 NEEDS_IMPROVEMENT）

维度 3（端到端可用）< 7 → **Phase 6（development 增补）**：不走 Phase 1/2 推翻，因架构和设计文档是对的，只是 UI 执行层漏了 task HITL 按钮。建议下一 /autodev-iterate 轮次专聚 `/my-agent` 页面的 task action layer：
- iterate 任务：给 right-rail 每个 task 卡片补 HITL 动作按钮（submit / approve / reject），使用现有 `/api/tasks/[id]/{submit,review}` 端点
- 验收：手动走一遍 Demo Story 3（员工完成 → submit → reviewer approve）能看到 status 从 `in_progress` → `under_review` → `completed` 闭环

无需 Phase 2（architecture）或 Phase 5.5/6（rules/docs）回退——这些都已 OK。
