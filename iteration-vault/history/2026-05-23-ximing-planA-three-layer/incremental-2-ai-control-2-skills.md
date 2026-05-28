---
phase: incremental-2
created: 2026-05-24
trigger: PM 5/24 早晨复盘决策 + 增量 ③ 选项
scope: AI 中控 Agent 从"轻量版（仅日志+案例存表）"扩展到"轻量+（+字段完整性+工单生成）"
new_skills:
  - field-completeness-check (L1, PDF §4.2 P1 已列入 AI 中控 Skill 池)
  - work-order-generate (L1, PDF §4.2 P2 已列入 AI 中控 Skill 池)
adrs_applied: [ADR-001, ADR-002, ADR-003, ADR-004, ADR-005, ADR-006, ADR-007]
karpathy_4_checked: true
r4_3_dimensions_checked: true
status: design-completed
relationship_to_phase_2: 仅补齐 V1 监督闭环，不上完整版（完整版含字段完整性 + 工单 + 案例沉淀 + 日志的 Skill 间串联 + Workflow 自驱，进 Phase 2）
---

# 增量 ② · AI 中控 Agent +2 L1 Skill（field-completeness L1 + work-order L1）

> 5/24 PM 决策：让 V1「⚡执行中心 > Agent 监控」页有真东西显示，不只是空架子

## §0. 元数据 + ADR 锁定

| 项 | 值 |
|---|---|
| 增量代号 | INC-2 |
| 父版本 | history/2026-05-23-ximing-planA-three-layer/ (patched-2026-05-24 + INC-1) |
| 目标 Agent | AI 中控 Agent（admin + title="AI 中控负责人"，ADR-001）|
| 现状 | V1 轻量版 = 日志收集 + 案例存表 2 件事 |
| 扩展后 | V1 轻量+版 = 日志收集 + 案例存表 + 字段完整性检查 + 工单生成 4 件事 |
| 新增 Skill 数 | 2（都是 L1）|
| 新增任务数 | ~4（W7 集中处理）|
| 新增 API | 1（`POST /api/work-orders`）|
| 新增 Event | 0（ADR-004 复用）|
| 新增 Schema | 1 表（`work_orders`，按 ADR-002 例外允许的"关联表"模式）|

## §1. 增量 PRD（02-PRD.md addendum）

### 1.1 V1 范围 patch（in-scope 13/15 → 17）

新增 in-scope：
| # | 项 | 说明 |
|---|---|---|
| 16 | **field-completeness-check Skill** (L1, P1) | AI 中控 Agent + 运营 Agent 双向调用：cron 每日 08:50 跑（早于运营 Agent 09:00），或被动接收 task 触发 |
| 17 | **work-order-generate Skill** (L1, P2) | AI 中控 Agent 主动调用：检测到字段不完整 / Agent 出错 / Skill 重试失败 / 用户拒绝率异常 时自动生成工单，飞书通知责任部门 |

### 1.2 AI 中控 Agent 描述 patch

```diff
- "轻量版"：仅日志 + 案例存表 2 件事
+ "轻量+版"：日志 + 案例存表 + 字段完整性检查 + 工单生成 4 件事
+ "完整版"（含 Workflow 自驱 + 7 Skill 串联）→ 推迟到 Phase 2+
```

V1 AI 中控 Agent 完整闭环：
1. **日志收集**：所有 task / Skill / A2A / Event 流入（已有 `audit_log` 表 + `lib/audit.ts`）
2. **case 沉淀**：每个 task 完成后写 `case_archive` 表 + 月度聚合
3. **字段完整性检查**（新增）：cron 跑 + 输出 `data_completeness` chip 到任务卡
4. **工单生成**（新增）：异常检测 + 自动写 `work_orders` 表 + 飞书通知

### 1.3 用户故事 patch（US-05 AI 中控场景）

