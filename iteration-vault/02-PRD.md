# Firefly · 决策记忆 + Theater 同步联动 · 迭代 PRD

> ⛳ **关卡 1 PRD ⛳** — PM 必参与审批。审批通过后启动夜间模式 Phase 2.5-12 autonomous,M1 单批,M2 第 2 批夜跑。

**版本**: v1.0
**日期**: 2026-05-28
**主笔**: Claude (Opus 4.7 1M)
**编排器**: firefly-web-os-orchestrator-skill v4
**前置**: PM 提交的 `PRD-decision-theater.md`(决策记忆 + 9 项交互升级)+ 3 个澄清回答

---

## 1. 背景与命题(承接 + 收敛)

源 PRD 提出两个相关但不等价的诉求:
- **A**: 让一次 HITL 决策能被记住、下次自动复用 — 决策记忆能力
- **B**: 在 Phaser Theater 上做 9 项交互升级 — 把上面这套逻辑演给人看

PM 在澄清中**否定了 B 部分的"加交互糖"路径**,代之以:

> 把 sop、组织协同和 skill 如何与 theater 做到同步

**这一句话改写了本次迭代的本质论断** — 从"加视觉效果"变成"打通数据闭环"。

### 1.1 问题陈述

调研发现(完整数据见 [00-intake.md](./00-intake.md) + research log):

**Theater 当前是孤立的可视化演示**,跟 firefly 底层 3 大系统(SOP / A2A 协议 / Skill 系统)几乎完全脱钩:
- meeting-runner 调 LLM 时**不加载任何 enabled skill 的 body** — skill 系统形同虚设
- meeting 编排过程**不写 `a2a_messages` 表** — A2A 协议不知道这场会发生过
- meeting 报告的 `actionItems`**不变 `tasks`** — 决议挂在空中,没人执行
- 不触发 SOP `approval_gate` / `review_gate` 节点 — SOP 引擎跟会议绝缘
- 知识库 1536 维 embedding 已就位 — 但 theater 完全没做 RAG

→ 直观后果:**演示翻车风险高**。客户看 demo 时,PM 没法回答"AI 决议完了谁去执行?"、"昨天那场会议沉淀了什么?"、"为什么这个 agent 这么说?(因为它有 skill 加持还是瞎编?)"

### 1.2 命题升级

把 Theater 从"演示性可视化"升级为**组织协同的真实前端**:

```
原 PRD 视角: Theater 是一个独立的演示舞台,演给客户看 firefly 能干啥
本次升级:    Theater 是 firefly 底层数据流的"前端表演",
              所有 meeting 操作都映射到 sop/skill/a2a/task 的真实写入
```

视觉(像素 / 气泡 / 报告卡)只是这套数据流的副产物,而非逻辑本身。

---

## 2. 目标(分 M1 / M2)

### M1 — "记住一次决策 + Theater 接入主数据流"(本次单批跑)

**逻辑层目标**:
1. ✅ 每个参会者带 **skill body** 入会(skill matcher 实际被调用,而非只 fallback persona)
2. ✅ Meeting 全程写 **`a2a_messages` 表**(inform/sync/commit/escalate,带 thread_id)
3. ✅ Meeting 报告的 actionItems 自动开 **task**(ownerEmployeeId 严格约束到参会者)
4. ✅ 一场 meeting 完整状态机:**escalated → 召唤 CEO 决策卡 → 人拍板 → 写 decision_precedent**(M1 只写,M2 才预对齐复用)
5. ✅ 新建 2 张表 **`negotiation_session`** + **`decision_precedent`**(含 embedding 字段,M1 只写不查)

**视觉层目标**(只为支撑数据流,不做花哨):
6. ✅ 决策卡 — Phaser 内浮窗,显示 3 方案 + 推荐折中 + "AI 提议、人决策、责任在签字人"标语
7. ✅ "好被定义" 强反馈 — 拍板瞬间高亮 + 一句 toast("这条规则已沉淀")
8. ✅ 暂停态视觉 — 6 轮不收敛 → 画面进入红色提示,agent 停止通信
9. ✅ 召唤决策人 — 走出 CEO 办公室,寻路入会议室,光柱标识
10. ✅ ConversationPanel 新增"决策先例"区 — 显示本次新沉淀的规则

