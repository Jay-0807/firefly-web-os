---
phase: 2
gate: PM-Gate-1
created: 2026-05-23
feature: ximing-planA-data-judgment-execution-three-layer
status: draft (awaiting PM gate)
karpathy_4_checked: true
r4_3_dimensions_checked: true
gan_engine: light (full GAN to run in Phase 2.5 after gate passes)
patched_at: 2026-05-24
patched_by: vault-patch-B (orchestrator)
adrs_applied: [ADR-001, ADR-002, ADR-003, ADR-005, ADR-007]
---

# 02 — PRD: 西鸣 PlanA V1 ·「数据 / 判断 / 执行」三层架构

## §0. 元数据

| 项 | 值 |
|---|---|
| 产品 | firefly Web OS — 西鸣科技新媒体中心 PlanA 定制 |
| V1 主攻 | 每日异常 + 归因 + 营销建议**闭环**（4 P0 Skill 跨 2 Agent） |
| 时间线 | W1-W7 灰度 / W8 整体验收（参考 PDF V2.2 §8.1）|
| 终端 | PC Web（不做手机端） |
| 通知 | 飞书 webhook（不是企微） |
| 主分支 | main，仓库 https://github.com/Jay-0807/firefly-web-os-private |
| Next.js 应用根 | web/ 子目录（pnpm 命令前要 cd web） |

## §1. 北极星 + 成功指标

### 北极星

> **让运营每天早上 9:15 之前，看到一张「自动跑好的日复盘 + 异常 + 归因 + 营销建议」任务卡，全程零打字、人工 checkpoint < 10 分钟完成。**

### V1 成功指标（W8 验收）

| 指标 | 目标 | 来源 |
|---|---|---|
| 日复盘覆盖率 | ≥ 90% 工作日自动跑通 | 内部日志 |
| 异常识别准确率 | ≥ 75%（业务方校准）| 第 7 步反馈 |
| 归因维度命中率 | ≥ 60% Top 维度匹配业务直觉 | 第 7 步反馈 |
| 营销建议采纳率 | ≥ 40%（"采纳"+"修改后采纳"）| 第 7 步字段 |
| 第 7 步反馈填写率 | ≥ 95% | 系统硬约束 |
| 跨 Agent 接力成功率 | ≥ 90% 无重新填字段 | A2A 日志 |
| 业务方 NPS | ≥ 7 | W4 + W8 调研 |

---

## §2. V1 范围（In / Out of Scope）

### ✅ V1 范围内（PlanA 锁定）

| # | 项 | 说明 |
|---|---|---|
| 1 | 运营 Agent（一岗位一超级 Agent） | 内嵌 3 Skill：日复盘 / 异常识别 / 归因 |
| 2 | 营销总监 Agent | 内嵌 1 Skill：营销策略竞争力评估 |
| 3 | 三层架构 UI（数据 / 判断 / 执行） | task-first 入口 + 自然语言任务卡 + chip 接力 |
| 4 | 数据接入 | 飞书日复盘 / 抖音后台 / 巨量算数 / 评论 / 客服反馈 / 竞对样本 |
| 5 | 中央数据中台 | Drizzle schema 单一真相源 |
| 6 | A2A 接力消息 | 后端跑，验证消息格式覆盖运营→营销总监接力 |
| 7 | 飞书 webhook 通知 | 任务完成后推送给 PM/营销总监/CEO |
| 8 | 第 7 步人工 checkpoint | 强制必填采纳/修改/拒绝 + 原因 |
| 9 | 业务规则显性化 chip | 阈值可调、规则来源可点开 |
| 10 | 置信度 chip + 黄红警告 | 阈值 0.7 / 0.4 |
| 11 | 强制人工选项 | 预算/价格/活动节奏/品类变化 4 类不可跳过 |
| 12 | 角色权限（Better Auth）| 5 角色：运营/营销总监/新媒体负责人/CEO/AI 中控（V1 后两个只读）[patched-2026-05-24 ADR-001]：5 业务岗位 = firefly 5 system role（owner/admin/manager/employee/auditor） + `employee.title` 双层。映射：CEO=`owner`+title="CEO" / 营销总监=`manager`+title="营销总监" / 新媒体负责人=`manager`+title="新媒体中心负责人" / 运营=`employee`+title="运营" / AI 中控=`admin`+title="AI 中控负责人"。不新增 RBAC 表 / 不新增 permission。|
| 13 | AI 中控轻量版 | 仅"日志 + 案例存表"2 件事，不上工单 |