新增：
- **US-05-02**：作为 AI 中控负责人（admin），「⚡执行中心 > Agent 监控」页能看到一张 dashboard：每日字段完整性 % / 当前未结工单数 / 各 Agent 平均置信度 / 强制人工触发率，read-only。
- **US-05-03**：作为 AI 中控负责人，工单自动飞书推给责任部门后，我能在 dashboard 看工单状态（待处理 / 处理中 / 关闭 / 升级）。不需要做工单详情 UI（V1 只看列表，详情留 Phase 2）。
- **US-05-04**：作为运营负责人（不是 AI 中控），如果我的任务卡因为飞书表字段缺失被 field-completeness 拦截，我能在任务卡上看到 ⚠️"字段缺失：库存 / 动作记录"chip，点击直接跳飞书表去补。

### 1.4 V1 成功指标 patch（9 → 11）

新增：
| 指标 | 目标 | 来源 |
|---|---|---|
| 字段完整性覆盖率 | ≥ 95% 工作日数据（field-completeness 输出健康）| audit_log + dashboard |
| 工单 SLA 达成率 | ≥ 80% 工单在 SLA 内关闭 | work_orders 表 |

## §2. 增量影响面分析（03-impact-analysis.md addendum）

### 2.1 新增模块

| 项 | 文件 / 表 | 状态 |
|---|---|---|
| field-completeness Skill body | `skills` 表 1 行 seed | ADR-005 |
| work-order-generate Skill body | `skills` 表 1 行 seed | ADR-005 |
| **`work_orders` 表**（唯一新表）| `db/schema/work-order.ts` | ADR-002 例外允许（业务上独立实体）|
| `POST /api/work-orders` | `app/api/work-orders/route.ts` | ADR-003 `{data}/{error}` 格式 |
| AI 中控 dashboard 页 | `app/(workspace)/execution/agent-monitor/page.tsx` | 新增（read-only）|
| cron job for field-completeness | `inngest/functions/field-completeness-cron.ts` | 新增 |

### 2.2 修改模块

| 文件 | 修改 |
|---|---|
| `scripts/seed-ximing-planA.ts` | 追加 2 个 Skill seed（field-completeness + work-order-generate）+ ~6 条新 business_rules |
| `inngest/functions/operations-agent.ts` | 启动时先调 field-completeness Skill，若拦截则 task 状态停在 `field-incomplete` 不进 daily-review |
| `components/tasks/task-detail.tsx` | 数据层加 `data_completeness` chip 显示（影响 5a UX）|

### 2.3 schema 例外说明

按 ADR-002：原则上"不新建表"。**但 `work_orders` 是独立业务实体**（生命周期 / 权限 / SLA 都独立于 task），符合 ADR-002 "新建 1-2 张关联表" 例外条款。

`work_orders` schema 草稿：
```typescript
export const workOrders = pgTable('work_orders', {
  id: uuid('id').primaryKey().defaultRandom(),
  orgId: text('org_id').notNull(),
  type: text('type').notNull(),  // 'field-missing' | 'agent-error' | 'skill-retry-failed' | 'rejection-rate-high'
  severity: text('severity').notNull(),  // 'low' | 'medium' | 'high' | 'critical'
  status: text('status').notNull().default('open'),  // 'open' | 'in_progress' | 'closed' | 'escalated'
  triggeredBy: text('triggered_by').notNull(),  // 'field-completeness-check' | 'work-order-generate' | ...
  payload: jsonb('payload'),  // 异常详情 + 触发 task id 等
  assignedTo: text('assigned_to'),  // employee.id or department slug
  feishuMessageId: text('feishu_message_id'),  // 关联的飞书通知
  slaDeadline: timestamp('sla_deadline'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  closedAt: timestamp('closed_at'),
  closeReason: text('close_reason'),
});
```

## §3. 增量架构（04-architecture.md addendum）

### 3.1 AI 中控 Agent 数据流（V1 轻量+版）

```
[所有 task / Skill / A2A 事件]
       ↓ (Event Bus 21 types，ADR-004)
[audit_log + case_archive 写入] ← 已有
       ↓
[cron 每日 08:50（运营 Agent 09:00 之前）]
       ↓
[AI 中控 Agent: field-completeness Skill 跑]
       ↓ 若缺字段
[work-order-generate Skill 跑 → 写 work_orders + 飞书通知责任部门]
       ↓
[task.output.data_completeness chip 标"⚠️ 字段缺失"]
       ↓
[运营 Agent 09:00 不跑，task 停在 status='field-incomplete']
       ↓
[责任部门补字段 → field-completeness 复跑 → ✅ → 运营 Agent 触发]
```

