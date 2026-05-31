# Iteration Vault INDEX

> Phase 5.9 v4 模块 5 压缩产出。Phase 6+ 实施时强制读本文 + RULES.md,**不读全量设计文档**。

## 本次迭代一句话

把 Theater 从孤立的像素演示**升级为组织协同的真实前端** — meeting 接入 skill / a2a / task,人拍板沉淀为 decision_precedent。

## 文件地图

```
iteration-vault/
├── 00-intake.md           — PM 原话 + memory 摘要 + 大小判定
├── 01-clarified-requirement.md — 收敛后的诉求(否定 9 项交互糖)
├── 01.5-user-research.md  — 3 画像(PM / 老板 / 员工)+ 旅程
├── 02-PRD.md              — ⛳ 关卡 1 通过的 PRD,详细 spec + 20 AC
├── 02.5-brainstorm-converge.md — 4 个关键决策 + 评分(都选 A)
├── 03-impact-analysis.md  — 23 个文件改动,~1600 LOC
├── 04-architecture.md     — 数据流图 + 模块设计 + 状态机
├── 04.5-api-design.md     — 新增 2 endpoints + 2 SSE events
├── 05a-ux-design.md       — 90 秒演示流程 + 反馈分级
├── 05b-ui-spec.md         — DecisionCard / PrecedentList / scene 改动
├── INDEX.md  ←── 本文
├── RULES.md  ←── 实施前必读
├── 06-task-breakdown.md   — 任务拆解(M1 8 个 milestone)
└── 07-implementation-log.md — Phase 7 实施时滚动追加
```

## M1 范围(本批)

7 项:
1. Skill body 注入 meeting prompt
2. Meeting → A2A 5 处写入
3. ActionItems → Tasks 自动开单
4. 升级状态机 + 召唤 CEO + 决策卡
5. POST /decide endpoint + decision_precedent 写入
6. 强反馈(金色闪光 + toast)+ ConversationPanel PrecedentList
7. Phaser 暂停态(红色 overlay + 横幅)

## 关键决策一句话

| 决策 | 选择 |
|---|---|
| 决策卡渲染 | **React DOM 浮窗**(复用 MeetingTopicBar 模式) |
| Skill 注入 | **启动时一次性算**(skill-matcher haiku 4.5) |
| A2A 粒度 | **5 处粗粒度** |
| 升级触发 | **6 轮硬阈值 + keyword 双信号** |

## 关键文件(实施时必动)

| 文件 | 改动 |
|---|---|
| `web/lib/db/schema/theater.ts` | 加 2 表 + status enum 扩展 |
| `web/db/migrations/0007_*.sql` | 新建 |
| `web/lib/theater/meeting-runner.ts` | MAJOR refactor |
| `web/lib/theater/{skill-loader,a2a-publisher,decision-recorder,actionitems-to-tasks}.ts` | 4 个新文件 |
| `web/app/api/theater/meeting/[id]/decide/route.ts` | 新建 |
| `web/app/api/theater/precedents/route.ts` | 新建 |
| `web/components/theater/{DecisionCard,PrecedentList}.tsx` | 新建 |
| `web/components/theater/scene/OfficeWorldScene.ts` | 加 escalation handler |
| `web/lib/theater/{store,sse-client}.ts` | 扩展 |

## 不动的现有功能

- 4 议题模板 / 10 personas / MeetingTopicBar / 报告卡渲染 / SSE 现有 6 个事件 / 0006 migration / Phase 6 之前的代码债 audit