### ⛔ V1 不做（Out of Scope）

| # | 项 | 推迟到 |
|---|---|---|
| 1 | 直播/编导/达人 Agent | Phase 2+ |
| 2 | 供应链 Agent（原 PlanB） | 已降级，无明确时间 |
| 3 | n8n 工作流编辑器 | 永不做（D-01/02/03） |
| 4 | 前端画 A2A 消息链路图 | 永不做（D-03） |
| 5 | Shopify / 小红书 / CRM 数据接入 | Phase 2+ 评估 |
| 6 | 同岗位多人协作（多人同操作一份数据） | Phase 3 |
| 7 | 个人微调 / PR / 回滚 | Phase 2（与 memory project_ximing_plan_a 一致）|
| 8 | 手机端 | 不做 |
| 9 | 直播切片 / ASR / 公屏分析 | Phase 2+ |
| 10 | 达人初筛 / 货盘匹配 | Phase 3 |
| 11 | 完整 AI 中控（工单系统） | Phase 2+ |
| 12 | 第 5/6 P0 Skill（市场洞察 / 爆量素材分析）| 留到 W4-W5 评估是否扩展 |

---

## §3. 用户故事（5 角色 × 关键场景）

### 角色 1：王运营（高频，每日）

**US-01-01**：作为运营，每天早上 9:10 我打开 firefly，希望看到一张「今日日复盘」任务卡自动跑好（数据 chip 全亮 + 运营 Agent 完成 + 异常归因草稿就绪），让我 10 分钟内审完发给营销总监。

**US-01-02**：作为运营，看到 chip 上"ROI 异常 -23%"，我想点击"查看判断规则"看是哪个阈值触发，并能直接修改阈值（如改成 -25%），下次 Agent 用新阈值。

**US-01-03**：作为运营，我想加备注（"昨天活动结束，可能是回归基线"）给营销总监 Agent 当上下文。

**US-01-04**：作为运营，我点"提交给营销总监"，系统智能推荐接力，我一键 confirm。

### 角色 2：李营销（中频，每日审）

**US-02-01**：作为营销总监，飞书收到通知"运营递了一个营销判断请求"，我点链接进 firefly 看到完整任务卡（含运营 Agent 的归因 + 我的营销总监 Agent 已经跑好的 5 维评估）。

**US-02-02**：作为营销总监，我看营销总监 Agent 给的"方向建议"，我能选择 [采纳] [修改文案后采纳] [拒绝]，**任选一项都必须填原因**，10 分钟以内可完成。

**US-02-03**：作为营销总监，Agent 给的建议如果涉及"调整品类组合"或"改价格机制"，我看到一个 ⚠️ 强制人工选项 chip，必须我自己拍板，不能跳过。

### 角色 3：张媒体（低频，周/月）

**US-03-01**：作为新媒体负责人，每周五我想抽查 3-5 张本周的任务卡，看判断质量。我不需要管理任务卡，只是只读。

### 角色 4：陈 CEO（极低频）

**US-04-01**：作为 CEO，关键策略点时（如月度复盘）我希望看到所有"采纳/拒绝 + 原因"的沉淀视图，能复盘"上个月为什么不采纳那个建议"。

### 角色 5：周 AI 中控（V1 极低频）

