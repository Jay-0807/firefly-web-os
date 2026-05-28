---
phase: 4
created: 2026-05-23
r1_check: passed (无红线触发，详见 §2)
gan: light (self-check)
karpathy_4_checked: true
status: completed
patched_at: 2026-05-24
patched_by: vault-patch-B (orchestrator)
adrs_applied: [ADR-002, ADR-004, ADR-005, ADR-007]
---

# Phase 4 — 架构设计

## §1. firefly 现有架构 audit（真实 ls 结果）

### 1.1 仓库根结构

```
firefly/
├── .claude/        # Claude Code settings
├── .git/           # git 仓库（system 显示 false 是误判）
├── assets/
├── docs/
├── iteration-vault/ # 本次迭代产出
├── web/            # Next.js 应用根
├── CHANGELOG.md
├── README.md
└── .gitignore
```

### 1.2 web/ 子结构

```
web/
├── app/                       # Next.js 16 App Router
│   ├── (app)/                 # main route group
│   ├── .well-known/
│   ├── actions/               # server actions
│   ├── api/                   # API routes
│   ├── login/ signup/         # Better Auth flows
│   ├── theater/ theater-demo/ # 现有功能（与 V1 PlanA 无关）
│   ├── layout.tsx page.tsx error.tsx ...
├── components/                # UI 组件
├── drizzle/                   # Drizzle migrations
├── i18n/                      # next-intl
├── lib/                       # 业务逻辑
└── scripts/                   # CLI tools (setup/migrate/seed)
```

### 1.3 web/lib/ 详细结构（V1 PlanA 关键）

```
web/lib/
├── ai/                        # AI SDK 集成
├── auth/                      # Better Auth wrappers
├── db/                        # Drizzle schema + queries
├── inngest/                   # 后台任务编排（关键！V1 任务卡走 inngest）
├── skills/                    # ✅ Skills 框架已存在（V1 4 P0 Skill 挂入）
├── sop/                       # ✅ SOP 框架已存在（业务规则候选挂点）
├── theater/                   # 现有功能
├── utils/
├── a2a-deadlock.ts            # ✅ A2A 死锁检测（说明 A2A 协议已实现）
├── api-client.ts api-server.ts # API 框架
├── audit.ts                   # 审计日志
├── event-bus.ts               # 事件总线（A2A 消息可走这里）
├── rbac.ts                    # 角色权限（5 角色扩展）
├── session.ts
└── use-event-stream.ts        # 客户端事件流（SSE 已有！）
```

### 1.4 package.json 关键依赖（V1 选型基础）

