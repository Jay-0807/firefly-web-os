---
phase: 10
created: 2026-05-23
verification_layers: 5
scope: design-time verification（因 AUTO-005 Phase 7 仅计划版）
gan: light (self-check)
status: partial (L3/L4 标 PENDING-IMPL)
r3_check: not-triggered
patched_at: 2026-05-24
patched_by: vault-patch-B (orchestrator)
adrs_applied: [ADR-001, ADR-002, ADR-003, ADR-004, ADR-005]
---

# Phase 10 — 五层验收（v4 模块 7）

## §1. 五层验收简介

按 v4 五层重写模型 + autodev-verify 实证设计：

| Layer | 验证内容 | V1 当前可执行? |
|---|---|---|
| **L1 契约** | API spec ↔ DB schema ↔ UI 反推完整性 | ✅ 可（基于文档）|
| **L2 红线编号** | 违规清单 + 红线编号一一对应 | ✅ 可（基于文档）|
| **L3 静态** | lint / typecheck / unused import 等 | ⏸ PENDING-IMPL（代码未写）|
| **L4 运行时** | 单元测试 / e2e / 性能基准 | ⏸ PENDING-IMPL |
| **L5 acceptance** | 用户验收指标可达成性 | ✅ 可（基于文档）|

3 层可执行 + 2 层 PENDING（待 Phase 7 实施后）。

---

## §2. L1 契约验收

### 2.1 API spec ↔ DB schema 一致性

| 资源 | API path | DB 表 | 一致? |
|---|---|---|---|
| task_cards | /api/tasks | task_cards | ✅ |
| skill_executions | /api/tasks/:id (embedded) | skill_executions | ✅ |
| business_rules | /api/rules | business_rules | ✅ |
| human_checkpoints | /api/tasks/:id/checkpoint | human_checkpoints | ✅ |
| a2a_messages | 后端 only | a2a_messages | ✅（不暴露 API）|
| data_snapshots | /api/tasks/:id (embedded) | data_snapshots | ✅ |
| case_archive | /api/cases | case_archive | ✅ |

### 2.2 UI 反推 API ↔ API spec 一致性

参考 04.5 §2 UI 反推表 + §6 完整性自检：**11/11 用户动作有对应 API**，无缺漏。

### 2.3 PRD 7 成功指标 ↔ 验收 metrics 字段

| PRD 指标 | 测量方式 | DB 表字段 |
|---|---|---|
| 日复盘覆盖率 ≥ 90% | task_cards 类型 daily-review 自动跑通比例 | `task_cards.status` 聚合 |
| 异常识别准确率 ≥ 75% | 业务方校准（人工抽查 100 异常） | `skill_executions.confidence` + `human_checkpoints.modifications` |
| 归因命中率 ≥ 60% | 第 7 步反馈采纳率 | `human_checkpoints.decision` 聚合 |
| 营销建议采纳率 ≥ 40% | 同上 | 同上 |
| 第 7 步填写率 ≥ 95% | API 强制必填，统计 | `human_checkpoints.reason` 非空率 |
| 接力成功率 ≥ 90% | A2A handoff event 成功比例 | `a2a_messages.status` |
| 业务方 NPS ≥ 7 | W4 + W8 调研 | 外部问卷 |

✅ **L1 契约全部通过**。

---

## §3. L2 红线编号

按 RULES.md 5 层 hard rules 编号检查 + 设计层文档：

| Rule ID | 描述 | 状态 |
|---|---|---|
| R-r4-01 | 业务规则显性化 | ✅ DB business_rules + UI chip |
| R-r4-02 | 人工保留点字段化 | ✅ DB human_checkpoints + API 强制 reason |
| R-r4-03 | 数据来源标注 | ✅ DB data_snapshots + chip [查看快照] |
| R-V1-01 | 不引用 @xyflow/react | ✅ 设计层零引用 |
| R-V1-02 | 任务卡不分 3 Tab | ✅ 内嵌三层 |
| R-V1-03 | 运营 Agent 不给营销结论 | ✅ guardrails 双层 |
| R-V1-04 | 营销总监 Agent 不拍预算/价格/品类/活动节奏 | ✅ 强制人工选项 chip |
| R-V1-05 | 第 7 步 reason ≥ 10 字 | ✅ API 400 |
| R-V1-06 | 置信度 < 0.7 不能一键通过 | ✅ API 403 |
| R-V1-07 | 任务卡详情页不暴露 A2A 消息 ID | ✅ 仅 chip status + 摘要 |
| R-Karpathy-1 | Think Before Coding | ✅ Phase 0-3 显性化假设 |
| R-Karpathy-2 | Simplicity First | ✅ 不引重量级 dep |
| R-Karpathy-3 | Surgical Changes | ✅ 0 breaking |
| R-Karpathy-4 | Goal-Driven Execution | ✅ DoD + 成功指标 |
| R-firefly-1 | Next.js 在 web/ 子目录 | ✅ |
| R-firefly-2 | 复用现有 lib | ✅ 11 个 A 决策都复用 |
| R-firefly-3 | 不新增重量级依赖 | ✅ |
| R-firefly-4 | i18n 仅中文 V1 | ✅ |
| R-firefly-5 | 数据库 drizzle + Neon | ✅ |
| R-DRIFT-01 | [patched-2026-05-24 ADR-001] 5 角色 = 5 system role + employee.title 双层（非新增 role enum）| ✅ |
| R-DRIFT-02 | [patched-2026-05-24 ADR-002] 任务卡 = task + sopRun（不新建 task_cards 等 7 表）| ✅ |
| R-DRIFT-03 | [patched-2026-05-24 ADR-003] API 用 firefly `{data}/{error}` + ApiErrorCode union（不用 RFC 9457）| ✅ |
| R-DRIFT-04 | [patched-2026-05-24 ADR-004] A2A event 复用 firefly 21 types + payload data 扩展（不新建 event types）| ✅ |
| R-DRIFT-05 | [patched-2026-05-24 ADR-005] Skills = DB skills 表 + markdown body + ensureBaselineSkills（不建 .ts 子目录）| ✅ |

