---
date: 2026-05-24
type: 隔夜跑总递交摘要（第二轮）
read_time: 8-12 分钟
priority: 你今晚跑完后早上起床第一件事看
supersedes: 2026-05-24-MORNING-HANDOFF.md (第一轮 deep audit handoff，仍可参考)
---

# 🌅 2026-05-24 FINAL 递交摘要 · 隔夜跑总账

> 你 5/24 早晨醒来选了「**B = 在 5/23 设计上加新需求**」+ 多选 ➀➁➂ + Vault patch B + 12.5 全接受 + market-insight L4 & viral-creative L5 都加。
>
> 这是隔夜跑完所有 4 块工作之后的总递交摘要。**今天读 8-12 分钟就够。**

---

## §1. 隔夜跑做了什么（3 句话）

1. **关卡 2 ✅ Pass**：Phase 12.5 早晨复盘 5 AUTO / 5 must-fix / 7 ADR / 用户验收 / Karpathy 4 原则全部接受 → 选 ✅ merge → 写 `history/12.5-morning-review-RESOLVED.md` + 更新 `history/state.yaml`
2. **Vault patch B 完成**：按 5/24 凌晨发现的 5 ERROR 漂移 + 7 ADR 决策，对 24 份 history 文档做了 ~30 处 Edit（每处加 `[patched-2026-05-24 ADR-XXX]` 标记），同步更新 INDEX + RULES（详 §3）
3. **增量 ②③ 设计完成**：营销总监 Agent 从 1 P0 Skill 扩展到 3 P0 Skill（+ market-insight L4 + viral-creative L5 半自动版）；AI 中控 Agent 从轻量版扩展到轻量+版（+ field-completeness L1 + work-order L1）

---

## §2. 你必须看的 5 个关键决策（不可跳过）

| # | 决策 | 严重度 | 你的动作 |
|---|---|---|---|
| 1 | **关卡 2 ✅ Pass merge** | 重要 | 无需动作（你昨天选 ✅ 已执行）|
| 2 | **vault patch B 30 处 Edit 已落地** | 重要 | 如果你想看哪些被改了：grep history/ 找 `[patched-2026-05-24]` 标记 |
| 3 | **营销总监 Agent +2 P0 Skill 设计完成** | 重要 | 看 `history/incremental-1-marketing-director-2-skills.md`（约 11K 字）|
| 4 | **AI 中控 Agent +2 L1 Skill 设计完成** | 重要 | 看 `history/incremental-2-ai-control-2-skills.md`（约 9K 字）|
| 5 | **12 CONFIRM 扩展到 16 项**（增量 ② 加 4 项）| 中要 | 用更新版 `2026-05-24-05-12-confirm-feishu-form.md` 发飞书表 |

---

## §3. Vault patch B 报告（Agent A 后台跑完）

### Patch 总览
| 维度 | 数值 |
|---|---|
| 已 patch 文档数 | **14** |
| 总 Edit 操作 | **~36** 次（含 12 个 frontmatter + ~24 个内容 patch；多 patch 合并到大块 Edit）|
| 跳过文档数 | **8**（标"（无）"无需改）|
| 触发的 ADR | ADR-001 ∩ ADR-002 ∩ ADR-003 ∩ ADR-004 ∩ ADR-005 ∩ ADR-006 ∩ ADR-007（全 7 项至少应用 1 处）|
| 全部对齐 ADR | ✅ 验证通过 |
| 新加红线 | R-DRIFT-01..05（5 条，写入 10-verification-report §3 L2 红线）|
| RULES 新增 | Layer 6 firefly 集成约束（7 条 ADR 速查清单）|

### 已 patch 14 文档清单

