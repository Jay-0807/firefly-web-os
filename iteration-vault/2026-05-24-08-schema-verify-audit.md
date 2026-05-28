---
date: 2026-05-24
scope: W1 D0 task.ts + workflow.ts + 全 schema audit（ADR-002 验证 + 重大补充 finding）
status: 提前跑（原定 W1 周一 30 分钟任务）
trigger: 5/24 早晨复盘后 PM 选 ➂
audit_scope: web/lib/db/schema/ 10 文件 全部 Read + 关键 lib/ 引用核对
---

# W1 D0 Schema Verify Audit 报告

## §0. TL;DR（你 5 秒看完）

| ADR | 描述准确性 | 需要动作 |
|---|---|---|
| ADR-001 | ✅ **完全准确** | 0 |
| ADR-002 | 🟡 **核心对，细节软修订** | "task + sopRun" → "task 树" / "metadata jsonb" → "output jsonb" |
| ADR-003 | ✅ **完全准确** | 0 |
| ADR-004 | 🟡 **范围混淆** | a2a_messages.type 7 enum（不是 21 event types）|
| ADR-005 | ✅ **完全准确，超预期完整** | 0（skillVersions 表免费送了 Phase 2 回滚 schema）|
| ADR-006 | ✅ **准确，需新建 business_rules 表** | 1 表 |
| ADR-007 | ✅ **完全准确** | 0 |

**总结**：5 ADR ✅ / 2 ADR 软修订 / 0 ADR 推翻。**ADR-002 核心决策对**（不新建 task_cards 表）—— 但具体扩展位置从"task.metadata jsonb"改"task.output jsonb"。

---

## §1. 10 schema 文件 全景

| 文件 | 表 | V1 用途 |
|---|---|---|
| auth.ts | better_auth | 不动 |
| org.ts | organizations / **employees** / departments / departmentMembers / projects / projectMembers | ✅ 5 role + title 完美对齐 ADR-001 |
| agent.ts | **agents** / **skills** / **agentSkills** / **skillVersions** | ✅ Skill DB body markdown + m:n + 版本快照 全部就绪 |
| task.ts | **tasks** | ⚠️ ADR-002 修订点（详 §3）|
| a2a.ts | **a2aMessages** / a2aDeadlocks | ⚠️ ADR-004 修订点（详 §4）|
| workflow.ts | **sops** | ⚠️ **没有 sop_runs 实例表**（详 §3.2）|
| knowledge.ts | knowledgeDocuments (pgvector 1536) | V1 不强依赖（Phase 2 RAG）|
| audit.ts | auditLog | ✅ AI 中控 Agent 日志收集就靠它 |
| theater.ts | (Phaser 相关) | V1 不用（feedback memory：降级 /showcase）|
| index.ts | exports | - |

---

## §2. tasks 表 18 字段详细 review（核心）

```typescript
{
  id: uuid PK,
  orgId: uuid FK,
  parentTaskId: uuid,         ← 任务树父节点
  rootTaskId: uuid,           ← 任务树根节点
  title: text NOT NULL,
  description: text,
  ownerEmployeeId: uuid FK,   ← 人类负责人
  assigneeAgentId: uuid FK,   ← AI Agent 负责
  status: enum 8种,           ← 状态机
  reviewStatus: enum 6种,     ← 第 7 步反馈相关
  reviewRounds: integer,      ← 多轮 review
  sopNodeId: uuid,            ← 关联 SOP DAG 节点
  output: jsonb,              ← ⭐ PlanA 三层结构装这里
  budgetTokens: integer,
  consumedTokens: integer,
  decomposition: jsonb,       ← ⭐ 任务树/子任务 spec 装这里
  createdAt: timestamp,
  submittedAt: timestamp,
  completedAt: timestamp,
}
```

### 2.1 status enum（8 状态）

`pending / in_progress / awaiting_submit / under_review / returned / completed / escalated / cancelled`

**对 PlanA 7 步闭环映射**：
| PlanA 步骤 | task.status |
|---|---|
| 1-4 运营 Agent 跑 | `pending` → `in_progress` → `awaiting_submit` |
| 5-6 营销总监 Agent 跑（接力子 task）| 子 task.parentTaskId = 上一步 task.id |
| 7 人类审批 | `under_review` → `completed` 或 `returned` 或 `escalated` |
| 强制人工触发 | `escalated` |

