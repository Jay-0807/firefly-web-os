# RULES — 跨 Phase 必守 Hard Rules

> 任何 phase 实施时都必须查这份。违反任一条触发 Redline R1-R6。

## Layer-1 · r4 哲学三维（强制）

- **① 业务规则显性化**：所有判断标准必须在 DB 表 `business_rules` + UI chip 可见可调
- **② 人工保留点字段化**：`human_checkpoints` 表必填 reason ≥ 10 字符，audit + 飞书双写
- **③ 数据来源标注**：`data_snapshots` 表 1:1 task_card；chip 上 [查看快照] 必须可点

## Layer-2 · V1 红线（不可越）

- ⛔ **A2A 永远不渲染到 UI**：禁止 `import @xyflow/react`、reactflow、节点连线、消息流图
- ⛔ **任务卡不分 3 Tab**：内嵌"数据/判断/执行"三层在一页（MEMORY 已对齐）
- ⛔ **运营 Agent 不得给营销结论**：prompt + `guardrails.ts` 双层拦截
- ⛔ **营销总监 Agent 不拍预算/价格/品类/活动节奏**：4 类强制人工选项 chip
- ⛔ **第 7 步 reason < 10 字符**：API 返回 400 `CHECKPOINT_REASON_REQUIRED`
- ⛔ **置信度 < 0.7 不能一键通过**：API 返回 403 `CONFIDENCE_TOO_LOW_FOR_AUTO_APPROVE`
- ⛔ **任务卡详情页不暴露 A2A 消息 ID**：只暴露 chip status + 上下文摘要

## Layer-3 · Karpathy 4 LLM 编码原则

- **Think Before Coding**：显性化假设、给多种解释、必要时 push back
- **Simplicity First**：不预留扩展、不抽象未来；3 行相似代码 > 早抽象
- **Surgical Changes**：只改任务必需的部分，不顺手优化无关代码
- **Goal-Driven Execution**：给可验证成功标准而非指令清单

## Layer-4 · firefly 项目特性（必守）

- **Next.js 应用根在 `web/` 子目录**：所有 pnpm 命令前 `cd web`
- **复用现有 lib**：a2a-deadlock / inngest / skills / sop / rbac / event-bus / audit
- **不新增重量级依赖**：UI state 用 URL state + RSC，不引 zustand/jotai
- **i18n 仅中文 V1**：next-intl 配置只保留 zh
- **数据库 Postgres on Neon**：drizzle-kit migration 走 npm scripts

## Layer-5 · Phase 实施时必读

实施前 Read（按需）：
- 02-PRD.md §X-§Y（取章节）
- 04-architecture.md §3-§6（架构 + 数据流）
- 04.5-api-design.md §3-§4（API spec）
- 05a-ux-design.md（wireframe）
- 05b-ui-spec.md（组件 + 三态）

实施前 Grep（必须）：
- `lib/a2a-*` / `lib/skills/` / `lib/sop/` / `lib/inngest/` / `lib/rbac.ts` / `lib/audit.ts`

实施时禁忌：
- 不 read 全部 vault
- 不重做现有协议
- 不删除注释里的 r4 / Karpathy 标记

## Layer 6 · firefly 集成约束（2026-05-24 ADR 锁定）

- **任务卡 = task 树**（ADR-002 + 5/24 schema audit 软修订：复用 task 表 + parentTaskId/rootTaskId/sopNodeId 任务树；扩展字段进 `task.output` jsonb（schema 实际无 metadata 字段、无 sop_runs 表）；只新建 `business_rules` 表 + 可选 `task_extension` + 增量 ③ 新建 `work_orders` 1-3 张关联表。**详 `vault/2026-05-24-08-schema-verify-audit.md`**）
- **Skills = DB 表 + markdown body**（ADR-005，不建 `lib/skills/ximing-planA/` 子目录代码文件；4 P0 Skill 走 DB `skills` 表，source='company', orgId=西鸣，body=markdown 含规则 + 步骤 + 输出格式；通过 `scripts/seed-ximing-planA.ts` + `ensureBaselineSkills` 注入；`lib/ai/tools.ts` runtime LLM tool call 执行）
- **API = `{data}/{error}`**（ADR-003，复用 firefly 现有 `{ data: T, meta? }` / `{ error: { code, message, details } }` + ApiErrorCode union；不引 RFC 9457 / problem+json；V1 新加 4 个错误码：`CHECKPOINT_REASON_REQUIRED` / `CONFIDENCE_TOO_LOW_FOR_AUTO_APPROVE` / `FORCE_HUMAN_OPTION_ACTIVE` / `AGENT_OUT_OF_SCOPE`）
- **RBAC = 5 system role + employee.title 双层**（ADR-001，复用 firefly 现有 5 system role：owner / admin / manager / employee / auditor + `employee.title` 字段；不新增 RBAC 表 / 不新增 role enum。映射：CEO=owner+"CEO" / 营销总监=manager+"营销总监" / 新媒体中心负责人=manager+"新媒体中心负责人" / 运营=employee+"运营" / AI 中控负责人=admin+"AI 中控负责人"。**运营 = employee（非 manager），因为不能 review task**）
- **业务规则 = `business_rules` 表 + Skill body 引用**（ADR-006，阈值 / 维度 / 评估标准存 DB；Skill body markdown 引用"规则参见 business_rules WHERE rule_type='anomaly'"；运行时 fetch 注入 prompt；阈值热更新无需 deploy）
- **A2A event 复用 21 types**（ADR-004，不扩展新 event types；不改 `event-bus.ts`；payload `data` 字段扩展子字段。复用映射详 04-architecture §5.2）
- **LLM 统一 `anthropic/claude-sonnet-4.6`**（ADR-007，所有 Agent 不分 haiku/sonnet；W4 中期评审若发现成本压力再评估切 haiku for daily-review）
