# Steve Jobs 批判报告 · `/my-agent`

> **审阅对象**：`/my-agent` 工作台（三栏：对话 / 产物 / 任务 & 收件箱），轮次 1 结束状态
> **日期**：2026-04-24
> **刚修过、本轮不再批**：chat 错误 banner + retry、Stop 按钮、删掉死 Paperclip 与顶部 Settings、"Enter 发送"提示

---

## 1. 第一印象（3 秒）

我打开这个页面，看到顶部一条 48px 的窄 status bar（Bot 图标 + agent 名 + "represents Owen · CEO" + 徽章），然后三栏铺开：420px 对话、中间一个巨大的空白产物区（一行 tabs "Docs / Code / Design"，下面是灰色的"尚无产物"文案），320px 右栏列着两个数字卡片 + 任务分组。

这是"哇"还是"又一个 ChatGPT 壳"？**两个都不是，更糟：它是一个空壳 IDE**。ChatGPT 至少在首屏把"问问题吧"这件事做得清爽。这个页面反而把整屏的 65% 留给一个**还没有理由存在的中间栏**——三个 tab 里 2 个永远空着，第 3 个也只是把最后一条 assistant 消息 `<pre>` 原样倒出来。对一个叫"我的 Agent"的工作台，首屏应该传递"**这个 AI 是我的代表，正在为我工作**"，但我看到的是一个等待指令的对话框 + 一个假装有工作产物的空架子。

**P0 严重**：中栏在冷启动时是纯消耗注意力的负空间，没有传达任何"agent 在为我做事"的信号。

---

## 2. 无意义的复杂度

### 2.1 三栏布局在冷启动是错的（P0）
`workbench.tsx:76-160` — 左 420 + 右 320 = 740px 被占用，中栏在 1440px 屏上只剩 ~700px，在 13" MBP（1280px）上只剩 ~540px。而这个中栏在**没有消息时是空的，在有消息时也只是 `<pre>` 显示最后一条文本**（`artifacts.tsx:36-42`）——这意味着 80% 的会话里中栏的信息密度 < 对话栏。**布局主次颠倒**：应该让对话栏承担主视觉、产物栏按需出现（抽屉 / 右滑 / 画中画），而不是永远占据 C 位。

### 2.2 Artifacts 的三个 tab 是虚张声势（P0）
`artifacts.tsx:10-34` — Docs / Code / Design 三个 tab 的实现完全相同：都渲染 `latest`（最后一条 assistant 文本）用一个 `<pre>` 打出来。切换 tab 视觉上什么都不变。**这是假的分类**，是 UI 在骗用户。要么做真分类（按消息附件类型分流，code block 去 Code tab、图片去 Design tab、markdown doc 去 Docs tab），要么只留一个 tab、甚至不要 tab 栏。

### 2.3 右栏"Today"双数字卡占用太重（P2）
`right-rail.tsx:105-115` — "In Progress: 3 / Awaiting: 1" 两个 xl 数字 + 两张 Card。在 320px 宽的栏里它们占了近 80px 高。实际信息量 = 两个整数。可以用一行"3 in progress · 1 awaiting"就够了，把垂直空间让给真正需要被看见的 Pending / Tasks。

### 2.4 MessageBubble 的 tool-call 把 JSON dump 给用户看（P0）
`message-bubble.tsx:34-52` — tool-call 渲染成 "tool · searchWeb · running" + `JSON.stringify(input)` + `JSON.stringify(output)`。这是把**后端调试日志当产品 UI 给用户**。没人想看 `{"query":"..."}`。正确的做法：每种工具有自己的语义化渲染器（"正在搜索 'xxx'..." → "已找到 3 个结果，查看 ▾"），展开才看原始 IO。

---

## 3. 缺失的细节

### 3.1 textarea 固定 `h-20` 不会自动增高（P1）
`workbench.tsx:118-122` — 固定 80px 高度，粘一段 500 字的简报进去会在内部滚动而不是撑高输入框。对一个"指挥 AI 代表"的产品，用户很可能会贴长指令。应用 `auto-resize`（`rows={1}` + `onInput` 设 height=scrollHeight，min-h-10 max-h-48）。

### 3.2 消息列表无虚拟化，无分页（P1）
`workbench.tsx:79-84` — `messages.map` 全量渲染。一次 50+ 消息、每条都带 tool-call `<pre>` 的会话会严重卡顿（re-layout + 同步解析 JSON）。至少需要"只渲染最近 N 条，往上滚加载更多"。

### 3.3 代码块不是真正的 syntax highlight（P1）
`artifacts.tsx:37-38` — "Code" tab 只是 `<pre>`。产品叫 "Code"，就该有 Prism / Shiki 高亮、copy 按钮、行号。`prose prose-sm` 包一个 pre 不算数。

