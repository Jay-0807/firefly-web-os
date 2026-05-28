# E-Commerce-MultiHuman-MultiAgent-OS — 开源方案扫描清单（Phase 2a.5）

> **日期**：2026-04-24
> **方法**：/last30days（前 3 轮 Paperclip/Multica/Hermes 生态调研）+ WebSearch 本轮多库调研
> **原则**：默认复用"推荐"项，自研必须有差距说明

---

## MECE 能力清单（维度：系统能力）

### 必需（R）

| ID | 能力 | 一句话描述 |
|---|---|---|
| R1 | 身份与组织建模 | Employee/Department/Project/Role 的 CRUD 与关系 |
| R2 | Agent 实体与生命周期 | Agent 创建/激活/配置/归档，1:1 绑定 Employee |
| R3 | Skill 系统 | Skill CRUD + 绑定 agent + 版本化 + 冲突解决 |
| R4 | 任务系统 | Task CRUD + goal ancestry + 状态机 |
| R5 | HITL 审批引擎 | 12 个审批点的通用框架 |
| R6 | A2A 通信协议 | Agent 间消息路由、类型分发、死循环检测 |
| R7 | 审核链引擎 | 上级 agent 建议 + 上级员工批准 + 轮次限制 |
| R8 | SOP/工作流引擎 | DAG 执行引擎（serial/parallel/race/review_gate/approval_gate） |
| R9 | 知识库 + RAG | 三层命名空间 + 向量检索 + agent RAG 调用 |
| R10 | 审计日志 | append-only 存储 + 查询 |
| R11 | LLM 接入层 | 多 provider 路由、流式、工具调用 |
| R12 | Per-user Agent 记忆 | 个人化记忆 + 跨会话延续 + scope 隔离 |
| R13 | 成本预算 | Per-agent/user/dept token 计量 + 预算 |
| R14 | 组织架构可视化 | 树/图渲染 + 交互 + 布局 |
| R15 | 对话 UI 组件 | 流式对话 + 工具调用展示 + 消息渲染 |
| R16 | 任务流可视化 | Dashboard 任务卡 + 实时状态 |
| R17 | 工作流编辑器 | n8n 风格节点式编辑 + 执行可视化 |
| R18 | 实时通信 | WebSocket 推送状态/消息 |
| R19 | 认证与会话 | 登录、session、密码/OAuth |

### 可选（O）

| ID | 能力 | MVP 是否做 |
|---|---|---|
| O1 | SSO (SAML/OIDC) | V0.2 |
| O2 | 成本硬停拦截 | V0.3 |
| O3 | 对话追溯 UI | V0.2（数据 MVP 收集） |
| O4 | 员工 onboarding 对话 | V0.2 |
| O5 | Slack 历史自动抽取组织结构 | V1.0 |

---

## R1：身份与组织建模

关键词：`nextjs auth RBAC multi-tenant organization`

### 候选方案

