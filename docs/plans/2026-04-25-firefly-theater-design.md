# Firefly 剧场 — 架构与产品规格（Phase 2b）

> **版本**：v1 · 2026-04-25
> **输入**：`2026-04-25-firefly-theater-ideation.md` + `2026-04-25-firefly-theater-oss-scan.md`
> **读者**：开发 agent / subagent、验证者、外部审阅
> **核心约束**：视觉一流 · 中文 UI · 纯 Web · 素材工程化 · 强复用、弱自研

---

## 1. 架构总览

### 1.1 系统分层

```
┌──────────────────────────────────────────────────────────────────┐
│  Firefly 剧场（/theater）                                         │
│                                                                  │
│  React Shell（三列 + 底栏 UI）                                    │
│    左栏 TaskPanel · 中 Canvas · 右栏 ConversationPanel · 底 DialogueBox│
│                                                                  │
│  ⬍ TheaterBus（EventEmitter ↔ Zustand）                          │
│                                                                  │
│  Phaser Scene（OfficeWorld）                                     │
│    Tilemap · Characters · AnimationManager · Pathfinding · Camera │
│    荧光 OverlaySprite · Cursor Controller · Dialogue Trigger      │
└──────────────────────────────────────────────────────────────────┘
                   ⬍ HTTP / SSE（同源）
┌──────────────────────────────────────────────────────────────────┐
│  主平台 E-Commerce-MultiHuman-MultiAgent-OS                                             │
│                                                                  │
│  剧场专用 API                                                     │
│    /api/theater/bootstrap      → 拉员工+部门+初始化状态           │
│    /api/theater/meeting        → 创建会议 + 启动 Inngest 讨论     │
│    /api/theater/nudge          → CEO 礼貌通知                     │
│    /api/theater/overtime       → Agent 加班申请 HITL              │
│                                                                  │
│  复用主平台现有能力                                                │
│    Employees · Departments · Agents · Tasks · A2A                │
│    Mem0 · AI SDK agent chat · SSE · Inngest · Better Auth · Sonner│
│                                                                  │
│  新增 Inngest 函数                                                │
│    theater.meeting-discussion  → S1 多 agent 讨论流               │
│    theater.overload-detector   → 每分钟扫描过劳 agent             │
│    theater.report-generator    → S1 会议报告 generateObject       │
└──────────────────────────────────────────────────────────────────┘
```

### 1.2 关键设计原则

1. **剧场是主平台的子模块，不是双世界**：同一 Next.js 项目，同源 fetch/SSE，剧场 state 和平台 state 有单向 truth（平台 → 剧场投影）
2. **渲染层严格分离**：Phaser 只画会动的游戏世界（角色/寻路/动画/碰撞），shadcn/ui + React 画静态 UI（面板/对话框/按钮）
3. **单源素材**：所有美术资源走 PixelLab pipeline，首角色定风格后后续全部 style-reference 锁定
4. **所有"触发动作"经过主平台 API**：剧场内的鞭打/召集会议不是本地动画，都 POST 真实 API，让事件通过 SSE 回流到剧场播放——这保证双向贯通的真实性
5. **Fail-safe 路径**：三个 scenario 都支持"离线预录 transcript JSON" 回放，用于现场 demo 网络故障时

---

## 2. 技术栈（契约级，不可降阶）

### 2.1 运行时 + 框架

| 依赖 | 选用版本 | 最新稳定版（WebSearch 验证 2026-04-25） | 选型理由 |
|---|---|---|---|
| Node.js | v24.13.0 | v24.x | 项目既定 |
| Next.js | 16.x | 16.2.4 | 项目既定 |
| React | 19.x | 19.2.14 | 项目既定 |
| TypeScript | 5.6+ | 5.6 | 项目既定 |
| Tailwind CSS | 4.x | 4.2 | 项目既定 |

### 2.2 游戏引擎层

| 依赖 | 选用版本 | 最新 | 选型理由 |
|---|---|---|---|
| **phaser** | ^4.0.0 | 4.0.0（2026-04-10 稳定） | 已装；agent-town 同栈；Render Node 新架构；WebGL 加速 |
| **easystarjs** | ^0.4.4 | 0.4.4 | 2.2k stars，MIT，异步 A*，格子地图标配 |
| **motion** | ^11.x | 11.x | TypeIt 替代品（License 友好）；Typewriter 1.3kb |
| **zustand** | ^5.0.0 | 5.0 | 项目既定；Phaser ↔ React bridge store |

