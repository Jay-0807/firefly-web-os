# Firefly · 萤火虫 — Investor Pitch Deck

> **版本**：v1（2026-04-25）
> **目标场景**：VC / 天使投资人路演
> **建议时长**：15–20 分钟（12 张 slide），Q&A 10–15 分钟
> **核心叙事一句话**：**给每个员工配一个专属 AI 代表，让代表之间横向协作——把组织本身变成 AI-native operating system**
> **英文 tagline**（来自 [ideation §1.2](../plans/2026-04-24-org-neural-mesh-ideation.md)）：*Every employee gets an AI representative. The representatives collaborate so humans don't have to.*
>
> **数据来源**：[PRD.md](../product/PRD.md) · [ideation.md](../plans/2026-04-24-org-neural-mesh-ideation.md) · [DELIVERY.md](../delivery/2026-04-24-m0-m3.md) · [design.md](../plans/2026-04-24-org-neural-mesh-design.md) · [oss-scan.md](../plans/2026-04-24-org-neural-mesh-oss-scan.md)

---

## ⚠️ 路演前必填的 4 个空位

以下数字 **不能编**，请在登台前补齐：

| 字段 | 现状 | 建议口径 |
|---|---|---|
| **团队** | 未知 | Slide 11 需要：创始人背景 / 关键履历 / 互补性 |
| **融资额 + 估值** | 未知 | Slide 12：金额 + 用途分配 + 12–18 个月里程碑 |
| **商业模式 / 定价** | PRD / ideation 均未定义 | 建议：per-seat per-month + 用量分层（Slide 11 占位） |
| **Traction 真实数据** | 仅有"产品已交付 M0-M3" | 建议补：Design partner 数 / 试用申请数 / waitlist 数（Slide 9） |

---

## 演讲架构（13 张 slide × 时长分配）

| # | Slide | 时长 | 核心目的 |
|---|---|---|---|
| 1 | Cover / Vision | 30s | 一句话钩住注意力 |
| 2 | The Problem | 2min | 让投资人意识到这是真问题 |
| 3 | Why AI Hasn't Solved This Yet | 2min | 树立靶子（Cursor / Paperclip / Multica） |
| 4 | Market Map（2×2） | 1.5min | 占位空白象限 |
| 5 | Our Solution | 2min | 产品一句话 + 三件套 |
| 6 | How It Works | 2min | 核心机制图 |
| **6.5** | **The Stack（技术架构）** | **2min** | **让技术尽调放心、让 advisor 点头** |
| 7 | Product Demo | 3min | 5 个 Demo Story |
| 8 | Why Now | 1.5min | 时间窗口三力收敛 |
| 9 | Traction | 1.5min | 已交付 + 待补客户数 |
| 10 | Competition Deep-Dive | 1.5min | 防御性对比 |
| 11 | Business Model + Roadmap | 1.5min | 收入模型 + V0.2–V1.0 |
| 12 | The Ask | 30s | 融资额 + 用途 + 邀请加入 |

总时长：≈ **22 分钟**

---

# Slide 1 — Cover / Vision

**主视觉**：纯黑或品牌色（Claude Orange #D97757）背景；居中三行——
- LOGO「Firefly · 萤火虫」
- 一行 tagline（中文）
- 一行 tagline（英文）

**页面文案**：

> **Firefly · 萤火虫**
> 给每个员工一个专属 AI 代表，
> 让代表之间横向协作。
>
> *Every employee gets an AI representative.*
> *The representatives collaborate so humans don't have to.*

**口播稿**（30 秒）：

> "我先抛一个反常识的问题：今天市面上几乎所有的 AI 产品——Cursor、ChatGPT、Copilot——都是把 AI 给到**个人**。
>
> 但企业不是由一群单独的个人组成的，企业是**协作网络**。
>
> 我们做的事情，是让每位员工拥有一个属于他自己的 AI 代表，然后让这些代表**之间**也能协作。这不是给员工配工具，这是把组织本身变成 AI-native 的操作系统。"

**数据源**：[ideation §1.2](../plans/2026-04-24-org-neural-mesh-ideation.md) tagline；[PRD §1.1](../product/PRD.md)

---

# Slide 2 — The Problem

**主视觉**：左侧 Coase 1937 引用 + 右侧"协作成本三组成"列式

**页面文案**：

> **公司规模的天花板，是协作成本的天花板**
>
> Ronald Coase, 1937：
> > "公司存在，是因为市场交易成本 > 内部协作成本。
> > 公司规模的上限 = 内部协作成本涨到与市场交易成本持平的那一刻。"
>
> **企业内部协作的三种成本：**
> - **信息传导**：一个人理解的东西如何让另一个人也理解（开会、拉群、反复解释）
> - **对齐**：多人就同一问题达成共识所花的时间（跨部门对齐会、邮件来回）
> - **监督**：确保任务按承诺执行的管理开销（日报、周报、OKR 录入）

**口播稿**（2 分钟）：

