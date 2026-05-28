---
date: 2026-05-24
session: night-run after gate-2
audit_type: deep firefly/web/lib code audit
status: ⚠️ 发现 5 个新 ERROR 级漂移（vault history/ 24 文档与 firefly 实际架构不一致）
---

# Deep Audit Findings — firefly/web/lib/ 与 vault 设计的真实差距

## §1. 已 read 的 firefly 文件（12 个）

| 文件 | 大小 | 关键发现 |
|---|---|---|
| `lib/audit.ts` | 736B | `logAction()` 简单写 audit_log 表，含 actorType (human/agent/system) |
| `lib/rbac.ts` | 1.4K | **5 角色：owner / admin / manager / employee / auditor**（system 级，不是业务岗位）|
| `lib/event-bus.ts` | 4K | **In-memory pub/sub，21 个 event types 已实现**（task / review / a2a / hitl / agent / theater / employee）|
| `lib/a2a-deadlock.ts` | 6K | 死锁检测：3 轮（6 message）阈值；用 `conversation_thread_id` 跟踪；deadlock 写 `a2a_deadlocks` 表 + 发 SSE |
| `lib/skills/server.ts` | 3.5K | Skills 是 **DB 表 + markdown body**（不是 .ts 代码！）；baseline 5 + role-archetype ~30；语义匹配 |
| `lib/sop/dag-validation.ts` | 7.7K | **SOP 是 DAG**：start/end/serial/parallel/race/review_gate/approval_gate；publish 前 validate cycle + reachability |
| `lib/sop/generation-schema.ts` | 4.8K | SOP zod schema + LLM prompt builder（"Output a DAG" hard rules）|
| `lib/sop/org-context.ts` | 2.2K | 加载 active employees + agents → 给 SOP generator 喂 |
| `lib/ai/gateway.ts` + `models.ts` | 1.1K + 0.7K | **DEFAULT_AGENT_MODEL = 'anthropic/claude-sonnet-4.6'**（不是 haiku!）|
| `lib/api-client.ts` | 4.8K | apiFetch wrapper + 16 ApiErrorCode union |
| `lib/api-server.ts` | 1.7K | `apiOk({data})` / `apiError(code, msg, details)`，**不是 RFC 9457**|
| `db/schema/*.ts` | 10 files | a2a / agent / audit / auth / knowledge / org / **task** / theater / workflow 各自 schema |

## §2. 关键架构理解（修正之前的误解）

### 2.1 firefly = AI 原生组织 OS（不是泛 AI 工具）

**核心抽象** = `org` / `department` / `employee` / `agent`：
- `org` = 客户组织（西鸣科技 = 一个 org）
- `employee` = 业务岗位人（运营 / 营销总监 = employees）
- `agent` = 该 employee 的 AI 助手（一个 employee 有一个 agent）
- `department` = 部门归属

**所以 PlanA 是 firefly 的一个 org 实例**，不是新模块！

### 2.2 RBAC 是 system 级（5 角色），业务岗位走 employee.title

| 维度 | firefly 真实 | 我之前 PRD 设计 |
|---|---|---|
| System 角色（rbac）| owner / admin / manager / employee / auditor | operations / marketing-director / new-media-lead / ceo / ai-control |
| 业务岗位 | `employee.title` 字段 + `department` 字段 | 没区分 |
| 权限 permission | `'task.review'`, `'a2a.send'`, `'sop.publish'`, `'skill.manage.company'` etc | 自己造 |

**正确映射**（西鸣 → firefly）：

| 西鸣业务岗位 | firefly system role | employee.title 示例 |
|---|---|---|
| CEO | `owner` | "CEO" |
| 营销总监 | `manager` | "营销总监" |
| 新媒体负责人 | `manager` | "新媒体中心负责人" |
| 运营/项目负责人 | `employee` | "运营" |
| AI 中控负责人 | `admin` | "AI 中控负责人" |

### 2.3 SOP = DAG，业务用户填表，系统自动生成

- 现有 SOP zod schema 完整（7 节点类型 + 8 边标签 + cycle 检测）
- `lib/sop/generation-schema.ts` 已有 LLM prompt builder：业务方填"SOP 描述 + org context"，LLM 输出 DAG
- MEMORY 说："业务用户不写 DAG、不改 prompt"——意味着填表生成 SOP，业务用户**只看 SOP run 实例（任务卡）**

### 2.4 任务卡 ≠ 新的 task_cards 表，而是 SOP run instance

**重大架构修正**：
- firefly 已有 `db/schema/task.ts`（10 schema 文件之一）
- "任务卡"很可能就是 firefly 已有 task 模型
- 4 P0 Skill 应该作为 **company skills**（DB 表 + markdown body）+ 一个西鸣专属 SOP DAG 节点引用

**不该做的**：新建 `task_cards` 表 + 7 个新 DB 表

**该做的**：
- 用 firefly 现有 `task` 表（含 `taskRun` 等）
- 4 P0 Skill 作为 `skills` 表的 4 个 row（source='company', orgId=西鸣 orgId）
- 西鸣的 SOP 是 1 个 `sopGraph` 实例
- 任务卡 UI = 渲染 task + sop_run