✅ **完全够用，不需要新 status enum**。

### 2.2 reviewStatus enum（6 状态）

`not_started / ai_proposed_pass / ai_proposed_fail / human_approved / human_rejected / review_failed`

**对第 7 步反馈映射**：
- AI 高置信度 → `ai_proposed_pass`
- AI 低置信度 → `ai_proposed_fail`
- 人采纳 → `human_approved`
- 人修改后采纳 → `human_approved` + output jsonb 加 修改记录
- 人拒绝 → `human_rejected`
- 系统错误 → `review_failed`

✅ **PRD §10 强制人工选项 + r4 第 2 维 完美对齐**。

### 2.3 reviewRounds + parentTaskId / rootTaskId

支持多轮 review + 任务树。**A2A 接力消息 a2a_messages.relatedTaskId** 已经 wire 入口。

---

## §3. ADR-002 软修订（核心决策对，细节修订）

### 3.1 原 ADR-002 描述

> 任务卡 = task + sopRun（不新建 task_cards 表）
> 扩展字段进 task.metadata jsonb 或新建关联表

### 3.2 实际 schema 真相

1. **没有 sop_runs 表**！只有 sops 表（DAG 模板）
2. **task 表没有 metadata 字段**！只有 output / decomposition jsonb
3. **task 表已有 sopNodeId** → 任务直接关联到 SOP graph 的某个 node
4. **task 表已有 parentTaskId / rootTaskId** → 任务树就是 SOP 执行实例

### 3.3 修订后的 ADR-002 描述

> **任务卡 = task 树（rootTaskId 是顶层任务卡 / parentTaskId 是接力步骤 / sopNodeId 关联 DAG 节点）**
>
> **扩展字段进 task.output jsonb**（不是 task.metadata）
>
> **如果 V1 增量需要新独立业务实体（如 work_orders），允许新建 1-2 张关联表**（保留 ADR-002 原例外条款）

### 3.4 PlanA 任务卡 → task 表映射

```typescript
// 09:00 cron 触发 → 创建任务卡
const planACard = {
  id: 'task-uuid-1',
  rootTaskId: 'task-uuid-1',  // 自己是根
  parentTaskId: null,
  orgId: '西鸣 orgId',
  title: '2026-05-24 抖音日复盘',
  ownerEmployeeId: '王运营 employee.id',
  assigneeAgentId: '运营 Agent id',
  status: 'pending',
  sopNodeId: 'planA-DAG-start-node',
  output: {
    // ⭐ PlanA 三层结构进这里
    dataLayer: { sources: [...], snapshots: [...] },
    judgmentLayer: { chips: [{ agent: 'operations', skill: 'daily-review', confidence: 0.84, ... }] },
    executionLayer: { humanCheckpoint: null, recommendedAction: '审归因 → 提交营销总监' },
    // r4 三维显性化
    businessRulesUsed: ['R-ANO-01', 'R-CAU-03'],
    humanCheckpoints: [],
    dataSources: [{ name: '飞书日复盘表', loadedAt: '...', completeness: 1.0 }],
    forceHumanTriggered: false,
  },
  reviewStatus: 'not_started',
};

// 5-6 步 营销总监接力 → 创建子 task
const marketingChild = {
  rootTaskId: 'task-uuid-1',  // 同根
  parentTaskId: 'task-uuid-1',  // 接力自上一步
  assigneeAgentId: '营销总监 Agent id',
  sopNodeId: 'planA-DAG-marketing-node',
  output: { judgmentLayer: { chips: [market-insight + viral-creative + 营销策略 3 chip] } },
  // ...
};

// 同时 a2aMessages 表写一条
const handoffMsg = {
  type: 'handoff',
  senderAgentId: '运营 Agent id',
  receiverAgentId: '营销总监 Agent id',
  relatedTaskId: 'task-uuid-1',
  senderApprovalRequired: false,  // 高置信度自动接力
  receiverActionRequired: true,
  confidenceScore: 0.84,
};
```

---

## §4. ADR-004 范围混淆修订

### 4.1 原 ADR-004 描述

> A2A event 复用 firefly 现有 21 event types

### 4.2 实际 schema 真相

**a2a_messages.type 是 7 enum**：`inform / sync / request / commit / handoff / escalate / block`

