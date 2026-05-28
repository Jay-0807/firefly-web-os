# Firefly 剧场 — API 设计（Phase 4）

> **版本**：v1 · 2026-04-25
> **输入**：design.md + ui.md
> **约定**：所有路径前缀 `/api/theater/*`；所有响应都包含 `success: boolean` 字段；错误遵循主平台现有格式 `{success:false, error:{code, message}}`
> **鉴权**：所有端点强制经过 `requireSession()`；多租户隔离由 `tenantGuard(employeeId)` 断言

---

## 1. API 端点清单（7 条 REST + 2 条 SSE + 4 条 Inngest 事件）

| # | 方法 | 路径 | 用途 |
|---|---|---|---|
| B1 | GET | `/api/theater/bootstrap` | 剧场首次加载，拉全部数据 |
| B2 | POST | `/api/theater/meeting` | 创建会议 + 启动讨论 job |
| B2a | GET | `/api/theater/meeting/[id]` | 会议详情（含完整 transcript） |
| B2b | GET | `/api/theater/meeting/[id]/report` | 读结构化会议报告 |
| B3 | POST | `/api/theater/nudge` | 鞭打员工（礼貌通知） |
| B4 | POST | `/api/theater/overtime` | Agent 发起加班申请（内部调用） |
| B4a | POST | `/api/theater/overtime/[id]/decide` | CEO 决策加班申请 |
| SSE1 | GET | `/api/theater/stream` | 订阅剧场事件（theater.* 全部） |
| SSE2 | GET | `/api/employee/stream` | 员工端订阅（复用主平台；仅 S2 通知需订阅） |
| E1 | inngest event | `theater.meeting-start` | 触发 meeting-discussion job |
| E2 | inngest event | `theater.meeting-finished` | 触发 report-generator job |
| E3 | inngest cron | `theater.overload-detector` | 每 60s 跑一次过劳检测 |
| E4 | inngest event | `theater.overtime-trigger` | overload-detector 发给 walk-in 动画逻辑 |

---

## 2. B1: Bootstrap（剧场初始化）

### 端点
```
GET /api/theater/bootstrap
```

### 请求
无 body；session cookie 自带 tenantId。

### 响应 200

```typescript
type BootstrapResponse = {
  success: true;
  data: {
    /* ————— 当前视角（用户的 employee + agent） ————— */
    viewer: {
      employeeId: string;
      employeeName: string;
      title: string;                      // 用于判断是否 CEO 开启 whip-mode
      avatarFileId: string | null;
      isCEO: boolean;                     // title 匹配 CEO 或 owner 角色
    };

    /* ————— 组织数据（驱动角色和房间生成） ————— */
    employees: Array<{
      id: string;
      name: string;
      title: string;                      // "CEO" | "COO" | "运营专员" | ...
      departmentId: string | null;        // CEO / owner 角色为 null
      agentId: string;                    // 关联的 agent
      agentDisplayName: string;           // "CEO 小飞" 之类
      characterSpriteId: string;          // manifest.json 里的 id（"ceo", "coo", ...）
      state: 'idle' | 'working' | 'discussing' | 'overloaded';
      currentTaskCount: number;
    }>;

    departments: Array<{
      id: string;
      slug: string;                       // "operations", "product", ...
      nameZh: string;
      roomSpriteId: string;               // manifest.json 里的 id
      memberEmployeeIds: string[];
    }>;

    /* ————— 任务 snapshot（左栏初始显示） ————— */
    tasks: Array<{
      id: string;
      title: string;
      status: 'pending' | 'in_progress' | 'completed';
      assignedToEmployeeId: string;
      progress?: number;                  // 0-100，可选
      deadline?: string;                  // ISO
      createdAt: string;
    }>;

    /* ————— 本次 session 会话历史（右栏初始显示） ————— */
    recentConversations: Array<{
      id: string;
      kind: 'dialogue' | 'meeting';
      partnerEmployeeId?: string;         // dialogue 才有
      topic?: string;                     // meeting 才有
      messageCount: number;
      lastActiveAt: string;
    }>;

    /* ————— 素材 manifest 引用 ————— */
    manifestUrl: '/theater/manifest.json';
    assetVersion: string;                 // 基于 manifest.json 的 version
  };
};
```

