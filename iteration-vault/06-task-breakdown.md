# Phase 6 · 任务分解

> M1 拆 7 个 code task,按依赖串行(无法真并行因为 DB schema 是其他所有的基础)。每个 task 含 acceptance_criteria。

## Task T1: DB schema + migration 0007

**文件**:
- `web/lib/db/schema/theater.ts` MODIFY
- `web/lib/db/schema/index.ts` MODIFY(export)
- `web/lib/db/schema/task.ts` MODIFY(加 sourceMeetingId)
- `web/db/migrations/0007_decision_memory.sql` NEW
- `web/scripts/apply-migration-0007.ts` NEW(参考 apply-migration-0006.ts)

**Acceptance criteria**:
- AC-T1-1: drizzle schema 通过 typecheck
- AC-T1-2: 0007.sql 包含 `CREATE TABLE negotiation_session` + `CREATE TABLE decision_precedent` + `ALTER TABLE theater_meetings ALTER COLUMN status` 加 escalated_* + `ALTER TABLE tasks ADD COLUMN source_meeting_id uuid`
- AC-T1-3: 跑 apply-migration-0007.ts 成功(本地 dev 也跑得通)
- AC-T1-4: 加 pgvector embedding 列 + ivfflat index(M1 不用,M2 需要)

## Task T2: skill-loader.ts(新建)

**文件**: `web/lib/theater/skill-loader.ts` NEW

**Acceptance criteria**:
- AC-T2-1: 函数签名 `prepareSkillContexts(orgId, participants, topic): Promise<Map<employeeId, SkillContext>>`
- AC-T2-2: 调 `lib/ai/skill-matcher.matchSkills` 一次,获得 SkillAssignments
- AC-T2-3: 每人 top 3 skills,总 ≤ 1200 字
- AC-T2-4: skill-matcher 失败 → log + 返回空 Map(不抛)
- AC-T2-5: 单测 happy path

## Task T3: a2a-publisher.ts(新建)+ event-bus 扩展

**文件**:
- `web/lib/theater/a2a-publisher.ts` NEW
- `web/lib/event-bus.ts` MODIFY(加 escalated + recorded 事件)

**Acceptance criteria**:
- AC-T3-1: 5 个 publish 函数:Created/Spoken/Commit/Escalate/Decided
- AC-T3-2: 每个函数都 try/catch + console.error,不抛
- AC-T3-3: threadId 用 meetingId(逻辑统一)
- AC-T3-4: Escalate 设 receiverActionRequired=true, senderApprovalRequired=true

## Task T4: meeting-runner refactor

**文件**: `web/lib/theater/meeting-runner.ts` MAJOR REFACTOR

**Acceptance criteria**:
- AC-T4-1: 启动时调 prepareSkillContexts,每个 participant 持有 skillContext
- AC-T4-2: speakAsParticipant 把 skillContext 拼进 system prompt(persona + agent + skill)
- AC-T4-3: 5 处 a2a-publisher 调用接入
- AC-T4-4: 升级判定: round >= 6 + !converged → 触发 generateObject 出 3 方案 → 写 a2a escalate + publish SSE + update status='escalated_pending' + **暂停**
- AC-T4-5: 暂停后,等到 /decide 完成,通过另一个机制 resume 出报告
- AC-T4-6: maxRounds 12 终极兜底(防 escalate 后 dissents 又 6 轮)

**关键设计**: 暂停-恢复机制 = `pendingMeetingResumers` Map<meetingId, () => void>。runner 在升级时 await new Promise(resolve => pendingMeetingResumers.set(meetingId, resolve))。/decide endpoint 完成后 call pendingMeetingResumers.get(meetingId)?.()。

## Task T5: decision-recorder + actionitems-to-tasks

**文件**:
- `web/lib/theater/decision-recorder.ts` NEW
- `web/lib/theater/actionitems-to-tasks.ts` NEW

**Acceptance criteria**:
- AC-T5-1: recordPrecedent 写 decision_precedent + update negotiation_session.outcome
- AC-T5-2: embedding 字段 M1 写 null(M2 才接入)
- AC-T5-3: createTasksFromActionItems 严格约束 owner 到参会者,fallback 链生效
- AC-T5-4: 所有失败都 try/catch,不阻塞主流程

## Task T6: /decide + /precedents endpoints

**文件**:
- `web/app/api/theater/meeting/[id]/decide/route.ts` NEW
- `web/app/api/theater/precedents/route.ts` NEW

**Acceptance criteria**:
- AC-T6-1: /decide 权限校验:session.employeeId == meeting.initiatedBy
- AC-T6-2: rationale ≤ 500 字
- AC-T6-3: 409 当 meeting.status != 'escalated_pending'
- AC-T6-4: 副作用顺序:writePrecedent → updateA2A → updateMeetingStatus → publish SSE → resume runner
- AC-T6-5: /precedents 默认返 active limit=10,按 created_at desc

## Task T7: 前端 — DecisionCard + PrecedentList + scene + store

**文件**:
- `web/components/theater/DecisionCard.tsx` NEW
- `web/components/theater/PrecedentList.tsx` NEW
- `web/components/theater/ConversationPanel.tsx` MODIFY
- `web/components/theater/scene/OfficeWorldScene.ts` MODIFY
- `web/lib/theater/store.ts` MODIFY
- `web/lib/theater/sse-client.ts` MODIFY
- `web/lib/theater/bus.ts` MODIFY(加 2 个事件)
- `web/app/theater/layout.tsx` MODIFY(挂 DecisionCard)
- `web/app/api/theater/bootstrap/route.ts` MODIFY(返 precedents[])

**Acceptance criteria**:
- AC-T7-1: DecisionCard 在 escalation != null 时渲染
- AC-T7-2: 4 个按钮(批准 A/B/C + 否决),点击后 POST /decide
- AC-T7-3: 不响应 ESC
- AC-T7-4: 拍板成功 → bus emit decision:recorded → scene 闪光 + toast
- AC-T7-5: PrecedentList 显示在 ConversationPanel 第 2 位(进行中会议下方)
- AC-T7-6: scene escalated handler 切红色 overlay + 召唤 sprite

## 依赖图

```
T1 (DB) ─── 必须先跑 ───┐
                        ▼
        T2 (skill) ─┐    T3 (a2a) ─┐
                    ▼               ▼
                   T4 (runner refactor)
                              │
                              ▼
         T5 (recorder + actionitems) → T6 (endpoints)
                                              │
                                              ▼
                                         T7 (frontend)
```

## 时间预估(单 agent)

| Task | 估时 |
|---|---|
| T1 DB | 30 min |
| T2 skill-loader | 25 min |
| T3 a2a-publisher | 20 min |
| T4 runner refactor | 90 min |
| T5 recorder + tasks | 30 min |
| T6 endpoints | 40 min |
| T7 前端 | 80 min |
| **合计** | **~5h** |

加 Phase 8-12 验证 + push 约 30 min,总 5.5 小时。

---

下一步: Phase 7 实施
