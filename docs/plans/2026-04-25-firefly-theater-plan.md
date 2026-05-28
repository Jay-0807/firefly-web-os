# Firefly 剧场 — 实施计划（Phase 5）

> **版本**：v1 · 2026-04-25
> **执行风格**：subagent-driven（每个 Task 由独立 subagent 执行 + 双层 GAN 审查）
> **依赖文档**：ideation / design / ui / api / oss-scan
> **状态字段**：`status: pending | in_progress | code_review_pending | done`
> **执行顺序**：严格按 Milestone 顺序；同 milestone 内 task 可并行执行

---

## plan_review_history

```yaml
# 由 Plan GAN（autodev-review --target plan）填充
reviews: []
final_verdict: null
```

---

## 0. 总目标

在主平台 E-Commerce-MultiHuman-MultiAgent-OS 内交付名为「萤火虫剧场」的 demo 子模块（路由 `/theater`）。视觉质感对齐 Stardew Valley / CrossCode 等 Steam 像素游戏，全部素材通过 PixelLab 工程化 pipeline 生成，剧场内行为通过双向桥真实对接平台 API/SSE。

---

## 1. 关键依赖版本（红线 4 验证）

| 包 | 选用版本 | 验证来源 |
|---|---|---|
| phaser | ^4.0.0 | npm 查询 + WebSearch 2026-04-25 |
| easystarjs | ^0.4.4 | npm latest |
| motion | ^11.x | npm latest |
| zustand | ^5.0.0 | 主项目已装 |
| @ai-sdk/anthropic | ^3.0.0 | 主项目已装 |
| inngest | ^3.30.0 | 主项目已装 |
| sonner | ^1.7.0 | 主项目已装 |

---

## 2. 里程碑总览

| # | 名称 | 任务数 | 估时（subagent 并行） |
|---|---|---|---|
| M0 | 素材 pipeline 与首角色风格锁 | 5 | 4 小时 |
| M1 | 全量素材生产 | 4 | 3 小时（并行调 PixelLab） |
| M2 | Shell + Phaser 容器 + 静态地图 | 5 | 4 小时 |
| M3 | 角色系统 + 寻路 + 动画状态 | 5 | 5 小时 |
| M4 | 荧光系统 + 实时数据订阅 | 4 | 3 小时 |
| M5 | 对话系统 + 鞭子光标 | 4 | 4 小时 |
| M6 | 任务 / 会话面板 | 3 | 3 小时 |
| M7 | S1 会议全流程 | 6 | 6 小时 |
| M8 | S3 过劳检测全流程 | 4 | 3 小时 |
| M9 | Polish + Fail-safe + 验证 | 5 | 4 小时 |

---

## M0 — 素材 pipeline 与首角色风格锁

> 目标：搭建可复现的素材生产流水线，把 CEO 角色作为风格基线产出，得到全员可对齐的 style_reference_seed。

### M0-T1: 创建素材 pipeline 脚手架

- 路径：`web/scripts/theater/`
- 文件清单：
  - `config.json`（10 角色 + 6 部门 + 2 固定房间的完整描述）
  - `prompts.ts`（英文 prompt 模板生成器）
  - `pixellab-client.ts`（封装 MCP 不可用时走 REST 的双路径调用）
  - `generate-characters.mjs`（主脚本骨架）
  - `manifest-builder.ts`（汇总产物路径写 manifest.json）
- acceptance_criteria:
  - [ ] config.json 含 10 角色 + 6 部门 + 2 固定房间，字段对齐 design.md §5.2
  - [ ] prompts.ts 暴露 `buildCharacterPrompt(characterConfig)` 函数，返回包含 `base_prompt_suffix` 尾缀的英文字符串
  - [ ] pixellab-client.ts 优先调 MCP，失败时 fallback 到 REST + Bearer token（从 `~/.claude.json` 读取）
  - [ ] `pnpm typecheck` 0 error
