---
phase: 6
created: 2026-05-23
gan: light (self-check)
acceptance_criteria_per_task: enforced
status: completed
patched_at: 2026-05-24
patched_by: vault-patch-B (orchestrator)
adrs_applied: [ADR-001, ADR-002, ADR-003, ADR-004, ADR-005, ADR-007]
---

# Phase 6 — 任务分解 & W1-W8 排期

## §1. 任务分解原则

- **每任务 1-3 天工作量**（避免大任务）
- **每任务必有 acceptance criteria**（GAN R7 要求 - 可测试性）
- **按依赖关系排序**：W1 硬卡点优先 / Skill 先于 API / API 先于 UI
- **同周任务可并行** where possible

## §2. W1-W8 Milestone 概览

| Week | 主线 | 阻塞依赖 | 任务数 |
|---|---|---|---|
| **W1** | 字段口径 + 数据接入 + schema | CONFIRM-01/02/04（业务方）| 8 |
| **W2** | 运营 Agent 3 Skill | CONFIRM-03/05/06/11 + W1 完成 | 6 |
| **W3** | 任务卡 UI + chip 接力 | W2 部分完成 | 7 |
| **W4** | 中期评审 + 营销总监 Agent 启动 | W3 完成 + CONFIRM-07/09 | 5 |
| **W5** | 营销总监 Skill + A2A 接力 | W4 完成 | 5 |
| **W6** | 第 7 步 + 强制人工 + 飞书 | CONFIRM-10/12 | 6 |
| **W7** | 全链路 + AI 中控轻量版 | - | 5 |
| **W8** | 整体验收 | - | 3 |
| **合计** | | | **~45 任务** |

---

## §3. W1 任务清单（字段口径 + 数据接入）

### T-W1-01 · 业务方对齐会 + 12 CONFIRM 问卷
- **类型**：业务/PM 任务
- **DoR**：PM 已拉群 + 业务方确认开会
- **DoD（acceptance）**：12 项 CONFIRM 中至少 8 项有明确回答，剩余有 owner + ETA
- **依赖**：无
- **owner**：PM

### T-W1-02 · 字段口径 vX 文档定型
- **类型**：业务+开发
- **DoD**：飞书表 28 字段 / 抖音后台关键指标 / 动作记录格式 三份文档定稿；CONFIRM-01 ✅
- **依赖**：T-W1-01
- **owner**：数据团队

### T-W1-03 · Drizzle schema 设计（~~7 个新表~~ → 1-2 张关联表）
- **类型**：开发
- [patched-2026-05-24 ADR-002]：原假设 7 张新表 → 修正为 1-2 张。**W1 Day 0 必先 Read `db/schema/task.ts` 和 `workflow.ts` 完整 schema**，再决定哪些字段进 task.output jsonb / 哪些进新建关联表。
- **DoD**：
  - `business_rules` 表 schema 完成（id, orgId, rule_type, name, threshold, source, min, max, version, scope = global | task_id, created_at）
  - 可选 `task_extension` 表（当 task.output jsonb 太复杂时拆出）
  - drizzle-kit generate 通过
  - 复用 firefly 现有 `task` / `sopGraph` / `sopRun` / `agentMessage` / audit log（不重建）
  - 与修正后的 04-architecture §3.1 一致
- **依赖**：T-W1-02 + Read firefly `db/schema/task.ts` + `workflow.ts`
- **owner**：后端

### T-W1-04 · 数据源 connector 接入：飞书 OpenAPI
- **类型**：开发
- **DoD**：
  - `lib/data-sources/feishu-sheet.ts` 可读日复盘表
  - 实际拉一份测试数据成功
  - 失败降级：手动 CSV 上传备份
- **依赖**：T-W1-02 + 飞书 token
- **owner**：后端

### T-W1-05 · 数据源 connector 接入：抖音后台
- 同 T-W1-04，针对抖音

### T-W1-06 · 数据源 connector 接入：巨量算数 + 评论
- 同 T-W1-04，针对巨量算数 + 评论收集

### T-W1-07 · `lib/auth/provisioning.ts` 为西鸣 org 注入 5 employees + role 映射
- [patched-2026-05-24 ADR-001]：**不新增 RBAC 表 / 不新增 5 个 role enum**。复用 firefly 现有 5 system role（owner/admin/manager/employee/auditor）+ `employee.title` 字段双层。
- **DoD**：
  - `lib/auth/provisioning.ts` 为西鸣 org 注入 5 employees：
    - CEO = `owner` + title="CEO"
    - 营销总监 = `manager` + title="营销总监"
    - 新媒体中心负责人 = `manager` + title="新媒体中心负责人"
    - 运营 = `employee` + title="运营"（**不能** review task，PRD §10 强制人工）
    - AI 中控负责人 = `admin` + title="AI 中控负责人"
  - 5 个测试用户创建成功
  - 关键权限（task.review / agent.activate / audit.export 等）按 firefly 现有 RBAC 工作正常