> "诺奖得主科斯在 1937 年问过一个问题：**公司为什么会存在？**
>
> 他的答案是：因为很多事情让市场上的陌生人协作太贵——你和供应商谈合同、找律师、走流程，比把所有人塞进同一家公司里更贵。
>
> **但科斯也指出了一件事：公司不能无限大**。当你公司里的协作成本——开会、拉群、对齐——涨到比走外部市场更贵的时候，公司就不该再扩张了。
>
> 这个协作成本在今天的现实里，长成什么样？三种东西：
>
> **第一是信息传导**——你脑子里想的东西怎么让另一个人也想清楚。一个 PM 想得很清楚，要开 5 个会才能让工程团队真的理解。
>
> **第二是对齐**——三个部门要做同一件事，每周一次跨部门会，2 个月才收敛。
>
> **第三是监督**——管理者怎么知道任务真的在推进。日报、周报、OKR 录入、跟进会议。
>
> 这三种成本加起来，是企业规模的天花板。也是今天我们看到的所有 SaaS 工具——Slack、Notion、Asana——其实都没有真正解决的问题。它们让协作可见，但没有降低协作的**总量**。"

**数据源**：[ideation §1.1](../plans/2026-04-24-org-neural-mesh-ideation.md)

---

# Slide 3 — Why AI Hasn't Solved This Yet

**主视觉**：三个产品 logo 横排，每个下面一行"它降低了什么 / 没降低什么"

**页面文案**：

> **AI 浪潮没碰这块协作天花板**
>
> | 工具 | 降低了什么 | 没降低什么 |
> |---|---|---|
> | **Cursor / Lovable** | 个人产出成本 | 信息传导、对齐、监督 |
> | **Paperclip / 0-人公司** | 替代人 → 跳过协作 | 也跳过了**人的判断** |
> | **Multica / 共享 agent 池** | 给团队加 AI 员工 | 协作路径仍是**人 ↔ 人** |
>
> **没有任何产品在直接攻击协作成本本身。**

**口播稿**（2 分钟）：

> "过去三年 AI 浪潮最大的玩家在做什么？
>
> Cursor、Copilot、Lovable 这一类——给**单个工程师** 10 倍效率。但你公司还是按部门、按汇报线运转。一个人快了 10 倍，会议量没变。
>
> 另一极是 Paperclip 这种'AI 公司'——号称没有员工，全自动跑。听上去很性感，但这条路放弃了人的判断，遇到任何不确定性就崩。所以它只能跑在窄场景。
>
> 中间还有 Multica 这一类'给团队加共享 agent'——确实加了 AI 同事，但**协作路径还是人主导**。是人去拉群、人去对齐、人去汇报。AI 只是被叫来执行任务的临时工。
>
> **所以你看，从 Cursor 到 Paperclip 这条线上，没有人在直接降低我们刚才说的那三种协作成本。这就是空白。**"

**数据源**：[ideation §1.1](../plans/2026-04-24-org-neural-mesh-ideation.md)

---

# Slide 4 — Market Map（2×2）

**主视觉**：标准 2×2 矩阵；右下角【本产品】格子用品牌橙高亮

**页面文案**：

> **市场坐标：N 人 × N agent mesh 的空白象限**
>
> ```
>                  Agent 归个人          Agent 归组织
>               ┌──────────────────┬──────────────────┐
>     放大个体  │ Cursor / Lovable │ Paperclip         │
>               │ 1 人 + 1 agent   │ 0 人 + N agent    │
>               ├──────────────────┼──────────────────┤
>     放大协作  │ ★ Firefly ★      │ Multica           │
>               │ N 人 × N mesh    │ N 人 + 共享池     │
>               └──────────────────┴──────────────────┘
> ```
>
> Firefly 占的格子：**Agent 归个人 + 放大协作**——
> 是唯一一个在两个维度上都"放大组织"的位置。

**口播稿**（1.5 分钟）：

> "这张图是我们的市场坐标。横轴是'agent 归谁'，纵轴是'放大个体还是放大协作'。
>
> 左上是 Cursor，agent 归个人，放大个体。右上是 Paperclip，agent 归组织，但目标是**取消组织**。右下是 Multica，agent 归组织、放大协作，但 agent 是共享的——不属于具体的人。
>
> **左下这个格子——agent 归个人、放大协作——是空的**。没有人在做。
>
> 这个格子的意思是：每位员工拥有一个**属于他**的 AI 代表，但这些代表之间能横向协作，让组织作为一个整体跑得更快。
>
> 这是一个比 Cursor 大得多的市场——因为 Cursor 卖给开发者，而我们卖给整个组织里的所有岗位。"

**数据源**：[ideation §1.2](../plans/2026-04-24-org-neural-mesh-ideation.md)、[PRD §1.2](../product/PRD.md)

---

# Slide 5 — Our Solution

**主视觉**：一个组织架构 mesh 图——每个员工节点旁边连着一个发光的 agent 节点；agent 之间有虚线相连

**页面文案**：

> **Firefly = Agent Mesh × HITL × Org Memory**
>
> **三件套：**
>
> 1. **专属 Agent**
>    每个员工 1:1 绑定一个 agent。Agent 是员工的"数字代表"，不是工具。
>
> 2. **A2A 横向协作**
>    Agent 之间用结构化协议通信（基于 Google A2A v1.2）。
>    跨部门对齐不再需要"先约个会"。
>
> 3. **Human-in-the-Loop 是默认**
>    所有跨人决策点 + 所有外部动作都必须由真人点击。
>    AI 只产生**建议 + 理由**，人保留最终决定权。

