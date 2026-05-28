---
phase: 11
created: 2026-05-23
gan: light (self-check)
status: draft (W8 实测后填入实际指标)
patched_at: 2026-05-24
patched_by: vault-patch-B (orchestrator)
adrs_applied: [ADR-002, ADR-005]
---

# Phase 11 — Release Notes (V1 PlanA)

## Release: firefly-ximing-planA-v1.0.0

**发布日期**：2026-05-XX（W8 验收通过后）
**版本号**：v1.0.0
**面向客户**：西鸣科技新媒体中心

---

## 🎯 What's New（V1 PlanA 新功能）

### 三层架构 UI（核心交互重构）
- **📊 数据中心** — 数据 schema / 字段口径 / 数据快照查询
- **🧠 判断中心**（默认页）— 任务卡列表 / chip 接力 / 业务规则中心
- **🚀 执行中心** — 飞书通知 / 案例沉淀 / Agent 监控 / 强制人工审计

### task-first 主入口
- 顶部"我要做..." 输入框，反向调度数据→判断→执行
- 单页任务卡，无 n8n 工作流编辑器，无 A2A 消息可视化

### 2 个岗位 Agent
- **运营 Agent**（执行层）— 内嵌 3 Skill：日复盘 / 异常识别 / 归因
- **营销总监 Agent**（主管级）— 内嵌 1 Skill：营销策略竞争力评估

### 自然语言任务卡 + chip 接力
- 1 张卡 = 1 次业务请求，全程不跳页
- chip 状态实时（SSE 推送）+ 置信度颜色编码（绿 ≥0.7 / 黄 0.4-0.7 / 红 <0.4）
- 智能推荐接力 + 一键 confirm

### 业务规则显性化（r4 第 1 维）
- chip 内 inline 看规则 + 调阈值
- 业务规则中心独立页面
- 阈值改可选 [仅本任务 override] / [全局更新]

### 第 7 步人工 checkpoint（r4 第 2 维）
- 营销总监决策强制必填 reason ≥ 10 字
- 3 选项：采纳全部 / 修改后采纳 / 拒绝
- 飞书 webhook 自动推送决策给运营 + CEO

### 强制人工选项（防 Agent 越界）
- 4 类自动激活：预算 / 价格 / 品类调整 / 活动节奏
- 升级路径：[我现在拍板] / [升级到 CEO] / [暂搁置]

### 数据来源标注（r4 第 3 维）
- 每个 chip 可点 [查看快照] 看本次判断用的数据
- data_snapshots 表 1:1 任务卡

### 5 角色权限（Better Auth + RBAC）
- 运营 / 营销总监 / 新媒体负责人 / CEO / AI 中控
- 权限矩阵详 [docs/rbac-matrix.md](docs/rbac-matrix.md)

### 飞书通知
- 4 个通知模板：task-completed / handoff-needed / checkpoint-needed / overdue
- HMAC-SHA256 signature 验证（防冒名）

### AI 中控轻量版
- 案例归档（每任务卡自动存）
- Agent 监控 dashboard
- 强制人工选项审计

---

## ⛔ Breaking Changes

**无**。V1 PlanA 完全新增 module，与 firefly 现有功能（theater 等）零冲突。

---

## 🔧 Migration Notes

**无需 migration**。[patched-2026-05-24 ADR-002 + ADR-005]：实际改动 = 新增 **1-2 张关联表**（`business_rules` 必建 + 可选 `task_extension`）+ 复用 firefly 现有 `task` / `sopGraph` / `sopRun` / `agentMessage` / audit log + 西鸣 org 4 P0 Skill 注入 `skills` 表（source='company', orgId=西鸣，body=markdown）+ 西鸣 org 5 employees + role+title 双层（ADR-001，不新增 RBAC 表）。不影响现有数据。

---

## ⚠️ Known Issues / Limitations（W1-W8 暂行）

| ID | 限制 | 推迟到 |
|---|---|---|
| L-01 | 不支持手机端（仅 PC web ≥ 1024px）| Phase 2+ |
| L-02 | 不接 Shopify / 小红书 / CRM（仅抖音生态 + 飞书）| Phase 2+ |
| L-03 | 不支持同岗位多人同操作一份数据 | Phase 3 |
| L-04 | 不支持个人微调 / PR / 回滚 | Phase 2+ |
| L-05 | 直播 / 编导 / 达人 / 供应链 Agent 不上 | Phase 2-3 |
| L-06 | AI 中控仅轻量版（日志 + 案例归档）| Phase 2+ |
| L-07 | 业务规则改阈值仅限单任务 override；全局改需 marketing-director / CEO 权限 | 已是设计意图 |
| L-08 | 12 项 CONFIRM 中 X 项使用 V1 默认假设（W4 中期评审前业务方需回填）| W4 中期评审 |

---

## 📊 W8 验收结果（PENDING-IMPL，W8 真实跑后填入）

| 指标 | 目标 | 实测 | 通过? |
|---|---|---|---|
| 日复盘覆盖率 | ≥ 90% | TBD | TBD |
| 异常识别准确率 | ≥ 75% | TBD | TBD |
| 归因维度命中率 | ≥ 60% | TBD | TBD |
| 营销建议采纳率 | ≥ 40% | TBD | TBD |
| 第 7 步反馈填写率 | ≥ 95% | TBD | TBD |
| 跨 Agent 接力成功率 | ≥ 90% | TBD | TBD |
| 业务方 NPS | ≥ 7 | TBD | TBD |

---

## 🙏 Acknowledgments

- **西鸣科技业务方**：方案 V2.2 + Plan A 业务确认清单
- **firefly 现有架构**：A2A / Inngest / Skills / SOP / RBAC / Better Auth / Vercel AI Gateway 全部直接复用
- **autodev / superpowers / Karpathy 4 原则**：方法论支撑
- **r4 哲学三维**：业务规则显性化 / 人工保留点 / 数据来源标注

---

## 🔮 Phase 2+ 路线图（Preview）

1. 个人微调 + PR + 回滚
2. 同岗位多人协作
3. 直播 / 编导 / 达人 Agent
4. 完整 AI 中控（工单系统）
5. Shopify / 小红书 / CRM 接入评估

---

## §X · GAN 自检（7 redlines）

| Redline | 自检 |
|---|---|
| R1-R7 | ✅ 所有功能描述符合 RULES.md 19 项 hard rules |

✅ Phase 11 通过自检。
