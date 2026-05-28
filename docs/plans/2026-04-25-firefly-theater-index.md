# Firefly 剧场 — 文档索引（Phase 5.5）

> 地图式索引，开发 subagent 按需加载

---

## 文档链

| 阶段 | 文件 | 核心内容 |
|---|---|---|
| 1 | [ideation.md](2026-04-25-firefly-theater-ideation.md) | 产品定位、3 scenarios、能力 W/B/P 编号 |
| 2 | [oss-scan.md](2026-04-25-firefly-theater-oss-scan.md) | 16 能力的开源扫描 + 复用决策 |
| 2 | [design.md](2026-04-25-firefly-theater-design.md) | 架构、能力-组件映射、数据模型、素材 pipeline |
| 3 | [ui.md](2026-04-25-firefly-theater-ui.md) | UI tokens、三列布局、组件规格、动画规范 |
| 4 | [api.md](2026-04-25-firefly-theater-api.md) | 7 REST + 2 SSE + 4 Inngest 函数 |
| 5 | [plan.md](2026-04-25-firefly-theater-plan.md) | M0–M9 + 45 个 task + 验收标准 |

---

## 核心概念速查

| 概念 | 定义 | 文档位置 |
|---|---|---|
| **Firefly 剧场** | E-Commerce-MultiHuman-MultiAgent-OS 的 demo 子模块路由 `/theater` | design §1 |
| **拟人萤火虫** | 角色形象：Q 版 humanoid + 触角 + 翅膀 + 腰腹荧光 | design §5.2 |
| **β 双向集成** | 剧场↔平台 SSE/API 双向贯通 | design §1.2 |
| **荧光状态机** | idle/working/discussing/overloaded 4 态 | design §4.3 |
| **MiroFish 简化版** | Seed→Select→Walk-in→Discussion→Report 5 阶段 | design §7.1 |
| **素材 pipeline** | 脚本+config+style_reference_seed | design §5 |
| **TheaterBus** | Phaser EventEmitter + Zustand store 桥接 | oss-scan R5 |
| **数据一致性** | 员工→角色 / 部门→房间一一对应 | ideation §3.2 |

---

## 技术栈速查

| 层 | 选型 | 文档 |
|---|---|---|
| 游戏引擎 | Phaser 4.0.0 | oss-scan R1 |
| 寻路 | EasyStar.js 0.4.4 | oss-scan R3 |
| 打字机 | motion Typewriter | oss-scan R4 |
| 状态桥 | Phaser EventEmitter + Zustand | oss-scan R5 |
| AI | Vercel AI SDK + Anthropic Haiku 4.5 | design §2 |
| 工作流 | Inngest（已装） | design §2.4 |
| 素材生成 | PixelLab MCP | design §5 |

---

## 关键文件路径

```
web/
├── app/(app)/theater/
│   ├── page.tsx                   # 主页
│   └── layout.tsx                 # 子布局
├── app/api/theater/
│   ├── bootstrap/route.ts
│   ├── meeting/route.ts
│   ├── meeting/[id]/route.ts
│   ├── meeting/[id]/report/route.ts
│   ├── nudge/route.ts
│   ├── overtime/route.ts
│   ├── overtime/[id]/decide/route.ts
│   └── stream/route.ts            # SSE
├── app/theater/theater.css        # 剧场 design tokens
├── components/theater/
│   ├── Shell.tsx                  # 三列骨架
│   ├── PhaserGame.tsx             # Phaser 容器
│   ├── DialogueBox.tsx            # 口袋妖怪式对话框
│   ├── TaskPanel.tsx              # 左栏任务
│   ├── ConversationPanel.tsx      # 右栏会话
│   ├── MeetingDiscussionPanel.tsx
│   ├── MeetingReportCard.tsx
│   ├── TopicInputModal.tsx
│   ├── WhipCursor.tsx
│   ├── ScenarioTrigger.tsx
│   └── scene/
│       ├── OfficeWorldScene.ts
│       ├── Character.ts
│       ├── GlowOverlay.ts
│       ├── Pathfinder.ts
│       ├── InputController.ts
│       └── MapBuilder.ts
├── lib/theater/
│   ├── bus.ts                     # EventEmitter 单例
│   ├── store.ts                   # Zustand store
│   ├── sse-client.ts              # 单例 EventSource
│   ├── report-agent.ts            # generateObject 包装
│   └── fallback-player.ts         # 预录回放
├── lib/inngest/functions/
│   ├── theater-meeting.ts
│   ├── theater-report.ts
│   └── theater-overload.ts
├── lib/db/schema/theater.ts       # 4 张新表
├── scripts/theater/
│   ├── config.json
│   ├── prompts.ts
│   ├── pixellab-client.ts
│   ├── generate-characters.mjs
│   ├── generate-tilesets.mjs
│   ├── generate-objects.mjs
│   └── manifest-builder.ts
└── public/theater/
    ├── manifest.json              # 脚本生成
    ├── assets/
    │   ├── characters/{id}/{base,walk,idle}.png
    │   ├── tilesets/{dept}_{floor,wall}.png
    │   └── objects/{dept}_{name}.png
    ├── cursors/{whip-idle,whip-active}.png
    └── fallback/sample-meeting.json
```

---

## 跨文档引用规则

subagent 执行 Task N-X 时：

- Task 涉及 **数据模型** → 加载 design.md §4
- Task 涉及 **API endpoint** → 加载 api.md 对应章节
- Task 涉及 **UI 组件** → 加载 ui.md §5 对应组件
- Task 涉及 **素材生成** → 加载 design.md §5
- Task 涉及 **荧光/状态** → 加载 design.md §4.3 + ui.md §6.2
- Task 涉及 **会议流程** → 加载 design.md §7.1 + api.md §3-§5

---

## 阶段间契约

1. **OSS scan 决定复用**：实现必须用 oss-scan 推荐的库，不可替换
2. **Design 决定架构**：组件分层、数据模型、API 协议不可擅改
3. **UI tokens 决定视觉**：所有颜色、字号、圆角必须用 theater.css `@theme` 变量
4. **API 决定接口**：endpoint URL、schema、错误码按 api.md
5. **Plan 决定顺序**：M0→M9 顺序执行，跨 milestone 不可跳

---

## 5 个验收门

| # | 名称 | 触发节点 |
|---|---|---|
| G1 | 首角色风格 QA | M0-T2 完成时人工肉眼 |
| G2 | M3-T5 视觉 GAN | 角色 + 寻路完成 |
| G3 | M6-T3 数据集成 GAN | 面板真数据流转完成 |
| G4 | Plan GAN（5.9） | 计划写完后整体审 |
| G5 | Global GAN（7.5） | 验证完成后整体审 |

---

**Index 完成。** 详细规则见 rules.md。