**US-05-01**：作为 AI 中控人，我希望系统自动把每个任务卡的"输入数据 + Agent 输出 + 人工反馈"存到案例库，Phase 2 我能基于这些做 Skill 优化。V1 阶段只要存表，不需要 UI。

---

## §4. 三层 IA 信息架构详细规范

### 4.1 顶层导航（按 MEMORY feedback_no_n8n_for_users 修正）

```
firefly Web OS - 西鸣科技
┌──────────────────────────────────────────────────────────────┐
│  [logo] firefly      🔍 [我要做...]              👤 王运营    │
├──────────────────────────────────────────────────────────────┤
│  📊 数据中心(5%)   🧠 判断中心(15%/30%)   ⚡ 执行中心(80% 默认)│
└──────────────────────────────────────────────────────────────┘
```

**说明**（按 MEMORY 占比预算）：
- 顶部"我要做..."输入框 = task-first 主入口（D-02 决策）
- **默认进入 = ⚡ 执行中心**（80% 时间，业务用户主战场）
- 📊 数据中心（5%）：低频，看数据源 / 字段口径 / 数据快照
- 🧠 判断中心（15%，岗位负责人 30%）：业务规则中心 + 判断资产沉淀（不是任务卡列表）
- ⚡ 执行中心（80%）：**任务卡列表 + 决策卡片 + 接力 + 第 7 步审批 + 飞书通知 + 案例沉淀 + Agent 监控**
- **不做**岗位首页（D-02 排除了 role-based）

### 4.2 任务卡列表页（在 ⚡ 执行中心）

```
┌─────────────────────────────────────────────────────────────┐
│ ⚡ 执行中心 / 任务卡 · 待我处理 (3)                            │
├─────────────────────────────────────────────────────────────┤
│ ⏰ 09:05 · 今日抖音日复盘                  🤖 已就绪 待审    │
│   数据摘要：ROI 异常 -23% (置信度 0.78)                       │
│   推荐动作：审归因 + 提交营销总监                              │
│   [展开判断逻辑▼]              [一键通过 ✓]                  │
├─────────────────────────────────────────────────────────────┤
│ ⏰ 昨日 18:00 · 周三日复盘                  🤚 我已通过 ✅   │
│   ...                                                        │
└─────────────────────────────────────────────────────────────┘
```

**MEMORY 对齐**：每张卡默认只显示「数据摘要 + 推荐动作」两栏，**「判断逻辑」按需展开**（不是默认展开三层 chip）。

### 4.3 任务卡详情页（核心 UI）

详见 §5 任务卡 Spec。

---

## §5. 任务卡 Spec（最核心 UI）

### 5.1 任务卡数据结构

[patched-2026-05-24 ADR-002]：**任务卡不是新模型**。复用 firefly 现有 `task` 表（1 行 task = 1 张任务卡）+ `sopGraph`（西鸣 org 1 张 4 P0 Skill 接力 DAG）+ `sopRun`（每天 09:00 cron 创建 1 个 instance）。下面 `task_cards` 的扩展字段（`data_layer` / `judgment_layer` / `execution_layer` / `business_rules_used` / `human_checkpoints` / `data_sources`）**附加到 task.output jsonb 或新建 1-2 张关联表**（如 `business_rules` / `task_extension`，W1 Day 0 实施时按 task.ts/workflow.ts 完整 schema 决定）。不新建 task_cards 表。