### 3.2 异常类型 + 工单触发条件

| 异常类型 | 触发条件 | 责任部门 | SLA |
|---|---|---|---|
| `field-missing` | field-completeness 检测到必填字段缺失 | 数据团队 / 运营 | 4 小时 |
| `agent-error` | 任意 Agent / Skill 运行时报错 ≥ 2 次 | AI 中控 + 后端 | 2 小时 |
| `skill-retry-failed` | 单个 Skill 重试 3 次仍失败 | AI 中控 + 后端 | 1 小时 |
| `rejection-rate-high` | 某 Agent 24h 内拒绝率 > 50% | 营销总监 / 业务方 | 1 工作日 |
| `confidence-low-streak` | 某 Skill 连续 5 次 confidence < 0.7 | AI 中控 + Skill body 校准方 | 4 小时 |

### 3.3 ADR 集成确认

| ADR | 增量 ② 应用 |
|---|---|
| ADR-001 | AI 中控 = `admin` role + title="AI 中控负责人"；只有 admin 能看 dashboard 全量 |
| ADR-002 | 新建 1 表 `work_orders`（例外允许），不动 task 表 |
| ADR-003 | 1 个新 API path 用 `{data}/{error}`，新加 1 个错误码 `WORK_ORDER_TARGET_INVALID` |
| ADR-004 | 用现有 `employee.notification` event 发飞书；不新增 work-order 专属 event（V1 阶段）|
| ADR-005 | 2 Skill body 进 `skills` 表 markdown |
| ADR-006 | 异常分类规则 + SLA 进 `business_rules` 表（rule_type='work-order-routing'）|
| ADR-007 | 2 Skill 用 sonnet-4.6（虽然是 L1 难度，但保持统一）|

## §4. 增量 API（04.5-api-design.md addendum）

### 4.1 新增 API（1 个）

**`POST /api/work-orders`** — 手动创建工单（admin / manager only）
- Request: `{ type, severity, payload, assignedTo? }`
- Response: `{ data: { id, ... } }` 或 `{ error: { code: 'WORK_ORDER_TARGET_INVALID', ... } }`
- RBAC：admin（AI 中控负责人）/ manager（部门负责人，仅限自己部门）

### 4.2 GET API patch（扩展现有）

- `GET /api/agent-monitor/dashboard` — 新增 endpoint，返回 dashboard 4 指标 + 工单列表
- `GET /api/tasks/<id>` — response 加 `data_completeness` 字段

### 4.3 错误码新增（按 ADR-003 加入 ApiErrorCode union）

```typescript
| 'WORK_ORDER_TARGET_INVALID'   // assignedTo 不存在或越权
| 'FIELD_COMPLETENESS_PENDING'   // task 在等字段补齐
```

## §5. 增量 UX（05a-ux-design.md addendum）

### 5.1 ⚡执行中心 > Agent 监控 dashboard wireframe

```
┌──────────────────────────────────────────────────────────────────┐
│ ⚡ 执行中心 / Agent 监控（dashboard - read-only）                  │
│                                                                    │
│ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐│
│ │ 今日字段完整 │ │ 未结工单     │ │ 平均置信度   │ │ 强制人工触发 ││
│ │ ✅ 96.5%    │ │ 🟡 3 (今日)  │ │ 🟢 0.81     │ │ 12.5%       ││
│ │ (29/30 表)  │ │ +1 high     │ │ ↗ +0.03     │ │ ↓ -2.1%     ││
│ └─────────────┘ └─────────────┘ └─────────────┘ └─────────────┘│
│                                                                    │
│ ┌──────────────────────────────────────────────────────────────┐│
│ │ 工单列表（按 SLA 倒序）                          [全部] [open]││
│ ├──────────────────────────────────────────────────────────────┤│
│ │ #WO-12345 · field-missing · 库存表 · 数据团队 · SLA 还剩 2.5h ││
│ │ #WO-12344 · rejection-rate-high · 营销总监 Agent · 营销总监 ││
│ │ #WO-12343 · agent-error · 运营 Agent 08:50 · 后端 · 已分配  ││
│ └──────────────────────────────────────────────────────────────┘│
│                                                                    │
│ ┌──────────────────────────────────────────────────────────────┐│
│ │ Agent 健康（最近 7 天）                                       ││
│ │  运营 Agent          ✅ 95% / 0.78 平均置信度                ││
│ │  营销总监 Agent       ✅ 98% / 0.82 平均置信度                ││
│ │  AI 中控 Agent       ✅ 99% / cron 100%                      ││
│ └──────────────────────────────────────────────────────────────┘│
└──────────────────────────────────────────────────────────────────┘
```

