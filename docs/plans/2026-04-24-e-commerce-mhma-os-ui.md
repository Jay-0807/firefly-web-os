# E-Commerce-MultiHuman-MultiAgent-OS — UI/UX 设计（Phase 3）

> **风格参考**：Paperclip（企业级 SaaS dashboard 风格）+ Linear（清晰的 issue/kanban）+ Claude Code（对话 UI）
> **配色主张**：Anthropic/Claude 官方品牌色（温暖米色 + 橙色主调）
> **图标库**：**Lucide Icons**（shadcn 默认，严禁在 UI 文本节点使用 emoji）

---

## 1. 设计原则

1. **信息密度高但层级清晰**：企业用户容忍密集，但不容忍混乱
2. **温暖而不失专业**：Claude 配色的暖基调 + 现代 SaaS 的结构感
3. **HITL 强视觉提示**：需要人类决策的地方必须视觉上突出（橙色 CTA + 未读提示）
4. **所有 agent 元素带"人味"**：Agent 卡片始终显示其 owner 员工头像 + 名字
5. **"这不是工具，是组织"**：全程强化"组织神经网络"的视觉隐喻

---

## 2. Design Tokens（Claude 配色 Tailwind v4 @theme）

写入 `app/globals.css`（Tailwind v4 CSS-first 配置）：

```css
@import "tailwindcss";

@theme {
  /* Claude 品牌色系（来自 Anthropic 官方品牌指南 2026-04） */
  --color-claude-orange: #D97757;       /* 主强调色（CTA、链接、激活态） */
  --color-claude-orange-hover: #C15F3C;  /* 深一档（Crail） */
  --color-claude-cream: #F4F3EE;        /* 主背景色（Pampas） */
  --color-claude-cream-light: #FAF9F5;  /* 更浅的背景 */
  --color-claude-ink: #141413;          /* 主文字色 */
  --color-claude-gray-mid: #B0AEA5;     /* 次要文字 */
  --color-claude-gray-light: #E8E6DC;   /* 边框/分割 */

  /* 功能色（辅助） */
  --color-accent-blue: #6A9BCC;         /* 信息类、inform 消息 */
  --color-accent-green: #788C5D;        /* 成功、通过 */
  --color-accent-red: #C94F4F;          /* 错误、退回、死循环 */
  --color-accent-amber: #D9A44E;        /* 警告、待审批 */

  /* 语义色映射（shadcn 标准） */
  --color-background: var(--color-claude-cream-light);
  --color-foreground: var(--color-claude-ink);
  --color-primary: var(--color-claude-orange);
  --color-primary-foreground: var(--color-claude-cream-light);
  --color-secondary: var(--color-claude-cream);
  --color-muted: var(--color-claude-gray-light);
  --color-muted-foreground: var(--color-claude-gray-mid);
  --color-border: var(--color-claude-gray-light);
  --color-ring: var(--color-claude-orange);
  --color-destructive: var(--color-accent-red);

  /* 字体 */
  --font-sans: 'Inter', system-ui, sans-serif;
  --font-serif: 'Lora', Georgia, serif;       /* 用于标题，呼应 Claude 的衬线质感 */
  --font-mono: 'JetBrains Mono', 'Fira Code', monospace;

  /* 字号（企业 dashboard 偏紧凑） */
  --text-xs: 11px;
  --text-sm: 13px;
  --text-base: 14px;
  --text-md: 16px;
  --text-lg: 18px;
  --text-xl: 22px;
  --text-2xl: 28px;
  --text-3xl: 36px;

  /* 圆角（Paperclip 风格：不要太圆） */
  --radius-sm: 4px;
  --radius-md: 6px;
  --radius-lg: 8px;
  --radius-xl: 12px;

  /* 阴影（浅） */
  --shadow-xs: 0 1px 2px rgba(20, 20, 19, 0.04);
  --shadow-sm: 0 2px 4px rgba(20, 20, 19, 0.06);
  --shadow-md: 0 4px 8px rgba(20, 20, 19, 0.08);
  --shadow-lg: 0 8px 16px rgba(20, 20, 19, 0.10);

  /* spacing scale 用 Tailwind 默认 */
}

/* Dark mode（optional，MVP 不做） */
@media (prefers-color-scheme: dark) {
  @theme {
    --color-background: #1a1917;
    --color-foreground: #F4F3EE;
    /* ... */
  }
}
```

### 2.1 图标库规范

- **唯一来源**：Lucide Icons（`lucide-react`，shadcn 默认）
- **严禁在 UI 文本节点使用 emoji**（违反质量红线 6）
- 例外白名单：i18n 文案 JSON 值、代码注释、UGC 内容展示、文档 markdown

常用图标速查：
| 用途 | Icon |
|---|---|
| Agent | `Bot` |
| Employee | `User` |
| Department | `Building2` |
| Project | `Briefcase` |
| Task | `ClipboardList` |
| HITL 待批 | `CircleAlert` |
| 审核通过 | `CircleCheck` |
| 审核退回 | `CircleX` |
| A2A 消息 | `MessageSquare` |
| 工作流 | `Workflow` |
| 组织图 | `Network` |
| Skill | `Sparkles` |
| 知识库 | `BookOpen` |
| 对话 | `MessagesSquare` |
| 设置 | `Settings` |

---

## 3. 整体布局（Shell）

所有页面共享的 app shell 结构：

```
┌─────────────────────────────────────────────────────────────────┐
│  [Logo] E-Commerce-MultiHuman-MultiAgent-OS   [Global Search]   [Notifications] [User]│  ← TopBar (48px)
├────────────┬────────────────────────────────────────────────────┤
│            │                                                     │
│  Sidebar   │                                                     │
│  (240px)   │              Main Content Area                     │
│            │                                                     │
│  ┌ Nav ┐   │              (full bleed)                          │
│  │     │   │                                                     │
│  │     │   │                                                     │
│  └─────┘   │                                                     │
│            │                                                     │
│  ┌ Me ┐    │                                                     │
│  │     │   │                                                     │
│  └─────┘   │                                                     │
└────────────┴────────────────────────────────────────────────────┘
```

### 3.1 TopBar

- 左：Logo + 产品名 "E-Commerce-MultiHuman-MultiAgent-OS"（可切换到组织名如"Acme Inc."）
- 中：全局搜索（⌘K 打开，可搜 Employee/Agent/Task/SOP/Skill）
- 右：
  - 通知 Bell 图标（带红点提示 HITL 待办数）
  - 当前用户头像 → 下拉菜单（Profile、Settings、Logout）

### 3.2 Sidebar（固定 240px 宽）

```
┌─────────────────────┐
│ Navigation          │
├─────────────────────┤
│ 🤖 My Agent         │  ← 页面 1：专属 Agent 工作台（默认首页）
│ 📊 Dashboard        │  ← 页面 2
│ 🌐 Organization     │  ← 页面 3：组织架构图
│ ⚡ Workflows        │  ← 页面 4：SOP 编辑器
│ 📬 A2A Messages     │  ← 页面 5：对话追溯（V0.2）
│ ✨ Skills           │  ← 页面 6
│ 📚 Knowledge        │  ← 页面 7
│ ⚙️  Settings        │  ← 页面 8
├─────────────────────┤
│ Pending Actions (3) │  ← HITL 待办区（橙色 badge）
│  · Review task #12  │
│  · Approve A2A msg  │
│  · Sync with Bob    │
├─────────────────────┤
│ [Me]  Alice Zhang   │  ← 当前员工信息
│       Sales Lead    │
└─────────────────────┘
```

Sidebar 注意：
- 当前激活项用 `bg-secondary` + 左侧 3px 橙色竖条
- Icons 用 Lucide 的 stroke-1.5 变体
- Pending Actions 数字 > 0 时在 Sidebar 顶部有橙色脉冲小点

---

## 4. 页面 1：专属 Agent 工作台（员工主场）

**路由**：`/my-agent`
**布局**：三栏 + 顶部 status bar

```
┌─────────────────────────────────────────────────────────────────┐
│  [← Back]  My Agent: Claude-Sales-Lead     [Active] [Settings] │  ← Agent Status Bar
├──────────────────┬─────────────────────┬────────────────────────┤
│                  │                     │                        │
│  Conversation    │  Artifacts          │  Me & Tasks            │
│  (420px)         │  (flex-1)           │  (320px)               │
│                  │                     │                        │
│  ┌─ Message ─┐   │  [Tab: Code |       │  ┌─ Stats ─┐          │
│  │ User: ... │   │        Docs |       │  │ Today   │          │
│  └───────────┘   │        Design ]     │  │ 3.2h    │          │
│                  │                     │  │ 87% pass│          │
│  ┌─ Message ─┐   │  [Current Output]   │  └─────────┘          │
│  │ Agent:... │   │                     │                        │
│  │ (stream)  │   │                     │  ┌─ Inbox ─┐          │
│  └───────────┘   │                     │  │ A2A: 2  │          │
│                  │                     │  │ Review:1│          │
│                  │                     │  └─────────┘          │
│  ...             │                     │                        │
│                  │                     │  ┌ Tasks ──┐          │
│                  │                     │  │ In Prog │          │
│                  │                     │  │ ▸ #12   │          │
│                  │                     │  │ ▸ #15   │          │
│                  │                     │  │ Next    │          │
│                  │                     │  │ ▸ #18   │          │
│                  │                     │  │ Done    │          │
│                  │                     │  │ ▸ #09   │          │
│                  │                     │  └─────────┘          │
│                  │                     │                        │
├──────────────────┴─────────────────────┴────────────────────────┤
│ [Input box: "What should we work on next?"]  [↑ Send]           │
│ [Attach] [Skill ▾] [Model: Claude Sonnet 4.6]                   │
└─────────────────────────────────────────────────────────────────┘
```