### M2 — "复用 + 流程在长出来"(第 2 批夜跑)

11. 先例预对齐 hook — meeting 启动前用 topic_embedding 检索 `active` 先例;命中(≥τ)→ 注入 agent 上下文 → 跳过升级直接对齐散会
12. "流程在长出来" 反馈 — 命中先例时 agent 不开会争论,显示"agent 复用了上次 CEO 的决定"对比卡
13. ROI HUD — 角落显示本次/累计省下的工时与金额(估算用 baseline = 6×90min)
14. 先例查看入口 + 决策卡撤回 — 列表 + 详情 + "撤回这条规则"(画像 2 痛点回应)

---

## 3. 范围决策矩阵 — 源 PRD 9 项交互升级 vs 本次实现

| # | 源 PRD B 部分 | 本次决策 | 落点 |
|---|---|---|---|
| ① | 语义组队可视化 | **推 M3** | M1 不动 — 现 sprite 选员工已经按 sprite_id,够用 |
| ② | A2A 消息分色(inform/sync/escalate) | **推 M2** | M1 先把 a2a_messages 写进去,M2 再做分色可视化 |
| ③ | 死循环暂停态 | **M1 ✅** | meeting-runner 加 max_unresolved_round=6 触发 |
| ④ | 召唤决策人 | **M1 ✅** | escalate 后 SSE event → Phaser 召唤 CEO 寻路 |
| ⑤ | 页内决策卡 + 就地拍板 | **M1 ✅** | 关键 — Phaser 内浮窗 + POST /api/theater/meeting/[id]/decide |
| ⑥ | "好被定义"强反馈 | **M1 ✅** | 拍板成功 toast + 决策先例区高亮新行 |
| ⑦ | 同话题复用对比 | **M2** | 依赖先例预对齐 hook |
| ⑧ | ROI HUD | **M2** | 依赖 cost_actual_minutes 计时累积 |
| ⑨ | 先例查看入口 | **M2** | 列表 + 详情,复用现有知识库视图样式 |

---

## 4. M1 详细功能 Spec

### 4.1 Skill body 注入 meeting prompt

**触发**: meeting-runner 每个参与者 generateText 时
**当前**: `p.agent?.systemPrompt ?? '' + getPersona(spriteId).systemPrompt`
**改后**:
```
[base persona]
[agent.systemPrompt(如有)]
[新增] 你在公司被认证的能力(skill list):
  - <skill-1-name>: <skill-1-summary>(从 frontmatter 取,不取 body)
  - ...最多 3 条
[新增] 当前议题相关性最强的 skill body:<top-1 skill 的 body 前 500 字>
```

**业务规则显性化(r4 第 1 维)**:
- 一个参会者注入的 skill 总字数 ≤ 1200 字(防 token 爆炸)
- skill 选择策略:**优先 enabled=true 的 skill,按 frontmatter 里 "relevance_tags" 跟议题 keyword 匹配的前 3 个**
- 若该 agent 没绑定任何 skill → 走 persona fallback,**不报错**
- skill_matcher.ts(haiku 4-5) 在 meeting 启动时**一次性**为所有参与者算 skill 相关性,不是每轮重算

**数据来源标注(r4 第 3 维)**:
- skill body 来自 `skills.body`(text)
- skill frontmatter 来自 `skills.frontmatter`(jsonb)
- enabled 状态来自 `agent_skills.enabled`

**Acceptance Criteria**:
- AC1: meeting 启动前 server log 打印 `[skill-injection] participant=<name> skills=[<id-1>, <id-2>]`
- AC2: 单个参与者注入的 skill 总字数 ≤ 1200
- AC3: 议题"客诉激增升级处置" → 客服主管参与者注入 skill 应包含 `marketing-competitiveness` 或 `viral-creative-analysis` 之一(西鸣 seed)