### T-W1-08 · iteration-vault → docs/ 同步 + W1 周二准备完成
- **DoD**：业务方拿到「字段口径文档 + 数据接入示意 + 12 CONFIRM 问卷」三件套；硬卡点确认通过

---

## §4. W2 任务清单（运营 Agent 3 Skill）

[patched-2026-05-24 ADR-005]：T-W2-01..03 **不建 .ts Skill 代码文件**，改为通过 `scripts/seed-ximing-planA.ts` 注入 DB `skills` 表（source='company', orgId=西鸣 orgId, body=markdown 内容含规则 + 步骤 + 输出格式）+ `ensureBaselineSkills` 模式。Skill 调用通过 `lib/ai/tools.ts` runtime LLM tool call 执行。业务规则字段 R-ANO-* / R-CAU-* / R-MAR-* 通过运行时 fetch `business_rules` 表注入 prompt context（ADR-006）。

### T-W2-01 · 日复盘解读 Skill（DB 注入）
- **DoD**：
  - `scripts/seed-ximing-planA.ts` 中定义 daily-review skill 的 markdown body（输入 / 任务 / 业务规则引用 / 输出格式 / Hard Rules）
  - `ensureBaselineSkills` 幂等注入到 `skills` 表（source='company', orgId=西鸣）
  - 输入飞书日复盘表（28 字段）+ 抖音后台数据
  - 输出当日复盘摘要 + 关键指标对比基线
  - 置信度计算（基于数据完整度）
  - 集成测试 5 用例（含缺失字段、异常数据、正常数据等）

### T-W2-02 · 异常识别 Skill（DB 注入）
- **DoD**：
  - markdown body 含 R-ANO-01..05 规则引用（运行时 fetch business_rules 表）
  - 输入 daily-review 输出
  - 输出异常清单（每条含触发规则 + 置信度）
  - 集成测试 5 用例

### T-W2-03 · 归因 Skill（DB 注入）
- **DoD**：
  - markdown body 含"严禁输出营销结论，只能输出营销判断请求"hard rule
  - 输入异常清单 + 动作记录 + 营销日历
  - 输出 6 维归因草稿
  - 边界检测（越界 prompt 触发警报）
  - 集成测试 5 用例（含越界 prompt 测试）

### T-W2-04 · 运营 Agent 编排（Inngest fn）
- [patched-2026-05-24 ADR-002 + ADR-004]：写 firefly 现 audit log / sopRun trace（不写新建 skill_executions 表）；event 复用 firefly 21 types（`task.status_changed` 含 data.newStatus='skill-X-completed'）。
- **DoD**：
  - `lib/inngest/agents/operations-agent.ts` 通过 sopRun + lib/ai/tools.ts 串行调用 3 Skill
  - trace 写入现 audit log / sopRun
  - emit `task.status_changed` event（payload data 含 skill + confidence）
  - 集成测试：跑通完整 daily-review→anomaly→attribution 链

### T-W2-05 · 运营 Agent prompt 模板 + guardrails
- [patched-2026-05-24 ADR-007]：Agent 模型统一 `anthropic/claude-sonnet-4.6`（不分 haiku / sonnet）。
- **DoD**：
  - `lib/agents/operations-agent/prompt.md` 含 6 条 hard rules
  - Agent 配置 model = `anthropic/claude-sonnet-4.6`
  - `lib/agents/operations-agent/guardrails.ts` 双层拦截
  - 越界 prompt 测试 ≥ 10 个用例通过

### T-W2-06 · 业务规则注册表 + DB 表
- [patched-2026-05-24 ADR-006]：业务规则 = DB `business_rules` 表（**新建**，ADR-002 唯一必建表之一） + Skill body markdown 中引用（不重复定义）。运行时 Skill 调用前 fetch 规则注入 prompt context。
- **DoD**：
  - DB 表 `business_rules` 创建 + 填充 R-ANO-01..05 + R-CAU-01..06（共 11 条）
  - 通过 `scripts/seed-ximing-planA.ts` 注入
  - Skill body markdown 中含"规则参见 business_rules WHERE rule_type='anomaly'"引用模式
  - API GET /api/rules 返回 firefly `{data}/{error}` 格式
  - 阈值改动**热更新**（改 DB → 立即生效，不需 deploy）

---

## §5. W3 任务清单（任务卡 UI + chip 接力）

