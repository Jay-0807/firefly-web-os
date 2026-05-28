# 西鸣 PlanA V1 · 8 Skill body markdown 模板索引

> 创建时间：2026-05-24
> 用途：W2-W7 灰度阶段，把每个 Skill body 注入 `skills` 表的 `body` 字段（ADR-005），由 runtime 通过 `lib/ai/tools.ts` LLM tool call 加载执行。
> 部署方式：`scripts/seed-ximing-planA.ts` 幂等读取 8 个 .md 文件 → `ensureBaselineSkills` 模式注入 `source='company', orgId=西鸣 orgId`。

## 8 Skill 总览

| # | slug.md | 调用 Agent | RBAC role + title | 难度 | 行数 | 大小 | 来源 |
|---|---|---|---|---|---|---|---|
| 1 | `daily-review.md` | 运营 Agent | employee + "运营" | L3 | 115 | 5.8 KB | ❌ 新写 |
| 2 | `anomaly-detection.md` | 运营 Agent | employee + "运营" | L2 | 113 | 4.9 KB | ❌ 新写 |
| 3 | `attribution.md` | 运营 Agent | employee + "运营" | L3 | 143 | 7.0 KB | ❌ 新写 |
| 4 | `marketing-competitiveness.md` | 营销总监 Agent | manager + "营销总监" | L4 | 162 | 9.1 KB | ❌ 新写 |
| 5 | `market-insight.md` | 营销总监 Agent | manager + "营销总监" | L4 | 81 | 3.2 KB | ✅ 抄 incremental-1 §8 |
| 6 | `viral-creative-analysis.md` | 营销总监 Agent | manager + "营销总监" | L5 半自动 | 86 | 3.7 KB | ✅ 抄 incremental-1 §9 |
| 7 | `field-completeness-check.md` | AI 中控 Agent | admin + "AI 中控负责人" | L1 | 66 | 2.7 KB | ✅ 抄 incremental-2 §7 |
| 8 | `work-order-generate.md` | AI 中控 Agent | admin + "AI 中控负责人" | L1 | 71 | 2.6 KB | ✅ 抄 incremental-2 §8 |

**总计**：837 行 / ~39 KB / 8 个 Skill / 3 个 Agent / 4 P0 + 2 P0（市场洞察/爆款）+ 2 L1（AI 中控）

## Skill 链路图

```
┌──────────────────────────────────────────────────────────────────┐
│ AI 中控 Agent (admin)                                              │
│ ├─ field-completeness-check (cron 08:50 + task-trigger)            │
│ └─ work-order-generate (异常自动触发)                              │
└──────────────────────────────────────────────────────────────────┘
                  ↓ 字段完整 → 放行运营 Agent
┌──────────────────────────────────────────────────────────────────┐
│ 运营 Agent (employee)         09:00 cron 触发                     │
│ ├─ daily-review (L3, 信息整理)                                     │
│ ├─ anomaly-detection (L2, 规则应用)                                │
│ └─ attribution (L3, 6 维归因 + 营销判断请求)                       │
└──────────────────────────────────────────────────────────────────┘
                  ↓ A2A handoff（need_marketing_judgment=true）
┌──────────────────────────────────────────────────────────────────┐
│ 营销总监 Agent (manager)        Inngest fanout 3 Skill 并行       │
│ ├─ market-insight (L4) ─┐                                          │
│ ├─ viral-creative-analysis (L5 半自动) ─┤                          │
│ └─ marketing-competitiveness (L4, 综合判断) ←┘                     │
└──────────────────────────────────────────────────────────────────┘
                  ↓ 营销方向建议
            [人类营销总监第 7 步 checkpoint：采纳/修改/拒绝 + 必填原因]
```

## 业务规则映射