### 4.2 Meeting → A2A 消息写入

**触发点**: meeting 生命周期 5 处
1. meeting 创建 → 写 1 条 `a2a_messages`(type='inform', sender=initiator, summary=topic)
2. 每轮发言 → 写 N 条(type='sync', sender=speaker, summary=chunk 前 200 字, threadId=meetingId)
3. 收敛 → 写 1 条(type='commit', sender=moderator-agent, summary=report.summary)
4. 升级(6 轮不收敛) → 写 1 条(type='escalate', receiverEmployeeId=CEO, requiresHumanApproval=true)
5. CEO 拍板 → 把 escalate 那条的 receiverActionStatus='accepted', 写 decided_at

**人工保留点字段(r4 第 2 维)**:
- escalate 消息的 `receiverActionRequired=true`、`receiverActionStatus=null`
- CEO 拍板后 → `receiverActionStatus='accepted'`, `senderApprovalStatus='approved'`

**Acceptance Criteria**:
- AC4: 一场 4-参会者 8-轮 meeting → a2a_messages 表至少 +10 行(1 inform + 8 sync + 1 commit)
- AC5: 升级场景 → 多 +1 escalate 行,并在 CEO 拍板后 update 为 accepted
- AC6: a2a_messages.threadId == theater_meetings.id(用 meeting id 当 thread id,逻辑统一)

### 4.3 ActionItems → Tasks 自动生成

**触发点**: meeting completed 后,基于 `report.actionItems[]`
**改写规则**:
```ts
for (const item of report.actionItems) {
  // 业务规则:owner 必须是参会者,否则 fallback initiator
  const owner = participants.find(p => p.id === item.ownerEmployeeId)
    ?? participants.find(p => p.role === 'owner')  // CEO
    ?? participants[0];

  await db.insert(tasks).values({
    orgId, title: item.description,
    ownerEmployeeId: owner.id,
    status: 'pending',
    sourceMeetingId: meetingId,  // 新增字段
    deadline: item.deadline ? new Date(item.deadline) : null,
  });
}
```

**业务规则显性化**:
- LLM 生成的 `ownerEmployeeId` 可能 hallucinate → 必须约束到参会者列表
- 若 hallucinate → 不报错,fallback CEO → 再 fallback 第一个参会者
- 不阻塞 meeting 完成,task 写入失败时 console.error 但 meeting 报 success

**Acceptance Criteria**:
- AC7: meeting 完成后 GET /api/tasks 必须新增 ≥ N 行(N = report.actionItems.length)
- AC8: 每行的 owner 在参会者列表里
- AC9: 每行的 sourceMeetingId == meeting id(用于以后追溯)

**Schema 变更**: `tasks` 表新加 `source_meeting_id` uuid nullable

### 4.4 升级 + 召唤决策人 + 决策卡

**状态机扩展**(theater_meetings.status enum):
```
gathering → discussing → reporting → completed
                       ↘ escalated_pending → escalated_resolved → completed
                                          ↘ escalated_dismissed
```

**触发条件**: meeting-runner 检测到任一:
- 已 6 轮 + moderator 仍说 converged=false
- 任一参与者发言里出现"无法决定 / 需要老板拍板 / 不能擅自"(简单 keyword 检测,精度可在 M2 用 generateObject 升级)

**SSE 事件**:
```
type: 'theater.meeting.escalated'
data: { meetingId, options: [3 个 LLM 生成的方案], dissents: [...], summonedEmployeeId }
```

**Phaser 反馈**:
- 画面进入红色 vignette(0.3 alpha 红色 overlay,会议室四周脉冲)
- 所有非 CEO 参与者头顶 `discussing` → `overloaded`(已有 sprite state)
- CEO 从 CEO 办公室寻路到会议室,光柱跟随(新加 Phaser tween:亮黄色柱状 ParticleEmitter)
- 到位后弹出**决策卡 Phaser 浮窗**