```typescript
// 概念视图（实际落到 task + sopRun + task.output jsonb + business_rules 表）
// 旧版假设的 drizzle schema: task_cards（仅作概念示意，不真建表）
{
  id: uuid,
  type: 'daily-review' | 'manual' | 'scheduled-task',
  title: string,                          // "今日抖音日复盘 - 2026-05-23"
  status: 'pending' | 'running' | 'awaiting-review' | 'completed' | 'rejected',
  created_at: timestamp,
  created_by: 'system' | user_id,         // system = 自动触发
  assigned_role: 'operations' | 'marketing-director' | ...,

  // 三层结构（用户视角）
  data_layer: DataLayerState,
  judgment_layer: JudgmentLayerState,
  execution_layer: ExecutionLayerState,

  // 元数据
  business_rules_used: BusinessRule[],    // r4 第 1 维：显性化
  human_checkpoints: HumanCheckpoint[],   // r4 第 2 维：保留点
  data_sources: DataSource[],             // r4 第 3 维：来源标注
}

DataLayerState = {
  sources: [{ name: '飞书日复盘表', status: '✅', records: 28 }, ...],
  loaded_at: timestamp,
}

JudgmentLayerState = {
  chips: [
    { agent: 'operations-agent', skill: 'daily-review', status: '✅',
      confidence: 0.84, output_summary: 'ROI 异常 -23%', rules_used: [...] },
    { agent: 'operations-agent', skill: 'anomaly-detection', status: '✅', ... },
    { agent: 'operations-agent', skill: 'attribution', status: '✅', ... },
    { agent: 'marketing-director-agent', skill: 'marketing-evaluation', status: '⏳', ... },
  ],
  current_handoff: 'marketing-director-agent',  // 智能推荐下一棒（D-07）
}

ExecutionLayerState = {
  feishu_notifications: [...],
  case_archived: bool,        // V1 轻量 AI 中控
}

HumanCheckpoint = {
  step: 7,                                // PDF V2.2 §5.3 第 7 步
  required: true,                         // 强制必填
  options: ['accept', 'modify', 'reject'],
  reason: string | null,                  // 必填原因
  filled_by: user_id | null,
  filled_at: timestamp | null,
}
```

### 5.2 任务卡交互（核心 8 个动作）

| 动作 | 触发方式 | 权限 | 后端 |
|---|---|---|---|
| A1: 创建任务卡 | 顶部"我要做..." / 定时调度 | 任何登录用户 / system | INSERT task_card |
| A2: 看判断规则 | 点击 chip 上"查看规则" | 所有 | 渲染 `rules_used` |
| A3: 调阈值 | chip 内 inline edit | 运营 / 营销总监 | UPDATE rule threshold（仅本任务，不全局） |
| A4: 加备注 | 任务卡底部 textarea | 所有 | UPDATE comments |
| A5: 一键通过 chip | chip 上"✓"按钮（仅高置信度）| 角色匹配 | 状态 → completed + 跳下一 chip |
| A6: 重做某步 | chip 上"重做" | 角色匹配 | 触发 Agent 重跑该 Skill |
| A7: 提交给下一岗位 | "智能推荐 + 一键 confirm" 按钮 | 角色匹配 | A2A 消息发出 + 状态 → handoff |
| A8: 第 7 步采纳 | 底部 [采纳][修改][拒绝] + 原因 textarea | 营销总监（V1）| INSERT human_checkpoint + 状态 → completed |

### 5.3 状态机

```
pending → running → awaiting-review → completed
   ↓                       ↓
rejected                rejected
```

### 5.4 三层在任务卡的视觉规范

| 层 | 视觉位置 | 颜色 | 字体 |
|---|---|---|---|
| 📊 数据层 | 任务卡顶部 1/4 | 灰底蓝字 | 14px |
| 🧠 判断层 | 任务卡中部 2/4 | 白底，chip 自带状态色 | 14px + chip 18px |
| 🚀 执行层 | 任务卡底部 1/4 | 灰底深字 | 14px |

⛔ 不做 n8n 工作流图 / 节点连线 / agent 拓扑图（D-03）

---

## §6. 4 P0 Skill 详细规范