### 实现要点

- Drizzle 并行 4 查询：employees+agents、departments、tasks（status != 'archived' 限 30 条）、近 1 小时的 theater_meetings + 最近 5 条 dialogues（从 a2a_messages 聚合 CEO 参与的）
- `currentTaskCount`：按 employee.id 聚合 `tasks where assignedToEmployeeId=x and status='in_progress'`
- `state`：调用 `deriveAgentState(agentId)` 同步返回
- 响应需要缓存头 `Cache-Control: no-store`

---

## 3. B2: 创建会议

### 端点
```
POST /api/theater/meeting
```

### 请求

```typescript
type CreateMeetingRequest = {
  topic: string;                          // 3-60 字
  participantHint?: string[];             // 可选：CEO 指定必到员工 id
};
```

### 响应 200

```typescript
type CreateMeetingResponse = {
  success: true;
  data: {
    meetingId: string;
    selectedParticipants: Array<{
      employeeId: string;
      name: string;
      reason: string;                     // "因主题关键词'SEO'匹配到营销 VP 的技能"
    }>;
    expectedRounds: 6;                    // 硬编码
  };
};
```

### 错误

- `400 TOPIC_INVALID`：主题为空或超长
- `409 MEETING_ALREADY_ACTIVE`：已有未完成会议

### 实现

1. 验证 topic 长度
2. 读当前所有 employees + agents，做 participant selection：
   - 基于 topic 关键词 embedding（可用 OpenAI text-embedding-3-small）
   - 计算 topic 和每个 agent description/skills 的相似度
   - 取 top-K（K=4，加 CEO 共 5 人）
   - 若 `participantHint` 提供，强制加入
3. insert `theater_meetings` (status='gathering')
4. `await inngest.send({ name: 'theater.meeting-start', data: { meetingId, participantIds, topic } })`
5. `publish('theater:{tenantId}', { type: 'theater.meeting.gathering', ... })`

---

## 4. B2a: 会议详情

### 端点
```
GET /api/theater/meeting/[id]
```

### 响应 200

```typescript
type MeetingDetailResponse = {
  success: true;
  data: {
    id: string;
    topic: string;
    initiatorEmployeeId: string;
    status: 'gathering' | 'discussing' | 'reporting' | 'completed';
    participants: Array<{ employeeId: string; name: string }>;
    transcript: Array<{
      round: number;
      speakerEmployeeId: string;
      content: string;
      createdAt: string;
    }>;
    reportArtifactId: string | null;
    startedAt: string;
    completedAt: string | null;
  };
};
```

---

## 5. B2b: 会议报告

### 端点
```
GET /api/theater/meeting/[id]/report
```

### 响应 200

```typescript
type MeetingReportResponse = {
  success: true;
  data: {
    meetingId: string;
    topic: string;
    summary: string;                      // 3-5 句摘要
    decisions: Array<{ text: string; agreed: boolean }>;
    actionItems: Array<{
      owner: string;                      // employee name
      ownerId: string;
      description: string;
      deadline: string | null;
    }>;
    dissents: Array<{
      by: string;
      reason: string;
    }>;
    generatedAt: string;
  };
};
```

---

## 6. B3: Nudge（鞭打）

### 端点
```
POST /api/theater/nudge
```

### 请求

```typescript
type NudgeRequest = {
  toEmployeeId: string;
  messagePreset?: 'gentle' | 'firm' | 'urgent';   // 决定文案，默认 'gentle'
};
```

### 响应 200

```typescript
type NudgeResponse = {
  success: true;
  data: {
    nudgeId: string;
    deliveredToClient: boolean;           // 目标员工当前在线且订阅了 SSE
  };
};
```

### 实现

1. 验证发起者是 CEO（`session.user.employee.title` matches CEO/owner）
2. 固定文案映射：
   - gentle: "老板礼貌地请求你加快进度"
   - firm: "进度关注提醒：老板已标注本任务为加急"
   - urgent: "紧急处理建议：老板要求优先响应此项"