### 2.5 API 不用 RFC 9457，用 `{data}` / `{error: {code, message}}`

- 错误码 union 已有 16 个，西鸣 V1 新增的几个加进去即可
- 不用新建 `application/problem+json` 路径

### 2.6 LLM 模型默认全部 sonnet-4.6

- `DEFAULT_AGENT_MODEL = 'anthropic/claude-sonnet-4.6'`
- 我之前 PRD 设计：运营 haiku / 营销总监 sonnet
- 修正：保持 sonnet（除非有明确成本压力，统一 model 更易维护）

### 2.7 Event Bus 已实现 21 event types

| 现有 event 域 | 西鸣需要的 |
|---|---|
| task.* (status_changed / submitted) | ✅ 用 |
| review.* (ai_proposed / human_decided / failed) | ✅ 用 |
| a2a.* (message.created / approved / received / deadlock_detected) | ✅ 用 |
| hitl.* (pending_action) | ✅ 用（第 7 步） |
| agent.* (status_changed) | ✅ 用 |
| theater.* | ❌ 西鸣不用 theater |
| employee.notification | ✅ 用（飞书通知）|

**不该做的**：新增 9 个西鸣专属 event types

**该做的**：复用现有 event types + payload 补充

---

## §3. 5 个 ERROR 级漂移清单（vault history 24 文档与现实差距）

| ID | 漂移 | 严重度 | 修正方向 |
|---|---|---|---|
| **DRIFT-01** | RBAC 5 角色完全不对（system role vs 业务 title 没分清）| ERROR | 改 PRD §3 / 02 / 03 / 05b — 用 firefly owner/admin/manager/employee/auditor + employee.title 双层 |
| **DRIFT-02** | 任务卡设计成独立 task_cards 表（不是 firefly 现有 task + sopRun）| ERROR | 改 PRD §5 / 04 §3.1 / 04.5 — task 模型用 firefly 现有 |
| **DRIFT-03** | API 用 RFC 9457（firefly 用 `{data}/{error}`）| ERROR | 改 04.5 §4 — 复用现有 ApiErrorCode union |
| **DRIFT-04** | A2A 假设新增 9 event types（firefly 已有 21 event types）| ERROR | 改 04 §5.2 — 复用现有 event-bus + payload 扩展 |
| **DRIFT-05** | Skills 设计成 .ts 代码文件（firefly Skills 是 DB 表 + markdown body）| ERROR | 改 06 任务 + 07 伪代码 — Skills 用 ensureBaselineSkills 模式注入 |
| DRIFT-06 | LLM 模型 haiku vs sonnet | INFO | 06 / 07 改为统一 sonnet（除非验证 haiku 够用）|
| DRIFT-07 | 业务规则挂点（fix-fast #1 未决）| WARN | 见 [2026-05-24-02-architecture-alignment-decisions.md](2026-05-24-02-architecture-alignment-decisions.md) |

---

## §4. R4 红线再次触发（更严重）

- 5 个 ERROR 级漂移 > 阈值 0
- 但**保守不立即重做 phase**——24 文档全部局部 patch（不是重写）即可
- 局部 patch 工作量预估：~30 处 Edit / ~2-3 小时
- 推迟到 PM 起床后选 "🔄 局部 redo" 决定是否做

---

## §5. 关键洞察：为什么之前没发现

- Phase 3 影响面分析（AUTO-002）决定**不深度 audit 仓库** — 这是当时的保守默认
- 现在 audit 后发现：**没深度 audit 导致 5 处 ERROR 漂移**
- **教训**：长流水线 skill 的 Phase 3 应该强制深度 audit，不可跳过
- 已加入 [feedback-orchestrator-read-memory-first.md](C:/Users/jayya/.claude/.../memory/) 的扩展 lesson：第 3 项 — Phase 3 必须 audit lib/ 关键子目录

---

## §6. 不影响的设计（不需要 patch）

- **r4 三维**（业务规则显性化 / 人工保留点字段化 / 数据来源标注）✅ 全部仍然适用
- **task-first 主入口** ✅ 仍然适用
- **3 工作区 IA**（数据/判断/执行）✅ 概念正确，落地用 firefly 现有路由
- **chip 接力 UI 范式** ✅ 仍然适用（只是后端走 firefly event-bus）
- **5 must-fix 安全项** ✅ 仍然适用
- **W1-W8 时间线** ✅ 不变
- **业务方校准 5 项动作** ✅ 不变
- **12 CONFIRM 推进** ✅ 不变

---

## §7. 下一步

→ [2026-05-24-02-architecture-alignment-decisions.md](2026-05-24-02-architecture-alignment-decisions.md) — 每个漂移的保守默认决策
→ [2026-05-24-03-design-corrections-needed.md](2026-05-24-03-design-corrections-needed.md) — vault history 24 文档需局部 patch 清单
→ W1 准备材料（无关漂移，独立可做）