### 2.3 素材 pipeline

| 依赖 | 方式 | 选型理由 |
|---|---|---|
| **PixelLab MCP** | 通过 Claude Code MCP 调用 | 官方 MCP；已配置；session 已加载 |
| PixelLab REST API（备份路径） | `axios`（已装） | CI/自动化脚本若需非 Claude 调用则走 REST + Bearer token |

### 2.4 复用主平台

| 能力 | 模块位置 | 复用方式 |
|---|---|---|
| agent chat | `web/lib/ai/` + `web/app/api/ai/chat/route.ts` | 直接 import，无改动 |
| SSE | `web/lib/events/` | 新增 event types `theater.*`，沿用 publisher/subscriber |
| mem0 | `web/lib/mem0/` | 会议讨论给每个 agent 注入其 mem0 context |
| Inngest | `web/lib/inngest/` | 新增 3 个 function |
| Toast 通知 | sonner | S2 员工端通知走 sonner toast |
| Better Auth | `web/lib/auth.ts` | 剧场路由放到 `(app)` 组内，强制登录；区分 CEO 角色用 `employee.title` 字段 |

---

## 3. 能力-组件映射表 + 复用决策

| 能力（ideation 编号） | 主责组件 | 复用/自研 | 依赖的开源/主平台模块 |
|---|---|---|---|
| W1 三列 UI | `components/theater/Shell.tsx` | 自研（70 行） | shadcn/ui ResizablePanelGroup |
| W2 Phaser 容器 | `components/theater/PhaserGame.tsx` | 自研（50 行） | phaser 4 + dynamic import |
| W3 角色生成 | `scripts/theater/generate-characters.mjs` | 自研脚本（200 行） | PixelLab MCP/REST |
| W4 瓦片/家具生成 | `scripts/theater/generate-tileset.mjs` + `scripts/theater/generate-objects.mjs` | 自研脚本（各 150 行） | PixelLab MCP/REST |
| W5 Tilemap | `components/theater/scene/OfficeScene.ts` `createMap()` | 自研（120 行） | Phaser Tilemap API |
| W6 寻路 | `components/theater/scene/Pathfinder.ts` | 自研适配层（80 行） | **EasyStar.js** |
| W7 动画状态机 | `components/theater/scene/Character.ts` `setState()` | 自研（120 行） | Phaser AnimationManager |
| W8 荧光 | `components/theater/scene/GlowOverlay.ts` | 自研（100 行） | Phaser BlendMode.ADD + Tween |
| W9 对话框 | `components/theater/DialogueBox.tsx` | 自研外壳（120 行） + **motion Typewriter** 打字效果 |
| W10 键盘输入 | `components/theater/scene/InputController.ts` | 自研（60 行） | Phaser InputPlugin |
| W11 鞭子光标 | `components/theater/WhipCursor.tsx` + `useWhipMode()` hook | 自研（50 行） | CSS cursor + React state |
| W12 相机 | 内置 Phaser Camera | 零代码 | — |
| W13 任务面板 | `components/theater/TaskPanel.tsx` | 自研（180 行） | TanStack Query + SSE subscribe |
| W14 会话管理 | `components/theater/ConversationPanel.tsx` | 自研（160 行） | 同上 |
| W15 事件桥 | `lib/theater/bus.ts` + `lib/theater/store.ts` | 自研（80 行） | Phaser EventEmitter + Zustand |
| B1 bootstrap API | `app/api/theater/bootstrap/route.ts` | 自研（80 行） | Drizzle 读 employees/departments |
| B2 meeting API | `app/api/theater/meeting/route.ts` | 自研（100 行） | inngest.send + drizzle insert |
| B3 nudge API | `app/api/theater/nudge/route.ts` | 自研（60 行） | sonner + SSE publish |
| B4 overtime API | `app/api/theater/overtime/route.ts` | 自研（60 行） | drizzle insert HITL item |
| B5 state SSE | 扩展 `lib/events/publisher.ts` | 配置式（20 行） | 现有 SSE basinfra |
| B6 transcript SSE | 同上 | 配置式 | 同上 |
| B7 overload detector | `lib/inngest/functions/theater-overload.ts` | 自研（80 行） | Inngest cron + drizzle query |
| B8 ReportAgent | `lib/theater/report-agent.ts` | 自研（100 行） | AI SDK `generateObject` + zod |