[patched-2026-05-24 ADR-005]：4 P0 Skill **不在 `lib/skills/ximing-planA/` 建子目录代码文件**。每个 Skill 是 `skills` 表的 1 行（source='company', orgId=西鸣 orgId），`body` 字段 = markdown（含规则 + 步骤 + 输出格式），通过 `ensureBaselineSkills` 模式幂等注入 + `scripts/seed-ximing-planA.ts`。Skill 调用通过 `lib/ai/tools.ts` 在 runtime LLM tool call 执行。下面每个 Skill 的"输入/输出/业务规则/置信度"字段 = Skill body markdown 内容；业务规则字段（R-ANO-* / R-CAU-* / R-MAR-*）通过运行时 fetch `business_rules` 表注入 prompt context（ADR-006）。

### 6.1 Skill 1: 日复盘解读（运营 Agent · Skill）

| 项 | 内容 |
|---|---|
| 输入 | 飞书日复盘表（近 30 天 / 28 字段）+ 抖音后台数据 |
| 输出 | 当日复盘摘要（GMV / ROI / CTR / 转化 / 进房率 关键指标 + 对比基线 + 异常初步标记）|
| 业务规则 | 字段口径文档（CONFIRM-01 待补，V1 用默认假设）|
| 人工保留点 | 无（信息整理层） |
| 置信度计算 | 数据完整度（28 字段缺失 < 3 = 0.9，缺失 3-10 = 0.6，缺失 > 10 = 0.4）|

### 6.2 Skill 2: 异常识别（运营 Agent · Skill）

| 项 | 内容 |
|---|---|
| 输入 | Skill 1 输出 + 历史 30 天基线 |
| 输出 | 异常清单（每条含：指标 / 偏离方向 / 幅度 / 触发规则）|
| 业务规则 | R-ANO-01 到 R-ANO-05（详见 01.5-user-research §3.1）|
| 阈值可调 | ✅ chip 内 inline edit |
| 置信度计算 | 偏离幅度越大、规则越简单 = 置信度越高 |

### 6.3 Skill 3: 归因（运营 Agent · Skill）

| 项 | 内容 |
|---|---|
| 输入 | Skill 2 输出 + 动作记录 + 营销日历 |
| 输出 | 6 维归因草稿（每维度：因子 + 占比 + 证据 + 置信度）|
| 业务规则 | R-CAU-01 到 R-CAU-06 |
| 人工保留点 | 6 维占比可改、可加备注 |
| 关键约束 | 输出"营销判断请求"而非"营销结论"（PDF §7.1 边界）|

### 6.4 Skill 4: 营销策略竞争力评估（营销总监 Agent · Skill）

| 项 | 内容 |
|---|---|
| 输入 | 运营 Agent 全部输出 + 巨量算数 / 评论 / 竞对样本 |
| 输出 | 5 维竞争力评估（卖点 / 人群 / 价格 / 表达 / 场景）+ 方向建议 |
| 业务规则 | R-MAR-01 到 R-MAR-05 |
| 强制人工选项 | 若建议涉及 4 类强制人工项（预算/价格/活动/品类），强制 chip |
| 关键约束 | 输出"建议"而非"结论"（PDF §5.2）|

---

## §7. 后端：数据 schema + A2A 接力 + Skill 调度

### 7.1 Drizzle Schema 新增

[patched-2026-05-24 ADR-002]：不新建 7 张表。复用 firefly 现有 `task` / `sopGraph` / `sopRun` / `agentMessage`（a2a）/ 现 audit log 链；只新建 1-2 张关联表（`business_rules` 必建 + 可能的 `task_extension`），其余字段进 `task.output jsonb`。W1 Day 0 必须 Read `db/schema/task.ts` 和 `workflow.ts` 完整 schema 后再定 final schema。