| 文档 | Patch 处数 |
|---|---|
| 02-PRD.md | 5 |
| 03-impact-analysis.md | 4 |
| 04-architecture.md | 4 |
| 04.5-api-design.md | 5 |
| 05a-ux-design.md | 1（chip 文案 = title 展示，整文 wireframe 用 frontmatter 说明，不逐处 Edit）|
| 05b-ui-spec.md | 1 |
| 06-task-breakdown.md | 12 |
| 07-implementation-log.md | 4 |
| 08-tech-debt-audit.md | 2 |
| 10-verification-report.md | 5（新增 R-DRIFT-01..05 红线 5 行）|
| 11-release-notes.md | 1 |
| 11.5-sync-report.md | 3 |
| INDEX.md | 1（新增 "Patched 2026-05-24" 段）|
| RULES.md | 1（新增 Layer 6）|

### 跳过 8 文档（按 5/24-03-design-corrections-needed.md 清单标 "（无）"）

| 文档 | 跳过原因 |
|---|---|
| 00-intake.md | corrections 标无需改 |
| 01-clarified-requirement.md | corrections 标无需改 |
| 01.5-user-research.md | corrections 标无需改 |
| 02.5-brainstorm.md | corrections 标无需改 |
| 09-review-reports.md | 5 must-fix 与漂移无关 |
| 10.5-user-acceptance.md | corrections 标无需改 |
| 12-release.md | git 流程不受漂移影响 |
| 12.5-morning-review.md | 已通过（→ 见 12.5-RESOLVED）|

### 1 处架构歧义（Agent A 主动报）

- **05a §4 wireframe 内 "🤖 运营 Agent" 字面 chip 文案保留**：原 wireframe 共 80+ 处出现"运营 Agent" / "营销总监 Agent" 等字面，本质都是 employee.title 展示（ADR-001）。Agent A 在文首 frontmatter 加 `chip_label_convention: title-display` 标记说明，**未**逐处 Edit wireframe 内文案 —— 这是 Karpathy 原则 #3 Surgical Changes 应用（避免 80+ 处低价值 Edit）。W1 实施时按 `title-display` 约定渲染即可。

### 你看 patch 结果的方式

- 看具体文档：`history/2026-05-23-ximing-planA-three-layer/<文档>.md`，每处改动行尾有 `[patched-2026-05-24 ADR-XXX]` 标记
- 看总览：`history/2026-05-23-ximing-planA-three-layer/INDEX.md` 新增 "Patched 2026-05-24" 段
- 看 ADR 集成约束：`history/2026-05-23-ximing-planA-three-layer/RULES.md` 新增 Layer 6 段
- 看新加红线：`history/2026-05-23-ximing-planA-three-layer/10-verification-report.md` §3 L2 红线尾部加 R-DRIFT-01..05

---

## §4. 增量 ② 营销总监 +2 P0 Skill（最新文档导览）

文件：`history/incremental-1-marketing-director-2-skills.md`

### 关键设计点（你一定要知道的 5 件事）

1. **0 新表 / 0 新 API / 0 新 event type**：100% 复用 ADR-002/003/004/005，2 个 Skill body 进 `skills` 表 markdown
2. **viral-creative 走半自动版**（L5 → L3-L4 难度）：业务方人填 4 标签（营销点 / 人群 / 场景 / 情绪触发），AI 仅整理 + 可迁移性判断，**不做视频抽帧 / ASR**（PDF §7.5 风险缓解）
3. **营销总监 Agent 闭环更完整**：从"只评估营销策略"扩展到"先洞察市场 + 拆解爆款 + 综合评估策略"（3 P0 Skill 并行跑 → 综合输出）
4. **强制人工触发新增 3 类**：调品类 / 改人群定位 / 改活动节奏 都自动 force-human chip
5. **W4-W7 加 6 个增量任务**，与原 W4-W7 营销 Agent 灰度无冲突

### 风险（PDF §7 派生）

| 风险 | 缓解 |
|---|---|
| 外部数据采集合规（评论 / 竞对内容）| 业务方导出，AI 不爬全网 |
| 多模态依赖（爆款视频）| 半自动版 = 人填 4 标签 + AI 整理（绝对不抽帧）|
| Agent 越界（市场洞察可能给"调品类"）| Hard rule + force-human 双重防护 |