**总自研代码量预估**：≈ 2200 行 + 3 个 generate 脚本；**全部自研均有充分理由**（适配性、样式定制、或主平台胶水）。

---

## 4. 数据模型

### 4.1 复用主平台现有表（不新增 schema）

| 表 | 用途 |
|---|---|
| `employees` | 每行 → 剧场里一个角色 sprite |
| `departments` | 每行 → 剧场里一个房间（+ CEO 办公室 + 会议室 = 房间总数） |
| `agents` | 每行 → 角色的对话/决策能力来源 |
| `tasks` | 任务面板左栏数据源 |
| `a2a_messages` | 会议讨论内容写这里 + 气泡展示 |

### 4.2 新增表（theater 专用，在下次 db:generate 合并）

```typescript
// web/lib/db/schema/theater.ts

export const theaterMeetings = pgTable('theater_meetings', {
  id: text('id').primaryKey().$defaultFn(() => nanoid()),
  tenantId: text('tenant_id').references(() => tenants.id).notNull(),
  topic: text('topic').notNull(),
  initiatedBy: text('initiated_by').references(() => employees.id).notNull(),
  status: text('status', { enum: ['gathering', 'discussing', 'reporting', 'completed'] }).notNull(),
  participantIds: jsonb('participant_ids').$type<string[]>().notNull(),  // employees.id
  reportArtifactId: text('report_artifact_id'),  // 会议报告落成 artifact 的 id
  startedAt: timestamp('started_at').defaultNow(),
  completedAt: timestamp('completed_at'),
});

export const theaterAgentSnapshots = pgTable('theater_agent_snapshots', {
  id: text('id').primaryKey().$defaultFn(() => nanoid()),
  agentId: text('agent_id').references(() => agents.id).notNull(),
  state: text('state', { enum: ['idle', 'working', 'discussing', 'overloaded'] }).notNull(),
  tokenUsageLast10m: integer('token_usage_last_10m').default(0),
  continuousWorkMin: integer('continuous_work_min').default(0),
  snapshotAt: timestamp('snapshot_at').defaultNow(),
});
// 用 Inngest cron 每分钟写一次；theater 前端订阅 SSE theater.agent.state 接收变化

export const theaterNudges = pgTable('theater_nudges', {
  id: text('id').primaryKey().$defaultFn(() => nanoid()),
  fromEmployeeId: text('from_employee_id').references(() => employees.id).notNull(),
  toEmployeeId: text('to_employee_id').references(() => employees.id).notNull(),
  message: text('message').notNull(),  // "老板礼貌地请求你加快进度"
  sentAt: timestamp('sent_at').defaultNow(),
  acknowledgedAt: timestamp('acknowledged_at'),
});

export const theaterOvertimeRequests = pgTable('theater_overtime_requests', {
  id: text('id').primaryKey().$defaultFn(() => nanoid()),
  fromEmployeeId: text('from_employee_id').references(() => employees.id).notNull(),
  reason: text('reason').notNull(),  // "近 7 天完成任务数 Top 1"
  status: text('status', { enum: ['pending', 'approved', 'rejected'] }).notNull(),
  decidedAt: timestamp('decided_at'),
  decidedBy: text('decided_by').references(() => employees.id),
});
```

### 4.3 荧光状态推导规则（不新增字段，实时计算）

给 `theaterAgentSnapshots.state` 字段的逻辑：

```typescript
function deriveAgentState(agentId: string): 'idle' | 'working' | 'discussing' | 'overloaded' {
  const inMeeting = checkInActiveMeeting(agentId);              // theaterMeetings.status='discussing' 且 participantIds 包含
  if (inMeeting) return 'discussing';

  const tokenRate = getTokenUsageLast10Min(agentId);            // a2a_messages 时间窗口统计
  const continuousMin = getContinuousWorkMin(agentId);          // tasks.lastActivityAt 滑窗
  if (tokenRate > 30_000 || continuousMin > 120) return 'overloaded';

  const hasActiveTask = tasks.filter(t => t.assignedTo === agentId && t.status === 'in_progress').length > 0;
  if (hasActiveTask) return 'working';

  return 'idle';
}
```

---

## 5. 素材 pipeline（核心工程化交付）

> **这是本项目工程成败的关键**。角色多、方向多、动画多，手工点击不可行。设计为**纯脚本驱动 + 配置文件 + 产物落盘 + 风格锁定**。

