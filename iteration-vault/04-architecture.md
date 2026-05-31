# Phase 4 · 架构设计

## 4.1 整体数据流(M1)

```
┌────────────────────────────────────────────────────────────────┐
│  CEO 走进会议室 → MeetingTopicBar 弹出 + 点 chip                  │
└────────────────┬────────────────────────────────────────────────┘
                 │ POST /api/theater/meeting { templateId }
                 ▼
┌────────────────────────────────────────────────────────────────┐
│  /api/theater/meeting/route.ts                                  │
│   ├─ 选员工(sprite map)                                         │
│   ├─ INSERT theater_meetings(status=gathering)                  │
│   ├─ INSERT negotiation_session(participants jsonb)             │
│   ├─ a2a-publisher.publishMeetingCreated() → INSERT a2a inform │
│   ├─ publish SSE theater.meeting.gathering                      │
│   └─ inline kick off runMeetingDiscussion(...)  ◄── async      │
└────────────────────────────────────────────────────────────────┘
                 │
                 ▼
┌────────────────────────────────────────────────────────────────┐
│  meeting-runner.ts                                              │
│                                                                  │
│  1. skill-loader.prepareSkillContexts(participants, topic)       │
│     └─ haiku 4.5 算 skill 相关性 → 每人 top 3                    │
│                                                                  │
│  2. 等 6s NPC 寻路就位                                            │
│                                                                  │
│  3. UPDATE theater_meetings.status='discussing'                  │
│                                                                  │
│  4. Round 1 round-robin: 每人发言 →                              │
│     ├─ system prompt = persona + agent + [skill 注入]            │
│     ├─ a2a-publisher.publishSpoken('sync') → INSERT a2a sync    │
│     ├─ publish SSE theater.meeting.transcript                   │
│     └─ publish theater.agent.state                              │
│                                                                  │
│  5. Round 2-6 CEO-as-moderator:                                  │
│     ├─ moderatorChooseNext() → {nextSpeakerId, converged}       │
│     ├─ 如 converged → 出报告(go to 7)                            │
│     └─ 否则 speakAsParticipant → publish sync                   │
│                                                                  │
│  6. 升级判定(round>=6 + 仍 dissent):                            │
│     ├─ generateObject 出 3 方案 + dissents                       │
│     ├─ UPDATE theater_meetings.status='escalated_pending'        │
│     ├─ a2a-publisher.publishEscalate(receiverEmployeeId=CEO)    │
│     ├─ publish SSE theater.meeting.escalated                    │
│     └─ ⏸ 暂停 runner,等 /decide POST                            │
│                                                                  │
│  7. 收敛路径: generateObject 出 ReportSchema 报告                │
│     ├─ UPDATE theater_meetings.status='reporting' → 'completed'  │
│     ├─ actionItems → tasks 自动开单                               │
│     ├─ a2a-publisher.publishCommit('commit')                    │
│     ├─ publish SSE theater.meeting.completed                    │
│     └─ done                                                      │
└────────────────────────────────────────────────────────────────┘
                 │
                 │ (升级路径继续)
                 ▼
┌────────────────────────────────────────────────────────────────┐
│  Phaser: 收到 SSE escalated                                      │
│   ├─ OfficeWorldScene 进入红色 overlay                           │
│   ├─ 召唤 CEO sprite 寻路到会议室 + 光柱 ParticleEmitter         │
│   └─ DecisionCard.tsx 弹出(z-index 13)                          │
└────────────────────────────────────────────────────────────────┘
                 │ 用户点 [批准 A] (+ 选填理由)
                 │ POST /api/theater/meeting/[id]/decide
                 ▼
┌────────────────────────────────────────────────────────────────┐
│  /api/theater/meeting/[id]/decide/route.ts                      │
│   ├─ 校验:session.employeeId == meeting.initiatedBy (CEO)        │
│   ├─ decision-recorder.recordPrecedent() →                       │
│   │   ├─ INSERT decision_precedent(decided_by=CEO, embedding)    │
│   │   └─ UPDATE negotiation_session.outcome='escalated_resolved' │
│   ├─ UPDATE a2a_messages WHERE type='escalate' AND threadId=id  │
│   │    SET receiverActionStatus='accepted', senderApprovalStatus│
│   ├─ UPDATE theater_meetings.status='escalated_resolved'         │
│   ├─ actionitems-to-tasks: 把 chosen_option 转为 1 个 task       │
│   ├─ publish SSE theater.decision.recorded                       │
│   └─ resume runMeetingDiscussion → go to 7 出报告                │
└────────────────────────────────────────────────────────────────┘
                 │
                 ▼
┌────────────────────────────────────────────────────────────────┐
│  前端反馈:                                                       │
│   ├─ DecisionCard 淡出 + 金色闪光                                │
│   ├─ Toast "这条规则已沉淀为公司规则"                            │
│   ├─ ConversationPanel PrecedentList 追加新行                    │
│   ├─ 红色 overlay 消失                                           │
│   └─ 后续 SSE 推 meeting.completed → 报告卡显示                  │
└────────────────────────────────────────────────────────────────┘
```

## 4.2 关键模块设计

### 4.2.1 skill-loader.ts (新)