### T-W3-01 · 3 工作区 layout + 顶部导航
- **DoD**：`app/(workspaces)/layout.tsx` + `components/workspaces/top-nav.tsx` 完成；3 工作区可切换；**默认进入 /execution（执行中心）**；视觉与 05a §2 一致

### T-W3-02 · 任务卡列表页（默认页 = 执行中心）
- **DoD**：`app/(workspaces)/execution/page.tsx` 通过；列表三态实现（empty/error/loading）；视觉与 05a §3 一致；**每张卡默认只显示数据摘要 + 推荐动作两栏，判断逻辑默认折叠**

### T-W3-03 · 任务卡详情页
- **DoD**：`app/(workspaces)/execution/tasks/[id]/page.tsx`；三层 section 渲染；视觉与 05a §4 一致

### T-W3-04 · `<Chip>` 核心组件
- **DoD**：`components/task-card/chip.tsx`；4 状态色（绿/黄/红/灰）；置信度 inline；点开看规则；a11y label 完成

### T-W3-05 · `<ChipRuleInlineEdit>` 阈值编辑
- **DoD**：inline edit 阈值；scope 选择（仅本任务 / 全局）；改后 PUT /api/rules/:id

### T-W3-06 · SSE chip 状态推送
- **DoD**：`app/api/tasks/[id]/stream/route.ts` 推 task.skill-completed event；前端 use-event-stream 接收 → chip 状态更新

### T-W3-07 · `<HandoffRecommend>` 智能推荐接力
- **DoD**：UI 显示推荐接力对象 + [一键接力] 按钮；POST /api/tasks/:id/handoff

---

## §6. W4 任务清单（中期评审 + 营销总监 Agent 启动）

### T-W4-01 · W3 中期评审
- **DoD**：业务方看到 W1-W3 灰度版本；接受/反馈记录

### T-W4-02 · 营销策略竞争力评估 Skill（DB 注入，ADR-005）
- [patched-2026-05-24 ADR-005]：不建 .ts 代码文件。通过 `scripts/seed-ximing-planA.ts` 注入 DB skills 表（source='company', orgId=西鸣），body markdown 含 5 维评估步骤 + R-MAR-01..05 规则引用。
- **DoD**：5 维评估（R-MAR-01..05）markdown body 完成 + 集成测试 + 强制人工选项关键词检测内嵌

### T-W4-03 · 营销总监 Agent prompt + guardrails
- **DoD**：强制人工选项关键词检测（预算/价格/品类/活动节奏）；越界测试通过

### T-W4-04 · 营销总监 Agent 编排（Inngest fn）
- **DoD**：调用 marketing-evaluation Skill；emit checkpoint-required event

### T-W4-05 · 业务规则 R-MAR + R-CONF 注册
- **DoD**：补充 9 条规则到 registry + DB

---

## §7. W5 任务清单（A2A 接力消息）

[patched-2026-05-24 ADR-004]：**不扩展新 event types**。复用 firefly 现有 21 types + payload data 字段扩展。

### T-W5-01 · A2A 接力 event 复用现有 21 types
- [patched-2026-05-24 ADR-004]：原"扩展 9 个 event types" → 修正为复用现有 21 types。**不改 event-bus.ts**。
- **DoD**：
  - 西鸣接力场景全部映射到 firefly 现有 event（`task.submitted` / `task.status_changed` / `a2a.message.created` / `a2a.message.approved` / `hitl.pending_action` / `employee.notification` / `a2a.deadlock_detected`）
  - 各场景 payload data 字段扩展子字段（如 type='handoff-recommended' / actionType='checkpoint-7'）
  - 与现有 a2a-deadlock 兼容

### T-W5-02 · 接力流端到端测试
- **DoD**：运营 Agent 完成 → handoff event → 营销总监 Agent 启动 → 全链路 < 60s

### T-W5-03 · A2A 死锁检测复用 + V1 测试
- **DoD**：复用 lib/a2a-deadlock.ts；V1 单向链通过死锁检测

### T-W5-04 · 上下文摘要 transfer 验证
- [patched-2026-05-24 ADR-002 + ADR-004]：写 firefly 现有 `agentMessage` 表（不新建 a2a_messages 表）。
- **DoD**：A2A 消息只传引用 ID，不传 payload；firefly `agentMessage` 表正确写入

### T-W5-05 · 接力 UI 集成测试
- **DoD**：T-W3-07 的 UI 触发 T-W5-01 的后端流；端到端 e2e 通过

---

## §8. W6 任务清单（第 7 步 + 强制人工 + 飞书）

### T-W6-01 · `<HumanCheckpoint>` 组件
- **DoD**：第 7 步表单 UI + reason 字段必填 ≥ 10 字 + 提交 POST /api/tasks/:id/checkpoint