| Skill | business_rules.rule_type | 规则前缀 | 规则数量 |
|---|---|---|---|
| daily-review | `daily-review` + `field-spec` | R-DR-* + R-FIELD-* | ~5 |
| anomaly-detection | `anomaly` | R-ANO-* | 5 |
| attribution | `attribution` | R-CAU-* | 6 |
| marketing-competitiveness | `market-competence` + `force-human` | R-MAR-* + R-CONF-* | 5 + 4 |
| market-insight | `market-insight` | R-MAR-INSIGHT-* | 4 |
| viral-creative-analysis | `viral-creative-migrate` | R-VIRAL-MIGRATE-* | 4 |
| field-completeness-check | `field-spec` + `completeness-policy` | R-FIELD-* | 5 |
| work-order-generate | `work-order-routing` + `sla-policy` | R-WO-* | 5 |

**业务规则总数估计**：~43 条，全部进 `business_rules` 表（ADR-006），运行时 fetch + inject prompt context，热更新。

## 错误码映射（ApiErrorCode union）

| 错误码 | 触发 Skill | 处理 |
|---|---|---|
| `CONFIDENCE_TOO_LOW_FOR_AUTO_APPROVE` | 全部 7 个非 L1 Skill | chip 标黄，仍展示，标"待业务方校准" |
| `AGENT_OUT_OF_SCOPE` | 全部 Skill | 立即 reject，audit_log 记录违规文本 |
| `FORCE_HUMAN_OPTION_ACTIVE` | marketing-competitiveness / market-insight / viral-creative | status flag（不是 error），强制 force-human chip |
| `KPI_DEFINITION_CONFLICT` | daily-review | 立即停跑，人工裁决 |
| `WEIGHT_SUM_INVALID` | attribution | 立即 reject，6 维占比和 ≠ 1.0 |
| `EVIDENCE_MISSING` | attribution / marketing-competitiveness | 某维度有权重但无证据，reject |
| `INCOMPLETE_INPUT` | 全部 | 上游输出缺失，触发 work-order-generate |
| `FIELD_COMPLETENESS_PENDING` | daily-review / field-completeness-check | 拦截 task，等字段补齐 |
| `RULE_THRESHOLD_INVALID` | anomaly-detection | 规则阈值非法（如方向错），管理员介入 |
| `WORK_ORDER_TARGET_INVALID` | work-order-generate | assignedTo 不存在，回退 admin |
| `FEISHU_WEBHOOK_FAILED` | work-order-generate | 重试 3 次后升级 admin |

## V1 范围 vs Phase 2+

| Skill | V1 PlanA | Phase 2+ |
|---|---|---|
| daily-review / anomaly-detection / attribution | ✅ 全量上 | - |
| marketing-competitiveness | ✅ 全量上（增量 ② 后变成综合判断 Skill） | - |
| market-insight | ✅ L4 全量上（增量 ①） | - |
| viral-creative-analysis | ✅ L5 半自动版（人填 4 标签 + AI 整理） | L5 全自动（视频抽帧 / ASR / 全网爬取）|
| field-completeness-check | ✅ L1 全量上（增量 ②） | - |
| work-order-generate | ✅ L1 全量上（增量 ②） | 工单详情页 + 手动派单 + Workflow 自驱 |

## ADR 锁定

所有 8 个 Skill body 已对齐以下 ADR：

- **ADR-001**：5 system role + employee.title 双层（运营 Agent = employee+"运营" / 营销总监 = manager+"营销总监" / AI 中控 = admin+"AI 中控负责人"）
- **ADR-002**：不新建 task_cards 表；扩展进 `task.output jsonb` + 1 张 `business_rules` 表 + 1 张 `work_orders` 表（例外）
- **ADR-003**：所有 API 输出 `{data}/{error}` 格式 + ApiErrorCode union 扩展
- **ADR-004**：复用现有 21 types Event Bus，0 新 event type
- **ADR-005**：Skill body = `skills` 表 markdown，不建 `lib/skills/ximing-planA/` 子目录代码文件
- **ADR-006**：业务规则进 `business_rules` 表，runtime fetch + prompt 注入，热更新
- **ADR-007**：所有 8 Skill 用 `anthropic/claude-sonnet-4.6`（不分 haiku / sonnet），W4 中期评审若成本压力再切

