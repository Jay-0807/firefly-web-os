# Code Debt Audit — Firefly

审计日期：2026-04-27 / 范围：`web/` 下 `app + components + lib + drizzle + scripts`，共 ~35.4k 行 TS/TSX，约 200 个文件。**只读审计**，未修改任何源码。

---

## Summary

- **超长文件 4 个**：`components/organization/org-chart.tsx` 1054、`components/workflows/sop-editor.tsx` 995、`components/organization/agent-detail-drawer.tsx` 846、`components/workflows/sop-generation-wizard.tsx` 824。
- **超长函数 ≥10**（粗筛 >80 行的函数体）：`org/save POST` ~315、`agents/[id]/details GET` ~310、`SkillEditDialog` ~247、`agents/match-skills POST` ~179、`dashboard/stats GET` ~179 等。
- **`any` 真实命中只 1 处**：`lib/skills-default.ts:43 tx: any`（带 eslint-disable，已显式标注，态度尚可）。其余 47 个 grep 命中均为英文单词"any"在注释/文档串里。**TypeScript 健康度 actually 良好。**
- **TODO/FIXME/HACK 全仓 1 条**：`app/api/theater/meeting/route.ts:73`。债务积压级别极低。
- **`fetch('/api/...')` 直写组件**：30 个文件、68 处 `credentials: 'include'`，无 client 端 wrapper。
- **`@tanstack/react-query` 在 package.json，但源码 0 import**——未真正落地的依赖。
- **零单元测试**：package.json 无 vitest/jest/playwright，仅有 `scripts/verify-*.ts` 8 个集成脚本。
- **硬编码模型字符串 6 处**：`'anthropic/claude-sonnet-4.6'` 散落各处，明明 `lib/ai/gateway.ts` 已经 export `DEFAULT_AGENT_MODEL`。
- 未发现 `as any` / `@ts-ignore` / `@ts-nocheck` 滥用；`!` non-null assertion 大多语境合理，未列入。

整体债务画像：**hackathon 项目里属于上等水平**——TS 严格度高、零废注释、命名清楚。真正的债务集中在三处：UI 层的 fetch 重复 + 几个超大组件文件 + 测试缺位。

---

## Findings

### P0 — 阻碍下一迭代

**P0-1 客户端 fetch 大面积复制粘贴（30 个文件，68 处 boilerplate）**
- 位置：`components/**/*.tsx` 与 `app/(app)/**/*.tsx` 共 30 个调用方。重灾区：`my-agent/right-rail.tsx` 9 处、`knowledge/page.tsx` 8 处、`settings/members-tab.tsx` 5 处、`skills/page.tsx` 5 处、`workflows/sop-editor.tsx` 4 处。
- 问题：每处都重复 `fetch(url, { method, credentials: 'include', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(...) }) → if (!res.ok) → res.json().catch(() => null) → payload?.error?.message ?? \`HTTP ${res.status}\``。错误展示不一致，有的 toast.error、有的吞错、有的 `catch {}` silent。
- 证据：`sop-generation-wizard.tsx:155/200/226`、`sop-editor.tsx:453/485/656/703`、`workbench.tsx:121`、`skill-versions-panel.tsx:54`、`departments-tab.tsx:31` 等结构完全一致。
- 影响：① `lib/api.ts` 的服务端契约（`apiOk` 返回 `{data, meta}`、`apiError` 返回 `{error: {code, message}}`）没有客户端对偶物，每个组件自己解构，一旦契约升级（比如加 `traceId`）要改 30 处；② 新人写新页面会继续复制最近见到的范式，债务还会增长；③ 错误码 `code` 字段（共 13 种 `ApiErrorCode`）实际上没人在 UI 里 switch 处理，全部退化成展示 `message`，HITL/审批等业务码（`APPROVAL_REQUIRED`/`DEADLOCK_DETECTED`）的差异化处理被掩盖。
- 修复建议：在 `lib/api-client.ts` 做一个 `apiFetch<T>(path, init?)` 返回 `{data?: T, error?: {code, message, details}}`。所有现有 `fetch('/api/...')` 一次性替换。可同时把 `credentials: 'include'` 写进默认值。
- 估时：1.5–2h（包含 30 个调用点 codemod，全是机械替换）。

