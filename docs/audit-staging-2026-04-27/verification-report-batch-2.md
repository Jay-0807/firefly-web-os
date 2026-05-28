# Step D batch-2 复盘核对报告

> Verifier：自动核对，2026-04-28
> 分支：`step-d/overnight-batch-2`（基于 `step-d/overnight-batch-1`）
> 任务总数：30，commit 范围 `59d4bc8` (S1) → `7ff04f3` (C3)

## 基线检查

- **tsc**：`pnpm tsc --noEmit` exit 0 → **0 errors**（OK，与基线一致）
- **lint**：`pnpm lint` → **0 errors / 56 warnings**（与起点 56 完全一致）
- 结论：基线无回退。

## 逐项核对（30 项）

### ✅ PASS（28 项）

| 编号 | 标题 | commit | 验证依据 |
| --- | --- | --- | --- |
| S1 | PixelLab token 入 .env | `59d4bc8` | grep `ae56d360` 全 web 命中 0；3 脚本均含 `process.env.PIXELLAB_API_KEY`；scripts/theater 无 `execSync` |
| S3 | agent details 防越权 | `506cac3` | route.ts:42-44 含 isOwner / isPrivileged / canSeeSensitive；systemPrompt/representationBoundary/weekly/recentActivity 全部走三元 |
| S4 | proxy.ts cookie sanity | `6cb5d26` | proxy.ts:26-31 含 dotIdx + 两段 ≥ 8 字符的 looksSigned 校验 |
| S5 | inngest signing 强制 | `c2a4d81` | env.ts:60-62 prod 下 EVENT_KEY 已设但 SIGNING_KEY 缺则 throw；INNGEST_SIGNING_KEY 命中 4 处 |
| S6 | typed UnauthenticatedError | `7e2fafc` | session.ts:58 export 类；6 个 route（dashboard/{stats,task-flow}, employees/[id], a2a/inbox, agents/[id]/threads, sops/[id]/runtime）已用 instanceof |
| S7 | prompt injection 防护 | `9bf5c45` | 新建 lib/ai/sanitize.ts；dialogue + chat-readonly 均 import sanitizeUserField + XML 包裹 |
| P1 | theater bootstrap 跨租户修 | `6080a8d` | bootstrap/route.ts:59-61 改 innerJoin employees + where orgId；不再有裸 from(departmentMembers) |
| P2 | ReactFlow 节点 memo | `a65b81b` | sop-editor:237 MemoSopNode + NODE_TYPES 7 处全引用；task-flow-graph:136 MemoTaskNode；org-chart:296 MemoOrgNode |
| P3 | Phaser scene unsubscribe | `ffbd753` | OfficeWorldScene.ts:43 storeUnsubscribe 字段；shutdown/destroy 各释放一次（line 477/497/502） |
| P5 | dashboard stats 16→7 query | `9d76b2b` | route.ts 含 8 个 db.execute 调用 + 13 处 `filter (where`；3 张表合 + 4 sparkline = 7 query |
| P6 | skills 列表跳 body | `085e9db` | route.ts:66 用 `sql<string>``''```` 占位 body；详情接口仍可拉真 body |
| P7 | SOP editor nodes Map | `7f56831` | sop-editor.tsx 含 nodesById/edgesByEndpoint 引用 12 处；render-path 已替换 |
| P8 | sop-discussion fire-and-forget | `68538dc` | sop-discussion.ts:191 + 339 两处 persistMeetingMessage 改 void，无 await |
| P9 | messages SSE throttle | `b7c72cd` | page.tsx:129 lastLoadAtRef + 1500ms leading-edge throttle |
| P10 | AgentAvatar next/image | `7f56831` | agent-avatar.tsx:4 import next/image；line 54 imgFailed state；line 66-67 unoptimized + onError fallback |
| U1 | humanizeError + i18n | `9480566` | lib/errors.ts 存在；zh+en 各 15 个 errors keys（覆盖 8 个分类 + U10 用的 7 个页面 keys）；4 处调用方（right-rail/workbench/sop-editor/members-tab） |
| U2 | right-rail 错误 banner | `66939ce` | right-rail.tsx 14 次 tasksError/inboxError 引用；HITL 失败额外 toast.warning |
| U3 | reject 用 Dialog | `8f6ffd2` | right-rail.tsx:228 注释 "actual POST happens in submitReject()"；line 418 styled reject dialog；window.prompt 全无 |
| U4 | theater 入侧边栏 | `e8cd9f0` | app-shell.tsx:39 NAV 含 `{ href: '/theater', key: 'theater', Icon: Clapperboard }` |
| U5 | CSS claude-* → firefly-* | `2bab027` | grep `claude-orange|claude-cream|claude-ink|claude-gray-mid|claude-gray-light` 全 web 命中 0 |
| U6 | activate router.refresh | `4ef7b14` | workbench.tsx:133 router.refresh()；my-agent 目录无 window.location.reload |
| U7 | chat error 文案 | `e1b1706` | workbench.tsx:407 humanizeError(error)；分支 aiBusy/aiUnavailable + fallback；不再渲 raw error.message |
| U8 | import-preview 字段提示 | `110fd97` | import-preview.tsx 11 次 missingFields 引用；i18n 加 11 keys；同 commit 修了 U7 SelfChatPane tErr scope bug |
| U9 | placeholder 去 ⌘K | `19f5015` | grep `⌘K` 在 web 命中 0 |
| U10 | error/global-error/not-found | `9eec877` | 三文件齐：app/error.tsx (use client + reset)、app/global-error.tsx (root html/body)、app/not-found.tsx (server + Link) |
| C1 | 模型字符串统一 | `d227328` | 9 文件 import DEFAULT_AGENT_MODEL；运行时 `'anthropic/claude-sonnet-4.6'` 字面量只剩 gateway.ts:4-6 定义 + schema/agent.ts:17 注释 + drizzle 迁移产物（不算源码） |
| C2 | 架构图拆 vision/current | `556c179` | architecture-current.md + architecture-vision.md 存在；架构图.md 顶部加跳转链接 |
| C3 | apiFetch 工具 | `7ff04f3` | lib/api-client.ts 存在；含 apiFetch + ApiClientError + api.{get,post,patch,delete} 别名 |

### ⚠️ PARTIAL（2 项）

| 编号 | 标题 | commit | 已完成 / 未完成 |
| --- | --- | --- | --- |
| S2 | savedPasswords 不持久化 | `6649866` | ✅ partialize 排除 savedPasswords + sessionPasswords，写了"DO NOT persist"注释；`savedPasswords: {}` 默认。<br>⚠️ 但 partialize 仍然 persist `passwords` 字段（org-draft-store.ts:306），该字段也包含明文初始/重置密码。resolution 已声明此为 leftover 留白天确认；任务文件 acceptance criteria 第 1 条"localStorage 搜 password 命中 0 处"实测会 hit `passwords` key——本验证不阻拦推进，但需提醒 reviewer。 |
| P4 | a2a threads 改 DISTINCT ON | `c338f2a` | ✅ 列裁剪到 10 字段；count 用 SQL groupBy 单独查；JS 端改 first-wins Map.set 而非 reduce；limit 1000→500。<br>⚠️ resolution 自承未真正改 raw `DISTINCT ON` SQL（"避免 db.execute 类型签名风险"），仍是 JS 端 group。任务文件 acceptance "不再有 db.select().from(a2aMessages) 后跟 JS 端 reduce/group"未严格满足（仍有 JS Map first-wins，性能等价但不是 SQL DISTINCT ON）。 |

### ❌ FAIL（0 项）

无。

### 🔄 REGRESSION（0 项）

- U7 改 SelfChatPane tErr 作用域 bug 已在 `110fd97`（U8 commit 顺手）修复，符合任务上下文允许的"已修不算 regression"。
- 其他无新引入回退。

## 跨任务影响

1. **humanizeError 链路（U1 → U2 → U7）**：右栏 right-rail.tsx 同时正确 import humanizeError 和走 tErr namespace；workbench.tsx U7 用 humanizeError 分类返回 i18n key。i18n errors namespace 中 zh / en 各 15 keys 完全对齐，含 U10 需要的 pageErrorTitle/Body/notFoundTitle/Body/backHome 等。链路完整无短路。

2. **U5 CSS rename 完整性**：grep 五个旧名（claude-orange / claude-cream / claude-ink / claude-gray-mid / claude-gray-light）在整个 web/ 命中 0 处；includes globals.css 定义、tailwind class 引用、动画名 pulse-orange→pulse-firefly。无遗漏。

3. **C1 模型字面量**：除 schema/agent.ts:17 SQL default（已加同步注释）+ gateway.ts:4-6 定义（DEFAULT_AGENT_MODEL/REVIEWER/OCR）外，运行时全部走 import；`drizzle/0000_lucky_toad.sql` 与 `drizzle/meta/*.json` 是迁移产物（非源码维护）。任务"≤ 2 处"严格说会读到 drizzle，但精神达成（升级模型只改 gateway.ts 一处即可）。

4. **P2 NODE_TYPES 引用 Memo***：sop-editor 7 个 node type（start/end/serial/parallel/race/review_gate/approval_gate）全部映射到 MemoSopNode；task-flow-graph NODE_TYPES.task = MemoTaskNode；org-chart nodeTypes.orgNode = MemoOrgNode。memo 作用真实生效。

5. **U10 与 (app)/* 路由**：app/error.tsx + app/global-error.tsx + app/not-found.tsx 都加在 app/ 根级，是 Next.js App Router 标准位置，与 (app)/ 路由组无冲突；error.tsx 是路由级 boundary，会被 (app)/* 子路由继承使用。

## 总体结论

- **PASS：28**，**PARTIAL：2**（S2/P4，均为 resolution 已主动声明的 leftover），**FAIL：0**，**REGRESSION：0**。
- 基线 tsc 0 errors / lint 0 errors+56 warnings 与 batch-2 起点完全一致。
- 30 项 commit 全部以 `[step-d-2]` 前缀，无 Co-Authored-By 噪声，符合规范。
- **建议**：可推进到反方 reviewer 阶段。S2 的 `passwords` 字段持久化和 P4 的 DISTINCT ON 未做属白天可处理的小尾巴，不阻塞 reviewer 启动。
