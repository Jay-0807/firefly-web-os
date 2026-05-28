# iteration-vault INDEX

> "地图不是摘要" — Phase 6+ 实施阶段只读 INDEX + RULES，不读全量。

## Patched 2026-05-24

本 vault 在 2026-05-24 早晨复盘后按 7 ADR 决策做了 ~30 处 patch，详见各文档 frontmatter `patched_at` 字段 + 行内 `[patched-2026-05-24 ADR-XXX]` 标记。原始版本可通过 git history 回溯。

- **ADR-001**：5 角色 = firefly 5 system role + employee.title 双层（不新增 role enum）
- **ADR-002**：任务卡 = task + sopRun（不新建 task_cards 等 7 表，新建 1-2 张关联表）
- **ADR-003**：API = firefly `{data}/{error}` + ApiErrorCode union（不用 RFC 9457）
- **ADR-004**：A2A event 复用 firefly 现有 21 types + payload data 扩展
- **ADR-005**：Skills = DB skills 表 + markdown body + ensureBaselineSkills（不建 .ts 子目录）
- **ADR-006**：业务规则 = `business_rules` DB 表 + Skill body markdown 引用
- **ADR-007**：LLM 模型统一 `anthropic/claude-sonnet-4.6`

详 `iteration-vault/2026-05-24-02-architecture-alignment-decisions.md`（7 ADR 完整版）+ `2026-05-24-03-design-corrections-needed.md`（30 处 patch 清单）。

## 当前状态（state.yaml）

- mode: night-autonomous, batch: single
- gates_passed: PRD-Gate-1
- gates_pending: Phase-12.5-Morning-Review

## Phase 0-1 收敛阶段

- [00-intake.md](00-intake.md) — PM 5 点原话 + 大小分级 + 历史 memory 注入
- [01-clarified-requirement.md](01-clarified-requirement.md) — 16 决策 D-01..16 + 三层架构图 + 3 风险
- [01.5-user-research.md](01.5-user-research.md) — 5 角色画像 + 7 步旅程 + 业务规则推论（R-ANO/CAU/MAR/CONF）

## Phase 2-2.5 PRD + 方案

- [02-PRD.md](02-PRD.md) — V1 范围（4 Skill / 2 Agent）+ 7 成功指标 + 12 CONFIRM + r4 三维落地 + 13 段
- [02.5-brainstorm.md](02.5-brainstorm.md) — 3 工作区方案 A/B/C 评分 → 选 C (17 分)

## Phase 3-4.5 设计阶段

- [03-impact-analysis.md](03-impact-analysis.md) — 12 module 新增 / 0 breaking / 4 风险点
- [04-architecture.md](04-architecture.md) — R1 通过 / firefly 现有架构集成 / 11 决策 A-01..11
- [04.5-api-design.md](04.5-api-design.md) — 11 REST API + 9 event types + RFC 9457 + UI 反推完整

## Phase 5a-5.9 UX/UI/压缩

- [05a-ux-design.md](05a-ux-design.md) — 3 工作区 IA + 任务卡 wireframe + Nielsen 10 + 5 user journey
- [05b-ui-spec.md](05b-ui-spec.md) — 组件清单 + 三态强制 + a11y WCAG 2.1 AA
- INDEX.md（本文件）— 跨 phase 导航
- [RULES.md](RULES.md) — 跨 phase hard rules（实施时必读）

## Phase 6-12 待跑

- 06-task-breakdown.md
- 07-implementation-log.md（按 AUTO-005 仅写计划，不真实改代码）
- 08-tech-debt-audit.md
- 09-review-reports/
- 10-verification-report.md
- 10.5-user-acceptance.md
- 11-release-notes.md
- 11.5-sync-report.md
- 12-release.md
- 12.5-morning-review.md（⛳ 关卡 2）

## 横切文档

- [autonomous-decisions.md](autonomous-decisions.md) — AUTO-001..N 自治决策记录 + R 红线触发
- [state.yaml](state.yaml) — 当前 phase + gates

## history/

- [history/audit-2026-05-19/](history/audit-2026-05-19/) — 上一轮 codebase audit 归档

## 实施阶段必读路径

Phase 7+ 实施任务时：
1. 先读 INDEX.md（本文件）+ RULES.md
2. 按需读 02-PRD.md §X-§Y（取所需章节）
3. 按需读 04-architecture.md §3-§6（架构 + 数据流）
4. 按需读 04.5-api-design.md §3-§4（API spec）
5. 按需读 05b-ui-spec.md（组件 + 三态）
6. **不要 read 全部 vault**

## Phase 12.5 关卡 2 速查（明早 PM 用）

如果走完整流程，关卡 2 你需要审：
- 12.5 用户决策 4 选项：✅ merge / 🔄 局部 redo / ❌ 整体重做 / ⏸ 推下夜
- 4 步审计：⚠️ AUTO 决策 / should-fix 审查 / 真人验收 / Karpathy 违规