---

**P0-2 `tanstack/react-query` 装了不用 + 自写 polling/cache**
- 位置：`package.json` 含 `"@tanstack/react-query": "^5.62.0"`；源代码 0 处 import。
- 问题：仍在用 `useEffect + setState + setInterval` 自己做轮询（`sop-editor.tsx:495` 8s 轮询 runtime；`messages/page.tsx`、`right-rail.tsx` 多处自维护 stale state）。`org-chart.tsx:404` 还有 `JSON.stringify(baseline) !== JSON.stringify(emp)` 这种笨重 dirty 检测，react-query 的 query key + invalidate 本来天生解决。
- 影响：① 包体积浪费（react-query ~13kb gzipped 在 bundle 里完全是死重）；② 每个组件自己重新发明 loading/error/refetch 状态机，与 P0-1 同根；③ 后续如果要加乐观更新、请求去重、缓存共享，没有基础设施。
- 修复建议：要么把 react-query 用起来（推荐：`useQuery` 替换 11+ useEffect+fetch 模式）；要么从 deps 拿掉。**别留着不用。**
- 估时：拿掉 5min；用起来重构两个示例页 ~3h。

---

### P1 — 高频改动区

**P1-1 `org-chart.tsx` 1054 行单文件，state 巨人组件**
- 位置：`components/organization/org-chart.tsx`。
- 问题：单个 `OrgChartInner` 函数从 300 行到 ~900 行。包括 19 个 `useState`、5 个 `useEffect`、Zustand store 13 字段订阅、`useMemo` 计算 ReactFlow 节点 + dagre 布局 + dirty 检测、保存流程、HITL 弹窗 6 个状态、键盘快捷键。一个组件同时承担数据层 / 布局层 / 编辑器 / 弹窗调度。
- 证据：`OrgChartInner` 从 line 300 到 ~900；`save` 流程含 stage1 user provisioning + stage2 db tx + stage3 partial errors 全在一个函数里（line 600+）。
- 影响：每动一处（譬如新增字段）都要在 store / draftEmp type / merge / dirty 比较 / 弹窗 / 节点渲染 6 处同步改。Hackathon 期能跑，但 PM 加 1 个新角色字段要花半天。
- 修复建议：拆 4 个文件——`org-chart-canvas.tsx`（纯 ReactFlow 渲染）、`use-org-save.ts`（保存流程 + ceremony）、`use-org-tree-loader.ts`（fetch + merge）、`org-chart.tsx`（壳，只编排上述 hook + dialogs）。
- 估时：4–6h。

---

**P1-2 `sop-editor.tsx` 995 行 + `agent-detail-drawer.tsx` 846 行 + `sop-generation-wizard.tsx` 824 行 同病**
- 位置：`components/workflows/sop-editor.tsx`、`components/organization/agent-detail-drawer.tsx`、`components/workflows/sop-generation-wizard.tsx`。
- 问题：与 P1-1 同样模式——单文件单组件，混合了：键盘快捷键 useEffect、polling useEffect、ReactFlow 状态、撤销重做 history、保存校验、子节点 drawer、3 个 fetch boilerplate。`sop-editor.tsx` 仅 useEffect 就有 5 个，其中 polling tick + keyboard listener + initial load 各一条，与本文件其他职责无关，完全可以提到 hook 文件。
- 影响：debug 时滚动 1000 行找一处状态依赖；`useEffect` deps 各处用 `eslint-disable-next-line react-hooks/exhaustive-deps`（4 处）逃避检查，是后续 stale closure bug 的高危区。
- 修复建议：每个抽 2–3 个 hook（`useUndoRedo`、`useSopRuntime`、`useKeyboardShortcuts`）。优先拆 `sop-editor.tsx`，因为它是正在迭代的核心编辑器。
- 估时：每个 3h。

