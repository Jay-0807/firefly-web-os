# Performance Audit — Firefly

## Summary

只读扫描了 Next.js 16 + React 19 + Drizzle/Postgres + Phaser + ReactFlow 全栈代码库（web/）共 ~70 组件、~25 API 路由、9 张 schema。**最严重的问题是 Drizzle schema 几乎完全没有二级索引**：a2a_messages、tasks、agents、employees、departmentMembers、agentSkills 等 6+ 张高频查询表全部裸表（仅 audit_log 一张加了 index）。所有 dashboard / inbox / 组织树 / agent 详情查询命中的都是 seq scan。在数据量增长到几千行后会全部劣化。

P0 共 3 条，P1 共 5 条，P2 共 3 条，P3 共 2 条。Phaser 集成相对干净（dynamic import + game.destroy），但 store.subscribe 没保存 unsubscribe 回调；Theater bootstrap 有一条跨租户全表扫。

## Findings

### P0-1 数据库 schema 缺失全部二级索引（核心查询表全部 seq scan）

- 位置：[web/lib/db/schema/agent.ts](web/lib/db/schema/agent.ts#L10), [web/lib/db/schema/a2a.ts](web/lib/db/schema/a2a.ts#L5), [web/lib/db/schema/task.ts](web/lib/db/schema/task.ts#L5), [web/lib/db/schema/org.ts](web/lib/db/schema/org.ts#L4)
- 问题：除 `audit_log` 外，所有业务表（`agents`、`employees`、`departments`、`departmentMembers`、`projectMembers`、`tasks`、`a2aMessages`、`skills`、`agentSkills`、`theater_*`）只有 `primaryKey` 和 `unique`，**没有任何二级 index**。Postgres 不会因为外键 references 自动建索引。
- 影响：高频字段 `orgId`、`a2aMessages.conversationThreadId`、`a2aMessages.senderEmployeeId`、`a2aMessages.receiverEmployeeId`、`tasks.assigneeAgentId`、`agents.ownerEmployeeId` 全部全表扫。Dashboard 一次发 16+ 个 COUNT 查询（[web/app/api/dashboard/stats/route.ts](web/app/api/dashboard/stats/route.ts#L40)），每个都是顺扫 a2a_messages / tasks。在 demo 量级（几千 a2a 消息）下首屏 dashboard 能慢 1-3 秒；上万行后接口直接超时。
- 证据：
  ```ts
  // org.ts: employees 表只有 PK，orgId 无索引
  export const employees = pgTable('employees', { id: uuid().primaryKey(), orgId: uuid()...notNull(), ... });
  // 而每个 list 接口都按 orgId 过滤
  db.select().from(employees).where(eq(employees.orgId, session.orgId))
  ```
- 修复建议：给至少这些字段加 `index()`：`employees(orgId)`、`agents(orgId, status)`、`tasks(orgId, status)`、`tasks(assigneeAgentId, createdAt desc)`、`tasks(orgId, createdAt desc)`、`a2aMessages(orgId, createdAt desc)`、`a2aMessages(conversationThreadId, createdAt)`、`a2aMessages(senderEmployeeId)`、`a2aMessages(receiverEmployeeId)`、`a2aMessages(orgId, senderApprovalStatus)`、`departmentMembers(employeeId)`、`agentSkills(skillId)`。生成一个新的 Drizzle migration（`db:generate`），上线前评估 `CREATE INDEX CONCURRENTLY`。
- 估时：1-1.5 天（写 index 定义 + 生成 migration + staging 跑 EXPLAIN 验证）

### P0-2 theater bootstrap 跨租户全表扫描 departmentMembers

- 位置：[web/app/api/theater/bootstrap/route.ts](web/app/api/theater/bootstrap/route.ts#L50)
- 问题：`db.select().from(departmentMembers)` 没有任何 where —— 拉全平台所有 org 的成员关系，再在 JS 里 `empIdSet.has(m.employeeId)` 过滤。
- 影响：(1) 多租户隔离漏洞顺带的性能炸弹（数据增长后内存可能 OOM）；(2) Theater 进入页面首屏 bootstrap 慢且越用越慢。
- 证据：
  ```ts
  const [empRows, deptRows, deptMemberRows, agentRows, taskRows] = await Promise.all([
    db.select().from(employees).where(eq(employees.orgId, session.orgId)),
    db.select().from(departments).where(eq(departments.orgId, session.orgId)),
    db.select().from(departmentMembers),                    // ← 全表
    db.select().from(agents).where(eq(agents.orgId, session.orgId)),
    db.select().from(tasks).where(eq(tasks.orgId, session.orgId)).limit(50),
  ]);
  ```
- 修复建议：把 `departmentMembers` 查询改成 `inArray(departmentMembers.employeeId, empRows.map(e=>e.id))`，或 `innerJoin` 到 employees 上做 orgId 过滤。
- 估时：15 分钟

### P0-3 SOP editor + dashboard task-flow 自定义节点未 React.memo

- 位置：[web/components/workflows/sop-editor.tsx](web/components/workflows/sop-editor.tsx#L166), [web/components/workflows/sop-editor.tsx](web/components/workflows/sop-editor.tsx#L232), [web/components/dashboard/task-flow-graph.tsx](web/components/dashboard/task-flow-graph.tsx#L1)
- 问题：`SopNode` 是普通函数组件，没 `React.memo`。`displayNodes` 每次 nodes/runtime/onRuntimeClick 任一变化都生成全新 data 对象（spread `...n.data`），ReactFlow 把 data 当 prop diff 后会重渲染所有节点。runtime 轮询每 8 秒 setRuntime 一次（[sop-editor.tsx:495](web/components/workflows/sop-editor.tsx#L495)），即使 runtime 内容未变也触发 N 个节点全部重渲。
- 影响：50+ 节点的 SOP 图，每 8 秒一次 setState 触发整图 re-render，能感觉到肉眼可见的卡顿；100+ 节点拖动 / 缩放也明显掉帧。
- 证据：
  ```ts
  const NODE_TYPES: Record<...> = { start: SopNode, end: SopNode, serial: SopNode, ... };
  // SopNode 没有 memo
  function SopNode({ data, type, id }: NodeProps<...>) { ... }
  ```
  整个 codebase grep `React.memo|memo\(` 在 components 下零匹配。
- 修复建议：(1) `const SopNode = memo(function SopNode(...) {...})`，TaskFlowNode、OrgNode 同样处理；(2) `displayNodes` 的 useMemo 拆开 — runtime/onRuntimeClick 单独存到一个 ref，节点内通过 selector 订阅，避免重建 data 对象；或者把 runtime 用 zustand 这种单组件订阅的 store 隔离掉。
- 估时：3-4 小时

### P1-1 a2a inbox / threads 拉一千条消息 + JS 内 group by

- 位置：[web/app/api/agents/[id]/threads/route.ts](web/app/api/agents/[id]/threads/route.ts#L46)
- 问题：每次 GET 拉 1000 条原始消息（`SELECT *`，含 `body` text + `structuredData` jsonb 大字段），在 Node 里 group by threadId 求 latest + count。代码注释也承认 "如果成为热路径，应换 DISTINCT ON"。
- 影响：单 agent 在大型组织里几个月就会突破 1000 上限（错过老线程），且每次请求都序列化 ~1MB JSON 走数据库连接。a2a chat 页面打开有可见延迟。
- 修复建议：换 `SELECT DISTINCT ON (conversation_thread_id) * ... ORDER BY conversation_thread_id, created_at DESC` + 分开 count 子查询，且只 select 必要列（不要 body/structuredData 全文，UI 只用 summary + kind/sopName）。
- 估时：2 小时

### P1-2 SOP editor selectedNode + drawer-edges 每次 render 全数组扫描

- 位置：[web/components/workflows/sop-editor.tsx](web/components/workflows/sop-editor.tsx#L724)
- 问题：`const selectedNode = nodes.find(n => n.id === selectedId)`、`failureDetailNode = nodes.find(...)` 都没 useMemo，每次 render 整个 nodes 数组扫描。`ConfirmDialog.description` 里 `edges.filter((e) => e.source === selectedId || e.target === selectedId).length` 同样每次扫 edges。100+ 节点 + 8 秒轮询场景下，这些 find 反复触发。
- 影响：100+ 节点时 SOP 编辑器交互（选中/打开 drawer）有 50-200ms 延迟。
- 修复建议：把 `selectedNode`、入边/出边的 find 用 `Map<id, Node>` 替代，全部 useMemo([nodes])。
- 估时：1 小时

### P1-3 org-chart useMemo 重 layout 用 JSON.stringify 比较 O(N²) 字符化

- 位置：[web/components/organization/org-chart.tsx](web/components/organization/org-chart.tsx#L475)
- 问题：`const dirtyRow = !baseline || JSON.stringify(baseline) !== JSON.stringify(emp);` 在 employees.map 里执行；每个 employee 做两次 JSON.stringify（含 nested fields）。500 员工每次重新 layout 触发 1000 次 stringify。同时 `layoutWithDagre` 每次都全量重新跑 dagre。
- 影响：500+ 员工组织树切换 view / save 后 hang 200-500ms。
- 修复建议：(1) 用浅比较 dirty hash（pre-compute 一个 fieldset hash）；(2) layout 结果缓存：只在 nodes/edges 拓扑变化时重排，drawer-pin 等 UI-only 状态从重排链路里移出去（变成节点 className overlay）。
- 估时：2-3 小时

### P1-4 Phaser scene store.subscribe 未存 unsubscribe 引用

- 位置：[web/components/theater/scene/OfficeWorldScene.ts](web/components/theater/scene/OfficeWorldScene.ts#L468)
- 问题：`store.subscribe((state) => {...})` 返回的 unsubscribe 没保存。Phaser 场景 destroy 时（PhaserGame 卸载，[PhaserGame.tsx:35](web/components/theater/PhaserGame.tsx#L35) 会 `game.destroy(true)`）订阅没被清理。Phaser scene 释放，但闭包里持有 `this.characters` / `this.assignPlayer` 引用，每次 store update 还会触发回调（即使报错也长期挂在 zustand listener set 上）。
- 影响：用户在 theater 和 dashboard 之间多次切换会泄漏 N 个 listener，每次 store change 触发 N 次冗余 callback。长会话可能内存涨几十 MB。
- 证据：
  ```ts
  private subscribeToStore() {
    const store = useTheaterStore;
    store.subscribe((state) => { ... });   // 返回值丢弃
  }
  ```
- 修复建议：保存 `this.unsubscribe = store.subscribe(...)`，在 scene `shutdown()` / `destroy()` 钩子里调用。
- 估时：30 分钟

### P1-5 sop-discussion 串行让每个 manager 一次次说话

- 位置：[web/lib/ai/sop-discussion.ts](web/lib/ai/sop-discussion.ts#L167)
- 问题：`for (const speaker of speakers)` 循环里 `await generateText(...)` + `await persistMeetingMessage(...)` 顺序执行。N 个 manager 串行加起来等于 N × LLM RTT。从设计上 transcript 后面 manager 看前面 manager 发言是有意的，所以**部分**必须串行；但 `persistMeetingMessage` 完全可以 fire-and-forget（用户已经看到 yield 出去的 agent_speech 了，无需等 DB insert）。
- 影响：5 个 manager 的 SOP 讨论从 ~25s → 可降到 ~20s（每 manager 节省 0.5-1s DB roundtrip × 5）。
- 修复建议：`void persistMeetingMessage(...)`，不 await（保留错误日志）。
- 估时：30 分钟

## P2-1 dashboard/stats 单接口 16 个 SQL roundtrip 而非合一

- 位置：[web/app/api/dashboard/stats/route.ts](web/app/api/dashboard/stats/route.ts#L33)
- 问题：当前 6 个 current count + 6 个 previous count + 4 个 sparkline = 16 个 query，全部 Promise.all 并发但每个都是 1 个连接 1 次 roundtrip。
- 影响：即使加了索引，并发 16 个连接到 Postgres 也比单条聚合 SQL 慢 100-300ms（连接池压力）。serverless / Neon 场景尤其明显。
- 修复建议：合成 1-2 个大 SQL，用 `FILTER (WHERE ...)` 在一个 select 里返回多列计数；sparkline 4 个 query 也能合成 union。
- 估时：1-2 小时

## P2-2 skills 列表 `SELECT *` 取了 50KB 上限的 body 字段

- 位置：[web/app/api/skills/route.ts](web/app/api/skills/route.ts#L53)
- 问题：列表接口 `db.select().from(skills)`（全列），`body` 字段 zod 限制 50_000 字符。200 条 skills 就是最多 10MB 文本走网络。SkillsPage 列表 UI 实际只用 name/description/source/version/agentCount。
- 修复建议：明确列出列：`{ id, name, description, source, version, frontmatter, createdAt, createdBy }`，不要 body。
- 估时：15 分钟

## P2-3 messages page 客户端拉全部，无后端分页

- 位置：[web/app/(app)/messages/page.tsx](web/app/(app)/messages/page.tsx#L100), [web/app/api/a2a/inbox/route.ts](web/app/api/a2a/inbox/route.ts#L28)
- 问题：inbox 只返回 limit(100)，超过 100 的旧消息客户端永远看不到（client 只有 "load earlier" 但只是 visibleCount++，不是再请求）。客户端 useMemo 在 100 消息上 group by threadId、filter、search、sort 每次输入都全量重算。
- 影响：用户搜索时 setState 触发整套 useMemo 链 — 100 条小、500 条会卡。
- 修复建议：(1) 真分页 cursor-based；(2) search/filter 加 debounce 300ms；(3) typeFilter 改单值或 ' OR ' 连成 SQL where。
- 估时：3-4 小时

## P3-1 messages page useEventStream 收到任何 a2a 事件都全量 reload

- 位置：[web/app/(app)/messages/page.tsx](web/app/(app)/messages/page.tsx#L124)
- 问题：`useEventStream(['a2a'], () => { void load(); })` — 任何 SSE 事件触发 GET /api/a2a/inbox，重新拉 100 条消息。会议高峰时一秒可能 5+ 事件 → 5 次 inbox 请求。
- 修复建议：增量更新（事件 payload 已含新消息 id），或对 load 加 leading-edge throttle 1-2 秒。
- 估时：1 小时

## P3-2 next/image 未在 SkillCard / messages 列表 / agent avatars 使用

- 位置：grep 全 codebase 几乎不用 `next/image`（除 layout）
- 问题：avatarUrl 直接 `<img src>`，缺 lazy loading + 自动 webp。
- 影响：组织树 100+ 头像首屏多花 200-400ms（同步阻塞 + 全 PNG/JPG）。
- 修复建议：AgentAvatar 共享组件改用 `next/image`，加 `sizes` 属性。
- 估时：1 小时

## Out of scope

- 没跑 `next build` / bundle analyzer，client bundle 大小为推断（61/68 组件 'use client' 是合理的，因为这是个交互密集应用）。
- 没看 Inngest 函数内部逻辑（task-review、theater-meeting）—— 后台异步任务对用户可感知性能影响小。
- mem0ai 仅 import 一处（sop-discussion 间接），没看到大规模用法。
- 数据库连接池配置（`web/lib/db/client.ts`）未审。
- public/theater 资源 1.3M 总量正常，没大于 500KB 的单图。
- typedRoutes/next-intl/Phaser 4 升级带来的潜在影响未评估。
- 测试代码（scripts/verify-*.ts）按要求跳过。

## 推荐优先级（基于 ROI）

1. **P0-1 加索引**（1-1.5 天，单笔最大收益，所有 list/detail 接口受益）
2. **P0-2 theater bootstrap fix**（15 分钟，附带修一个隔离漏洞）
3. **P0-3 ReactFlow 节点 memo + displayNodes 重构**（半天，立刻消除 SOP 编辑卡顿）
4. **P1-3 org-chart JSON.stringify 优化**（解锁 500+ 员工组织树）
5. **P1-4 Phaser unsubscribe**（防长会话泄漏）

合计 P0+P1 工作量约 3-4 人日，可分两个 PR 上线（P0 一批 + P1 一批）。
