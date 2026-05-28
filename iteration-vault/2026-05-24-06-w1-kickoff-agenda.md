---
date: 2026-05-24
scope: W1 周一启动会 agenda
duration: 1 天（半天客户方对齐 + 半天技术 setup）
participants: PM + 业务方 5 角色 + 后端 + 前端 + 数据团队
updated: 2026-05-24 (加增量 ②③ 议程 / 启动前置加 16 CONFIRM + ADR ✅ + 2 份 incremental 设计阅读)
---

# W1 周一启动会 Agenda

## §0. 启动前置（W0 周五之前完成）

- [ ] 5 角色访谈纪要全部收齐（[2026-05-24-04-stakeholder-interview-script.md](2026-05-24-04-stakeholder-interview-script.md) §6 含增量 §2.6 + §5.3）
- [ ] **16 CONFIRM** 飞书问卷 ≥ 12 项业务方回填（[2026-05-24-05-12-confirm-feishu-form.md](2026-05-24-05-12-confirm-feishu-form.md) 增量 ② 加 CONFIRM-13..16 4 项）
- [x] PM 通过 ADR-001..007 7 项决策（2026-05-24 早晨复盘已接受，[history/12.5-morning-review-RESOLVED.md](history/2026-05-23-ximing-planA-three-layer/12.5-morning-review-RESOLVED.md)）
- [x] history 24 文档 patched-2026-05-24 完成（Agent A 跑完 ~36 Edit）
- [ ] 业务方读 [增量 ② 设计](history/2026-05-23-ximing-planA-three-layer/incremental-1-marketing-director-2-skills.md) §1-§4（PM 提前发飞书）
- [ ] 业务方读 [增量 ③ 设计](history/2026-05-23-ximing-planA-three-layer/incremental-2-ai-control-2-skills.md) §1-§3（PM 提前发飞书）
- [ ] 启动会会议室 + 飞书会议链接预约
- [ ] firefly 工作目录 ready：`cd web && pnpm install` + `pnpm typecheck` 通过

---

## §1. AM 9:00-10:15 · 开场 + 范围对齐（业务方 + 全员，原 9:00-10:00 + 15 分钟增量讲解）

| 时间 | 内容 | 主讲 |
|---|---|---|
| 9:00-9:10 | 欢迎 + 自我介绍 | PM |
| 9:10-9:30 | V1 PlanA 范围 5 个 PPT 页：① 三层「数据→判断→执行」② 2 Agent ③ 4 Skill ④ 5 角色 ⑤ W1-W8 时间线 | PM |
| 9:30-9:50 | 业务方 Q&A 关键问题对齐 | 全员 |
| 9:50-10:00 | 5 个 must-fix 安全项简介（OWASP LLM）+ 业务方理解度确认 | PM |
| **10:00-10:15** | **增量 ②③ 5/24 加：营销总监 +2 P0 Skill（market-insight L4 + viral-creative L5 半自动版）+ AI 中控 Agent +2 L1 Skill 范围说明**；W4-W7 排期变化 + W7 工作量提示 | PM |

**产出**：会议纪要 + 业务方书面/口头确认范围（含增量 ②③）

**critical**：CONFIRM-15 viral-creative 人填 4 标签接受度 → 业务方必须当场确认。不接受 → V1 viral-creative 推 Phase 2。

---

## §2. AM 10:00-12:00 · 12 CONFIRM 剩余补齐（业务方核心 3 人）

| 时间 | 内容 | 主讲 |
|---|---|---|
| 10:00-10:30 | 浏览 12 CONFIRM 已填项；标识 ≥ 8 项确认 | PM |
| 10:30-11:00 | CONFIRM-01 字段口径 28 项逐项 review + 当场修正歧义 | 运营 + 数据 |
| 11:00-11:30 | CONFIRM-05/06 异常阈值 + 6 维归因 — 业务方拍板 | 营销总监 + 运营 |
| 11:30-12:00 | CONFIRM-09/10 权限层 + 反馈机制 — 业务方拍板 | 营销总监 + CEO（视频接入）|

**产出**：12 CONFIRM ≥ 10 项确认 + 业务规则 V1 阈值定型

**注**：CONFIRM-09 权限层 L1/L2/L3 默认 L2，让业务方在会上签字。

---

## §3. PM 12:00-13:30 · 午餐 + 业务方离场（PM/技术继续）

---

## §4. PM 13:30-15:00 · 技术 Day 0 实施（后端 + 数据）

### T-W1-Day0-01 · ADR-002 Phase 7 Day 0 verify（30min）
- Read `web/lib/db/schema/task.ts` + `workflow.ts`
- 判断 task 字段是否够用 / 是否需要扩展
- 决定：用 task + metadata jsonb 扩展 OR 新建 task_extensions 关联表

### T-W1-Day0-02 · 西鸣 org 注入（30min）
- 写 `scripts/seed-ximing-org.ts`
- 注入：1 org + 5 employees（5 角色映射 firefly system role + employee.title）+ 1 department（"新媒体中心"）
- 跑 `pnpm tsx scripts/seed-ximing-org.ts` 验证