### 4.1 组件映射

| 区域 | 实现 |
|---|---|
| 对话 UI | `@assistant-ui/react` 的 `Thread/Composer/Message` 原语 |
| 流式渲染 | `useChat` from `ai/react` (AI SDK v6) |
| Artifacts tabs | `shadcn Tabs` + 代码/Markdown 渲染 |
| 消息气泡 | Claude Code 风格：用户右对齐、Agent 左对齐 |
| 工具调用展示 | assistant-ui 原生支持，显示工具名 + 参数 + 结果 |
| HITL 提交按钮 | 橙色 `Button variant="primary"`，带加载态 |

### 4.3 轮次 2 质感升级（2026-04-24）

#### 4.3.1 ToolCallCard 语义化（critique P0 #3）

- 新建 `components/my-agent/tool-call-card.tsx`，接收 `{ toolName, state, input, output }`
- 按 toolName 路由到语义渲染器：
  - `searchWeb` → `Search · "{query}"` + 状态徽章；展开看原始 output
  - `readFile` → `Read {path}`；展开看文件内容片段
  - `writeFile` → `Wrote {path}` ({bytes} bytes)
  - `execCommand` → `Run {command}`；展开看 stdout/stderr
  - fallback → `Ran {toolName}`，展开看 JSON input/output
- 状态三态：`input-available`/`running` → Loader2；`output-available`/`done` → CheckCircle2；`error` → AlertCircle
- 细节用 `<details>/<summary>` 原生元素，无额外状态管理
- MessageBubble 里 tool 类型统一转发到此卡片

#### 4.3.2 消息 N+more 虚拟化（critique P1 #5）

- workbench 内部维护 `visibleCount` state（默认 50）
- `messages.length > visibleCount` 时只渲染 `messages.slice(-visibleCount)`
- 顶部挂 `<Button variant="ghost" size="sm">Load earlier ({N} more)</Button>`，点一次 `visibleCount += 50`
- 不引入 react-virtuoso：`@virtuoso.dev/message-list` 商业许可；stock virtuoso 与流式变高 part 兼容性差

#### 4.3.3 客户端 shiki CodeBlock（critique P1 #6）

- 新建 `lib/shiki.ts`：`getSingletonHighlighter({ themes: ['github-light'], langs: ['ts','tsx','js','jsx','python','bash','json','md','sql'] })`，export `getHighlighter()` 单例 promise
- 新建 `components/my-agent/code-block.tsx`（`'use client'`）：
  - Props：`{ code, lang, filename? }`
  - `useEffect` 异步取高亮 HTML；loading 期间渲染原生 `<pre>` fallback
  - 顶部 bar：`lang` 小 badge + filename（可选）+ Copy button（Clipboard API）
  - 行号：shiki `transformerMetaHighlight` 或手动 CSS grid `counter-reset`
- artifacts 与 MessageBubble 都使用：text part 若首尾 `` ```lang ``…`` ``` `` 提取出来走 CodeBlock
- **Bundle 说明**：shiki 客户端最小 core ~45KB gzip，每个 lang ~3–8KB；本项目接受该成本以换取语法高亮

#### 4.3.4 滚动稳定（critique P1 #7）

- workbench 新增 `userScrolledUp` state，默认 false
- 对 scroll 容器 `onScroll`：若 `scrollTop + clientHeight < scrollHeight - 80` → 置 true；滚到底部阈值内 → 置 false
- 用 `ResizeObserver` 监听内容区 scrollHeight 变化：
  - 若 `!userScrolledUp` → `scrollTo({ top: scrollHeight, behavior: isStreaming ? 'auto' : 'smooth' })`
  - streaming 时 `auto` 避免帧漂；非 streaming 用 `smooth`
- `userScrolledUp && messages.length > lastSeenCount` → 左下角浮标 `New messages ↓`（点击拉回底部）
- 移除原先 `useEffect([messages.length])` 单一依赖

#### 4.3.5 Inactive 解释 + CTA（critique P1 #8）

- `agent.status !== 'active'` 时，textarea card 上方加 `<Alert>`：
  - `draft` → "Your agent is still in draft. Activate it to start chatting."
  - `paused` → "Your agent is paused. Resume to continue conversations."
  - `archived` → "This agent has been archived. Contact your admin to restore."
- CTA Button（paused/draft）：`POST /api/agents/{id}/activate`（端点已存在），成功 → reload（或 router.refresh）
- archived 无 CTA，仅文案 + "Contact admin" 副文案

#### 4.3.6 Task inline expand（critique P1 #9）

- right-rail TaskGroup 的 `<li>` 改 `<button type="button">`
- 点击展开（单 open 策略，点另一个自动收起）：
  - 行一：status badge + createdAt 相对时间
  - 行二："Focus in chat" button → 回调 workbench 把 `t('focusTaskPrompt', { title })` 预填 textarea（通过 prop 传下的 `onFocusTask` 回调）
- prop 链：workbench 持有 `setInputValue` → 传 `onFocusTask` 给 RightRail → 传给 TaskGroup

### 4.4 My-agent Tab 2 — 我↔其他员工 agent 的只读直对话（2026-04-25 重构）

**用户原话 2026-04-25 第二轮（本轮重构）**：
> "我发现了一个问题应该这个页面应该是我和其他员工 agent 对话，因为 agent to agent 我们有个单独的页面，然后我和其他 agent 对话只能是只读就是问对方大概完成了什么或者问一些问题不可以让对方 agent 实际上进行任何的操作"

**重构动机（语义错位根因）**：上一轮（同日早些）把 Tab 2 实现为"我的 agent 的 A2A thread 历史回看"（A2AThreadPanel）。但 A2A 历史中心已经是 `/messages` 页面（既有 P6 + W5 完整覆盖），Tab 2 在 my-agent **重复展示同一份数据**——违反 MECE。同时丢失了用户真正想要的"打电话问同事"语义层。

**三层对话语义澄清**（本轮契约）：

| 层 | 路径 | 角色 | 可写 | 进 a2a_messages | 类比 |
|---|---|---|---|---|---|
| L1 | `/my-agent` Tab 1 | 我 ↔ 我自己 agent | ✅ 全权 | ❌ | 自己处理工作 |
| L2 | `/my-agent` **Tab 2 重构后** | 我 ↔ 其他员工 agent | ❌ **只读** | ❌（仅 audit_log） | **打电话问同事进度** |
| L3 | `/messages` | 我的 agent ↔ 其他 agent（A2A） | ✅ 双向 HITL | ✅ | 发邮件让对方做事 |

L2 是新引入的语义层。原 A2AThreadPanel（L3 的 my-agent 切片镜像）废弃——L3 历史在 `/messages` 已有最佳呈现。

#### 4.4.1 Tab bar 视觉

- 位置：左栏 conversation 区顶部,Separator 上方
- 形态：双 button segmented，icon + 文案
  - Tab 1：`Bookmark` icon + "我和 Agent" / "Me & Agent"（默认选中）
  - Tab 2：`BookmarkCheck` icon + "其他员工 Agent" / "Other Agents"（**改名**——原 "Agent 间对话 / Agent Mesh" 误导成 A2A 历史）
- active tab：背景 `bg-card border-b-2 border-primary`，inactive：`text-muted-foreground hover:text-foreground`
- 高度 36px，font-medium 13px

#### 4.4.2 Tab 1（默认）= 既有 useChat UI

零改动。

#### 4.4.3 Tab 2 = `<CrossAgentChatPanel selfAgentId selfEmployeeId />`

新组件 `web/components/my-agent/cross-agent-chat-panel.tsx`，**同组件内 useState 两子视图**（保留 inline 模式 — CLAUDE.md "导航是进入新任务，不是展示更多信息"）：

**子视图 a — 员工列表**（selectedReceiver === null）：

```
┌─ subtitle ────────────────────────────────────────┐
│ 直接和其他员工 agent 对话——只读，问进度/问问题 │
└───────────────────────────────────────────────────┘
┌─ Department: Engineering ─────────────────────────┐
│ [头像] Bob Chen · 工程负责人                       │
│        agent: Mira  [active]                  [>]  │
│ ──────────────────────────────────────────────     │
│ [头像] Carol Wu · 后端工程师                       │
│        agent: Atlas [active]                  [>]  │
└───────────────────────────────────────────────────┘
```

- mount 调 `GET /api/org/tree?view=department`（既有，无新端点）
- 排除：(a) 调用者本人；(b) `agent === null`；(c) `paused`/`archived` 灰显禁点
- 按 `departmentId` group；无部门归"未分配"
- item: avatar + 姓名 + 职位 + agent 名 + 状态 badge + 右侧 chevron
- 点击 → setSelectedReceiver({ agentId, agentName, employeeName, employeeTitle })

**子视图 b — 1:1 只读 chat**（selectedReceiver !== null）：

```
┌─ Header ──────────────────────────────────────────┐
│ [← 返回员工列表]  Mira · Bob Chen · 工程负责人    │
├───────────────────────────────────────────────────┤
│ [⚠ amber banner] 只读模式 · 你正在以只读方式与    │
│ Mira 对话——只能问情况，不能让对方执行操作。如需 │
│ Mira 执行任务，请去 [消息中心] 发起 A2A 请求。    │
├───────────────────────────────────────────────────┤
│ [chat messages — MessageBubble 流式]              │
├───────────────────────────────────────────────────┤
│ [textarea] 问 Mira 一个问题，例如『你最近在忙   │
│            什么？』                       [Send]  │
└───────────────────────────────────────────────────┘
```

