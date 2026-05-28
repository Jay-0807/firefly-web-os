---
phase: 5b
created: 2026-05-23
gan: light (self-check)
empty_error_loading_three_state: enforced
a11y_baseline: WCAG_2.1_AA
status: completed
patched_at: 2026-05-24
patched_by: vault-patch-B (orchestrator)
adrs_applied: []
---

> [patched-2026-05-24]：本文 §2.1 容器组件路径已基本对齐 firefly 现有 `app/` 结构（R4 部分修过）。§2.2 任务卡相关组件 W1 Day 0 需 verify 与 firefly 现有 `components/workflows/` 是否重叠（如已有任务相关组件则复用，不重建）。§5 a11y / §7 SSR 策略对 firefly 现有 `use-event-stream.ts` 兼容，保留。

# Phase 5b — UI 技术 Spec

## §1. Design system（基于 firefly 现有）

| 维度 | 选型 | 备注 |
|---|---|---|
| 组件库 | **@radix-ui/* primitives** | package.json 已有 7 个 radix 包 |
| 风格 | **shadcn/ui 风格** | `components.json` 文件存在，confirm 已 setup |
| 样式 | **TailwindCSS**（推断） | postcss.config.mjs 存在 + 与 shadcn 一致 |
| 图标 | **lucide-react** | package.json 已有 |
| 表单 | **react-hook-form + @hookform/resolvers** | 已有 |
| 工具 | **clsx + class-variance-authority** | 已有 |

**V1 PlanA 不引入新 dep**，全部基于上述。

---

## §2. V1 PlanA 新增组件清单

### 2.1 容器组件（页面级 - R4 修正：任务卡在执行中心）

| 组件 | 路径 | 职责 |
|---|---|---|
| `WorkspaceLayout` | `app/(workspaces)/layout.tsx` | 3 工作区共享 header / nav |
| `ExecutionCenterPage` ★ | `app/(workspaces)/execution/page.tsx` | **任务卡列表（默认页，80% 入口）** |
| `TaskCardDetailPage` | `app/(workspaces)/execution/tasks/[id]/page.tsx` | 任务卡详情 |
| `TaskCardCreatePage` | `app/(workspaces)/execution/tasks/new/page.tsx` | 新建任务卡 |
| `NotificationsPage` | `app/(workspaces)/execution/notifications/page.tsx` | 飞书通知中心 |
| `CasesArchivePage` | `app/(workspaces)/execution/cases/page.tsx` | 案例沉淀库 |
| `AgentMonitorsPage` | `app/(workspaces)/execution/monitors/page.tsx` | Agent 监控 |
| `ForceHumanAuditsPage` | `app/(workspaces)/execution/audits/page.tsx` | 强制人工审计 |
| `JudgmentCenterPage` | `app/(workspaces)/judgment/page.tsx` | **业务规则中心（不是任务卡）**|
| `BusinessRulesDetailPage` | `app/(workspaces)/judgment/rules/[id]/page.tsx` | 规则详情 + 阈值编辑 |
| `JudgmentSamplesPage` | `app/(workspaces)/judgment/samples/page.tsx` | 判断样本沉淀 |
| `JudgmentAssetsPage` | `app/(workspaces)/judgment/assets/page.tsx` | 公司判断资产 |
| `DataCenterPage` | `app/(workspaces)/data/page.tsx` | 数据中心 |

### 2.2 任务卡相关（核心组件）

| 组件 | 文件 | Props 草稿 |
|---|---|---|
| `TaskCard` | `components/task-card/task-card.tsx` | `{ taskId: string, mode: 'list' \| 'detail' }` |
| `DataLayerSection` | `components/task-card/data-layer.tsx` | `{ snapshots: DataSnapshot[] }` |
| `JudgmentLayerSection` | `components/task-card/judgment-layer.tsx` | `{ chips: Chip[], currentHandoff?: string }` |
| `ExecutionLayerSection` | `components/task-card/execution-layer.tsx` | `{ notifications: Notification[], archived: boolean }` |
| `Chip` | `components/task-card/chip.tsx` | `{ agent, skill, status, confidence, rulesUsed, onExpand, onRerun }` |
| `ChipRuleInlineEdit` | `components/task-card/chip-rule-inline-edit.tsx` | `{ ruleId, currentThreshold, scope: 'global' \| 'task-override', onConfirm }` |
| `HandoffRecommend` | `components/task-card/handoff-recommend.tsx` | `{ from, to, contextSummary, onConfirm, onManual }` |
| `HumanCheckpoint` | `components/task-card/human-checkpoint.tsx` | `{ taskId, step: 7, options, onSubmit, summaryProps }` |
| `ForceHumanOptionChip` | `components/task-card/force-human-option-chip.tsx` | `{ trigger, options, onSelect }` |
| `TaskCardComments` | `components/task-card/comments.tsx` | `{ taskId, comments[], canEdit }` |

### 2.3 工作区导航

| 组件 | 文件 |
|---|---|
| `WorkspaceTopNav` | `components/workspaces/top-nav.tsx` |
| `TaskQuickCreate` | `components/workspaces/task-quick-create.tsx` (顶部"我要做..." 输入框) |
| `NotificationsBell` | `components/workspaces/notifications-bell.tsx` |
| `UserMenu` | `components/workspaces/user-menu.tsx` |

### 2.4 子工作区辅助组件

| 组件 | 文件 |
|---|---|
| `DataSourceStatusBadge` | `components/data-center/source-status-badge.tsx` |
| `FieldSpecCard` | `components/data-center/field-spec-card.tsx` |
| `AgentMonitorCard` | `components/execution-center/agent-monitor-card.tsx` |
| `FeishuNotificationItem` | `components/execution-center/feishu-notification-item.tsx` |

---

## §3. 三态强制（empty / error / loading）

V1 每个数据驱动组件**必须**显式实现 3 态。

### 3.1 任务卡列表（JudgmentCenterPage）

| 状态 | UI |
|---|---|
| Loading | 5 张 skeleton card（pulse 动画）|
| Empty | "🎉 今天没有待处理任务卡" + [+ 新建任务] 按钮 |
| Error | "拉取任务列表失败" + [重试] + 错误 ID（联系开发）|

### 3.2 任务卡详情（TaskCardDetailPage）

| 状态 | UI |
|---|---|
| Loading | 三层 section 各自 skeleton |
| Empty | N/A（详情页 task_card_id 已知必然有数据，404 走 not-found.tsx）|
| Error | 三层各自 error boundary，单层失败不影响其他层 |

### 3.3 chip（每个 chip 独立三态）

| 状态 | UI |
|---|---|
| Loading（Skill 跑中）| ⏳ 旋转 icon + "Skill X 处理中... (N s)" |
| Empty / Pending | ⌛ 灰色 chip + "待开始" |
| Error（Skill 失败）| ❌ 红色 chip + 错误描述 + [重做] |
| Completed | ✅ 绿色 / 黄色 / 红色（按置信度）+ 输出摘要 |

### 3.4 数据源接入状态

| 状态 | UI |
|---|---|
| Loading | "..." spinner |
| Empty（未接入）| "🔌 未接入" 灰色 |
| Connected | "✅ 已接入" + 上次拉取时间 |
| Error（失败）| "❌ 拉取失败" + 错误 + [重试] |

---

## §4. 视觉 token（基于 shadcn / 现有 firefly 风格）

### 4.1 颜色

| token | 用途 |
|---|---|
| `--green-500` | chip ✅ 成功 / 高置信度 |
| `--yellow-500` | chip 中等置信度（0.4-0.7）/ 警告 |
| `--red-500` | chip ❌ 失败 / 低置信度（<0.4）/ 强制人工 |
| `--blue-500` | chip ⏳ 处理中 |
| `--gray-400` | chip ⌛ 待开始 / disabled |

### 4.2 间距

| token | 用途 |
|---|---|
| `space-2` (8px) | chip 内 padding |
| `space-4` (16px) | section 间距 |
| `space-6` (24px) | 三层 section 大间距 |

### 4.3 字体

| token | 用途 |
|---|---|
| `text-sm` (14px) | 任务卡正文 |
| `text-base` (16px) | 任务卡标题 |
| `text-xs` (12px) | 时间戳 / 元数据 |
| `font-mono` | 阈值 / 数值 / chip 内的数据 |

---

## §5. a11y 基线（WCAG 2.1 AA）

### 5.1 必须项

- **键盘可达**：tab 顺序合理，所有按钮可 Enter / Space 触发
- **焦点可见**：focus ring 用 `focus-visible:ring-2 focus-visible:ring-blue-500`
- **ARIA 标签**：chip 上加 `aria-label="运营 Agent 完成，置信度 0.84"`
- **对比度**：所有文字 4.5:1 以上（chip 上的置信度数值需要 7:1 大字号）
- **screen reader 友好**：状态变化用 `aria-live="polite"` 区域

### 5.2 关键交互的键盘快捷键（V1 可选）

| 快捷键 | 动作 |
|---|---|
| `Ctrl + K` | 顶部"我要做..." 输入框 focus |
| `J / K` | 任务卡列表上下导航 |
| `Enter` | 打开 focused 任务卡 |
| `A` | 一键通过 chip（仅高置信度）|

---

## §6. 响应式 / 浏览器

- **目标**：V1 PC Web only
- **最小宽度**：1024px
- **容器最大宽度**：1440px（内容居中）
- **浏览器**：Chrome 120+ / Safari 17+ / Edge 120+
- **手机** / **平板**：V1 不支持，加 banner "请使用 PC 浏览器"

---

## §7. 服务端渲染策略

V1 全部页面用 **RSC（React Server Component）默认**：

| 页面 | RSC / Client |
|---|---|
| 任务卡列表 | RSC（静态 SSR + revalidate 30s）|
| 任务卡详情 | RSC（首次）+ 嵌入 client component for SSE chip 状态 |
| 业务规则中心 | RSC |
| chip 实时状态 | client component + SSE (`use-event-stream.ts`) |
| 第 7 步表单 | client component（form state）|
| inline 阈值编辑 | client component |

---

## §8. GAN 自检（7 redlines）

| Redline | 自检 |
|---|---|
| R1 业务规则隐含 | ❌ `BusinessRulesPage` 独立 + chip inline edit |
| R2 人工节点缺失 | ❌ `HumanCheckpoint` 独立组件 + reason 字段强制 |
| R3 数据来源不可溯 | ❌ `DataLayerSection` 每条 [查看快照] |
| R4 A2A 暴露到 UI | ❌ 组件清单零 graph / edge / node |
| R5 n8n 工作流形式 | ❌ 不引入 @xyflow/react |
| R6 Agent 越界 | ❌ `ForceHumanOptionChip` 独立组件 |
| R7 不可测试 | ❌ 每个组件 props 接口清晰 |

✅ Phase 5b 通过自检。

---

## §9. 下一 phase

→ Phase 5.9 文档压缩（INDEX + RULES）
→ Phase 6 任务分解