**21 event types** 是 `lib/event-bus.ts` 的 pub/sub topic（不是 a2a_messages 的 type 字段）。两个是不同概念：
- `lib/event-bus.ts` 21 types → Event Bus（系统内部 SSE 推送 / inngest 触发）
- `a2a_messages.type` 7 enum → A2A 消息类型（Agent 之间机器通信语义）

### 4.3 修订后的 ADR-004 描述

> **A2A 消息**：复用 `a2a_messages` 表 + 7 type enum（`inform / sync / request / commit / handoff / escalate / block`）。运营→营销总监接力 = `handoff`，强制人工触发 = `escalate`
>
> **Event Bus**：复用 `lib/event-bus.ts` 现有 21 event types（task.* / review.* / a2a.* / hitl.* / agent.* / theater.* / employee.notification）→ V1 publish/subscribe 即可

### 4.4 a2aMessages 已有的 r4 三维支持（重大 finding）

```typescript
{
  type: 7 enum,
  authorityScope: jsonb<string[]>,           ← r4 第 2 维（人工保留点）
  senderApprovalRequired: boolean,            ← r4 第 2 维
  senderApprovalStatus: enum 4,               ← r4 第 2 维
  senderApprovalBy / senderApprovalAt,        ← r4 第 2 维
  receiverActionRequired / Status / By / At,  ← r4 第 2 维
  deadline: timestamp,                        ← SLA
  confidenceScore: real,                      ← r4 第 3 维（置信度）
  relatedTaskId / relatedSopNodeId,           ← 任务卡链接
  replyToMessageId,                           ← 消息链
}
```

✅ **超预期完整**。PlanA 不需要任何 a2a_messages schema 改动。

---

## §5. ADR-005 完美对齐 + 超预期送 Phase 2 schema

### 5.1 skills 表已有字段

```typescript
{
  id, orgId,
  source: enum 'public' | 'company' | 'personal',  ← V1 西鸣专属 = 'company' + orgId
  name, description,
  frontmatter: jsonb,                                ← 可放 rule_type / 触发条件等元数据
  body: text NOT NULL,                               ← ⭐ markdown body
  version: integer DEFAULT 1,
  createdBy, createdAt,
}
```

### 5.2 agentSkills m:n 表（V1 增量 ② 用）

营销总监 Agent +2 P0 Skill 只需在 `agentSkills` 表加 2 行：
```sql
INSERT INTO agent_skills (agent_id, skill_id, enabled) VALUES
  ('营销总监 Agent id', 'market-insight skill id', true),
  ('营销总监 Agent id', 'viral-creative skill id', true);
```

### 5.3 ⭐ skillVersions 表（重大补充 finding）

V1 PRD §2.2 #7 说"个人微调 / PR / 回滚" 推到 Phase 2。**但实际 skillVersions 表 schema 已经存在！**

```typescript
{
  id, skillId, version,
  name, description, body, frontmatter,
  changeSummary, createdBy, createdAt,
}
```

业务方改阈值（业务规则）→ V1 仍走 `business_rules` 表（热更新）。但**改 Skill body** → Phase 2 PR 功能 schema 已就绪，前端 + API 加上就能用。

**PM 注意**：这个不动 V1 PRD 范围，但 Phase 2 启动时不需要新建表（节省 1 个 schema 任务）。

### 5.4 agents.representationBoundary（重大补充 finding）

```typescript
representationBoundary: jsonb<{
  canDo: ['read_data', 'propose', 'inform', 'sync'],
  requiresApproval: ['request', 'commit', 'handoff'],
  forbidden: ['sign_contract', 'send_external_email'],
}>
```

✅ **r4 第 2 维"人工保留点" 完美对齐**。V1 西鸣 Agent 直接复用这个字段：
- 运营 Agent: `canDo: ['read_data', 'propose']`, `requiresApproval: ['handoff']`, `forbidden: ['adjust_budget', 'change_price', 'change_category']`
- 营销总监 Agent: `canDo: ['read_data', 'propose', 'inform']`, `requiresApproval: ['commit']`, `forbidden: ['change_budget', 'change_price_mechanism']`

---

## §6. ADR-006 确认新建 business_rules 表

确认 schema 中**不存在** business_rules 表。需要 W1 D0 新建：