### 5.1 Pipeline 目录结构

```
web/
├── scripts/theater/
│   ├── config.json              # 主配置（角色清单、风格参数）
│   ├── prompts.ts               # 英文 prompt 构造模板（中文注释解释）
│   ├── generate-characters.mjs  # 主脚本：读 config → 调 PixelLab → 落盘
│   ├── generate-animations.mjs  # 角色动画（walk / idle）
│   ├── generate-tilesets.mjs    # 办公室地板、墙 Wang tileset
│   ├── generate-objects.mjs     # 家具、装饰、主题物件
│   └── style-reference.ts       # 基线风格 character_id 存档
├── public/theater/assets/
│   ├── characters/
│   │   ├── ceo/
│   │   │   ├── base.png         # 4 方向 base pose
│   │   │   ├── walk.png         # 4×6 帧 sprite sheet
│   │   │   └── idle.png
│   │   ├── coo/
│   │   └── ... (10 人共 10 文件夹)
│   ├── tilesets/
│   │   ├── floor_default.png
│   │   ├── wall_default.png
│   │   └── dept_{name}_accent.png
│   └── objects/
│       ├── ceo_office_desk.png
│       ├── meeting_table.png
│       ├── tech_dept_servers.png
│       └── ...
└── public/theater/manifest.json  # 脚本执行后生成，前端按此加载
```

### 5.2 Character 配置（config.json 片段）

```json
{
  "style_reference_seed": "TBD-after-first-gen",
  "base_prompt_suffix": "Q-chibi proportions, large head, top-down RPG pixel art, 4-direction sprite, transparent background, 64x64 canvas, crisp outline, flat colors with subtle shading, no dithering. Firefly anthropomorph: humanoid body with tiny translucent wings folded on back, two thin antennae on head, yellow-green glowing abdomen visible at belt.",
  "characters": [
    {
      "id": "ceo",
      "role": "CEO",
      "prompt_specific": "middle-aged man in dark navy business suit with white shirt and small orange pocket square; neatly combed short dark brown hair with silver at temples; confident friendly expression; carries a small golden trophy",
      "department": null,
      "is_player_avatar": true
    },
    {
      "id": "coo",
      "role": "COO · 运营 VP",
      "prompt_specific": "businesswoman with sharp short haircut, grey waistcoat over white blouse, holding a tablet, efficient demeanor",
      "department": "operations"
    },
    /* ... 共 10 个 ... */
    {
      "id": "intern",
      "role": "实习生",
      "prompt_specific": "teenager with a dark blue hoodie and a backpack; antennae are short to represent youth; nervous posture",
      "department": "marketing"
    }
  ],
  "departments": [
    { "id": "operations", "name_zh": "运营部", "room_theme_prompt": "modern operations room with dual monitors showing dashboards, kanban board on the wall, business flowcharts framed on wall" },
    { "id": "product",    "name_zh": "产品部", "room_theme_prompt": "product design room with sketch tables, sticky notes wall, user journey maps, paper prototypes scattered" },
    { "id": "tech",       "name_zh": "技术部", "room_theme_prompt": "engineer workspace with dual monitors, mechanical keyboards, gaming chairs, server rack posters, snack corner" },
    { "id": "marketing",  "name_zh": "营销部", "room_theme_prompt": "creative marketing studio with mood boards, poster walls, photography ring lights, product display shelves" },
    { "id": "service",    "name_zh": "客服部", "room_theme_prompt": "customer service desk with headsets, call screens, satisfaction mood boards, smile training mirrors" },
    { "id": "warehouse",  "name_zh": "仓储部", "room_theme_prompt": "warehouse fulfillment area with cardboard box stacks, packaging station, warehouse shelves, electric forklift" }
  ],
  "fixed_rooms": [
    { "id": "ceo_office", "room_theme_prompt": "executive CEO office with large mahogany desk, leather sofa, trophy case, bookshelf, panoramic window" },
    { "id": "meeting_room", "room_theme_prompt": "formal meeting room with long conference table, 10 chairs, whiteboard, projector screen" }
  ]
}
```

### 5.3 Pipeline 执行协议