| 依赖 | 版本 | V1 用途 |
|---|---|---|
| next | ^16.0.0 | App Router + RSC + SSE |
| @ai-sdk/anthropic + ai v6 | ^3 + ^6 | Skill 调用 Anthropic models |
| better-auth | ^1.2 | 角色管理 |
| drizzle-orm | ^0.45 | 7 个新表 |
| inngest | ^3.30 | 任务卡异步执行 |
| next-intl | ^4.9 | i18n（V1 仅中文）|
| @neondatabase/serverless | ^0.10 | postgres on Neon |
| @radix-ui/* | latest | UI primitives |
| **@xyflow/react** | ^12 | ⚠️ ReactFlow（n8n 风格），V1 PlanA **明确不引用** |
| phaser, easystarjs | latest | 现有 theater 功能用，V1 无关 |
| react v19 | ^19 | RSC 兼容 |

---

## §2. R1 检查（A2A 协议冲突 + breaking change）

### 2.1 检查项 + 结果

| 检查项 | 结果 | 详情 |
|---|---|---|
| A2A 协议是否已实现 | ✅ Yes | `lib/a2a-deadlock.ts` 存在，说明已有 A2A 概念 + 死锁检测 |
| 任务编排是否已实现 | ✅ Yes | `lib/inngest/` + Inngest dep，V1 任务卡走 Inngest |
| Skills 框架是否已实现 | ✅ Yes | `lib/skills/` 存在，V1 挂入 4 P0 Skill |
| 业务规则框架是否已实现 | 🟡 候选 | `lib/sop/` 可能是 SOP 框架，V1 业务规则可挂在 SOP 上（待 Phase 7 实施时 verify）|
| Better Auth + RBAC 是否覆盖 5 角色 | ✅ Yes | `lib/rbac.ts` + `lib/auth/`，扩展即可 |
| 事件总线 / SSE 是否已有 | ✅ Yes | `lib/event-bus.ts` + `lib/use-event-stream.ts` |
| 是否引入 breaking change | ❌ No | V1 完全新增 module，不动现有功能 |
| 是否需 vendor lock-in 新增 | ❌ No | 全部基于现有 deps |

### 2.2 R1 结论

**R1 红线未触发**。所有 V1 PlanA 需要的基础设施 firefly 已具备，V1 工作 ≈ 新增 module + 接入现有框架。

### 2.3 INFO 级提示（不阻塞，但需 PRD 修正）

| ID | INFO | 处理 |
|---|---|---|
| I-001 | `@xyflow/react` 是 ReactFlow，与 V1 "不做 n8n" 冲突 | V1 PlanA **明确不引用** `@xyflow/react`，PRD §12 已 reiterate |
| I-002 | `lib/sop/` 用途未 verify | Phase 7 实施前 read sop/ 内容，决定业务规则是挂 sop 还是新建 business-rules |
| I-003 | `lib/a2a-deadlock.ts` 是部分文件，A2A 完整框架可能在别处 | Phase 7 实施前需 audit lib/ 找 a2a-*.ts 全部文件 |

---

## §3. V1 PlanA 架构方案（与 firefly 集成）

### 3.1 整体架构图

[patched-2026-05-24 ADR-002]：下图 Data Layer 的 `lib/db/schema/ximing-planA.ts (7 个新表)` 块**作废**，修正为 1-2 张关联表（business_rules 必建 + 可选 task_extension），其余复用 firefly 现有 `task` / `sopGraph` / `sopRun` / `agentMessage` / 现 audit log。默认进入页（按 MEMORY feedback_no_n8n_for_users）= ⚡ 执行中心（80%）；不是判断中心。

```
┌────────────────────────────────────────────────────────────────────┐
│                    Frontend (Next.js 16 App Router)                 │
│  ┌──────────────────────────────────────────────────────────────┐ │
│  │  app/(workspaces)/                                            │ │
│  │  ├── data/      (📊 数据中心 5%)                                │ │
│  │  ├── judgment/  (🧠 判断中心 15%)                                │ │
│  │  └── execution/ (⚡ 执行中心 80% 默认进入)                       │ │
│  │                                                                │ │
│  │  components/task-card/    (核心 UI)                            │ │
│  │  components/workspaces/   (3 工作区 nav)                       │ │
│  └─────────────────────┬────────────────────────────────────────┘ │
│                        │ SSE / Server Actions                       │
└────────────────────────┼─────────────────────────────────────────────┘
                         │
┌────────────────────────┼─────────────────────────────────────────────┐
│                       API Layer                                       │
│  ┌──────────────────────────────────────────────────────────────┐ │
│  │  app/api/tasks/                                               │ │
│  │  app/api/agents/operations/run/                               │ │
│  │  app/api/agents/marketing-director/run/                       │ │
│  │  app/api/rules/                                               │ │
│  │  app/api/feishu/webhook/                                      │ │
│  │  app/api/tasks/[id]/stream/  (SSE: chip 状态推送)             │ │
│  └─────────────────────┬────────────────────────────────────────┘ │
└────────────────────────┼─────────────────────────────────────────────┘
                         │
┌────────────────────────┼─────────────────────────────────────────────┐
│                  Business Logic (lib/)                                │
│  ┌──────────────────────────────────────────────────────────────┐ │
│  │  lib/agents/                                                   │ │
│  │  ├── operations-agent/        (调 ai/ + skills/)               │ │
│  │  └── marketing-director-agent/                                 │ │
│  │                                                                │ │
│  │  lib/skills/ximing-planA/     (4 P0 Skill 接入现有 skills 框架)│ │
│  │  ├── daily-review.ts                                           │ │
│  │  ├── anomaly-detection.ts                                      │ │
│  │  ├── attribution.ts                                            │ │
│  │  └── marketing-evaluation.ts                                   │ │
│  │                                                                │ │
│  │  lib/business-rules/          (或挂在 lib/sop/ 上，待 verify)  │ │
│  │  ├── registry.ts                                               │ │
│  │  └── confidence-thresholds.ts                                  │ │
│  │                                                                │ │
│  │  lib/feishu/                  (新增)                            │ │
│  │  lib/data-sources/            (新增 - 飞书/抖音/巨量等 connector)│ │
│  │  lib/case-archive/            (V1 轻量 AI 中控)                │ │
│  │                                                                │ │
│  │  lib/inngest/                 (现有 - V1 加入任务卡 fn)         │ │
│  │  lib/event-bus.ts             (现有 - A2A 消息走这里)          │ │
│  │  lib/a2a-deadlock.ts          (现有 - 复用)                    │ │
│  │  lib/rbac.ts                  (现有 - 扩展 5 角色)             │ │
│  └─────────────────────┬────────────────────────────────────────┘ │
└────────────────────────┼─────────────────────────────────────────────┘
                         │
┌────────────────────────┼─────────────────────────────────────────────┐
│                       Data Layer                                      │
│  ┌──────────────────────────────────────────────────────────────┐ │
│  │  Drizzle (Postgres on Neon)                                    │ │
│  │  ├── 现有 schema (Better Auth tables, task, sopGraph,           │ │
│  │  │   sopRun, agentMessage, audit log, skills, ...)              │ │
│  │  └── lib/db/schema/ximing-planA.ts                              │ │
│  │      • business_rules  (新建，ADR-002 + ADR-006)                 │ │
│  │      • task_extension  (可选，W1 Day 0 决定)                     │ │
│  │      [ADR-002] 其余原 7 张表作废，复用 task / sopRun /            │ │
│  │      agentMessage / 现 audit log + task.output jsonb           │ │
│  └────────────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────────┘

外部系统:
  飞书 OpenAPI  (lib/data-sources/feishu-sheet.ts)
  抖音 后台    (lib/data-sources/douyin-backend.ts)
  巨量算数     (lib/data-sources/juliang-suanshu.ts)
  飞书 webhook (lib/feishu/webhook.ts - 通知出口)
```

### 3.2 关键模块依赖关系

```
task_cards 表 ──┬─→ skill_executions (1:N)
                ├─→ human_checkpoints (1:N)
                ├─→ a2a_messages (1:N)
                ├─→ data_snapshots (1:1)
                └─→ case_archive (1:1)

API: app/api/tasks/[id]/stream/ ──→ SSE ──→ task_cards 状态变化推送

Inngest 任务编排:
  task-card.created event
   ├─→ run-data-layer fn       (拉数据 + 写 data_snapshots)
   ├─→ run-operations-agent fn (3 Skill 串行)
   │    └─→ emit handoff event ──→ a2a_messages 写入
   └─→ run-marketing-director-agent fn (智能推荐 + 一键 confirm 后)
        └─→ emit task-completed event ──→ 飞书 webhook 推送 + case_archive
```

---

## §4. 关键技术决策（基于现有 firefly 选型）

| ID | 决策 | 选型 | 理由 |
|---|---|---|---|
| A-01 | 任务卡异步执行 | **Inngest fn** | firefly 已有 inngest dep + lib/inngest/，零成本复用 |
| A-02 | chip 状态实时推送 | **SSE** | firefly 已有 lib/use-event-stream.ts，与 Inngest event-driven 天然契合 |
| A-03 | A2A 消息总线 | **lib/event-bus.ts + a2a-deadlock.ts 现有** | 不重做协议，仅扩展 event type |
| A-04 | Skill 实现 | ~~lib/skills/ximing-planA/ 子目录~~ → **DB skills 表 + markdown body** | [patched-2026-05-24 ADR-005]：不建 `lib/skills/ximing-planA/` 子目录代码文件。4 P0 Skill = `skills` 表 1 行（source='company', orgId=西鸣），body=markdown（含规则 + 步骤 + 输出格式），通过 `ensureBaselineSkills` 模式 + `scripts/seed-ximing-planA.ts` 注入。Skill 调用通过 `lib/ai/tools.ts` runtime LLM tool call 执行。业务规则改动**热更新**（改 DB → 立即生效，不需 deploy）。|
| A-05 | 业务规则存储 | **DB 表 (business_rules)** + 可选挂 lib/sop/ | 阈值可调 + 高频读，DB 表更通用 |
| A-06 | 角色权限 | **lib/rbac.ts 扩展 + Better Auth** | 5 角色 = 5 entry in rbac |
| A-07 | UI 状态管理 | **URL state + RSC + 轻量 client state** | 不引入 zustand/jotai，简化依赖 |
| A-08 | LLM 模型路由 | **Vercel AI Gateway / @ai-sdk/anthropic** | [patched-2026-05-24 ADR-007]：全部 Agent 用 `anthropic/claude-sonnet-4.6`（不分 haiku / sonnet）。firefly DEFAULT_AGENT_MODEL = sonnet，统一减少配置复杂度。haiku 在归因 / 6 维分析等任务上质量不够。W4 中期评审若发现成本压力，再评估切 haiku for daily-review。月度 LLM 成本预估上调 30-40%。|
| A-09 | 数据库 migration | **Drizzle kit** | 现有标准流程，零风险 |
| A-10 | i18n | **next-intl（仅中文）** | 现有 dep，V1 不开多语言 |
| A-11 | 后端 audit | **lib/audit.ts 现有** | 强制人工选项审计直接接入 |

---

## §5. A2A 接力消息格式（基于现有 event-bus）

### 5.1 现有 event-bus.ts 假设

基于 firefly 已有 `lib/event-bus.ts` + `lib/a2a-deadlock.ts`，假设 event-bus 是类型化 publish/subscribe 模型。

### 5.2 V1 新增 event types

[patched-2026-05-24 ADR-004]：**不新增西鸣专属 event types**。复用 firefly 现有 21 types，payload 用 `data` 字段扩展子字段。映射如下：

| 西鸣场景 | firefly 现有 event | payload 扩展 |
|---|---|---|
| 任务卡创建 | `task.submitted` | data 含 task_card_id |
| 数据加载完成 | `task.status_changed` | data.newStatus='data-loaded' |
| Skill 完成 | `task.status_changed` | data.newStatus='skill-X-completed' + skill + confidence |
| 跨 Agent 接力推荐 | `a2a.message.created` | data.type='handoff-recommended' + context_refs |
| 接力 confirm | `a2a.message.approved` | data.task_card_id |
| 第 7 步审批待办 | `hitl.pending_action` | data.actionType='checkpoint-7' |
| 第 7 步填完 | `task.status_changed` | data.newStatus='checkpoint-filled' + decision + reason |
| 飞书通知 | `employee.notification` | data 含飞书 webhook payload |
| A2A 死锁 | `a2a.deadlock_detected` | 已有 |

⛔ **不改 event-bus.ts**。W1 实施只需用现有 publish/subscribe。下面原 9 个 typed event 块**作废**（仅作概念示意，不真新增 type）：

```typescript
// [ADR-004 作废] 仅作概念示意，实际复用 21 types + data 字段扩展
type XimingPlanAEvents_DEPRECATED = {
  'task.created'; 'task.data-loaded'; 'task.skill-completed';
  'task.handoff-recommended'; 'task.handoff-confirmed';
  'task.checkpoint-required'; 'task.checkpoint-filled';
  'task.completed'; 'task.archived';
};
```

### 5.3 死锁检测复用

`lib/a2a-deadlock.ts` 现有：V1 接力是单向链（运营 → 营销总监 → 人工），无循环风险。但保留 deadlock 检测以防未来 Phase 2 多 Agent 接力时复杂化。

### 5.4 ⛔ 前端硬规则

**前端永远不订阅** A2A handoff event。前端只订阅 `task.skill-completed` / `task.checkpoint-required` / `task.completed` 这 3 个 high-level event，渲染成 chip 状态。

---

## §6. 数据流图（一次完整任务卡 lifecycle）

```
T+0s    PM (or system 09:00 cron)
        │
        └─→ POST /api/tasks  ────→ INSERT task_cards
                                   │
                                   ├─→ Inngest emit 'task.created'
                                   │
T+1s    Inngest fn: run-data-layer
                                   ├─→ lib/data-sources/feishu-sheet.ts
                                   ├─→ lib/data-sources/douyin-backend.ts
                                   ├─→ INSERT data_snapshots
                                   └─→ Inngest emit 'task.data-loaded'
                                       │
T+3s    Inngest fn: run-operations-agent
                                       ├─→ lib/skills/ximing-planA/daily-review
                                       ├─→ INSERT skill_executions
                                       ├─→ emit 'task.skill-completed' (skill=daily-review, confidence=0.84)
                                       │     │
                                       │     └─→ SSE push to frontend → chip 1 ✅
                                       ├─→ lib/skills/ximing-planA/anomaly-detection
                                       │     └─→ ...
                                       └─→ lib/skills/ximing-planA/attribution
                                             └─→ ...
                                       │
T+10s   Inngest fn: handoff recommend
                                       ├─→ emit 'task.handoff-recommended'
                                       └─→ frontend chip "智能推荐：营销总监 Agent" + [confirm]
                                       │
T+?s    用户点 confirm
                                       └─→ POST /api/tasks/:id/handoff
                                       │
T+11s   Inngest fn: run-marketing-director-agent
                                       ├─→ lib/skills/ximing-planA/marketing-evaluation
                                       ├─→ 检测强制人工选项关键词
                                       ├─→ emit 'task.skill-completed' (skill=marketing-evaluation)
                                       └─→ emit 'task.checkpoint-required' (step=7)
                                       │
T+?s    用户在第 7 步填 [采纳/修改/拒绝] + 原因
                                       └─→ POST /api/tasks/:id/checkpoint
                                                 │
                                                 ├─→ INSERT human_checkpoints
                                                 ├─→ emit 'task.checkpoint-filled'
                                                 └─→ emit 'task.completed'
                                                       │
T+...   Inngest fn: 飞书通知 + 案例归档
                                                       ├─→ lib/feishu/webhook
                                                       ├─→ lib/case-archive/lite-archiver
                                                       └─→ INSERT case_archive
```

---

## §7. 性能 & 容错

### 7.1 性能预算（V1 W8 目标）

| 阶段 | 延迟目标 | 备注 |
|---|---|---|
| 数据层加载 | < 30s | 多源并行抓取 |
| 运营 Agent 3 Skill | < 60s | haiku 模型 + 并行 where possible |
| 营销总监 Agent 1 Skill | < 30s | sonnet 模型 |
| 端到端（自动跑完）| < 5 分钟 | 不含人工 checkpoint |
| 人工 checkpoint SLA | < 24h | 超时飞书提醒 |

### 7.2 容错

| 故障 | 行为 |
|---|---|
| 数据源失败（任一） | 标 chip ❌ + 跳过该数据 + 任务卡可继续 |
| Skill 失败 | 3 次自动重试 + 标 chip 黄色 + 推送通知 |
| Agent prompt 违规（越界） | guardrails.ts 在 prompt + code 双层拦截 |
| Inngest fn 超时 | 默认 5min timeout + retry 3 次 |
| SSE 断连 | 客户端自动 reconnect（next-intl + Next.js 16 默认）|

---

## §8. Karpathy 4 + r4 + 7 redlines 自检

### Karpathy 4

| 原则 | 自检 |
|---|---|
| Think Before Coding | ✅ 先 ls 真实仓库 + R1 检查再设计 |
| Simplicity First | ✅ A-01 到 A-11 全部复用现有 dep，无新增重量级依赖 |
| Surgical Changes | ✅ 0 breaking change，全部新增 module |
| Goal-Driven Execution | ✅ 每个 A 决策对应 PRD 章节 + 7 个成功指标 |

### r4 三维

| r4 维 | 架构层落地 |
|---|---|
| ① 业务规则显性化 | `lib/business-rules/registry.ts` + DB 表 `business_rules` |
| ② 人工保留点 | DB 表 `human_checkpoints` + lib/audit.ts 接入 |
| ③ 数据来源标注 | DB 表 `data_snapshots` + a2a 引用 ID 机制 |

### 7 redlines

| Redline | 自检 |
|---|---|
| R1 业务规则隐含 | ❌ §4 A-05 强制 DB 表 + Phase 4.5 API 暴露 |
| R2 人工节点缺失 | ❌ §6 数据流图明示 step=7 强制 |
| R3 数据来源不可溯 | ❌ §3.2 模块依赖 data_snapshots 1:1 强制 |
| R4 A2A 暴露到 UI | ❌ §5.4 前端硬规则 |
| R5 n8n 工作流形式 | ❌ §2.3 I-001 明确不引用 @xyflow/react |
| R6 Agent 越界 | ❌ §4 A-08 + §5 双层 guardrails |
| R7 不可测试 | ❌ §7.1 性能预算可量化 |

✅ Phase 4 通过自检。

---

## §9. 下一 phase

→ Phase 4.5 API 整理（基于本架构的 §3 + §6）
→ Phase 5a UX 设计（基于本架构的 §3 + Phase 2.5 收敛的 3 工作区）