- status: pending

### M0-T2: CEO 角色 free-style 生成（风格锁基线）

- 路径：`web/scripts/theater/`
- 操作：调用 PixelLab `create_character` 工具，prompt 来自 prompts.ts 的 CEO 配置，4 方向 + 透明背景 + 64×64
- 落盘：`web/public/theater/assets/characters/ceo/base.png` + 元数据 JSON
- acceptance_criteria:
  - [ ] base.png 文件存在且尺寸正确（256×64 = 4 方向 × 64px 宽）
  - [ ] character_id 写入 `config.json.style_reference_seed`
  - [ ] 元数据 JSON 含 `{character_id, prompt, generatedAt, version: 1}`
  - [ ] 人工肉眼 QA：可识别为西装 CEO + 萤火虫特征（触角 + 翅膀 + 腹部发光位置）。**此 task 视觉 GAN 必跑**
- status: pending

### M0-T3: CEO 行走动画生成

- 路径：同上
- 操作：调用 PixelLab `animate_character`，action='walk'，n_frames=6
- 落盘：`ceo/walk.png`（384×64 = 6帧 × 4方向）
- acceptance_criteria:
  - [ ] walk.png 尺寸正确
  - [ ] Phaser `load.spritesheet({ frameWidth: 16/64, frameHeight: 32/64 })` 能正确切片（脚本里写测试）
  - [ ] 4 方向走路动画头朝向正确
- status: pending

### M0-T4: CEO idle 动画生成

- 同 T3，但 action='idle', n_frames=6
- 落盘：`ceo/idle.png`
- acceptance_criteria:
  - [ ] idle.png 文件存在且尺寸正确
  - [ ] 角色保持站姿，仅触角 / 翅膀 / 荧光有微动
- status: pending

### M0-T5: 素材 manifest 初版

- 路径：`web/public/theater/manifest.json`
- 内容：仅 ceo 一个角色的完整记录
- acceptance_criteria:
  - [ ] manifest.json schema 包含 `version`, `generatedAt`, `style_reference_seed`, `characters[]`, `departments[]`, `objects[]`
  - [ ] 前端可 `fetch('/theater/manifest.json')` 拿到 JSON
- status: pending

---

## M1 — 全量素材生产

> 目标：基于 M0 锁定的 style_reference_seed，批量生产剩余 9 角色 + 8 房间 tileset + 30+ 主题家具。

### M1-T1: 9 个非 CEO 角色 + 动画

- 操作：脚本循环调 `create_character`（传 style_reference_seed）+ `animate_character × 2`
- 落盘：`characters/{coo,ops,pm,designer,cto,engineer,marketer,service,warehouse,intern}/{base,walk,idle}.png`
- acceptance_criteria:
  - [ ] 9 个角色目录全部生成完整三件套（base / walk / idle）
  - [ ] 风格肉眼检查：所有角色与 CEO 同源（轮廓粗细、配色基调、发光位置一致）
  - [ ] manifest.json 更新含 10 个角色完整条目
  - [ ] 失败重试 ≤ 3 次后写 `failed.log`，不阻塞主流程
- status: pending

### M1-T2: 6 部门 + 2 固定房间 tileset

- 操作：调 `create_topdown_tileset` Wang tileset，每个部门主题色调一个变体
- 落盘：`tilesets/{operations,product,tech,marketing,service,warehouse,ceo_office,meeting_room}_floor.png` + `_wall.png`
- acceptance_criteria:
  - [ ] 8 套 tileset 文件齐全（floor + wall × 8 = 16 PNG）
  - [ ] Wang tileset 邻接关系正确（脚本里跑 corner-match 验证）
  - [ ] manifest.departments[i].tileset 字段正确填充
- status: pending

### M1-T3: 主题家具与装饰

