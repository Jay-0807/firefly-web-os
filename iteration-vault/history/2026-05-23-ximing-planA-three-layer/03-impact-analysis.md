---
phase: 3
created: 2026-05-23
based_on: PRD §4-§7 + Phase 2.5 §4 收敛后导航
deep_audit: false (see AUTO-002，未做深度 codebase audit，标注待 verify 项)
status: completed
patched_at: 2026-05-24
patched_by: vault-patch-B (orchestrator)
adrs_applied: [ADR-002, ADR-005]
---

# Phase 3 — 影响面分析

## §1. 影响面摘要

| 维度 | 数量 | 说明 |
|---|---|---|
| 新增 module | ~12 个 | 西鸣 PlanA 专属功能（路由 + components + lib + db schema）|
| 新增 db 表 | ~~7 个~~ → **1-2 个** | [patched-2026-05-24 ADR-002]：复用 firefly `task` / `sopGraph` / `sopRun` / `agentMessage` / 现 audit log。只新建 `business_rules` 表（必）+ 可选 `task_extension`。其余字段进 `task.output jsonb`。 |
| 修改文件 | ~5 个 | layout / nav / db index / auth roles / 一处 A2A 协议验证 |
| 不动 module | 大部分 | Better Auth 核心 / Vercel AI Gateway 配置 / Drizzle 框架 / 现有 A2A 协议 |
| Breaking change | 0 | V1 完全新增功能，无 breaking |

---

## §2. 新增文件清单（按 web/ 目录结构）

### 2.1 路由层（App Router）

```
web/app/(workspaces)/
├── layout.tsx                          # 3 工作区共享 layout (顶部导航)
├── data/                               # 📊 数据中心 (5%)
│   ├── page.tsx                        # 数据 schema 列表
│   ├── fields/page.tsx                 # 字段口径管理
│   ├── sources/page.tsx                # 数据源接入状态
│   └── snapshots/[id]/page.tsx         # 数据快照详情
├── judgment/                           # 🧠 判断中心 (15% / 30%)
│   ├── page.tsx                        # 业务规则中心列表 (主入口)
│   ├── rules/[id]/page.tsx             # 规则详情 + 阈值编辑
│   ├── samples/page.tsx                # 判断标准沉淀 / 历史样本库
│   └── assets/page.tsx                 # 公司判断资产（采纳/拒绝沉淀）
└── execution/                          # ⚡ 执行中心 (80% 默认进入)
    ├── page.tsx                        # ★★★ 任务卡列表（默认页）
    ├── tasks/[id]/page.tsx             # 任务卡详情
    ├── tasks/new/page.tsx              # 创建任务卡
    ├── notifications/page.tsx          # 飞书通知中心
    ├── cases/page.tsx                  # 案例沉淀库
    ├── monitors/page.tsx               # Agent 监控 dashboard
    └── audits/page.tsx                 # 强制人工选项审计
```

### 2.2 业务逻辑层（lib）

[patched-2026-05-24 ADR-005]：**不在 `lib/skills/ximing-planA/` 建子目录代码文件**。4 P0 Skill 走 firefly 现有模式：DB `skills` 表 + markdown body + `ensureBaselineSkills` 幂等注入。新增 `scripts/seed-ximing-planA.ts` 完成 W1 注入（source='company', orgId=西鸣 orgId）。下面 `lib/agents/*/skills/*.ts` 块**作废**，仅保留 prompt.md / guardrails.ts。

```
web/lib/
├── db/schema/
│   └── ximing-planA.ts                 # [ADR-002] 只含 business_rules（+ 可选 task_extension）
├── agents/
│   ├── operations-agent/
│   │   ├── index.ts                    # Agent 入口（含 prompt + guardrails）
│   │   ├── prompt.md                   # Agent prompt 模板
│   │   └── guardrails.ts               # 边界规则（不得给营销结论）
│   │   # [ADR-005] 不建 skills/ 子目录；Skill body 走 DB markdown
│   └── marketing-director-agent/
│       ├── index.ts
│       ├── prompt.md
│       └── guardrails.ts               # 边界规则（不得拍预算/价格）
│       # [ADR-005] 同上，不建 skills/ 子目录
scripts/
└── seed-ximing-planA.ts                # [ADR-005] 新增；注入 4 P0 Skill markdown body
├── a2a/
│   └── handoff-protocol.ts             # 验证现有 A2A 是否覆盖（待 Phase 4 R1 检查）
├── business-rules/
│   ├── registry.ts                     # 规则注册 + override 机制
│   ├── anomaly-rules.ts                # R-ANO-01..05
│   ├── causation-rules.ts              # R-CAU-01..06
│   ├── marketing-rules.ts              # R-MAR-01..05
│   └── confidence-thresholds.ts        # R-CONF-01..03
├── feishu/
│   ├── webhook.ts                      # 飞书 webhook 通知
│   └── templates/
│       └── task-card-notification.ts   # 通知模板
├── data-sources/
│   ├── feishu-sheet.ts                 # 日复盘表读取
│   ├── douyin-backend.ts               # 抖音后台
│   ├── juliang-suanshu.ts              # 巨量算数
│   └── comments-collector.ts           # 评论收集
└── case-archive/
    └── lite-archiver.ts                # V1 轻量 AI 中控
```