## r4 三维落地

| r4 维 | 8 Skill 共同落地 |
|---|---|
| 第 1 维：业务规则显性化 | 每个 Skill body 引用 `business_rules` 表的规则 ID（R-DR-* / R-ANO-* / R-CAU-* / R-MAR-* / R-VIRAL-* / R-FIELD-* / R-WO-* / R-CONF-*）|
| 第 2 维：人工保留点字段化 | force-human chip 触发条件（R-CONF-01..04）+ 第 7 步必填 + `force_human_required` 字段 + work-order-generate 不得自动 close |
| 第 3 维：数据来源标注 | 每个 Skill 输出含 `evidence` / `sources` / `evidence_refs` 引用 ID（指向具体动作记录 / 营销日历 / market-insight 洞察 / viral-creative 维度 / 历史案例）|
| 第 4 维（已废除）| UI 让位 task-first，无需在 Skill body 体现 |

## Karpathy 4 原则自检

- **#1 显性化输入假设**：每个 Skill body 顶部 "输入（runtime 注入）" 段列出所有依赖 + 数据格式
- **#2 文件长度可控**：8 个文件均在 66-162 行（< 250 行上限），总 837 行
- **#3 单一职责**：每个 Skill 只覆盖自己范围（daily-review 不归因 / anomaly 不归因 / attribution 不下营销结论 / market-insight 不评估竞争力 / 营销总监 Skill 不下决策）
- **#4 明确输出格式**：每个 Skill body 含 JSON 输出 schema，包含 `confidence` / `rules_triggered` / `evidence_refs` / `agent_boundary_check_passed` 关键字段

## 部署 checklist（W2-W7）

- [ ] W2：写 `scripts/seed-ximing-planA.ts` 读 8 个 .md 文件 + 注入 `skills` 表（ADR-005 模式）
- [ ] W2：写 `business_rules` seed 数据（~43 条规则），rule_type / threshold / scope 字段就位
- [ ] W2-W3：运营 Agent 3 Skill 灰度（daily-review → anomaly-detection → attribution，5-10 历史样本）
- [ ] W4：营销总监 Agent 3 Skill 灰度（market-insight + viral-creative + marketing-competitiveness，Inngest fanout）
- [ ] W4：viral-creative 半自动版人填 4 标签表单 UI（components/forms/viral-creative-tag-input.tsx）就绪
- [ ] W5：A2A 接力消息验证（运营 → 营销总监 handoff payload 完整）
- [ ] W7：field-completeness + work-order-generate 集成（cron 08:50 + 异常自动派工单）
- [ ] W8：8 Skill 整体验收（11 个 V1 成功指标全部 ≥ 目标）

## 引用文档

- **PRD 主版本**：`history/2026-05-23-ximing-planA-three-layer/02-PRD.md` §6 + §10 + §7
- **增量 ①**：`history/2026-05-23-ximing-planA-three-layer/incremental-1-marketing-director-2-skills.md` §8 + §9（市场洞察 / 爆款拆解 body 来源）
- **增量 ②**：`history/2026-05-23-ximing-planA-three-layer/incremental-2-ai-control-2-skills.md` §7 + §8（字段完整性 / 工单生成 body 来源）
- **用户研究**：`history/2026-05-23-ximing-planA-three-layer/01.5-user-research.md` §3.1-§3.3（R-ANO / R-CAU / R-MAR 默认值）
- **架构 ADR**：`firefly/iteration-vault/2026-05-24-02-architecture-alignment-decisions.md` ADR-001..007

---

**8 Skill body 模板就绪 · 待 W2 Day 0 注入 skills 表 · 2026-05-24**