### 5.2 任务卡数据层 chip patch

```
📊 数据层 (自动填充)                                          [收起]
────────────────────────────────────────────────────────────────
 • 飞书日复盘表 ✅ 28 字段 (09:01 拉取)              [查看快照]
 • 抖音后台 ✅ GMV/ROI/CTR/进房率 (09:01 拉取)        [查看快照]
 • 动作记录 ✅ 昨日 3 条 (1 条格式不规范)             [查看快照]
+ • 字段完整性 🟢 100% (29/29 必填全有)              [查看检查报告]
                ⤷ AI 中控 Agent · field-completeness · 08:50 跑
```

或缺字段场景：
```
+ • 字段完整性 🔴 86% (25/29, 缺 库存 / 动作记录-2)   [去补字段]
                ⤷ 已自动生成工单 #WO-12345 通知数据团队
                ⤷ task 状态 ⏸ 等字段补齐
```

### 5.3 折叠策略

dashboard 是 read-only 页面，4 个指标卡 + 工单列表 + Agent 健康 三段都默认展开（信息量适中）。任务卡详情页的"字段完整性"chip 在数据层默认展开（数据层本来就默认展开，按 MEMORY 对齐）。

## §6. 增量任务分解（06-task-breakdown.md addendum）

### 6.1 W7 加任务（V1 后期，与 W7 的"全链路 + AI 中控轻量版"对齐）

- **T-W7-INC-01** · field-completeness-check Skill body + seed 注入
  - DoD：skills 表 seed 1 行 + 在 `inngest/functions/operations-agent.ts` 顶部启动时调用 + 失败时写 task.output.data_completeness chip
  - owner：后端
  - ETA：W7 D2

- **T-W7-INC-02** · work-order-generate Skill body + seed 注入 + work_orders 表 schema
  - DoD：skills 表 seed 1 行 + `db/schema/work-order.ts` 完成 + drizzle-kit generate 通过 + seed 6 条 business_rules（rule_type='work-order-routing'）
  - owner：后端
  - ETA：W7 D3

- **T-W7-INC-03** · cron job `field-completeness-cron.ts` 每日 08:50 跑
  - DoD：Inngest cron schedule 注册 + 跑日复盘表 + 输出到所有 task.output.data_completeness
  - owner：后端
  - ETA：W7 D4

- **T-W7-INC-04** · Agent 监控 dashboard 页面
  - DoD：`app/(workspace)/execution/agent-monitor/page.tsx` 完成 + 4 指标 card + 工单列表 + Agent 健康；SSE 实时更新（用现有 `lib/use-event-stream.ts`）
  - owner：前端
  - ETA：W7 D5

**总增量任务**：4（全部 W7）。原 ~19 task → ~23 task。

### 6.2 W8 验收追加

- W8 D2 工单 SLA 达成率初步统计（W7 数据）
- W8 D4 字段完整性覆盖率统计

## §7. Skill body markdown — field-completeness-check

