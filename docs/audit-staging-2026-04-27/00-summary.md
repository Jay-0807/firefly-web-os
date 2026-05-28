# Firefly 深度体检报告 — 2026-04-27

> 5 个独立专家并行扫描（安全 / 性能 / 代码债 / 架构 / UX）。**纯只读审计，未改动任何源码。** 当前分支：`step-d/overnight-batch-1`。
>
> 各维度详细报告在 `docs/audit-staging-2026-04-27/` 目录下。本文档是综合、排序、跨维度对照后的最终视图。

---

## 一、整体姿态（一句话）

**Firefly 在 hackathon 项目里属于上等水平**：TypeScript 严格度高（真正的 `any` 仅 1 处）、零 TODO 堆积、命名干净、API 路由统一走 `requireSession()` + `orgId` 隔离做得规范、危险操作几乎都有二次确认。**没有发现 P0 级远程攻击 / 数据泄漏型安全漏洞。**

但有 5 处结构性问题会在数据量增长 / 评委 demo / 下个 sprint 加功能时立刻咬人，下面的"紧急清单"按修复后立刻见效的 ROI 排序。

## 二、严重度统计

| 维度 | P0 | P1 | P2 | P3 | 小计 |
|---|---|---|---|---|---|
| 🔒 安全 | 0 | 4 | 4 | 3 | 11 |
| ⚡ 性能 | 3 | 5 | 3 | 2 | 13 |
| 🧹 代码债 | 2 | 4 | 4 | 3 | 13 |
| 🏛️ 架构 | 1 | 5 | 4 | 2 | 12 |
| 🎨 UX/产品 | 3 | 9 | 6 | 3 | 21 |
| **合计** | **9** | **27** | **21** | **13** | **70** |

## 三、跨维度共振点（多个维度同时指向同一个根因）

这些"病灶"是修一处能同时治好多个 finding 的高 ROI 切入点：

### 共振 1：66 处裸 `fetch` + `@tanstack/react-query` 装了不用
**触动维度**：架构 P1 / 代码债 P0-1+P0-2 / UX P0-1+P0-2 / 性能 P3-1
- 30 个组件、68 处 `credentials: 'include'` 复制粘贴，零客户端 wrapper
- `package.json` 装了 react-query 但**源码 0 import**，自己用 `useEffect + setInterval` 做轮询
- 因为没统一 wrapper，错误处理走 `(e as Error).message` 直暴 `HTTP 500` 给用户
- 同一份 org tree 在 8 个组件独立请求，切 tab 反复抖

**一击三得修法**：抽 `lib/api-client.ts` 的 `apiFetch<T>()` + 启用 react-query 替换 11+ useEffect 模式。
**估时**：apiFetch 抽取 2h，react-query 接入 2 个示例页 3h。

### 共振 2：4 个巨型组件文件（995/1054/846/824 行）
**触动维度**：性能 P0-3+P1-2+P1-3 / 代码债 P1-1+P1-2 / 架构 P1
- `sop-editor.tsx` 995 行：8 秒轮询 + 节点未 memo + `nodes.find` 每次扫描
- `org-chart.tsx` 1054 行：500 员工时每次 render 做 2N 次 `JSON.stringify`
- `agent-detail-drawer.tsx` 846、`sop-generation-wizard.tsx` 824
- 添加新 SOP node type 要在 8 处分散位置改

**一击多得修法**：先拆 `sop-editor.tsx`（hook 化 useUndoRedo / useSopRuntime / useKeyboardShortcuts）+ 给 SopNode/TaskFlowNode 加 React.memo。
**估时**：3-4h（节点 memo 半天即可换来肉眼可见流畅度）。

### 共振 3：架构图 vs 实际代码大幅偏离
**触动维度**：架构 P0 / 代码债 P0-2（react-query 装了不用同源）
- 架构图.md 宣称的 mem0 / Qdrant / Google A2A SDK / HITL 12 点状态机 / AI Gateway 多 provider 路由 / `@assistant-ui/react` / ToolLoopAgent **源码全部未实现**
- `package.json` 4 个重型依赖（mem0ai、@a2a-js/sdk、@tanstack/react-query、@pixellab-code/pixellab）零引用
- "4 个可视化模块由同一图引擎驱动" 实际是 dashboard 自定义 / SOP xyflow / org xyflow / theater Phaser **4 个不同引擎**
- `lib/ai/tools.ts` 注释引用了 `lib/ai/runtime.ts` 但该文件不存在

**修法**：把 `架构图.md` 标为"目标态 v1.0 vision"，新写一份 `架构图-current.md` 写当前实际形态；删除 4 个未引用依赖。
**估时**：1.5h。

