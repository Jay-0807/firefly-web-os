# UX / Product Audit — Firefly

> 范围：纯只读浏览 PRD + `web/` 源码，员工/管理员视角扫体验。
> 时间戳：2026-04-27。

## Summary

整体观感比典型 hackathon demo 干净不少：所有面向 **管理员的高风险操作**（删账号、归档员工、重置密码、删除 SOP 节点、SOP 离开未保存）都做了二次确认或 beforeunload 守卫；i18n 中英两份基本对齐；Dashboard、各列表页都设计了 empty/zero/error 三态；首次登录有 onboarding 弹窗；SOP editor 支持 Ctrl+Z/Y；账户注销要求「输入账户名核对」。这些是显示出认真做产品的痕迹，对评委是加分项。

但作为面向"组织大脑"定位的演示，最痛的 **2 个体验断点**：

1. **错误信息把后端原话直接 `toast`/inline 显示给用户**——`HTTP 500`、`Failed to fetch`、`No SSE stream returned` 这种字面直接进 `toast.error(... { description: (e as Error).message })`，演示时网络一抖落地就是机器英文堆栈，与 PRD 的"组织级软件"调性割裂（见 P0-1）。
2. **Theater 剧场页面与主应用断裂**——挂在 `/theater` 顶级路由但侧边栏 NAV 里**没有入口**（`components/layout/app-shell.tsx#L27-L36` 八条无 theater），用户进了主应用永远找不到它，而 PRD 把它当作核心可视化承诺；同时 theater 在 `<960px` 直接拒绝渲染，没降级（P1-1、P1-7）。

其余多为 P1/P2 级抛光问题。

## Findings

---

### P0-1：错误堆栈直接暴给用户