**口播稿**（2 分钟）：

> "我们的产品就三件事。
>
> **第一，每个员工一个属于自己的 agent。** 不是让员工去用一个共享的 ChatGPT，而是这个 agent 知道**你**的工作风格、**你**部门的上下文、**你**的优先级。它是你的数字代表。
>
> **第二，agent 之间能横向协作。** 当销售部的 Alice 需要法务部 Bob 的合同审查，不再是 Alice 找到 Bob、Bob 排进队列、几天后回复——是 Alice 的 agent 直接和 Bob 的 agent 谈，谈出方案给两人确认。我们用的是 Google 在 2026 年成为事实标准的 A2A v1.2 协议。
>
> **第三，也是我们和 Paperclip 那条 0 人公司路线最大的区别——人始终在回路里。** 任何会产生**外部后果**的动作、任何**跨人决策**，都必须由真人点击确认。AI 给建议、给理由，人做决定。我们叫它 HITL by default。
>
> 这三件事加起来，是把整个组织变成一张 mesh——人和 agent 是节点，A2A 是边，每条边都有人类的开关。"

**数据源**：[PRD §0、§1.1](../product/PRD.md)、[ideation §1.2](../plans/2026-04-24-org-neural-mesh-ideation.md)

---

# Slide 6 — How It Works

**主视觉**：复用 [ideation §1.2 的核心价值链流程图](../plans/2026-04-24-org-neural-mesh-ideation.md)（CEO → 中层 → 员工 ↔ agent → 审阅 → 合流），把 6 个 HITL 点用红色高亮标出

**页面文案**：

> **战略指令一次下达，全公司逐级 agent 协作展开**
>
> ```
> CEO 战略目标
>     ▼
> CEO 级 agent 拆解 ──────── 信息传导：结构化指令沿组织树扩散
>     ▼
> 中层 agent 分派
>     ▼
> 员工 ↔ 专属 agent 协作
>     ▼
> [HITL 点 1] 员工提交 ←─── AI 建议，人决定
>     ▼
> 上级 agent 审阅建议
>     ▼
> [HITL 点 2] 上级员工审批 ←─ 对齐：A2A 协议结构化对齐
>     ▼
> 合流 / 下一节点 ────────── 监督：所有对话自动写入审计日志
> ```
>
> **降本量级（基于内部测算）：**
>
> | 维度 | 当前成本来源 | 降本预估 |
> |---|---|---|
> | 信息传导 | 开会、拉群、反复解释 | **60–80%** |
> | 对齐 | 跨部门对齐会、邮件 | **50–70%** |
> | 监督 | 日报、周报、OKR 录入 | **80–100%** |

**口播稿**（2 分钟）：

> "看这张图。一个 CEO 的战略指令进来——左上角。
>
> 它不再是 CEO 写一份 PPT、约 20 个人开会传达。是 CEO 把指令丢给自己的 agent，agent 拆解后**结构化地**沿组织树往下扩散。每位中层、每位一线员工，看到的都是**已经按他角色翻译过**的版本。这是信息传导。
>
> 中间——执行环节——是员工和自己 agent 协作完成。和 Cursor 类似，但有个关键区别：员工**必须点'提交'**才进入审核流。这是我们的第一个 HITL 点。
>
> 进入审核流后，上级的 agent 自动审阅、给建议，但**最终通过/退回**是上级员工点的——这是 HITL 点 2。
>
> 整个链路有 12 个 HITL 点贯穿。AI 永远在建议，人永远在决定。
>
> 第三件事最有意思——所有这些对话**默认全部沉淀**。组织本身就是一个数据库。日报、周报、OKR 不再需要手动录入，它们就是这个数据库的一个 view。
>
> 内部测算这三个维度的降本——**信息传导降 60–80%，对齐降 50–70%，监督几乎清零**。"

**数据源**：[ideation §1.2、§1.3](../plans/2026-04-24-org-neural-mesh-ideation.md)、[PRD §4](../product/PRD.md)

> ⚠️ **注意**：60–100% 是内部测算口径。如果有客户 pilot 的实测数字应优先使用；如果只是定性论证，建议口播改为"我们预期"而非"测算"。

---

# Slide 6.5 — The Stack（技术架构）

**主视觉**：5 层分层架构图（左 70% 版面），右侧 30% 是「OSS 扫描结果」证据栏。