### 共振 4：错误处理三连击
**触动维度**：UX P0-1+P0-2 / 代码债 P0-1 / 安全 P2
- 后端原话直接 toast：`HTTP 500` / `Failed to fetch` / `AI_APICallError: Anthropic API error 529 Overloaded` 字面量给用户看（still 含 "Anthropic" 字眼违反 Firefly 全品牌化）
- right-rail.tsx 静默吞错（`if (res.ok)` 后无 else 分支），HITL 待审被无声丢弃
- `requireSession()` 抛通用 `Error('UNAUTHENTICATED')`，DB 错误被同 catch 误标为 401

**修法**：写 `humanizeError(err, fallbackKey)` 工具函数 + 自定义 `class UnauthenticatedError`。
**估时**：3-4h（一处工具函数 + 全量替换 25 处）。

---

## 四、紧急清单（按 ROI 排序，建议先修这些）

> "ROI" = 修复成本 vs 修了立刻见效的程度。

| # | 问题 | 维度 | 严重度 | 估时 | 修了立刻见效在哪 |
|---|---|---|---|---|---|
| 1 | **PixelLab API token 硬编码到 3 个 dev 脚本** | 安全 | P1 | **30min**（先 revoke） | 关掉付费账号被白嫖通道 |
| 2 | **Theater bootstrap 跨租户全表扫 `departmentMembers`** | 性能 | P0 | **15min** | 顺带堵一个跨租户隔离漏洞 |
| 3 | **数据库 9 张业务表全部缺二级索引**（除 audit_log） | 性能 | P0 | 1-1.5 天 | dashboard / list / org tree 全面提速 |
| 4 | **SOP 节点 + dashboard task-flow 自定义节点未 React.memo** | 性能 | P0 | 3-4h | 50+ 节点 SOP 立刻消除 8s 轮询卡顿 |
| 5 | **明文密码持久化到浏览器 localStorage** | 安全 | P1 | 2h | XSS / 借浏览器 → 全员密码裸奔 |
| 6 | **`/api/agents/:id/details` 同 org 任意成员读他人 systemPrompt** | 安全 | P1 | 1h | CEO/同事 prompt 不再被同事拉走做情报 |
| 7 | **错误堆栈直接 toast 给用户**（25 处 `HTTP 500` 暴露） | UX | P0 | 3h | demo 时不再翻车看到机器英文 |
| 8 | **拒绝任务用 `window.prompt`** | UX | P0 | 1.5h | HITL "退回+批注" 立刻显得专业 |
| 9 | **right-rail 静默吞错**（HITL 待办被无声丢弃） | UX | P0 | 2h | 员工不再以为"今日 0 任务"实则后端挂了 |
| 10 | **proxy.ts 只查 cookie 存在性不验签** | 安全 | P1 | 2h | 防御不再是单层 |
| 11 | **theater 路由没有侧边栏入口**（评委找不到这个核心模块） | UX | P1 | 30min | demo 杀手级修复 |
| 12 | **CSS 变量名 `--color-claude-orange` 残留** | UX | P1 | 1h | 评委开 DevTools 不再"哦套了 Claude 色板" |
| 13 | **Phaser scene `store.subscribe` 没存 unsubscribe** | 性能 | P1 | 30min | 长会话不再泄漏 listener |
| 14 | **`requireSession()` 用通用 Error 吞 DB 错误** | 安全 | P2 | 1h | 监控不再误报 401 |

**紧急清单总估时**：约 **3-4 工作日**（不含 #3 的 1.5 天，可单独排）。

---

## 五、本月内排期（中优先级）

### 架构 / 代码债（结构性，建议下一 sprint）
- **`apiFetch` wrapper + react-query 接入**（共振 1）：3-5h
- **拆 `sop-editor.tsx` / `org-chart.tsx`**：每个 4-6h
- **建 `lib/sop/node-registry.ts`**：把新 SOP node type 的扩展点从 8 处收敛到 1 处。1.5 天
- **架构图.md 拆 vision/current 两份 + 清未用依赖**：1.5h
- **删除/启用 mem0ai / @a2a-js/sdk / @tanstack/react-query / @pixellab-code/pixellab 四个未用依赖**：30min（删）

### 性能（中频问题）
- **a2a inbox 改 `DISTINCT ON` + 列裁剪**：2h
- **dashboard/stats 16 个 query 合一**：1-2h
- **org-chart `JSON.stringify` 改 hash**：2-3h
- **skills 列表去掉 body 字段**：15min

### UX（专业度提升）
- **PRD vs 实现 gap**：⌘K 全局搜索 / HITL 点 10 成本预算 UI / HITL 点 12 知识库入库审核 — 三选一先做
- **加 `app/error.tsx` / `loading.tsx` / `not-found.tsx`**：2h
- **role badge 走 `tCommon('roleOwner')` 等**：1h
- **激活 agent 后改 `router.refresh()` 不丢输入**：30min