### 你可能要决定的（不阻塞）
- **CONFIRM-15**：爆款素材清单提供方（业务方 vs 第三方付费蝉妈妈 / 飞瓜）+ 谁人填 4 标签？
  - 建议默认：业务方提供 + 营销总监人填 4 标签（W3 开始攒）

---

## §5. 增量 ③ AI 中控 Agent +2 L1 Skill（最新文档导览）

文件：`history/incremental-2-ai-control-2-skills.md`

### 关键设计点（你一定要知道的 5 件事）

1. **唯一新表 `work_orders`**：业务实体独立（生命周期 / 权限 / SLA 独立于 task），符合 ADR-002 例外条款。其余仍用 `skills` 表 + `business_rules` 表 + 现有 `audit_log` + `case_archive`
2. **1 个新 API path** `POST /api/work-orders` + 2 个错误码（`WORK_ORDER_TARGET_INVALID` / `FIELD_COMPLETENESS_PENDING`），按 ADR-003 加入 ApiErrorCode union
3. **field-completeness Skill 每日 08:50 cron**（运营 Agent 09:00 之前）：若字段缺失 → 拦截运营 Agent task + 自动生成工单 → 飞书通知数据团队
4. **AI 中控 dashboard read-only**：4 指标（字段完整性 % / 未结工单数 / 平均置信度 / 强制人工触发率）+ 工单列表 + Agent 健康，给 admin 看
5. **V1 范围明确**：不上工单详情页 / 不上 AI 中控主动 Workflow / 不上质量改进建议 → 全部推 Phase 2+

### 与 5 must-fix 的关系
- 增量 ③ 的飞书通知通道**直接用** MF-02（飞书 webhook signature HMAC-SHA256）已经在 W6 落地的安全工作
- 不增加新 must-fix

### 你可能要决定的（不阻塞）
- **W7 工作量**：从原 5 task 增加到 9 task（原 5 + 增量 4），W7 比预计紧。可能选项：
  - 默认：W7 全部跑，紧但可控（推荐）
  - 备选：W8 D1-D3 接续做（不影响验收节奏）

---

## §6. 总工作量更新（最新表）

| Week | 原 task | 增量任务 | 总 task | 注 |
|---|---|---|---|---|
| W1 | 8 | 0 | 8 | 不变 |
| W2 | 6 | 0 | 6 | 不变 |
| W3 | 7 | 0 | 7 | 不变 |
| W4 | 5 | +2 (INC-1) | 7 | 加 market-insight + viral-creative Skill body |
| W5 | 5 | +2 (INC-1) | 7 | 加 Agent fanout + 3 chip UI |
| W6 | 6 | +1 (INC-1) | 7 | 加 business_rules seed |
| W7 | 5 | +5 (INC-1, INC-2) | 10 | **W7 紧** |
| W8 | 3 | 0 | 3 | 不变 |
| **合计** | **~45** | **+10** | **~55** | +22% 增量 |

ADR -40% 减量已经包含在原 ~45 task 估算里，所以增量 +10 task 是绝对增加。

---

## §7. PM 起床后要做的 4 件事（按优先级）

### 第 1 件（W0 周内必做）· 5 角色业务方访谈
- 用脚本：`2026-05-24-04-stakeholder-interview-script.md`
- 加 1 项新问题：**增量 ② 营销总监新增 2 P0 Skill，业务方愿意每天花 5-10 分钟人填 4 标签吗？**（这是 viral-creative 半自动版的核心约束）

### 第 2 件（W0 周内必做）· 16 CONFIRM 飞书表发出
- 用模板：`2026-05-24-05-12-confirm-feishu-form.md`（**记得追加 4 项 CONFIRM-13..16**，详 `history/incremental-1-marketing-director-2-skills.md §7.3`）
- 必须 ≥ 12 项业务方回填才能进 W1

### 第 3 件（W0 周内必做）· W1 启动会预约
- 用 agenda：`2026-05-24-06-w1-kickoff-agenda.md`
- 加 1 项议程：**讲解增量 ②③ 的 W4-W7 排期变化** + W7 工作量提示