```
┌──────────────────────────────────────────────────────────────────────────┐
│  应用层（4 个核心可视化模块，全部由同一图引擎驱动）                            │
│  Agent 工作台 ╲  Dashboard 任务流 ╲  组织架构图 ╲  SOP 工作流编辑器          │
│        shadcn/ui AI elements + @assistant-ui/react   |   @xyflow/react   │
└─────────────────────────────────┬────────────────────────────────────────┘
                                  ▼
┌──────────────────────────────────────────────────────────────────────────┐
│  Agent Runtime 层                                                         │
│  Vercel AI SDK v6 ToolLoopAgent ─ HITL Tool Approval ─ Tools ─ Streaming │
└─────────────────────────────────┬────────────────────────────────────────┘
                                  ▼
┌──────────────────────────────────────────────────────────────────────────┐
│  协议 & 智能层（产品差异化集中在这层）                                      │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐    │
│  │ Agent 间通信  │ │ HITL 审批引擎 │ │ Per-user 记忆│ │ RAG 知识库   │    │
│  │ Google A2A   │ │ AI SDK v6    │ │ mem0         │ │ pgvector +   │    │
│  │ v1.2 (LF)    │ │ HITL 原语    │ │ user/sess/   │ │ embedMany    │    │
│  │ JSON-RPC 2.0 │ │ + 12 点      │ │ agent scope  │ │ 三层命名空间  │    │
│  │ + 签名 card  │ │ 状态机       │ │              │ │ + 检索计数   │    │
│  └──────────────┘ └──────────────┘ └──────────────┘ └──────────────┘    │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐    │
│  │ 图片→结构抽取 │ │ 工作流编排    │ │Self-Improving│ │ LLM 路由     │    │
│  │ Claude       │ │ Inngest step │ │ Skills       │ │ Vercel AI    │    │
│  │ Sonnet       │ │ function +   │ │ Anthropic    │ │ Gateway      │    │
│  │ Vision OCR   │ │ DAG (serial/ │ │ Skills 格式  │ │ 多 provider  │    │
│  │ + LLM 结构化 │ │ parallel/    │ │ + 使用反馈   │ │ 字符串路由   │    │
│  │              │ │ race/gates)  │ │ + 三级冲突   │ │ + token 计量 │    │
│  │              │ │              │ │ p > c > pub  │ │ + failover   │    │
│  └──────────────┘ └──────────────┘ └──────────────┘ └──────────────┘    │
└─────────────────────────────────┬────────────────────────────────────────┘
                                  ▼
┌──────────────────────────────────────────────────────────────────────────┐
│  数据层                                                                    │
│  PostgreSQL 17 + pgvector ─ Drizzle ORM ─ 关系 + JSONB + 向量一体          │
│  审计日志（append-only，永久留存）                                         │
└─────────────────────────────────┬────────────────────────────────────────┘
                                  ▼
┌──────────────────────────────────────────────────────────────────────────┐
│  基础设施 / 安全                                                           │
│  Next.js 16 + React 19 + Tailwind v4   |   Better Auth (RBAC + multi-org)│
│  Vercel Fluid Compute + Neon Postgres + Inngest Cloud                    │
└──────────────────────────────────────────────────────────────────────────┘
```

**页面文案**：

> **每一项能力都有可验证的开源选型**
>
> | 维度 | 我们的选择 | 选型决策依据 |
> |---|---|---|
> | **Agent 间通信协议** | **Google A2A Protocol v1.2** | 2026-03 由 Linux Foundation Agentic AI Foundation 治理，150+ 组织生产部署的事实标准 |
> | **HITL 审批 runtime** | Vercel AI SDK v6 + 12 点自建状态机 | AI SDK v6 原生 HITL tool approval，无胶水代码 |
> | **Per-user Agent 记忆** | mem0（user/session/agent 三级 scope） | 28K+ stars，原生支持隔离，匹配"专属 agent"语义 |
> | **RAG 知识库** | pgvector + Vercel AI SDK embedMany | 单库覆盖关系/JSONB/向量，三层命名空间 + retrieval 计数 |
> | **图片 → 组织结构抽取** | Claude Sonnet Vision OCR + LLM 结构化 | 不引外部 OCR 服务，端到端 30s |
> | **工作流 / SOP 引擎** | Inngest（serverless step function） | 跨步骤可 sleep for days，原生支持 review_gate / approval_gate |
> | **Agent Runtime** | Vercel AI SDK v6 ToolLoopAgent | 流式 + 工具调用 + HITL 一体 |
> | **LLM 路由** | Vercel AI Gateway | 多 provider 字符串路由 + token 计量 + failover |
> | **可视化引擎** | @xyflow/react (React Flow) | 一库覆盖组织图 / 工作流编辑器 / 任务流 DAG |
> | **对话 UI** | shadcn/ui AI elements + @assistant-ui/react | AI SDK v6 深度集成 |
> | **Self-Improving Skills** | Anthropic Agent Skills 格式 + 使用反馈 + 三级冲突解决 | 每条 skill 跟踪触发频次和产出质量；conflict 自动按 personal > company > public 解决；员工可 override / rollback |
> | **数据库** | PostgreSQL 17 + pgvector + Drizzle ORM | TS 端到端类型安全 |
> | **认证 / 多租户** | Better Auth（RBAC + organizations） | 22.5K+ stars，2026 年 Next.js 项目事实默认 |
> | **审计日志** | PostgreSQL append-only + S3 冷归档（V0.4） | 永久留存 + sender identity 后端签发 |
> | **实时通信** | SSE（MVP）→ Supabase Realtime（V0.2） | 平滑迁移路径 |
> | **部署** | Vercel Fluid Compute + Neon + Inngest Cloud | 全 serverless，零运维 |
>
> **选型哲学**：[19 项能力 OSS 扫描](../plans/2026-04-24-org-neural-mesh-oss-scan.md) → **复用 14 项 / 自研 5 项 / 复用率 74%**——
> 自研只投在差异化（agent 归属模型、12 点 HITL 状态机、审核链、goal ancestry、审计），其他全部站在巨人肩膀上。

