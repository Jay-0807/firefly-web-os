# 🔥 Firefly · 萤火虫

> [English](README.md) | **中文**

> **每位员工都拥有一位 AI 代表，代表之间互相协作，让人不必亲自沟通。**

Firefly 是面向 20-200 人外贸和国内电商组织的协同 AI 操作系统。它给公司里的每一个员工配一个专属 AI agent，agent 之间通过 Google A2A 协议横向通信，每个跨人决策都有人类审批闭环（HITL）——AI 提议，人决定。

> **内部代号**：E-Commerce-MultiHuman-MultiAgent-OS（设计文档与代码标识符沿用此名以保持可追溯性）

---

## 🧭 这是什么

不是又一个 1-agent-per-person 的工具（如 Cursor），也不是替代人的 0-human-company（如 Paperclip），而是直接**降低组织内部的协作成本**——

| 协作成本 | Firefly 的作用 |
|---|---|
| **信息传导**：开会、拉群、反复解释 | Agent 自动翻译、摘要、上下文继承 |
| **对齐成本**：跨部门会议、邮件 | A2A 协议结构化对齐，死循环自动升级到人 |
| **监督成本**：日报周报手工录入 | 对话即 ERP 数据层，自动沉淀 |

---

## ✨ 8 个核心页面

| 页面 | 路径 | 作用 |
|---|---|---|
| 🤖 我的 Agent | `/my-agent` | 与自己 agent 对话 + 与同事 agent 只读对话（双 tab）|
| 📊 仪表盘 | `/dashboard` | 全公司任务流 + KPI + Sparkline 趋势 |
| 🌐 组织架构 | `/organization` | 可视化组织树（@xyflow/react），节点 CRUD + 自动分配技能 + 初始化提示词 |
| ⚡ 工作流 | `/workflows` | DAG SOP 编辑器，AI 智能生成 + 团队讨论模式（CEO + manager 实时开会）|
| 📬 A2A 消息 | `/messages` | 跨员工 agent 通信中心（7 种消息类型 + HITL 双向审批）|
| ✨ 技能 | `/skills` | 公司级技能库（含 35 条预置 baseline）+ Override 链 + 版本回滚 |
| 📚 知识库 | `/knowledge` | 三层命名空间 + RAG + 嵌入向量 |
| ⚙️ 设置 | `/settings` | 我的账户 + 组织 + 成员 + 部门 + 项目 |

---

## 🎯 5 个 Demo Story（端到端可演示）

1. **组织一键生成** — 上传组织图截图 → AI 解析 → 管理员激活 → 全组织上线
2. **CEO 任务扩散** — CEO 下战略指令 → 自动拆解到各部门 → 员工收到通知
3. **HITL 审批闭环** — 员工完成 → 提交 → 上级 agent 给建议 → 上级员工批准
4. **A2A 横向协作** — Alice 的 agent 找 Bob 的 agent 要数据 → 双向 HITL 批准 → 信息回流
5. **死循环保护** — 两个 agent 争 3 轮无收敛 → 系统暂停 + 召唤双方员工决策

---

## 🏗️ 架构（4 层）

```
应用层（4 个核心可视化模块，全部由同一图引擎驱动）
  Agent 工作台 ╲  Dashboard 任务流 ╲  组织架构图 ╲  SOP 工作流编辑器
  shadcn/ui + @assistant-ui/react  |  @xyflow/react

         ▼

Agent Runtime 层
  Vercel AI SDK v6 ToolLoopAgent ─ HITL Tool Approval ─ Tools ─ Streaming

         ▼

A2A 协议层（Google A2A Protocol v1.2）
  inform / sync / request / commit / handoff / escalate / block
  Sender 审批 + Receiver 处理 + 死循环检测

         ▼

基础设施
  Next.js 16 (App Router) + Drizzle ORM + Postgres (Neon) + pgvector
  Better Auth + Inngest (durable workflows) + Vercel AI Gateway
```

完整架构详见 [`docs/architecture/`](docs/architecture/)。

---

## 🛠 技术栈