### 2.3 UI components

```
web/components/
├── task-card/
│   ├── task-card.tsx                   # 任务卡主组件（单页，三层）
│   ├── data-layer.tsx                  # 📊 数据层 section
│   ├── judgment-layer.tsx              # 🧠 判断层 section（chip 列表）
│   ├── execution-layer.tsx             # 🚀 执行层 section
│   ├── chip.tsx                        # 单个 chip（status + 置信度 + 规则展开）
│   ├── chip-rule-inline-edit.tsx       # chip 内 inline 阈值编辑
│   ├── handoff-recommend.tsx           # 智能推荐 + 一键确认（D-07）
│   ├── human-checkpoint.tsx            # 第 7 步审批 UI
│   └── force-human-option-chip.tsx     # 强制人工选项 chip
├── workspaces/
│   ├── top-nav.tsx                     # 3 工作区顶部导航 + "我要做..." 输入框
│   └── task-quick-create.tsx
├── data-center/
│   ├── schema-table.tsx
│   └── field-spec-card.tsx
└── execution-center/
    └── agent-monitor-card.tsx
```

### 2.4 API routes

[patched-2026-05-24 ADR-002 + ADR-003]：下面 11 个 path 假设新建；实际 W1 Day 0 verify 哪些可复用 firefly 现有 task API（如 `tasks/[id]/route.ts` 可能已存在）。API 返回格式统一走 firefly `{data}/{error}` + `ApiErrorCode` union（不引 RFC 9457）。

```
web/app/api/
├── tasks/
│   ├── route.ts                        # POST 创建 / GET 列表（W1 verify 复用）
│   └── [id]/
│       ├── route.ts                    # GET 详情 / PUT 更新（W1 verify 复用）
│       ├── handoff/route.ts            # POST 触发接力（可能新增）
│       ├── checkpoint/route.ts         # POST 第 7 步反馈（新增）
│       └── stream/route.ts             # SSE chip 状态推送
├── agents/
│   ├── operations/run/route.ts         # POST 触发运营 Agent
│   └── marketing-director/run/route.ts # POST 触发营销总监 Agent
├── rules/
│   ├── route.ts                        # GET 规则列表（business_rules 表）
│   └── [id]/route.ts                   # PUT 调阈值
└── feishu/
    └── webhook/route.ts                # 飞书消息推送
```

---

## §3. 修改文件清单

| 文件 | 修改原因 | 风险 |
|---|---|---|
| `web/app/layout.tsx` | 加入 3 工作区顶部导航 | 低（仅 nav 注入）|
| `web/lib/db/schema/index.ts` | export 新 schema `ximing-planA.ts` | 低 |
| `web/lib/auth/roles.ts` | 加入 5 个新角色定义 | 中（需 Better Auth migration）|
| `web/lib/a2a/index.ts`（如存在）| 验证 / 扩展接力消息格式 | 高（待 Phase 4 R1 检查）|
| `web/middleware.ts`（如存在）| 加入角色权限拦截 | 中 |

⚠️ **待 verify**：以上路径基于推断，需 Phase 4 架构阶段 ls 仓库确认实际目录结构。

---

## §4. 数据库 Migration 影响

### 4.1 新增表（1-2 个，修正自 7 个）

[patched-2026-05-24 ADR-002]：原假设新建 7 张表 → 修正为 **1-2 张**（business_rules 必建 + 可选 task_extension）。其余字段进 task.output jsonb 或复用 firefly 现有表。

| 表名 | 状态 | 字段数 | 索引 | 主外键 |
|---|---|---|---|---|
| `business_rules` | **新建** | ~9 | id(PK), orgId, rule_type, scope, version | - |
| `task_extension` | 可选新建 | ~6 | id(PK), task_id(FK) | FK to task |
| ~~task_cards~~ | **作废** | - | 复用 `task` 表 | - |
| ~~skill_executions~~ | **作废** | - | 复用现 audit log / skill run trace | - |
| ~~human_checkpoints~~ | **作废** | - | task.output jsonb 或 task_extension | - |
| ~~a2a_messages~~ | **作废** | - | 复用 firefly `agentMessage` 表 | - |
| ~~data_snapshots~~ | **作废** | - | task.output jsonb | - |
| ~~case_archive~~ | **作废** | - | 复用现 audit log | - |

