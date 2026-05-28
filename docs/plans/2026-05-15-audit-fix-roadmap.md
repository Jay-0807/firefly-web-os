# Firefly 4-27 审计 70 问题 8 周修复路线图 — 2026-05-15

> 对照智态-西鸣合同窗口（首单 2026-05-12 签 → 6-25 必须 Agent 部署完毕 → 7-12 终止 / 续约决策）的 8 周排期。**70 问题清单是 4-27 历史快照；本文档基于 5-15 抽样验证后的现实剩余项排期。**

---

## 0. 序言

### 70 问题严重度分布（4-27 原始）

| 维度 | P0 | P1 | P2 | P3 | 小计 |
|---|---|---|---|---|---|
| 安全 | 0 | 4 | 4 | 3 | 11 |
| 性能 | 3 | 5 | 3 | 2 | 13 |
| 代码债 | 2 | 4 | 4 | 3 | 13 |
| 架构 | 1 | 5 | 4 | 2 | 12 |
| UX/产品 | 3 | 9 | 6 | 3 | 21 |
| **合计** | **9** | **27** | **21** | **13** | **70** |

### 5-15 抽样验证现实

**Step D batch-2 已修复 28+ 项**，覆盖：
- 全部 9 个 P0 中的 7 个（剩 DB 索引 + apiFetch 迁移）
- 27 个 P1 中约 15 个（含全部 UX P0-1/2/3，性能 P1-1/3/4/5，代码债 P0-2 部分）

**真实剩余约 42 个问题**，按当前严重度+所剩时间窗口重新分级到下面的周次。

### 合同窗口

| 节点 | 日期 | 剩余天数 |
|---|---|---|
| 今天 | 5-15 | — |
| Week 1 闸口（P0 全清） | 5-22 | 7 |
| 西鸣 Agent 部署完毕 | 6-25 | 41 |
| 真验收期开始 | 6-25 | 41 |
| 合同终止 / 续约决策 | 7-12 | 58 |

### 验收命令（每周通用）

```bash
pnpm --filter web typecheck
pnpm --filter web lint
pnpm --filter web build
pnpm --filter web inngest:dev   # 验 inngest 函数链路
```

---

## Week 1（5-15 → 5-22）：清剩余 P0

**详见 `docs/plans/2026-05-15-p0-fix-plan.md`。**

4 个并行 worktree：
- **F1 — DB 索引迁移**（performance P0-1，1-1.5d）
- **F2 — Inngest retries/onFailure**（architecture P1，4h）
- **F3 — apiFetch 25 处迁移**（code-debt P0-1，4h）
- **F4 — react-query 决策**（code-debt P0-2，5min 删 / 3h 接）

**Week 1 交付物：**
- PR：`step-d/p0-2026-05-15` merge 进 staging
- 新文档：5-22 release notes（含索引上线 runbook）
- 监控告警：LLM 调用费日预算阈值 alert

---

## Week 2-3（5-22 → 6-05）：精选 12-15 个关键 P1

**选 ROI 排序最高的 14 个**，按"对西鸣 demo 体验直接影响 / 上线韧性 / 合规风险"三类排序。

### 类别 A — 西鸣 demo 体验直接影响（5 项）

| # | 出处 | 任务 | 文件 | 估时 | 选择理由 |
|---|---|---|---|---|---|
| W2-1 | UX P1-5 | 加 `app/(app)/**/loading.tsx` 骨架屏 | `web/app/(app)/dashboard/loading.tsx` 等 5 处 | 2h | 西鸣员工冷启动看到白屏会以为系统挂了 |
| W2-2 | UX P1-9 | org-import 完成页一次性密码 beforeunload 守卫 + 二次确认 | `web/components/organization/import-done.tsx` | 1h | 西鸣首日导入 30+ 员工，admin 手抖关 tab 是真实风险 |
| W2-3 | UX P1-7 | Theater 窄屏阈值降到 768 + NAV 内置剧场顶部 | `web/components/theater/Shell.tsx:47` | 30min | 西鸣 PM 用 13" MacBook 多窗口会撞 <960 |
| W2-4 | UX P1-8 | 角色 badge 走 `tCommon('roleOwner')` 等 | `web/components/settings/account-tab.tsx`、其余 grep `{role}` 渲染处 | 1h | 中文用户看到 "owner/manager" 串场 |
| W2-5 | UX P2-2 | 去掉 ⌘K placeholder 假承诺 | `web/components/layout/app-shell.tsx` searchPlaceholder | 5min | 评委一按 Cmd+K 啥都不发生很失分 |

