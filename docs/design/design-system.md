# Design System — Firefly 萤火虫（内部代号 E-Commerce-MultiHuman-MultiAgent-OS）

> 项目视觉真值标准。来源：`docs/plans/2026-04-24-e-commerce-mhma-os-ui.md §2`，通过 `web/app/globals.css` `@theme` 落地 tokens。

## 1. 风格与主张

- **风格参考**：Paperclip（企业级 SaaS dashboard）+ Linear（清晰 issue/kanban）+ Claude Code（对话 UI）
- **配色主张**：Anthropic/Claude 官方品牌色（温暖米色 + 橙色主调）
- **图标库**：**唯一来源 Lucide Icons**（`lucide-react`）。禁止在 UI 文本节点使用 emoji

## 2. 设计原则

1. 信息密度高但层级清晰
2. 温暖而不失专业
3. HITL 强视觉提示
4. 所有 agent 元素带"人味"（Agent 始终显示 owner 员工头像 + 名字）
5. "这不是工具，是组织"——视觉隐喻强调 mesh

## 3. 颜色

所有色值必须通过 CSS 变量引用，**禁止硬编码十六进制**（除 `globals.css` `@theme` 块本身）。

| 角色 | Token | 用途 |
|---|---|---|
| primary | `--color-claude-orange` #D97757 | 主 CTA、链接、激活态 |
| primary-hover | `--color-claude-orange-hover` #C15F3C | 深一档 |
| background | `--color-claude-cream-light` #FAF9F5 | 主背景 |
| surface | `--color-claude-cream` #F4F3EE | 卡片、二级面板 |
| foreground | `--color-claude-ink` #141413 | 主文字 |
| muted-foreground | `--color-claude-gray-mid` #B0AEA5 | 次要文字 |
| border | `--color-claude-gray-light` #E8E6DC | 分割、边框 |
| accent-blue | `--color-accent-blue` #6A9BCC | 信息类、inform |
| accent-green | `--color-accent-green` #788C5D | 成功、通过 |
| accent-red | `--color-accent-red` #C94F4F | 错误、退回、死循环 |
| accent-amber | `--color-accent-amber` #D9A44E | 警告、待审批、脏态 |

## 4. 字体

| 层级 | Tailwind class | 规则 |
|---|---|---|
| Page h1 | `font-serif text-lg leading-tight tracking-tight` | **所有页面顶部标题** |
| Section h2 | `text-base font-semibold` | 主要分区 |
| Card title | `text-sm font-medium` | 卡片内标题 |
| Body | `text-sm` | 默认正文 |
| Meta/hint | `text-xs text-muted-foreground` | 次要信息 |
| Caption | `text-[11px]` | 最小提示 |
| Monospace | `font-mono` | 代码、邮箱、模型 ID |

字体族（通过 @theme）：
- `--font-sans: 'Inter', system-ui, sans-serif`
- `--font-serif: 'Lora', Georgia, serif`
- `--font-mono: 'JetBrains Mono', 'Fira Code', monospace`

## 5. 按钮

**只存在两档尺寸**。删除 h-6 / h-8 / 其他中间档。

| 用途 | Tailwind class |
|---|---|
| 主操作 / default | 默认（`h-9 px-4`，shadcn Button `size='default'`） |
| 工具栏 / tab / 次要 | `size='sm'`（`h-7 px-2.5`） |
| Icon-only | `size='icon'`（`h-7 w-7` 或 `h-9 w-9` 对应上面两档） |

## 6. 图标（Lucide）

- **唯一库**：`lucide-react`
- **默认 `strokeWidth={1.75}`**（**例外**：空态大图标用 `strokeWidth={1.5}` 更轻盈）
- **尺寸**：
  - 行内 / 按钮内：`size-3.5`（14px）
  - 单独图标：`size-4`（16px）
  - 小指示点（状态 badge 内）：`size-3`（12px）
  - **空态大图标**：`size-5`（20px）+ `strokeWidth={1.5}`

## 7. 圆角

| 元素 | class |
|---|---|
| 按钮 | `rounded-md` (6px) |
| 卡片 / 对话框 | `rounded-lg` (8px) |
| Badge / dot | `rounded-full` 或 `rounded-sm` (4px) |
| Dialog outer | `rounded-xl` (12px) 允许 |

**禁止**：随意使用 `rounded-2xl` / `rounded-3xl`，除非 ui.md 明确指定场景。

## 8. 阴影

| 层级 | class |
|---|---|
| 卡片静态 | `shadow-xs` |
| 卡片 hover / 弹出 | `shadow-sm` |
| Dialog / drawer | `shadow-md` |
| 下拉菜单浮层 | `shadow-lg` |

## 9. 间距

使用 Tailwind 默认 spacing scale（4px 为基准）。高密度企业 dashboard 偏紧凑：
- 组件内 padding：`p-2` / `p-3` 常用
- 卡片 padding：`p-4` / `p-5`
- 页面边距：`px-4` 或 `px-6`
- 顶部工具栏高度：统一 `h-14`

## 10. 状态三元组（所有列表/详情/表单必须齐全）

| 状态 | 视觉 |
|---|---|
| Loading | `<Skeleton />` 或 `<Loader2 className="animate-spin" />`（不留白） |
| Empty | 居中 Lucide icon（size-5, stroke 1.5） + 标题 + 引导文案 + CTA |
| Error | destructive 色 banner + 可读 error message + 重试按钮 |

## 11. Do's and Don'ts

### Do
- 用 `var(--color-*)` 引用色值
- 用 Lucide icon + strokeWidth=1.75
- 用 `font-serif` 仅限 h1
- 按钮尺寸只用 default / sm / icon 三种
- 空态大图标 size-5 + stroke 1.5

### Don't
- ❌ 硬编码 `#HEX` / `rgb()` / `hsl()` 在组件里（除 `globals.css`）
- ❌ 在 UI 文本节点使用 emoji（白名单：i18n JSON / 注释 / UGC 展示）
- ❌ 按钮用 `h-6` / `h-8` 中间档
- ❌ 随意 `rounded-xl` / `rounded-2xl`
- ❌ 空态只放一段文字（必须有图标 + 引导）