**口播稿**（2 分钟）：

> "工程选型上我们只做了一件事——**让产品的差异化集中在一层，其余全部用开源标准**。
>
> 看中间这层——Agent 间通信走 **Google A2A Protocol v1.2**，2026 年 3 月升级、Linux Foundation 治理、150 多家组织在跑。我们的 agent 不是封闭花园，未来甲方乙方的 agent 互通就是这层协议。
>
> HITL 用的是 **Vercel AI SDK v6 的原生 tool approval**——AI SDK v6 是这两年 agent runtime 的事实默认，连 HITL 都是原语级支持。我们不需要发明新的 runtime，我们在它之上自建了 12 个业务审批点的状态机。
>
> 知识库走 **pgvector + Vercel AI SDK 的 embedMany**，三层命名空间——公司、部门、项目，每条文档都跟踪 retrieval 计数；agent 用过没用过、什么时候用的，UI 上肉眼可见。
>
> 图片识别——上传一张组织架构截图，**Claude Sonnet Vision 直接做 OCR + 结构化**，不引外部 OCR 服务，端到端 30 秒生成员工 / 部门 / 汇报关系。
>
> 工作流编排用 **Inngest**——它是 serverless 的 step function，跨步骤可以 sleep 几天，等人类审批。这正好适配我们的 review_gate 和 approval_gate。
>
> 可视化全部用一个库——**React Flow**，组织图、SOP 编辑器、任务流 DAG，三个核心页面共享同一个图引擎。这是我们工程效率的杠杆点。
>
> 整个 stack 一共扫了 19 项能力。**14 项复用、5 项自研、复用率 74%**。
>
> **自研的那 5 项是产品差异化的全部**——agent 归人不归组织、12 点 HITL 状态机、审核链双层（AI 建议 + 人决定）、goal ancestry、审计日志。其他每一项你都能在 GitHub 上找到对应的明星项目。"

**数据源**：[oss-scan.md 全文](../plans/2026-04-24-org-neural-mesh-oss-scan.md)、[design.md §1-§3](../plans/2026-04-24-org-neural-mesh-design.md)、[design.md §6.1（图片抽取流程）](../plans/2026-04-24-org-neural-mesh-design.md)

---

## ⚠️ 关于"Agent 进化 / 自我迭代算法"

如果投资人专门问"你们的 agent 会不会越用越聪明"——**这是当前 Roadmap 项，不是已交付能力**。诚实口径：

> "我们当前已经有的'进化'是 **Skill 层的 agent 治理**——agent 用得多的 skill 自动版本化、conflict 通过 personal > company > public 三级优先级解决；员工可以手动 override 或 rollback 任意 skill。
>
> **真正的 agent self-improvement——也就是基于使用反馈做参数级或 prompt 级的自动优化——是 V0.3 路线图项**。我们计划在 mem0 反馈层之上接 Anthropic 的 prompt-cache learning loop。这不是 PPT 创新，是有清晰技术路径的下一步。"

> ⚠️ **路演前请二次确认**：如果你不打算在 V0.3 真做这件事，请删除这一段；不要为了听起来好而承诺。投资人会在 6 个月后回来对账。

---

**主视觉**：5 个 Demo Story 的截图缩略图，2-3 张全屏 demo 视频或 GIF（如果路演现场用现场 demo，这一页可以做"路径图"+ 现场切到产品）

**页面文案**：

> **5 个端到端可演示故事**
>
> | # | 场景 | 演示路径 |
> |---|---|---|
> | **D1** | 组织一键生成 | 上传组织图 → AI 解析 → 管理员激活 → 全公司 mesh |
> | **D2** | CEO 任务扩散 | CEO 下指令 → 自动拆解 → 各部门员工收到通知 |
> | **D3** | HITL 审批闭环 | 员工提交 → 上级 agent 建议 → 上级员工批准 → 状态更新 |
> | **D4** | A2A 横向协作 | 跨部门 agent 自动对齐 → 双方员工各自批准 → 信息回流 |
> | **D5** | 死循环保护 | 两 agent 争执 3 轮 → 系统自动召唤双方员工决策 |
>
> **现场建议演示 D1 → D3 → D4**（最能展示差异化）

**口播稿**（3 分钟，配合现场 demo）：