### 3.4 滚动到底的行为不稳定（P1）
`workbench.tsx:44-46` — `useEffect` 依赖 `messages.length`，只在消息数变化时滚动。但 streaming 时**同一条消息 parts 在增长，length 不变**，聊天不会跟随向下滚——用户必须自己手动往下拖。应该依赖 messages 总内容长度或 parts 长度的和，并在"用户主动上滚过"时暂停自动滚（保留当前阅读位置）。

### 3.5 Agent `inactive` 时只禁用输入，没有解释（P1）
`workbench.tsx:121,123` — 当 agent 不是 active，placeholder 变成 `agentInactive`，textarea disable。但**状态栏徽章是 warning 黄色，没有文案告诉用户"为什么 inactive、怎么激活"**，也没有一键"去激活"的 CTA。对"我的 Agent"这种强绑定场景，inactive 是用户必然会遇到的故障态。

### 3.6 Tasks 列表完全不可交互（P1）
`right-rail.tsx:204-217` — 每个 task 是一个 `<li>`，点击无反应（没有 onClick，也没有 Link）。列出来只是炫耀有数据，不能**跳到任务详情 / 在当前 workbench 里聚焦那个 task**。对"工作台"这个定位，这是功能缺口。

### 3.7 无时间戳、无模型身份（P2）
MessageBubble 没有时间戳、没有 "thinking X秒"、没有 token 消耗。用户不知道"这条回复是刚才还是 3 小时前的"、"agent 花了多久"、"这次调用贵不贵"。一个"我的代表"应当有**交代成本与耗时**的诚实。

### 3.8 Empty state 温度不够（P2）
`workbench.tsx:165-178` — "Hi Owen, ..."。机械。应该给 **3 条可点的示例 prompt**（"帮我给 Alice 发一份 A2A 邀请"、"帮我起草季度规划"、"查看我本周的 pending"），让用户立刻有"开箱即用"的体验，而不是对着空白输入框发呆。

---

## 4. 不一致

### 4.1 首屏缺 `font-serif h1` — 和 `/organization` 不是一个家族（P1）
`workbench.tsx:58-72` — 48px status bar 用的是 `text-sm font-medium`。`/organization` 的 h1 是 `font-serif text-xl`，那份批判报告里刚强调过"serif 是产品气质的一部分"。**`/my-agent` 没有任何 serif**——这个页面在视觉上像是另一个产品。

### 4.2 徽章风格不统一（P2）
`workbench.tsx:69` 用 `Badge variant="success|warning"` + `capitalize`；`right-rail.tsx:210` 的 task status 用 `variant="outline"` + `text-[10px] capitalize`。两种徽章尺寸 / 色系 / 形状完全不同，同屏并存。

### 4.3 按钮尺寸又出现了 h-7 / h-8 / default 三档（P2）
- workbench 的 Stop / Send 用默认 `size="sm"`
- 错误 banner 里的 Retry 是 `h-7 gap-1 text-xs` (`workbench.tsx:107`)
- artifacts 的 TabButton 是 `h-8 gap-1.5 rounded-sm text-xs` (`artifacts.tsx:65`)

`/organization` 上轮批判已经要求"全局只存在两档"，这里又失守了。

### 4.4 图标尺寸散乱（P2）
status bar Bot 是 `size-3.5`（workbench.tsx:63），empty state Bot 是 `size-5`（workbench.tsx:170），Wrench 在 tool-call 是 `size-3`（message-bubble.tsx:40），Tab icon 是 `size-3.5`，Inbox 在 task 是 `size-3`。**12 / 14 / 20 px 三个尺寸随机分布**。

---

## 5. 情感

**用户感受到"我在指挥我自己的 AI 代表"吗？**

没有。我感受到的是"我在用一个通用 ChatBot"。理由：

1. **Agent 没有人格化锚点**。status bar 只有一个名字 + 一个 Bot 图标 + 一个徽章——Bot 图标是 Lucide 的通用机器人头，和世界上 10 万个 AI 产品同款。我的 agent 代表我自己，它应该有**我本人的色彩 / 头像底色 / 声纹般的标识**，而不是一个泛型机器人头。`AgentAvatar` 组件已经能按 owner.name 生成 avatar——为什么 status bar 里又叠了一个 Bot 图标？（`workbench.tsx:60,63`）这是视觉冗余 + 人格稀释。

2. **右栏的 Tasks 是"旁观者视角"**。`right-rail.tsx:204-217` — 列出来的 task 卡片冷冰冰：标题 + 状态 badge + 时间。**没有"这是我的 agent 正在为我做的事"这种第一人称语感**。应该是："Alice 的 A2A 在等你批准 · **你的 agent 已起草回复**[查看]"——让用户感到 agent 在替他跑、他只需要拍板。

3. **对话栏是单一线程**，但"我的 agent"在产品叙事上应该能同时跑多个任务、有多个会话。现在只有一个线性对话，没有"切换到别的任务线"的入口，用户被锁在一个 stream 里。

