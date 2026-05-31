# Phase 3 · 影响面分析

## 改动文件清单

### 后端 (DB + API + Runtime)

| 文件 | 改动类型 | 行数估 |
|---|---|---|
| `web/lib/db/schema/theater.ts` | MODIFY: status enum 扩展 + `negotiation_session` + `decision_precedent` 新表 | +60 |
| `web/lib/db/schema/task.ts` | MODIFY: 加 `source_meeting_id` nullable uuid | +1 |
| `web/lib/db/schema/index.ts` | MODIFY: 导出新表 | +2 |
| `web/db/migrations/0007_decision_memory.sql` | NEW: migration SQL | +80 |
| `web/lib/theater/meeting-runner.ts` | MAJOR REFACTOR: skill 注入 + A2A publish + 升级状态机 | +200/-30 |
| `web/lib/theater/skill-loader.ts` | NEW: 给 meeting 准备 skill context(调 skill-matcher + 拼 prompt) | +120 |
| `web/lib/theater/a2a-publisher.ts` | NEW: meeting 5 个钩子的 a2a_messages 写入封装 | +90 |
| `web/lib/theater/decision-recorder.ts` | NEW: 写 negotiation_session + decision_precedent | +80 |
| `web/lib/theater/actionitems-to-tasks.ts` | NEW: report.actionItems → tasks + owner 严格约束 | +60 |
| `web/app/api/theater/meeting/[id]/decide/route.ts` | NEW: CEO 拍板 endpoint | +110 |
| `web/app/api/theater/precedents/route.ts` | NEW: 决策先例列表 endpoint | +50 |
| `web/lib/event-bus.ts` | MODIFY: 加 `theater.meeting.escalated` / `theater.decision.recorded` 2 个事件类型 | +20 |

### 前端 (Phaser + React)

| 文件 | 改动类型 | 行数估 |
|---|---|---|
| `web/lib/theater/store.ts` | MODIFY: CurrentMeeting 加 escalation 字段 + precedents slice | +50 |
| `web/lib/theater/sse-client.ts` | MODIFY: 2 个新 SSE 事件监听器 | +40 |
| `web/components/theater/DecisionCard.tsx` | NEW: 决策卡浮窗 React 组件 | +200 |
| `web/components/theater/PrecedentList.tsx` | NEW: 决策先例区(ConversationPanel 复用) | +90 |
| `web/components/theater/ConversationPanel.tsx` | MODIFY: 加 PrecedentList section | +15 |
| `web/components/theater/scene/OfficeWorldScene.ts` | MODIFY: escalated overlay + summon CEO 寻路 + 金色闪光 toast | +140 |
| `web/app/api/theater/bootstrap/route.ts` | MODIFY: bootstrap 返回 precedents[] | +20 |

### 配置 + 工具

| 文件 | 改动类型 |
|---|---|
| `web/lib/api-client.ts` | 验证 — 应已支持 POST,无需改 |
| `web/scripts/verify-theater-multiagent.ts` | MODIFY: 加新表 sanity 检查 |
| `web/scripts/apply-migration-0007.ts` | NEW: 跑 0007 migration(参考 0006) |

### 总计

- **新建**: 12 个文件(包括 1 migration SQL + 1 应用脚本)
- **修改**: 11 个文件
- **行数**: ~1600 行 insertion / ~30 行 deletion

## A2A 协议冲突检查 🚨 R1 子检查

PRD A 部分新加的 A2A 消息类型 — 我们用现有 7 个类型(inform/sync/request/commit/handoff/escalate/block),**不引入新类型**:

| Meeting 阶段 | 用现有类型 | senderApprovalRequired |
|---|---|---|
| meeting 创建 | `inform` | false |
| 每轮发言 | `sync` | false |
| 收敛 | `commit` | false |
| 6 轮升级 | `escalate` | **true**(receiverActionRequired=true) |
| CEO 拍板 | update 上一条 escalate.receiverActionStatus='accepted' | - |

**结论**: ✅ 无 A2A 协议冲突。

## 现有功能影响评估

| 现有功能 | 影响 |
|---|---|
| **MeetingTopicBar** | 不动 — 仅在 submit 后会触发新 meeting runner |
| **现有 4 议题模板** | 不动 — 模板的 participantSpriteIds 仍按现逻辑 |
| **报告卡渲染** | 不动 — 仍读 currentMeeting.report |
| **现有 SSE 流** | 加 2 个事件,不动现有 6 个 |
| **headers** | 不动 |
| **bootstrap** | 加 1 个字段 precedents[],不影响现有 |
| **0006 migration** | 不冲突,0007 单独 |
| **meeting-runner ROUNDS=4 常量** | 改为 maxRounds=6(M1 升级阈值),旧议题模板的 maxRounds 仍生效 |

**回归风险点**:
- meeting-runner 改成升级状态机后,**当前 4 模板里没有"会升级"的议题**(都是直接收敛),M1 新增"客诉激增"模板触发升级测试 → 风险:议题不一定真触发 6 轮 dissent。缓解:加 keyword 检测兜底("无法决定 / 需要老板")
- a2a_messages 表如果在 dev 环境没数据,先跑 migration 0007 → 测试 — 不影响 0006

## 性能影响评估

- skill 注入 → meeting 启动多一次 skill-matcher 调用(haiku 4-5,约 500ms)→ **影响**: meeting 启动延迟 +0.5s,可忽略
- a2a_messages 写入 → 每场 meeting 多 ~10 条 insert → **影响**: 表会增长,但单条几十 byte,1000 场 meeting 约 10MB → 可忽略
- precedents bootstrap → 每次进 theater 多查 1 个 GET → **影响**: 100ms 内,bootstrap 已经 600ms,占比小

## 安全影响评估

- decision_precedent.decided_by NOT NULL → 责任锚点严格,审计无 gap ✅
- POST /decide 必须有 session.employeeId == ceo(role='owner')或同 org employees → 权限检查严格 ✅
- 拍板理由 (rationale text) 来自用户输入 → 需要 trim + 长度限制(≤500 字) ✅
- pgvector 索引(M1 不查只写) → 不引入 SQL 注入风险 ✅

---

下一步: Phase 4 架构设计