- `useChat({ transport: new DefaultChatTransport({ api: '/api/agents/' + receiverAgentId + '/chat-readonly' }) })`
- 顶部 amber banner（**不**用 info — info 不够引起注意；amber 与 messages.tsx pendingApproval 一致）
- banner 含 `Link` to `/messages` 引导 A2A 路径
- 复用既有 MessageBubble；不渲染 RightRail / artifacts（这里只是查询，无任务上下文）
- placeholder 用对方 agent 名 personalize
- 不持久化对话（切走/刷新即丢——见 §4.4.5）

#### 4.4.4 RightRail 关系

Tab 2 子视图 b 不渲染 RightRail（chat 占满左栏）。子视图 a 仍渲染（用户可能边浏览边看自己 pending）。

#### 4.4.5 持久化决策（不持久化 + audit_log）

| 选项 | 选 | 理由 |
|---|---|---|
| (a) 写 a2a_messages | ❌ | 污染 A2A 中心 — 只读问询不是 agent→agent 协议消息 |
| (b) 新表 cross_agent_chats | ❌ | over-engineering — 临时问询的价值不在历史 |
| (c) **不持久化 + audit_log 一条 query 事件** | ✅ | 阅后即焚，符合"打电话"语义；audit_log 防滥用 |

显式披露：用户若想保留历史 → 设计契约是走 A2A（`/messages` 发 inform，receiver auto-dispatch 回复，全程 a2a_messages 持久）。

#### 4.4.6 SOP 团队会议 transcript 去向

不变。`lib/ai/sop-discussion.ts` 仍写 a2a_messages（`structuredData.kind='sop_meeting' / 'sop_meeting_synthesis'`）。消费端从原 my-agent Tab 2 改为仅 `/messages` 页面（既有 thread 渲染天然支持，可后续加 sop_meeting 徽章 — 本轮不做以保持范围聚焦）。

---

### 4.2 HITL 交互细节

**场景 A：Agent 说完成，等员工提交**
```
[Agent message bubble]
  ✓ I've drafted the Q2 plan. Review the output in the middle panel.

[Inline banner below last agent message, amber background]
  Agent thinks this task is complete.
  [Review Output] [Submit for Review →]  [Keep Working]
```

**场景 B：A2A 待发送审批（弹 Modal）**
```
Modal: "Your agent wants to send a message"
  To: Bob Chen (Engineering Lead)
  Type: REQUEST
  Preview:
    "Could you share the Q2 dev capacity forecast? My sales plan needs it."
  Authority scope: read_data
  [Edit] [Cancel]  [Approve & Send →]
```

**场景 C：收到 A2A 请求**
```
Right panel Inbox card:
  [A2A] Alice's agent asks:
  "Could you share the Q2 dev capacity forecast?"
  Type: REQUEST
  [View full] [Accept] [Reject]
```

---

## 5. 页面 2：Dashboard（全局任务总览）

**路由**：`/dashboard`
**布局**：上中下三区

```
┌─────────────────────────────────────────────────────────────────┐
│  Dashboard                                   [Filter: All ▾]   │
├─────────────────────────────────────────────────────────────────┤
│  ┌─ Active Agents ┐ ┌─ Tasks Today ┐ ┌─ Avg Review ┐ ┌─ Cost ┐│
│  │      24         │ │     137       │ │   2.3 rds   │ │ $142 ││
│  │   ▲ 3 today     │ │   89 done     │ │    87% pass │ │ today││
│  └─────────────────┘ └───────────────┘ └─────────────┘ └──────┘│
├─────────────────────────────────────────────────────────────────┤
│  Task Flow (Live) ──────── React Flow 神经脉冲风格              │
│                                                                  │
│   [CEO]──────▶[VP Sales]────▶[Alice]─▶✓                        │
│     │                                                            │
│     └─────────▶[VP Eng]─────▶[Bob]─▶⏳                         │
│                                  └──▶[Carol]─▶◯ pending         │
│                                                                  │
│   (脉冲动画沿边流动表现任务扩散)                                 │
├─────────────────────────────────────────────────────────────────┤
│  Red Flags (3)                        Recent Completions (5)    │
│  · Task #42: Review stalled 2d        · #09 approved by Dave    │
│  · A2A loop: Alice↔Bob (3 rounds)     · #11 approved by Eve     │
│  · Budget: Sales 80% used this month  · ...                     │
└─────────────────────────────────────────────────────────────────┘
```

### 5.1 组件映射

| 区域 | 实现 |
|---|---|
| KPI 卡片 | `shadcn Card`，数字用 `text-3xl font-semibold`，趋势用 `TrendingUp/Down` |
| Task Flow | **React Flow** 节点沿组织树布局（Dagre），边支持 `animated` 属性做脉冲 |
| Red Flags | `shadcn Alert` variant destructive/warning |
| 实时更新 | SSE 连 `/api/events/stream` |

### 5.2 Task Flow 视觉特色（差异化关键）

- 节点：圆形，头像 + 员工名 + agent 状态点
- 边：带动画 `animated: true`，消息脉冲沿边流动
- 状态色编码：
  - 灰（pending）、蓝（in_progress）、橙（awaiting_submit / under_review）、绿（completed）、红（returned/escalated）
- 点击节点 → 下钻到任务详情 drawer（shadcn Sheet）

### 5.3 Stat card 趋势对比 + sparkline（轮次 2 追加）

**形态**：

```
┌─────────────────────────────────┐
│ TASKS TODAY            📋       │
│                                 │
│   47   ↑ 5 vs yesterday         │  ← 大数字 font-serif text-4xl + trend 徽章
│                         ╱╲      │
│                      ╱╲╱  ╲     │  ← 40×16 sparkline，right-bottom
└─────────────────────────────────┘
```

- **Trend 徽章**：紧贴大数字右侧，`text-[11px]`。方向 `↑` 绿色 / `↓` 红色 / `·` 灰色。数值为绝对差（不是百分比）："↑ 5"读起来比"↑ 12%" 更具体
- **Sparkline**：绝对定位 `absolute bottom-3 right-3`，纯 SVG polyline，stroke 用 `currentColor` 继承 card accent（有 accent 时用 accent 色），fill 为同色 opacity 0.1 做 area chart 效果
- **Loading**：skeleton 替换大数字 + 徽章；sparkline loading 时不渲染
- **Zero baseline**：如果 7 天全 0，不画 sparkline（否则一条水平直线很丑）；trend 为 0 时显示 "·" 而非 "↑0"
- **A2A stat card**：单一 card 显示双数字 `3 · 5` 顶部灰色小字 "sender · receiver"，无 sparkline（因为是两个维度），点击 → /messages
- **权威数据源**：所有字段均来自 `/api/dashboard/stats` 单次请求（api.md §11.1）

### 5.4 TaskFlow 时间范围切换（轮次 2 追加）

**形态**：

```
┌─────────────────────────────────────────────────┐
│ Live task flow           [ 24h | 7d* | 30d ]    │  ← header 右侧 shadcn Tabs
├─────────────────────────────────────────────────┤
│   （React Flow 图）                              │
├─────────────────────────────────────────────────┤
│ Highlighted border = awaiting human action ·    │  ← footer legend，text-[11px] muted
│ "· 3 rounds" after title = review iterations    │
└─────────────────────────────────────────────────┘
```

- **Tabs 位置**：右上角，用 shadcn `Tabs` + 3 个 `TabsTrigger`
- **默认值**：`7d`（与既有硬编码保持一致，降低"上线这个变更突然改默认行为"的风险）
- **记忆**：仅 in-memory state（localStorage 可为 V0.2），每次进入 dashboard 回到 7d
- **Empty state 动态文案**：`t('taskFlowEmpty24h' | 'taskFlowEmpty7d' | 'taskFlowEmpty30d')` 三份文案
- **SSE refetch**：事件触发时用当前 range 重新拉取

### 5.5 TaskFlow 图例 + rounds 文案（轮次 2 追加）

- 节点上 `r{N}` → `· {N} rounds`（单数用 `· 1 round`），i18n 通过 ICU 选择
- 底部 Legend 行（固定，不可关闭）用 `flex gap-3 text-[11px] text-muted-foreground` 一行：
  - `<span>● <span class="text-primary">Highlighted</span> = awaiting action</span>`
  - `<span>· N rounds = review iterations</span>`
- 不引入 popover；选择"始终可见"因为打开 dashboard 的用户大概率是第一次看这图

---

## 6. 页面 3：组织架构图

**路由**：`/organization`

```
┌─────────────────────────────────────────────────────────────────┐
│  Organization   [Dept View] [Project View]     [+ Import]      │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│                        ┌────────┐                                │
│                        │  CEO   │                                │
│                        │ 🤖 Jay │                                │
│                        └───┬────┘                                │
│              ┌─────────────┼─────────────┐                      │
│         ┌────┴────┐   ┌────┴────┐   ┌────┴────┐                │
│         │ VP Sales│   │ VP Eng  │   │ VP Ops  │                │
│         │ 🤖 Sara │   │ 🤖 Eric │   │ 🤖 Owen │                │
│         └────┬────┘   └────┬────┘   └─────────┘                │
│          ...             ...                                     │
│                                                                  │
│  [Minimap]                                          [Zoom ctrl] │
└─────────────────────────────────────────────────────────────────┘
```

### 6.1 节点设计（自定义 React Flow node）

```
┌─────────────────────┐
│ [Avatar] Alice Zhang│  ← Employee row
│          Sales Lead │
├─────────────────────┤
│ 🤖 Claude-Sales     │  ← Agent row
│ ● active · 4 skills │
│ Tasks: 2 in | 5 done│
└─────────────────────┘
```