```
阶段 A: 风格锁定（一次性，CEO 角色）
  1. generate-characters.mjs --only ceo --free-style
  2. 人工肉眼确认 CEO 风格过关（评委级质量）
  3. 脚本自动把 CEO 的 character_id 写回 config.json.style_reference_seed
  ⚠️ 如果风格不过关，repeat with prompt tweak until acceptable

阶段 B: 批量生产（其余 9 角色）
  4. generate-characters.mjs --all --style-ref=<seed_id>
     每个角色：create_character (4-direction base)
     然后：animate_character (walk) × animate_character (idle)
     结果存 /public/theater/assets/characters/{id}/
     每次调用失败自动重试 3 次，最终失败写到 failed.log 人工处理

阶段 C: 场景瓦片
  5. generate-tilesets.mjs --style-ref=<seed_id>
     生成 floor / wall Wang tileset
     每个部门生成一个"主题色调"变体

阶段 D: 家具与主题物件
  6. generate-objects.mjs --style-ref=<seed_id>
     CEO 办公桌、会议桌、部门主题物件（运营屏幕、技术服务器墙等）
     每个物件 map_object 单独生成，透明背景

阶段 E: 清单生成
  7. 脚本最后输出 public/theater/manifest.json：
     { characters: [{id, sheets: { base, walk, idle }, meta }, ...],
       departments: [{id, tileset, objects, room_bounds}, ...] }
  8. 前端从 manifest.json 加载，不硬编码文件路径
```

### 5.4 风格一致性防线

1. **Seed 锁**：所有角色生成时传入 `style_reference_character_id`，防止风格漂移
2. **Base prompt 固定尾缀**：每次生成 prompt = `[specific] + [base_prompt_suffix]`，后者不可变
3. **人工 QA gate**：首角色和首 tileset 产出后，强制人工确认才能批量跑
4. **版本标记**：manifest.json 每次脚本运行自动写 `{ version, generatedAt, promptHash }`；前端缓存 key 基于 version

### 5.5 PixelLab API 使用规范（v3 修订）

| 场景 | 工具 | 关键参数 |
|---|---|---|
| 单角色 base | `create_character` | `description`, `size: 64`, `n_directions: 4`, `view: "high top-down"` |
| 角色动画 | `animate_character` | `character_id`, `action: walk/idle`, `n_frames: 6`, `n_directions: 4` |
| **房间背景图（v3）** | `create_map_object` | `width/height` 按房间游戏世界尺寸（一般 160-320×128-256），描述"complete office room interior with floor walls and built-in decor"，`view: "high top-down"`，**prompt 禁写"top-down view"** |
| **走廊地板纹理（v3）** | `create_map_object` | `256×256`，描述"seamlessly tileable corridor floor texture"，作为 Phaser tileSprite 源 |
| Hero 家具 | `create_map_object` | `width/height` 实际家具尺寸，`view: "high top-down"`，**prompt 不能含"top-down view"**（用 view 参数代替，避免视角混乱） |

❌ **v2 用 `create_topdown_tileset` 拼地板/墙/走廊的方案已废弃**——产生明显网格平铺感，不适合"像素游戏级办公室"

**预估用量**：10 角色 × (1 base + 2 anim) + 6 部门 tilesets + 2 fixed tilesets + ~30 主题 objects ≈ **80 次调用**，成本 **< $2**。

---

## 6. 三列 UI 布局详细规格

见 `*-ui.md`（Phase 3）。本文档只定义**主框架**：

```tsx
// web/app/(app)/theater/page.tsx (简化示意)
<TheaterShell>
  <LeftPanel>      <TaskPanel /></LeftPanel>
  <Center>         <PhaserGame /></Center>
  <RightPanel>     <ConversationPanel /></RightPanel>
  <BottomOverlay>  <DialogueBox /></BottomOverlay>
  <WhipCursor />
  <ScenarioTriggers />  {/* 悬浮按钮：手动开会/完成鞭打等演示控制 */}
</TheaterShell>
```

- 左右栏可折叠（shadcn ResizablePanel）
- Shell 强制全屏（`window.requestFullscreen()` button in header）

---

## 7. 三个 Scenario 详细流程

### 7.1 S1: CEO 主持会议

