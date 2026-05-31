# Phase 5a · UX 设计(task-first)

## 关键用户任务(M1)

1. **任务 1**: PM(扮演 CEO)给客户演示 demo 时,触发一场"会升级"的会议 → 在僵局时拍板 → 让客户看到"决策被沉淀"
2. **任务 2**: PM 复用同一议题(M2)— M1 不实现
3. **任务 3**: 客户老板亲自上手拍板,体会"AI 提议、人决策" 的责任边界

## 任务 1 详细 UX 流程

```
[0s]   PM 走进会议室,弹 MeetingTopicBar(已有)
[2s]   点"客诉激增升级处置" chip
[6s]   5 个非 CEO 员工寻路就位(已有)
[10s]  Round 1 round-robin 5 人开场(已有)
[40s]  Round 2-5 CEO-as-moderator 选发言者(已有)
[80s]  Round 6 仍 dissent → 🚨 升级
        ├─ 画面进入红色 overlay(0.3 alpha 闪烁)
        ├─ 顶部红色横幅 "协商陷入死循环,正在召唤老板"(2s 后渐隐)
        ├─ 所有非 CEO 头顶 → overloaded 状态
        └─ CEO 从办公室走出,光柱跟随,寻路到会议室
[88s]  CEO 到位 → DecisionCard 弹出
        ├─ 顶部:议题 + 红色"需要老板拍板"标识
        ├─ 中部:分歧 2 行 + 3 方案(每方案:label / text / risk)
        ├─ 选填 textarea:拍板理由
        ├─ 底部:[批准 A] [批准 B] [批准 C(推荐)] [否决]
        └─ "AI 提议、人决策、责任在签字人" 强制标语
[100s] PM 点"批准 C(推荐)" + 填 1 句理由
        ├─ DecisionCard 淡出(0.5s)
        ├─ 0.5s 金色 ParticleEmitter 闪光(会议室中央)
        ├─ 右上角 toast: "这条规则已沉淀为公司规则"(4s)
        ├─ ConversationPanel 决策先例区追加新行(高亮 2s 后常态)
        ├─ 红色 overlay 消失
        └─ 5 人头顶状态 → idle,自动起身散场动画(已有)
[105s] 1-2s 后 SSE 推 theater.meeting.completed → 报告卡显示
        └─ report.actionItems 已自动开 N 个 task(右上 task 区 +N)
[108s] 演示结束。流程总长 ~ 90 秒,精准可控。
```

## 视觉层级

```
z-index:
  14  DecisionCard 浮窗(最高)
  13  红色 overlay
  12  CEO 召唤光柱
  11  MeetingTopicBar(现有)
  10  ConversationPanel
  ≤9  Phaser canvas + DOM overlays
```

## 反馈强度分级

| 操作 | 反馈强度 |
|---|---|
| 升级触发 | 🔴 强(红色 overlay + 横幅 + sprite 状态变) |
| CEO 寻路 | 🟡 中(光柱 + 寻路动画) |
| 决策卡显示 | 🔴 强(浮窗 + 标语) |
| 拍板成功 | ✨ 最强(闪光 + toast + panel 高亮) |
| 决议下沉为 task | 🟢 轻(task 区 +N,不打扰) |
| 散场 | 🟡 中(已有寻路) |

## 错误处理 UX

| 场景 | UX |
|---|---|
| /decide 返 403 | toast 红色:"只有发起会议的 CEO 能拍板" |
| /decide 返 409(已 resolved) | toast 黄色:"这个议题已经拍过板了" + DecisionCard 关闭 |
| /decide 返 422(rationale 超长) | DecisionCard 内嵌错误提示,不关闭浮窗 |
| Network error | toast 红色 + 浮窗保留 + [重试] button |

## 空/loading/错三态

| 区域 | 空态 | loading 态 | 错态 |
|---|---|---|---|
| 决策先例区 | "还没有沉淀过决策" | (无骨架,bootstrap 一次性) | toast "决策先例加载失败" |
| 决策卡 | n/a(只有触发时才显示) | 提交时 button disabled + spinner | 见上 |

## 国际化

- DecisionCard 所有文案过 next-intl(M1 只做中文,en key 占位)
- 关键 key:
  - `theater.decision.title` = "需要老板拍板"
  - `theater.decision.aiProposalHumanDecision` = "AI 提议、人决策、责任在签字人"
  - `theater.decision.approveOption` = "批准方案 {label}"
  - `theater.decision.dismiss` = "否决"
  - `theater.decision.rationalePlaceholder` = "可选:写一句拍板理由,会被沉淀进规则记录"

---

下一步: Phase 5b UI Spec