- 点击节点 → 右侧 drawer 展开详情（和 Paperclip 的 issue detail sidebar 一致）
- Drawer 内容：agent 配置、技能列表、任务栏、统计、所属员工信息
- Draft 状态下在 agent row 底部显示 `Activate agent` 按钮,点击后直接激活,无需进入 drawer

### 6.2 交互

- Dept View：默认 Dagre 纵向层级布局（`rankdir: TB`）
- Project View：以该项目的 lead 为中心节点,其他成员通过**橙色虚线**辐射连接（star layout）
- Zoom/Pan：React Flow 原生支持
- 管理员在 drawer 内可直接跳转到员工专属工作台 / 编辑代表权边界 / 查看任务栏

### 6.3 Project View 布局约定

因真实项目团队常常跨多个部门,纯 Dagre 层级会退化成一排无意义的兄弟节点;
因此 Project View 使用**"lead 在中心 + 成员在外围"**的星状布局。Lead 取:
1. 角色标记含 `lead`/`主管` 的第一个成员,否则
2. 角色为 `manager` 的第一个成员,否则
3. 任意第一个成员

跨部门成员间的虚线**不在视觉上画出**(会过于密集),只通过 lead 的中心辐射体现归属。

### 6.4 组织导入（`/organization/import`）· 三步流

导入页用**步骤条 + 分页**引导,任何一步都能回退。三步依次是:

**Step 1 · 输入来源**:
- 三个 tab: 自然语言描述 / 粘贴文档 / 组织架构图
- 图片 tab 支持**拖拽/点选本地文件**(前端 Canvas 压缩到 2048px 长边)
  或粘贴公开 URL,二选一,选了文件则 URL 输入框禁用
- 压缩后显示缩略图 + 文件名 + 压缩后尺寸/体积

**Step 2 · 预览编辑**（HITL 的关键 checkpoint,前端纯 state,未入库）:
- 两个可编辑表格: Departments / Employees
- Departments 行:部门名 + 父部门下拉(可空=顶层) + 删除
- Employees 行:姓名 / 邮箱 / 职位 / 部门下拉 / 角色下拉 / **账号模式三选一**
- 表头有 `+ 添加部门` / `+ 添加员工` 按钮, 任何一行都可删
- 账号模式:
  - `create` (默认): 提交时 Better Auth signUpEmail,返回一次性初始密码
  - `bind`: 按 email 精确匹配已有 user
  - `none`: 只建 employee 记录,`userId=null`, 该员工无法登录

**Step 3 · 完成（草稿提交）**（2026-04-24 重构，见 ideation §6 设计漂移）:
- Step 2 的草稿直接写入前端 `draft-store`（zustand persist + localStorage），**不**调 `signUpEmail`、**不**写库
- 显示"草稿已暂存到架构图页面，请在架构图完成编辑后点击保存"提示
- 底部操作:`去组织视图` / `再导入`
- ImportDone 的凭据表格被移除（凭据查看锚点改为架构图 drawer）

### 6.5 组织架构图顶部工具栏（2026-04-24 新增；2026-04-25 加 Sparkles 按钮）

顶部工具栏（从左到右）：
`[ 📁 重新导入 ]  [ ✨ 自动分配技能 ]  [ 🌳 部门视图 ][ 🏷️ 项目视图 ]  [ 项目下拉 ]  ─── flex-1 ───  [ ⚠️ 未保存 {n} 项改动 ]  [ 💾 保存 (强调色) ]`

新增"自动分配技能"按钮规则（详见 §6.10）：
- icon = `Sparkles`，variant=ghost，size=sm
- disabled 条件：`isDirty=true`（还有未保存改动 → 必须先保存才能拿到 agent.id）OR `employees.length===0`
- 点击 → 打开 `<SkillInitDialog>`

脏态视觉规则：
- `isDirty = true` 时，"保存"按钮 `variant=default`（强调色），并展示未保存数量徽章
- `isDirty = true` 且 `saveStatus !== 'saving'` 时，页面顶部挂 `UnsavedBanner`（warning 色，含"立即保存"快捷按钮）
- `saveStatus = 'saving'` 时，保存按钮 spinner + disabled
- `saveStatus = 'error'` 时，banner 变 destructive，toast 错误详情

### 6.6 节点交互（2026-04-24 新增；2026-04-25 轮次 3 hover 桥接）

- **Hover**：节点显示 `<NodeToolbar>` 浮层（位于节点上方 8px），含三个图标按钮：`+ 添加员工` / `编辑` / `删除`
  - **轮次 3 fix**（critique 遗留 P0）：toolbar 不在节点 DOM 子树（React Flow 用 portal 渲染到 viewport），鼠标从节点穿过 6px gap 进入 toolbar 期间会触发节点 `onMouseLeave` → toolbar 立即消失 → 用户永远点不到。**修复方案**：节点和 toolbar 共享 hover state，节点 leave 时延迟 100ms set false，toolbar 自身 mouseEnter 取消 timeout，toolbar mouseLeave 立即 set false。这是 MUI Tooltip 的"interactive" 标准模式。
  - **锁定显示**：单击节点（同时打开 drawer）后，toolbar 进入 pinned 模式持续显示，直到 drawer 关闭。pinned 时节点添加 `ring-2 ring-primary/40` 视觉锚点
- **右键**：`onNodeContextMenu` 触发同样的三项菜单（桌面快捷方式）
- **单击**：打开右侧 drawer（既有行为）+ 锁定 toolbar
- **拖拽**：只改 UI 位置不改数据（既有行为）
- **删除**：Dialog 二次确认，显示"删除『{name}』及其下级 {n} 人？此操作不可撤销"，确认后级联删除
- **编辑**：Dialog 表单：岗位名、职责、邮箱（自动生成规则：`{pinyin(name)}@{org}.local`，可编辑）
- **添加员工**：Dialog 表单（同编辑），新节点 parentId = 当前节点 id

### 6.7 详情 drawer "账号" section（2026-04-24 新增；2026-04-25 轮次 3 永久可见重构）

**轮次 3 设计漂移（关键）**：原设计"已保存且刷新后 → 密码已下发不再可见"被用户明确否决。用户原话："我现在要变成一直显示只不过要点击小眼睛才能看到"。在我们的产品流程里，**密码由管理员一次性生成 + 通过受信渠道发给员工，管理员永远不会重置**——所以"hash-only 安全模型"的前提（管理员不需要再次知道密码）不成立。

新方案：把已保存密码持久化到 **localStorage**（`org-draft-store` 的 `savedPasswords: Record<email, password>` 字段，zustand persist）。这是一个明确的安全权衡：**永久可访问性 > 单设备密码安全**。

drawer 底部 `账号` section 包含：

1. **Security banner**（amber 色，sticky on top of section）：
   "Passwords are stored in plaintext on this device. Don't open this on shared computers."
   ZH: "密码以明文形式保存在你当前的浏览器，请勿在公用电脑打开此页。"

2. **Email**（只读，可复制按钮）

3. **Password**（永久可见模式，3 状态读取链）：
   - 草稿态（未保存）：从 `passwords[clientId]` 读
   - 已保存（任何时间）：从 `savedPasswords[email.toLowerCase()]` 读
   - 缓存丢失（换浏览器/清缓存）：显示提示文案 + 大号 **Reset password** 按钮（POST `/api/employees/:id/reset-password`，复用现有端点）。重置后服务端返回新明文密码，前端立即写回 `savedPasswords` 并展示

   交互：默认 `<input type="password">` 遮蔽，点眼睛 → 显示明文 + 10 秒后自动重新遮蔽（`setTimeout` 在 reveal 时启动；即时取消按钮也支持）；复制按钮永远可用

4. **Reset password CTA**（永远显示在密码下方）：管理员在 reset 后会替换 `savedPasswords[email]`，并把 cleartext 弹出在一次 confirm dialog 里（与 SaveSuccessDialog 同设计语言）

5. **账号状态徽章**：`draft` / `created` / `bound` / `no_login` / `error`

### 6.8 Jobs 轮次 2 增强（2026-04-24 新增）

这一组是 critique P0 #2 + P1 #5/#8/#9/#10 的响应。**设计契约**（非可选）：

**6.8.1 首屏 mesh 可视化（P0 #2）**
- 目标：用户打开页面第一秒看到"一个正在激活的组织神经网络"，而不是一棵静态树
- 实现：每个 `OrgNode` 首次挂载时触发 `animate-mesh-in`：
  - opacity `0 → 1`，transform `scale(0.92) → scale(1)`，600ms，`cubic-bezier(0.34, 1.56, 0.64, 1)`（微回弹）
  - `animation-delay` 按节点在布局数组中的 index 每 40ms 阶梯递增
  - 只首次渲染触发一次；后续 CRUD 编辑的新节点也做单次 fade-in（不影响旧节点）
- CSS keyframes 写在 `app/globals.css`（与其他动画并列）

**6.8.2 节点 toolbar 文案（P1 #5）**
- `nodeAdd` 从 "Add teammate to this dept" 改为 **"Add employee"**（en）/ **"添加员工"**（zh）
- 理由：此前"子岗位"让用户以为是"在该岗位下层级加一个下级"，实际是"在同一部门内添加员工"——文案必须准确反映语义