### 类别 B — 上线韧性（5 项）

| # | 出处 | 任务 | 文件 | 估时 | 选择理由 |
|---|---|---|---|---|---|
| W2-6 | architecture P1 | Theater 状态 reconcile + bus 抽象接口 | `web/lib/events/bus.ts`、`web/lib/theater/store.ts` + 加 `/api/theater/snapshot` SSE 重连后全量对齐 | 1d | 西鸣多 tab 打开剧场 / 网络抖动会状态漂移 |
| W2-7 | performance P2-3 | messages page 真分页 cursor-based | `web/app/(app)/messages/page.tsx`、`web/app/api/a2a/inbox/route.ts` | 3-4h | 西鸣运行 1 个月就突破 100 条上限 |
| W2-8 | architecture P2 | 加 prompt 模板版本化 `lib/ai/prompt-templates/*.ts` | 抽取 `lib/ai/{prompts,review,sop-discussion,sop-generator,prompt-generator,knowledge-pipeline}.ts` + theater-meeting.ts 内嵌字符串 | 1d | 上线后 A/B prompt 必备；西鸣场景特化时少了它要改代码部署 |
| W2-9 | security P2 | reset-password 不再 response body 返明文 | `web/app/api/employees/[id]/reset-password/route.ts:67-76` | 半天 | 西鸣 admin 重置密码走 access log，明文落 log 合规风险 |
| W2-10 | security P2 | knowledge.upload audit 加 embeddingProvider 字段 + UI 上传对话框提示 | `web/app/api/knowledge/upload/route.ts:121`、对应 UI | 2h | 西鸣电商上传 SKU 资料是常规操作；员工不知"上传内容会送给 OpenAI/Anthropic 向量化"是合规风险 |

### 类别 C — 中等优先（4 项）

| # | 出处 | 任务 | 文件 | 估时 | 选择理由 |
|---|---|---|---|---|---|
| W2-11 | UX P1-6 | font-serif 装明确 webfont | `web/app/layout.tsx`、`web/app/globals.css` | 1h | 不同 OS 字体不一致 |
| W2-12 | UX P1-4 | chat 429/529 专门文案 | `web/components/my-agent/workbench.tsx`（含 humanizeError 扩展） | 1h | Anthropic 限流时清晰提示用户而非"未知错误" |
| W2-13 | UX P2-6 | Dashboard 加 `tokenUsageToday` 卡片（MVP 版） | `web/components/dashboard/dashboard-view.tsx` + 后端 audit_log 已有数据聚合 | 3h | PRD §10.2 HITL 点 10 承诺；先做读 audit_log 的简版 |
| W2-14 | code-debt P1-4 | 模型字面量硬编码补刀 | 4-27 列的 5 处虽然 C1 已抽常量，但 grep 确认 `'anthropic/claude-sonnet-4.6'` 字面量是否还有遗漏（特别是 verify-*.ts） | 30min | C1 follow-up，防 silent drift |

### Week 2-3 交付物

- PR：`step-d/w2-2026-05-29`（Week 2 末）+ `step-d/w3-2026-06-05`（Week 3 末）
- 监控：token 用量日报上线
- 测试：W2-7 真分页 + W2-8 prompt 模板版本化跑通 `pnpm verify-handoff` 与 `pnpm verify-sop-meeting-persist`
- 关键文档：`docs/firefly-prompt-versions.md` 索引（W2-8 产出）