- 操作：调 `create_map_object`，每个部门 5+ 主题物件
- 落盘：`objects/{department}_{name}.png`（如 `tech_serverrack.png`、`warehouse_cardboardstack.png`）
- acceptance_criteria:
  - [ ] 至少 30 个独立物件 PNG
  - [ ] 透明背景（脚本验证 alpha channel 存在）
  - [ ] 每个部门至少 3 个独家物件，每个固定房间至少 5 个独家物件
  - [ ] manifest.departments[i].objects[] 字段填充
- status: pending

### M1-T4: 鞭子光标素材

- 操作：调 `create_map_object`，prompt 描述像素风鞭子（idle + active 两态）
- 落盘：`cursors/whip-idle.png`, `cursors/whip-active.png`（32×32）
- acceptance_criteria:
  - [ ] 两个 PNG 存在且 32×32
  - [ ] active 状态相对 idle 有明显抬起姿态变化
- status: pending

---

## M2 — Shell + Phaser 容器 + 静态地图

> 目标：剧场页面骨架可访问，用 manifest 渲染出静态办公室全图（CEO 站在地图中央但不能动）。

### M2-T1: 路由 + 强制登录

- 文件：`web/app/(app)/theater/page.tsx`、`web/app/(app)/theater/layout.tsx`
- acceptance_criteria:
  - [ ] 未登录访问 `/theater` 被 proxy.ts 重定向到 `/login?next=/theater`
  - [ ] 已登录访问返回 200
- status: pending

### M2-T2: Theater Shell 三列布局

- 文件：`web/components/theater/Shell.tsx`、`web/app/theater/theater.css`（design tokens）
- acceptance_criteria:
  - [ ] 三列布局正确（左 260 / 中自适应 / 右 320）
  - [ ] 左右栏可折叠到 52px 图标条
  - [ ] 全屏按钮调用 `requestFullscreen()`
  - [ ] 屏宽 < 960 显示"请用更大屏幕"提示
  - [ ] 中文文案使用 next-intl key（不硬编码）
- status: pending

### M2-T3: PhaserGame 容器

- 文件：`web/components/theater/PhaserGame.tsx`、`web/components/theater/scene/OfficeWorldScene.ts`
- 内容：dynamic import + `pixelArt: true` + `roundPixels: true` + Arcade Physics + camera
- acceptance_criteria:
  - [ ] SSR 不报错（Phaser 仅在 client 加载）
  - [ ] 卸载组件时 game.destroy(true) 调用
  - [ ] 控制台无 error 日志
- status: pending

### M2-T4: TheaterBus + Zustand store

- 文件：`web/lib/theater/bus.ts`、`web/lib/theater/store.ts`
- acceptance_criteria:
  - [ ] EventEmitter 单例可被 Phaser scene 和 React 组件共同访问
  - [ ] Zustand store 字段：`agents, tasks, conversations, currentMeeting, dialogueOpen, dialoguePartner, whipMode, isCEO`
  - [ ] Phaser emit 事件 → store 自动更新（适配器代码）
- status: pending

### M2-T5: 静态地图渲染（房间布局）

- 文件：`web/components/theater/scene/MapBuilder.ts`
- 内容：从 manifest.json 读取 8 房间布局，用 Tilemap API 拼接 Wang tileset
- 房间布局（示意）：

```
┌─────────────────────────────────────────────────────────────┐
│  CEO 办公室                                  会议室           │
├──────────────────────────┬──────────────────────────────────┤
│  运营部     │   产品部    │     技术部                        │
├──────────────────────────┼──────────────────────────────────┤
│  营销部     │   客服部    │     仓储部                        │
└─────────────────────────────────────────────────────────────┘
```

- acceptance_criteria:
  - [ ] 8 个房间正确渲染（无瓦片错位）
  - [ ] 每个房间内可见对应主题家具
  - [ ] CEO 角色出现在 CEO 办公室中央 + 静止 idle-down
  - [ ] 浏览器 hit /theater 后 < 3s 完成首屏（Performance API 验证）
