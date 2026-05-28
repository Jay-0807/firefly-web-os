# E-Commerce-MultiHuman-MultiAgent-OS — 编码规则（Phase 5.5）

> 开发阶段必须遵守的所有规则。任何违反都是 PR 级别的 blocker。

---

## 1. 质量红线（六条，不可违反）

### 1.1 禁止占位

- **禁止** `TODO` / `FIXME` / `HACK` / `XXX` 注释
- **禁止** 空函数体、`pass`、`return undefined`（除非函数本就是 `void`）
- **禁止** `throw new Error('not implemented')`
- **禁止** 注释掉的代码留在提交里

### 1.2 禁止 Mock

- **禁止** 用 mock/dummy/fake 数据替代真实调用
- 测试中的 mock 必须放在 `__tests__/` 或 `*.test.ts` 文件里
- Seed 数据是真实数据，不是 mock

### 1.3 禁止降阶

- 必须按 `design.md` 指定的技术方案实现
- 必须按 `api.md` 指定的端点 URL 和 schema 实现
- 必须按 `ui.md` 指定的配色和布局实现
- 如果发现某方案不可行，不能"先用简单的替代方案"——停下来 escalate 给用户

### 1.4 禁止过时版本

- 所有依赖安装时用 `pnpm add <pkg>@latest`
- 引用的 API 不能用已 deprecated 的签名
- 遇到不确定的 API 签名 → 用 WebSearch 查最新文档

### 1.5 开源优先

- 有合适开源方案时不自研
- `oss-scan.md` 里"推荐"的库必须使用
- 自研必须在 design.md 中有"自研理由"章节

### 1.6 UI 禁用 emoji 作为图标

- **严禁** 在 JSX text 节点或 template string 中写 emoji unicode
- 所有图标用 **Lucide Icons**（`lucide-react`）
- 白名单：i18n JSON 值、代码注释、UGC 内容渲染、Markdown 文档

---

## 2. TypeScript 严格规则

- `"strict": true` 全开
- **禁止** `any`（用 `unknown` + 类型守卫）
- **禁止** `@ts-ignore`（必须用 `@ts-expect-error` 并带解释注释）
- 所有 API 端点用 `zod` 校验输入

---

## 3. 文件组织

### 3.1 命名

- React 组件：PascalCase（`AgentAvatar.tsx`）
- 工具函数：kebab-case（`format-date.ts`）
- API routes：kebab-case URL，文件按 Next.js 规范
- Hook：camelCase 前缀 `use`（`useEventStream.ts`）

### 3.2 目录约定

- 组件按功能域分组（`components/org-chart/`，不按类型 `components/buttons/`）
- 业务逻辑放 `lib/`，不放 `components/`
- Server-only 代码显式标注 `import 'server-only'` 防泄漏

### 3.3 Barrel exports

- **不用** `index.ts` barrel（Next.js 16 推荐直接 import）

---

## 4. 数据库与 ORM

### 4.1 Drizzle schema

- 每张表独立文件，按 design §4 的领域分组
- 所有主键用 `uuid().defaultRandom()`
- 所有 `created_at`、`updated_at` 用 `timestamp().defaultNow()`
- **禁止** 在 schema 里写 `TODO`

### 4.2 查询

- **禁止** raw SQL（除非 drizzle 不支持）
- 多租户：所有查询强制带 `orgId = session.orgId` filter
- 分页：用 cursor-based（`id > cursor LIMIT limit`），不用 OFFSET

### 4.3 Migration

- 每次 schema 变更生成 migration：`pnpm drizzle-kit generate`
- Migration 文件纳入版本控制，不改历史 migration

---

## 5. API 设计

### 5.1 Route Handler 模板

```typescript
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';

const Body = z.object({ /* ... */ });

export async function POST(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) return NextResponse.json({ error: { code: 'UNAUTHENTICATED', message: 'Login required' } }, { status: 401 });

  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: { code: 'VALIDATION_FAILED', message: 'Invalid input', details: parsed.error.issues } }, { status: 400 });

  // Business logic
  const result = await db.transaction(async (tx) => { /* ... */ });

  // Audit
  await logAction({ actorType: 'human', actorId: session.user.id, action: '...', resource: '...', payload: result });

  return NextResponse.json({ data: result });
}
```

### 5.2 错误处理

- 永远返回统一错误格式 `{ error: { code, message, details? } }`
- 错误 code 必须来自 `api.md §15` 目录

### 5.3 SSE

- 用 Next.js `Response` + ReadableStream
- Keep-alive 每 30s 发一次注释 `:keepalive\n\n`
- 客户端断线时清理订阅

---

## 6. AI / Agent 代码

### 6.1 LLM 调用

- 全部通过 AI SDK v6：`generateText` / `streamText` / `generateObject`
- 模型用字符串 provider 格式：`'anthropic/claude-sonnet-4.6'`
- 通过 AI Gateway，不直调 provider SDK

### 6.2 Tool 定义

- 所有工具在 `lib/ai/tools.ts` 集中注册
- 每个工具带：`description` + `inputSchema` (zod) + `execute` + 可选 `requiresApproval`

### 6.3 HITL

- 需要 HITL 的工具用 `requiresApproval` 标注
- AI SDK v6 的 `toolApproval.beforeCall` 读取标注并返回 `pending_user_approval`
- 前端通过 tool-call 的 approval state 决定是否显示审批 UI

### 6.4 System Prompt

- 通过 `buildSystemPrompt(agent, employee, taskContext)` 函数组装
- **禁止** 在 prompt 里硬编码员工名（防泄漏）
- 必须包含：角色 + 代表权边界 + 可用工具列表 + 当前上下文

