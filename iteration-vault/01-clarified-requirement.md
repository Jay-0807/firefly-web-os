# Phase 1 · 需求澄清 & 反问

## 原需求(PM 提交的 PRD)的本质论断

PM 提交的 `PRD-decision-theater.md` 包含 A+B 两块:
- **A**: 后端"决策记忆能力变更" — 让一次 HITL 决策被记住、下次自动复用(2 张新表 + 2 个 hook)
- **B**: 前端"像素剧场交互升级" — 9 项视觉/交互细节(语义组队可视化、A2A 消息分色、暂停态、召唤决策人、页内决策卡、强反馈、复用对比、ROI HUD、先例查看)

## PM 收敛后的核心诉求

> 把 sop、组织协同和 skill 如何与 theater 做到同步

**这一句话否定了 B 部分 9 项的"加交互糖"路径**,代之以"打通数据闭环"。

## 调研发现 — Theater 与底层 3 大系统的脱钩程度

调研工作目录的实际代码后(完整结论见 `00-intake-research.md`,本文摘要):

| 系统 | 现状 | 与 Theater 的耦合 |
|---|---|---|
| **SOP**(`sops` 表 + 7 节点类型 + `sopNodeId` on tasks) | 完整,有 publish / runtime API | ❌ 完全脱钩 — meeting report 不触发任何 SOP 节点,actionItems 不变 task,不进 review_gate / approval_gate |
| **A2A 协议**(`a2a_messages` 7 类型 + deadlock 检测 + HITL 4/5 点) | 完整,inform/sync/request/commit/handoff/escalate/block | ❌ 完全脱钩 — meeting 编排不写 a2a_messages,会议结束的"承诺"不进协议表,以后无法被 escalation 链回溯 |
| **Skill 系统**(`skills` + `agent_skills` + `skill_versions` + skill-matcher 已存在) | 完整,有 8 个西鸣 P0 skill seed,skill-matcher 用 haiku 4-5 语义匹配 | ❌ 几乎完全脱钩 — meeting-runner 调 LLM 时只用 `agent.systemPrompt`,**不加载任何 enabled skill 的 body**,skill matcher 完全没被调用 |
| **Knowledge base**(三层命名空间 company/department/project,带 1536 维 embedding) | 完整,基础设施就位 | ❌ Theater 完全没有 RAG,meeting 内容生成不查 knowledge |

## "同步"的本质定义(供后续 PRD 阶段对齐)

Theater 同步联动 ≠ 视觉同步,而是 **数据流同步**:

```
Theater Meeting 不再是孤立的可视化演示,而是:
   ┌─────────────────────────┐
   │ 一个有"组织授权"的 A2A 多方协商会议  │
   │     ├ 参会者带 skill 入会(skill body 拼进 system prompt)│
   │     ├ 全过程写 a2a_messages(inform/sync/commit/escalate)│
   │     ├ 决议产出 actionItems 自动开 task(可触发 sopNodeId)│
   │     └ 升级后人拍板 → 写 decision_precedent(下次会议预对齐)│
   └─────────────────────────┘
```

视觉(像素剧场)只是这套数据流的"前端表演",而不是逻辑本身。

## 反问回答与边界

| 反问 | PM 回答 / 推断 |
|---|---|
| Q1: M1+M2 都做哪些? | M1 = "记住一次决策"成立(2 表 + 决策捕获 hook);M2 = "复用"成立(先例预对齐 hook + ROI 反馈)。**单批跑 M1 + 桥接 sop/skill/a2a;M2 第 2 批夜跑** |
| Q2: 9 项交互升级里要保留哪些? | 收敛到"演示数据流的最小可视化"4 项:暂停态、召唤决策人、页内决策卡、"好被定义"反馈。其他 5 项(语义组队可视化 / A2A 消息分色 / 复用对比 / ROI HUD / 先例查看入口)推 M2 |
| Q3: Theater 同步 ≠ 把所有数据搬上像素页面,具体边界? | M1 只在 meeting 生命周期内同步(开始 / 编排 / 报告 / 决议);**不**触动 SOP 运行时调度、**不**改 task review 流程主线、**不**把 knowledge base 全量做 RAG |
| Q4: skill 注入 meeting prompt 是否会爆 token? | 每个参与者 ≤ 5 skill;skill body 取 frontmatter + summary,而不是全 body;moderator 决策时不带 skill context |
| Q5: 决策卡的"人就地拍板"如何避免 SSE 串场? | 决策卡走独立 thread:precedent meetingId + decisionId,人拍板后 POST 单独接口,不污染 meeting transcript SSE 流 |

## Out of scope(本次迭代不动)

- ❌ SOP 运行时调度(approval_gate / review_gate)的执行逻辑 — meeting 只触发"开 task",不直接执行 SOP node
- ❌ Knowledge base 全量 RAG — M1 不查 knowledge,M2 才接入(嵌入仅用于 decision_precedent.topic_embedding)
- ❌ A2A 死循环检测算法 — 复用现有,只在 meeting escalate 时引用
- ❌ 9 项交互升级里的"A2A 消息分色 / ROI HUD" — 推 M2 或 M3
- ❌ Theater 房间美术升级 / 新房间 / 新 sprite — 不在本次迭代

## 关键 unknowns(进 Phase 2 PRD 前需要标注)

1. 一场 meeting 的 actionItems 自动开 task 时,**ownerEmployeeId 来自 report 还是参会者 id?** report 的 ownerEmployeeId 由 LLM 生成可能 hallucinate,需要约束到参会者列表
2. decision_precedent 写入触发点 — 是 meeting 结束 + 有 dissents 时(有冲突 → 拍板)写,还是所有 meeting 都写? 倾向前者(只在"真升级"时写),否则先例库会被低质量决议污染
3. skill body 注入 prompt 的字数上限 — 8 个 ximing skill 总长有的 1500 字,容易超出 system prompt 预算

---

下一步: Phase 1.5 用户研究(本项目 PM 即用户 + 客户访谈数据 placeholder,简化版)