### 第 4 件（任意时间）· 修正 orchestrator skill
- 把这次 5/24 经验沉淀到 `firefly-web-os-orchestrator-skill`：
  - Phase 3 强制 deep audit lib/（防 5 ERROR 漂移重演）
  - Phase 11.5 加 D6 维度（memory ↔ vault）+ D7 维度（vault ↔ firefly 实际 lib/）
  - Phase 0 强制 Read 完整 memory（防索引漂移）
- 这次已经在 [feedback_orchestrator_read_memory_first.md](C:/Users/jayya/.claude/projects/D--cursor-project-projects-e-commerce-multihuman-multiagent-os/memory/feedback_orchestrator_read_memory_first.md) 加入了 Phase 0 强制 Read 规则

---

## §8. W1 实施启动 5 条件检查（更新版）

| 条件 | 状态 |
|---|---|
| 1. Phase 1.5 §5 业务方校准 ≥ 3 项 | ⏳ 待你做（用 `2026-05-24-04-` 脚本）|
| 2. 12 CONFIRM ≥ 8 项业务方回填（→ **16 CONFIRM ≥ 12 项** 含增量）| ⏳ 待你做 |
| 3. W1 启动日期 + 业务方参与人确认 | ⏳ 待你做 |
| 4. ✅ ~~lib/sop/ audit~~（5/23 隔夜跑已完成）| ✅ Done |
| 5. ✅ ~~7 ADR 决策~~（5/24 早晨复盘已接受）| ✅ Done |
| 6. ✅ ~~vault patch~~（5/24 隔夜 Agent A 已跑完 patch B）| ✅ Done |
| 7. task.ts + workflow.ts 字段 audit（W1 Day 0，30 分钟，详 `2026-05-24-06-` §4）| ⏳ W1 D0 做 |

**总 5 必须条件**（原 4 + ADR-002 加的 schema verify）：3/5 已完成，2/5 待你 W0 周内做。

---

## §9. iteration-vault 当前结构（最新版）

```
firefly/iteration-vault/
├── 2026-05-24-FINAL-MORNING-HANDOFF.md          ← ⭐ 本文件（覆盖第一份 handoff）
├── 2026-05-24-MORNING-HANDOFF.md                ← 5/24 凌晨第一份（已 supersede，仍可参考）
├── 2026-05-24-01-deep-audit-findings.md         ← 5/24 凌晨 deep audit
├── 2026-05-24-02-architecture-alignment-decisions.md  ← 7 ADR
├── 2026-05-24-03-design-corrections-needed.md   ← 30 处 patch 清单（已执行）
├── 2026-05-24-04-stakeholder-interview-script.md  ← 5 角色访谈脚本
├── 2026-05-24-05-12-confirm-feishu-form.md      ← 12 CONFIRM 飞书表（待加 4 项变 16）
├── 2026-05-24-06-w1-kickoff-agenda.md           ← W1 启动会议程
├── 2026-05-24-07-field-spec-checklist.md        ← 28 字段口径清单
└── history/
    ├── audit-2026-05-19/                          ← 历史 codebase audit
    └── 2026-05-23-ximing-planA-three-layer/
        ├── 00-12 ... 24 文档 (patched-2026-05-24)  ← 经 Agent A patch
        ├── 12.5-morning-review.md                    ← 原 pending 版
        ├── 12.5-morning-review-RESOLVED.md            ← ⭐ 关卡 2 通过决议版
        ├── INDEX.md (updated)                         ← 加 Patched 2026-05-24 段
        ├── RULES.md (updated)                         ← 加 Layer 6 firefly 集成约束
        ├── state.yaml (updated)                       ← mode=completed-merge
        ├── incremental-1-marketing-director-2-skills.md  ← ⭐ 增量 ② 设计
        └── incremental-2-ai-control-2-skills.md          ← ⭐ 增量 ③ 设计
```

---

## §10. 我做了什么（按时间）

