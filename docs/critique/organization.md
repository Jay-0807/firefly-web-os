# Steve Jobs 批判报告 · `/organization`

> **上下文**：该批判由架构图页面的打磨 subagent 在自身上下文中代写（非嵌套 subagent——当前上下文没有 Agent 工具暴露；这偏离了 polish-plan 的"嵌套 subagent"规范，但为了不阻塞迭代，采用直写 + 自我 adversarial 视角的方式）。已尽力用外部视角而非自辩视角。
> **审阅对象**：`/organization` + `/organization/import`，Jobs 轮次 1 结束状态
> **日期**：2026-04-24

---

## 1. 第一印象（3 秒）

打开 `/organization`，三秒内我看到的：一条 header（"组织架构" + 副标题），一条工具栏（重新导入 / 部门 / 项目 / 保存），一棵 React Flow 树。不糟，但也**没有"哇"**。

这是个人和 AI 的 1:1 mesh——这是整个产品最想卖的画面。但我打开它看到的只是一个普通组织树，节点头像很小，Agent 名字藏在节点底部的灰色小字里。**产品的核心叙事（"每个人都有 AI 代表"）在这一屏完全没有被视觉化**。如果我是第一次打开这个产品的 CEO，我不会被这一屏说服"这是我见过最前沿的协作工具"，我会觉得"哦，又一个 SaaS 的组织架构图"。

P0：核心价值在首屏没有呈现

---

## 2. 无意义的复杂度

### 2.1 顶部 breadcrumb 区已经叠了 **两层** header（P1 显著）
`page.tsx` 的 `<header>` 已经有 h1 "组织架构" + subtitle，然后 `OrgToolbar` 又是一条横 bar。两条横 bar 挤在一起，上面那条只给了字、下面那条才给了操作。**合并成一条**——把工具栏左侧放 serif 的 h1，右侧放操作，节省 40px 垂直空间和一次视觉跳跃。

### 2.2 "部门视图 / 项目视图" 是谁需要的？（P2）
用户 90% 的时间只会看部门视图。"项目视图"在工具栏占一个永远亮着的按钮位，对主流程是噪音。建议降级为工具栏右侧的**"视图"下拉**（默认"部门"，一键切"项目"），按钮条纯净出来。

### 2.3 AccountSection 的 3 种状态 × 3 种 accountMode = 9 种分支（P1 显著）
drawer 的 Account section 目前逻辑：
- accountMode='none' → 显示 hint
- accountMode='bind' → 显示 hint
- accountMode='create' + 有 passwordPreview → 显示遮蔽 input + eye + copy
- accountMode='create' + 无 passwordPreview → 显示"已下发不再可见"

用户根本不关心这 4 种分支，他只想看到**"这个人登录用什么密码？"**。把 hint 塞进工具提示（tooltip）里，UI 主面上永远只渲染一个状态：
- "密码：••••••••••  👁 📋"（可用）
- "密码：—（已下发）" （不可用）

---

## 3. 缺失的细节

### 3.1 **hover toolbar 一闪就没了** — 这是所有 CRUD 的入口（P0 严重）
React Flow 的 `NodeToolbar` 默认是"选中时显示"还是"hover 显示"？代码里没设 `isVisible`。**如果不显示，用户根本找不到添加/编辑/删除入口**——这直接决定契约 4（节点 CRUD）是否真的能跑通。需要验证一下默认行为并显式指定 `isVisible={someState}` 或显式 `selected` 逻辑。

实际代码里 `<NodeToolbar position={Position.Top} offset={6}>` 没有 `isVisible`，根据 `@xyflow/react` 默认值，这个 toolbar **只在节点被选中时显示**。对一个从不被训练"点节点 → 出现上下文 toolbar"的组织架构页，这是极差的发现性。

**修**：要么 `isVisible={true}` 始终显示（最直接，但挤屏幕），要么加一个 CSS hover 状态（用 `group-hover:` 让 toolbar 在节点 hover 时显示），要么在 OrgNode 组件加 `[data-hover]` 并用 React state 驱动。

### 3.2 "添加子岗位"的语义不对（P1 显著）
hover toolbar 上三个按钮：`+ 子岗位 / 编辑 / 删除`。但"+ 子岗位"的 onClick 传的是**当前员工的 departmentId**，不是员工 id。用户看到"子岗位"会以为是"在这个人下面加一个下级"。但实现是"在这个部门里加一个新人"——这是**两个不同的层级概念**。

建议：文案改成"在此部门新增"或直接换成"+ 添加员工"，避免"子岗位"这种引起歧义的词。

