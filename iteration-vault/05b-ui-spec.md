# Phase 5b · UI 技术 Spec

## 5b.1 DecisionCard.tsx 组件

**位置**: `web/components/theater/DecisionCard.tsx`

**Props**:
```ts
{
  open: boolean,
  escalation: {
    meetingId: string,
    topic: string,
    dissents: Array<{ byEmployeeId: string, reason: string }>,
    options: Array<{ label: 'A' | 'B' | 'C', text: string, risk: string, recommended: boolean }>,
  } | null,
  onClose: () => void,    // 拍板成功 / 关闭
}
```

**State**:
```ts
rationale: string ('')
selectedLabel: 'A' | 'B' | 'C' | null
submitting: boolean
error: string | null
```

**渲染骨架**:
```tsx
{open && escalation && (
  <div className="theater-dialogue-overlay" style={{ zIndex: 14 }}>
    <div className="theater-dialogue-avatar">
      <Scale size={28} color="var(--theater-warn)" />  {/* 红色平衡符号 */}
    </div>
    <div className="theater-dialogue-content">
      <div className="theater-dialogue-name">⚖️ 需要老板拍板</div>
      <div>议题: <strong>{escalation.topic}</strong></div>
      <Dissents items={escalation.dissents} />  {/* 最多 2 行 */}
      <OptionList options={escalation.options} selected={selectedLabel} onSelect={setSelectedLabel} />
      <RationaleInput value={rationale} onChange={setRationale} maxLength={500} />
      <Banner>AI 提议、人决策、责任在签字人</Banner>
      <ButtonRow>
        {escalation.options.map(opt => (
          <Button onClick={() => submit(opt.label)} disabled={submitting}>
            批准方案 {opt.label}{opt.recommended ? '(推荐)' : ''}
          </Button>
        ))}
        <Button variant="ghost" onClick={() => submit(null, { dismissed: true })}>否决</Button>
      </ButtonRow>
      {error && <ErrorLine>{error}</ErrorLine>}
    </div>
  </div>
)}
```

**关键行为**:
- 不响应 ESC(防误关) — 决策卡是阻塞性,必须显式拍板或否决
- 拍板成功后调 `onClose()` + bus.emit('decision:recorded') 触发金色闪光
- 否决 = `dismissed:true`,后端 outcome='escalated_dismissed',但 M1 状态机 fallback 为重新 round 2 next moderator(简化:M1 否决暂时直接 dismissed,不重 round)

**样式**:复用 `theater-dialogue-overlay` 现有 class(MeetingTopicBar 同源),底部贴底 ~/4 高度
**颜色**:警示色 `var(--theater-warn)` 红色边框

## 5b.2 PrecedentList.tsx 组件

**位置**: `web/components/theater/PrecedentList.tsx`

**Props**:
```ts
{ items: PrecedentSlim[] }   // 来自 store.precedents
```

**渲染**:
```tsx
<section>
  <h3><BookOpen size={14} /> 决策先例 <span>({items.length})</span></h3>
  {items.length === 0 ? (
    <Empty>还没有沉淀过决策</Empty>
  ) : (
    items.map(p => (
      <div key={p.id} className="theater-precedent-item">
        <Scale size={12} />
        <div>
          <div>{truncate(p.question, 60)}</div>
          <div className="muted">由 {p.decidedByName} 于 {relativeTime(p.decidedAt)} 拍板</div>
          <div className="theater-precedent-chosen" title={p.chosenOption.text}>
            → {p.chosenOption.label}: {truncate(p.chosenOption.text, 40)}
          </div>
        </div>
      </div>
    ))
  )}
</section>
```

**置于 ConversationPanel 哪里**:
当前 ConversationPanel 顺序:
1. 进行中会议 / 会议报告
2. 对话(dialogues)
3. 鞭策记录
4. 历史会议

**新顺序**: 1 → **2. 决策先例(常驻,M1 关键新区域)** → 3. 对话 → 4. 鞭策 → 5. 历史会议

## 5b.3 OfficeWorldScene 改动

**新加方法**:
```ts
private handleMeetingEscalated(payload: { meetingId, summonedEmployeeId }) {
  // 1. 红色 overlay
  this.escalationOverlay = this.add.rectangle(...).setAlpha(0.3).setDepth(1000);
  this.tweens.add({ targets: ..., alpha: 0.5, yoyo: true, repeat: -1 });  // 脉冲
  // 2. 顶部横幅
  this.escalationBanner = this.add.text(...).setDepth(2000);
  this.tweens.add({ targets: this.escalationBanner, alpha: 0, delay: 2000 });
  // 3. 召唤 CEO sprite 从 ceo_office 寻路到 meeting_room
  this.summonCharacter(payload.summonedEmployeeId, 'meeting_room');
}

private handleDecisionRecorded() {
  // 1. 金色 ParticleEmitter 在会议室中央闪光
  this.add.particles(midX, midY, 'gold-spark', { ... duration: 500 });
  // 2. 清理 overlay
  this.escalationOverlay?.destroy();
}

private summonCharacter(employeeId, targetRoomId) {
  // 寻路 + 跟随光柱(yellow ParticleEmitter follow sprite)
}
```

**bus 新增订阅**:
```ts
const offEscalated = this.bus.on('meeting:escalated', this.handleMeetingEscalated.bind(this));
const offDecided = this.bus.on('decision:recorded', this.handleDecisionRecorded.bind(this));
```

## 5b.4 store + sse-client 扩展

**store.ts**:
```ts
type PrecedentSlim = {
  id, question, chosenOption: { label, text }, decidedByName, decidedAt
};

interface CurrentMeeting {
  ...
  escalation: { options, dissents, summonedEmployeeId } | null;  // null = 未升级
}

interface TheaterState {
  ...
  precedents: PrecedentSlim[];
  setEscalation: (e: ...) => void;
  clearEscalation: () => void;
  appendPrecedent: (p: PrecedentSlim) => void;
  setPrecedents: (ps: PrecedentSlim[]) => void;
}
```

**sse-client.ts**:
```ts
source.addEventListener('theater.meeting.escalated', e => {
  const data = JSON.parse(e.data);
  useTheaterStore.getState().setEscalation({
    options: data.options, dissents: data.dissents,
    summonedEmployeeId: data.summonedEmployeeId,
  });
  bus.emit('meeting:escalated', { meetingId: data.meetingId, summonedEmployeeId: data.summonedEmployeeId });
});

source.addEventListener('theater.decision.recorded', e => {
  const data = JSON.parse(e.data);
  useTheaterStore.getState().appendPrecedent({
    id: data.precedentId, question: data.question,
    chosenOption: data.chosenOption, decidedByName: data.decidedByName,
    decidedAt: new Date().toISOString(),
  });
  useTheaterStore.getState().clearEscalation();
  bus.emit('decision:recorded', { precedentId: data.precedentId });
});
```

## 5b.5 layout.tsx 挂载 DecisionCard

`web/app/theater/layout.tsx` 现有挂了 MeetingTopicBar,加 DecisionCard:

```tsx
<MeetingTopicBar />
<DecisionCard
  open={!!escalation}
  escalation={escalation}
  onClose={clearEscalation}
/>
```

通过 useTheaterStore 选 escalation 字段。

## 5b.6 CSS 变量新加

```css
--theater-warn: #ef4444  /* 红色 — 升级 + 决策卡边框 */
--theater-gold: #fbbf24  /* 金色 — 决策成功闪光 */
```

加在 `web/app/theater/layout.tsx` :root 段或 globals.css。

---

下一步: Phase 5.9 文档压缩
