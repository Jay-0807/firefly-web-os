# PR 摘要 — Theater 决策记忆能力(M1 + M2 + M3)

> 一句话:把 Theater 从**孤立的像素演示**升级为**组织协同的真实前端** —— AI 替员工开会 → 老板拍板 → 决策沉淀为规则 → 下次自动复用 → 过时可撤回/重议。
>
> **范围**:`1e70f96..383d9bd`,19 commits,53 文件,**+5844 / −186**。全部已部署 `firefly-web-os-private` 生产,Chrome MCP 实测通过。

---

## 1. 交付了什么(产品视角)

| 阶段 | 能力 | 用户能看到的 | 状态 |
|---|---|---|---|
| **前置** | 真 multi-agent 会议 | 10 角色 + 4 议题模板 + CEO 主持 + 头顶气泡 + 流式发言 + 自动报告 | ✅ |
| **M1** | 记住一次决策 | 6 轮僵局 → 升级 → 决策卡 3 方案 → 拍板 → 沉淀"决策先例" + 自动开执行 task | ✅ 生产实测 |
| **M2** | 自动复用 | 同议题再发起 → 命中先例 → 跳过争论 → "流程在长出来"直接对齐 + ROI 节省 HUD | ✅ 生产实测 |
| **M3** | 规则治理 | 点先例看详情(谁/何时/为何/选了啥)→ 可撤回 → "情况已变"可重议(演进链) | ✅ 生产实测(①②),③机制就绪 |

**底层真同步**(这是整个迭代的灵魂,源 PRD"9 项交互升级"被收敛为此):
meeting 不再是空中表演,全程接入 **skill**(加载 agent 技能进 prompt)/ **A2A**(写 a2a_messages)/ **task**(actionItems 自动开单)/ **decision_precedent**(决策沉淀 + pgvector 复用)。

---

## 2. 技术改动地图(按类型)

**数据层**
- `drizzle/0007_decision_memory.sql` + schema:新增 `negotiation_sessions` + `decision_precedents`(含 pgvector embedding + 责任锚点 decided_by NOT NULL + status/supersedes 演进链),`tasks.source_meeting_id`,`theater_meetings` status enum 扩展

**后端编排 + helper**(`web/lib/theater/`,13 文件)
- `meeting-runner.ts` 大改:skill 注入 / a2a 5 处写入 / CEO-moderator 升级状态机 / M2 先例预对齐快路径 / M3 "情况已变"回落
- 新增:`skill-loader` / `a2a-publisher` / `decision-recorder` / `actionitems-to-tasks` / `precedent-matcher` / `meeting-state` / `personas`(10 角色) / `topic-schema`(4 模板) / `sprite-mapping`

**API**(`web/app/api/theater/`,7 路由)
- 新增:`meeting/[id]/decide`(CEO 拍板自 finalize)/ `precedents`(列表)/ `precedents/[id]`(详情)/ `precedents/[id]/supersede`(撤回)/ `roi`(成本聚合)
- 改:`meeting`(templateId)/ `bootstrap`(precedents + sprite-mapping)

**前端**(`web/components/theater/`,10 文件)
- 新增:`DecisionCard`(拍板浮窗)/ `PrecedentList`(先例区)/ `PrecedentMatchedCard`("流程在长出来")/ `RoiHud` / `PrecedentDetailModal`(详情+撤回)
- 改:`ConversationPanel` / `MeetingTopicBar`(模板 chip)/ `OfficeWorldScene`(升级 overlay + 召唤 + 金色闪光)/ `store` / `sse-client` / `event-bus`(+3 SSE 事件)

---

## 3. Debug 历程(为什么 19 个 commit 里有 9 个 fix)

M1/M2 功能逻辑一次写对,但**生产部署踩了 5 类 serverless/DB 环境坑**(与业务无关),靠 Chrome MCP 连真实浏览器逐个揪出:

| commit | 修的坑 |
|---|---|
| `0ed1023` | serverless 内存 resumer 不跨实例 → /decide 自己 finalize |
| `b7d9278` `64fe2d2` | vector 列崩 neon driver(读 SELECT* / 写 null 双向) |
| `d3e9cb3` `8e198ab` | 真因 `42P01` 表不存在(生产库≠本地库,migration 跑错库)→ 一次性建表端点 |
| `7625c8b` | serverless SSE 跨实例送不到 → 前端本地清除 |
| `b927f99` | React effect race → 决策先例刷新显示 0 |

> 中间 `4f98032`/`5909c67` 是用户误 revert,`14ccfd2` 恢复 —— 三者净抵消。

**这 5 类坑已沉淀进编排器 skill**(`integrations/serverless-prod-gotchas.md` + Phase 4/7/10/12 接线 + Phase 12 Step 0 硬关卡),M3 三个新 endpoint 已自动避开、一个没重踩。

---

## 4. 生产实测证据(Chrome MCP)

- **M1**:走会议室 → 点"客诉激增"→ 6 轮升级 → 决策卡 → 点"批准方案 A"→ 200,写 precedent(decidedBy=杨绍杰)+ 自动开 task
- **M2**:同议题再发起 → 报告卡"命中先例,各部门按上次方案对齐,无需重新讨论"→ agent"同意对齐执行"×N
- **M3**:点先例 → 详情弹窗(生效中徽章/高亮被选方案/理由/撤回按钮)→ 点撤回 → 列表 2→1,数据 `active=1 / superseded=1`(标记非删除,可审计)

---

## 5. 剩余 + 部署注意

**M3 剩余**(下次拣选):
- ROI 时薪配置化(唯一需 migration → 走生产建表端点)
- 9 项交互升级里推后的 5 项(语义组队可视化 / A2A 消息分色 等)

**部署注意**:
- 生产 DB 的 0007 两表已建(一次性端点跑过,端点已删)
- 后续若再加表/列:**必走** `integrations/serverless-prod-gotchas.md` 第 ①② 条(生产库≠本地,用端点建表)
- push 默认 origin(私有),不动 public 镜像

---

## 6. 迭代文档(均在 iteration-vault/)

00-intake → 02-PRD(⛳关卡)→ 02.5~06 设计 → INDEX/RULES → 12.5 早晨复盘(M1/M2)→ M3-PRD → 本摘要。完整可追溯。