**决策卡 UI 规范**:
```
┌──────────────────────────────────────────┐
│  ⚖️ 需要老板拍板                            │
│  ─────────────────────────────────       │
│  议题: <topic>                             │
│  分歧: <dissents 简述,最多 2 行>             │
│  ─────────────────────────────────       │
│  方案 A: <option-1>                       │
│        风险: <option-1.risk>              │
│  方案 B: <option-2>                       │
│        风险: <option-2.risk>              │
│  方案 C(推荐): <option-3>                 │
│        风险: <option-3.risk>              │
│  ─────────────────────────────────       │
│  AI 提议、人决策、责任在签字人              │
│                                          │
│  理由(选填):  [textarea]                   │
│  [批准方案 A] [批准 B] [批准 C(推荐)] [否决] │
└──────────────────────────────────────────┘
```

**人工保留点字段**:
- 决策卡上 4 个按钮:批准 A/B/C / 否决,**必须有人点击**才推进
- "AI 提议、人决策、责任在签字人" 标语强制显示
- 否决 → 重新进入 discussing(2 额外轮)

**Acceptance Criteria**:
- AC10: 6 轮 + 仍 dissent → 5 秒内 SSE 推 `theater.meeting.escalated`
- AC11: CEO 寻路到会议室坐下后才弹决策卡(不能空中弹)
- AC12: 决策卡渲染的 3 方案文本不为空,长度 5-200 字
- AC13: 任一按钮被点击后,前端 POST `/api/theater/meeting/[id]/decide`,后端 update theater_meetings.status='escalated_resolved'

**API**: 新增 `POST /api/theater/meeting/[id]/decide`
```ts
body: { decisionOption: 'A' | 'B' | 'C', rationale?: string, dismissed?: boolean }
// 写 decision_precedent + update a2a_messages 那条 escalate
```

### 4.5 "好被定义" 强反馈 + 决策先例区

**触发**: POST /api/theater/meeting/[id]/decide 成功后 SSE 推:
```
type: 'theater.decision.recorded'
data: { meetingId, precedentId, question, chosenOption, decidedByName }
```

**Phaser 反馈**:
- 决策卡淡出 + 0.5 秒金色闪光(用 GameObject scale tween)
- 头顶 Toast: "这条规则已沉淀为公司规则"(右上角 4 秒)

**ConversationPanel 反馈**:
- 在"会议纪要"区上方新增**"决策先例"区**(常驻),显示最近 5 条 active 先例,每条:
  ```
  ⚖️ <question 截断 60 字>
       由 <decidedByName> 于 <relative time> 拍板
       [查看详情] (M2 才做详情页,M1 这里展示 hover tooltip 显示 chosenOption)
  ```

**Acceptance Criteria**:
- AC14: 决策卡确认后 1 秒内出现金色闪光 + toast
- AC15: ConversationPanel "决策先例"区刷新出新行,显示问题 + 决策人 + 时间
- AC16: 决策先例区数据来自 GET `/api/theater/precedents?orgId=<>`(新增轻量 endpoint)

### 4.6 暂停态视觉

**触发**: meeting status == 'escalated_pending' 期间
**Phaser**:
- 会议室地板 0.3 alpha 红色 overlay
- 所有参会者头顶停止冒气泡(transcript 暂停推送)
- 顶部弹出红色横幅:"协商陷入死循环(已 6 轮),正在召唤老板"(2 秒后渐隐)

**Acceptance Criteria**:
- AC17: status 切换到 escalated_pending 后 0.5 秒内出现红色 overlay
- AC18: status 切换到 escalated_resolved 后 0.5 秒内红色 overlay 消失

### 4.7 召唤决策人(承 4.4)
见 4.4 决策卡前置动画。同一 hook。

---

## 5. M2 功能 Spec(第 2 批,本 PRD 只标 placeholder)

### 5.1 先例预对齐 hook