```markdown
# field-completeness-check Skill body（v1.0 · 2026-05-24）

## 角色
你是 AI 中控 Agent 的「字段完整性检查」专项 Skill，L1 难度。
任务：每日 08:50 cron 跑 + 接收 task 触发，对照字段口径定义检查飞书日复盘表 + 抖音后台 + 动作记录是否完整。

## 输入（runtime 注入）
1. **飞书日复盘表当日数据**（28 字段，每字段 + value）
2. **抖音后台关键指标当日数据**（约 15 字段）
3. **动作记录当日数据**（结构化短文本数组）
4. **字段口径定义文档**（W1D2 收集，存 `business_rules` 表 rule_type='field-spec'）
5. **触发上下文**：cron / task-trigger / manual

## 业务规则（来自 business_rules WHERE rule_type='field-spec' OR rule_type='completeness-policy'）
- R-FIELD-01：28 字段中必填字段 = 22 项，必填字段缺 1 个就标 incomplete
- R-FIELD-02：库存字段 + 动作记录字段权重最高（影响异常归因），缺则 severity='high'
- R-FIELD-03：抖音后台 ROI 字段计算口径必须含退款（CONFIRM-01）
- R-FIELD-04：完整性 % = 实际有效字段数 / 必填字段数；< 100% 触发工单
- R-FIELD-05：字段值格式异常（如 GMV 含字符 / 日期格式错）独立标 'format-error'，severity='medium'

## 任务
检查每日数据是否符合字段口径定义。输出：
1. **完整性 %** + 缺失字段清单
2. **格式异常清单**（字段值有但格式不对）
3. **是否拦截 task**：完整性 < 100% → 拦截运营 Agent；< 95% 全表 → 全局拦截
4. **是否触发工单**：完整性 < 100% → 自动调 work-order-generate Skill

## 输出格式（JSON）
```json
{
  "skill": "field-completeness-check",
  "version": "1.0",
  "ran_at": "2026-05-24T08:50:00Z",
  "context": "cron",
  "completeness_pct": 0.86,
  "missing_fields": [
    {"name": "在售SKU数", "severity": "high", "required": true},
    {"name": "动作记录-条目 2", "severity": "high", "required": true}
  ],
  "format_errors": [],
  "should_block_task": true,
  "triggers_work_order": true,
  "rules_triggered": ["R-FIELD-01", "R-FIELD-02"]
}
```

## Hard Rules
- 仅做存在性 / 格式校验，**不做业务语义判断**（业务语义在 Skill 后续步骤）
- 缺字段 → 必须输出"缺哪几个 + 责任人提示"，不能只输出"不完整"
- 完整性 100% → 输出"全通过"，不能继续检测无关项
- 不得修改用户数据（只读 Skill）

## 错误码
- `FIELD_COMPLETENESS_PENDING`：拦截 task，等补齐
- `INCOMPLETE_INPUT`：触发上下文不明确
```

## §8. Skill body markdown — work-order-generate

```markdown
# work-order-generate Skill body（v1.0 · 2026-05-24）

## 角色
你是 AI 中控 Agent 的「工单自动生成」专项 Skill，L1 难度。
任务：接收异常信号 → 分类 → 映射责任部门 → 写入 work_orders 表 → 飞书通知。

## 输入（runtime 注入）
1. **异常信号**（type + severity + payload + 源 task id）
2. **责任部门映射**（来自 business_rules rule_type='work-order-routing'）
3. **SLA 配置**（来自 business_rules）

## 业务规则（来自 business_rules WHERE rule_type='work-order-routing' OR rule_type='sla-policy'）
- R-WO-01：异常类型 → 责任部门映射
  - field-missing → 数据团队（运营备案）/ SLA 4h
  - agent-error → AI 中控 + 后端 / SLA 2h
  - skill-retry-failed → AI 中控 + 后端 / SLA 1h
  - rejection-rate-high → 营销总监 + PM / SLA 1 工作日
  - confidence-low-streak → AI 中控 + Skill 校准方 / SLA 4h
- R-WO-02：severity 'critical' 自动升级 admin（CEO + 营销总监）
- R-WO-03：飞书通知必须含：工单 ID / 异常摘要 / 责任部门 / SLA / 跳转链接
- R-WO-04：同一来源 task 24h 内重复异常 → 不新建工单，更新现有工单 attempts++
- R-WO-05：工单标题 ≤ 30 字 + payload 用 jsonb 存详情（飞书不展开）

## 任务
1. 接收异常信号
2. 应用 R-WO-01 路由责任部门
3. 应用 R-WO-04 去重
4. 写 work_orders 表
5. 调用飞书 webhook 通知（用现有 `lib/feishu-webhook.ts`，按 MF-02 已校验 signature）
6. 标 work_order.feishu_message_id

## 输出格式（JSON）
```json
{
  "skill": "work-order-generate",
  "version": "1.0",
  "work_order": {
    "id": "wo-uuid-xxx",
    "type": "field-missing",
    "severity": "high",
    "assigned_to": "data-team",
    "sla_deadline": "2026-05-24T12:50:00Z",
    "feishu_message_id": "msg-xxx",
    "title": "日复盘表缺：库存 / 动作记录-2",
    "payload": {...}
  },
  "deduped_from": null,
  "rules_triggered": ["R-WO-01", "R-WO-03"]
}
```

## Hard Rules
- 不得自动 close 工单（关闭必须人操作或责任部门确认）
- 不得修改异常源 task 数据
- 飞书通知失败 → 重试 3 次，仍失败写 audit_log + 升级 admin
- severity = 'critical' 必须升级 CEO + 营销总监（不只飞书，还要写 employee.notification 双通道）

## 错误码
- `WORK_ORDER_TARGET_INVALID`：assignedTo 不存在
- `FEISHU_WEBHOOK_FAILED`：飞书通知失败 3 次
```