```typescript
// web/lib/db/schema/ximing-planA.ts（修正版）
- business_rules (规则注册表，新建；ADR-006；字段：id, orgId, rule_type, name, threshold, source, min, max, version, scope = global | task_id, created_at)
- task_extension (可选新建，存复杂 jsonb 太大时拆出；W1 Day 0 决定)

// 复用 firefly 现有（不新建）
- task                ← 任务卡主体
- sopGraph / sopRun   ← 4 P0 Skill 接力 DAG + 每日 cron instance
- agentMessage        ← A2A 接力消息（复用，非新建 a2a_messages 表）
- skills              ← 4 P0 Skill 注入（source='company', orgId=西鸣，ADR-005）
- 现 audit log        ← 跑 trace + case archive 入口（W1 Day 0 verify 是否够用）
- task.output jsonb ← data_snapshots / human_checkpoints / data_sources 字段
```

### 7.2 A2A 接力消息格式（后端）

```typescript
// firefly 已有 A2A 协议，验证以下消息格式
{
  type: 'agent-handoff',
  from: 'operations-agent',
  to: 'marketing-director-agent',
  task_card_id: uuid,
  context: {
    previous_outputs: SkillOutput[],   // Skill 1/2/3 output 摘要
    data_refs: string[],               // 引用 ID，不传 payload（D-05）
    confidence: number,
    handoff_reason: string,            // "运营 Agent 完成归因草稿，请评估营销竞争力"
  },
  human_notes: string | null,          // 运营加的备注
  triggered_by: user_id,
}
```

**A2A 边界规则**（已对齐）：
- ⛔ 前端不渲染 A2A 消息
- ✅ chip 上只显示 status（✅/⏳/⌛/❌）+ 置信度
- ✅ chip 点开可看 "本次接力的上下文摘要"（不是消息流）

### 7.3 Skill 调度（Vercel AI Gateway）

```yaml
# [patched-2026-05-24 ADR-007]：LLM 模型统一 anthropic/claude-sonnet-4.6（不分 haiku / sonnet）。W4 中期评审若发现成本压力再评估切 haiku for daily-review。月度 LLM 成本预估上调 30-40%。
operations-agent:
  model: anthropic/claude-sonnet-4.6  # 统一 sonnet-4.6（ADR-007）
  skills:
    - daily-review
    - anomaly-detection
    - attribution
  prompt_template: web/lib/agents/operations-agent/prompt.md
  guardrails:
    - "不得给营销结论，只能输出营销判断请求"
    - "不得改预算/价格/品类"

marketing-director-agent:
  model: anthropic/claude-sonnet-4.6  # 统一 sonnet-4.6（ADR-007）
  skills:
    - marketing-evaluation
  prompt_template: web/lib/agents/marketing-director-agent/prompt.md
  guardrails:
    - "不得拍预算金额，只能评估价格带竞争力"
    - "涉及 4 类强制人工选项时必须标红"
```

---

## §8. r4 三维落地清单（强制检查）

| r4 维 | 在 PRD 哪里落地 | 是否完成 |
|---|---|---|
| **第 1 维：业务规则显性化** | §5.2 A2 + A3（任务卡 chip 上看规则、调阈值）+ §6 每 Skill 业务规则字段 + §3.1-3.3 规则注册表 | ✅ |
| **第 2 维：人工保留点字段化** | §5.1 schema 中 `human_checkpoints` 字段 + §5.2 A8 第 7 步必填 + §6 每 Skill"人工保留点"字段 + §10 强制人工选项清单 | ✅ |
| **第 3 维：数据来源标注** | §5.1 schema 中 `data_sources` 字段 + §4.2 chip 上显示来源 + §7.2 A2A 引用 ID + §6 每 Skill 输入说明 | ✅ |
| 第 4 维（已废除）| UI 让位 task-first | ✅（不需要）|

---

## §9. 12 项 CONFIRM 待补清单（PRD 内嵌）

⚠️ **D-10 决策"边设计边补"，每项都标"默认假设 + 阻塞影响 + 补齐截止"**