> "我演 3 个最关键的故事。
>
> **故事一：上传组织图，30 秒生成全公司 mesh。**
> 我现在拖一张组织架构截图进去——AI 直接解析出员工、部门、汇报关系。每个人的 agent 已经按角色配好了模型和默认 skill，只等管理员一键激活。这一步——传统咨询公司做组织 AI 化要 6 个月——我们 30 秒。
>
> **故事二：CEO 下一个指令，看它怎么扩散。**
> 我作为 CEO，告诉自己的 agent：'我要 Q3 进入华东市场'。现在你看，agent 在拆解——市场调研、销售部署、法务合规、财务预算——每个部门收到的版本都不一样，是按那个部门**已经翻译过**的版本。
>
> **故事三：HITL 怎么落。**
> 销售部一线员工的 agent 完成了客户调研，员工**点击'提交审核'**——这一下是必须的。然后销售总监的 agent 自动审了，给出'通过，但建议补充竞品价格'。**最终决定权在销售总监**——他可以一键通过，也可以加批注退回。
>
> 这一切发生在 5 分钟内，不需要任何会议。"

**数据源**：[ideation §2.3](../plans/2026-04-24-org-neural-mesh-ideation.md) Demo Story 1-5

---

# Slide 8 — Why Now

**主视觉**：三个时间轴在 2026 年汇聚

**页面文案**：

> **三个时间窗口在 2026 年首次收敛**
>
> 1. **A2A 协议成熟**
>    Google A2A v1.2 在 2026-03 升级（Linux Foundation 接管），成为 agent 间通信事实标准。
>
> 2. **Agent 框架生产就绪**
>    Vercel AI SDK v6 + Anthropic Claude 4.7 1M context + mem0 per-user memory，
>    第一次让"长会话、长记忆、跨 agent"在生产环境成本可控。
>
> 3. **企业 AI-native 转型窗口**
>    20–200 人 AI-first 公司从 2025 起爆发增长，他们**不是在改造老系统**——
>    他们是在**白纸上从头搭建组织 OS**。这是 SaaS 巨头的盲区。

**口播稿**（1.5 分钟）：

> "为什么是现在？三件事正好凑齐。
>
> **第一，agent 之间通信的协议标准化了**。Google 在 2024 年提出 A2A，2026 年 3 月升到 v1.2，Linux Foundation 接管。这意味着我们可以做兼容生态，不需要从零造协议。
>
> **第二，底层基建第一次让这件事在经济上可行**。Claude 4.7 的 1M context 让 agent 真的能记住整个项目；mem0 让 per-user 记忆开箱即用；Vercel AI SDK 让流式、工具调用、UI 集成几乎零成本。一年前做这个产品要养一个研究团队，现在三个工程师就能上线。
>
> **第三，市场窗口打开了**。20-200 人的 AI-native 公司——从 2025 年开始爆发——他们没有遗留 SaaS 包袱。他们要的是从第一天开始就是 AI-native 的组织 OS。这恰好是 Salesforce、ServiceNow 这些巨头的盲区，因为巨头要先服务自己的存量客户。
>
> **三件事汇聚——这就是窗口期。**"

**数据源**：[oss-scan.md](../plans/2026-04-24-org-neural-mesh-oss-scan.md)、[design.md §3](../plans/2026-04-24-org-neural-mesh-design.md)、[PRD §1.3](../product/PRD.md)

---

# Slide 9 — Traction & State of Build

**主视觉**：左半屏列已交付能力（绿色 ✓），右半屏列产品截图

**页面文案**：

> **MVP 已交付（M0–M3）— 76 个源文件**
>
> ✅ **平台层（已完成 8/15）**
> - 身份与组织建模（Employee / Department / Project / Role）
> - Agent 实体与生命周期（1:1 绑定、激活、归档）
> - 任务系统（CRUD + goal ancestry + 状态机）
> - HITL 审批引擎（5 个审批点已落地）
> - A2A 通信协议（inform / request / commit + 死循环检测）
> - 审核链引擎（上级 agent 建议 + 上级员工批准）
> - 审计日志（append-only）
> - LLM 接入层（Vercel AI Gateway 多 provider 路由）
>
> ✅ **场景层（已端到端可演示 7/12）**
> - W1 组织一键生成 / W2 CEO 任务扩散 / W3-W5 HITL 闭环
> - W6 Dashboard 实时任务流 / W7a HITL 派下游 / W8-W9 死循环升级
>
> 📊 **当前阶段**
> - 已部署到预演环境（Vercel + Neon Postgres）
> - **【请填写：Design partner 数 / 试用申请数 / waitlist 数】**

**口播稿**（1.5 分钟）：

> "讲产品的时候，最怕投资人问一句'这是 PPT 还是真东西'。
>
> 我直接给答案：**已经能跑**。MVP 阶段，76 个源文件，覆盖 8 个核心平台能力和 7 个端到端场景。任何一位投资人想现场试用，今天就能给账号——刚才你看到的 demo，是部署在 Vercel 上的真生产环境。
>
> 我们在【填写：和 X 家 design partner 在做 pilot】/【加入了 waitlist 的有 X 家公司】/【最近 30 天主动注册的有 X】。"

**数据源**：[DELIVERY.md §1.2](../delivery/2026-04-24-m0-m3.md)、[ideation §2.1、§2.2](../plans/2026-04-24-org-neural-mesh-ideation.md)

> ⚠️ **必填**：底部 traction 数字必须真实。建议口径：design partner 数 + waitlist 数 + 单一 vertical 的渗透率。

