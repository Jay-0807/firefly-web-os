---
date: 2026-05-24
scope: 5 ERROR drift + 2 WARN/INFO 的保守默认决策 + 业务规则挂点 ADR
status: 待 PM 起床确认（autonomous 提议）
---

# Architecture Alignment Decisions (ADR-style)

## ADR-001: 5 角色映射（解决 DRIFT-01）

### 决策
西鸣业务岗位 → firefly system role 双层：

| 西鸣业务岗位 | firefly system role | employee.title | 关键权限 |
|---|---|---|---|
| CEO | `owner` | "CEO" | org.update / agent.activate / audit.export |
| 营销总监 | `manager` | "营销总监" | task.review / sop.publish / a2a.view.department |
| 新媒体中心负责人 | `manager` | "新媒体中心负责人" | task.review / sop.publish |
| 运营/项目负责人 | `employee` | "运营" | task.submit / a2a.send / a2a.view.self |
| AI 中控负责人 | `admin` | "AI 中控负责人" | agent.configure / skill.manage.company / audit.export |

### 影响
- 不新增 RBAC 表 / 不新增 permission
- W1 实施时 `lib/auth/provisioning.ts` 为西鸣 org 注入 5 employees + 各自 role + title

### 待 PM 确认
- 这个映射对吗？特别是"运营 = employee"（不是 manager）— 因为运营**不能** review task（PRD §10 强制人工选项）

---

## ADR-002: 任务卡 = task + sopRun（不是新表）（解决 DRIFT-02）

### 决策
**任务卡不是新模型**。复用 firefly 现有：
- `task` 表：每个任务卡对应 1 行 task
- `sopGraph` 表（推断）：4 P0 Skill 串成的接力 DAG，西鸣 org 1 张图
- `sopRun` 表（推断）：每天 09:00 cron 创建 1 个 sop_run instance
- 我之前设计的 `data_snapshots` / `human_checkpoints` / `case_archive` 等扩展字段，**附加到 task 表的 metadata jsonb 或新建关联表**（W1 实施时决定）

### 待验证（Phase 7 W1 Day 0）
- Read `db/schema/task.ts` 和 `workflow.ts` 完整 schema
- 判断 task 是否已有所需字段
- 判断 sopRun 是否已有 instance 表

### 影响
- 不新建 7 张表
- 大幅简化 W1 schema 工作

### 待 PM 确认
- 接受 task + sopRun 复用模式吗？

---

## ADR-003: API 复用 firefly 错误码 + `{data}/{error}` 格式（解决 DRIFT-03）

### 决策
**不引入 RFC 9457**。复用 firefly 现有：
- 成功：`{ data: T, meta? }`
- 错误：`{ error: { code, message, details } }`
- ApiErrorCode union 已有 16 个

### 西鸣 V1 新增的错误码（加入 union）
```typescript
| 'CHECKPOINT_REASON_REQUIRED'         // 第 7 步 reason < 10 字
| 'CONFIDENCE_TOO_LOW_FOR_AUTO_APPROVE' // 置信度 < 0.7 不能一键通过
| 'FORCE_HUMAN_OPTION_ACTIVE'          // 触发强制人工关键词
| 'AGENT_OUT_OF_SCOPE'                 // Agent 越界（运营给营销结论）
```

DEADLOCK_DETECTED 已存在，复用即可。

### 影响
- 改 1 个文件 `lib/api-client.ts` + `lib/api-server.ts` 的 ApiErrorCode union
- W1 实施工作量 -50%（不需要新建 problem+json 序列化）

### 待 PM 确认
- 接受 firefly 现有格式（不 RFC 9457）吗？

---

## ADR-004: A2A event 复用 firefly 现有 21 types（解决 DRIFT-04）

### 决策
**不新增西鸣专属 event types**。复用：

| 西鸣场景 | firefly 现有 event | 备注 |
|---|---|---|
| 任务卡创建 | `task.submitted` | 已有 |
| 数据加载完成 | `task.status_changed` | newStatus='data-loaded' |
| Skill 完成 | `task.status_changed` | newStatus='skill-X-completed' |
| 跨 Agent 接力推荐 | `a2a.message.created` | type='handoff-recommended' |
| 接力 confirm | `a2a.message.approved` | 已有 |
| 第 7 步审批待办 | `hitl.pending_action` | actionType='checkpoint-7' |
| 第 7 步填完 | `task.status_changed` | newStatus='checkpoint-filled' |
| 飞书通知 | `employee.notification` | 已有 |
| A2A 死锁 | `a2a.deadlock_detected` | 已有 |

### 影响
- 不改 event-bus.ts
- W1 实施只需用现有 publish/subscribe

### 待 PM 确认
- 接受复用 event types 吗？payload 用 `data` 字段扩展子字段。

---

## ADR-005: Skills 走 DB 表 + markdown body（解决 DRIFT-05）

### 决策
**不在 lib/skills/ 下建子目录代码文件**。4 P0 Skill 走现有模式：
- 每个 Skill 是 `skills` 表的 1 行（source='company', orgId=西鸣 orgId）
- `body` 字段 = markdown 内容（含规则 + 步骤 + 输出格式）
- 通过 `ensureBaselineSkills` 模式幂等注入
- Skill 调用通过 `lib/ai/tools.ts`（runtime LLM tool call）执行