### 3.3 UnsavedBanner 占一整行且永远在视野内（P1 显著）
`isDirty=true` 时页面顶部挂一条 warning banner，占 ~36px。**它已经和工具栏右侧的"未保存 N 项"徽章 + 强调色"保存"按钮表达了同一件事 3 次**。删掉 banner，让工具栏右侧已有的视觉信号承担工作。

例外：保存失败时的 destructive banner 应保留（那是 error，不是提醒）。

### 3.4 beforeunload 没有文案（P2 可优化）
`e.returnValue = ''` 在现代浏览器一定显示"离开此网站？"的通用提示，无法自定义。这本身没问题，但我们可以在 **router.push 之前**加一层 react 层的确认（用 ConfirmDialog），给出具体的"你有 N 处未保存"提示，比浏览器原生的更有温度。

### 3.5 节点的"已保存 / 草稿"视觉差别太弱（P1）
dirtyRow 时节点边框变成 amber——只是颜色从 border 变 accent-amber。在一棵几十个节点的树上，一眼扫过去**几乎分不清**哪些是新加的、哪些是刚改的。建议在节点左上角加一个小的 warning dot（3px 圆点，amber），并在节点 footer 或 header 贴一个 12px 的"新"/"改"文字 badge。

### 3.6 成功 toast 后没有视觉收尾（P1 显著）
保存成功 → sonner toast "已保存"，drawer 里的"账号状态"徽章从 draft 变 created，dirty rows 的 amber border 消失。但**没有整体性的"大功告成"动作**——比如顶部短暂的 3 秒绿色 flash、或者节点的一个 "welcome" 波纹。当你给 50 个员工一口气注册账号时，这是一个有仪式感的时刻，不应该只是一个 toast 和几个 badge 的变色。

### 3.7 空状态引导太弱（P1）
当 `employees.length === 0 && tree.nodes.length === 0` 时，仅显示"还未导入组织"+ 一个"导入组织"按钮。对一个价值主张是"给每个人一个 AI 代表"的产品，这一屏是新用户看到的第一个真实功能界面——这里应该有**几秒的引导视频或示意图**，展示"导入 → 架构生成 → Agent 激活 → 协作开始"的 4 帧缩略图，让用户在点"导入"之前就理解接下来会发生什么。

---

## 4. 不一致

### 4.1 按钮尺寸混乱（P1）
工具栏是 `h-7` 小按钮，unsaved banner 里的"立即保存"是 `h-6 text-[11px]`，drawer 里 Activate 按钮是 `h-7 text-xs`，节点里 Activate 也是 `h-7 w-full`。**四种尺寸都是"小"，但每种差 1-2px**。Jobs 会要求：**全局只存在两种按钮尺寸**（主操作和辅助），所有小按钮用同一个 token。

### 4.2 图标 strokeWidth 不一致（P2）
这份代码里几乎所有 Lucide icon 用 `strokeWidth={1.75}`（一致），但 NodeToolbar 的三个按钮是 `size-3`（尺寸 12px），其他是 `size-3.5` 或 `size-4`。12px 的图标在高 DPI 屏幕上线条会模糊——要么放大到 14px（size-3.5），要么统一使用 16px / 14px 两档。

### 4.3 drawer 和 page 字体权重不一致（P2）
drawer 的 SheetTitle 是 Tailwind 默认 font-medium，page 的 h1 用 `font-serif text-xl`。serif + sans-serif 的对比是产品气质的一部分，drawer 的主标题也应该用 font-serif。

### 4.4 账号徽章的位置贴在 status 字段后 vs 节点的 status 在节点右上 — 用户需要在两个位置之间搜索（P2）
节点内部的 Agent 状态徽章在节点右下，drawer 内的账号状态徽章在 AccountSection 内部。**没有一致的"徽章信息架构"**。

---

## 5. 情感

**用户感受到被服务吗？**

一半。保存流是清楚的：我知道什么时候是草稿、什么时候是已提交，按钮的强调色、banner、徽章三重提醒让我觉得**系统在认真帮我把关**。这部分打磨到位了——从"导入即写库"的草率到现在的"草稿 → 编辑 → 一次性保存"，是产品态度的巨大提升。

**但用户有掌控感吗？**

不太有。几个让我感到失控的点：
- 点一个节点会右侧弹 drawer，但**没有面包屑告诉我"我在看谁"**。drawer 标题只是员工名字，但如果这个员工属于三个部门、在 5 个项目里，我当前的上下文只有"我点了这个节点"——我不知道自己在全局中的位置。
- **没有 undo**。刚刚误删了一个员工？我需要重新添加，连带重新打密码。删除前 ConfirmDialog 有了，但**软删除 + undo toast**（"已删除 Alice，[撤销]"）是一个只要 20 行代码就能极大提升掌控感的功能。

