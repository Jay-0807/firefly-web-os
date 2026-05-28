# Architecture — Vision (target state, NOT current)

> **This document describes the intended end-state.** The current actual
> implementation differs significantly — see [current.md](current.md)
> for what's really built and [../audit-staging-2026-04-27/architecture.md](../audit-staging-2026-04-27/architecture.md)
> for a side-by-side gap analysis. Do not assume any module described here
> exists in source code unless verified against the current snapshot.

## Original architecture diagram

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
│  基础设施 / 安全 / 权限                                                   │
│  Next.js 16 + React 19 + Tailwind v4   |   Better Auth (RBAC + multi-org)│
│  Vercel Fluid Compute + Neon Postgres + Inngest Cloud                    │
└──────────────────────────────────────────────────────────────────────────┘
```

## Status (as of 2026-04-28)

| Layer / module | Vision | Implemented? |
|---|---|---|
| 4 viz modules same engine | shadcn AI elements + @xyflow | Partial — 3 different engines |
| Agent runtime | AI SDK v6 ToolLoopAgent | Partial — direct streamText |
| A2A inter-agent | Google A2A v1.2 JSON-RPC + signed cards | No — REST + plain DB |
| HITL engine | AI SDK v6 HITL primitives + 12-point state machine | No — scattered checks |
| Per-user memory | mem0 user/sess/agent scope | No — package installed, no usage |
| RAG knowledge | pgvector + 3-tier ns + retrieval counts | Partial — embeddings only |
| Image→struct OCR | Claude Sonnet Vision | Stubbed |
| Workflow orchestration | Inngest + DAG | Yes (3 functions, no retry config) |
| Self-improving skills | Anthropic Skills + 3-tier override | Partial — override chain done, feedback loop NO |
| LLM router | Vercel AI Gateway multi-provider + metering + failover | No — single constant |
| PostgreSQL + pgvector | + Drizzle ORM | Yes (but most tables miss indexes) |
| Audit log | Append-only | Yes |
| Better Auth + RBAC | Multi-org | Yes |

## Migrating from current → vision

Done piecewise as audit findings ship. Each gap above maps to one or more
follow-up tasks in [`../audit-staging-2026-04-27/00-summary.md`](../audit-staging-2026-04-27/00-summary.md) "Long-term tracking".