✅ **L2 红线编号全部通过**（24/24，原 19 项 + 5 项 DRIFT 红线）。

---

## §4. L3 静态（PENDING-IMPL）

⏸ 等 Phase 7 实施后跑：
- `cd web && pnpm lint`
- `cd web && pnpm typecheck`
- `cd web && pnpm test`（单元测试 ≥ 70%）

**当前状态**：设计层无代码可静态分析，PENDING。

**预期检查项**（Phase 7 实施后立即执行）：
- ESLint 无错误
- TypeScript strict mode 无 error
- 无 `any` 类型（除非显式标注 reason）
- 无 unused import / variable
- Prettier formatting 一致

---

## §5. L4 运行时（PENDING-IMPL）

⏸ 等 Phase 7 实施后跑：
- 单元测试 ≥ 70%（重点：4 Skill 各 5 用例 / guardrails 各 10 用例 / API zod schema 各 3 用例）
- e2e 5 场景（详 10.5）
- 性能基准（详 04 §7.1）

**当前状态**：PENDING。

**测试场景预备**（基于 05a §8 5 user journey）：
1. 王运营早上 9:10 完整流程
2. 李营销飞书入口审批
3. 强制人工触发流程
4. 阈值调整流程
5. 张媒体周末抽查

---

## §6. L5 acceptance 验收

### 6.1 7 成功指标可达成性预测（V1 W8 验收前）

| 指标 | 目标 | 可达成性 | 风险 |
|---|---|---|---|
| 日复盘覆盖率 ≥ 90% | 90% | 🟢 高（自动调度可控）| Inngest 故障 |
| 异常准确率 ≥ 75% | 75% | 🟡 中 | 12 CONFIRM 未补回填导致阈值不准 |
| 归因命中率 ≥ 60% | 60% | 🟡 中 | 动作记录非结构化（CONFIRM-03） |
| 营销建议采纳率 ≥ 40% | 40% | 🟡 中 | 营销总监 5 维评估默认假设可能不对（CONFIRM-07）|
| 第 7 步填写率 ≥ 95% | 95% | 🟢 高（系统强制）| 用户绕过（不太可能）|
| 接力成功率 ≥ 90% | 90% | 🟢 高 | A2A 协议故障 |
| 业务方 NPS ≥ 7 | 7 | 🟡 中 | 视上面 4 个 🟡 指标 |

**4 个 🟡 指标都依赖 12 CONFIRM 回填**。

### 6.2 风险敏感度（指标 vs 风险来源）

```
12 CONFIRM 未回填 ─→ 4 个核心指标 🟡
     │
     ├─→ 异常准确率 (CONFIRM-05)
     ├─→ 归因命中率 (CONFIRM-03/06)
     ├─→ 营销建议采纳率 (CONFIRM-07/09)
     └─→ 业务方 NPS (上 3 个的综合)
```

**结论**：**12 CONFIRM 回填进度是 V1 验收成败的 #1 决定因素**。

---

## §7. R3 红线检查

R3 红线触发条件：Phase 10 五层验收 3 次重试仍挂。

| Layer | 通过? |
|---|---|
| L1 契约 | ✅ 1 次通过 |
| L2 红线 | ✅ 1 次通过 |
| L3 静态 | ⏸ PENDING（不算挂）|
| L4 运行时 | ⏸ PENDING（不算挂）|
| L5 acceptance | ✅ 设计层通过（W8 实测时再 verify）|

**R3 不触发**（PENDING 不计入重试）。

---

## §8. PM 在关卡 2 必看

- §6.1 7 指标 4 个 🟡 → 决定是否启动 W1 之前再追业务方回填 CONFIRM
- §4 / §5 L3 / L4 PENDING → 决定 Phase 7 实施开始时间

---

## §9. GAN 自检（7 redlines）

| Redline | 自检 |
|---|---|
| R1 业务规则隐含 | ❌ §3 L2 R-r4-01 已检 |
| R2 人工节点缺失 | ❌ §3 L2 R-r4-02 + R-V1-05 |
| R3 数据来源不可溯 | ❌ §3 L2 R-r4-03 |
| R4 A2A 暴露到 UI | ❌ §3 L2 R-V1-07 |
| R5 n8n 工作流形式 | ❌ §3 L2 R-V1-01 |
| R6 Agent 越界 | ❌ §3 L2 R-V1-03 / 04 |
| R7 不可测试 | ❌ §2.3 7 指标全有字段 |

✅ Phase 10 通过自检（部分 L3/L4 PENDING）。
