---
phase: 7
created: 2026-05-23
mode: plan-only (per AUTO-005)
gan: light (self-check)
status: completed (as plan; not as code)
patched_at: 2026-05-24
patched_by: vault-patch-B (orchestrator)
adrs_applied: [ADR-002, ADR-003, ADR-005, ADR-007]
---

# Phase 7 — 实施日志（仅计划版）

## §1. AUTO-005 重申

**本 phase 仅产出实施计划，不真实改 firefly 代码**。

理由（详 [autonomous-decisions.md](autonomous-decisions.md) AUTO-005）：
1. Phase 1.5 §5 业务方校准动作未完成（0 真人访谈）
2. 12 项 CONFIRM 未回填（业务规则可能错）
3. W1 周二硬卡点（字段口径 / 数据接入）需业务方在场
4. PM 明早走完 12.5 关卡 2 之后，才显式 OK 启动 W1 实施

## §2. 启动条件清单（Phase 12.5 关卡 2 后再启动）

启动 W1 实施之前 PM 必须 confirm 以下 4 项：

| # | 条件 | 当前状态 |
|---|---|---|
| 1 | Phase 1.5 §5 5 项业务方校准动作完成 ≥ 3 项 | ❌ 未做 |
| 2 | 12 项 CONFIRM 至少 8 项业务方回填 | ❌ 未做 |
| 3 | W1 启动日期已定 + 业务方参与人确认 | ❌ 未定 |
| 4 | firefly 仓库 lib/ 子目录深度 audit 完成（I-002 / I-003）| ❌ 未做 |
| 5 | [patched-2026-05-24 ADR-002]：Read `db/schema/task.ts` 和 `workflow.ts` 完整 schema，判断 task 是否已有所需字段 + sopRun 是否已有 instance 表 | ❌ 待 W1 Day 0 |

---

## §3. 实施顺序（基于 Phase 6 W1-W8 + 依赖图）

### Phase A: W1 基础设施周（业务方 + PM + 后端协同）
1. T-W1-01 业务对齐会
2. T-W1-02 字段口径文档
3. 并行：T-W1-03 (schema) / T-W1-07 (rbac)
4. 并行：T-W1-04 / T-W1-05 / T-W1-06 (3 个 data sources)
5. T-W1-08 W1 周二硬卡点确认

### Phase B: W2 运营 Agent 周（后端为主）
1. 并行：T-W2-01 / T-W2-02 / T-W2-03（3 个 Skill 单独）
2. T-W2-05 prompt + guardrails（与 T-W2-01..03 同步）
3. T-W2-06 业务规则注册表（依赖 T-W2-01..03 输出格式）
4. T-W2-04 运营 Agent 编排（依赖 1-3）

### Phase C: W3 UI 周（前端为主）
1. T-W3-01 layout + nav（先做，所有 UI 依赖）
2. T-W3-04 `<Chip>` 组件（核心，被所有页面引用）
3. T-W3-02 任务卡列表页（依赖 T-W3-04）
4. T-W3-03 任务卡详情页（依赖 T-W3-04）
5. T-W3-05 `<ChipRuleInlineEdit>`
6. T-W3-06 SSE chip 状态推送（连接前后端）
7. T-W3-07 `<HandoffRecommend>` 智能推荐接力

### Phase D: W4-W5 营销总监 Agent + A2A 接力
1. T-W4-01 中期评审（业务方决策点）
2. T-W4-02..05 营销总监 Agent + Skill + 规则
3. T-W5-01..05 A2A 接力消息 + 端到端测试

### Phase E: W6 人工 checkpoint + 飞书
1. T-W6-02 API checkpoint（先做后端）
2. T-W6-01 `<HumanCheckpoint>` 组件
3. T-W6-03..04 强制人工选项
4. T-W6-05..06 飞书 webhook

### Phase F: W7 全链路 + AI 中控
1. T-W7-01 端到端测试（先做，发现问题快速修）
2. T-W7-02 案例归档
3. T-W7-03..05 各子页面

### Phase G: W8 验收 + Release
1. T-W8-01 7 指标测量
2. T-W8-02 真人验收
3. T-W8-03 Release notes + 上线

---

## §4. 关键模块伪代码骨架（实施时参考）

### 4.1 异常识别 Skill —— DB skills 表 + markdown body（ADR-005）

[patched-2026-05-24 ADR-005]：**作废下面的 `defineSkill(.ts)` 伪代码模式**。改为：Skill 是 DB `skills` 表的 1 行（source='company', orgId=西鸣 orgId），`body` = 下面的 markdown 内容，通过 `scripts/seed-ximing-planA.ts` + `ensureBaselineSkills` 注入。运行时通过 `lib/ai/tools.ts` LLM tool call 执行，业务规则通过运行时 fetch `business_rules` 表注入 prompt（ADR-006）。