---

**P1-3 settings tabs 三件套高度同构**
- 位置：`components/settings/{members-tab,departments-tab,projects-tab,account-tab}.tsx`，前三者各 ~250–440 行。
- 问题：三个 tab 都是 "load list → loading skeleton → empty state → list render → CRUD dialog × 2"。`fetch` boilerplate × 4–5 / 每个 tab；`Loader2 animate-spin + tCommon('loading')` 重复出现 35 处跨 22 文件；`rounded-md border bg-background p-6 text-center text-sm text-muted-foreground` 空态盒子在 departments-tab 与 projects-tab 字符级一致。
- 影响：UI 微调（譬如改 loading 样式）要扫 22 个文件；行为不一致（有些 tab `toast.error` 失败、有些静默）。
- 修复建议：抽 `<ListSection loading empty error onRetry>` + `<EmptyBox>` + `<LoadingRow>` 三个共享 UI 原子，配合 P0-1 的 `apiFetch` 一起收敛。
- 估时：2h。

---

**P1-4 模型名硬编码 6 处而 `gateway.ts` 已 export 常量**
- 位置：`lib/ai/gateway.ts:4-6` 定义 `DEFAULT_AGENT_MODEL`/`DEFAULT_REVIEWER_MODEL`/`DEFAULT_OCR_MODEL`，但下面 5 处又把字面量 `'anthropic/claude-sonnet-4.6'` 写死：
  - `app/api/org/save/route.ts:265`
  - `app/api/employees/route.ts:62`
  - `lib/db/schema/agent.ts:15`（drizzle 列默认值）
  - `scripts/seed.ts:58`
  - `scripts/verify-sop-generation.ts:56`
- 影响：升级模型时（4.6 → 4.7 这种季度操作）漏改一处就生产数据库用旧模型而新建用新模型，**这是 silent drift 经典案例**。
- 修复建议：所有运行时调用点 import `DEFAULT_AGENT_MODEL`；`schema/agent.ts` 列默认值用 sql 字面量没法引常量，但应该在常量文件加注释 "↔ schema/agent.ts:15 同步更新" 或干脆去掉 schema 默认值在应用层填。
- 估时：30min。

---

### P2 — 稳定区可修但不急

**P2-1 `JSON.stringify(a) !== JSON.stringify(b)` 做对象 diff（3 处）**
- 位置：`lib/stores/org-draft-store.ts:342, 350` (dirty 计数)；`components/organization/org-chart.tsx:475` (dirtyRow 标记)。
- 问题：键序敏感、性能差、无法处理 Date / Map。当前数据形状是扁平 plain object，跑得过；但当 `DraftEmp` 加 `Date` 字段或 `tags: string[]` 时会出错（数组顺序变 = 误报 dirty）。
- 修复建议：用 zustand 的 immer middleware + 显式 dirty flag，或上 `dequal` (1KB)。
- 估时：1h。

---

**P2-2 零单元测试，仅 `scripts/verify-*.ts` 集成脚本**
- 位置：`web/scripts/verify-*.ts` 共 8 个文件 (verify-handoff, verify-sop-generation, verify-skill-init, verify-prompt-init, verify-agent-mesh, verify-sop-meeting-persist...)。`package.json` 无 vitest/jest 等。
- 问题：所有"测试"都是端到端打 DB 的脚本，跑一次几十秒；`lib/sop/dag-validation.ts` (249 行，含 `validateDag` / `wouldCreateCycle` / `summarizeIssues` 等核心算法) 完全没单元测试覆盖；`lib/auth-provisioning.ts`、`lib/skills-default.ts` 同上。
- 影响：hackathon 级别可接受，但首次性能/边界 bug 出现时 debug 成本极高。`dag-validation` 这种纯函数无 DB 依赖，加 vitest 是 1h 收益巨大的事。
- 修复建议：装 vitest，先给 `lib/sop/dag-validation.ts`、`lib/utils.ts` 写 ~15 个单测。
- 估时：3h（含装 + 写示例 + CI）。