### 4 P0 Skill 在 skills 表的注入位置
- `lib/skills/data.ts` 现已包含 baseline 5 + role-archetype ~30
- 西鸣 4 P0 Skill 作为**西鸣 org 专属 company skills** 注入（不进 data.ts shared pool）
- 注入位置：W1 实施时新建 `scripts/seed-ximing-planA.ts`

### Skill body 示例（日复盘 Skill markdown 内容）
```markdown
# 日复盘解读 Skill

## 输入
- 飞书日复盘表（28 字段）
- 抖音后台数据（GMV / ROI / CTR / 进房率）
- 30 天历史基线

## 任务
你是西鸣科技新媒体中心的运营 AI，每天 09:00 跑日复盘。
对照 30 天基线，提取当日关键指标的偏离，输出复盘摘要。

## 业务规则（来自 business_rules 表）
- ROI 环比下降 > 20% → 标"异常"（R-ANO-01）
- GMV 环比下降 > 15% → 标"异常"（R-ANO-02）
- ...（运行时从 DB 读最新阈值）

## 输出格式（JSON）
{
  "metrics": [...],
  "anomalies": [...],
  "confidence": 0.84,
  "rules_used": ["R-ANO-01"]
}

## Hard Rules
- 不得给营销结论，只能输出"营销判断请求"
- 不得改预算 / 价格 / 品类
```

### 影响
- 不建 `lib/skills/ximing-planA/` 子目录
- 减少代码 ~2000 行
- 业务规则改动**热更新**（改 DB → 立即生效，不需 deploy）

### 待 PM 确认
- 接受 Skill 走 DB body 模式吗？

---

## ADR-006: 业务规则挂点（解决 fix-fast #1 + DRIFT-07）

### 决策
**DB 表 + Skill body 引用**：
- 阈值 / 维度定义 / 评估标准 → 新建 `business_rules` 表（DB）
  - 字段：id, orgId, rule_type, name, threshold, source, min, max, version, created_at
  - 支持 task-scope override（同表加 `scope = global | task_card_id`）
- Skill body 中**引用**规则（不重复定义）
  - markdown 写："规则参见 business_rules WHERE rule_type='anomaly'"
  - 运行时 Skill 调用前 fetch 规则注入 prompt context

### 不挂 lib/sop/
- `lib/sop/` 是 SOP DAG 结构验证 + 生成框架，与业务规则解耦
- 业务规则 = 阈值/维度 = 数据，不是 DAG 结构

### 待 PM 确认
- 接受 DB 表 + Skill body 引用模式吗？

---

## ADR-007: LLM 模型统一 sonnet-4.6（解决 DRIFT-06）

### 决策
全部 Agent 用 sonnet-4.6（不切 haiku）：
- 运营 Agent：sonnet
- 营销总监 Agent：sonnet
- 案例归档：sonnet

### 理由
- firefly DEFAULT_AGENT_MODEL = sonnet，统一减少配置复杂度
- haiku 在归因 / 6 维分析等任务上质量不够
- W4 中期评审若发现成本压力，再考虑切 haiku for daily-review

### 影响
- 改 PRD §7.1 / 04 §4 A-08
- 月度 LLM 成本预估上调 30-40%（待 W4 评审）

### 待 PM 确认
- 接受全 sonnet 吗？

---

## §8. 综合决策汇总（PM 起床看这一张表）

| ADR | 决策摘要 | 工作量影响 | 风险 |
|---|---|---|---|
| ADR-001 | 5 角色映射 firefly system role + employee.title 双层 | -20% W1 角色权限工作 | 运营 vs employee 权限边界 |
| ADR-002 | 任务卡 = task + sopRun（不新建表）| -50% W1 schema 工作 | 现有 task 字段是否够用待 verify |
| ADR-003 | API 复用 firefly `{data}/{error}` | -50% API 工作 | - |
| ADR-004 | A2A event 复用现有 21 types | 不改 event-bus | - |
| ADR-005 | Skills 走 DB + body markdown | -40% Skill 工作 + 热更新 | 调试稍难（无 IDE 提示）|
| ADR-006 | 业务规则 DB 表 + Skill body 引用 | 解决 fix-fast #1 | - |
| ADR-007 | 全 sonnet | 配置简单 | 月度成本 +30-40% |

**总工作量缩减预估：W1-W3 ~40%**（从 21 任务降到 ~13 任务）。

**vault history 24 文档需 patch 的处** = 大约 30 处 Edit（详 [2026-05-24-03-design-corrections-needed.md](2026-05-24-03-design-corrections-needed.md)）

---

## §9. 必须问 PM 的 4 件事（明早醒来）

1. 是否接受 ADR-001..007 7 项决策？（默认全接受）
2. 是否要先 patch vault history 24 文档？（建议是 — 否则 W1 实施会看错误设计）
3. 是否要做 ADR-002 的 Phase 7 Day 0 verify（read task.ts / workflow.ts 完整 schema）？
4. 是否要把这次 deep audit 结果加入下次 orchestrator skill 的 Phase 3 默认动作？