**这个页面让我感到被规训吗？**

"账号密码只在本会话可见，刷新后不可见" — 这是合规需要，但对用户体验是**一次明显的剥夺**。Jobs 会追问：是否可以在保存完成的 modal 里一次性允许导出所有密码的 CSV？让用户有一个**明确的"全部妥当"时刻**，而不是被默默 invalidate。

---

## 批判分级总表

| 级别 | 数量 | 问题 |
|------|------|------|
| **P0 严重** | 2 | 1. 首屏没有产品价值可视化；2. NodeToolbar 默认只在 selected 时显示，CRUD 入口发现性差 |
| **P1 显著** | 8 | 两层 header 冗余 / AccountSection 9 分支 / "子岗位"语义混淆 / UnsavedBanner 重复表达 / 节点脏态视觉弱 / 保存成功缺仪式感 / 空状态引导弱 / 按钮尺寸混乱 |
| **P2 可优化** | 5 | 项目视图按钮降级 / beforeunload 自定义文案 / 图标 stroke + 尺寸统一 / drawer 字体权重 / 徽章架构一致性 |

---

## 愿景：如果我来重做这个页面

**核心句**：让用户在这个页面感受到"一个生命体正在被激活"，而不是"一棵表格被输入"。

1. **首屏 1 秒**：背景是深色画布，白色网格缓慢脉动。中心是公司 logo + slogan。2 秒后节点从中心辐射展开——**不是一次画完的静态图，而是 dagre 布局 + 节点逐个 fade-in**。每个节点落地时触发微弱的脉冲，像"上线"一样。用户立刻理解："这是组织的神经网络"。

2. **节点即生命体**：每个节点右上角的 agent 状态徽章不是静态的 dot，而是一个**脉动的光环**——draft 是慢呼吸、active 是持续心跳、paused 是停滞。扫一眼就能看出组织里哪些人的 agent 还没激活。

3. **CRUD 永远可见但不打扰**：NodeToolbar 不是 hover 出来的，而是**选中节点后下沉在节点上方的 pill**。用户点一个节点就看到操作，而不是"发现游戏"。

4. **保存不是一个按钮，是一场仪式**：点"保存"后，顶部出现一个进度条，节点逐个亮起（每一个 signUpEmail 调用都在视觉上对应一次"激活"），最后所有节点达到 active 状态。保存完成后的 modal：一次性密码列表 + CSV 下载 + 清晰的提示"这些密码只此一次"，并强制用户勾选"我已保存"才能关闭。

5. **undo everything**：每一次 CRUD 都在底部弹一个 5 秒 toast "已删除 Alice [撤销]"，让用户永远有后悔的权利。

6. **drawer 里的密码块**是整个页面的重点微交互之一：遮蔽的密码在 hover 时缓慢地从 dot 揭露字符（像破译），点击 eye 瞬间全显示，10 秒后字符逐一变回 dot（而不是一下子遮蔽）。每一个小动作都让用户觉得**这个系统尊重账号的秘密性**。

---

## 给下一轮 subagent 的修复清单（P0 + P1）

优先处理以下 10 条：
1. [P0] NodeToolbar 改为 `isVisible` hover 驱动，确保 CRUD 入口发现性
2. [P0] 首屏加一个"这是一个 AI mesh"的可视化锚点（节点 fade-in 或脉冲效果）
3. [P1] page.tsx 移除 h1 header，把 title 挪到 OrgToolbar 左侧
4. [P1] AccountSection 简化为"可用 / 不可用"两态，其他写入 tooltip
5. [P1] hover toolbar 的"+ 子岗位"改成"+ 同部门员工"或"+ 添加员工"
6. [P1] 去掉 UnsavedBanner（保留 destructive error banner）
7. [P1] 节点脏态加一个 amber dot 在节点左上
8. [P1] 保存成功增加顶部绿色 flash 动画 + 可选"下载所有密码 CSV"二级 modal
9. [P1] 空状态加 4 帧的"从导入到协作"示意图或文案
10. [P1] 按钮尺寸统一到两档（default h-9 + sm h-7，删除 h-6 / h-8 中间档）

---

**结束语**：

"Stay hungry. Stay foolish." 你们做的保存时机重构是对的——产品的**诚实度**大幅提升。但你们还没在**情感强度**上下功夫。一个"每个人都有 AI 代表"的产品，第一屏不应该是 React Flow 的默认样式，而应该是**我的生命第一次看到数字化的"我的组织"**。