3. insert `theater_nudges`
4. `publish('employee:{toEmployeeId}', { type: 'notification', message })` 推给员工 browser
5. `publish('theater:{tenantId}', { type: 'theater.nudge.sent', nudgeId, toEmployeeId })` 回传剧场
6. 检查 toEmployeeId 是否有活跃 SSE 连接，返回 `deliveredToClient`

### 错误

- `403 NOT_CEO`：发起者非 CEO
- `404 EMPLOYEE_NOT_FOUND`

---

## 7. B4: Overtime Request（Agent 发起加班）

**由 Inngest 内部调用，不暴露给前端**。

### 端点
```
POST /api/theater/overtime  (Internal, Bearer token gated)
```

### 请求

```typescript
type OvertimeRequest = {
  fromEmployeeId: string;
  reason: string;                         // 由 overload-detector 生成
  triggerContext: {
    taskCountLast7d: number;
    tokenUsageLast10min: number;
    continuousWorkMin: number;
  };
};
```

### 响应 200

```typescript
type OvertimeResponse = {
  success: true;
  data: {
    requestId: string;
  };
};
```

### 实现

1. insert `theater_overtime_requests` (status='pending')
2. `publish('theater:{tenantId}', { type: 'theater.overtime.walking', requestId, fromEmployeeId })` 让剧场播 walk-in 动画
3. 创建 HITL item 挂到 CEO 的 right-rail（复用主平台 HITL 机制）

---

## 8. B4a: Overtime Decide

### 端点
```
POST /api/theater/overtime/[id]/decide
```

### 请求

```typescript
type OvertimeDecideRequest = {
  decision: 'approve' | 'reject';
  note?: string;
};
```

### 响应 200

```typescript
type OvertimeDecideResponse = {
  success: true;
  data: {
    requestId: string;
    decision: 'approve' | 'reject';
  };
};
```

### 实现

1. 验证 CEO 权限
2. update `theater_overtime_requests` status
3. `publish('theater:{tenantId}', { type: 'theater.overtime.decided', ... })`
4. `publish('employee:{fromEmployeeId}', { type: 'notification', message: decision 文案 })`

---

## 9. SSE1: 剧场事件流

### 端点
```
GET /api/theater/stream
```

### 请求

`Accept: text/event-stream`

### 响应

持续推送 JSON 事件。事件类型：

| event.type | payload |
|---|---|
| `theater.agent.state` | `{ agentId, employeeId, state: 'idle'|'working'|'discussing'|'overloaded', timestamp }` |
| `theater.meeting.gathering` | `{ meetingId, participantIds, topic, initiatorEmployeeId }` |
| `theater.meeting.transcript` | `{ meetingId, round, speakerEmployeeId, chunk, isFinal }` |
| `theater.meeting.completed` | `{ meetingId, reportArtifactId }` |
| `theater.nudge.sent` | `{ nudgeId, fromEmployeeId, toEmployeeId }` |
| `theater.overtime.walking` | `{ requestId, fromEmployeeId }` |
| `theater.overtime.decided` | `{ requestId, decision }` |
| `theater.task.state-changed` | `{ taskId, status, assignedToEmployeeId }` |
| `heartbeat` | `{ ts }` 每 15s 一次，维持连接 |

### 实现

复用 `web/lib/events/publisher.ts` 的 SSE 基础设施。在 `subscribe()` 时按 `theater:{tenantId}` channel 订阅。断线重连由客户端 EventSource 原生支持。

---

## 10. Inngest Functions（后台逻辑）

### 10.1 theater.meeting-discussion

**触发**：`event: 'theater.meeting-start'`

**流程**：

