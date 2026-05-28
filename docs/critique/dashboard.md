# /dashboard 批判报告 —— 署名 Steve

读了 `dashboard-view.tsx` 和 `task-flow-graph.tsx`，也对了 i18n key 和兄弟页的风格。下面是我看到的东西。不粉饰。

---

## 1. 第一印象：这不是仪表盘，这是"一份 KPI 报表"

打开 `/dashboard`，我看到四个大数字、两行徽章、一张图。没错，这是一个"能工作的"页面。但它没有**情绪**，没有**叙事**，它没告诉我"你的组织此刻在想什么"。

`dashboard-view.tsx:121` 的 `grid md:grid-cols-4` 把四个 stat 排成一行冷冰冰的数字砖墙。每一块都是孤立的——没有对比（昨天？上周？），没有趋势（上升？下降？），没有时间窗（今日 vs 全部历史，为什么混在一张视图里？）。

而标题写着 **"A live view of your organization's nervous system"**（`zh.json:121`）。神经系统。这是一个非常有野心的承诺。但页面交付的是"一份月度汇报 PPT 的封面页"。**承诺和实现之间的落差，就是失望的来源。** [P0]

---

## 2. 无意义的复杂度：4+2+1 的拼盘

当前布局：**4 个 StatCard + 1 个 A2A Panel + 1 个 TaskFlow**，6 块内容在一屏里争夺注意力。
（`dashboard-view.tsx:121-161`）

- **`statCompletedTotal`（累计完成）** 和 **`statTasksToday`（今日任务）** 混着放。一个是"历史总量"，一个是"今日速度"——**量纲不同**，放在一排等权展示，用户的大脑要做额外的时间窗切换。P0。
- **A2A Panel (`dashboard-view.tsx:145-156`)** 两行 Row 显示 "等发送方批准 / 等接收方处理"，占了一张 2 列的大卡。**内容密度 = 2 个数字**。这两个数字完全可以压成一个 stat card 里的"pending sender · pending receiver"双数字，省下一半版面给更有价值的东西。P1。
- **TaskFlow 高度写死 540px (`task-flow-graph.tsx:128`)**，在 1080p 笔记本上占据大半个首屏，却没有"时间范围切换"、"状态筛选"、"只看我的"——它只是一张**展示图**而不是一个**工具**。P0。

**问自己一个问题**：如果今天必须砍掉一块，我会砍哪块？答案：A2A Panel 可以并入 stat card，减少一整行的视觉负担。

---

## 3. 缺失的细节——数字没有灵魂

### Stat card (`dashboard-view.tsx:167-200`)

一个 `font-serif text-4xl` 的大数字，一个 label，一个图标。**完了**。

缺：
- **趋势**：`↑ 12% from yesterday` / `↓ 3 vs last week`。没有对比的数字是没有意义的。[P0]
- **时间窗徽章**：`Today` / `All-time`，让"今日任务 47"和"累计完成 12,341"在视觉上分属两个时间维度。[P1]
- **微型 sparkline**：7 天任务波形塞进 card 右下角，一条线胜过一个数。[P1]
- **可点击跳转**：`statUnderReview` 理应能点击进入"审核队列"页；现在它是静态的。死信息。[P0]

### A2A Panel (`dashboard-view.tsx:145-156`)

- `a2aNote` 那段"agents propose, people decide" 的哲学宣言（`zh.json:129`），写得很好——**但它被塞在一个小卡片的底部，12px 灰色小字**。这是整个产品的核心价值主张，应该升级为副标题或 hero line，而不是当脚注。[P1]
- 两行 Row 完全相同的视觉结构，区别只在一个 `tone: 'warning' | 'info'`。单调。能否变成"桑基图"、"双柱对比"，哪怕"两个并排的圆环"——给眼睛一个驻足点。[P2]

### TaskFlow (`task-flow-graph.tsx`)

- **没有时间范围切换**。title 说 "Live task flow"，empty 文案说 "No tasks in the last 7 days"（`zh.json:131`），**7 天是硬编码的**。用户凭什么不能看 24h 或 30d？[P0]
- **没有筛选**：状态、负责人、部门。随着数据量上来，这张图会迅速变成乱麻。[P1]
- **没有图例**：`pulseActive` 对 `under_review / awaiting_submit` 加了高亮边框（`task-flow-graph.tsx:83,88`），但用户不知道为什么这两个在闪。[P1]
- **reviewRounds 徽章用 `r{N}`**（`:95`），这是内部黑话。用户看到 `r3` 会愣 0.5 秒。用 `· 3 rounds` 或一个 ↻ 图标更好。[P2]

---

## 4. 不一致——小，但致命

- **h1 字号不一致**：Dashboard 用 `font-serif text-xl`（`dashboard-view.tsx:79`），而 `organization/org-toolbar.tsx:53` 和 `my-agent/workbench.tsx:64` 都用 `font-serif text-lg`。**同一个产品里，每个页面的标题字号都不一样**，这是加班改出来的感觉，不是 Apple 的感觉。[P0]
- **header 高度 h-14**：一致，好。但 padding `px-6` 与 org 的 toolbar 不完全等同，建议统一抽 `PageHeader` 组件。[P2]
- **Badge 变体 `warning / info`**：这里用了，但 `statUnderReview` 的 stat card 却直接用 CSS var 的 accent 色手绘（`:135`）。**相同语义两种表达**。[P1]

---

## 5. 情感——用户是"看懂了组织状态"还是"在看 KPI"？

现在是**后者**。

用户看完这个页面，记住的是"4 个数字"，不是"我的组织此刻在做什么"。这是一个**管理者的季度汇报页**，不是**一个鲜活的组织中枢**。

真正的 OrgNeuralMesh dashboard 应该让用户在 3 秒内感受到：**"有东西在流动。有人在等我。有事在发生。"** 现在它像一张静止的合影。

---

## 愿景

仪表盘不该是一份报表，而是**一扇窗**。打开它，用户应该感到组织在呼吸：任务在移动、审核在等待、agent 在协作。三秒内他知道"该做什么"，而不是"发生了什么"。数据是手段，**决策是目的**。把数字收回到叙事里去。

---

## P0 / P1 修复清单（≤8）

- **P0 · 每个 stat card 加趋势对比**（vs yesterday / last week），没有对比的数字等于没有信息。（`dashboard-view.tsx:167-200`）
- **P0 · Stat card 可点击**：`statUnderReview` → 审核队列，`statTasksToday` → 任务列表。死数字变活按钮。
- **P0 · TaskFlow 加时间范围切换**（24h / 7d / 30d），移除硬编码的 7 天。（`task-flow-graph.tsx` + API）
- **P0 · h1 字号与 org/my-agent 统一为 `text-lg`**，抽 `PageHeader` 组件收敛。（`dashboard-view.tsx:79`）
- **P0 · 重排信息层级**：把 `a2aNote` 的"agents propose, people decide"升为页面 hero subtitle 或副标题层级，不再做脚注。
- **P1 · A2A Panel 压缩成 1 个 stat card**（`Pending · sender N / receiver N`），省出版面给一个新的"我的待办"或 agent 活动流。
- **P1 · 每个 stat card 加微型 7 天 sparkline**（右下 40×16），一眼看见波形。
- **P1 · TaskFlow 加图例 + 状态筛选**（`under_review` 闪烁为什么闪，要解释；`r3` 换成人话）。