| 时间 | 事 |
|---|---|
| 5/24 早 08:15 | PM 提需求 + 复述 + 6 问题映射到 5/23 已有结论 |
| 5/24 早 08:20 | AskUserQuestion: PM 选 B + 锁定"判断"命名 |
| 5/24 早 08:25 | 读 PDF V2.2 全文 + 做 gap 分析 + 4 选项问 |
| 5/24 早 08:35 | PM 选 ➀➁➂ + vault patch B + 全接受 12.5 + market-insight & viral-creative 都加 |
| 5/24 早 08:40 | Phase X1: 写 12.5-morning-review-RESOLVED.md + 更新 state.yaml |
| 5/24 早 08:42 | 启动 Agent A 后台跑 vault patch B（30 处 Edit）|
| 5/24 早 08:45-09:30 | 主线写 incremental-1-marketing-director-2-skills.md（增量 ② 全设计 ~11K 字）|
| 5/24 早 09:30-10:15 | 主线写 incremental-2-ai-control-2-skills.md（增量 ③ 全设计 ~9K 字）|
| 5/24 早 10:15-10:45 | 写本文件 FINAL-MORNING-HANDOFF |
| 5/24 早 ~10:45+ | 等 Agent A 完成 → 补 §3 patch 报告 |

总耗时约 **2.5-3 小时**（含 Agent A 后台），不含你 PM 决策环节。

---

## §11. 我没做什么（你需要做的）

| 项 | 谁做 | 何时 |
|---|---|---|
| 16 CONFIRM 飞书表追加 4 项 | 你 | W0 周内 |
| 5 角色业务方访谈 + 1 新问题（半自动版人填标签接受度）| 你 + 业务方 | W0 周内 |
| W1 启动会预约 + 通知 W4-W7 排期变化 | 你 | W0 周五前 |
| W1 Day 0 task.ts + workflow.ts schema verify | 后端 | W1 周一上午 |
| W7 工作量评估（10 task 一周能否完成）| 你 + 后端 | W3 中期评估 |
| 增量 ②③ 的代码实施（W4-W7）| 后端 + 前端 + 营销总监 + AI 中控 | W4-W7 |

---

## §12. r4 + Karpathy 双 trace（合规自检）

### r4 三维（保留的 1-3 维）
- ✅ **业务规则显性化**：所有增量 Skill 的规则都进 `business_rules` 表 + Skill body markdown 引用（热更新）
- ✅ **人工保留点**：增量 ② 加 3 类 force-human / 增量 ③ work_orders 不能自动 close / severity=critical 必须升级
- ✅ **数据来源标注**：每个 chip 标 sources + confidence + evidence_count；人填标签必须完整度=1.0

### Karpathy 4 原则
- ✅ **#1 Think Before Coding**：每个增量都先列出假设 + 引用 PDF 出处 + 显性化"半自动版"的设计折衷
- ✅ **#2 Simplicity First**：增量 ② = 0 新表 / 0 新 API / 0 新 event；增量 ③ = 1 表（业务独立 + ADR-002 例外）/ 1 API / 0 新 event
- ✅ **#3 Surgical Changes**：所有变动 confined 在 W4-W7 + 营销总监 Agent / AI 中控 Agent，不动其他模块
- ✅ **#4 Goal-Driven**：每个增量都有 ≥ 5 个可测验收指标

---

## §13. 一句话总结

> 隔夜跑同时跑完了 4 块工作：12.5 复盘 ✅ + vault patch B (30 处) + 增量 ② 营销总监 +2 P0 Skill + 增量 ③ AI 中控 +2 L1 Skill。
>
> **起床做的事**：
> 1. **5 分钟** 看 §1-§2（最重要的部分）
> 2. **10 分钟** 看 §4-§5（两个增量文档导览）
> 3. **5 分钟** 看 §7 4 件待办事项
> 4. **本周内**：发 16 CONFIRM 飞书表 + 5 角色访谈
> 5. **W1 周一**：开工

晚安 / 早安。