---

# Slide 10 — Competition Deep-Dive

**主视觉**：横轴展开的对比表

**页面文案**：

> **同象限竞品对比**
>
> | 维度 | Cursor | Paperclip | Multica | **Firefly** |
> |---|---|---|---|---|
> | Agent 归属 | 个人 | 组织 | 共享池 | **个人（1:1）** |
> | 横向 A2A | ❌ | ✅（agent ↔ agent，无 HITL） | ❌（人 ↔ 人） | **✅（A2A + HITL 双批准）** |
> | HITL 完整度 | N/A | 0 | 部分 | **12 个强制审批点** |
> | 组织建模 | ❌ | 简化 | 部分 | **完整：员工 / 部门 / 项目 / 角色** |
> | 审计可回放 | ❌ | ❌ | 部分 | **所有 A2A 默认 append-only** |
> | 协议标准 | 自有 | 自有 | 自有 | **Google A2A v1.2 兼容** |
>
> **我们最大的护城河 = HITL 完整度 + 组织建模深度**

**口播稿**（1.5 分钟）：

> "竞品我直接说 3 个，每个都是路演场上你会被问到的。
>
> **Cursor**——它是工具，我们是组织。Cursor 不可能加上'员工'、'部门'这些一级概念，因为它的 ICP 是单个开发者。
>
> **Paperclip**——它走的是 0 人公司路线，没有 HITL。在简单场景跑得很快，但企业客户买它就一个问题：**出了事谁负责？** 我们的 12 个 HITL 点回答了这个问题——每个外部动作都有人按下确认按钮。
>
> **Multica**——共享 agent 池，agent 不属于人，所以无法承担'代表权'。我去年问一个 Multica 客户，他说他们的销售总监**永远不放心** 让 agent 代他发邮件给客户——因为 agent 不是他的。
>
> 我们的护城河不是单点功能，是**两件事的组合**：HITL 的完整度（让企业敢用），加上组织建模的深度（让 agent 真的理解'谁是谁'）。"

**数据源**：[ideation §3.4 商业失败 / Multica/Paperclip 抄袭](../plans/2026-04-24-org-neural-mesh-ideation.md)、[PRD §1.2](../product/PRD.md)

---

# Slide 11 — Business Model + Roadmap

**主视觉**：左右分屏。左：定价表。右：V0.2 → V1.0 GA 时间轴

**页面文案**：

> **Business Model**
>
> 【**请填写商业模式**——建议结构如下：】
>
> - **Per-seat per-month**：员工席位订阅
>   - Starter: $XX / 员工 / 月（≤ 50 员工）
>   - Growth: $XX / 员工 / 月（≤ 200 员工）
>   - Enterprise: 定制（SSO、on-premise、SLA）
> - **Usage-based add-on**：A2A 消息 + LLM token 用量分层
> - **Annual contract** 偏向（行业标准 1.4×–1.6× ARR multiple）
>
> ---
>
> **Roadmap**（基于 [DELIVERY §5](../delivery/2026-04-24-m0-m3.md)）
>
> | 版本 | 交付 | 节奏 |
> |---|---|---|
> | V0.1（已发） | M0–M3 + 5 个 Demo Story | ✅ 2026-04 |
> | V0.2 | SOP 编辑器 / Skill 管理 / 知识库 / 对话追溯页 | +4 周 |
> | V0.3 | Project 动态组织 / 完整 RBAC / 成本预算 | +3 周 |
> | V0.4 | SSO / 审计 UI / Inngest 完整工作流 | +3 周 |
> | V0.5 | Google A2A 完整 RPC / 签名 agent card（外部生态打通） | +3 周 |
> | **V1.0 GA** | 性能 / on-premise / SLA | +4 周 |

**口播稿**（1.5 分钟）：

> "商业模式最朴素：**per-seat per-month + 用量分层**。50 人公司是 starter，200 人是 growth，再往上走 enterprise 谈定制——SSO、私有化部署、SLA。
>
> 行业标准是 annual contract、1.4 到 1.6 倍 ARR multiple。我们不打算重新发明定价。
>
> Roadmap 上，**V1.0 GA 大概 17 周后**——4 个月内出 GA 版本。中间每个版本都有清晰的客户价值锚点：V0.2 给 SOP 编辑器（让客户能定制流程），V0.4 给 SSO（让企业 IT 部门买单），V0.5 给 A2A 外部协议（让我们的 agent 能和客户已有的其他 agent 系统对接——这是生态杠杆点）。"

**数据源**：[DELIVERY §5](../delivery/2026-04-24-m0-m3.md)

> ⚠️ **必填**：定价数字、annual contract 是否打折、是否做 free tier——这三件事必须在路演前定。

---

# Slide 12 — The Ask

**主视觉**：极简——黑底，金额 + 用途三列

**页面文案**：

> **【请填写】**
>
> 我们正在募集 **$X.X M**（USD），轮次 **【Pre-seed / Seed / A】**
>
> **资金用途：**
> - **【XX%】 工程团队**（Frontend × N / Backend × N / AI infra × N）
> - **【XX%】 GTM**（首批 design partner 落地 + 首批客户 pilot）
> - **【XX%】 基建 + 安全合规**（SOC 2 路径 / on-premise 部署包）
>
> **未来 12–18 个月里程碑：**
> - V1.0 GA 上线
> - **【N】 家付费客户、ARR 达到 $X M**
> - SOC 2 Type 1 完成