### 6.5 Memory

- 所有 agent 调用前从 mem0 拉 memory：`memory.search(employeeId, query)`
- 调用后存有价值信息：`memory.add(employeeId, content)`

---

## 7. UI / React

### 7.1 组件规则

- **Server Component by default**（Next 16 App Router）
- 需要交互时显式 `'use client'` 在文件顶部
- Props 必须有 TypeScript interface

### 7.2 样式

- 只用 Tailwind utilities + shadcn cn()
- **禁止** 写 inline `style={{}}` 除非是动态值（如 React Flow 节点位置）
- 使用 Claude 配色变量：`text-primary`、`bg-secondary`、`border-border`，**不写 hex**

### 7.3 图标

- 全部从 `lucide-react` import
- 大小用 Tailwind `size-4` / `size-5`（默认 20px）
- 描边样式 `strokeWidth={1.5}` 统一

### 7.4 表单

- 用 `react-hook-form` + zod resolver
- shadcn Form 组件包装

### 7.5 状态管理

- 服务端状态：`@tanstack/react-query`
- 客户端状态：`zustand`（仅当 React 本地 state 不够）
- URL 状态：`nuqs` 或 Next.js searchParams

---

## 8. 实时与事件

### 8.1 SSE 客户端

- 统一用 `useEventStream` hook
- 断线自动重连（EventSource 原生支持）
- 订阅 channels 在 hook 参数里声明

### 8.2 事件命名

- 格式：`<domain>.<action>`（e.g. `task.status_changed`、`a2a.message.received`）
- 新事件必须在 `api.md §10` 目录补充

---

## 9. Inngest

### 9.1 函数定义

- 放 `lib/inngest/functions/*.ts`
- 文件导出 named export，在 `lib/inngest/index.ts` 集中注册
- 每个 step 有描述性 name（成为 trace 节点名）

### 9.2 幂等

- 所有 step 必须幂等（用 step.run 的 ID 保证）
- **禁止** 直接调用外部 API 不包 step.run

---

## 10. 审计与安全

### 10.1 审计日志

- 所有写操作后调用 `logAction(...)`
- action 命名规则：`<domain>.<verb>`（e.g. `task.submit`、`agent.activate`）

### 10.2 权限

- 每个 API 路由必须调 `withAuth([roles])` 或等价检查
- 资源查询强制带 `orgId`

### 10.3 敏感信息

- 密钥、token 只走 env vars
- **禁止** 在 log、response 中回显 API key

---

## 11. 测试

### 11.1 MVP 测试策略

- **单元测试**：对核心 utility（如 goal ancestry、A2A 死循环检测）
- **API 集成测试**：对 HITL 端点
- **E2E**（可选）：Playwright 跑 Demo Story 1-5

### 11.2 测试命令

```bash
pnpm test           # vitest 单元
pnpm test:e2e       # playwright (V0.2)
```

---

## 12. Git 与 commit

### 12.1 Commit message

```
<type>(<scope>): <subject>

<body>

<footer>
```

type: feat / fix / refactor / docs / chore / test

### 12.2 Branch

- MVP 全程在 `main` 上开发（本次 autodev 无 worktree）
- 完成时如生成 PR，目标 main

---

## 13. CI

- GitHub Actions：`pnpm install && pnpm lint && pnpm typecheck && pnpm build`
- Vercel Preview：每 PR 自动部署
- Inngest 配置单独 workflow 校验函数定义

---

## 14. 性能

- 避免 N+1：所有 list 端点用 eager load 关联数据
- 列表端点必有分页
- React Flow 节点数 > 200 时启用 `onlyRenderVisibleElements`

---

## 15. 国际化

- MVP 只做英文 + 中文（UI 默认中文）
- 文案用 `next-intl` 或简单对象映射
- **禁止** 硬编码文案在 JSX text

---

## 15.bis 轮次 2 追加依赖（2026-04-24）

`/my-agent` 轮次 2 迭代引入 **shiki** 作为代码块语法高亮引擎：

| 依赖 | 版本 | 用途 | 理由 |
|---|---|---|---|
| `shiki` | `^1.x`（安装时 `@latest`） | `lib/shiki.ts` singleton highlighter；`components/my-agent/code-block.tsx` 客户端渲染 | 1) Shiki 是 VSCode 同款 TextMate 方案，高亮质量最高；2) 支持 singleton + 懒加载，客户端 bundle 控制在 core 40KB + per-lang 几 KB；3) 与 RSC 兼容（本项目目前走 client-side highlighting，因代码块出现在 streaming AI 输出中无法 SSR） |

**限制**：暂只注册 9 种语言（`ts, tsx, js, jsx, python, bash, json, md, sql`）以控制 bundle；新增语言需同时更新 `lib/shiki.ts` 并评估大小。

**替代品比较**：
- `prismjs` — bundle 更小但高亮规则陈旧；CJK 换行诡异
- `highlight.js` — 配置更简单但语义 token 不如 shiki 丰富，对设计质感低一档
- `@virtuoso.dev/message-list`（消息虚拟化）**已评估拒绝**——商业许可 + streaming part 变高度处理复杂；改走"最近 50 + Load earlier"

---

## 16. 代码审查 GAN 触发条件

开发阶段每个 Task 完成后自动跑 GAN：

- **Code GAN**（每 task）：按 `autodev-shared/checklists/code-review.md`
- **UI GAN**（仅 UI task）：按 `autodev-shared/checklists/ui-review.md`

GAN 不通过 → 回滚 + 修复 + 重跑。

---

**Rules 完成。**
