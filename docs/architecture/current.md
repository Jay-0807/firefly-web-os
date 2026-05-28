# Architecture — Current (2026-04-28)

> Current implementation snapshot. For the originally-intended target state,
> see [vision.md](vision.md). For the rationale
> behind the gap, see [../audit-staging-2026-04-27/architecture.md](../audit-staging-2026-04-27/architecture.md) §
> "Diagrams mismatch".

## What's actually built

```
┌──────────────────────────────────────────────────────────────────────────┐
│  Application layer (4 visualization modules, ≠ same engine)              │
│  • /my-agent       — useChat-driven workbench (AI SDK v6)                │
│  • /dashboard      — custom task-flow-graph (NOT @xyflow)                │
│  • /organization   — @xyflow/react + dagre layout                        │
│  • /workflows      — @xyflow/react SOP editor                            │
│  • /theater        — Phaser 4 scene (separate engine)                    │
└──────────────────────────────────────────────────────────────────────────┘
                                  ▼
┌──────────────────────────────────────────────────────────────────────────┐
│  Agent Runtime                                                            │
│  • streamText({ tools, stopWhen: stepCountIs(N) })  — direct AI SDK       │
│  • buildAgentTools / buildReadOnlyAgentTools  — physical tool isolation   │
│  • app/api/agents/[id]/chat (writeable) + /chat-readonly (cross-agent)    │
└──────────────────────────────────────────────────────────────────────────┘
                                  ▼
┌──────────────────────────────────────────────────────────────────────────┐
│  Protocol & intelligence                                                  │
│  ┌──────────────────────────┐  ┌──────────────────────────────────────┐  │
│  │ Inter-agent messages     │  │ HITL (decentralized — no state mach.)│  │
│  │ a2a_messages table       │  │ • Per-route checks                   │  │
│  │ REST: /api/a2a/...       │  │ • lib/a2a/deadlock.ts                │  │
│  │ NOT JSON-RPC, NOT signed │  │ • apiError code table (17 codes)     │  │
│  └──────────────────────────┘  └──────────────────────────────────────┘  │
│  ┌──────────────────────────┐  ┌──────────────────────────────────────┐  │
│  │ Knowledge / RAG          │  │ Workflow                             │  │
│  │ • lib/ai/embeddings.ts   │  │ • Inngest functions:                 │  │
│  │ • knowledge_documents    │  │   task-review, theater-meeting,      │  │
│  │ • pgvector column        │  │   theater-overload                   │  │
│  │ (3-tier ns / counts: NO) │  │ • SOP DAG validation                 │  │
│  └──────────────────────────┘  └──────────────────────────────────────┘  │
│  ┌──────────────────────────┐  ┌──────────────────────────────────────┐  │
│  │ LLM gateway              │  │ Skills                               │  │
│  │ lib/ai/gateway.ts:       │  │ • skills + skill_versions tables     │  │
│  │ const aiModel = …        │  │ • personal/company/public override   │  │
│  │ (single model, no router)│  │   chain implemented in /api/skills   │  │
│  └──────────────────────────┘  └──────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────────┘
                                  ▼
┌──────────────────────────────────────────────────────────────────────────┐
│  Data                                                                     │
│  • Postgres (Neon serverless) + pgvector for knowledge embeddings only    │
│  • Drizzle ORM — schemas in lib/db/schema/{org,agent,task,a2a,workflow,  │
│    knowledge,theater,audit}                                               │
│  • audit_log append-only, indexed                                         │
│  • OTHER tables currently lack secondary indexes (see audit P0-1)         │
└──────────────────────────────────────────────────────────────────────────┘
                                  ▼
┌──────────────────────────────────────────────────────────────────────────┐
│  Infra / security                                                         │
│  Next.js 16 + React 19 + Tailwind v4 (no @assistant-ui/react)             │
│  Better Auth (cookie sessions, GitHub/Google SSO, RBAC roles)             │
│  Vercel + Neon + Inngest Cloud (single-region; events bus is in-memory)   │
└──────────────────────────────────────────────────────────────────────────┘
```

## What the vision document promised but isn't implemented

| Claim in vision | Actual state |
|---|---|
| "All 4 viz modules driven by the same graph engine" | 3 different engines (xyflow / custom / Phaser) |
| "Vercel AI SDK v6 ToolLoopAgent" | Direct `streamText` — no class abstraction |
| "Google A2A v1.2 JSON-RPC + signed agent card" | REST + plain DB inserts, no signing, no JSON-RPC envelope. `@a2a-js/sdk` listed in package.json but never imported. |
| "HITL 12-point state machine" | No central state machine; HITL gates scattered across routes + apiError codes |
| "Per-user memory mem0 user/sess/agent scope" | `mem0ai` listed in package.json, never imported |
| "RAG 3-tier namespace + retrieval counts" | Single embedding pipeline, no namespace separation, no per-query counter |
| "Vercel AI Gateway: multi-provider routing + token metering + failover" | Single `DEFAULT_AGENT_MODEL` constant; no router, no failover, no metering |
| "@assistant-ui/react" | Not in package.json |

## Dependencies removed in v0.1 (2026-05-15)

The following four were listed but never imported. After Step D F4 they were removed
from package.json to avoid future-contributor confusion:

- `mem0ai`
- `@a2a-js/sdk`
- `@tanstack/react-query`
- `@pixellab-code/pixellab`

For re-introduction strategy, see [README.md](README.md) § "v0.1 依赖范围声明".

## Where to look for what

| You want to … | Read |
|---|---|
| understand the data model | `web/lib/db/schema/*.ts` |
| trace an API request | `web/app/api/*/route.ts` |
| see a tool definition | `web/lib/ai/tools.ts` |
| follow a streamed agent reply | `app/api/agents/[id]/chat/route.ts` → `streamText` → `lib/ai/gateway.ts` |
| read the SOP DAG validator | `web/lib/sop/dag-validation.ts` |
| read the inter-agent messages | `web/lib/db/schema/a2a.ts` + `app/api/a2a/...` |
| check current i18n keys | `web/i18n/messages/{zh,en}.json` |
| read the deep audit report | [`../audit-staging-2026-04-27/00-summary.md`](../audit-staging-2026-04-27/00-summary.md) |