`/api/inngest/theater-meeting` 启动步骤前置:
```ts
const topicEmbedding = await embed(topic);
const matched = await db.query.decisionPrecedents.findFirst({
  where: and(eq(orgId), eq(status, 'active'),
    sql`embedding <=> ${topicEmbedding} < 0.3`),  // 余弦阈值待 pilot 调
  orderBy: sql`embedding <=> ${topicEmbedding}`,
});
if (matched) {
  // 注入到每个 agent 的 system prompt,outcome='precedent_applied'
  // 跳过 4 轮 round-robin,直接 1 轮"对齐发言"后 commit
}
```

### 5.2 "流程在长出来" 对比卡
M2 视觉:命中先例时 Phaser 不展开 6 轮发言,而是显示一个对比卡 "上次 @ 2026-05-10 老板说:...,本次 agent 自动对齐"。

### 5.3 ROI HUD
角落组件,显示 `cost_actual_minutes` 累积。基线参数可在 settings 配。

### 5.4 先例查看入口 + 撤回
列表 + 详情,复用 sops 列表视图样式。撤回 = update status='superseded' + supersedes_id 链。

---

## 6. 数据模型变更

### 6.1 新增表

**`negotiation_session`**(每场 meeting 一行,可与 theater_meetings 1:1 但带向量字段独立化)
```ts
id uuid pk
org_id uuid → organizations
topic text
topic_embedding vector(1536)  // M2 才用
thread_id uuid  // 与 theater_meetings.id 一致
participants jsonb  // [{employeeId, name, spriteId}] (skill matcher 结果)
rounds int default 0
outcome text enum('auto_resolved', 'precedent_applied', 'escalated_resolved', 'escalated_dismissed')
applied_precedent_id uuid → decision_precedent (nullable)
cost_baseline_minutes int default 540  // 6 人 × 90 min
cost_actual_minutes int  // 实际花费(秒级精度后÷60)
created_at timestamp
closed_at timestamp
```

**`decision_precedent`**(每次"真升级 + 人拍板"写一行)
```ts
id uuid pk
org_id uuid → organizations
session_id uuid → negotiation_session
question text  // 议题 + dissents 简述
options jsonb  // 3 方案 + 各 risk
chosen_option jsonb  // {label, text, rationale_summary}
rationale text  // 决策人填的理由(可空)
decided_by uuid → employees NOT NULL  // ⚠️ 责任锚点
embedding vector(1536)  // M2 用于检索匹配
status text enum('active', 'superseded') default 'active'
supersedes_id uuid → decision_precedent (nullable)  // 规则演进链
scope jsonb  // {departmentId?: ..., projectId?: ..., timeWindowDays?: ...}
created_at timestamp
```

### 6.2 现有表扩展

**`tasks`** 加字段:
- `source_meeting_id` uuid nullable → theater_meetings.id(NOT FK,允许 meeting 删了 task 还在)

**`theater_meetings`** status enum 扩展:
- 现 `gathering | discussing | reporting | completed | failed`
- 加 `escalated_pending | escalated_resolved | escalated_dismissed`

### 6.3 索引
- `decision_precedent.embedding` → ivfflat index(M2 才用,但 M1 一起建)
- `decision_precedent.status` → btree
- `a2a_messages.related_meeting_id` → 新增字段 + 索引(便于追溯一次 meeting 写了哪些 a2a)

---

## 7. API 协议变更

### 7.1 新增 endpoint

| Method | Path | 用途 |
|---|---|---|
| POST | `/api/theater/meeting/[id]/decide` | CEO 拍板决策卡 |
| GET | `/api/theater/precedents` | 决策先例列表(M1 用于 ConversationPanel) |
| GET | `/api/theater/precedents/[id]` | 先例详情(M2 才做完整页面) |

### 7.2 扩展 SSE 事件

`/api/theater/stream` 新增:
- `theater.meeting.escalated` — meetingId + options + dissents + summonedEmployeeId
- `theater.decision.recorded` — precedentId + question + chosenOption
- `theater.meeting.skill_loaded` — meetingId + participantId + skillIds(M1 用 server log 即可,SSE 可选)