- status: pending

---

## M3 — 角色系统 + 寻路 + 动画状态

### M3-T1: Character class 抽象

- 文件：`web/components/theater/scene/Character.ts`
- 接口：`new Character(scene, employeeData, characterSpriteId)`，方法 `setState()`、`walkTo(tileX, tileY)`、`face(direction)`
- acceptance_criteria:
  - [ ] 4 方向 walk + idle 动画状态机正确（LimeZu 帧顺序 right/up/left/down 对齐——但 PixelLab 默认是 down/left/right/up，需在加载时重排或 prompt 控制）
  - [ ] body collision shape = 10×8 偏底部
  - [ ] setState() 正确触发动画切换
- status: pending

### M3-T2: 多角色实例化

- 文件：`OfficeWorldScene.ts` `create()` 添加循环
- 操作：bootstrap API 拉 employees → 每个员工实例化一个 Character，定位到对应部门工位
- acceptance_criteria:
  - [ ] 10 个角色全部出现在地图上对应部门
  - [ ] 角色间不重叠（工位坐标分散）
  - [ ] 30 角色同时存在 FPS ≥ 50（Chrome DevTools Performance）
- status: pending

### M3-T3: WASD 玩家控制器

- 文件：`web/components/theater/scene/InputController.ts`
- 内容：仅控制 viewer.employee 对应的角色（CEO 视角下就是 CEO 萤火虫）
- acceptance_criteria:
  - [ ] WASD 移动正常，对角线归一化
  - [ ] 移动时 walk 动画 + 方向切换正确
  - [ ] 撞墙/桌停止移动
  - [ ] 对话中冻结移动
- status: pending

### M3-T4: EasyStar 寻路适配层

- 文件：`web/components/theater/scene/Pathfinder.ts`
- 内容：从 tilemap 派生可行走 grid → 提供 `findPath(from, to, callback)`
- acceptance_criteria:
  - [ ] NPC.walkTo() 调用后角色按 A* 路径移动
  - [ ] 多个 NPC 同时寻路不卡顿（< 50ms 计算单条）
  - [ ] 撞到障碍物可重新寻路（动态重路径）
- status: pending

### M3-T5: 视觉 GAN 第一次

- 操作：截图 / 录制 30 角色同场 + 玩家走动 + NPC 寻路
- acceptance_criteria:
  - [ ] 由 autodev-review --target ui 审查 → PASS
  - [ ] 修复任何 P0 视觉问题（角色错位、动画卡顿、Y-sort 错乱）
- status: pending

---

## M4 — 荧光系统 + 实时数据订阅

### M4-T1: GlowOverlay 渲染层

- 文件：`web/components/theater/scene/GlowOverlay.ts`
- 内容：每个 Character 增加 16×8 的 overlay sprite，BlendMode.ADD，腰腹位置
- acceptance_criteria:
  - [ ] 4 个状态颜色正确（idle 透明 / working 金黄 / discussing 萤火绿脉冲 / overloaded 红）
  - [ ] discussing 状态 1Hz 脉冲流畅
  - [ ] 切状态平滑过渡（不闪跳）
- status: pending

### M4-T2: SSE 订阅集成

- 文件：`web/lib/theater/sse-client.ts`
- 内容：单例 EventSource 连 `/api/theater/stream`，分发到 TheaterBus
- acceptance_criteria:
  - [ ] 断线 5 秒内自动重连
  - [ ] 收到 `theater.agent.state` 事件后 store 更新
  - [ ] store 更新触发 Phaser scene Character.setState
- status: pending

### M4-T3: Bootstrap API 实现

- 文件：`web/app/api/theater/bootstrap/route.ts`
- 内容：返回 BootstrapResponse 类型完整数据
- acceptance_criteria:
  - [ ] 响应字段完整（参 api.md §2）
  - [ ] tenantGuard 生效，不能跨租户
  - [ ] Drizzle 查询 4 并行 `Promise.all`