| # | CONFIRM | V1 默认假设 | 阻塞影响 | 补齐截止 |
|---|---|---|---|---|
| 01 | 字段口径定义 | 用 PDF §6.1.4 默认口径文档 | 高（归因准确率从 70% 掉 40-50%）| W1 周二 |
| 02 | 数据接入方式 | 飞书 OpenAPI + 抖音后台 export | 高（不接入无法跑）| W1 周二 |
| 03 | 动作记录结构化 | V1 不强制，仅提示运营人工补 | 中（影响归因质量）| W2 |
| 04 | BI 数据接入 | V1 走 BI 看板 export，可后续接 API | 中 | W1 周二 |
| 05 | 异常定义阈值 | 用 §3.1 默认值 | 中（影响异常识别准确率）| W1 周五 |
| 06 | 归因 6 维定义 | 用 §3.2 默认 | 中（影响归因维度命中率）| W1 周五 |
| 07 | 营销竞争力 5 维 | 用 §3.3 默认 | 中（影响营销建议采纳率）| W2 |
| 08 | 爆款维度（V1 不上）| N/A | 低（PlanA 范围外）| - |
| 09 | 权限层 L1/L2/L3 | V1 默认 L2（建议提出），不做自动执行 | 高（决定 Agent 边界）| W1 |
| 10 | 反馈机制字段 | 第 7 步必填 采纳/修改/拒绝 + 原因 | 高（不填等于 Agent 无法迭代）| W1 |
| 11 | 校准样本数量 | 异常样本 5-10 / 归因 5-10 / 营销策略 5-10 | 中（影响 W4 中期评审）| W2 |
| 12 | 跨部门响应时效 | V1 默认 24h 内审，超时标红 | 低 | W2 |

---

## §10. 安全拦截清单（强制人工选项）

任务卡上**自动检测**以下 4 类场景，触发 ⚠️ 强制人工选项 chip：

| 检测规则 | 拦截行为 |
|---|---|
| Agent 输出含「预算 / 调预算 / 增预算 / 减预算」关键词 | 强制人工 chip 出现，必须人工拍板 |
| Agent 输出含「改价 / 价格调整 / 调整定价机制」 | 同上 |
| Agent 输出含「品类切换 / 调整品类组合 / 新增品类」 | 同上 |
| Agent 输出含「大促节奏 / 活动节奏 / 月度营销节奏」 | 同上 |

**加 Agent 边界 hard rule**（prompt level）：
- 运营 Agent prompt 包含「严禁输出营销结论。所有结论都必须改为『营销判断请求』格式」
- 营销总监 Agent prompt 包含「涉及预算/价格/品类/活动节奏的建议，输出时必须用『建议 + 强制人工拍板』前缀」

---

## §11. 时间线 + W1-W8 Milestone

| Week | 关键交付 | 阻塞依赖 |
|---|---|---|
| **W1** | 字段口径对齐 / 数据接入 / Drizzle schema / 三层 IA 骨架 | CONFIRM-01/02/04（业务方）|
| **W2** | 运营 Agent 3 Skill 跑通灰度（5-10 条历史样本）| CONFIRM-03/05/06/11 |
| **W3** | 任务卡 UI MVP + chip 接力 + 业务规则显性化 chip | UI 设计完成 |
| **W4** | 中期评审 ⛳ + 营销总监 Agent 启动 | CONFIRM-07/09 |
| **W5** | 营销总监 Skill + A2A 接力消息验证 | A2A 协议确认 |
| **W6** | 第 7 步人工 checkpoint + 强制人工选项 + 飞书 webhook | CONFIRM-10/12 |
| **W7** | 全链路闭环 + AI 中控轻量版（日志 + 案例存表）| - |
| **W8** | 整体验收 + Phase 2 启动评估 | - |

⚠️ **硬卡点**：W1 周二（字段口径 + 数据接入）未就绪 → 整体顺延 1-2 周

---

## §12. 非目标（V1 不做 - 重申）

详见 §2.2 "V1 不做"清单。这里 reiterate 3 个最容易越界的：