---

**P2-3 多个 API route 单函数 250–315 行**
- 位置：`app/api/org/save/route.ts` POST 315 行；`app/api/agents/[id]/details/route.ts` GET 310 行；`app/api/agents/match-skills/route.ts` POST 179 行。
- 问题：`org/save POST` 把 ① 鉴权 ② operator-CEO invariant 修补 ③ password 校验 ④ stage1 provisioning ⑤ stage2 transactional persist ⑥ stage3 错误分类 ⑦ audit log ⑧ 返回 fresh tree 共 8 步全塞一起；中间状态变量 `provisioned` / `txResult` / `partialErrors` 在函数闭包里漂移。
- 影响：审计/排错时滚屏；对中间步骤加单元测试 = 改不动。
- 修复建议：抽 `lib/org/save-pipeline.ts`，导出 `provisionUsers(input) -> ProvisionedRow[]` 与 `persistOrgTree(tx, ...)` 两个纯函数，route handler 收缩到 ~60 行编排层。
- 估时：3h。

---

**P2-4 单条 TODO，但提示真有未决问题**
- 位置：`app/api/theater/meeting/route.ts:73`：`// TODO 调试:查 Inngest step callback 是否能访问 SSE subscriber`。
- 影响：theater meeting 流程的实时性可能打折——不是债务，是悬而未决的产品功能不确定性，需要 owner 确认是否已解决。
- 修复建议：要么删除 TODO 并补一句 "已验证 step callback 透过 bus 到 SSE，行为正常"，要么改成 issue。

---

### P3 — 风格偏好

- `lib/skills-default-data.ts` 687 行纯数据 + 中英混排 markdown body，文件长是因为内容长，**不算债**。
- `components/theater/scene/OfficeWorldScene.ts` 771 行 / `MapBuilder.ts` 409 行：Phaser 场景类天然较长，各属性独立，重构收益小，跳过。
- `lib/utils.ts` 仅 23 行（cn / formatNumber / formatRelativeTime），按理 OK；不过 `formatRelativeTime` 是粗暴 `Xh ago` 实现，未本地化（i18n 项目里有点违和）；P3 不强制改。

---

## Hot Spots

**`components/organization/`** 与 **`components/workflows/`** 是债务密度最高的两个目录：合计 4 个 ≥ 800 行的巨型组件（org-chart, sop-editor, agent-detail-drawer, sop-generation-wizard），合计 ~3700 行就 4 个文件，再加上 `org-draft-store.ts` 355 行 + `prompt-init-dialog` 367 + `skill-init-dialog` 401 + `import-preview` 338——整个组织/工作流编辑器子系统 ~5500 行集中在 ~10 个文件里，**任何 organization 或 sop 的迭代都会反复咬到 P0/P1 三个问题**：fetch 重复、巨型组件、缺测试。

建议把"先做 P0-1（apiFetch）+ P1-1（拆 org-chart）"作为下一迭代的开胃菜，能直接降低 30% 的回归风险面。

---

## Out of Scope

- 性能（render / re-render / DB N+1）：本次只看可读性/重复，未跑性能 profiling。
- 安全审计（XSS / SQL inject / RBAC bypass）：是另一份单独的 audit。
- 翻译/i18n 完整度（`useTranslations` key 覆盖率）：未抽查。
- 依赖版本健康（CVE / outdated）：未跑 `pnpm audit`。
- node_modules 内文件：始终跳过。
- `web/i18n/` 与 `web/public/`：非源码逻辑，跳过。
- **未读文件**（仅靠 grep + glob 元信息推断的）：`workbench.tsx`、`right-rail.tsx`、`knowledge/page.tsx` 内部细节未细读，结论里它们的"巨型组件"标签基于行数与 fetch 计数，未做语义级确认。