- status: pending

### M4-T4: Overload Detector cron

- 文件：`web/lib/inngest/functions/theater-overload.ts`
- 内容：每分钟跑，写 theater_agent_snapshots + publish state SSE
- acceptance_criteria:
  - [ ] Inngest Dev Server 看到 cron schedule 注册
  - [ ] 手动 trigger 一次成功 publish 至少 10 个 state 事件
  - [ ] state 计算逻辑符合 design.md §4.3
- status: pending

---

## M5 — 对话系统 + 鞭子光标

### M5-T1: DialogueBox 组件

- 文件：`web/components/theater/DialogueBox.tsx`
- 内容：底部 120px overlay + motion Typewriter 打字 + avatar + 翻页指示
- acceptance_criteria:
  - [ ] 显示/隐藏动画 200ms
  - [ ] 打字速度 30 字/秒
  - [ ] 空格跳过打字
  - [ ] ESC 关闭
  - [ ] 中文/英文混合渲染正常
- status: pending

### M5-T2: 玩家靠近触发

- 文件：`OfficeWorldScene.ts` 加 proximity check
- 内容：每帧检测玩家与所有 NPC 距离，< 24px 显示 "按 E 对话" 提示
- acceptance_criteria:
  - [ ] 走近 NPC 浮现提示标签
  - [ ] 按 E 触发 store.dialogueOpen=true + dialoguePartner 设置
  - [ ] React DialogueBox 接收 store 变化弹出
- status: pending

### M5-T3: Dialogue 后端调用

- 内容：DialogueBox 内嵌一个简化的 chat：CEO 发一句，agent 流式返回一句
- 复用：`web/lib/ai/` 现有 agent chat
- acceptance_criteria:
  - [ ] CEO 输入文字 → 调 agent chat → SSE 流式返回 → DialogueBox 显示
  - [ ] 对话保存到 a2a_messages 表（threadId 命名 `dialogue-{ceo}-{partner}`）
  - [ ] 每段对话出现在右栏会话管理
- status: pending

### M5-T4: 鞭子光标 + Nudge API

- 文件：`web/components/theater/WhipCursor.tsx`、`web/app/api/theater/nudge/route.ts`
- acceptance_criteria:
  - [ ] CEO 登录时光标变鞭子（CSS cursor: url）
  - [ ] hover 员工 sprite 时换 active 状态
  - [ ] 点击触发 POST /api/theater/nudge
  - [ ] 目标员工浏览器 1 秒内收到 sonner toast "老板礼貌地请求你加快进度"
  - [ ] 剧场播放 timeScale 提速 + 头顶感叹号 3 秒
- status: pending

---

## M6 — 任务 / 会话面板

### M6-T1: TaskPanel 实现

- 文件：`web/components/theater/TaskPanel.tsx`
- 数据源：bootstrap.tasks + SSE `theater.task.state-changed`
- acceptance_criteria:
  - [ ] 三段式（进行中/已完成/未开始）
  - [ ] 可折叠 section
  - [ ] 任务卡 click 触发 Phaser 角色高亮 2 秒
  - [ ] 数据实时更新（状态切换 < 1s 反映）
- status: pending

### M6-T2: ConversationPanel 实现

- 文件：`web/components/theater/ConversationPanel.tsx`
- 数据源：store.conversations
- acceptance_criteria:
  - [ ] 分两段（对话 / 会议纪要）
  - [ ] 点击对话条目 → Drawer 展开完整历史
  - [ ] 点击会议条目 → Drawer 展开报告
- status: pending

### M6-T3: 数据集成 GAN

- 内容：手动制造测试数据后审查
- acceptance_criteria:
  - [ ] autodev-review --target ui 审查 PASS
  - [ ] 没有空状态翻车（没数据时显示引导文案）
- status: pending

---

## M7 — S1 会议全流程（最复杂）

