# E-Commerce-MultiHuman-MultiAgent-OS — 文档索引（Phase 5.5）

> 地图式索引，供开发阶段的 subagent 按需加载

---

## 文档链

| 阶段 | 文件 | 核心内容 |
|---|---|---|
| 1 | [ideation.md](2026-04-24-e-commerce-mhma-os-ideation.md) | 产品定位、价值链、MVP 功能清单、失败模式 |
| 2 | [oss-scan.md](2026-04-24-e-commerce-mhma-os-oss-scan.md) | 19 个 R 能力的开源扫描 + 复用决策表 |
| 2 | [design.md](2026-04-24-e-commerce-mhma-os-design.md) | 架构、能力-组件映射、技术栈、数据模型、部署策略 |
| 3 | [ui.md](2026-04-24-e-commerce-mhma-os-ui.md) | 配色 tokens、8 页面线框图、组件规格、HITL 视觉 |
| 4 | [api.md](2026-04-24-e-commerce-mhma-os-api.md) | 所有 REST 端点、A2A 协议、SSE 事件格式 |
| 5 | [plan.md](2026-04-24-e-commerce-mhma-os-plan.md) | 9 个 milestone + 契约式验收 + GAN 自审 |

---

## 核心概念速查

| 概念 | 定义 | 文档位置 |
|---|---|---|
| **Employee** | 真实员工，稳定实体 | design §4.1 |
| **Agent** | 员工专属 AI 代表，1:1 绑定 | design §4.2 |
| **Skill** | 可复用能力定义（frontmatter + markdown） | design §4.3 |
| **Task** | 工作单元，带 goal ancestry | design §4.4 |
| **A2A Message** | Agent 间结构化消息（7 种类型） | design §4.5 |
| **SOP/Node** | 工作流图 DAG + 5 种节点 | design §4.6 |
| **HITL 点** | 12 个强制人类审批位置 | PRD §7 |
| **Representation Boundary** | Agent 代表员工的权限边界 | design §4.2 |

---

## 技术栈速查

| 层 | 选型 | 文档 |
|---|---|---|
| 前端 | Next.js 16 + React 19 + Tailwind v4 + shadcn/ui | design §3 |
| 图引擎 | @xyflow/react + Dagre | oss-scan R14 |
| 对话 UI | @assistant-ui/react + shadcn AI elements | oss-scan R15 |
| 后端 | Next.js API Routes + Drizzle ORM | design §3 |
| 数据库 | PostgreSQL 17 + pgvector (Neon) | design §3 |
| 认证 | Better Auth | oss-scan R1 |
| AI | Vercel AI SDK v6 + AI Gateway | oss-scan R11 |
| 工作流 | Inngest | oss-scan R8 |
| 记忆 | mem0 | oss-scan R12 |
| A2A | Google A2A Protocol v1.2 | oss-scan R6 |
| 实时 | SSE (MVP) | oss-scan R18 |

---

## 5 个 Demo Story（验收核心）

| # | 场景 | 对应 Milestone |
|---|---|---|
| D1 | 组织一键生成 | M2 |
| D2 | CEO 任务扩散 | M3 + M4 |
| D3 | HITL 审批闭环 | M4 |
| D4 | A2A 横向协作 | M5 |
| D5 | 死循环保护 | M5 |

---

## 9 个 Milestones

| # | 名称 | 核心产出 |
|---|---|---|
| M0 | 工程初始化 | Next.js 脚手架 + DB + Auth |
| M1 | 基础设施 | LLM gateway + SSE + Audit + RBAC |
| M2 | 组织 + Agent | Org import + 架构图 |
| M3 | Agent 工作台 | 对话 UI + 任务执行 |
| M4 | HITL 审批 | Submit + Review + Escalate |
| M5 | A2A 通信 | 内部 A2A + Google A2A v1.2 + 死循环 |
| M6 | Dashboard | KPI + Task flow + Red flags |
| M7 | SOP 编辑器 | 图形化工作流 |
| M8 | Settings | Members + Orgs 管理 |
| M9 | QA + 验证 | 红线扫描 + 构建验证 |

---

## 关键文件路径

### 前端

```
web/
├── app/
│   ├── (auth)/
│   │   └── login/page.tsx
│   ├── my-agent/page.tsx            # 页面 1
│   ├── dashboard/page.tsx           # 页面 2
│   ├── organization/
│   │   ├── page.tsx                 # 页面 3
│   │   └── import/page.tsx          # 组织导入
│   ├── workflows/page.tsx           # 页面 4
│   ├── skills/page.tsx              # 页面 6
│   ├── knowledge/page.tsx           # 页面 7
│   ├── settings/*                   # 页面 8
│   ├── tasks/[id]/page.tsx
│   ├── layout.tsx                   # App Shell
│   ├── globals.css                  # Tailwind v4 @theme
│   └── api/                         # API routes
├── components/
│   ├── ui/                          # shadcn
│   ├── ai/                          # assistant-ui wrappers
│   ├── org-chart/                   # React Flow custom nodes
│   └── shared/
└── lib/
    ├── auth.ts
    ├── db/
    ├── ai/
    ├── inngest/
    ├── audit.ts
    ├── events/
    └── rbac.ts
```

---

## 跨文档引用规则

当 subagent 执行 Task N-X 时，按 task 章节在 plan.md 中对应的引用加载：

- Task 涉及 **数据模型** → 加载 `design.md §4` 对应表
- Task 涉及 **API** → 加载 `api.md` 对应章节
- Task 涉及 **UI 组件** → 加载 `ui.md` 对应页面 + §12 组件规格
- Task 涉及 **OSS 集成** → 加载 `oss-scan.md` 对应 R

---

## 阶段间契约（不能违反）

1. **Design 决定技术选型**：实现必须用 design.md 指定的库，不可替换（除非重走阶段 2）
2. **UI 决定视觉**：所有页面用 Claude 配色 tokens，不可另创
3. **API 决定接口**：端点 URL 和 schema 按 api.md，不可擅改
4. **Plan 决定顺序**：按 M0→M9 顺序执行，可并行子 task 但不可跨 milestone 跳跃

---

**Index 完成。**