```ts
export async function prepareSkillContexts(
  orgId: string,
  participants: ParticipantSlim[],
  topic: string,
): Promise<Map<employeeId, SkillContext>> {
  // 1. 拉所有 agent_skills WHERE enabled=true AND agent.ownerEmployeeId IN (participants)
  // 2. 拉对应 skills (name, frontmatter, body)
  // 3. 调 skill-matcher.matchSkills({ employees: [...], skillPool: [...], topic })
  //    返回 SkillAssignments: Map<employeeId, Array<{skillId, relevance}>>
  // 4. 每人取 top 3,拼成 SkillContext:
  //    {
  //      skillSummaries: "<name>: <frontmatter.summary>" × 3
  //      topSkillBody: body 前 500 字(只第 1 个)
  //    }
  // 5. 字数总和 ≤ 1200,超就截断 topSkillBody
}
```

### 4.2.2 a2a-publisher.ts (新)

```ts
export async function publishMeetingCreated(orgId, meeting, initiator) {
  await db.insert(a2aMessages).values({
    orgId, threadId: meeting.id, senderEmployeeId: initiator.id,
    type: 'inform', summary: `会议召集:${meeting.topic}`,
    relatedMeetingId: meeting.id,
  });
}

export async function publishSpoken(orgId, meeting, speaker, content, round) { /* type='sync' */ }
export async function publishCommit(orgId, meeting, summary) { /* type='commit' */ }
export async function publishEscalate(orgId, meeting, ceoId, summary) {
  // type='escalate', receiverEmployeeId=ceoId, receiverActionRequired=true, senderApprovalRequired=true
}
```

### 4.2.3 decision-recorder.ts (新)

```ts
export async function recordPrecedent(args: {
  orgId, sessionId, meetingId, question, options, chosenOption, rationale, decidedBy,
}): Promise<string /* precedentId */> {
  // 1. 生成 topic_embedding(M1 简化:question 文本走 OpenAI ada / Anthropic embed,或 mock)
  // 2. INSERT decision_precedent
  // 3. UPDATE negotiation_session.outcome='escalated_resolved' + applied_precedent_id
  // 4. return precedentId
}
```

**M1 embedding 决策**: 用 placeholder(null 或者 mock 全 0 向量),M2 接入真实 embedding API。理由:M1 不查只写,先把表填好。

### 4.2.4 actionitems-to-tasks.ts (新)

```ts
export async function createTasksFromActionItems(args: {
  orgId, meetingId, participants, actionItems,
}): Promise<string[] /* taskIds */> {
  for (const item of actionItems) {
    const owner =
      participants.find(p => p.id === item.ownerEmployeeId)
      ?? participants.find(p => p.role === 'owner')
      ?? participants[0];
    await db.insert(tasks).values({
      orgId, title: item.description, ownerEmployeeId: owner.id,
      status: 'pending', sourceMeetingId: meetingId,
      deadline: item.deadline ? new Date(item.deadline) : null,
    });
  }
}
```

## 4.3 状态机

```
theater_meetings.status:
  gathering ──→ discussing ──→ reporting ──→ completed
                            │            ↗
                            └→ escalated_pending ──→ escalated_resolved ──→ reporting
                                                  ↘→ escalated_dismissed ──→ completed
                            └→ failed (任何阶段异常)
```

**关键不变式**:
- `completed` / `failed` 是终态,不能往回
- `escalated_pending` 必须有未处理的 escalate a2a_message
- `decision_precedent` 写入 ⇔ status 进入 `escalated_resolved`(责任审计)

## 4.4 边界 + 错误处理

| 异常 | 处理 |
|---|---|
| skill-matcher 失败 | 降级 fallback persona,console.error,**不阻塞 meeting** |
| a2a-publisher 失败 | 单条 try/catch,console.error,不阻塞主流程 |
| actionitems-to-tasks owner 全 hallucinate | fallback CEO → 第 1 个参会者,console.warn |
| /decide CEO 验证失败 | 401 |
| /decide 重复点击 | 用 negotiation_session.outcome 判断,已 resolved 返 409 |
| embedding 生成失败(M2) | M1 不做,M2 fallback 写 null |

## 4.5 模块依赖图

```
                  ┌─ skill-matcher.ts (existing)
                  │
meeting-runner.ts ┼─ skill-loader.ts (new)
                  ├─ a2a-publisher.ts (new) ─ a2aMessages schema
                  ├─ decision-recorder.ts (new) ─ negotiation_session, decision_precedent
                  └─ actionitems-to-tasks.ts (new) ─ tasks schema

DecisionCard.tsx ─→ /api/theater/meeting/[id]/decide ─→ decision-recorder.ts
                                                     └─→ a2a-publisher.publishDecided()

PrecedentList.tsx ─→ store.precedents ←─ bootstrap (precedents[]) ←─ /api/theater/precedents
                              ←─ SSE theater.decision.recorded
```

## 4.6 性能 + 可扩展

- **每场 meeting LLM 调用**: 不超过 (8 轮 × 1 generateText) + 5 轮 moderator + 1 generateObject = ~14 次。M1 不变。
- **DB 写入**: meeting × (1 inform + ≤8 sync + 1 commit + 0-1 escalate) ≈ 10 行 a2a + 0-1 行 negotiation_session + 0-1 行 decision_precedent + 0-N 行 tasks。单场 ≤ 20 行 insert,可忽略。
- **DB 读取**: 启动多 1 次 skill 查询(JOIN agent_skills + skills),haiku 4.5 调用 1 次

---

下一步: Phase 4.5 API 设计