### M7-T1: Meeting API + Inngest meeting-discussion

- 文件：`web/app/api/theater/meeting/route.ts`、`web/lib/inngest/functions/theater-meeting.ts`
- acceptance_criteria:
  - [ ] POST 创建 theater_meetings 行
  - [ ] participant selection 算法返回 3-6 个 employees
  - [ ] inngest job 跑 6 轮 + 每轮每人发言
  - [ ] 每个 round 的 publish 间隔合理（不刷屏）
- status: pending

### M7-T2: Meeting trigger（CEO 走到会议室）

- 文件：`OfficeWorldScene.ts` 加 trigger zone
- 内容：CEO 站在会议桌中心 → 触发 store.openMeetingTopicModal
- acceptance_criteria:
  - [ ] 走到会议桌 1 秒后弹 TopicInputModal
  - [ ] 离开 trigger zone modal 自动关
- status: pending

### M7-T3: TopicInputModal 组件

- 文件：`web/components/theater/TopicInputModal.tsx`
- acceptance_criteria:
  - [ ] textarea 3-60 字限制
  - [ ] 提交后 modal 关闭 + 调 POST meeting
  - [ ] 错误显示中文 message
- status: pending

### M7-T4: Walk-in 动画 + 会议模式 UI

- 文件：`OfficeWorldScene.ts` SSE 处理 + ConversationPanel 切换会议视图
- acceptance_criteria:
  - [ ] 收到 gathering 事件后参与者从工位 walk 到会议椅（10 个椅子位预定义）
  - [ ] 全员到位后 setState('discussing')，腰腹脉冲
  - [ ] 右栏切换为 MeetingDiscussionPanel 视图
- status: pending

### M7-T5: Transcript 流式显示

- 文件：`MeetingDiscussionPanel.tsx`
- acceptance_criteria:
  - [ ] 每条 transcript 流式追加（打字机）
  - [ ] 当前发言人头像在 avatar 圈高亮
  - [ ] Phaser 同步显示当前说话人头顶气泡
- status: pending

### M7-T6: ReportAgent + 报告卡

- 文件：`web/lib/inngest/functions/theater-report.ts`、`web/components/theater/MeetingReportCard.tsx`
- acceptance_criteria:
  - [ ] generateObject 用 Anthropic Haiku 4.5 + ReportSchema
  - [ ] 报告 4 段（摘要/决议/行动项/分歧）齐全
  - [ ] 报告卡从右栏顶部滑入 + 保存到会话历史
  - [ ] 参与者 walk 回工位 + 荧光熄灭
- status: pending

---

## M8 — S3 过劳检测全流程

### M8-T1: Overtime API（internal）

- 文件：`web/app/api/theater/overtime/route.ts`
- acceptance_criteria:
  - [ ] Bearer token 鉴权（INTERNAL_API_TOKEN）
  - [ ] insert + publish 事件 + 创建 HITL item
- status: pending

### M8-T2: Overload detector 集成 walk-in 触发

- 文件：扩展 `theater-overload.ts`
- 内容：检测到 top worker → 调 POST /api/theater/overtime → publish walking SSE
- acceptance_criteria:
  - [ ] 24h cooldown 生效
  - [ ] reason 字段含具体数字
- status: pending

### M8-T3: 剧场前端 walk-in 动画 + 对话气泡

- 文件：`OfficeWorldScene.ts` SSE handler
- acceptance_criteria:
  - [ ] 该角色寻路到 CEO 办公室
  - [ ] 到达后头顶冒对话气泡 "我完成了最多任务，我想要加班费"
  - [ ] 等待 CEO 走过来对话
- status: pending

### M8-T4: Overtime decide UI

- 文件：DialogueBox 增加决策按钮变体
- acceptance_criteria:
  - [ ] 对话内显示 [批准] [驳回]
  - [ ] 点击调 POST /api/theater/overtime/[id]/decide
  - [ ] 决策结果触发剧场动画（彩带 / 低头）
  - [ ] 员工端 sonner toast 通知结果