```typescript
async function meetingDiscussion({ event }) {
  const { meetingId, participantIds, topic } = event.data;

  await step.run('update-status-discussing', () =>
    db.update(theaterMeetings).set({ status: 'discussing' })
      .where(eq(theaterMeetings.id, meetingId))
  );

  const participants = await step.run('load-participants', () =>
    loadEmployeesWithAgents(participantIds)
  );

  const history: DiscussionTurn[] = [];

  for (let round = 1; round <= 6; round++) {
    // 每轮每人说一句
    for (const p of participants) {
      const resp = await step.run(`round-${round}-agent-${p.agentId}`, async () => {
        return streamAgentResponse(p.agentId, {
          topic,
          history,
          roundContext: roundPrompt(round),
        });
      });

      // 流式推送（实际实现需要事件分片发送）
      await step.sendEvent('publish-transcript-chunk', {
        name: 'theater.transcript-chunk',
        data: { meetingId, round, speakerAgentId: p.agentId, chunk: resp, isFinal: true },
      });

      history.push({ round, speaker: p.agentId, content: resp });

      // 写 a2a_messages
      await step.run(`insert-a2a-round-${round}-${p.agentId}`, () =>
        db.insert(a2aMessages).values({
          conversationThreadId: `meeting-${meetingId}`,
          fromAgentId: p.agentId,
          content: resp,
        })
      );
    }
  }

  // 触发报告生成
  await step.sendEvent('trigger-report', {
    name: 'theater.meeting-finished',
    data: { meetingId, history, topic, participants },
  });
}
```

### 10.2 theater.report-generator

**触发**：`event: 'theater.meeting-finished'`

**流程**：

```typescript
const ReportSchema = z.object({
  summary: z.string().describe('3-5 sentences meeting summary in Chinese'),
  decisions: z.array(z.object({
    text: z.string(),
    agreed: z.boolean(),
  })),
  actionItems: z.array(z.object({
    ownerEmployeeId: z.string(),
    description: z.string(),
    deadline: z.string().nullable(),
  })),
  dissents: z.array(z.object({
    byEmployeeId: z.string(),
    reason: z.string(),
  })),
});

async function reportGenerator({ event }) {
  const { meetingId, history, topic, participants } = event.data;

  const report = await step.run('generate-report', () =>
    generateObject({
      model: anthropic('claude-haiku-4-5-20251001'),
      schema: ReportSchema,
      prompt: buildReportPrompt(topic, history, participants),
    })
  );

  const artifactId = await step.run('save-artifact', () =>
    saveReportAsArtifact(meetingId, report.object)
  );

  await step.run('update-meeting', () =>
    db.update(theaterMeetings).set({
      status: 'completed',
      reportArtifactId: artifactId,
      completedAt: new Date(),
    }).where(eq(theaterMeetings.id, meetingId))
  );

  await step.sendEvent('publish-completed', {
    name: 'theater.publish-sse',
    data: { channel: `theater:${tenantId}`, event: 'theater.meeting.completed', payload: { meetingId, reportArtifactId: artifactId } },
  });
}
```

### 10.3 theater.overload-detector (cron)

**触发**：Inngest cron `*/1 * * * *`（每分钟）

**流程**：

```typescript
async function overloadDetector() {
  const tenants = await step.run('list-tenants', () => db.select().from(tenants));

  for (const tenant of tenants) {
    const employees = await step.run(`employees-${tenant.id}`, () =>
      listEmployeesWithAgents(tenant.id)
    );

    const topWorker = await step.run(`top-worker-${tenant.id}`, () =>
      findTopTaskCompleter(tenant.id, 7)  // 近 7 天完成任务最多的
    );

    if (topWorker && topWorker.completedCount > averageCompletion(employees) * 2) {
      // 检查冷却窗口（24h 内没有触发过）
      const recent = await step.run(`check-cooldown-${topWorker.employeeId}`, () =>
        db.select().from(theaterOvertimeRequests)
          .where(and(
            eq(theaterOvertimeRequests.fromEmployeeId, topWorker.employeeId),
            gte(theaterOvertimeRequests.createdAt, subHours(new Date(), 24)),
          ))
      );

      if (recent.length === 0) {
        await step.sendEvent('trigger-overtime', {
          name: 'theater.overtime-trigger',
          data: {
            fromEmployeeId: topWorker.employeeId,
            reason: `近 7 天完成任务数 Top 1（${topWorker.completedCount} 项，均值的 ${ratio}倍）`,
            triggerContext: topWorker.metrics,
          },
        });
      }
    }

    // 同时更新所有 agent 的 state snapshot
    for (const emp of employees) {
      const state = await deriveAgentState(emp.agentId);
      await step.run(`snapshot-${emp.agentId}`, () =>
        db.insert(theaterAgentSnapshots).values({ agentId: emp.agentId, state }),
      );
      await publish(`theater:${tenant.id}`, {
        type: 'theater.agent.state',
        agentId: emp.agentId,
        employeeId: emp.id,
        state,
      });
    }
  }
}
```