| 名称 | Stars | 最近 commit | License | 热度 | 适配度 | 集成成本 | 链接 |
|---|---|---|---|---|---|---|---|
| **Better Auth** | 22.5K+ | 2026-04 活跃 | MIT | 🔥 | 5/5 | low | [better-auth/better-auth](https://github.com/better-auth/better-auth) |
| NextAuth (Auth.js) v5 | 25K+ | 活跃 | ISC | — | 3/5 | low | auth.js.org |
| Clerk | closed | SaaS | 商业 | 🔥 | 4/5 | low | clerk.com |
| WorkOS | closed | SaaS | 商业 | — | 4/5 | medium | workos.com |

### 推荐

**优先选用**：**Better Auth** — 2026 年 Next.js 项目的事实默认。完整 RBAC + organizations + 2FA + passkeys，全开源、自托管、TypeScript 原生、code-first 配置。Multi-tenant 对组织建模天然适配。

**理由**：
- 原生支持 Organization + Member + Role（直接映射 Employee/Department）
- Session 立即撤销（符合生产安全要求）
- V0.2 加 SSO 时可直接启用 SAML plugin，无需迁移

---

## R2：Agent 实体与生命周期

关键词：`agent lifecycle management platform`

### 候选方案

| 名称 | Stars | 最近 commit | License | 热度 | 适配度 | 集成成本 | 链接 |
|---|---|---|---|---|---|---|---|
| Multica (参考生态) | 15.4K+ | 2026-04 | Apache-2.0 | 🔥 | 3/5 | 改造大 | github.com/multica-ai/multica |
| Mastra | 12K+ | 2026-04 | MIT | — | 3/5 | medium | mastra.ai |
| Hermes Agent | 65K+ | 2026-04 | MIT | 🔥 | 2/5 | 改造大 | NousResearch/hermes-agent |

### 推荐

**自研**（借鉴 Multica 的 6 表模型 + Paperclip 的 goal ancestry）

**自研理由**：
- Agent 归属模型（per-user 专属）是本产品核心差异化，现有方案都是共享池
- 需求和 Multica 不同：每个 agent 绑定员工 + 有代表权边界 + 有审核角色
- 借鉴成熟项目的数据模型设计（Multica 的 skill/agent_skill 表结构）

---

## R3：Skill 系统

关键词：`skill management system ai agent`

### 推荐

**自研**（借鉴 Multica 的 `skill` + `skill_file` + `agent_skill` 三表模型 + `AgentSkills` 格式）

**自研理由**：
- Anthropic Agent Skills 格式（frontmatter + markdown body）已是社区事实标准，直接采用
- 存储和绑定逻辑照抄 Multica 的成熟方案（6 表，JSONB 快照）
- 冲突解决层（personal > company > public）是本产品逻辑，无现成方案

---

## R4：任务系统

关键词：`task management system goal hierarchy`

### 推荐

**自研**（借鉴 Paperclip 的 goal ancestry + task atomicity + heartbeat）

**自研理由**：
- 需要和本产品的 HITL 点、A2A 消息、SOP 节点深度绑定
- Paperclip 的设计哲学（原子 checkout + 预算 + 血缘）直接借鉴即可
- 业务逻辑独特，无通用库能直接 fit

---

## R5：HITL 审批引擎

关键词：`human-in-the-loop approval workflow react`

### 候选方案

| 名称 | 说明 |
|---|---|
| **Vercel AI SDK v6** | 原生支持 human-in-the-loop tool approval（ToolLoopAgent + HITL 语义） |
| CopilotKit | 有 HITL 组件但偏前端 |

### 推荐

**复用 Vercel AI SDK v6 的 HITL 原语** + 自建业务层的审批状态机

**理由**：
- AI SDK v6 原生有 HITL 工具审批：agent 调用工具前可要求用户审批
- 直接映射到"提交审核"、"A2A 发送"这些 HITL 点
- 自建层负责业务状态机（12 个审批点的通用接口）

---

## R6：A2A 通信协议 ⭐

关键词：`agent to agent communication protocol`（用户点名扫描）

### 候选方案

| 名称 | Stars | 最近 commit | License | 热度 | 适配度 | 集成成本 | 链接 |
|---|---|---|---|---|---|---|---|
| **Google A2A Protocol v1.2** | Linux Foundation | 2026-03 v1.2 | Apache-2.0 | 🔥🔥 | 5/5 | medium | [a2aproject/A2A](https://github.com/a2aproject/A2A) |
| MCP (Model Context Protocol) | 40K+ | 2026-04 活跃 | MIT | 🔥 | 2/5 | medium | anthropic/mcp |
| LangGraph multi-agent | 15K+ | 2026-04 | MIT | — | 3/5 | high | langchain-ai/langgraph |
| AutoGen GroupChat | 35K+ | 2026-04 | MIT | — | 3/5 | high | microsoft/autogen |

### 推荐

**优先选用**：**Google A2A Protocol v1.2** —— 2026 年 3 月升级到 v1.2，由 Linux Foundation 下属的 Agentic AI Foundation 治理，150+ 组织生产部署，Native 支持 Google ADK / LangGraph / CrewAI / LlamaIndex / Semantic Kernel / AutoGen。

**核心特性**：
- HTTP + JSON-RPC 2.0
- 签名 agent card（域名级加密验证）
- gRPC 支持
- 官方 Python 和 TypeScript SDK 维护

**集成方式**：
- 本产品的 agent 对外暴露 A2A 兼容端点
- 内部扩展 A2A 消息 schema 加上"代表权边界"字段（authority_scope）和"审批状态"字段（sender_approval_status）
- 死循环检测作为 middleware 层在 A2A 之上叠加

**为什么不完全自研**：
- 2026 已是事实标准，自研会被生态淘汰
- 未来要和外部 agent 互操作（甲方/乙方 agent 通信）必须兼容 A2A
- 基础协议复用，业务扩展自研，最优解

---

## R7：审核链引擎

关键词：`review approval chain pipeline`

### 推荐

**自研**

**自研理由**：
- 业务逻辑独特：agent 给建议 + 员工决定 + 轮次限制 + 升级路径
- 和 R5 HITL、R8 SOP 深度耦合
- 所有现成 workflow 引擎都需要大改才能支持"AI 建议 + 人决定"的双层结构

---

## R8：SOP/工作流引擎

关键词：`durable workflow DAG nextjs TypeScript`

### 候选方案

| 名称 | Stars | 最近 commit | License | 热度 | 适配度 | 集成成本 | 链接 |
|---|---|---|---|---|---|---|---|
| **Inngest** | 7K+ | 2026-04 活跃 | Apache-2.0 | 🔥 | 5/5 | low | inngest.com |
| Trigger.dev v3 | 12K+ | 2026-04 活跃 | Apache-2.0 | 🔥 | 4/5 | low | trigger.dev |
| Temporal | 13K+ | 活跃 | MIT | — | 4/5 | high | temporal.io |
| Hatchet | 6K+ | 2026-04 活跃 | MIT | — | 4/5 | medium | hatchet.run |

### 推荐

**优先选用**：**Inngest** —— 事件驱动 step function 模型，serverless 友好，TS-first，长任务可以 sleep for days between steps，和 Next.js 的 server actions 天然契合。

**理由**：
- DAG + 失败重试 + 跨步骤状态持久化
- Step function 模型直接支持 review_gate/approval_gate（step.waitForEvent）
- 部署简单：Inngest Cloud 或自托管 Inngest Dev Server
- 不需要 Temporal 级别的企业复杂度

---

## R9：知识库 + RAG

关键词：`rag vector search pgvector nextjs`

### 候选方案

| 名称 | 说明 |
|---|---|
| **pgvector + Vercel AI SDK** | 和 AI SDK v6 的 embedModel API 天然集成，Supabase/Neon 都原生支持 |
| Qdrant | 更强大但独立部署 |
| Pinecone | SaaS，收费 |

### 推荐

**优先选用**：**PostgreSQL + pgvector + Vercel AI SDK 的 embedMany**

**理由**：
- 单一数据库：关系 + JSONB + 向量一体
- MVP 规模完全够用（百万级 embedding）
- 扩容期可平滑迁移到 Qdrant

---

## R10：审计日志

### 推荐

**自研**：PostgreSQL append-only 表 + 每日快照归档到 S3（V0.4）

---

## R11：LLM 接入层

### 候选方案

| 名称 | 说明 |
|---|---|
| **Vercel AI Gateway + AI SDK v6** | 默认选择，多 provider 字符串路由（`anthropic/claude-sonnet-4.6`），内置 metering |
| OpenRouter | 替代方案，非 Vercel 生态 |
| Portkey | SaaS |

### 推荐

**优先选用**：**Vercel AI Gateway + AI SDK v6**

**理由**：
- ToolLoopAgent 直接支持 agentic loop
- 模型字符串路由（无需锁定特定 provider）
- 内置 token 计量 + failover
- Next.js 生态原生

---

## R12：Per-user Agent 记忆

关键词：`ai agent memory per-user personalization`

### 候选方案

| 名称 | Stars | 最近 commit | License | 热度 | 适配度 | 集成成本 | 链接 |
|---|---|---|---|---|---|---|---|
| **mem0** | 28K+ | 2026-04 | Apache-2.0 | 🔥 | 5/5 | low | [mem0ai/mem0](https://github.com/mem0ai/mem0) |
| Zep | 3K+ | 2026-04 | Apache-2.0 | — | 4/5 | medium | zep.ai |
| Letta (MemGPT) | 17K+ | 2026-04 | Apache-2.0 | — | 3/5 | medium | letta.ai |

### 推荐

**优先选用**：**mem0** —— 原生支持 user/session/agent 三级 scope，一个 agent 可以为不同用户保持独立 context 无交叉。完美匹配本产品"Agent 专属员工"的隔离需求。

**MVP 策略**：
- 先用 mem0 的 `user_id` scope（Employee ID）做个人记忆
- 存储后端用 pgvector，避免多一层外部依赖

---

## R13：成本预算

### 推荐

**复用 Vercel AI Gateway 的内置 metering** + **自建预算规则引擎**

**理由**：AI Gateway 天然记录每次调用的 token/cost，自建层只需在 middleware 读取并应用预算规则。

---

## R14：组织架构可视化 ⭐

关键词：`react flow organizational chart tree`（用户点名扫描）

### 候选方案

| 名称 | Stars | 最近 commit | License | 热度 | 适配度 | 集成成本 | 链接 |
|---|---|---|---|---|---|---|---|
| **@xyflow/react (React Flow)** | 30K+ | 2026-04 活跃 | MIT | 🔥🔥 | 5/5 | low | [xyflow/xyflow](https://github.com/xyflow/xyflow) |
| react-d3-tree | 3K+ | 活跃 | MIT | — | 3/5 | low | bkrem/react-d3-tree |
| @visx | 19K+ | 活跃 | MIT | — | 3/5 | medium | airbnb/visx |
| Mermaid | 73K+ | 活跃 | MIT | — | 2/5 | low | mermaid-js |

### 推荐

**优先选用**：**@xyflow/react (React Flow)** —— Node-based UI 的事实标准，Dagre 布局支持层级图，拖拽、缩放、自定义节点、小地图、社区最大。

**用途一库多用**：
- R14 组织架构图（Dagre 纵向布局）
- R17 工作流编辑器（n8n 风格节点编辑）
- R16 任务流可视化（节点动画表现任务流转）

**核心价值**：一个库覆盖产品最重要的 3 个可视化页面，节省大量工程成本。

---

## R15：对话 UI 组件

关键词：`react chat streaming claude code style`

### 候选方案

| 名称 | Stars | 最近 commit | License | 热度 | 适配度 | 集成成本 | 链接 |
|---|---|---|---|---|---|---|---|
| **@assistant-ui/react** | 4K+ | 2026-04 活跃 | MIT | 🔥 | 5/5 | low | [assistant-ui/assistant-ui](https://github.com/assistant-ui/assistant-ui) |
| **shadcn/ui AI elements** | - | 2026-04 | MIT | 🔥 | 5/5 | low | shadcn.io/ai |
| Agent Elements | - | 2026-04 | MIT | — | 4/5 | low | agent-elements.21st.dev |
| CopilotKit | 17K+ | 活跃 | MIT | — | 3/5 | medium | copilotkit.ai |

### 推荐

**优先选用**：**shadcn/ui AI elements + @assistant-ui/react 组合**
- shadcn/ui AI：25+ 专为对话式 AI 的组件，和本产品整体 shadcn 基础设施一致
- assistant-ui：Thread/Composer/Message 原语，Vercel AI SDK 深度集成，流式出色

**理由**：
- shadcn 生态一致性（和整个前端栈同源）
- AI SDK v6 原生支持，无需胶水代码
- "Claude Code style" 参考：agent-elements 是这种视觉语言的最佳实现

---

## R16：任务流可视化

### 推荐

**复用 React Flow + shadcn Dashboard 组件**（已在 R14/R17 覆盖）

---

## R17：工作流编辑器

### 推荐

**复用 @xyflow/react**（同 R14）

**理由**：同一套图引擎做组织图和 SOP 编辑器，节点类型用 React 自定义区分。这正是 React Flow 的核心用例。

---

## R18：实时通信

关键词：`websocket realtime nextjs 16`

### 候选方案

| 名称 | 说明 |
|---|---|
| **Supabase Realtime** | Broadcast + Presence + Postgres Changes，WebSocket，Row-level security 集成 |
| PartyKit | Cloudflare 原生，Durable Object |
| LiveBlocks | SaaS，collaboration 场景 |
| Server-Sent Events (SSE) | Next.js route handler 原生支持 |

### 推荐

**MVP**：**Server-Sent Events (SSE)** + 定期 poll fallback
**V0.2 切换**：**Supabase Realtime**（如果用 Supabase 做数据库）

**理由**：
- MVP 规模下 SSE 足够，部署简单
- 切换成本低，SSE 接口可被 Realtime 平替

---

## R19：认证与会话

**同 R1**：**Better Auth**（一并解决）

---

## 复用决策汇总表

| R | 能力 | 决策 | 选用方案 | 版本/日期 |
|---|---|---|---|---|
| R1 | 身份/组织 | 复用 | Better Auth | 最新稳定版（2026-04 活跃） |
| R2 | Agent 生命周期 | 自研 | 借鉴 Multica + Paperclip 模型 | — |
| R3 | Skill 系统 | 自研 | 借鉴 Multica 6 表 | — |
| R4 | 任务系统 | 自研 | 借鉴 Paperclip goal ancestry | — |
| R5 | HITL 审批 | 部分复用 | Vercel AI SDK v6 HITL + 自建状态机 | AI SDK v6 |
| R6 | A2A 协议 | **复用** | Google A2A Protocol | v1.2 (2026-03) |
| R7 | 审核链 | 自研 | 与 R5 R8 耦合 | — |
| R8 | SOP 工作流 | 复用 | Inngest | 最新版 |
| R9 | RAG | 复用 | pgvector + AI SDK embedMany | PG 17 + pgvector 0.8+ |
| R10 | 审计日志 | 自研 | PG append-only | — |
| R11 | LLM 接入 | 复用 | Vercel AI Gateway + AI SDK | v6 |
| R12 | Per-user 记忆 | 复用 | mem0 | 最新版 |
| R13 | 成本预算 | 复用 | AI Gateway metering + 自建规则 | — |
| R14 | 组织图 | **复用** | @xyflow/react | 最新稳定 |
| R15 | 对话 UI | 复用 | shadcn/ui AI + assistant-ui | 最新版 |
| R16 | 任务流图 | 复用 | React Flow（同 R14） | — |
| R17 | 工作流编辑器 | 复用 | React Flow（同 R14） | — |
| R18 | 实时通信 | 自建（MVP） / 复用（V0.2） | SSE → Supabase Realtime | — |
| R19 | 认证会话 | 复用 | Better Auth（同 R1） | — |

### 统计

- 复用：14 条（R1, R5, R6, R8, R9, R11, R12, R13, R14, R15, R16, R17, R18-V0.2, R19）
- 自研：5 条（R2, R3, R4, R7, R10）
- **复用率 74%**，符合"默认立场优先复用"的要求

---

## 技术鲜度验证（WebSearch 2026-04-24）

| 依赖 | 选用版本 | 最新稳定版 | 查证日期 | 选型理由 |
|---|---|---|---|---|
| Next.js | 16 (App Router) | 16.x | 2026-04-24 | Vercel 官方推荐、生态成熟 |
| React | 19 | 19.x | 2026-04-24 | Next.js 16 配套 |
| TypeScript | 5.x | 5.x | 2026-04-24 | 稳定 |
| Tailwind CSS | v4 | v4 | 2026-04-24 | shadcn 生态默认 |
| shadcn/ui | 最新 | 最新 | 2026-04-24 | 事实标准 |
| Better Auth | 最新 | 最新（2026-04 活跃） | 2026-04-24 | 2026 新项目默认 |
| @xyflow/react | 12+ | 最新稳定 | 2026-04-24 | React Flow 12 稳定分支 |
| Vercel AI SDK | v6 | v6 | 2026-04-24 | 含 ToolLoopAgent + HITL |
| Inngest | 最新 | 最新 | 2026-04-24 | TS-first 默认 |
| mem0 | 最新 | 最新 | 2026-04-24 | 2026 per-user 记忆默认 |
| Google A2A Protocol | v1.2 | v1.2 (2026-03) | 2026-04-24 | Linux Foundation 标准 |
| PostgreSQL | 17 | 17.x | 2026-04-24 | LTS |
| pgvector | 0.8+ | 0.8+ | 2026-04-24 | Neon/Supabase 支持 |
| Drizzle ORM | 最新 | 最新 | 2026-04-24 | TS-first ORM 主流 |

---

**OSS Scan 完成。**