### 安全 / 合规
- **theater dialogue prompt 注入防护**（员工 title 直接拼 system prompt）：半天
- **knowledge.upload 审计加 embeddingProvider 字段 + UI 提示**：2h
- **inngest signing key 在 prod 强制**：30min
- **reset-password 不再 response body 返明文**：半天

---

## 六、长期追踪（专门 sprint 才能解决）

| 问题 | 维度 | 估时 |
|---|---|---|
| Inngest 函数加 retries / onFailure / 死信队列 | 架构 | 4h |
| Theater 4 处状态对齐（db / events bus / zustand / Phaser）+ events bus 抽象 | 架构 | 1 天 |
| `org/save POST` 315 行拆成 `provisionUsers` + `persistOrgTree` | 代码债 | 3h |
| Prompt 模板版本化（散在 7 文件 + inngest function） | 架构 | 1 天 |
| messages page 改 cursor-based 真分页 | 性能 | 3-4h |
| db schema 拆 `sop_nodes` / `sop_edges` 替代 jsonb | 架构 | 2 天（含迁移） |
| 装 vitest + 给 `lib/sop/dag-validation.ts` 写单测 | 代码债 | 3h |
| API rate limiting（特别是 LLM-burning 路由） | 安全 | 半天 |

---

## 七、Quick Wins（≤30 分钟即可见效）

按修复时间排序，下次有半小时就可以选一个搞定：

1. **去掉 ⌘K placeholder 假承诺** — 5min
2. **清 4 个未用依赖**（mem0ai 等）— 5min
3. **theater bootstrap 加 `inArray` 修跨租户** — 15min
4. **PixelLab token revoke + 移到 env** — 30min
5. **theater 加 NAV 入口** — 30min
6. **激活 agent 后用 `router.refresh()` 替代 `window.location.reload()`** — 30min
7. **inngest signing key 在 prod required** — 30min
8. **Phaser scene 保存 unsubscribe** — 30min

8 项合计 ≈ 3 小时，可一个 PR 打包。

---

## 八、值得记住的好东西（防止下次重构时被改坏）

5 个 agent 都同时指出的设计亮点，作为正向标记：

- **API routes 100% `requireSession()` + `orgId` 过滤**（多租户隔离做得严）
- **`apiError(code, msg)` + 17 种 `ApiErrorCode` 常量表**（错误契约清晰）
- **components 对 db 引用 100% type-only**（server-only 边界没破）
- **better-auth + 12 位密码 + Web Crypto CSPRNG**（基础认证规范）
- **危险操作几乎都有 confirm dialog**（删账号要打名字核对、SOP beforeunload）
- **theater dynamic import + Phaser game.destroy**（隔离做得对）
- **`buildReadOnlyAgentTools` 物理隔离工具集**（agent 权限控制设计佳）
- **`audit_log` 是唯一加了索引的表**（开发者懂索引，只是漏了其他表）
- **真正的 `any` 仅 1 处且带 eslint-disable**（TS 严格度优秀）

---

## 九、各维度详细报告

| 维度 | 详细报告 | 报告字数 |
|---|---|---|
| 🔒 安全 | [docs/audit-staging-2026-04-27/security.md](audit-staging-2026-04-27/security.md) | ~3000 字 |
| ⚡ 性能 | [docs/audit-staging-2026-04-27/performance.md](audit-staging-2026-04-27/performance.md) | ~3500 字 |
| 🧹 代码债 | [docs/audit-staging-2026-04-27/code-debt.md](audit-staging-2026-04-27/code-debt.md) | ~3000 字 |
| 🏛️ 架构 | [docs/audit-staging-2026-04-27/architecture.md](audit-staging-2026-04-27/architecture.md) | ~4500 字 |
| 🎨 UX/产品 | [docs/audit-staging-2026-04-27/ux-product.md](audit-staging-2026-04-27/ux-product.md) | ~4000 字 |

---

## 十、关于本次审计本身

- **触发**：用户要求"深度体检，找看不到的问题，保守不乱改"
- **方式**：5 个并行专家 agent，纯只读，每个限定输出 ≤2500-3000 字
- **总耗时**：墙钟约 10-12 分钟，agent 总 token ~58 万
- **未跑**：`pnpm audit`（依赖 CVE）、`next build` + bundle analyzer、Lighthouse、移动端真机、screen reader 真机
- **建议下一步**：用户审阅"紧急清单"决定哪些进 batch-2 过夜 /loop 跑修复（保守做法是 14 条紧急清单分 3-4 个 batch）

---

*报告生成于 2026-04-27 · Claude Opus 4.7 · 5 specialist agents in parallel*
