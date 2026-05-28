---
date: 2026-05-24
scope: vault history/2026-05-23-ximing-planA-three-layer/ 24 文档需要的局部 patch 清单
status: 待 PM 起床决定是否执行（autonomous 默认 = 列清单，不自动 patch history）
---

# vault history/ 24 文档局部 patch 清单

⚠️ **重要**：vault history/ 内的文档**已归档**（关卡 2 通过时的快照）。原则上不动归档。但 W1 实施会读这些文档作为权威设计源——读到错误信息会直接影响代码。

## §1. 处理策略选项

| 选项 | 含义 | 推荐? |
|---|---|---|
| A. 不动 history，写"alignment-corrections.md" 单独文件 | history 保持原貌；W1 读两份文档（原 + 修正）| ✅ 最保守 |
| B. 在 history 内 patch（更新内容 + 加 "patched-2026-05-24" 标记）| W1 读单份文档；历史完整性破坏 | 中风险 |
| C. 全部重写 vault，把 history 移到 v1，新写 v2 | 工作量大；版本化清晰 | 重风险 |

**当前 autonomous 决策**：选 **A**（最保守，等 PM 起床确认）。

---

## §2. 详细 patch 清单（按文档）

### 02-PRD.md（5 处）

| §位置 | 问题 | 修正 |
|---|---|---|
| §3 用户故事 5 角色 | 角色名 operations / marketing-director 等 | 映射到 firefly system role + employee.title（详 ADR-001）|
| §5.1 task_cards schema | 假设新建 task_cards 表 | 改为 task 表 + sopRun + metadata jsonb 扩展（ADR-002）|
| §6.1-6.4 4 P0 Skill 实现 | 假设 lib/skills/ximing-planA/ 子目录 | 改为 DB skills 表 + markdown body + ensureBaselineSkills（ADR-005）|
| §7.1 Drizzle schema 新增 7 表 | 新建 7 表过多 | 改为 1-2 个新关联表（business_rules + 可能的 task_extension）|
| §7.3 LLM 模型路由 | haiku/sonnet 混用 | 统一 sonnet（ADR-007）|

### 03-impact-analysis.md（3 处）

| §位置 | 问题 | 修正 |
|---|---|---|
| §2.2 lib/skills/ximing-planA/ 子目录 | 不应建 | 改为 DB seed script `scripts/seed-ximing-planA.ts`（ADR-005）|
| §2.4 API routes | 假设新建 11 个 path | 部分可能复用现有 task routes，详 W1 实施 day 0 verify |
| §4.1 7 张新增表 | 过多 | 改为 1-2 张关联表（ADR-002）|

### 04-architecture.md（4 处）

| §位置 | 问题 | 修正 |
|---|---|---|
| §3.1 整体架构图 | UI 部分默认页错（已 R4 修过部分）+ task 模型错 | 标注 task = firefly 现有 + 默认页 = 执行中心 |
| §4 A-04 Skill 实现 | "接入 lib/skills/ximing-planA/ 子目录" | 改"DB skills 表 + markdown body"（ADR-005）|
| §5.2 A2A 接力消息格式 | 假设新增 9 event types | 复用现有 21 event types + payload 扩展（ADR-004）|
| §4 A-08 LLM 模型路由 | haiku/sonnet | 统一 sonnet（ADR-007）|

### 04.5-api-design.md（5 处）

| §位置 | 问题 | 修正 |
|---|---|---|
| §3.x OpenAPI Problem Details | RFC 9457 | 改 firefly `{data}/{error}` 格式（ADR-003）|
| §4 错误码统一 | 自造 8 个错误码 | 4 个新加入现有 ApiErrorCode union；其他复用（ADR-003）|
| §3.x 任务卡 API | 假设独立 task_cards API | 复用 firefly task API（W1 verify）|
| §2 UI 反推 API 11 个 | 可能重复 | W1 verify 哪些可复用 |
| §5 现有 api-client/server | 已经对（保留这部分）| ✅ |

### 05a-ux-design.md（2 处）

| §位置 | 问题 | 修正 |
|---|---|---|
| §2 顶部导航 | 已 R4 修过 ✅ | 无需再改 |
| §4 任务卡详情页 | chip 名 "运营 Agent" 等 | 改用 employee.title 显示（ADR-001）|

### 05b-ui-spec.md（3 处）