### T-W1-Day0-03 · 字段口径 → business_rules 表初始化（30min）
- Drizzle migration: 新建 `business_rules` 表
- 写 `scripts/seed-ximing-rules.ts` 注入 CONFIRM 已确认的阈值
- 验证：`pnpm db:studio` 查看

### T-W1-Day0-04 · 飞书 token 配置（30min）
- 数据团队提供飞书 webhook + OpenAPI token
- 配置 `.env`：`FEISHU_APP_ID` / `FEISHU_APP_SECRET` / `FEISHU_WEBHOOK_URL`
- 测试 `lib/feishu/webhook.ts`（新建）发送测试消息

---

## §5. PM 15:00-16:30 · 前端 Day 0 实施

### T-W1-Day0-05 · 3 工作区路由骨架（45min）
- 新建 `app/(workspaces)/layout.tsx`（顶部导航 + 默认进入 /execution）
- 新建 `app/(workspaces)/execution/page.tsx`（任务卡列表骨架 - 三态 only）
- 新建 `app/(workspaces)/data/page.tsx`（数据源状态骨架）
- 新建 `app/(workspaces)/judgment/page.tsx`（业务规则中心骨架）
- `pnpm dev` 验证三工作区可切换 + URL state

### T-W1-Day0-06 · 5 employees 登录测试（45min）
- 用 Better Auth 创建 5 个测试账号（运营 / 营销总监 / 新媒体负责人 / CEO / AI 中控）
- 每个账号登录验证 RBAC 权限差异
- 比如：运营不能改全局阈值（`PUT /api/rules/:id?scope=global` → 403）

---

## §6. PM 16:30-17:45 · 总结 + W2 任务排期 + 增量 ②③ owner 分配（原 16:30-17:30 + 15 分钟）

| 时间 | 内容 | 主讲 |
|---|---|---|
| 16:30-17:00 | Day 0 完成项 review + 阻塞项 escalation | PM |
| 17:00-17:20 | W2 任务排期（4 P0 Skill 实施）+ owner 分配 | PM |
| 17:20-17:30 | 5 must-fix 启动：MF-01 owner / MF-03 owner / MF-05 owner 当场认领 | 后端 |
| **17:30-17:45** | **增量 ②③ owner 分配**：W4-W5 market-insight + viral-creative Skill body / W7 field-completeness + work-order + dashboard 5 task | PM + 后端 + 前端 |

---

## §7. W1 周二 9:00 硬卡点 checkpoint

- [ ] 字段口径文档 v1 定稿（CONFIRM-01 完成）
- [ ] 数据接入 ≥ 1 个 OpenAPI 通过测试（CONFIRM-02 部分）
- [ ] business_rules 表初始化完成（5 类 ≥ 11 条规则）
- [ ] 西鸣 org + 5 employees 注入成功
- [ ] 5 角色登录 RBAC 验证通过
- [ ] 3 工作区路由 + 默认进入执行中心 OK
- [ ] 飞书 webhook 配置 + 发送测试消息成功

任一未通过 → W1 顺延 1 天，W2 任务相应推迟。

---

## §8. W1 周三-周五 任务

按 [history/2026-05-23-ximing-planA-three-layer/06-task-breakdown.md](history/2026-05-23-ximing-planA-three-layer/06-task-breakdown.md) §3 但 patch ADR：

| Day | 任务 |
|---|---|
| Wed | T-W1-02 字段口径文档定稿 + T-W1-03 schema 完成 + T-W1-04 飞书接入 |
| Thu | T-W1-05 抖音接入 + T-W1-06 巨量算数接入 |
| Fri | T-W1-08 W1 验收 + 业务方 demo |

W2 启动条件：W1 周五通过 → W2 周一启动 4 P0 Skill 实施。

---

## §9. 增量 ②③ W4-W7 排期补丁（5/24 加）

| Week | 原任务 | 增量任务 | 总 | owner 分配（W1 启动会预定）|
|---|---|---|---|---|
| W4 | 5 | +2 (INC-1) | 7 | T-W4-INC-01 market-insight Skill body → 后端 + 营销总监；T-W4-INC-02 viral-creative Skill body + tag-input UI → 后端 + 前端 + 营销总监 |
| W5 | 5 | +2 (INC-1) | 7 | T-W5-INC-03 Inngest fanout 改造 → 后端；T-W5-INC-04 judgment-layer 3 chip UI → 前端 |
| W6 | 6 | +1 (INC-1) | 7 | T-W6-INC-05 business_rules seed 8 条 → 后端 + 营销总监 |
| W7 | 5 | +5 (INC-1 + INC-2) | 10 ⚠️ | T-W6-INC-06 增量验收 → 营销总监；T-W7-INC-01..04 field-completeness + work-order + dashboard → 后端 + 前端 |

**⚠️ W7 阻塞风险**：10 task 1 周可能紧。两选项：
1. 按计划 W7 全跑（推荐，技术上可行）
2. T-W7-INC-04 dashboard 推 W8 D1（不影响主线 W8 验收）

W3 中期评估时决定。
