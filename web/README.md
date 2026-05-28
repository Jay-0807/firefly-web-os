# Firefly · 萤火虫 — Web Application

> **品牌**：Firefly（萤火虫）。**内部代号**：E-Commerce-MultiHuman-MultiAgent-OS（设计文档与代码标识符沿用此名以保持可追溯性；用户可见的 UI 已切换为品牌名 — 见 i18n `appName`）。

---

# E-Commerce-MultiHuman-MultiAgent-OS — Web Application

The implementation of the [Multi-Human Multi-Agent Organizational Collaboration Platform](../docs/product/PRD.md).

> Every employee gets an AI representative. The representatives collaborate so humans don't have to.

## What's inside this folder

This is the Next.js 16 web app that implements **M0 – M3** of the plan in [docs/plans](../docs/plans):

- **Landing, Login, Signup** with Better Auth
- **Organization import** from natural language, pasted docs, or image URLs (Vercel AI SDK v6 + Claude Sonnet 4.6 via AI Gateway)
- **Organization chart** (React Flow + Dagre) with draft-agent activation flow
- **My Agent workbench** — 3-column layout (conversation / artifacts / tasks + inbox) with streaming chat via AI SDK v6 `useChat`
- **Dashboard** — live stats via Server-Sent Events
- **HITL-complete task API**: submit (point 2), review approve/reject (point 3), auto-escalate after 3 rejections (point 7)
- **HITL-complete A2A API**: sender approval (point 4), receiver accept/reject (point 5), draft cancel
- **Google A2A Protocol v1.2 well-known agent-card endpoint**
- **All Claude brand colors** wired into Tailwind v4 `@theme` tokens

## Prerequisites

- Node 20+ (Node 24 recommended, matches Vercel Fluid Compute default)
- pnpm 9+
- Postgres 17 with pgvector (Neon recommended)
- Vercel AI Gateway API key (`AI_GATEWAY_API_KEY`)

## Setup

```bash
pnpm install
cp .env.example .env
# fill in DATABASE_URL, BETTER_AUTH_SECRET, AI_GATEWAY_API_KEY

pnpm db:generate
pnpm db:migrate
pnpm db:seed   # optional: creates "Acme Inc (Demo)" org + 7 employees with draft agents

pnpm dev
```

Visit http://localhost:3000.

## Production deploy

```bash
# Vercel (primary)
vercel deploy

# Inngest functions register automatically on first request to /api/inngest (added in M4.2)
```

## Architecture

See [../docs/plans/2026-04-24-e-commerce-mhma-os-index.md](../docs/plans/2026-04-24-e-commerce-mhma-os-index.md) for the full documentation map.

Key decisions:
- Agent-per-employee (1:1) with **representation boundary** stored in JSONB
- Agent-to-Agent over **Google A2A Protocol v1.2** (Linux Foundation standard)
- Human-in-the-Loop on every cross-employee commitment (12 checkpoints)
- React Flow for org chart + workflow editor (same library, different node types)
- Vercel AI SDK v6 `ToolLoopAgent` + AI Gateway for multi-provider LLM routing

## What's next

- **M4**: AI Review engine (Inngest function for review suggestions)
- **M5**: Agent-to-Agent full stack with deadlock detection (HITL point 6)
- **M6**: Live task flow DAG on Dashboard
- **M7**: SOP editor

## License

Apache 2.0 (pending formal decision).