- status: pending

---

## M9 — Polish + Fail-safe + 验证

### M9-T1: 预录 transcript 回放（fail-safe）

- 文件：`web/scripts/theater/record-fallback-transcript.mjs`、`web/lib/theater/fallback-player.ts`
- 内容：录一份"完美会议"transcript JSON，存于 public/theater/fallback/sample-meeting.json；UI 加 [📼 demo 模式] 按钮（query=demo）
- acceptance_criteria:
  - [ ] 网络断开时点 demo 按钮可走完一次假会议
  - [ ] 假会议外观和真会议无差别
- status: pending

### M9-T2: 性能优化

- 检查项：FPS、内存、首屏时间、SSE 重连
- acceptance_criteria:
  - [ ] 30 角色同场 FPS ≥ 50（Chrome Performance 验证）
  - [ ] 首屏 < 3s（Performance API navigationStart → firstInput）
  - [ ] 内存 < 200MB（10 分钟交互后）
- status: pending

### M9-T3: 红线扫描

- 命令：
  - `grep -rEn "TODO|FIXME|XXX|HACK" web/components/theater web/app/theater web/app/api/theater web/lib/theater web/lib/inngest/functions/theater-*` 零匹配
  - `grep -rE "mock|dummy|fake|placeholder" web/components/theater` 零匹配（除 input placeholder 属性）
  - 红线 6 emoji 扫描：JSX text node 不含 emoji unicode（lint rule 或脚本）
- acceptance_criteria:
  - [ ] 全部扫描 0 命中
- status: pending

### M9-T4: pnpm typecheck + lint + build

- acceptance_criteria:
  - [ ] `pnpm typecheck` 0 error
  - [ ] `pnpm lint` 0 error
  - [ ] `pnpm build` 成功
- status: pending

### M9-T5: 三 Scenario 端到端验证

- 操作：手动跑 3 个 scenario 各 2 次
- acceptance_criteria:
  - [ ] S1 会议跑完产生真实 theater_meetings 行 + reportArtifactId
  - [ ] S2 鞭打目标员工真实收到 sonner toast
  - [ ] S3 手动触发 overload-detector cron 后剧场播放完整流程
- status: pending

---

## 3. 任务执行规则（subagent-driven）

每个 task 由独立 subagent 执行：

1. 主会话用 `Agent(subagent_type=general-purpose)` 派发，传递 task 描述 + 必要文档章节
2. 完成后主会话用 `Skill(skill="autodev-review", args="--target code")` 跑 Code GAN
3. 如果 task 涉及 UI 渲染，再跑 `--target ui` 审查
4. 双 GAN 通过后 task 标 `done`
5. 失败 → 修复重跑（最多 3 轮）

---

## 4. 风险与依赖识别

| 风险 | 应对 |
|---|---|
| PixelLab 风格漂移 | 严格 style_reference_seed + 人工 QA gate（M0-T2） |
| Phaser 4 + Next.js 兼容问题 | 已在 /theater-demo 验证，dynamic + ssr:false |
| 多角色寻路性能 | 上限 30 个 + EasyStar 异步分片，M3-T2 实测 |
| MiroFish 算法不可直接复用 | 用 Vercel AI SDK 自实现，方法论来自 MiroFish 但代码独立 |
| 评委演示网络故障 | M9-T1 预录 fallback transcript |
| 鞭打通知打扰真实员工 | 仅在 demo 租户启用；CEO 权限严格 |
| Inngest cron 在 dev 环境频率 | 调到每分钟而非每秒，避免本地调试刷屏 |

---

## 5. Plan Review Hook

执行 `Skill(skill="autodev-review", args="--target plan")` 审查本计划。
通过后进入 Phase 6（开发）。

**Phase 5 计划完成。** 下一步：5.5 索引与规则。