**6.8.3 保存成功动画 + CSV 下载 Modal（P1 #8）**
- **顶部绿色 flash**：`saveStatus === 'success'` 触发一条 `h-[3px]` 绿色条（`--color-accent-green`），3s 后淡出消失。不打断用户，但给出"全体完成"的闭环感
- **SaveSuccessDialog**：保存完成且 `partialFailure === false` 且 `results` 中存在 `status === 'created'` 项时自动弹出：
  - 顶部："账号已创建。这是一次性初始密码——仅此一次可见。"
  - 列表：`本次创建的员工` × `email` × `password（明文）`，行内每条带复制按钮
  - 底部：`Download CSV`（name,email,password 三列） + `Copy all`（tab 分隔） + 强制勾选 `"我已记录以上密码"` 后方可关闭
  - 数据来源：`store.passwords` + `results.filter(r => r.status === 'created')`，所有数据已在客户端，不需要新接口

**6.8.4 空状态引导（P1 #9）**
- 原来的单行 `emptyImported` 升级为 4 帧视觉化引导：
  - Frame 1 · `Import`（Import icon）：从 Excel / 文档 / 图片提取组织结构
  - Frame 2 · `Preview`（Eye icon）：草稿态编辑，随时调整岗位与账号
  - Frame 3 · `Save`（Save icon）：一次性保存到数据库，批量创建账号
  - Frame 4 · `Activate`（Bot icon）：每个员工被分配 AI 代表，上线协作
- 布局：桌面 4 列 Card，移动端堆栈。顶部一个 h1"Let's map your organization"，底部主 CTA`Import organization`保留

**6.8.5 按钮尺寸 token 收敛（P1 #10）**
- `web/components/ui/button.tsx` 的 `size` variants：
  - `default` = `h-9 px-4 py-2`（保持）
  - `sm` = `h-7 px-2.5 text-xs`（从 h-8 改为 h-7）
  - `lg`, `icon` 保持
- 全项目禁用 `h-6` 和 `h-8` 中间档。现存的 `className="h-7"` 覆盖保留不变（依然是 h-7，视觉等价），新代码直接用 `size="sm"`

### 6.9 Drawer mini-dashboard（2026-04-25 轮次 3 新增）

用户原话："点击卡片只能看到账号密码……此外没有其他的信息比如说技能啊工作时长啊完成的任务等等你思考一下哪些有用的信息放在上面也就是说每个员工要有它一个小 dashboard"。

**Drawer 宽度从 384px 加宽到 480px**（`SheetContent` `sm:max-w-[480px]`）以容纳 stats grid + sparkline。

信息架构（从上到下）：

```
┌─ Header (sticky) ──────────────────────┐
│ Avatar + Agent name + Bot icon         │
│ Owner name · title                     │
│ [status badge] [model badge] [Activate]│
├─ This week ────────────────────────────┤
│ ┌──────┬──────┬──────┬──────┐          │
│ │  3   │  1   │  5   │  23  │          │
│ │ in   │ rev  │ today│ all  │          │
│ └──────┴──────┴──────┴──────┘          │
│ Activity (last 7 days):                │
│ ▁▂▄▆█▆▂  ← sparkline (绿色 area chart) │
├─ Skills (N) ───────────────────────────┤
│ Personal · Company · Public 分组         │
├─ Active tasks (max 5) ─────────────────┤
│ • Task title — in_progress · 2h ago    │
│ ...                                    │
├─ Recent activity (max 5) ──────────────┤
│ ▸ Created task X · 2h ago              │
│ ▸ Sent A2A to Bob · 4h ago             │
│ ▸ Completed task Y · yesterday         │
├─ Account ──────────────────────────────┤
│ ⚠️ Security banner                      │
│ Email + password section (§6.7)         │
├─ Representation boundary ──────────────┤
├─ Metadata ─────────────────────────────┤
└────────────────────────────────────────┘
```

**新增 sub-sections**：
- **This week stats**：4 col grid（in progress / under review / completed today / completed total）。每个数字下方小字标签（`text-[10px] text-muted-foreground`）
- **Sparkline**：复用 `components/dashboard/sparkline.tsx`（已存在），传 `sparkline7d: number[]` 长度 7；颜色由父容器 `text-[color:var(--color-accent-green)]` 通过 currentColor 继承；尺寸 416×36（drawer 宽 480 - 内 padding ≈ 416）。全 0 时由 Sparkline 自身规则不渲染（ui.md §5.3 已定）
- **Active tasks**：列表，每行 `• {title} — {status badge} · {relative time}`；空态："No active tasks." + "Recent activity: …"
- **Recent activity**：mixed timeline（task lifecycle + a2a 收发），每行 icon + 一句话。Icons: `Plus`(created) / `Send`(submitted) / `CircleCheck`(completed) / `MessageSquare`(a2a sent/received)

**数据源**：单次 `GET /api/agents/:id/details`（api.md §4.0 扩展）返回所有上述字段。

**降阶披露**：
- 不引入"代表权边界编辑"——既有展示已足够（编辑入口在 my-agent settings 页，非本轮范围）
- "本月成本" 不展示（无 task token cost 真实数据，避免假数据）
- "下属 agent 列表"（如该员工是 manager）不展示（W2 任务拆解才有意义；MVP D 系列 demo 不需要）

### 6.10 SkillInitDialog（2026-04-25 新增 / W1 完整化）

> 实现 ideation §6 "自动初始化员工技能" 漂移。后端契约见 api.md §5.3 / §5.4。

**位置**：`web/components/organization/skill-init-dialog.tsx`，由 `OrgChart` 在 toolbar 按钮触发时挂载。

**Props**：
```tsx
type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApplied: () => void;     // 批量分配成功后触发，调用方刷新 tree（让 drawer skills 数量更新）
};
```

**渲染状态机**：
```
mount/open → POST /api/agents/match-skills
  ├─ loading → 中央 spinner + "Claude 正在分析每位员工的岗位…"
  ├─ error → toast + onOpenChange(false)
  ├─ no candidate skills → 空态文案 + "去 /skills 创建公司级技能" 链接 + 关闭
  └─ assignments → 表格 + 底部按钮
```

**主内容（DialogContent，max-w-3xl，max-h=80vh + ScrollArea）**：

```
┌─────────────────────────────────────────────────────────┐
│  自动分配技能                                       [X]│
│  Claude 已根据每位员工的岗位推荐相关技能。可逐人调整。│
├─────────────────────────────────────────────────────────┤
│  ┌─ Header ──────────────────────────────────────────┐ │
│  │ Avatar  Alice Zhang     │ 推荐 │ 调整 │ 理由       │ │
│  │         销售总监         │      │       │           │ │
│  └────────────────────────────────────────────────────┘ │
│  ┌─ Row × N ─────────────────────────────────────────┐ │
│  │ Avatar  Alice Zhang  | sales-outreach × ✕         │ │
│  │         销售总监      | sales-discovery × ✕      │ │
│  │         · 已有 2 条   | + 添加技能 ▾              │ │
│  │                       | "她负责团队 outreach + ..." │ │
│  └────────────────────────────────────────────────────┘ │
│  ...                                                   │
├─────────────────────────────────────────────────────────┤
│  [全部清空] [全部接受]              [取消] [应用 N 项]│
└─────────────────────────────────────────────────────────┘
```

**视觉规则**：
- 行：`grid grid-cols-[auto_1fr_2fr_2fr] gap-3 py-3 border-b`
- 推荐 chip：`Badge variant="outline"` 含小 ✕，点击移除
- "+ 添加技能" 是 `<DropdownMenu>`，列出该 employee 候选池中尚未推荐的 skill（按 name 字母排）
- reasoning：`text-xs text-muted-foreground line-clamp-2`，hover 显示完整内容（用 native `title`，不引 tooltip 组件）
- "已有 N 条"：小灰字，注明 currentSkillIds 数量（避免用户以为推荐就是全部）
- 底部 "全部清空"/"全部接受"：toggle helpers，作用于本次 staged state

**键盘**：
- Esc → onOpenChange(false)（不应用）
- Enter（focus 在按钮外）→ "应用"（带 confirm 当 staged 为空时）

**应用流程**：
1. 计算 payload `[{ agentId, skillIds: stagedSkillIds }]`，过滤掉空 skillIds 的行
2. 调 `POST /api/agents/skills/batch-assign`
3. 成功 → toast `已为 {N} 位员工分配技能` + onApplied() + onOpenChange(false)
4. 失败 → toast.error + 保留 dialog 让用户重试

**i18n**（namespace `organization`，新增 ~12 keys）：
`autoSkillsButton` / `autoSkillsTitle` / `autoSkillsSubtitle` / `autoSkillsLoading` / `autoSkillsEmptyPool` / `autoSkillsEmptyPoolCta` / `autoSkillsCurrentCount` / `autoSkillsAddMore` / `autoSkillsClearAll` / `autoSkillsAcceptAll` / `autoSkillsApply` / `autoSkillsApplied` / `autoSkillsApplyFailed` / `autoSkillsReasoning`

### 6.11 PromptInitDialog（2026-04-25 新增 / 提示词自动初始化）

> 实现 ideation §6 "自动初始化员工系统提示词" 漂移。后端契约见 api.md §5.5 / §5.6。

**位置**：`web/components/organization/prompt-init-dialog.tsx`，由 `OrgChart` 在 toolbar 第二个 Sparkles 按钮触发时挂载。

**为什么独立 dialog（方案 1）而非合并进 SkillInitDialog**：
- **关注分离**：skill 是工具能力（推荐相对客观），prompt 是 agent 身份（用户更想个性化干预）。混在一个 dialog 信息密度过高（textarea ×N + chip ×N×5 渲染量太大）
- **故障域解耦**：skill LLM 调用失败不堵 prompt 流程，反之亦然。独立 retry 路径
- **用户控制力**：可分批操作——先初始化 skill 看效果，再做 prompt（或反之）