4. **没有"它在替我做什么"的被动反馈**。当我不在输入的时候，屏幕完全静止。而"agent"的核心体验是**它在后台工作**——哪怕用 1px 的呼吸光、右栏 "agent busy on Task X..." 的活动指示，也能让用户感到它在为我跑。现在的屏幕像**一个等我按键的玩具**。

**这个页面让我感到被服务吗？**

被服务 = 用户少做动作。这里用户要做的事情：读空白中栏、自己判断该问什么、自己滚动到底、自己去 `/tasks` 看详情、自己去 `/inbox` 看消息。**工作台没有承担真正的"台子"角色**，它只是把三个已有页面压缩进一个屏幕。

---

## 批判分级总表

| 级别 | 数量 | 问题 |
|------|------|------|
| **P0 严重** | 3 | 1. 中栏首屏是负空间 / 2. Artifacts 三 tab 虚张声势 / 3. tool-call 是 JSON dump |
| **P1 显著** | 7 | textarea 固定高 / 消息无虚拟化 / code 无高亮 / 滚动到底不稳 / inactive 无解释 / task 不可交互 / 缺 serif h1 |
| **P2 可优化** | 6 | Today 双卡过重 / 无时间戳与成本 / empty 无示例 prompt / 徽章不统一 / 按钮三档 / 图标尺寸散乱 |

---

## 愿景：如果我来重做 `/my-agent`

**核心句**：让用户感到"这不是聊天框，这是**我的数字分身的办公室**"。

1. **首屏是"Agent 的工作状态"，不是对话框**。打开 `/my-agent`：全屏中央是 agent 的拟人化标识（owner 头像 + 脉动光环 + 当前状态文字"正在处理 Alice 的 A2A 请求..."）。对话框是从底部浮上来的一条**专注条**（像 macOS Spotlight），用户按 `⌘K` 呼出。**这是"看 agent 工作"而不是"跟 agent 聊天"。**

2. **对话 = 流水，产物 = 成品**。左侧的对话栏应该像 git log，自动折叠成活动流（"09:12 调用了 searchWeb · 09:13 起草了回复 Alice · 09:14 等你批准"）。中栏只在**有真实产物时才亮起**（文档 / 代码 / 图表），无产物时整个收起，让对话栏铺满。产物有才显示，没有就不要假装有。

3. **工具调用是语义化的卡片**，不是 JSON。每种工具有自己的组件：`SearchCard`（带结果预览缩略图）、`EmailDraftCard`（带收件人/标题/正文预览 + "批准发送"按钮）、`CodeExecCard`（带语言 + 结果表格）。用户看到的是**agent 的工作记录**，而不是开发者日志。

4. **右栏 = agent 替我把关的事**。不是冷冰冰的任务列表，而是三堆："agent 等你批准的（2）"、"agent 建议你关注的（3）"、"agent 已经替你完成的（5 · 今天）"。每一条带 agent 的第一人称说明——"我起草了回复 Alice，需要你过目"。

5. **人格化 = 真的有"我的代表"的感觉**。agent 头像用 owner 的颜色主题 + 一个独特的符号（用户第一次创建 agent 时自选）。status 切换不是简单的 badge 变色，而是头像的光晕从慢呼吸变成心跳。**它是有生命的**。

6. **诚实的成本**：每条消息底部 "2.4s · 1.2k tokens · $0.003"。让用户知道 agent 帮他做了多少、花了多少——**数字化代理必须敢报账**。

---

## 给下一轮 subagent 的修复清单（P0 + P1，10 条内）

优先处理：
1. [P0] Artifacts 栏冷启动隐藏或收缩，避免占 C 位的空壳（无产物时对话铺满 + 产物作为 drawer 出）
2. [P0] 三 tab 要么做真分类（按 part 类型 / 附件分流），要么砍成一个 tab
3. [P0] tool-call 写一个 `<ToolCallCard>` 语义化组件，隐藏 JSON、展开才看
4. [P1] textarea 改 auto-resize（`rows=1` + scrollHeight，min-h-10 max-h-48）
5. [P1] 消息流接入 virtuoso 或简单的"最近 N 条 + 往上加载"
6. [P1] 代码块用 shiki 高亮 + copy 按钮 + 行号
7. [P1] 滚动依赖改成"parts 总长度 + 用户未上滚"判断；streaming 时 smooth-follow
8. [P1] agent.status !== active 时，status bar 加一行解释文案 + "去激活"CTA
9. [P1] RightRail 的 task 项改为可点击（跳详情 / 在 workbench 内聚焦）
10. [P1] workbench 顶部补一个 `font-serif text-lg` 的 agent 名 + 和 `/organization` 对齐的视觉基线

---

**结束语**：

上一轮把"死按钮"擦掉了，态度转正；这一轮要让这个页面**活起来**。现在它像一个安静地等你输入的 ChatGPT 克隆。你们的产品是"每个人的 AI 代表"——`/my-agent` 是这句话的第一现场。它应该让用户打开就感到：**"这不是 AI 工具，这是我。"**