```typescript
// scripts/seed-ximing-rules.ts 用的 schema
export const businessRules = pgTable('business_rules', {
  id: uuid('id').defaultRandom().primaryKey(),
  orgId: uuid('org_id').references(() => organizations.id, { onDelete: 'cascade' }).notNull(),
  ruleType: text('rule_type').notNull(),  // 'anomaly' | 'causation' | 'market-insight' | 'viral-creative-migrate' | 'work-order-routing' | 'sla-policy' | 'field-spec' | 'completeness-policy' | 'market-competence' | ...
  name: text('name').notNull(),
  scope: text('scope').default('global'),  // 'global' | task_card_id
  threshold: jsonb('threshold'),  // {field, op, value, ...}
  source: text('source'),  // CONFIRM-XX 出处
  min: real('min'),
  max: real('max'),
  version: integer('version').default(1).notNull(),
  enabledFrom: timestamp('enabled_from').defaultNow().notNull(),
  enabledTo: timestamp('enabled_to'),  // 软删除 / 历史版本
  createdBy: uuid('created_by').references(() => employees.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => ({
  orgTypeIdx: index('business_rules_org_type_idx').on(t.orgId, t.ruleType, t.enabledTo),
}));
```

**估算**：1 个 schema 文件新增 + drizzle-kit generate + 1 个 seed 脚本 = **30-45 分钟 W1 D0 任务**。

---

## §7. 增量 ③ work_orders 表确认需新建

确认 schema 中**不存在** work_orders 表。增量 ③ §2.3 已经设计好 schema，W7 实施时新建。

按 ADR-002 例外条款（独立业务实体）允许新建。

---

## §8. r4 三维支持地图（最终）

| r4 维度 | schema 支持位置 |
|---|---|
| **第 1 维 业务规则显性化** | `business_rules` 表（待建）+ `skills.body` markdown 引用 + `skills.frontmatter` 元数据 + `task.output.businessRulesUsed[]` |
| **第 2 维 人工保留点** | `agents.representationBoundary` jsonb + `a2a_messages.senderApprovalRequired/receiverActionRequired/authorityScope` + `task.reviewStatus` + `task.status` 'escalated' |
| **第 3 维 数据来源标注** | `a2a_messages.confidenceScore` + `task.output.dataSources[]` + `task.output.judgmentLayer.chips[].confidence` |

---

## §9. W1 D0 实际任务清单（更新版）

按本 audit 提前消化掉 task.ts/workflow.ts schema verify，W1 D0 实际只需做：

| 任务 | 时长 | 优先级 |
|---|---|---|
| T-W1-Day0-01 ~~ADR-002 verify~~（**本 audit 已完成**）| 0 min ✅ | DONE |
| T-W1-Day0-02 西鸣 org 注入（scripts/seed-ximing-org.ts）| 30 min | HIGH |
| **T-W1-Day0-02b 新增** `business_rules` schema 文件 + drizzle-kit generate | 45 min | HIGH |
| T-W1-Day0-03 字段口径 → business_rules seed（scripts/seed-ximing-rules.ts）| 30 min | HIGH |
| T-W1-Day0-04 飞书 token 配置 + lib/feishu/webhook.ts | 30 min | HIGH |
| T-W1-Day0-05 3 工作区路由骨架（前端）| 45 min | HIGH |
| T-W1-Day0-06 5 employees 登录测试（RBAC）| 45 min | HIGH |

**W1 D0 总时长**：约 3.5 小时（原 3 小时 + 45 分钟 business_rules schema）

---

## §10. 待 PM 确认（3 件事）

1. **ADR-002 软修订**：从"task + sopRun + metadata jsonb"改"task 树 + output jsonb"，你接受吗？
   - 建议：接受（核心决策不变，只是描述精确化）

2. **ADR-004 修订**：a2a_messages 7 type ≠ event-bus 21 type，分开描述
   - 建议：接受（实际两个都用）

3. **Phase 2 versioning schema 已就绪通知**：skillVersions 表存在，Phase 2 启动时省 1 个 schema 任务
   - 不需要决定，告知即可

---

## §11. 验证方式（你想自己复现）

```bash
cd D:\cursor_project\projects\e-commerce_multihuman_multiagent_os\firefly\web
# 看完整 schema
cat lib/db/schema/task.ts | head -50
cat lib/db/schema/workflow.ts
ls lib/db/schema/
# 或 drizzle studio 看 DB 真实表
pnpm drizzle-kit studio
```

---

**Audit 完成 · 0 ERROR / 2 软修订 / 2 重大补充 finding · 2026-05-24**