### 7.3 lib/theater/store.ts 扩展

`CurrentMeeting` 新增字段:
- `escalation: { options, dissents, summonedEmployeeId } | null`
- `recordedPrecedent: { id, question, chosenOption } | null`

`TheaterState` 新增 slice:
- `precedents: PrecedentSlim[]` — bootstrap 时拉一次,decisions.recorded SSE 后追加

---

## 8. 整体 Acceptance Criteria 汇总

| AC | 验证方法 | M1/M2 |
|---|---|---|
| AC1-AC3 | skill 注入 — server log + 单测 meeting-runner | M1 |
| AC4-AC6 | A2A 写入 — query a2a_messages 表 | M1 |
| AC7-AC9 | ActionItems → tasks — query tasks 表 | M1 |
| AC10-AC13 | 升级 + 决策卡 — Playwright + curl POST decide | M1 |
| AC14-AC16 | 强反馈 + 先例区 — Playwright 截图 | M1 |
| AC17-AC18 | 暂停态 — Playwright DOM snapshot | M1 |
| AC19 (M2) | 先例预对齐命中率 — 同议题第 2 次跑应 < 3 轮收敛 | M2 |
| AC20 (M2) | ROI 计费 — cost_actual_minutes < cost_baseline_minutes | M2 |

---

## 9. 风险与开放问题

### 高风险
- **R-PRD-1**: skill body 注入若超长 → meeting 启动慢/失败。缓解:1200 字硬上限 + frontmatter summary 优先
- **R-PRD-2**: actionItems LLM hallucinate owner → 写错 task 责任人。缓解:严格约束到参会者 + fallback 链
- **R-PRD-3**: 6 轮硬上限 + 否决 +2 轮 = 死循环。缓解:max_rounds 总值 12,超 12 强制结束 outcome='dismissed'

### 中风险
- **R-PRD-4**: decision_precedent 早期数据稀疏导致 M2 预对齐命中率低。缓解:M2 用余弦阈值 < 0.3,M3 才调
- **R-PRD-5**: Phaser 决策卡 z-index 与现有 MeetingTopicBar 冲突。缓解:z-index 13(高于 11/10/9)
- **R-PRD-6**: a2a_messages 写入失败导致 meeting 阻塞。缓解:所有 publish 都 try/catch,不阻塞主流程

### 开放问题(需在 Phase 3-4 决)
- **Q-PRD-1**: 决策卡的 3 方案文本来自 LLM 实时生成还是 meeting-runner 提前算好? → 提前算好(escalate 触发时一次 generateObject)
- **Q-PRD-2**: a2a_messages 的 sender 在 agent 发言时填什么? → 填 agent.id(因为 agent 是"代表"员工开会的实体)
- **Q-PRD-3**: 否决决策卡后,要不要给 CEO 一个 "重新讨论" 提示? → 否决 → 静默回到 discussing,只在 console 日志,不强反馈

---

## 10. ⛳ 关卡 1 — 三选项

请审阅本 PRD,选一项:

- **✅ 通过,启动夜间模式跑 M1** — autonomous 跑 Phase 2.5 brainstorm → 4 架构 → 4.5 API → 5a UX → 5b UI → 5.9 压缩 → 6 任务分解 → 7 实施 → 8 代码债 → 9 三路审查 → 10 五层验收 → 10.5 用户验收 → 11 release notes → 12 git release → 12.5 早晨复盘 ⛳
- **🔄 部分回炉** — 指出哪些 section 需要改写,我重出一版 PRD
- **❌ 整体重写** — 方向不对,重新跑 Phase 0-2

通过后会自动追加问 **批数选项**(单批 M1 / 现在跑 M1+M2 2 批 / 推迟 M2 到下次)。

---

*本文档作者: Claude Opus 4.7,基于 PM 在 Phase 0 的 3 个澄清回答 + Explore agent 4000 字现状调研报告,严格遵守 firefly r4 第 1-3 维 + Karpathy 4 原则。*
