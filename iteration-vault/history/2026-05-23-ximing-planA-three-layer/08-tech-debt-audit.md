---
phase: 8
created: 2026-05-23
scope: design-time tech debt（因 Phase 7 仅计划版）
gan: light (self-check)
status: completed
patched_at: 2026-05-24
patched_by: vault-patch-B (orchestrator)
adrs_applied: [ADR-001, ADR-006]
---

# Phase 8 — 代码债扫描（设计层 9 维度）

## §1. 扫描范围说明

按 AUTO-005，Phase 7 没真实改代码，所以本 phase 主要做**设计层代码债扫描** — 审视 PRD / 架构 / API spec / UX 文档中可能引入的技术债。

## §2. 9 维度扫描结果（参考 ksimback/tech-debt-skill）

| # | 维度 | 设计层债务 | 严重度 | 缓解 |
|---|---|---|---|---|
| 1 | 代码重复 | 4 P0 Skill 可能有共享逻辑（如读 data_snapshot 的 boilerplate） | 低 | Phase 7 实施时抽 `lib/skills/ximing-planA/_helpers.ts` |
| 2 | 命名混乱 | "judgment" / "判断" / "marketing-evaluation" 等中英文混用 | 中 | 实施前定 naming convention：DB / API / lib 用英文 kebab-case；UI 用中文 |
| 3 | 紧耦合 | `task_cards` 表与 `skill_executions` / `human_checkpoints` 等 6 表 1:N 强耦合 | 低 | 必要耦合（业务模型），可接受；DELETE CASCADE 严格 |
| 4 | 抽象错误 | 业务规则用 DB 表 + 可选挂 lib/sop/ 双方案（A-05）尚未定型 | 高 | Phase 7 实施前 read lib/sop/ 内容，**强制 1 周内决定** |
| 5 | 缺失测试 | Phase 7 实施计划没显式列单元测试覆盖率目标 | 中 | 实施时定 ≥ 70% Skill 单测；UI 关键交互 e2e；Agent guardrails 必测 |
| 6 | 文档债 | 12 CONFIRM "边设计边补"会留下大量"待 CONFIRM"标记 | 高 | 系统内显示标签 + 周追业务方 |
| 7 | 过时依赖 | `@xyflow/react` 在 deps 但 V1 不用 — 应该考虑移除（不影响 V1，但污染 deps）| 低 | V2 / Phase 2+ 评估是否移除 |
| 8 | 安全债 | Better Auth + RBAC 已就绪，但 V1 的 5 角色权限矩阵未细化 | 中 | Phase 7 实施前补 `权限矩阵.md` |
| 9 | 性能债 | SSE chip 推送 + Inngest fn 并发未限制 — 多用户同时跑日复盘可能撞 | 中 | Phase 7 实施时设 concurrency: 5 / 用户级 rate limit |

---

## §3. 重点 fix-fast 建议

### 3.1 业务规则挂点定型（维度 4，严重度 高）—— ✅ 已解决（ADR-006）

[patched-2026-05-24 ADR-006]：**已通过 ADR-006 解决**。决策：
- 阈值 / 维度定义 / 评估标准 → 新建 `business_rules` 表（DB）
  - 字段：id, orgId, rule_type, name, threshold, source, min, max, version, scope = global | task_card_id, created_at
- Skill body 中**引用**规则（不重复定义）
  - markdown 写："规则参见 business_rules WHERE rule_type='anomaly'"
  - 运行时 Skill 调用前 fetch 规则注入 prompt context