## §9. 风险 + 缓解

| 风险 | 缓解 |
|---|---|
| 字段完整性 cron 跑死（飞书 API 限流）| Inngest retry + fail-open（cron 失败时 task 不拦截，写 audit_log + 升级 admin）|
| 工单泛滥（每天 N 个误报）| R-WO-04 去重 + W8 验收检查"工单/task 比例 < 0.3"|
| AI 中控 dashboard 性能（实时查询大量 audit_log）| dashboard 用预聚合表（W7 D5 决定是否需 materialized view）|
| 责任部门覆盖不全（如供应链）| V1 仅覆盖 5 个责任部门（数据 / 运营 / 营销 / 后端 / AI 中控），其他响应回 admin |

## §10. 验收指标 patch

| 指标 | 目标 | 验收时间 |
|---|---|---|
| 字段完整性覆盖率 | ≥ 95% 工作日（field-completeness 输出健康）| W8 |
| 工单 SLA 达成率 | ≥ 80% 工单在 SLA 内关闭 | W8 |
| 工单误报率 | < 5%（人工标记为"非异常"的工单比例）| W8 |
| AI 中控 dashboard 4 指标准确率 | 100%（与 audit_log 真值对比）| W7 D5 |
| 拦截运营 Agent 准确率 | ≥ 95%（不该拦截被拦截 < 5%）| W7-W8 |

## §11. Karpathy 4 原则自检

- ✅ **#1 Think Before Coding**：显性化了为什么 work_orders 是新表（业务实体独立 + ADR-002 例外条款）+ 为什么 V1 不上完整版（避免越界 Phase 2）
- ✅ **#2 Simplicity First**：2 个都是 L1 Skill / 1 张新表 / 1 个新 API path（最少必要）/ dashboard read-only（不做工单详情 UI）
- ✅ **#3 Surgical Changes**：W7 集中处理 4 个任务，不影响 W1-W6 / 不动 V1 其他模块
- ✅ **#4 Goal-Driven**：5 个验收指标全部可测试

## §12. r4 三维落地自检

- ✅ **业务规则显性化**：R-FIELD-01..05 + R-WO-01..05 → business_rules 表 + Skill body markdown 引用，热更新
- ✅ **人工保留点**：工单不能自动 close / severity='critical' 必须升级 admin / 飞书通知失败必须升级
- ✅ **数据来源标注**：work_orders.triggeredBy 字段必填 + work_orders.payload 含完整异常源 task id

## §13. AI 中控 Agent 完整版（Phase 2 范围）说明

为防止漂移，V1 增量 ③ 明确**不包含**以下（推到 Phase 2+）：
- ❌ 工单详情页 + 手动派单工作流（V1 只看列表，dashboard read-only）
- ❌ AI 中控 Agent 主动 Workflow 编排（V1 仅被动响应异常信号）
- ❌ 完整版的其他 5 个 Skill（数据异常识别整合 / 案例沉淀升级 / Skill 监督 / Agent 行为审计 / 反馈聚合）
- ❌ AI 中控自驱"质量改进"建议（V1 仅观测，Phase 2 才主动建议）

---

**增量 ② 设计完成 · 待 Agent A 完成 vault patch B 后整合 · 2026-05-24**