---

## Week 4（6-05 → 6-12）：21 个 P2 中选 8-10 个上线必要

聚焦"上线前必须有 / demo 时露馅"两类，剩下进 V0.2。

| # | 出处 | 任务 | 文件 | 估时 |
|---|---|---|---|---|
| W4-1 | code-debt P2-3 | `app/api/org/save/route.ts` POST 315 行拆 `lib/org/save-pipeline.ts`（`provisionUsers` + `persistOrgTree`） | 3h |
| W4-2 | architecture P2 | 写 `docs/architecture-current.md`（描述 v0.1 真实形态）+ 把 `架构图.md` 改名 `架构图-vision.md` | 1.5h |
| W4-3 | architecture P2 | `lib/a2a/` 重命名为 `lib/inter-agent/`（或保留并加文档"内部受 A2A 启发的简化版"） | 3h |
| W4-4 | code-debt P2-1 | 3 处 `JSON.stringify(a) !== JSON.stringify(b)` 改 `dequal` 或 immer | `web/lib/stores/org-draft-store.ts:342, 350`、`web/components/organization/org-chart.tsx:475` | 1h |
| W4-5 | security P2 | `requireSession()` 已 typed（S6），但 grep 确认所有 catch 都走 `if (e instanceof UnauthenticatedError)` 分支 | 全 codebase | 30min |
| W4-6 | UX P2-3 | MyAgent 工作台键盘可达性：`role="tablist"` + `aria-selected` + Alt+1/2 切 tab | `web/components/my-agent/workbench.tsx` TabBtn | 1h |
| W4-7 | UX P2-4 | i18n 残留英文/品牌名统一规则（"萤火虫" vs "Firefly" 在中文版统一） | `web/i18n/messages/zh.json` | 1h |
| W4-8 | UX P2-5 | 删除/归档操作 toast 加 "查看归档记录" link | `web/components/settings/members-tab.tsx:235-249` | 1h |
| W4-9 | performance P3-1 | messages page SSE event 增量更新（不再全量 reload） | `web/app/(app)/messages/page.tsx:124` | 1h |
| W4-10 | code-debt P2-2 | 装 vitest + 给 `lib/sop/dag-validation.ts` 写 15 个单测 | 全 codebase | 3h |

**Week 4 交付物：**
- PR：`step-d/w4-2026-06-12`
- 新文件：`docs/architecture-current.md`、`web/lib/org/save-pipeline.ts`、`web/vitest.config.ts` + 首批单测
- 测试：第一次 `pnpm test` 跑通

---

## Week 5-6（6-12 → 6-25）：剩余 P1/P2 + 上线验收准备 + 西鸣 Agent 部署

**最关键的一周：6-25 前 Agent 必须部署完毕。任何代码改动都要服务于这个 deadline。**

### 5-12 → 5-22 已完 P0 + 5-22 → 6-12 已完 P1/P2 之后，剩下值得做的（按对部署的影响排序）