**toolbar 位置**：在"自动分配技能"右边新增"初始化提示词"按钮（icon=`ScrollText` 或 `FileText`，variant=ghost，size=sm，h-7）。disabled 条件 = `isDirty || !hasSavedEmployees`（与 skill 按钮完全相同：需 DB-backed agent.id 才能 update prompt）。

**Props**：
```tsx
type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApplied: () => void;     // 成功后触发，调用方刷新 tree（让 drawer system prompt 段落更新）
};
```

**渲染状态机**：
```
mount/open → POST /api/agents/match-prompts
  ├─ loading → 中央 spinner + "Claude 正在为每位员工生成专属系统提示词…"
  ├─ error → toast + onOpenChange(false)
  ├─ no employees → 空态文案 + 关闭
  └─ generations → 表格 + 底部按钮
```

**主内容（DialogContent，max-w-4xl，max-h=80vh + ScrollArea）**：

```
┌────────────────────────────────────────────────────────────────┐
│  初始化提示词                                              [X]│
│  Claude 已根据每位员工的岗位 + 技能 + 部门生成专属 system    │
│  prompt。可逐人编辑，应用后写入数据库。                       │
├────────────────────────────────────────────────────────────────┤
│  ┌─ Row × N ──────────────────────────────────────────────┐  │
│  │ Avatar  Alice Zhang     ┌────────────────────────────┐ │  │
│  │         销售总监         │ 你是 Alice 的专属 AI 代表... │ │  │
│  │         · 1024/2000     │ # 职责                       │ │  │
│  │         · "她负责..." ⓘ │ ...                          │ │  │
│  │         [恢复推荐]       │ ...                          │ │  │
│  │                          │ (rows=8, font-mono text-xs) │ │  │
│  │                          └────────────────────────────┘ │  │
│  └────────────────────────────────────────────────────────┘  │
│  ...                                                          │
├────────────────────────────────────────────────────────────────┤
│  [全部恢复推荐]              [取消] [应用 N 项]                │
└────────────────────────────────────────────────────────────────┘
```

**视觉规则**：
- 行：`grid grid-cols-[260px_1fr] gap-3 py-3 border-b`
- 左列：Avatar + name + title + 字符计数 + reasoning（hover native title）+ 行级"恢复推荐"
- 右列：`<textarea>` rows=8，`font-mono text-xs`，可编辑（controlled by staged state）
- **字符计数**：`text-[10px]`，正常 muted-foreground；< 200 → amber；> 2000 → destructive
- reasoning：line-clamp-2，hover 显示完整内容

**键盘**：
- Esc → onOpenChange(false)（不应用）
- Cmd/Ctrl+Enter → "应用"

**应用流程**：
1. 计算 payload `[{ agentId, systemPrompt }]`，过滤 systemPrompt.length ∉ [200, 2000] 的行（不阻塞应用，只跳过）
2. 调 `POST /api/agents/prompts/batch-update`
3. 成功 → toast `已为 {N} 位员工初始化提示词` + onApplied() + onOpenChange(false)
4. 失败 → toast.error + 保留 dialog 让用户重试

**与 SkillInitDialog 的对称性**：
| 维度 | SkillInitDialog | PromptInitDialog |
|------|------------------|-------------------|
| 触发 | toolbar Sparkles 按钮 | toolbar ScrollText 按钮 |
| LLM 端点 | /api/agents/match-skills | /api/agents/match-prompts |
| 写库端点 | /api/agents/skills/batch-assign | /api/agents/prompts/batch-update |
| 模型 | claude-haiku-4-5 | claude-haiku-4-5 |
| Timeout | 30s | 30s |
| HITL 模式 | chip 增删 | textarea 编辑 |
| 主要约束 | ≤5 skills/employee | systemPrompt ∈ [200, 2000] 字 |

**i18n**（namespace `organization`，新增 ~14 keys）：
`autoPromptsButton` / `autoPromptsDisabledDirty` / `autoPromptsDisabledEmpty` / `autoPromptsTitle` / `autoPromptsSubtitle` / `autoPromptsLoading` / `autoPromptsApply` / `autoPromptsApplied` / `autoPromptsApplyFailed` / `autoPromptsCharCount` / `autoPromptsRestore` / `autoPromptsRestoreAll` / `autoPromptsTooShort` / `autoPromptsTooLong` / `autoPromptsNoReasoning` / `autoPromptsEmpty`

### 6.12 Drawer 中的 systemPrompt 展示（2026-04-25 新增）

`agent-detail-drawer.tsx` 在"代表权边界"section 之上新增"系统提示"section：

- `data.agent.systemPrompt` 非空 → `<pre class="font-mono text-[11px] whitespace-pre-wrap leading-relaxed text-muted-foreground line-clamp-12">` 展示前 12 行
- 空 → 占位文案 `t('drawerSystemPromptEmpty')`：「尚未初始化。在组织页点击「初始化提示词」批量生成。」
- **不在 drawer 内编辑**——drawer 是只读视图，编辑入口在 toolbar 的 PromptInitDialog

新增 i18n keys：`drawerSystemPrompt` / `drawerSystemPromptEmpty`

---

## 7. 页面 4：工作流（SOP 列表 + 智能生成 + 编辑器）

**路由**：`/workflows` 列表页 / `/workflows/[id]` 编辑器（**轮次 3 IA 已分两层**）

### 7.1 列表页（`/workflows`）

顶部工具栏（左到右）：
`[搜索框 placeholder=按名称/描述搜索]  [筛选: 全部 / 草稿 / 已发布 / 归档]  ─── flex-1 ───  [+ 新建 SOP (primary)]`

主体卡片网格（`grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4`）：

```
┌─────────────────────────────────────────────────┐
│ [Workflow icon] {name}             [status badge]│
│ {description, line-clamp 2}                     │
│ ─────────────────────────────────────────────── │
│ {nodeCount} 节点 · v{version}                   │
│ {createdBy 名} · 更新于 {relative time}         │
│                          [hover: 编辑 / 归档]    │
└─────────────────────────────────────────────────┘
```

视觉规则：
- Status badge：published=success / draft=warning / archived=secondary
- nodeCount > 2 表示该 SOP 真有内容（非默认 start+end），无内容时副文案灰字"待编辑"
- 卡片整体 click → `/workflows/[id]` 编辑器
- hover 显示右上角两个 icon button（Edit2 / Archive，不抢 click 区域，stopPropagation）
- 空态：复用现有 EmptyState 组件，CTA 文案改为"用 AI 生成你的第一个 SOP"

### 7.2 新建 SOP wizard（替换旧 dialog）

打开方式：列表页 + 按钮 → wizard Sheet 从右侧滑出（宽 640px）。

**Step 1 · 描述你的流程**

| 字段 | 类型 | 必填 |
|---|---|---|
| name | Input | ✓ |
| description | textarea (rows=4) | ✓ |
| 参考图（可选） | ImageDropzone（复用 `components/organization/image-dropzone.tsx`） | ✗ |
| ☐ 使用团队讨论模式 | Checkbox + 副文案"CEO 与中层 manager agent 会先开会讨论再生成（约 30-60 秒）" | ✗ |

底部：[取消] [下一步：生成 →]（disabled when name/description 为空）

**Step 2 · 生成中**

- **单 agent 模式**：center spinner + "Claude 正在分析你的描述与组织结构…"，整个过程一次 generateObject 调用（约 5-15s），完成自动跳 Step 3
- **团队讨论模式**：左侧时间线，每个 agent 发言完成后追加一行：
  ```
  ✓ CEO Sara 召集会议 · 2s
  ✓ COO Eric 发言："对客户上线流程，我建议先做合规审查，再分配..."  · 8s
  ⠋ CTO Mike 发言中...
  ◯ CEO Sara 综合
  ```
  最终事件 `complete` → 跳 Step 3。失败事件 `error` → 红色 banner + 重试按钮

**Step 3 · 预览生成结果**

- 顶部：name 不可编辑展示
- 中部：React Flow read-only 渲染 generated graph（`fitView`，`nodesDraggable={false}`，`nodesConnectable={false}`），minHeight 320px
- 底部：节点列表概览（每行：节点 type icon + label + assignedAgents 数量），edges 列表（每行：source → target [label]）
- 底部按钮：[返回修改] [入库并打开编辑器 →]（POST /api/sops 含 generated graph）→ 跳 `/workflows/[id]`

### 7.3 编辑器页（`/workflows/[id]`）

布局保持不变（header + 左 palette aside + 中 canvas），但有四处增强：

**7.3.1 节点详情 drawer 替代 inline aside**

原 `sop-editor.tsx` 把节点配置塞在左侧 aside 同一栏（palette 下方），点 palette 与点节点视觉冲突。改为：
- 点击节点 → 右侧 `Sheet` drawer 滑出（宽 480px，复用 organization drawer 模式）
- Drawer 内容：
  - Header：节点 type icon + label + 状态徽章（runtime status if any）
  - Section "基础"：label / type / Gate subtype（仅 gate 节点）
  - Section "上下游"：incoming edges 列表 + outgoing edges 列表（每个可点击 → 切到对应节点 drawer）
  - Section "执行"：assignedAgents 多选 / timeoutSeconds
  - Section "数据契约"：inputSchema / outputSchema（折叠 details）
  - Section "测试此节点"：button + result 区（V0.2 不实现，本轮显示"Coming soon"placeholder badge）
  - Section "删除"：destructive button（start/end 禁用）
- aside 只剩 palette（节省左侧空间）

**7.3.2 边可编辑 label**