```markdown
# 异常识别 Skill（注入到 skills 表的 body 字段）

## 输入
- 日复盘解读 Skill 输出（metrics + baseline）

## 任务
你是西鸣科技新媒体中心的运营 AI，对照 30 天基线，识别当日关键指标异常。

## 业务规则（来自 business_rules 表，运行时 fetch）
- R-ANO-01..05（rule_type='anomaly', orgId=西鸣）
- 字段：rule_id / metric / threshold / source / min / max
- 运行时由系统注入到本 prompt 上下文

## 输出格式（JSON）
{
  "anomalies": [
    {
      "rule_id": "R-ANO-01",
      "metric": "ROI",
      "deviation": -0.23,
      "confidence": 0.84,
      "rule_used": { "name": "ROI 环比下降异常", "threshold": -0.2, "source": "V1 默认（待 CONFIRM-05）" }
    }
  ],
  "confidence": 0.84,
  "rules_used": ["R-ANO-01"]
}

## Hard Rules
- 不得给营销结论，只能输出异常清单
- rule_used 必填（r4 第 1 维：业务规则显性化）
- 数据来源：daily-review.metrics / daily-review.baseline（r4 第 3 维）
```

```typescript
// scripts/seed-ximing-planA.ts 注入示例（仅作为 seed 脚本）
import { ensureBaselineSkills } from '@/lib/skills/ensure';
import anomalyDetectionBody from './bodies/anomaly-detection.md?raw';

await ensureBaselineSkills([
  {
    name: 'anomaly-detection',
    source: 'company',
    orgId: XIMING_ORG_ID,
    body: anomalyDetectionBody,
    // ...
  },
]);
```

### 4.2 `lib/inngest/agents/operations-agent.ts`

[patched-2026-05-24 ADR-002 + ADR-004 + ADR-005 + ADR-007]：Skill 通过 `lib/ai/tools.ts` runtime LLM tool call 执行（不直接 import .ts 文件）。trace 写 firefly 现有 audit log / sopRun（不写新建 skill_executions 表）。event 复用 firefly 现有 21 types（`task.status_changed` data.newStatus='skill-X-completed' / `a2a.message.created` data.type='handoff-recommended'）。Agent model = `anthropic/claude-sonnet-4.6`（ADR-007）。

```typescript
import { inngest } from '@/lib/inngest/client';
import { invokeSkill } from '@/lib/ai/tools';  // [ADR-005] runtime LLM tool call
import { writeAuditLog } from '@/lib/audit';     // [ADR-002] 复用现 audit log
import { OPERATIONS_AGENT_MODEL } from '@/lib/agents/config';  // = 'anthropic/claude-sonnet-4.6'

export const operationsAgentFn = inngest.createFunction(
  { id: 'operations-agent', concurrency: 5 },
  { event: 'task.status_changed', if: 'event.data.newStatus == "data-loaded"' },  // [ADR-004] 复用 type
  async ({ event, step }) => {
    const { task_card_id } = event.data;

    // 串行 3 Skill（runtime LLM tool call）
    const dr = await step.run('daily-review', () => invokeSkill({
      name: 'daily-review', orgId: XIMING_ORG_ID, task_card_id, model: OPERATIONS_AGENT_MODEL,
    }));
    await step.run('audit-1', () => writeAuditLog({ task_card_id, skill: 'daily-review', output: dr }));
    await step.sendEvent('skill-completed-1', { name: 'task.status_changed', data: { task_card_id, newStatus: 'skill-1-completed', skill: 'daily-review', confidence: dr.confidence } });

    const ano = await step.run('anomaly-detection', () => invokeSkill({ name: 'anomaly-detection', orgId: XIMING_ORG_ID, input: dr, model: OPERATIONS_AGENT_MODEL }));
    await step.run('audit-2', () => writeAuditLog({ task_card_id, skill: 'anomaly-detection', output: ano }));
    await step.sendEvent('skill-completed-2', { name: 'task.status_changed', data: { task_card_id, newStatus: 'skill-2-completed', skill: 'anomaly-detection', confidence: ano.confidence } });

    const attr = await step.run('attribution', () => invokeSkill({ name: 'attribution', orgId: XIMING_ORG_ID, input: ano, model: OPERATIONS_AGENT_MODEL }));
    await step.run('audit-3', () => writeAuditLog({ task_card_id, skill: 'attribution', output: attr }));
    await step.sendEvent('skill-completed-3', { name: 'task.status_changed', data: { task_card_id, newStatus: 'skill-3-completed', skill: 'attribution', confidence: attr.confidence } });

    // 智能推荐接力（复用 a2a.message.created event）
    await step.sendEvent('handoff-recommended', {
      name: 'a2a.message.created',
      data: {
        task_card_id,
        type: 'handoff-recommended',  // payload data 扩展子字段（ADR-004）
        from: 'operations-agent',
        to: 'marketing-director-agent',
        context_refs: [dr.id, ano.id, attr.id],
      },
    });
  }
);
```

### 4.3 `components/task-card/chip.tsx`