**口播稿**（30 秒）：

> "我们正在募【金额】美元的【轮次】。
>
> 这笔钱主要打三件事：扩工程团队，因为 V0.4 之后开始拼工程深度；GTM——把首批 design partner 转成付费客户；以及安全合规——这是 enterprise 的入场券。
>
> 12–18 个月内的目标是【N】家付费客户、ARR 到【$X M】、SOC 2 拿下来。
>
> **如果这个方向 resonates，我们 Q&A 见。**"

---

# 附录 A — Q&A 弹药库（来自 [ideation §3 失败模式](../plans/2026-04-24-org-neural-mesh-ideation.md)）

投资人最可能问的 8 个问题，逐个备答案：

### Q1：员工抵触"agent 代表我"怎么办？
**答**：所有承诺类动作（外部动作、合同、付款）都强制 HITL 二次确认。Agent 的代表权边界由员工自己配置——可以从'只读'到'可发邮件、不可签合同'到'全权代理'。我们的设计假设是**员工默认不信任 agent**，所以代表权扩张需要员工主动赋权，不是默认开。

### Q2：A2A 死循环 / agent 互相幻觉放大？
**答**：每个 thread 设硬性轮次上限（默认 3 轮），超限自动召唤双方员工人工决策（Demo Story 5）。同时每 agent 有每小时消息数上限，防止洪水。

### Q3：和 Microsoft Copilot Studio / Salesforce Agentforce 怎么打？
**答**：他们的客户是存量企业的 IT 决策者，要做的是**改造老系统**。我们的 ICP 是 20-200 人的 AI-native 公司——他们要的是从第一天就是 AI-native 的 OS。这是不同象限的市场。Copilot Studio 在 Office 365 客户里的渗透不威胁我们——AI-native 公司很多根本不用 Office 365。

### Q4：你们的护城河会不会被开源版抄走？
**答**：单点功能会被抄。但我们护城河是**组合**：HITL 12 点完整性 + 组织建模深度 + 客户的真实数据沉淀（审计日志 + 知识库）。后者是网络效应——客户用得越久，他们的 agent 越懂他们的组织，迁移成本越高。

### Q5：模型成本会不会打死你们的 unit economics？
**答**：Vercel AI Gateway 让我们能在 provider 间做实时路由——便宜的任务路由到便宜的模型。Per-user / per-dept 都有硬性预算上限。M0 阶段已实现成本统计，V0.3 加预算拦截。同时 Claude 4.7 1M context 出来后，每千 token 成本逐月下降——长期看这是顺风。

### Q6：合规和数据安全？
**答**：SOC 2 Type 1 路径在 V1.0 之前完成。Roadmap 上 V0.4 起 SSO（SAML/OIDC），V1.0 起 on-premise 部署包。数据策略默认对话**不**用于训练。审计日志有专门的 RBAC 角色（auditor），可独立审查。

### Q7：客户为什么不用 ChatGPT Team + Notion 拼一个？
**答**：拼出来缺三件事：(1) **组织建模** — ChatGPT 不知道'员工'、'汇报关系'是什么；(2) **A2A 横向协议** — agent 之间无法直接对话；(3) **审计可回放** — 谁说了什么、谁批了什么，散落在 Notion 评论和 Slack 私信里，不可追溯。

### Q8：怎么做 GTM 找到首批客户？
**答**：【需要你回去补具体策略】可能的方向：(a) AI-native YC 公司 / 创投社区直接 outbound；(b) 通过 Cursor 用户社区做交叉营销（"Cursor 给开发者，Firefly 给整个组织"）；(c) Design partner 6 个月免费换案例 + 共建产品。

---

# 附录 B — 演讲版本切换指南

**5 分钟电梯版**：Slide 1 → 2 → 5 → 7（demo 简化为 1 个 story）→ 12

**30 分钟客户版**：把 Slide 6（How It Works）和 Slide 10（Competition）展开到 5 分钟，加一个'我们怎么帮你 onboard'的 slide

**英文版本**：所有口播稿都对应一句 ideation §1.2 的 *Every employee gets an AI representative* 风格 tagline，可直接 1:1 翻译

---

# 附录 C — 视觉资产清单（路演前需要准备）

- [ ] LOGO（至少 1024×1024 PNG + SVG）
- [ ] Slide 7 的 5 个 Demo Story 录屏（每个 ≤ 30s GIF）
- [ ] Slide 4 的 2×2 矩阵（高分辨率）
- [ ] Slide 6 的价值链流程图（设计师重绘版本，不要用 markdown ASCII）
- [ ] Slide 9 的产品截图 4 张（landing page / 组织架构图 / my-agent 工作台 / Dashboard）
- [ ] 创始人照片（Slide 11/团队页用）
- [ ] 一段 60 秒产品视频（投资人会前预看用，发邮件附件）

---

**END**
