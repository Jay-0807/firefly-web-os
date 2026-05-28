# `/skills` 页面批判报告

**评审人**：Steve Jobs（模拟）
**对象**：`web/app/(app)/skills/page.tsx` + `zh.json skills.*`
**时间**：2026-04-24

---

## 1. 第一印象——心智模型模糊 (P0)

打开页面，我看到一张张带 `Sparkles` 图标的卡片，上面写着"sales-cold-outreach"。然后呢？**这是什么？**

`zh.json:314` subtitle 说"Anthropic Agent Skills 规范——可复用能力包"；`zh.json:321` empty body 说"可复用的 playbook——销售话术、代码审查清单、数据分析流程"；`zh.json:323` newDesc 又说"frontmatter + markdown 指令"。

三句话，三个心智模型：**规范 / playbook / markdown 文件**。用户究竟在管理什么？一个 agent 工作手册？一个提示词片段？一个 Anthropic 官方包？卡片正面（`page.tsx:102-127`）只显示名字、描述、source badge、v1、时间——没有任何一条告诉我"这个技能能做什么、谁在用它、什么时候会激活"。

**根本问题**：卡片是文件管理器的思路，不是能力管理器的思路。我点进去之前，应该已经知道"这是张李四写的冷启动销售脚本，绑定了 3 个 agent，上周触发了 47 次"。

## 2. 无意义复杂度 (P1)

**Source tab 四选一** (`page.tsx:70-84`)：all / company / personal / public。这是数据库的 view，不是用户的任务。用户想的是"我的 / 团队共享的"——"personal vs company"其实是一对互斥作用域，`public` 更是只读参考资料。应该合并成：**左侧分组列表（My / Team / Library）**，或者顶部两个 toggle（"仅我的" / "含公共库"）。四个 tab 平铺让 public 看起来和 personal 一样重要，实际上它是完全不同的东西（只读、外部来源）。

**subtitle 的优先级谎言** (`zh.json:314`)：写着"个人 > 公司 > 公共"，但 UI 上看不到任何优先级关系。两个同名技能并存时哪个生效？Badge 颜色（`page.tsx:115`，company=info 蓝、personal=warning 黄、public=outline 灰）只是视觉区分，根本没表达 override 关系。**说了的承诺必须兑现**——要么在卡片上标"已被个人覆盖"，要么删掉这句 subtitle。

**编辑弹窗是裸 textarea** (`page.tsx:368-374`)：`rows=12`、`font-mono`、无预览、无语法高亮、无 frontmatter 字段拆分。这是 2008 年的 WordPress 后台体验。Anthropic Skills 格式有明确的结构（`name`/`description`/instructions body），应该表单化，而不是让用户在一块黑箱里自己写 YAML。

## 3. 缺失的细节 (P0/P1)

按契约清单逐项对照：

- **参数表单实时验证** — 缺失 (P0)。`page.tsx:202-218` save 函数只在 disable 按钮时做 `name.trim() && body.trim()`，名字是否重复、frontmatter 是否合法、body 是否符合 skills 规范，一律没有校验。
- **配置完有试跑按钮** — 缺失 (P0)。编辑弹窗 footer (`page.tsx:377-396`) 只有 Delete / Close / Save 三个按钮。用户写完一个销售技能，**只能保存后跑去工作流页面挂载到 agent 上再触发**——契约明确说"不用跳到工作流"。这是最核心的体验断点。
- **版本历史** — 缺失 (P1)。`page.tsx:120, 356` 只显示 `v{n}`，点不开、看不到 diff、不能回滚。"版本号"变成了装饰。
- **绑定 agent 数量** — 缺失 (P1)。删除技能时 `zh.json:335` 警告"所有绑定的 agent 都会失去此能力"，但用户根本不知道**多少个** agent 被绑定、是谁。删除是盲操作。
- **双用户分层** — 缺失 (P1)。technical user 想编辑 frontmatter 源码，普通用户想可视化配置——单个 textarea 两头不讨好。应该有"表单视图 / 源码视图"切换。

## 4. 不一致 (P1)

- **Badge variant 映射武断** (`page.tsx:115`)：company=info、personal=warning、public=outline。为什么"个人"是 warning（黄色警告色）？个人技能是要警告什么？而编辑弹窗的 DialogDescription (`page.tsx:353`) 里所有 source 都用 `outline`——**同一个技能在列表和弹窗里颜色不一样**。
- **创建弹窗有 scope 选择器，编辑弹窗没有** (`page.tsx:238-253` vs `page.tsx:360-376`)：创建后就无法改作用域。这要么是故意的（应在描述里说明），要么是遗漏。
- **Loader 位置不对** (`page.tsx:87-88`)：`<Loader className="mx-auto" />`，但 Loader 内部 (`page.tsx:164-168`) 已经用了 `flex items-center justify-center`，外层再 `mx-auto` 无效——小问题，但反映没人认真看过加载态。
- **EmptyState 文案和 subtitle 口径不一致**：subtitle 讲"规范"，EmptyState 讲"playbook"，用户就是困惑源头。

## 5. 情感——这是后台，不是工作台

感觉像**打开了数据库管理面板**。Sparkles 图标很可爱，但整个页面传达的是"条目 CRUD"，不是"我在塑造 agent 的能力"。真正打动人的 Skills 页面应该让我感到：

> "这是我给 agent 团队编写的工作手册。这条是销售部的冷启动脚本，已被 Alex 和 Jordan 两个 agent 激活，上周帮他们接触了 47 个潜在客户。"

现在我看到的是：
> "条目。条目。条目。v1。v1。v2。"

缺了**温度**。缺了**作用**。缺了**关系**。

---

## P0 + P1 清单

1. **(P0) 编辑弹窗内置 Run/试跑**——输入样例 context → 展示模型输出，不要跳页。
2. **(P0) 统一心智模型**——subtitle、EmptyState、newDesc 三处文案统一为一句话，"技能 = 可绑定到 agent 的能力包（markdown 指令）"。
3. **(P0) 表单校验 + 重名检测**——name 必须符合 slug、提交前查重；frontmatter 缺失时明确报错，不靠 button disabled 兜底。
4. **(P1) 卡片显示"绑定的 agent 数 + 最近触发"**——把死的目录变成活的仪表盘。
5. **(P1) 合并 source tab 为 2 组分组**："我的 / 团队"作为编辑区，"公共库"作为只读参考独立入口；badge 颜色服务于 override 关系（被覆盖时打标），不是随机调色板。
6. **(P1) 版本历史 + 删除影响面**——`v{n}` 可点开看 diff 和回滚；删除确认里具体列出会失能的 agent 名字。