- 位置：[web/components/settings/members-tab.tsx#L222](web/components/settings/members-tab.tsx#L222)、[#L240](web/components/settings/members-tab.tsx#L240)、[web/components/settings/projects-tab.tsx#L181](web/components/settings/projects-tab.tsx#L181)、[web/components/dashboard/dashboard-view.tsx#L59](web/components/dashboard/dashboard-view.tsx#L59)、[web/components/workflows/sop-editor.tsx#L662](web/components/workflows/sop-editor.tsx#L662)、[web/components/my-agent/workbench.tsx#L391](web/components/my-agent/workbench.tsx#L391)。
- 问题：失败路径几乎统一写成 `throw new Error(\`HTTP ${res.status}\`)`，再 `toast.error(t('saveError'), { description: (e as Error).message })`。`/api` 层 5xx、网络断、CORS、SSE 中断时用户看到的是 `HTTP 500`、`Failed to fetch`、`No SSE stream returned`。MyAgent chat 错误甚至直接 `error?.message ?? t('chatErrorBody')`——AI SDK 抛的原文长得像 `[AI_APICallError] ...`。
- 用户感知："这是给我看的吗？" demo 时一旦 LLM gateway 抖一下，评委看到一坨 stack。不专业。
- 修复：写一个 `humanizeError(err, fallbackKey)`，对 `HTTP 4xx/5xx`、`AbortError`、`TypeError: Failed to fetch`、`AI_APICallError`分类映射到 i18n 文案；toast description 默认不显示 raw message（只在 dev 控制台 `console.error`）。
- 估时：3h（一处工具函数 + 全量替换 ~25 处）。

### P0-2：右栏列表页 fetch 失败静默吞错

- 位置：[web/components/my-agent/right-rail.tsx#L74-L88](web/components/my-agent/right-rail.tsx#L74)（`loadTasks`/`loadInbox`）。
- 问题：`if (res.ok) { ... }`——`res.ok=false` 时既不 toast 也不进 error 态，列表保持上次值或空数组。同样模式见 `cross-agent-chat-panel`、theater 多处。
- 用户感知：员工看着"今日任务 0 / 待你处理 0"，以为没有任务，实则后端挂了。HITL 待审批被无声丢弃——业务级风险。
- 修复：失败进 `setError(...)`，UI 显示"任务列表加载失败 + 重试按钮"；inbox 失败必须 toast.warning 因为它对应 HITL 决策。
- 估时：2h。

### P0-3：拒绝任务用 `window.prompt` 收集批注

- 位置：[web/components/my-agent/right-rail.tsx#L193](web/components/my-agent/right-rail.tsx#L193)。
- 问题：审核员"退回 + 批注"用浏览器原生 `window.prompt(...)`。无样式、无字段验证（一个空格即非空可提交）、无字数限制提示、Esc 即丢失输入、移动端样式丑、屏幕阅读器不友好；与 PRD §4.2 HITL 点 2「退回+批注」的庄重感不匹配。
- 用户感知：管理员第一次点退回会愣一下——"这就是个浏览器弹窗？" 一秒掉档。
- 修复：换成已有的 `Dialog` + `Textarea`，复用 `confirm-dialog` 的 busy 模式。
- 估时：1.5h。

---

### P1-1：Theater 没有侧边栏入口

- 位置：[web/components/layout/app-shell.tsx#L27-L36](web/components/layout/app-shell.tsx#L27)、[web/app/theater/page.tsx](web/app/theater/page.tsx)。
- 问题：主应用 NAV 8 项无 theater；theater 路由 `/theater` 与 `/theater-demo` 同时存在但都不挂在 AppShell 下，要靠手敲 URL 才能进。PRD 把"theater 游戏化可视化"列为差异化卖点。
- 用户感知：评委没看 README 就 demo，根本不知道有 theater；用户上线一周后才偶然发现。
- 修复：NAV 加 theater 入口（`Theater` icon `Clapperboard`），或在 Dashboard 添加 "Open Theater" CTA。
- 估时：30min。

### P1-2：组织导入预览的"不能提交"无字段级提示

- 位置：[web/components/organization/import-preview.tsx#L109-L113](web/components/organization/import-preview.tsx#L109)、[#L294-L298](web/components/organization/import-preview.tsx#L294)。
- 问题：`canCommit` 校验"每个员工 name/email/title/department 都有值，每个部门 name 有值"，但失败时只显示 `<Info /> {tCommon('none')}`（即"—"）。30 行表格里少填一格，按钮灰着却不告诉你哪行缺哪格。
- 用户感知：管理员盯着按钮说"为啥点不了"、试错半分钟。
- 修复：行内空字段加 `border-destructive`；"无法提交"提示替换为 `必填项缺失：第 3 行 邮箱、第 7 行 部门`。
- 估时：1.5h。

### P1-3：Activate Agent 失败后整页 reload

- 位置：[web/components/my-agent/workbench.tsx#L121-L142](web/components/my-agent/workbench.tsx#L121)。
- 问题：成功调用后 `window.location.reload()`——会丢失正在打字的 input、滚动位置、cross-agent tab 的当前会话。
- 用户感知：员工激活完 agent 想接着干活，发现刚才打了一半的话没了。
- 修复：成功后 `router.refresh()` 或局部刷新 `agent.status`。
- 估时：30min。

### P1-4：Chat error 直接显示 SDK 内部 message

- 位置：[web/components/my-agent/workbench.tsx#L391](web/components/my-agent/workbench.tsx#L391)。
- 问题：`{error?.message ?? t('chatErrorBody')}`——AI SDK 抛 `AI_APICallError: Anthropic API error 529 Overloaded` 之类原文直接渲染，且包含残留的 "Anthropic" 字眼，违反 PRD 全 Firefly 化要求。
- 用户感知：员工看到 demo agent 报 "Anthropic"、"529"——疑惑：我用的不是 Firefly 吗？ 同时把 LLM 选型暴露给最终用户。
- 修复：默认只显示 `t('chatErrorBody')`；error message 写 `console.error` 给开发者；PRD 真要"显示 retry-after"做 429/529 专门文案。
- 估时：1h。

### P1-5：登入后无加载骨架，跳转过程纯白屏

- 位置：[web/app/(app)/dashboard/page.tsx](<web/app/(app)/dashboard/page.tsx>)、[web/app/(app)/my-agent/page.tsx](<web/app/(app)/my-agent/page.tsx>)（Server Component → Client Component 间隙）。
- 问题：Server 端 `getSession`、Drizzle 查询同步阻塞首屏。冷启动时（特别 hackathon demo 首次访问）可能 1-3s 白屏，无 spinner。
- 用户感知："网页是不是挂了？" 评委 5s 内会重刷。
- 修复：每个 `(app)/*/page.tsx` 加 `loading.tsx` 给一层骨架；或用 Suspense + Skeleton。
- 估时：2h。

### P1-6：CSS 变量名 `claude-orange/cream/ink/gray-mid` 残留

- 位置：[web/app/globals.css#L8-L14](web/app/globals.css#L8)、[web/components/dashboard/task-flow-graph.tsx#L239](web/components/dashboard/task-flow-graph.tsx#L239)、[web/components/shared/agent-avatar.tsx#L7](web/components/shared/agent-avatar.tsx#L7)。
- 问题：CSS variable 仍叫 `--color-claude-orange`、`--color-claude-cream`，21 处引用。用户视觉看不到，但评审打开 DevTools 一眼就懂"哦，套了 Claude 的色板"——降低原创度。
- 用户感知：技术评委看 DevTools 时"咦怎么是 Claude 配色变量？"
- 修复：批量改名为 `--color-firefly-glow/cream/ink/dim`，CI 加 grep 守卫。
- 估时：1h（含全局替换 + 验证 build）。

### P1-7：Theater 在窄屏直接拒绝，无降级

- 位置：[web/components/theater/Shell.tsx#L47-L53](web/components/theater/Shell.tsx#L47)。
- 问题：`window.innerWidth < 960` 时整个剧场被替换成一句"请用更大屏幕体验剧场"。但用户是从主应用进来的——其它页面都能用，只有这页"对不起"。
- 用户感知：iPad 横屏（1024）勉强、竖屏（768）直接被拒——"为什么这页不让我看？" 评委如果用 13 寸 MacBook 但开了多窗口，会撞到。
- 修复：≥768 给折叠侧栏的简化版；实在 <640 才显示拒绝并提供"前往 Dashboard"按钮。
- 估时：4h（要写折叠版）；最低成本：把阈值降到 768 并把 NAV 内置到剧场顶部，30min。

### P1-8：MyAgent 的顶栏 status 用 `agent.status` 直接显英文

- 位置：[web/components/my-agent/workbench.tsx#L179-L181](web/components/my-agent/workbench.tsx#L179)。
- 问题：`<Badge>{tCommon(agent.status)}</Badge>`——查 zh.json 确实有 active/draft/paused/archived 翻译；但 `capitalize` className 把"已激活"也 capitalize 了，无视觉效果，OK。但 status 之外的角色 "owner/admin/manager/employee" 在 settings/account-tab 也是直接 `{role}` 渲染英文（grep 见多处）。
- 用户感知：中文用户看到 "owner"/"manager" 字样混在中文里。
- 修复：所有角色 badge 走 `tCommon('roleOwner')` 等。
- 估时：1h。

### P1-9：org-import 完成页一次性密码不可重看

- 位置：[web/components/organization/import-done.tsx](web/components/organization/import-done.tsx)（PRD §3.3 已说明）。
- 问题：PRD 自己声明"刷新即丢失"。但管理员真的可能误关 tab。没有「我先存到剪贴板了吗」的确认，也没二次提示"再次确认离开（密码无法找回，可去成员页面 reset）"。
- 用户感知：演示时手抖 Cmd+W 关 tab，30 个员工全部要走 reset 流程，尴尬。
- 修复：beforeunload 守卫 + "已下载/已复制" 自检 checkbox + 离开二次确认。
- 估时：1h。

---

### P2-1：右栏 inbox 无 loading skeleton

- 位置：[web/components/my-agent/right-rail.tsx](web/components/my-agent/right-rail.tsx)（首次挂载 200-500ms 显示空数组+"无任务"）。
- 用户感知：以为真的没任务，3s 后突然弹出 5 条——闪烁。
- 修复：首次 fetch 前显示 3 条 Skeleton 骨架。
- 估时：30min。

### P2-2：搜索框 ⌘K 提示但未实现

- 位置：[web/components/layout/app-shell.tsx](web/components/layout/app-shell.tsx)（i18n key `searchPlaceholder: "Search employees, agents, tasks… (⌘K)"`）。
- 问题：placeholder 承诺 ⌘K，没注册全局 hotkey 也没全局搜索路由（grep 全仓无 useHotkey/cmdk 实现）。
- 用户感知：评委按 ⌘K——啥都没发生。"功能假的"。
- 修复：要么实装 cmdk，要么去掉提示。短期建议去掉。
- 估时：去掉 5min；实装 8h。

### P2-3：MyAgent 工作台键盘可达性弱

- 位置：[web/components/my-agent/workbench.tsx](web/components/my-agent/workbench.tsx)：`TabBtn`(`<button>` 无 aria-selected)、Tab/Shift+Tab 顺序合理但无 Tab/Cross-tab 快捷键。
- 用户感知：键盘党用户切 tab 要点鼠标。
- 修复：`role="tablist"` + `aria-selected`；加 Alt+1/2 切 tab。
- 估时：1h。

### P2-4：i18n 残留英文 hint 与中文混排

- 位置：[web/i18n/messages/zh.json#L424](web/i18n/messages/zh.json#L424) 等 ~10 处："已为 {count} 位员工更新系统提示词"，"萤火虫 正在为每位员工撰写专属系统提示词…"——中文里的数字+量词通畅，但 "Firefly 正在/萤火虫 正在" 混用（zh 文案保留了英文 Firefly 的也有，参 grep）。需要统一为"萤火虫"或全保留 Firefly 品牌名。
- 用户感知：中文版偶尔蹦出 Firefly，专业度差一点。
- 修复：定一个品牌名规则（建议中文版始终用「萤火虫」），grep 全替换。
- 估时：1h。

### P2-5：删除/归档操作已有二次确认但 toast 文案过简

- 位置：[web/components/settings/members-tab.tsx#L235-L249](web/components/settings/members-tab.tsx#L235)、`archive()`。
- 问题：`toast.success(t('archiveSuccess'))` 不告诉用户"该员工的 N 个任务被转移到何处"——PRD §10 强调审计与归档，应给个 link "查看归档记录"。
- 估时：1h。

### P2-6：成本/预算 UI 完全缺失

- 位置：搜索 `budget|cost|token|预算|成本` 在 `web/components/` 命中：仅 dashboard 提及一行。PRD §10.2 / HITL 点 10 明确要求"成本超预算时员工/管理员『继续/中止』"。
- 用户感知：演示时如果 LLM 跑飞，没有给员工或管理员任何"成本意识"提示。
- 修复：MVP 至少在 Dashboard 加 `tokenUsageToday` 卡片，超阈值变红——后端有数据即可。
- 估时：3h。

---

### P3-1：font-serif 用 default serif，不同 OS 字体不同

- 位置：所有标题用 `font-serif text-lg`，没指定 webfont（grep 无 fontFamily import）。
- 用户感知：Windows 看到 Times New Roman、macOS 看到 Times、Linux 看到 Liberation Serif，不一致。
- 修复：装一个明确 webfont（Source Serif 4 / EB Garamond / Noto Serif SC for 中文）。
- 估时：1h。

### P3-2：lucide icon 全用 `strokeWidth={1.75}` 唯一一致，赞

无问题，仅记录这是项目的视觉签名。

### P3-3：登录页无密码强度提示

- 位置：[web/app/signup/](web/app/signup/)（未细看）。
- 用户感知：注册时随便 6 位也接受，企业级软件少见。
- 修复：zxcvbn 或最小长度提示。
- 估时：2h。

---

## PRD vs 实现 gap

按 PRD §11.1 MVP 清单核对（路径相对 `firefly/`）：

| PRD 承诺 | 状态 | 备注 |
|---|---|---|
| 员工/部门 CRUD | OK | `web/components/settings/{members,departments,projects}-tab.tsx` 都有；项目页 PRD 写 MVP 不做但居然实装了 |
| Agent 1:1 激活 | OK | `web/app/api/agents/[id]/activate` |
| 专属 agent 工作台三栏 | OK | `workbench.tsx` |
| 任务生命周期 + HITL 点 1/2 | OK，但拒绝走 `window.prompt`（P0-3） | review 流程用 dialog，reject 退回路径不专业 |
| A2A inform/request/commit + HITL 4/5 | OK | `pending-action-card`、`thread-status-bar` |
| Dashboard 任务流 | OK | `dashboard-view`、`task-flow-graph` |
| 组织架构图（部门视图） | OK | `org-chart.tsx` |
| RBAC 4 角色 | OK | seed 数据/api 校验 |
| 审计日志写入 | 未直接验证（pure UX 审计跳过）|  |
| **PRD 写"MVP 不做"但已做** |  |  |
| SOP 编辑器（页面 4） | 已实装 | `sop-editor.tsx` 完整 + 团队讨论 SSE |
| Skill 管理 | 已实装 | `skills/page.tsx` + 版本回滚 |
| 知识库管理 | 部分 | 上传只支持 `.md/.txt`（PRD 说要 PDF/URL/Notion/飞书）；向量检索看代码做了 |
| Agent 对话追溯页面 | 部分 | `messages/[threadId]` 存在，但未在主导航突出 |
| Project 动态组织 | 已实装 | `projects-tab.tsx` |
| **PRD 承诺但未实现** |  |  |
| ⌘K 全局搜索 | UI 提示但无实装（P2-2） | placeholder 写了快捷键 |
| HITL 点 10：成本预算确认 | 缺 UI（P2-6） | 后端可能有，前端无入口 |
| HITL 点 12：知识库入库确认 | 上传后默认入库 | 无"入库审核"按钮 |
| Theater 主导航入口 | 缺 NAV 入口（P1-1） | 路由有，链接没接 |
| SSO（PRD 自己说 MVP 不做） | OK（已对接 GitHub/Google via Better Auth） | 反而提前做了 |

---

## Out of scope

- 无登录态/无网络/CDN 故障下的离线 UX：未模拟。
- 真实多人并发同步编辑 SOP 时的冲突 UI：本次为静态代码审计，未跑联调。
- iOS Safari、Android 浏览器视觉验证：本次未覆盖。
- 屏幕阅读器（NVDA/JAWS）真机测试：仅检查 aria-label 静态使用，未跑动态。
- 性能（FCP/TTI）：未跑 Lighthouse。
- 与后端 API 错误码的一对一映射梳理：见 `audit-staging-2026-04-27/api.md`（不在本审计范围）。
