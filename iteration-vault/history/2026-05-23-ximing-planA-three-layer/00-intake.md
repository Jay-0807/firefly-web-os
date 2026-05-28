---
phase: 0
created: 2026-05-23
feature: ximing-planA-data-judgment-execution-three-layer
owner: PM (jayyangstudy@gmail.com)
mode: autonomous-night
gates: 2 (PRD + Morning Review)
---

# Phase 0 — Intake & Sizing

## PM 原话（5 点核心诉求）

> 1、我觉得这个里面我们呈现的方式，虽然 A2A 的时候，它有类似于 n8n 工作流的这样子的感觉，但是其实呈现给用户群的时候，其实就应该是数据，精炼和执行。然后这个里面呢，就是数据就是把所有的那一个数据输入，把它显示出来。然后精炼的话，就等于说是把那个具体的 skill 啊，或者怎么执行的一个步骤，把它那个那个搞起来，然后再去执行的话，其实就是。就正常的那一些自动化的一些东西。
>
> 2、就如果用户在 n8n 形式的工作流上面去改这个调整这个东西的话，其实还是麻烦，就是这个东西在交互上和架构上没有什。
>
> 3、我觉得现在的 A2A 形式这样子呈现是不合适的，交互界面应该很简单，A2A 的这个按照安的这个模式，它应该是非常的，就是后端的。就甚至可以不需要有展示界面，是在一个后台去跑，然后但是在交互界面上面呢，它应该越简单越好，请您给一个方案。
>
> 4、基于给你的基于西鸣科技公司的新媒体中心 AI 场景，你觉得我们如何实现更高效的呈现并且达到组织多人多 agent 协同的目的
>
> 5、这里我建议你先梳理出用户操作流程，基于操作流程看整个流程是怎么样的，不同场景不同 ai 工具怎么嵌套怎么配合，数据调用层怎么设计，是否按照数据-精炼-执行这样的层级区分最符合用户使用的同时符合各 agent 的设计，多问我问题，我们先把我们具体的需求梳理收敛一下

## 附件

- `西鸣科技新媒体中心 AI 落地方案梳理 V2.2.pdf`（18 页，文姝撰写）
- `西鸣科技 · 新媒体中心 Plan A 落地前的业务确认清单.pdf`（8 页，12 项 CONFIRM）

PDF 提取报告 by sub-agent，关键发现：
- 西鸣只做**抖音生态 + 飞书**（无小红书 / 无 Shopify / 无 CRM）
- PlanA 范围 = **运营 Agent + 营销总监 Agent + 6 Skill**（4 个 P0 + 2 个候补）
- 接力主轴 = 运营 Agent → 营销总监 Agent → 人工最终采纳（第 7 步强制人工）
- W1-W8 时间线，W1 周二字段口径硬卡点
- ⚠️ 12 项 CONFIRM 客户尚未回填

## 大小分级

**完整级**（>1 周改动）：
- 前端核心交互层重构：task-first + 三层 IA + 自然语言任务卡 + chip 状态接力
- 后端：Drizzle 中央数据中台 + A2A 消息总线（已存在，需对接 Skill）
- 西鸣 PlanA 业务 Skill：4 个 P0 Skill 落地（日复盘 / 异常识别 / 归因 / 营销策略竞争力评估）
- 集成：飞书 webhook 通知

## 模式 & 关卡

- **模式**：autonomous-night（夜间模式，PM 选 "全都带走 - Phase 1.5 + 2 合走"）
- **2 个 ⛳ PM 关卡**：
  - **关卡 1**：Phase 2 PRD（明早 PM 审）— 三选项 + 批数选择
  - **关卡 2**：Phase 12.5 早晨复盘（项目完成后审 merge 决策）
- **4 条 R 红线**触发即 escalate
- 预估时长：本次（Phase 1.5 + Phase 2 PRD）2-3h

## 历史 memory 注入（自动）

| Memory | 状态 |
|---|---|
| `feedback_no_n8n_for_users` | ✅ 与本次需求完全对齐 |
| `feedback_a2a_backend_only` | ✅ 与本次需求完全对齐 |
| `project_ximing_plan_a` | ✅ 范围一致，本次进一步聚焦到 4 P0 Skill |
| `reference_ximing_feishu` | ✅ 通知出口确认走飞书 webhook |
| `project_firefly_repo` | ✅ Next.js 在 web/ 子目录，pnpm 命令前要 cd web |