```
[CEO 角色走到会议室 tile 触发区]
   ↓ Phaser emit: meeting:approach-conference-room
[TheaterBus → TopicInputModal.open()]
   ↓ 用户输入 "讨论 Q2 SEO 策略" → 提交
[POST /api/theater/meeting { topic, tenantId }]
   ↓ 服务端：
     a) 创建 theater_meetings 行（status='gathering'）
     b) Agent selection：根据 topic 关键词 + employees 部门匹配 → 选 3-6 个参与者
     c) inngest.send('theater.meeting-start', {meetingId, participantIds, topic})
     d) return 200 + SSE 事件 'theater.meeting.gathering'
   ↓ 剧场收到 SSE：
[OfficeScene.on('theater.meeting.gathering')]
   ↓ 为每个参与者：pathfinder.findPath(from=工位, to=会议椅 i) → 寻路动画
   ↓ 到达后：character.setState('discussing')（腰腹荧光开始脉冲）
[Inngest job 'theater.meeting-discussion' 执行]
   ↓ 6 轮讨论：
     Round 1: 每人说初始立场（AI SDK streamText → 每 token 通过 SSE publish）
     Round 2-N: 交锋，每 agent 用自己 prompt + mem0 + 前文 context
     每条消息 insert a2a_messages；publish SSE 'theater.meeting.transcript'
   ↓ 前端：
[ConversationPanel 会议面板]
   ↓ 接收 transcript → 打字机效果流式追加
[OfficeScene]
   ↓ 接收同事件 → 当前说话人头顶冒气泡
[讨论结束 → inline runner / inngest.send('theater.meeting-report')]
[report-generator job]
   ↓ reportAgent.generateObject({ schema: ReportSchema, discussion: [...] })
   ↓ insert theater_meetings.report_artifact_id (= JSON.stringify(report))
   ↓ publish 'theater.meeting.completed' { meetingId, report }   // iter v4.10:推完整 report 对象,不只 id
   ↓ 前端 SSE 收到 → store.completeMeeting(report) → currentMeeting.status='completed' + currentMeeting.report=ReportData
   ↓ ConversationPanel 同一卡片切到 MeetingReportContent(摘要/决议/行动项/分歧),非新增节点
   ↓ MeetingTranscriptBar 切"会议结束·报告已生成"提示 + 收起按钮
   ↓ 参与者：character.setState('idle') → 各自寻路回工位
```

**iter v4.10 实施附加**:
- 新增 `web/lib/theater/report-schema.ts` 共用文件:把 `ReportSchema` + `ReportData` 类型从 server-only 的 `meeting-runner.ts` 提取出来,让客户端 store / bus / SSE 都能 import(避免 server-only 跨边界问题)
- `theater_meetings.report_artifact_id` DB 字段实际存的是 `JSON.stringify(report)` —— 字段名误导,**本次 iter 不重命名**(避免 migration 风险),后续独立 iter 处理

### 7.2 S2: CEO 鞭打加速

```
[CEO 登录检测 → document.body.classList.add('whip-mode')]
[CEO 光标变鞭子（CSS cursor: url(/theater/whip.png)）]
   ↓ CEO 点击某员工 sprite：
[OfficeScene.on('pointerdown', onEmployeeSprite)]
   ↓ TheaterBus emit: nudge:request { targetEmployeeId }
[POST /api/theater/nudge { toEmployeeId, message }]
   ↓ 服务端：
     a) insert theater_nudges
     b) 通过 SSE 推给目标员工 browser（同主平台通知管道）
     c) publish 'theater.nudge.sent' 回剧场
   ↓ 剧场收到：
[OfficeScene]
   ↓ 目标角色 body.timeScale = 1.5，3 秒后恢复
   ↓ 头顶冒橙色感叹号 icon（3 秒后消失）
[目标员工浏览器]
   ↓ sonner toast 显示 "老板礼貌地请求你加快进度"
```

### 7.3 S3: Agent 主动要加班

```
[Inngest cron 'theater.overload-detector' 每分钟跑]
   ↓ 扫描所有 employees 的近 7 天任务完成量
   ↓ 找出 Top 1（且超过均值 2 倍）的员工
[若命中且 24 小时内未触发过]
   ↓ insert theater_overtime_requests (status='pending')
   ↓ publish 'theater.overtime.walking' { fromEmployeeId }
[剧场收到]
   ↓ OfficeScene: 该角色寻路到 CEO 办公室
   ↓ 到达后冒对话气泡 "我完成了最多任务，我想要加班费"
[CEO 走过去按 E 对话]
   ↓ DialogueBox 展开
   ↓ 显示 [批准 / 驳回] 按钮
   ↓ CEO 选择 → POST /api/theater/overtime/{id}/decide
   ↓ update theater_overtime_requests.status
   ↓ SSE publish → 剧场显示结果动画（批准喷彩带 / 驳回低头）
   ↓ 员工端 sonner toast 通知结果
```

