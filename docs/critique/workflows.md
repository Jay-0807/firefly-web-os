# /workflows 批判报告

_以 Steve Jobs 的视角。不修代码，只说真话。_

---

## 1. 第一印象

**列表页（`web/app/(app)/workflows/page.tsx`）**——干净，但情感冰冷。它告诉用户"这里有几个 SOP"，但不告诉用户"这些 SOP 现在到底在不在跑、上一次运行成功了没、今天有多少个任务正在排队"。用户来 /workflows 是因为他想看"他的组织在怎么工作"，而不是来看一个文件管理器。一个空的 description（L102-104）直接就没了 P 标签——空的卡片看起来像半成品。**P1**。

**编辑器（`sop-editor.tsx`）**——打开第一眼：左边 5 个节点类型按钮、中间一块浅灰画布、右上角 7 个按钮挤在一起（L379-414）。它立刻告诉用户"这是个流程图工具"——但不告诉用户"你在做什么、为什么要做、做完会发生什么"。canvas 默认可能只有 start + end 两个节点，用户会呆住。缺一个引导层（"把右边第一个节点拖过来开始"）。**P1**。

---

## 2. 无意义的复杂度

- **Palette 5 类节点（L121-127）**：`serial / parallel / race / review_gate / approval_gate`。问题不是"5 个"太多，问题是**用户看不出差别**。serial 和 parallel 的图标（WorkflowIcon vs GitFork）+ 小字 caption 能区分吗？race 是什么？review_gate 和 approval_gate 为什么要分两个？普通用户脑子里没有"race semantic vs parallel semantic"这种概念。要么**合并**（review 和 approval 归一个 gate，类型用参数选），要么**在 palette 项上加一行解释文案**。现在是技术词汇泄漏到 UI。**P0**。
- **Header 密度（L350-415）**：左边 name input + status badge + version badge + dirty badge（最多 3 个 badge），右边 undo / redo / 分隔线 / save / publish（5 个按钮）。一共最多 9 个控件挤在 h-14 里。dirty badge（L373-377）和 save 按钮变色（L404）是**同一个信号的两次表达**——选一个，别两个都要。**P1**。
- **MiniMap（L483）**：对一个典型 SOP（5-10 个节点）完全多余。节点多到需要小地图的时候，产品设计本身就错了。**P2**。

---

## 3. 缺失的细节（真正的痛点）

- **运行态可视化缺席**——这是最严重的问题。SOP 存在的意义是"被执行"，但编辑器完全没有 pending/running/success/failed 的节点染色，也没办法点击失败节点看错误。`polish-plan.md §4` 明确要求。现在的编辑器只是一个"画图工具"，不是"组织运行监控台"。用户画完图提交后就断线了——他看不到自己设计的组织在怎么工作。这是**把工具当成目的**的典型症状。**P0**。
- **没有环检测（cycle detection）**：`onConnect`（L250-256）直接 addEdge，允许 A→B→A。DAG 不是 DAG 了，后端执行时会死循环或直接拒绝。前端应该在连线瞬间就阻止+toast。**P0**。
- **没有孤立节点检测**：用户加了个 serial 节点忘了连线，publish 时也不会警告。publish 应该先做一次结构校验（start 可达 / end 可达 / 无孤岛 / 无环）。**P0**。
- **没有多选 / 复制粘贴 / 键盘删除**：选中一个节点只能去 aside 点删除按钮，Delete 键不工作，没法框选 3 个节点一起删，没法复制一整段子流程到另一个 SOP。对"认真用"的用户这是巨大摩擦。**P1**。
- **拖拽不 snap**：节点位置是自由 float，两次打开同一个 SOP 视觉对不齐。加 8px/16px grid snap 几乎零成本。**P2**。
- **节点 detail 极其贫瘠**：`SopNode`（L80-109）只显示 type label + 用户 label + "N agent(s)"。没显示 agent 是谁、超时时间、输入输出。点进 aside 也只有一个 label input——连 assignedAgentIds 都没法编辑（L445-449）。用户根本没法真正配置 SOP。**P0**。

---

## 4. 不一致

- **h1 字号**：workflows/knowledge/settings/skills/messages 用 `font-serif text-xl`（workflows page L75），而 dashboard/my-agent/organization 用 `font-serif text-lg`（`dashboard-view.tsx:80`、`workbench.tsx:64`、`org-toolbar.tsx:53`）。一半一半，说明从来没定过"app 内页标题是 text-lg 还是 text-xl"。**必须定一个，然后全改**。建议 `text-lg`（信息密度高的管理型 app 更合适）。**P1**。
- **Badge 色系**：列表页（L108）和编辑器（L368）都用 `published→success / draft→warning / archived→secondary`，这个一致。但"unsaved" badge（L374）也是 warning——和 draft 用了同一个颜色，语义完全不同（一个是"状态"，一个是"本地未保存"），用户会混淆。**P1**。
- **列表页卡片 hover** `hover:bg-secondary/60`（L94）和 org/dashboard 的卡片 hover 风格未必一致。需要全局 audit。**P2**。

---

## 5. 情感

用户在 /workflows 做什么？**在设计"他的 AI 组织怎么协作"**。这是一件庄严、令人兴奋的事。但这个页面让他感觉自己在用 n8n / Zapier 的三流仿制品：拖节点、连线、保存、发布。没有"组织"的感觉，没有"活的流程"的感觉。节点是灰色方块，边是灰色折线，没有动画、没有数据流、没有在运行时变亮的脉冲。

**根本问题**：这个编辑器把 SOP 当成"一张图"，而不是"一段正在发生的工作"。修好运行态可视化不只是功能补全，是**重新定义产品是什么**——从"流程图编辑器"变成"组织运行的驾驶舱"。

---

## P0 + P1 修复清单（≤6 条）

1. **[P0]** `sop-editor.tsx`：加运行态染色 + 失败节点点击看原因（可以先用 mock 数据铺前端，后端接口后续接）——这是编辑器存在意义的核心。
2. **[P0]** `sop-editor.tsx` L250-256：`onConnect` 加环检测，publish 前加结构校验（start/end 可达 + 无孤岛 + 无环），失败时 toast + 高亮问题节点。
3. **[P0]** `sop-editor.tsx` L440-463 aside：节点详情面板必须能编辑 assignedAgentIds、超时、输入输出——现在只能改 label，等于没配置。
4. **[P0]** `sop-editor.tsx` L121-127 palette：合并 review_gate + approval_gate 为一个 "Gate" 类型（参数区分），或在每个 palette 项下加一行 10px 描述文案。消除技术词泄漏。
5. **[P1]** 全站 h1 字号统一：定 `text-lg` 为标准，把 workflows / knowledge / settings / skills / messages 的 `text-xl` 全改成 `text-lg`（涉及 5 个文件）。
6. **[P1]** `sop-editor.tsx` L373-414 header：移除 dirty badge（L373-377），只保留 save 按钮变色作为单一信号；同时让 Delete 键删除选中节点，Ctrl+D 复制节点。