### 4.2 Migration 风险

- **零风险**：全部新增表，无现有表 schema change
- **零数据迁移**：V1 没有历史数据需要导入
- **回滚成本**：低（drop 7 表即可）

### 4.3 索引策略（Phase 4 详细化）

V1 默认索引：每表 PK + 高频 query 字段（task_cards.status / a2a_messages.task_card_id）

---

## §5. 影响面外（V1 完全不动）

| Module | 不动原因 |
|---|---|
| Better Auth 核心 | 仅扩展 roles，不改 auth flow |
| Vercel AI Gateway 配置 | 仅 4 个 Skill 新增 model route，不改 gateway 本身 |
| 现有的 firefly 业务路由（如有）| 完全隔离，3 工作区是新 route group |
| Drizzle 框架配置 | 仅加表，不改框架 |
| 现有的 A2A 框架 | 验证扩展性，可能新增 message type（待 R1 检查）|

---

## §6. 风险点 & 缓解

### R-IMP-01 · A2A 消息格式可能不覆盖（高）

**风险**：现有 firefly A2A 协议是否支持"运营 Agent → 营销总监 Agent"接力 + 引用 ID（D-05）+ 上下文摘要 transfer。

**缓解**：
- Phase 4 架构阶段执行 R1 检查（A2A 协议冲突）
- 若不支持，新增 `agent-handoff` message type，向后兼容
- 若现有协议完全冲突，触发 R1 红线 + escalate

### R-IMP-02 · Better Auth 角色 migration（中）

**风险**：现有 firefly 是否已有"angent-management / role-based" 模型？新增 5 角色是否要改 user schema？

**缓解**：
- Phase 4 架构验证现有 roles 模型
- 若需 user schema 改动，添加 nullable column，零下行 migration

### R-IMP-03 · 数据源 OpenAPI 接入不稳定（中）

**风险**：飞书 OpenAPI / 抖音后台 API / 巨量算数 API 接口可用性、限流、稳定性未知。

**缓解**：
- V1 优先做 CSV/Excel export 接入（business-friendly），API 接入推 Phase 2
- 接入失败时降级：手动上传 CSV

### R-IMP-04 · UI 状态管理选型（低）

**风险**：任务卡 + 3 工作区有跨页状态共享需求。Next.js 16 RSC + zustand / jotai / SWR 选哪个？

**缓解**：
- Phase 4 架构定型
- V1 默认 SWR + URL state（最少依赖）

---

## §7. Karpathy 4 原则 + r4 三维 + 7 redlines 自检

### Karpathy 4

| 原则 | 自检 |
|---|---|
| Think Before Coding | ✅ 影响面拆到 module 级，未直接写代码 |
| Simplicity First | ✅ 12 个新增 module 看似多，但每个都直接对应 PRD §5-§6 |
| Surgical Changes | ✅ 5 个修改文件，零 breaking |
| Goal-Driven Execution | ✅ 每个 module 关联 PRD 章节 |

### r4 三维

| r4 维 | 影响面落地 |
|---|---|
| ① 业务规则显性化 | `lib/business-rules/` + `judgment/rules/` UI |
| ② 人工保留点 | `human_checkpoints` 表 + UI `force-human-option-chip.tsx` |
| ③ 数据来源标注 | `data_snapshots` 表 + `data/` 工作区 |

### 7 redlines 自检

| Redline | 自检 |
|---|---|
| R1 业务规则隐含 | ❌ `lib/business-rules/registry.ts` 强制显性化 |
| R2 人工节点缺失 | ❌ 单独表 + 单独 UI 组件 |
| R3 数据来源不可溯 | ❌ `data_snapshots` 每个任务卡一份 |
| R4 A2A 暴露到 UI | ❌ A2A 仅后端表 + 后端 lib |
| R5 n8n 工作流形式 | ❌ 无任何节点/连线/编辑器 module |
| R6 Agent 越界 | ❌ `guardrails.ts` 在 prompt + code 双层拦截 |
| R7 不可测试 | ❌ 每个 module 单独可测 |

✅ Phase 3 通过自检。

---

## §8. 下一 phase 启动

→ Phase 4 架构设计（需对 R-IMP-01 / R-IMP-02 真实 ls 仓库做 R1 检查）
→ Phase 4.5 API 整理（基于本 phase §2.4 API routes 清单深化）