| # | 出处 | 任务 | 估时 | 西鸣相关 |
|---|---|---|---|---|
| W5-1 | code-debt P1-1 | 拆 `org-chart.tsx` 1054 行为 4 文件（`org-chart-canvas.tsx` + `use-org-save.ts` + `use-org-tree-loader.ts` + 壳） | 4-6h | 西鸣 50+ 员工导入后维护 |
| W5-2 | code-debt P1-2 | 拆 `sop-editor.tsx` 995 行（抽 `useUndoRedo` + `useSopRuntime` + `useKeyboardShortcuts` 3 hook） | 3h | 西鸣 SOP 编辑频次会高 |
| W5-3 | architecture P1 | 建 `lib/sop/node-registry.ts`，把 SopNodeType 扩展点从 8 处收敛到 1 处 | 1.5d | 西鸣会要求加自定义节点 |
| W5-4 | security P3 | inngest webhook 显式 signingKey 校验（S5 follow-up） | `web/app/api/inngest/route.ts:8` | 30min | 防伪造 webhook 烧钱 |
| W5-5 | security P3 | tasks/[id]/handoff 错误 audit 截 200 字符 + 脱敏 | `web/app/api/tasks/[id]/handoff/route.ts:344-352` | 30min | 西鸣 auditor 角色可看 audit log |
| W5-6 | security P3 | CodeBlock dangerouslySetInnerHTML：升级 shiki + 套 DOMPurify defense-in-depth | `web/components/my-agent/code-block.tsx:99` | 2h | 西鸣会粘代码片段 |
| W5-7 | UX P3-3 | 注册页加密码强度提示（zxcvbn） | `web/app/signup/page.tsx` | 2h | 企业级软件 |
| W5-8 | 新增 | **西鸣组织树预导入**：CSV/Excel → import-preview，admin 30+ 员工首批进系统 | `web/components/organization/import-preview.tsx` 已有 U8 字段提示，仅需验 csv 解析路径稳定 | 4h | 西鸣 Day-1 关键路径 |
| W5-9 | 新增 | **西鸣 10 个核心 SOP 内置**：电商运营常见 SOP（选品、上架、客服、退款、促销、库存）注入 seed 或 `lib/skills-default-data.ts` | 1.5d | 西鸣 Day-1 demo 资产 |
| W5-10 | 新增 | **西鸣 5 角色 RBAC 验收**：跑 `pnpm verify-agent-mesh` + 手测 4 角色 + 西鸣自定义"主播"/"运营总监"角色 | 半天 | 西鸣验收必跑 |

### Week 5-6 交付物

- PR：`step-d/w5-2026-06-19` + `step-d/w6-2026-06-25`
- 新文件：`web/lib/sop/node-registry.ts`、3 个拆出的 hook、`web/scripts/seed-ximing.ts`
- 部署文档：`docs/deployment/ximing-go-live-runbook.md`（含数据导入步骤、回滚步骤、监控指标）
- 监控：5 个核心 alert 上线（LLM 费 / inngest 失败率 / DB 慢查询 / SSE 错误率 / 5xx 比例）

**6-25 闸口：**
- [ ] 西鸣 30+ 员工真实导入
- [ ] 西鸣 10 个 SOP 启用并跑通
- [ ] 5 角色 RBAC 全部验证
- [ ] LLM 月度预算上限设置
- [ ] 6-25 当日值班 runbook

---

## Week 7-8（6-25 → 7-12）：13 P3 + 真验收期故障应对 + 续约准备

**6-25 → 7-12 是西鸣真验收期 17 天。Week 7 第一周聚焦"快修 + 监听用户反馈"，Week 8 聚焦续约谈判素材准备。**

### Week 7（6-25 → 7-03）：守护 + 快修

| # | 任务 | 估时 |
|---|---|---|
| W7-1 | 每日 standup 验收监控指标 + 西鸣员工每日提一个改进点入 backlog | 持续 |
| W7-2 | 8 个 quick-win P3（见 4-27 §七），3 小时一个 PR 打包 | 3h |
| W7-3 | P3 security/architecture 类（已大半在 W5 处理，剩 i18n 残留中文 / components 命名风格统一） | 4h |
| W7-4 | **故障应对预案演练**：模拟 Anthropic 限流 / inngest 控制台失联 / Postgres 主从切换 | 半天 |
| W7-5 | 西鸣每日反馈快修 buffer | 2d 留白 |

**Week 7 交付物：**
- PR：`step-d/w7-quickwins`（quick-win 打包）+ 若干 hotfix PR
- 文档：`docs/incident-runbook.md`

### Week 8（7-03 → 7-12）：续约材料 + 收口