### T-W6-02 · API: POST /api/tasks/:id/checkpoint
- [patched-2026-05-24 ADR-002 + ADR-003]：写 task.output jsonb（或 task_extension 表）；返回 firefly `{data}/{error}` 格式。
- **DoD**：reason < 10 字返回 `{ error: { code: 'CHECKPOINT_REASON_REQUIRED', message, details } }` (HTTP 400)；写 task.output jsonb（不写新建 human_checkpoints 表）

### T-W6-03 · 强制人工选项关键词检测
- **DoD**：Agent 输出含 4 类关键词 → 自动激活 ForceHumanOptionChip；强制人工选项审计表

### T-W6-04 · `<ForceHumanOptionChip>` 组件
- **DoD**：检测到强制人工后 chip 自动出现；选项 [我现在拍板 / 升级到 CEO / 暂搁置]

### T-W6-05 · 飞书 webhook 通知
- **DoD**：`lib/feishu/webhook.ts` + 通知模板；checkpoint-required 自动触发飞书消息

### T-W6-06 · 通知模板 4 个
- **DoD**：task-completed / handoff-needed / checkpoint-needed / overdue 4 个模板可用

---

## §9. W7 任务清单（全链路 + AI 中控轻量版）

### T-W7-01 · 完整任务卡 lifecycle 端到端测试
- **DoD**：从 task.created → ... → task.completed 全流程通过；< 5min 总时长

### T-W7-02 · AI 中控轻量版：案例归档
- [patched-2026-05-24 ADR-002]：复用 firefly 现有 audit log（**不新建 case_archive 表**）；W1 Day 0 verify audit log 是否够用，不够时改用 task.output jsonb / task_extension。
- **DoD**：`lib/case-archive/lite-archiver.ts` 写 firefly 现有 audit log；task `status_changed → completed` 自动归档

### T-W7-03 · Agent 监控 dashboard
- **DoD**：`app/(workspaces)/execution/monitors/page.tsx` read-only dashboard；Inngest 数据可视化

### T-W7-04 · 执行中心 4 个子页面
- **DoD**：飞书通知 / 案例库 / Agent 监控 / 强制人工审计 4 页面完成

### T-W7-05 · 数据中心 3 个子页面
- **DoD**：数据源状态 / 字段口径 / 数据快照 3 页面完成

---

## §10. W8 任务清单（整体验收）

### T-W8-01 · 7 个 V1 成功指标测量
- **DoD**：覆盖率 / 准确率 / 命中率 / 采纳率 / 填写率 / 接力成功率 / NPS 7 个指标全部测出 + 与 PRD §1 对照

### T-W8-02 · 真人用户验收（Phase 10.5 集成）
- **DoD**：3-5 真实用户跑通日复盘场景；NPS ≥ 7

### T-W8-03 · Release notes + 上线
- **DoD**：[11-release-notes.md](11-release-notes.md) + 部署 vercel + 用户公告

---

## §11. 任务依赖图（高层）

```
T-W1-01 (业务对齐) ──┬─→ T-W1-02 (字段口径)
                      ├─→ T-W1-03 (schema)
                      └─→ T-W1-04..06 (data sources)
                                │
T-W1-07 (rbac) ──────────────────┤
                                  ▼
                          T-W2-01..06 (运营 Agent + 3 Skill + 规则注册表)
                                  │
                                  ▼
                          T-W3-01..07 (UI + chip + SSE + handoff)
                                  │
T-W4-01 (中期评审)─────────────────┤
                                  ▼
                          T-W4-02..05 (营销总监 Agent + Skill)
                                  │
                                  ▼
                          T-W5-01..05 (A2A 接力)
                                  │
                                  ▼
                          T-W6-01..06 (第 7 步 + 飞书)
                                  │
                                  ▼
                          T-W7-01..05 (全链路 + 中控 + 子页面)
                                  │
                                  ▼
                          T-W8-01..03 (验收 + Release)
```

---

## §12. GAN 自检（7 redlines）

| Redline | 自检 |
|---|---|
| R1 业务规则隐含 | ❌ T-W2-06 业务规则注册表 + T-W4-05 规则补充 |
| R2 人工节点缺失 | ❌ T-W6-01..04 第 7 步 + 强制人工 全部独立任务 |
| R3 数据来源不可溯 | ❌ T-W1-04..06 + T-W7-02 案例归档 |
| R4 A2A 暴露到 UI | ❌ T-W5-* 全部后端，无 UI 任务 |
| R5 n8n 工作流形式 | ❌ T-W3-* UI 任务全部基于 chip，不画图 |
| R6 Agent 越界 | ❌ T-W2-05 + T-W4-03 双层 guardrails 测试 |
| R7 不可测试 | ❌ 每个任务有明确 DoD |

✅ Phase 6 通过自检。