| §位置 | 问题 | 修正 |
|---|---|---|
| §2.1 容器组件 | 已 R4 部分修 ✅ | 路径与 firefly 现有 app/ 对齐 |
| §2.2 任务卡相关组件 | 假设新建，可能与现有 components/workflows/ 重叠 | W1 verify |
| §5 a11y / a8 i18n / a9 SSE | ✅ 对 firefly | 保留 |

### 06-task-breakdown.md（10+ 处）

| W 周 | 问题 | 修正 |
|---|---|---|
| W1 T-W1-03 Drizzle schema 7 表 | 过多 | 改 1-2 表（ADR-002）|
| W1 T-W1-07 rbac 扩展 5 角色 | 假设新增 | 改"为西鸣 org 注入 5 employees + role 映射"（ADR-001）|
| W2 T-W2-01..03 Skill .ts 文件 | 改成 DB seed | scripts/seed-ximing-planA.ts（ADR-005）|
| W2 T-W2-04 运营 Agent 编排 Inngest fn | ✅ Inngest 复用 | 保留 |
| W3 T-W3-* UI 任务 | 大致对 | 路径用 firefly 现有 |
| W5 T-W5-01 A2A 接力 event 扩展 | 改为复用 21 event types | ADR-004 |
| W6 T-W6-* | 大致对 | API 错误码改 ADR-003 |

### 07-implementation-log.md（5 处）

| §位置 | 问题 | 修正 |
|---|---|---|
| §4.1 anomaly-detection.ts 伪代码 | defineSkill pattern (.ts 文件)| 改 markdown body 模板（ADR-005）|
| §4.2 Inngest fn 伪代码 | ✅ 大致对 | LLM 模型改 sonnet（ADR-007）|
| §4.3 Chip 组件伪代码 | ✅ 对 | 路径核对 |
| §4.4 第 7 步 API 伪代码 | problem(400, ...) → apiError(400, ...) | ADR-003 |
| 启动条件 4 项 | ✅ 不变 | + 新增第 5 项：read task.ts / workflow.ts schema |

### 08-tech-debt-audit.md（2 处）

| §位置 | 问题 | 修正 |
|---|---|---|
| §3.1 业务规则挂点未决（fix-fast #1）| ✅ ADR-006 已解决 | 标"已解决" |
| §3.3 权限矩阵 | RBAC 映射改 ADR-001 | 重画 |

### 09-review-reports.md（无）

✅ 三路审查发现的 5 must-fix 仍有效，与漂移无关

### 10-verification-report.md（1 处）

| §位置 | 问题 | 修正 |
|---|---|---|
| §3 L2 红线编号 19 项 | R-V1-01 "@xyflow/react 不引用" 仍对 | 加 R-DRIFT-01..05 5 条新红线检查项 |

### 10.5-user-acceptance.md（无）

✅ 5 个 e2e Journey 计划仍有效

### 11-release-notes.md（1 处）

| §位置 | 问题 | 修正 |
|---|---|---|
| "新增 7 张表" | 不对 | 改"新增 1-2 张关联表 + 西鸣 org skills 4 条" |

### 11.5-sync-report.md（关键修正）

| §位置 | 问题 | 修正 |
|---|---|---|
| §1 5 维度 | 缺 D6 维度（memory ↔ vault）| 已通过 lessons learned 加入；另加 D7 维度（vault ↔ firefly 实际 lib/）|
| §7 综合结论 | 0 ERROR | 改为 5 ERROR（DRIFT-01..05）|

### 12-release.md（无）

✅ git 流程不受漂移影响

### 12.5-morning-review.md（无）

✅ 已通过（PM 已选 ✅ merge）

### INDEX.md（1 处）

加新行：
- `2026-05-24-01-deep-audit-findings.md` — Day 0 deep audit
- `2026-05-24-02-architecture-alignment-decisions.md` — 7 ADRs
- `2026-05-24-03-design-corrections-needed.md` — 本文件

### RULES.md（1 处）

加 Layer-6：firefly 集成约束
- 任务卡 = task + sopRun（不新建）
- Skills = DB 表 + markdown body
- API = `{data}/{error}` 格式
- RBAC = 5 system role + employee.title 双层

---

## §3. patch 工作量估算

- 总 patch 处：~30 处 Edit
- 估计时间：2-3 小时（连续）
- 风险：低（结构性修正，不改流程逻辑）

---

## §4. 必须问 PM 的 1 件事

**是否执行选项 A：保留 history 不动 + 写 alignment-corrections.md 单独文件？**

替代：选项 B（直接 patch history）或选项 C（重写 vault v2）。