| # | 任务 | 估时 |
|---|---|---|
| W8-1 | **续约提案数据包**：西鸣 17 天使用数据（任务数/SOP/A2A/HITL 通过率/token 用量/故障次数） | 1d |
| W8-2 | **V0.2 路线图更新**（基于西鸣真实需求） | 半天 |
| W8-3 | 剩余 P3 收口（font / lucide icon strokeWidth 都已经 OK，仅 i18n 与命名风格） | 2h |
| W8-4 | 7-12 续约会议演讲稿 + demo 脚本 | 1d |

**7-12 交付物：**
- 续约提案 PDF/Keynote
- V0.2 路线图（4 周）
- `step-d/2026-07-12-release-snapshot` tag

---

## 每周交付物速查表

| Week | PR/分支 | 关键文档 | 关键能力 |
|---|---|---|---|
| W1 (5-22) | `step-d/p0-2026-05-15` | 5-22 release notes + 索引上线 runbook | DB 索引、Inngest 韧性、apiFetch 全量、react-query 决策 |
| W2-3 (6-05) | `step-d/w2/w3-2026-06-05` | prompt 模板索引文档 | 真分页、theater reconcile、prompt 版本化、admin 改进项 |
| W4 (6-12) | `step-d/w4-2026-06-12` | architecture-current.md | save-pipeline 拆分、vitest 接入 |
| W5-6 (6-25) | `step-d/w5/w6-2026-06-25` | ximing-go-live-runbook.md | node-registry、巨型组件拆分、西鸣 Day-1 部署完毕 |
| W7 (7-03) | `step-d/w7-quickwins` + hotfix | incident-runbook.md | quick-win、故障演练 |
| W8 (7-12) | `step-d/2026-07-12-release-snapshot` tag | 续约提案 + V0.2 路线图 | 续约会议 |

---

## 风险登记册

| ID | 风险 | 触发条件 | 缓解 | 状态 |
|---|---|---|---|---|
| R1 | DB 索引上线锁表 | a2aMessages 数据量大时即使 CONCURRENTLY 也可能数分钟 | 选 5-21 周六凌晨；测试环境先验；回滚脚本备好 | Week 1 处理 |
| R2 | Inngest 函数 retries=3 放大 LLM 费 | Anthropic 持续 529 | 加月度预算 alert + onFailure 后停推重试 | Week 1 处理 |
| R3 | **测试 0% 覆盖率，回归全靠手测** | 任何 P1 重构（拆 org-chart / sop-editor）撞 stale closure | Week 4 装 vitest + 给 dag-validation 写单测；Week 5-6 拆组件前每个先写至少 1 个 smoke test | Week 4 起手 |
| R4 | 西鸣组织数据敏感 → 不能上 PRD 中"测试数据" | 真实电商 SKU、客户名单 | Week 5 W5-8 上前确认 redaction 策略；audit_log 不留 PII | Week 5 处理 |
| R5 | LLM 费率超月预算 | 西鸣员工 30 人 × 每日 5+ AI review + meeting + theater | Week 2 W2-13 上 Dashboard token 卡片；预算超 80% 时管理员收 alert | Week 2 处理 |
| R6 | 6-25 部署延期 | Week 5-6 任意 task 滑窗 | 巨型组件拆分（W5-1/2）可延后到 V0.2，西鸣 Day-1 不需要它 | 持续监控 |
| R7 | 7-12 续约失败 | 验收期故障 / 西鸣预算砍掉 | Week 7 快修 buffer 留 2 天；Week 8 续约材料强调数据指标 | Week 7-8 |
| R8 | Inngest 控制台失联 | inngest.com 服务故障 | Week 7 W7-4 演练；准备 self-host fallback（V0.4 路线图） | Week 7 演练 |
| R9 | next/image P10 已加但 next.config.ts hosts 列表不全 | 西鸣员工 avatar 用外部 OSS | Week 2 第一天 grep avatarUrl 实际域名 + 加入 next.config.ts | Week 2 第一天补 |
| R10 | apiFetch 25 处迁移没覆盖 server-side fetch | 误把 app/api/ 内的 fetch 也改成 client | F3 task 内明确"仅 components/ + app/(app)/" | Week 1 处理 |