边表示"行为"（通知 / 审核 / 发送结果 / approve 等）：
- 自定义 EdgeType `SopEdge` 用 `BaseEdge` + `EdgeLabelRenderer`
- 静态：label 居中显示在边中点，无 label 显示淡灰 "+ 添加" hint（hover 才出现）
- 双击 → inline `Input` 自动 focus，blur/Enter 提交，Esc 取消
- label 持久化到 `SopGraph.edges[].label`（schema 扩展见 §17.3）

**7.3.3 列表与编辑器的回流入口**

编辑器 header 左侧加面包屑 `[← 工作流] / {sop name}`，Workflow icon link 回 `/workflows`。

**7.3.4 保留功能**

- runtime 染色 / undo-redo / 脏态保存 / publish 校验 / DAG 校验 — 全部保留
- 现有 inline 编辑能力（assignedAgents 多选 dropdown、timeoutSeconds、inputSchema、outputSchema、Gate subtype）整体迁移到 drawer，不复制双源

### 7.4 智能生成（AI SOP Generator）

后端：见 api.md §6.5 / §6.6 / §6.7。前端调用：

| 模式 | 请求 | 响应类型 |
|---|---|---|
| 单 agent | POST `/api/sops/generate-from-prompt` body `{name, description, imageDataUrl?}` | JSON `{ data: { graph: SopGraph, warnings?: string[] } }` |
| 团队讨论 | POST `/api/sops/generate-from-prompt/discuss` body 同上 | SSE stream `event: agent_speech` / `event: complete` / `event: error` |

LLM 真实调用走 `aiModel(DEFAULT_AGENT_MODEL)` + AI SDK `generateObject`/`generateText`。

**团队讨论触发约束**：当组织内 manager+CEO 角色 agent < 3 时，前端禁用 checkbox 并提示"组织内可参会 agent 不足 3 个，请先激活更多 manager agent"。

**降阶策略（明示）**：
- 由于 inngest theater meeting function 未实现，团队讨论走单一 SSE generator route，**不需要 meetingId 持久化**——讨论 transcript 仅在 stream 期间存活，最终 graph 入库（不存 transcript 到 DB）。如未来要做"重看会议"，需引入 inngest + theater_meetings 表（W7b 范畴）
- 节点详情 drawer 的"测试此节点"为 Coming soon（需 generateText + skill execution sandbox，本轮不做）

---

## 8. 页面 5：A2A 对话追溯（V0.2，MVP 收集数据）

**路由**：`/messages`
**MVP 仅实现数据写入，页面 V0.2 交付**

### 8.1 Jobs 轮次 1 增强（2026-04-24 新增）

> 来自 `docs/critique/messages.md` P0+P1 清单。目标：把协议语言翻译回人话，让打开页面 3 秒内知道"现在轮到我了"。

**8.1.1 三分区首屏（critique P0 #1）**

顶部以 3 张 StatCard 开场，每张点击进入该分区过滤视图：

```
┌─────────────────┬─────────────────┬─────────────────┐
│ 需我批准 (N)    │ 需我处理 (M)    │ 通知 (K)        │
│ pendingSender   │ pendingReceiver │ recent - 前二   │
│ [激活 accent]   │                  │                  │
└─────────────────┴─────────────────┴─────────────────┘
```

- 默认激活的分区：`pendingSender > 0` → 需我批准；否则 `pendingReceiver > 0` → 需我处理；否则通知
- 每张卡未响应时不加蓝底，但左侧色条（`border-l-4`）以 warning/info/muted 区分语义
- 7 种 type 降级为 Filter 图标旁的 `DropdownMenu` 多选（默认全部），不再横铺

**8.1.2 LifecycleCapsule 生命周期胶囊（critique P0 #2）**

`components/messages/lifecycle-capsule.tsx` 取代原双 badge：

| senderApprovalStatus | receiverActionStatus | receiverActionRequired | 胶囊文案 | variant |
|---|---|---|---|---|
| pending | – | – | 待你批准 / 待 {name} 批准 | warning |
| rejected | – | – | 已取消 | muted |
| approved 或 auto | null | false | 已送达 | success |
| approved 或 auto | pending | true | 待对方处理 / 等你处理 | info |
| approved 或 auto | accepted | true | 已完成 | success |
| approved 或 auto | rejected | true | 对方已拒 | destructive |

- 判定"待你批准/处理"基于 `currentEmployeeId === senderEmployeeId/receiverEmployeeId`
- 胶囊宽度固定小尺寸（`max-w-[140px]`），文案 5–7 字

**8.1.3 未读标记 + SSE 脉冲（critique P0 #3）**

- localStorage `messages:lastSeenAt`（ISO string）存上次离开时间；进页面时对比 `createdAt > lastSeenAt` 标为未读
- 离开时（`beforeunload` + `visibilitychange hidden`）写入当前时间；这样本轮进来看到的"新"标记不会立即消失
- 未读行：`font-medium` + 左侧 `border-l-2 border-primary` + 前置 `size-1.5 rounded-full bg-primary` 圆点
- SSE 新增消息（`useEventStream` 回调）在 load 完成后记录新 id 到 `flashingIds` state，触发 `animate-[messageFlash_2s_ease-out]` 脉冲（yellow/10 → 透明）

**8.1.4 列表切片（critique P1 #5）**

- `visibleCount` state（初始 50），超过 50 条时底部"Load earlier ({剩余} 条)"按钮，点击 +50
- 与 my-agent 消息列表模式统一（复用 rules.md §15.bis 决定的"切片替代 virtuoso"路径）

**8.1.5 批量批准（critique P1 #5）**

- 仅"需我批准"分区下每行左侧加 checkbox
- 选中任意一条时页脚浮出 action bar：[批准选中 N] [驳回选中 N] [取消]
- 串行 `Promise.allSettled` 调用 `/api/a2a/messages/{id}/approve` | `/reject`；toast 汇总成功/失败数
- 完成后 `loadInbox()` 刷新

**8.1.6 ThreadStatusBar（critique P1 #4）**

- `components/messages/thread-status-bar.tsx`：thread 详情顶部（header 下方）一条 accent 条
- 根据最新一条 message 计算 locus：
  - sender=pending → "等 {senderName} 批准 · 已等 {relativeTime}"
  - approved + receiver.pending → "等 {receiverName} 处理"（若 currentEmployeeId === receiverEmployeeId 则"需要你决定"）
  - completed / rejected → "已完成" / "已终止"
- 背景：warning tone（`bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200`）；已完成用 muted

**8.1.7 叙事统一（critique P1 #6）**

messages 页面"需我批准/需我处理"分区的每条消息，改用 `PendingActionCard`（与 my-agent 右栏同一组件），句式：
- outgoing："你的 {agentName} 请你批准 {typeHumanName}：{summary}"
- incoming："{senderEmployeeName} 的 {agentName} 请你 {typeActionVerb}：{summary}"

两个入口现在共用一个组件和句式模板，不再是"两套语言"。

---

## 9. 页面 6：Skills 管理

**路由**：`/skills`

```
┌─────────────────────────────────────────────────────────────────┐
│  Skills                          [+ New Skill]  [Import from Marketplace] │
├─────────────────────────────────────────────────────────────────┤
│  Tab: Company (12) | Personal (4) | Public (38) | All          │
├─────────────────────────────────────────────────────────────────┤
│  ┌─ Skill card ────────────────────────────────────────────┐   │
│  │ ✨ Sales Call Script v2        [Company]  [v2.1]        │   │
│  │ Used by 8 agents · Updated 3d ago                       │   │
│  │ "Proven script for B2B cold outreach..."                │   │
│  │ [View] [Edit] [Assign to Agent]                         │   │
│  └──────────────────────────────────────────────────────────┘   │
│  ...                                                             │
└─────────────────────────────────────────────────────────────────┘
```

- 卡片式网格，2 列（lg: 3 列）
- 过滤：source tab + search
- 详情页：显示 frontmatter + body markdown + version history + 使用 agent 列表

---

## 10. 页面 7：知识库

**路由**：`/knowledge`

Notion 风格的文档列表 + 三层命名空间切换：
- Tab：Company / Department / Project
- 左：目录树
- 中：文档 markdown 预览
- 右：元数据 + 使用这个文档的 agent / 任务

### 10.1 Jobs 轮次 1 增强（2026-04-24 新增）

响应 `docs/critique/knowledge.md` P0+P1 清单 6 条（契约三项硬要求 + markdown 预览 + 搜索 bug + agent 信号）。

**上传通道（契约硬要求 1）** — 新 `components/knowledge/upload-dropzone.tsx`
- 顶部工具栏左侧为拖拽区（`border-dashed`）+ "Browse files" 按钮，右侧保留"Write manually"按钮
- 接受 `.md` / `.txt`；**PDF/DOCX 本轮标"Coming soon"**（显式范围收敛，见 design.md §4.7.1 降阶披露）
- 每文件一行 tile：文件名 / 大小 / `<progress value={percent}>` / X 取消按钮
- **实现**：`XMLHttpRequest` + `xhr.upload.onprogress`（fetch ReadableStream 在 Firefox 2026 仍不支持；XHR 不是降阶，是现实）
- 上传完成立即把服务端返回的 doc 注入 list 顶部（带 `status='pending'`）

**状态 badge（契约硬要求 2）** — 新 `components/knowledge/status-badge.tsx`
- 四态可视：`pending`=灰 Clock "Queued" / `embedding`=琥珀 Loader2 spin "Indexing…" / `ready`=绿 CheckCircle2 "Searchable" / `failed`=红 AlertCircle "Failed"
- 卡片副行："N retrievals · 2h ago"（retrievalCount > 0）或"Not yet retrieved"（=0）