```tsx
'use client';
import { cn } from '@/lib/utils';
import { CheckIcon, ClockIcon, XIcon, HourglassIcon } from 'lucide-react';

const statusMap = {
  pending: { icon: HourglassIcon, color: 'gray', label: '待开始' },
  running: { icon: ClockIcon, color: 'blue', label: '处理中' },
  completed: { icon: CheckIcon, color: 'green', label: '已完成' },
  failed: { icon: XIcon, color: 'red', label: '失败' },
};

export function Chip({ agent, skill, status, confidence, rulesUsed, onExpand, onRerun }) {
  const meta = statusMap[status];
  const confidenceColor = confidence >= 0.7 ? 'green' : confidence >= 0.4 ? 'yellow' : 'red';

  return (
    <div
      role="status"
      aria-label={`${agent} ${skill} ${meta.label}，置信度 ${confidence}`}
      className={cn('chip', `chip--${meta.color}`)}
    >
      <meta.icon className="size-4" />
      <span>{agent} · {skill}</span>
      {status === 'completed' && (
        <span className={cn('confidence', `text-${confidenceColor}-600`)}>
          {confidence.toFixed(2)}
        </span>
      )}
      {/* 三态强制 - 见 05b §3 */}
      {status === 'running' && <span aria-live="polite">处理中...</span>}
      {status === 'failed' && <button onClick={onRerun}>[重做]</button>}
      <button onClick={onExpand}>展开▼</button>
    </div>
  );
}
```

### 4.4 第 7 步 API（强制 reason）

[patched-2026-05-24 ADR-001 + ADR-002 + ADR-003]：`problem(400, ...)` → `apiError(400, ...)`（firefly `{data}/{error}` 格式）。requireRole(['marketing-director']) → `requireRole({ systemRole: 'manager', title: '营销总监' })`（system role + employee.title 双层）。写 `task.output jsonb`（不写新建 human_checkpoints 表）。

```typescript
// app/api/tasks/[id]/checkpoint/route.ts
import { z } from 'zod';
import { apiError, apiSuccess } from '@/lib/api-server';  // [ADR-003] 复用 firefly api-server
import { requireRole } from '@/lib/auth';                  // [ADR-001] firefly 现有 rbac
import { writeAuditLog } from '@/lib/audit';

const schema = z.object({
  step: z.literal(7),
  decision: z.enum(['accept', 'modify', 'reject']),
  reason: z.string().min(10, '原因必填 ≥ 10 字符'),
  modifications: z.record(z.any()).optional(),
});

export async function POST(req: Request, { params }) {
  // [ADR-001] 5 system role + employee.title 双层
  const session = await requireRole({ systemRole: 'manager', title: '营销总监' });
  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) {
    // [ADR-003] firefly {error:{code,message,details}} 格式
    return apiError({
      code: 'CHECKPOINT_REASON_REQUIRED',
      message: '第 7 步原因必填且 ≥ 10 字符',
      details: parsed.error.issues,
      status: 400,
    });
  }
  // [ADR-002] 写 task.output jsonb（不写新建 human_checkpoints 表）+ audit log + 飞书
  // await updateTaskMetadata(params.id, { checkpoint_7: parsed.data });
  // await writeAuditLog({ ... });
  // await sendFeishuNotification({ ... });
  return apiSuccess({ data: { task_id: params.id, decision: parsed.data.decision } });
}
```

---

## §5. 风险点与回退策略（实施过程中可能遇到的）

| 风险 | 触发场景 | 回退 |
|---|---|---|
| 飞书 OpenAPI 限流 | 数据拉取频繁失败 | 降级 CSV 上传 + cache |
| Inngest fn 超时 | Skill 调用 LLM 长 | 拆分 step + 异步 |
| A2A 死锁检测 false positive | 业务规则错 | 临时禁用检测 + audit 警告 |
| Better Auth migration 慢 | 5 角色加入 | 用 nullable column 渐进 |
| 业务规则不准（CONFIRM 未补） | 异常误判 / 漏判 | 任务卡 chip 标"待 CONFIRM"，业务方手工 override |
| 真人验收 NPS < 7 | 用户不满意 | 推迟 Release，新一轮迭代 |

---

## §6. GAN 自检（7 redlines）

| Redline | 自检 |
|---|---|
| R1 业务规则隐含 | ❌ §4.1 伪代码 `rule_used: { name, threshold, source }` 显性化 |
| R2 人工节点缺失 | ❌ §4.4 第 7 步 API 强制 reason |
| R3 数据来源不可溯 | ❌ §4.1 `dataSources` 字段；§4.2 引用 ID |
| R4 A2A 暴露到 UI | ❌ §4.2 Inngest fn 全后端，§4.3 chip 不显消息 |
| R5 n8n 工作流形式 | ❌ §4.3 chip 是组件不是节点 |
| R6 Agent 越界 | ❌ Phase A §4.2 + guardrails.ts 双层 |
| R7 不可测试 | ❌ Phase 6 每任务有 DoD |

✅ Phase 7（计划版）通过自检。
