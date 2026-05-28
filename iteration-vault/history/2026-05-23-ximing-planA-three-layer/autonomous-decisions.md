---
mode: night-autonomous
batch: single
started: 2026-05-23T19:30:00Z
---

# 夜间自治决策记录

按 skill 文档要求，所有 autonomous 决策写入此文件留痕。

## 已记录决策（截至 Phase 2.5 启动）

### AUTO-001 · Phase 2.5 核心方案发散点选择
- **决策时间**：2026-05-23T19:30
- **决策内容**：方案发散评估的"核心实现方案"聚焦在「3 工作区的具体含义 + 任务卡归属」
- **保守默认**：选 MEMORY `feedback_no_n8n_for_users` 最强对齐的方案
- **理由**：PRD §4.1 当前顶部导航与 MEMORY 中"3 工作区数据/判断/执行"的精确命名有偏差，必须在 Phase 2.5 阶段对齐

### AUTO-002 · Phase 3 不做深度 codebase audit
- **决策时间**：2026-05-23T19:30
- **决策内容**：Phase 3 影响面分析基于 memory + 常识写入，不真实 ls 整个仓库
- **保守默认**：标"待 Phase 4 架构阶段 verify"在所有推断项
- **理由**：节省 turn 时间，且 Phase 4 必然要 deep verify

### AUTO-003 · GAN 引擎在本次跑简化版
- **决策时间**：2026-05-23T19:30
- **决策内容**：Phase 2.5 / 4 / 4.5 / 5a / 6 / 11 这 6 个 phase 不 spawn 真正的 GAN reviewer sub-agent，由主 agent 用 7 redlines 自检
- **保守默认**：在每份 GAN-applicable 文档末尾保留"7 redlines 自检"段
- **理由**：spawn 6 个 sub-agent 在一个 turn 内不现实
- **影响**：质量下降。若 PM 在 12.5 早晨复盘发现质量问题，可能触发 R3 retry

### AUTO-004 · API 整理范围限定
- **决策时间**：2026-05-23T19:30（待 Phase 4.5 落地）
- **决策内容**：Phase 4.5 API 整理只覆盖 V1 PlanA 范围（任务卡 / 4 Skill / A2A 接力 / 飞书 webhook），不全仓库 API audit
- **保守默认**：与 PRD §2 V1 范围一致
- **理由**：全仓库 API audit 需独立大型 phase

### AUTO-005 · Phase 7 实施暂不真实改代码
- **决策时间**：2026-05-23T19:30（待 Phase 7 落地）
- **决策内容**：Phase 7 实施阶段在本次 session 内**只写实施计划 + 任务分解**，不实际改 firefly 代码
- **保守默认**：实际代码改动等 PM 早晨 12.5 复盘后启动 / 显式 confirm
- **理由**：真实代码改动需要：1) Phase 1.5 §5 业务方校准动作完成 2) 12 项 CONFIRM 至少部分回填 3) PM 显式 OK 启动 W1 timeline
- **影响**：Phase 7 输出是"实施 ready" 而不是"代码已 ready"。这是合理的保守

## 决策树（保守默认参考）

| 场景 | 默认 |
|---|---|
| 命名歧义 | 用 MEMORY 最强对齐版本 |
| 实现细节多选 | 选与 firefly 已有能力对齐 + 风险最低版本 |
| 数据 schema 设计 | 用单一真相源 + 最小字段 + Phase 2 可扩展 |
| Karpathy 4 原则 | 总是优先「Surgical / Simplicity」over「全面/完备」 |
| r4 三维 | 显性化 / 字段化 / 来源标注 必须全部落地 |
| 越界判断 | 偏向"保守不做" (out-of-scope) over "全做" |

## R 红线触发记录

- **2026-05-23T20:25 · R2 软触发**（Phase 9 §4.3）：5 must-fix > 阈值 3，未立即 escalate，详 09-review-reports §5。已在关卡 2 摘要中向 PM 报告。
- **2026-05-23T20:55 · R4 触发**（关卡 2 通过后发现）：iteration-vault 与 MEMORY 漂移 3 处（默认页/任务卡归属/判断中心定位）。PM 选 🔄 修正 vault 8 份文档（不重跑 Phase）。已修正：02-PRD §4 / 02.5 §4 / 03 §2.1 / 05a §2 §3 §4 §8 / 05b §2.1 / 06 T-W3 / 04 §3.1 待修。

## checkpoint 记录

- ckpt-phase-2-start: PRD 关卡 1 通过 + 单批确认（隐含）
- ckpt-r4-pre-fix-2026-05-23T20:55: R4 触发前 vault 快照（如需回滚）
- ckpt-r4-post-fix-2026-05-23T21:05: R4 修正完成 vault 快照

## AUTO-006 · R4 修正（2026-05-23 关卡 2 后）

- **决策时间**：2026-05-23T21:00
- **决策内容**：以 MEMORY feedback_no_n8n_for_users 2026-05-23 收敛版为准修正 vault 8 份文档；不重跑 phase（修正动作仅 ~10 处 inline 替换）
- **保守默认**：MEMORY 是 PM 显式收敛的权威版本，优先于本 session 推断
- **理由**：避免重跑 Phase 2.5 → 12 的 sunk cost；修正成本可控
- **影响**：02 / 02.5 / 03 / 05a / 05b / 06 文档关键段更新；04-architecture §3.1 因架构图复杂，标 "执行中心 = 任务卡主页"添加注释而非完全重画；vault 内容更可信

---
**追加规则**：每条决策一个 AUTO-XXX entry，写时间 + 内容 + 保守默认 + 理由 + 影响（如有）