**两阶段反馈（修 critique §3 P0 #3）**
- CreateDoc/EditDoc 保存成功后：dialog 立即关闭 + toast "Created, indexing in background" + 卡片以 `status='pending'` 出现在 list
- `useKnowledgePolling` 扫描 docs 中 `status ∈ {pending, embedding}` 的 id，每 1500ms 调 GET `/api/knowledge/:id`，全部终态后停
- 页面不可见时（`document.visibilityState === 'hidden'`）暂停轮询

**失败重试（契约硬要求 3）**
- `status='failed'` 卡片底部显示 `errorMessage` + "Retry" 按钮（调 POST /api/knowledge/:id/reindex）
- 重试后卡片 status 回到 `pending`，进入轮询

**Markdown 预览（修 critique §4 P1 #4）**
- CreateDoc / EditDoc 的 content 区域改为 shadcn `Tabs`（Edit / Preview）
- Preview 复用 `components/skills/markdown-preview.tsx`（不引 react-markdown）

**搜索 bug 修复（修 critique §2 P1）**
- `SearchResultList.onOpen(id)` 由原 `docs.find(d => d.id === id)` 改为直接 `fetch('/api/knowledge/' + id)` 取全量 doc——跨 ns 搜索结果点击不再静默失败
- Badge `score {score}`（三位小数，无语义）改为 `{pct}% relevant`（Math.round(score*100)）——修 critique §4 P2 score 精度问题

**空态文案诚信化**
- Empty state CTA 从单一"新建文档"升级为**并列双按钮** "Upload files" + "Write manually"；副文案保留 ideation 原话"SOP、产品文档、决策记录……传上来"——现在是真的能"传"了

---

## 11. 页面 8：Settings（管理员）

**路由**：`/settings`

Tab 布局：
- Members（员工管理）
- Departments & Projects
- Roles & Permissions
- Agent Configs（全局默认）
- API Keys
- Audit Log
- Billing & Budgets

---

## 12. 关键组件规格

### 12.1 PendingActionCard（HITL 通用卡片）

```tsx
<PendingActionCard
  type="review" | "approval" | "a2a-send" | "a2a-accept" | "escalation" | "deadlock"
  title={...}
  description={...}
  context={...}  // 上下文信息（任务编号、发起人等）
  aiSuggestion={...}
  actions={[
    { label: "Approve", variant: "primary" },
    { label: "Reject", variant: "destructive" },
  ]}
/>
```

视觉：
- 橙色左边框（4px）
- 浅米色背景
- AI 建议区用 `bg-claude-cream` + `border`
- 按钮组右下角

### 12.2 AgentAvatar（全局使用）

```tsx
<AgentAvatar
  employeeName="Alice Zhang"
  employeeAvatar={...}
  agentName="Claude-Sales-Lead"
  status="active" | "paused" | "draft"
  size="sm" | "md" | "lg"
/>
```

渲染：员工头像 + 右下角小 agent 标识圆点（状态色）

### 12.3 A2AMessageBubble

```tsx
<A2AMessageBubble
  sender={{ employee, agent }}
  receiver={{ employee, agent }}
  type="inform" | "request" | "commit" | ...
  summary={...}
  body={...}
  status={...}
  onApprove={...}
  onReject={...}
/>
```

视觉：
- 不同 type 用不同图标 + 顶部色带
- `inform`: 蓝、`request`: 橙、`commit`: 红
- 右上角状态 badge

### 12.4 HandoffSuggestionDialog（2026-04-25 轮次 4 新增）

> 实现 W7a：approve task 时的下游 SOP 派单提示。详见 ideation §6 "W7 拆分" 漂移条目 + api.md §6.4 后端契约。

**位置**：`web/components/tasks/handoff-suggestion-dialog.tsx`，由 `WorkbenchRightRail` 在 reviewer 点 Approve 时挂载。

**Props**：
```tsx
type Props = {
  taskId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDispatched: () => void;  // handoff 成功后调，调用方接 POST /review approve
  onSkipped: () => void;     // 用户选 "Skip & complete" 或 suggestion=null 时调
  onCancel: () => void;      // Esc / X / 关闭——既不 dispatch 也不 approve
};
```

**渲染状态机**：
```
mount → fetch /api/tasks/:id/handoff-suggestion
   ├─ loading → 显示 dialog 内 spinner（300ms 防闪烁）
   ├─ error → toast + onCancel
   ├─ suggestion: null → useEffect 立即 onSkipped()，dialog 不实际渲染（避免空 modal flash）
   └─ suggestion: { upstream, downstreamNodes } → 渲染 dialog 主内容
```

**主内容（DialogContent，max-w-xl）**：
```
┌──────────────────────────────────────────────┐
│  Next step in workflow                    [X]│
│  Suggest who picks this up next, or just     │
│  complete the task.                          │
├──────────────────────────────────────────────┤
│  ╭──────────────────────────────────────╮   │
│  │ From: {upstream.title}               │   │  ← 上游摘要小卡（bg-muted/40，rounded）
│  │ Output preview: {abbrev 100 chars}   │   │
│  ╰──────────────────────────────────────╯   │
│                                              │
│  → Customer onboarding [serial]              │  ← 节点 header（可重复 N 个）
│    ☑ Alice's agent (Alice Zhang)             │
│    ☑ Bob's agent (Bob Liu)                   │
│                                              │
│  → Compliance review [review_gate]           │
│    ⚠ No agents assigned to this node         │  ← 空 agent 时 amber banner + 引导
│       Configure in SOP editor                │
│                                              │
│  ┌─ Note (optional) ────────────────────┐   │
│  │ Any context for the receiver?        │   │  ← textarea（用 native，未引 shadcn textarea）
│  └──────────────────────────────────────┘   │
├──────────────────────────────────────────────┤
│         [Skip handoff & complete]            │  ← outline，Esc 等价
│             [Send handoff & complete]        │  ← primary，Enter 触发
└──────────────────────────────────────────────┘
```

**视觉规则**：
- 上游摘要卡：`bg-muted/40 rounded-md p-3 text-xs`，title 单行 truncate；output preview 灰字 + 2 行 line-clamp
- 下游节点 header：`text-sm font-medium` + 节点 type badge（小号 outline，颜色按 §7 SOP 节点配色）
- Agent checkbox：原生 `<input type="checkbox">` + tailwind class（避免引入 shadcn checkbox 二次依赖；与 messages bulk select 同款式）
- 节点 assignedAgents 为空时：`bg-amber-50 border-amber-200 text-amber-900` 单行 banner + 链接 "Configure in SOP editor" → `/workflows`
- 全选 default：每节点的 agent 默认全部 checked（用户可去勾）
- Note：`<textarea rows={2} class="resize-none w-full rounded-md border bg-background p-2 text-sm">`
- 主按钮：handoff 进行中 → 替换为"Sending..." + spinner；失败时 toast + 按钮恢复

**键盘**：
- Esc → onCancel（不发 + 不 approve）——与 X 等价
- Enter（focus 在 textarea 外） → 触发"Send handoff & complete"
- "Skip handoff & complete"无键盘快捷（避免误触；用户必须明确点）

**i18n**（messages/zh.json + en.json `handoff` namespace）：
- `handoff.title` / `handoff.subtitle` / `handoff.fromLabel` / `handoff.outputPreview` / `handoff.noteLabel` / `handoff.notePlaceholder` / `handoff.skipButton` / `handoff.sendButton` / `handoff.sending` / `handoff.noAgentsBanner` / `handoff.configureLink` / `handoff.dispatchSuccess` / `handoff.dispatchFailed` / `handoff.partialFailure`

**与 PendingActionCard 的关系**：复用其"agent 提议、人决定"的视觉语言（橙色 accent + 上下文信息），但因 dialog 形态需更大画布（节点列 + 多 agent + note），**不**直接复用 PendingActionCard 组件。

---

## 13. 响应式与可访问性

- **最小支持屏幕**：1280×800（目标企业桌面）
- **MVP 不做移动端**（V0.3 再做 responsive）
- **A11y**：所有交互元素有 ARIA 标签，键盘可操作，颜色对比度 ≥ WCAG AA
- **Dark mode**：MVP 不做（V0.2 再加）

---

## 14. 动画与微交互

| 元素 | 动画 |
|---|---|
| Task flow 边 | 脉冲沿边流动（React Flow `animated: true` + 橙色 stroke） |
| A2A 消息收到 | Inbox badge 从 0 到 +1 的数字翻转（Framer Motion） |
| HITL Pending 变动 | Sidebar 橙色脉冲点（CSS animation） |
| Agent 思考中 | Message bubble 下方 3 点省略跳动 |
| 任务状态变化 | Kanban 卡片滑入/滑出（50ms） |

所有动画优先 CSS，复杂交互用 Framer Motion（已在 shadcn 生态）。

---

## 15. 关键视觉锚点（参考 Paperclip 但带 Claude 温度）

1. **Logo / 品牌**：文字 Logo "E-Commerce-MultiHuman-MultiAgent-OS"（待定品牌名），用 Lora 衬线体，主色橙
2. **首页 marketing**：大字 hero "Every employee gets an AI representative."，背景 Claude 米色 + 橙色 accent
3. **Empty State 插画**：用 Lucide 图标 + 温和文案，不用 emoji
4. **载入态**：shadcn Skeleton，和页面布局一致

---

## 16. 对下一阶段（API）的约束

- 所有实时场景用 SSE（`/api/events/stream`），Dashboard 和 Agent 工作台都订阅
- 所有 HITL 端点统一 response schema：
  ```ts
  { pendingAction: PendingAction | null, aiSuggestion?: AISuggestion }
  ```
- 列表端点支持 `?cursor=...&limit=50` 的游标分页

---

**UI/UX 完成。**