- **不挂 lib/sop/**：lib/sop/ 是 SOP DAG 结构验证 + 生成框架，与业务规则解耦（业务规则 = 阈值 / 维度 = 数据，不是 DAG 结构）

✅ 维度 4（抽象错误）→ 严重度 低（已定型）。

### 3.2 命名 convention 定型（维度 2，严重度 中）

**问题**：DB 中文 / API 英文 / UI 中文 三种命名混杂。

**修复**：W1 周二定型：
- DB 表 / 字段：英文 snake_case（task_cards / skill_executions / human_checkpoints）
- API path / params：英文 kebab-case（/api/tasks/:id/handoff）
- TypeScript symbol：英文 camelCase / PascalCase
- UI 文案：中文（V1 仅中文）
- 业务概念：双语映射表 [docs/glossary.md](docs/glossary.md)（W1 必须建）

### 3.3 权限矩阵补完（维度 8，严重度 中）

**问题**：5 角色 × 多操作的权限矩阵在 PRD / 架构里未明示。

**修复**：W1 出 [docs/rbac-matrix.md](docs/rbac-matrix.md)：

[patched-2026-05-24 ADR-001]：权限矩阵列头改为 firefly 5 system role + employee.title 双层。原列头（operations / marketing-director / new-media-lead / ceo / ai-control）= 业务岗位名，**真实拦截依据** = `{ systemRole, title }` 复合断言。

| 操作 / 角色 | employee + "运营" | manager + "营销总监" | manager + "新媒体中心负责人" | owner + "CEO" | admin + "AI 中控负责人" |
|---|---|---|---|---|---|
| 创建任务卡 | ✅ | ✅ | ❌ | ❌ | ❌ |
| 审运营 Agent 输出 | ✅ (提交者) | ✅ (review) | 只读 | 只读 | ❌ |
| 审营销总监 Agent 输出 | ❌ | ✅ | 只读 | ✅ | ❌ |
| 第 7 步采纳/拒绝 | ❌ | ✅ | 升级时 | 升级时 | ❌ |
| 改阈值（任务 override）| ✅ | ✅ | ❌ | ❌ | ❌ |
| 改阈值（全局）| ❌ | ✅ | ✅ | ✅ | ❌ |
| 强制人工 4 类 | ❌ | 升级 | 升级 | ✅ | ❌ |
| 案例归档 read | 只读 | 只读 | 只读 | 只读 | ✅ |
| 数据中心字段口径改 | ❌ | ❌ | ✅ | ❌ | ✅ |

**注**：「运营 = `employee`（不是 manager）」 因为运营**不能** review task（PRD §10 强制人工选项）。这是 ADR-001 关键判定。

### 3.4 并发限制 + rate limit（维度 9，严重度 中）

**问题**：W7 全链路时多人同时触发可能撞。

**修复**：Phase 7 实施时：
- Inngest fn concurrency: 5 per user / 20 global
- API rate limit: 60 req/min per user
- 同一任务卡同时只有一个 Inngest fn 跑

---

## §4. 不应该 fix 的（维度筛选过）

| 项 | 不 fix 的理由 |
|---|---|
| `@xyflow/react` 在 deps | V1 不引用即可，移除会影响 firefly 其他 module（theater）|
| Phaser / easystarjs 在 deps | 同上 |
| theater / theater-demo route 存在 | 与 V1 完全独立，不接触 |

---

## §5. Phase 9 三路审查的输入

Phase 8 列出的"重点 fix-fast 4 项"传给 Phase 9：
- code-reviewer 看 §3.1 业务规则挂点
- adversarial-review 看 §3.2 命名 convention 是否会引发歧义
- security-review 看 §3.3 权限矩阵 + §3.4 rate limit

---

## §6. GAN 自检（7 redlines）

| Redline | 自检 |
|---|---|
| R1 业务规则隐含 | ❌ §3.1 fix-fast 强制定型 |
| R2 人工节点缺失 | ❌ §3.3 权限矩阵明示第 7 步 |
| R3 数据来源不可溯 | ❌ §3.2 命名 convention 含 data layer |
| R4 A2A 暴露到 UI | ❌ §4 不 fix 项确认 |
| R5 n8n 工作流形式 | ❌ §4 @xyflow/react 不引用 |
| R6 Agent 越界 | ❌ §3.3 权限矩阵 |
| R7 不可测试 | ❌ §3.5 实施时单测 ≥ 70% |

✅ Phase 8 通过自检。