---

## 8. 双向桥协议（B5/B6 SSE 事件类型）

剧场订阅 SSE channel `theater:{tenantId}`，以下事件类型：

| 事件 type | payload | 触发者 |
|---|---|---|
| `theater.agent.state` | `{agentId, state, timestamp}` | overload-detector cron / task status change |
| `theater.meeting.gathering` | `{meetingId, participantIds, topic}` | POST meeting API |
| `theater.meeting.transcript` | `{meetingId, round, speakerAgentId, messageChunk}` | meeting-discussion inngest job |
| `theater.meeting.completed` | `{meetingId, reportArtifactId}` | report-generator job |
| `theater.nudge.sent` | `{nudgeId, toEmployeeId}` | POST nudge API |
| `theater.overtime.walking` | `{requestId, fromEmployeeId}` | overload-detector cron |
| `theater.overtime.decided` | `{requestId, decision}` | POST overtime decide API |

---

## 9. 安全 / 权限

- `/theater` 路由放在 `(app)` group：强制登录（proxy.ts 已处理）
- 剧场只读当前 session 用户的租户数据（tenantId 从 session 取，不从 URL 参数取）
- CEO 鞭打功能权限检查：`session.user.employee.title` 匹配 CEO 或 owner 角色；否则 whip-mode 不激活
- 所有剧场 API 路由都经过 `requireSession` + `tenantGuard`

---

## 10. 部署策略

| 维度 | 方案 |
|---|---|
| 平台 | Vercel（主平台既定） |
| 部署触发 | 合并到 main 自动部署 |
| 环境变量 | `PIXELLAB_API_KEY` 只在 CI 生成素材时用（本地和生成脚本用）；生产环境**不**需要（素材已预生成入 public/） |
| 静态素材 | public/theater/ 由 Next.js 静态托管 + Vercel Edge CDN |
| 数据库迁移 | `pnpm db:generate && pnpm db:migrate` 在 deployment preview 环境 |
| 回滚 | Vercel preview deployment ：任何 PR 都有独立 URL，合并前可验证 |

---

## 10.6 设计漂移记录（2026-04-25 iterate v3 — 视觉重制）

**v2 失败原因复盘**：v2 用 Wang tileset 16×16 自动平铺地板/墙/走廊，叠 hero family object —— 实际效果**像色块拼接的网格画布**，与"Steam 高分像素游戏"标准差距巨大。
具体反模式：
- 网格平铺产生明显格子感
- 房间外部"走廊"tileset 生成出儿童涂鸦
- 视角不统一（圆桌垂直俯视，其他斜俯视）
- 所有墙/家具无 Phaser physics body（角色穿墙穿桌）

**v3 重构策略（架构不变）**：
| 维度 | v2 | v3 |
|---|---|---|
| 房间地板/墙/装饰 | 8 floor tilesets + 1 wall tileset Wang 平铺 | **每个房间一张完整背景图（含地板+墙+内置装饰一体烘焙）** |
| 房间外部 | 1 hallway Wang tileset 平铺 | **1 张走廊地板纹理图，Phaser tileSprite 平铺**（无网格痕迹） |
| 物理 | 仅墙体逻辑标 TILE_WALL，无实际 body | **每面墙边缘 + 每件家具均加 Arcade Physics static body**，加入 obstacles group，与 player collide |
| PixelLab 视角 | view 参数没强制 + prompt 写"top-down view" 导致视角分裂 | **view 参数全部 `high top-down`，prompt 禁写"top-down view"**，全场景统一斜俯视 |
| Hero 家具 | 8 件已生成 | 8 件保留，**仅重生 round_conference_table**（v2 是垂直俯视，需统一斜俯视） |

## 10.7 v3 自审清单（生成完任何资产后必须过）

- [ ] **视角一致性**：所有 PixelLab 资产 view 参数 = `high top-down`，prompt 禁含 "top-down view"
- [ ] **整体感**：房间是一张完整背景，不是色块 + 家具贴图拼装
- [ ] **物理覆盖**：每面墙、每件家具都有 collision body，角色实际跑一下不能穿过
- [ ] **风格统一**：所有素材同 PixelLab style 套路（Stardew Valley/Eastward indie pixel art 关键词）

## 11. 自研理由汇总（红线 5 强制检查）