---

## 被推迟到 V0.2 的清单

参考 `DELIVERY.md §2 延期表`，结合 5-15 现实补充：

### DELIVERY.md 已声明的 V0.2

- M4 完整：AI 审阅 Inngest 函数（W1 已加 retries，但完整功能仍 V0.2）
- M5 完整：A2A 死循环检测 + 外部 A2A RPC
- 完整 RBAC 自定义角色 + 成本预算 UI（W2 仅做 MVP token 卡片，完整版 V0.3）
- SSO 完整链路 / 对话追溯页强化 / Skill 管理高级版 / 知识库 PDF+URL+Notion+飞书入口
- Project 动态组织高级版

### 本路线图新决定推迟到 V0.2 的

| 4-27 编号 | 任务 | 推迟理由 |
|---|---|---|
| architecture P2 | db schema 拆 `sop_nodes` / `sop_edges` 替代 jsonb（2 天含迁移） | 大改 + 不影响 6-25 部署 |
| code-debt P2-2 | vitest 完整覆盖（仅 W4 起 15 个测） | 8 周内不足以建完整测试体系 |
| architecture P1 | 19 个写操作迁移到 server action | 与 6-25 西鸣验收无关 |
| code-debt P1-3 | settings tabs 三件套抽 `<ListSection>` 共享原子 | UI 微调，验收期慎重 |
| architecture P2 | `lib/a2a/` rename → `lib/messages/` | 已在 Week 4 W4-3 决定改文档/保持 |
| performance P3-2 | 全量 next/image 重构（W2/Week 5-6 仅做 AgentAvatar + 西鸣相关 hot 路径） | 边际收益 |
| 综合视图 §五 | mem0ai / @a2a-js/sdk 真接入（已在 W1 选择删依赖） | 等 V0.5 走 Google A2A 完整 RPC |

### V0.2 sprint 范围（4 周）建议

按 DELIVERY.md V0.2 4 周排期：
- Week 1：SOP 编辑器高级版（node-registry 应用 + 自定义节点 + 协同编辑）
- Week 2：Skill 管理高级版 + 知识库多源（PDF/URL/Notion/飞书）
- Week 3：对话追溯页强化 + Project 动态组织
- Week 4：HITL 点 12（知识库入库审核 UI）+ 收尾测试

---

## 总耗时归并

| 阶段 | 工作日 | 备注 |
|---|---|---|
| Week 1 P0 收尾 | 5 工作日（并行 1.5 工作日） | 4 worktree |
| Week 2-3 P1 精选 14 项 | 10 工作日（部分并行） | — |
| Week 4 P2 选 10 项 | 5 工作日 | — |
| Week 5-6 P1 剩 + 西鸣部署 | 10 工作日 | 含 W5-8/9/10 西鸣资产 |
| Week 7 验收期守护 | 5 工作日 + 2 天 buffer | — |
| Week 8 续约准备 | 5 工作日 | — |
| **合计** | **40 工作日（8 周）** | 与合同窗口完全匹配 |

---

## 关键提醒

1. **5-22 是闸口而非死线**。如果 W1 滑 1-2 天，立刻砍 W2 类别 C 的 4 个项（W2-11/12/13/14）保住西鸣体验类。
2. **Week 5-6 严禁开新功能 PR**。所有改动必须服务 6-25 部署。任何"顺手优化"先写到 V0.2 backlog。
3. **Week 7 是真验收期**：reactive > proactive，对西鸣每日反馈快速响应即可，不要再做大 refactor。
4. **vitest 在 Week 4 装好**：Week 5-6 拆巨型组件前每个组件至少先有 1 个 smoke test（不然回归全靠 PM 手动点）。
5. **DB 索引（W1 T1）+ Inngest retries（W1 T2）+ token alert（W2-13）是 3 个必须在 6-25 前到位的"保命件"**，缺一个西鸣验收期出事就是大事。