- **前端**：Next.js 16 + React 19 + Tailwind CSS v4 + shadcn/ui
- **图引擎**：[@xyflow/react](https://reactflow.dev) v12 (组织树 / SOP DAG / 任务流)
- **对话 UI**：Vercel AI SDK v6 + assistant-ui + shiki（代码高亮）
- **后端**：Next.js Route Handlers + SSE
- **数据库**：PostgreSQL 17 (Neon) + Drizzle ORM + pgvector
- **认证**：Better Auth（含 OAuth + 自助密码修改 + 删除账户）
- **AI 路由**：Vercel AI Gateway (Anthropic / Google / OpenAI)
- **工作流**：Inngest（task-review / theater-meeting）
- **多语言**：English / 中文 / Bahasa Melayu（next-intl，默认英文 + 浏览器语言自动识别）
- **Demo 子模块**：Firefly Theater（Phaser 3 + 像素风 isometric 办公室，10 角色 + 8 房间）

---

## 🚀 本地运行

### 1. 准备环境

```powershell
# 需要 Node 24+ 和 pnpm
node --version   # >= v24
pnpm --version
```

### 2. 配置环境变量

复制模板并填入你自己的密钥：

```powershell
cd web
cp .env.example .env
# 用编辑器打开 .env，填入：
#   DATABASE_URL（Neon Postgres 免费版即可，记得 CREATE EXTENSION vector）
#   BETTER_AUTH_SECRET（用 node -e "console.log(require('crypto').randomBytes(32).toString('base64'))" 生成）
#   AI_GATEWAY_API_KEY（https://vercel.com/dashboard/ai/gateway）
```

### 3. 安装 + 数据库迁移

```powershell
pnpm install
pnpm drizzle-kit migrate    # 应用 schema 到 DB
```

### 4. 启动

```powershell
pnpm dev
# 打开 http://localhost:3000
```

第一个注册的账号将成为组织 owner（CEO）。

---

## 📁 仓库结构

```
firefly/
├── web/                        # Next.js 主应用
│   ├── app/                    # App Router 路由（8 页面 + 60+ API endpoint）
│   ├── components/             # 主要 UI 组件（含 organization / workflows / my-agent / messages / theater）
│   ├── lib/
│   │   ├── ai/                 # Agent runtime + tools + skill matcher + prompt generator
│   │   ├── db/schema/          # Drizzle schema (orgs / agents / tasks / a2a / sop / knowledge / theater)
│   │   ├── inngest/            # Durable workflows
│   │   └── stores/             # Zustand stores (org-draft 等)
│   ├── drizzle/                # SQL migrations
│   └── i18n/messages/          # en.json + zh.json + ms.json（English / 中文 / Bahasa Melayu）
├── docs/                       # 文档归档（按主题分子目录）
│   ├── product/                # PRD
│   ├── delivery/               # 历史交付报告
│   ├── design/                 # 设计系统（视觉真值标准）
│   ├── architecture/           # 当前 / 目标架构 + 入口 README
│   ├── plans/                  # 完整设计文档（ideation / design / ui / api / plan / rules）
│   ├── critique/               # 批判报告（每页 1 份）
│   ├── pipeline/               # AutoDev 流水线状态
│   ├── pitch/                  # 投资人 pitch 草稿
│   └── references/             # 参考仓库等
└── assets/                     # 第三方资源（Modern Interiors tileset 等）
```

---

## 🔥 核心创新

1. **Owner-is-CEO 不变量**：服务端强制保证签到的操作者一定以 owner 身份出现在 employees 表里。LLM 解析的组织图常常不包含"正在打字的 CEO"自己，但服务端会自动注入兜底。

2. **AI 智能 SOP 生成 + 团队讨论**：用户输入"客户投诉处理流程"等模糊需求 → 选择团队讨论模式 → CEO + 中层 manager 的 agent 真实开会 2-3 轮 → 自动汇总成 DAG → 像 n8n 一样可视化编辑。

3. **三层对话语义清晰分层**：
   - 我 ↔ 我的 agent（可写）
   - 我 ↔ 其他员工 agent（**只读**，类比"打电话问同事"）
   - 我的 agent ↔ 其他 agent（A2A，HITL 双向审批）

4. **零字符串匹配的语义技能分配**：LLM 一次调用根据员工岗位语义匹配 skills，不是字符串匹配——"VP Sales" ≡ "销售总监" ≡ "Sales Director" 都识别为同一概念。

5. **死循环检测**：同一会话 thread 6 条消息无收敛 → 系统暂停 + 召唤双方员工决策（W8）。

6. **Agent mesh 真实运行时**：Receiver Accept 时 fire-and-forget 触发 receiver agent 的非交互式 chat（generateText + stepCountIs(4)），让 agent 之间真"说话"，不只是邮件存储。

---

## 📜 许可证

Firefly 源代码采用 [MIT License](LICENSE) 开源 —— © 2026 Firefly。

第三方资源与依赖保留各自的许可证：

- 像素素材包：Modern Interiors v2.2 (Limezu) — 见 `assets/theater-tileset/Modern tiles_Free/LICENSE.txt`
- 字体：Inter / Lora / JetBrains Mono（Google Fonts，OFL 1.1）
- 图标：Lucide Icons (ISC)
- AI 模型：Anthropic Claude / Google Gemini（通过 Vercel AI Gateway）

---

## 🏷️ Tags

`#multi-agent` `#A2A-protocol` `#HITL` `#Next.js` `#AI-SDK-v6` `#@xyflow/react` `#enterprise-AI` `#agent-mesh`