原 §5 计划 16 tilesets（floor + wall × 8 房间），实际收敛为：

| 项 | 原计划 | 实际 | 漂移原因 |
|---|---|---|---|
| 房间 floor tileset | 8 个 | 8 个 ✓ | 不变 |
| 房间 wall tileset | 8 个（各部门主题色墙） | **1 个通用暖米黄墙** | 视觉一致性 + 节省 PixelLab 成本；部门差异由 floor + 主题家具表达，墙体保持办公楼统一感 |
| 房间外背景 | 未在原设计 | **新增 1 个 hallway floor tileset** | 用户反馈"色块外背景破坏沉浸感"；新增让全图都是真实办公楼俯瞰图 |
| 主题家具 | 36 件 | 当前阶段 8 件（每房间 1 件主家具） + 后续可补 | 评委演示阶段优先单房间一件标志性家具，更多装饰为 P1 |

## 11. 自研理由汇总（红线 5 强制检查）

| 自研项 | 原因 |
|---|---|
| 剧场 Shell + 面板（W1/W13/W14） | UI 层高度定制，无"剧场 UI 模板"库 |
| Phaser 场景代码（W5-W8,W10） | 项目独有的办公室玩法，游戏引擎本身够用 |
| Dialogue Box 外壳（W9） | 业界无"8bit 对话框" React 包；motion 提供打字效果已被复用 |
| TheaterBus + store（W15） | 已采用 Phaser EventEmitter + Zustand 标准组合，只是项目胶水代码 |
| 剧场 API routes（B1-B4） | 项目业务逻辑无法复用 |
| ReportAgent（B8） | 复用 AI SDK；仅 100 行 prompt + schema 胶水 |

无任何自研超过 200 行；所有自研均为"复用 + 胶水层"。

---

## 12. 不做（边界重申）

同 ideation.md §5，本文档不重复列。**新增一条**：
- ❌ 不在 Phaser 内写任何直接操纵 React state 的代码；所有交互走 TheaterBus

---

## 13. 验证钩子（Phase 7 用）

1. `/theater` 能在 3 秒内打开到可交互（Performance API `navigationStart` 到 `firstInput`）
2. 10 个角色、8 个房间渲染完整（manifest.json 的 characters/departments 字段非空）
3. WASD 可移动 CEO 角色，碰桌子会停
4. 按 E 对话正常弹出 DialogueBox
5. CEO 会议 scenario 可完整跑通（模拟运行 10 次通过率 ≥ 90%）
6. 鞭打 scenario 产生真实 theater_nudges 行 + 目标员工 toast 通知
7. 过劳 cron 手动触发 → 剧场显示走向 CEO 办公室动画
8. `/theater` FPS ≥ 50（30 角色同场的场景下用 Chrome DevTools Performance 面板）

---

## 14. 里程碑计划（抽象，具体见 plan.md）

| # | 里程碑 | 产物 | 验收门 |
|---|---|---|---|
| M0 | 素材 pipeline 搭建 + 首角色风格锁 | scripts/ + CEO sheet | 人工 QA 批准 |
| M1 | 剩余 9 角色 + 6 部门 tileset + 家具 | 全部 sprite 和 tileset | manifest.json 完整 |
| M2 | 剧场 Shell + Phaser 容器 + 静态办公室地图 | Shell 三列 + CEO 角色站在地图中 | 页面能开、WASD 能走 |
| M3 | 角色系统 + 寻路 + 动画状态机 | 可触发多角色寻路 | 多角色同时移动不重叠 |
| M4 | 荧光系统 + 数据订阅 | 角色状态实时变色 | 改后端状态，前端 < 2 秒响应 |
| M5 | 对话系统（W9 + W11） | DialogueBox + 鞭子光标 | S2 完整跑通 |
| M6 | 任务/会话面板（W13/W14） | 左右栏真数据 | 能看到真实任务状态变化 |
| M7 | S1 会议全流程 | bootstrap/meeting API + 前端集成 | 6 轮讨论生成报告 artifact |
| M8 | S3 过劳检测全流程 | overtime API + cron | 手动触发可完整跑通 |
| M9 | Polish + Fail-safe 路径 + 验证 | 预录 transcript 回放、性能优化 | Phase 7 验证 8 项全通过 |

---

**Phase 2 产品规格完成**。下一阶段：`autodev-ui` 生成 UI 详细规范。