1. **不做 n8n 工作流编辑器**（任何形式）— 前端不画连线、节点、拓扑
2. **不做 A2A 消息可视化**（任何形式）— 后端日志只给开发者看，业务方看不到
3. **不做 V1 直接接入小红书 / Shopify**（PDF 明确只做抖音生态）

---

## §13. 风险 + 缓解

### R-01：12 项 CONFIRM 未回填（D-10 风险）

| 项 | 内容 |
|---|---|
| 严重度 | 高 |
| 缓解 | §9 内嵌默认假设 + Phase 1.5 §5 5 项校准动作 |
| 业务方阻塞 | W1 周二硬卡点 + 邮件问卷追 |
| 监控 | 每个默认假设字段在系统内显示「待 CONFIRM」标签 |

### R-02：W1 周二硬卡点

| 项 | 内容 |
|---|---|
| 严重度 | 高 |
| 缓解 | 启动会上明确告知业务方，PRD 同步附 12 项问卷 |
| 监控 | W1 D2 24h 倒计时 Slack/飞书提醒 |

### R-03：A2A 协议接力消息格式不覆盖

| 项 | 内容 |
|---|---|
| 严重度 | 中 |
| 缓解 | Phase 4 架构阶段 R1 检查（A2A 协议冲突） |
| Fallback | 必要时新增"agent-handoff"消息类型 |

### R-04：第 7 步反馈填写率 < 95%

| 项 | 内容 |
|---|---|
| 严重度 | 高（不填 = Agent 无法迭代）|
| 缓解 | 系统硬约束（不填不能 close 任务卡）+ 飞书提醒 |
| 监控 | 周 review 填写率 |

---

## §14. GAN 自检（7 redlines 检查）

按 GAN 引擎 7 redlines 自检本 PRD：

| Redline | 自检结果 |
|---|---|
| R1 业务规则隐含 | ❌ 无违规（§3 + §6 + §8 已显性化）|
| R2 人工节点缺失 | ❌ 无违规（§5 + §10 + §13.R4 已字段化）|
| R3 数据来源不可溯 | ❌ 无违规（§5.1 schema 含 data_sources，§7.2 引用 ID）|
| R4 A2A 暴露到 UI | ❌ 无违规（§7.2 明确 ⛔ 不渲染）|
| R5 n8n 工作流形式 | ❌ 无违规（§12 反复 reiterate）|
| R6 Agent 越界（特别 V1 PlanA）| ❌ 无违规（§10 + §6.3 + §6.4 已 hard rule）|
| R7 不可测试的成功指标 | ❌ 无违规（§1 7 个指标均可量化）|

**⚠️ 完整 GAN（adversarial reviewer）将在 PM 走完 ⛳ 关卡 1 后跑 Phase 2.5**。本节是轻量自检。

---

## §15. 关卡 1：3 选项 + 批数选择（明早 PM 走）

PRD 草稿完成。等待 PM 关卡 1 决策：

### 选项 A：✅ 通过（推荐）
- 三层架构 + 4 Skill 范围 + 12 项 CONFIRM 处理策略均接受
- 进入 Phase 2.5 方案发散评估 + 完整 GAN

### 选项 B：🔄 局部调整
- 整体方向 OK，但某些字段（如阈值默认值 / V1 范围）要改
- 现场 inline 改后重新走

### 选项 C：❌ 整体重做
- PRD 方向有误，需 Phase 1 重跑
- 触发 R3 红线，整理误判原因

### 批数选择（通过后）
| 批次 | 含义 | 适合场景 |
|---|---|---|
| 单批 | 一次跑完 Phase 2.5 → Phase 12（夜间一晚到位）| 改动可控、信任高 |
| 2 批 | 拆分 W1-W4 / W5-W8 两批跑 | 想中途 review |
| 3 批 | 拆分 Phase 2.5-5 / Phase 6-10 / Phase 11-12 三批 | 风险敏感 |