### 10.4 theater.overtime-trigger

**触发**：`event: 'theater.overtime-trigger'`

**流程**：调 POST `/api/theater/overtime` 内部 API → 从那里 publish walk-in SSE。

---

## 11. 错误响应标准

所有错误返回：

```typescript
type ErrorResponse = {
  success: false;
  error: {
    code: string;                         // 大写 snake: TOPIC_INVALID, NOT_CEO, ...
    message: string;                      // 中文用户可读文案
    details?: Record<string, unknown>;   // 可选，debug 用
  };
};
```

### 错误码清单

| code | HTTP | 场景 |
|---|---|---|
| `UNAUTHENTICATED` | 401 | 无 session |
| `NOT_CEO` | 403 | 非 CEO 调用 CEO-only 端点 |
| `TENANT_MISMATCH` | 403 | 访问其他租户数据 |
| `TOPIC_INVALID` | 400 | 主题长度不合规 |
| `EMPLOYEE_NOT_FOUND` | 404 | toEmployeeId 不存在 |
| `MEETING_NOT_FOUND` | 404 | meetingId 不存在 |
| `MEETING_ALREADY_ACTIVE` | 409 | 租户已有未完成会议 |
| `OVERTIME_REQUEST_NOT_PENDING` | 409 | 重复决策 |
| `INTERNAL` | 500 | 未捕获异常 |

---

## 12. 请求/响应头

- Request：`Content-Type: application/json`（除 SSE）
- Response：`Cache-Control: no-store` on GET bootstrap/meeting/overtime endpoints
- SSE：`Content-Type: text/event-stream`, `Cache-Control: no-cache`, `X-Accel-Buffering: no`

---

## 13. 示例调用序列（S1 会议全流程）

```
Client                          /api/theater/meeting         Inngest                   Client SSE
 │                                    │                         │                         │
 │──POST {topic}─────────────────────▶│                         │                         │
 │                                    │──insert meeting────────▶│                         │
 │                                    │──send meeting-start────▶│                         │
 │                                    │                         │─publish gathering──────▶│ 前端开始 walk-in 动画
 │◀─200 {meetingId, participants}─────│                         │                         │
 │                                    │                         │◀─ meeting-discussion ───│
 │                                    │                         │   loop 6 rounds         │
 │                                    │                         │    per-turn publish ───▶│ 前端流式打字机
 │                                    │                         │   trigger report        │
 │                                    │                         │◀─ report-generator ─────│
 │                                    │                         │   generateObject        │
 │                                    │                         │   save artifact ───────▶│ 前端报告卡滑入
 │                                    │                         │   publish completed─────│
```

---

## 14. API 验证清单（Phase 7 用）

- [ ] Bootstrap 响应包含所有必需字段
- [ ] POST meeting 返回 participants ≥ 3 个
- [ ] POST nudge 在目标员工浏览器 1 秒内收到 toast
- [ ] SSE `/api/theater/stream` 断线后可自动重连
- [ ] Meeting 完整跑通一轮：transcript SSE 流式接收 → 报告 API 可查
- [ ] Overtime cron 手动触发：POST internal endpoint 成功；SSE 事件收到
- [ ] 所有错误 code 中文 message 可读

---

**Phase 4 API 设计完成。** 下一阶段：Phase 5 规划 + 5.5 index/rules + 5.9 Plan GAN。
