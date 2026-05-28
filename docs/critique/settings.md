# Settings 页面批判（Steve Jobs 视角）

你们交给我的不是"组织设置"，是一个四格 CRUD 后台。标题写着"设置"，心里想的却是"表"。打开的瞬间我就知道：这是工程师按数据库表建的 tab——members, departments, projects, organizations——逐行 map 到 UI。这不是产品思维。

## 1. 第一印象——定位错位 [P0]

`page.tsx:31` `defaultValue="members"`，落地就是一张名片墙。可"组织设置"的心智模型不是"谁在这里"，而是"这里怎么运转"。更致命的是：tab 顺序（成员 / 部门 / 项目 / 组织）把**最能代表整体身份的"组织"挤到最后**（`page.tsx:33-36`），而"组织"tab 又恰恰是最空的——`organization-tab.tsx` 全文 33 行，只读展示 name + slug（`organization-tab.tsx:18-19`）。用户打开设置想改 logo、改时区、改品牌名，发现只能看——这是羞辱。

## 2. 无意义的复杂度——IA 与其他页重叠 [P0]

Departments tab 里已经有一棵树（`departments-tab.tsx:91-133`，递归 `DeptTree`）。但整个产品还有一个"组织架构"页面（org-chart）也画树。**同一个对象，在两个地方用两种可视化、两套编辑入口，职责边界不清**。MECE 原则被破坏：改一个部门名，在哪里改？在这里改，树会刷新吗？用户被迫建立两套心智模型。应当**合并**——架构页是"看 + 结构编辑"，设置页只保留"属性编辑"入口（或彻底取消 departments tab，改为架构页内联）。

Projects tab（`projects-tab.tsx:65-91`）和未来必然存在的"项目列表页"同理——卡片、状态徽章、点击进编辑——这根本不是"设置"，是项目管理主视图。

## 3. 缺失的细节——契约没兑现 [P0/P1]

- **成员管理缺"重置密码"和"重新发送邀请"入口**。`EditDialog`（`members-tab.tsx:227-274`）只有姓名/邮箱/职位/角色/归档——管理员日常高频动作全部缺失 [P0]。
- **契约要求"密码修改需输入旧密码""删除账户需输入账户名确认"**——settings 里连"我的账户"tab 都没有，更别说确认控件。危险操作目前只有一层 ConfirmDialog（`members-tab.tsx:262-271`），没有"输入姓名确认"这种二级防线 [P0]。
- **保存时机不一致**。Dialog 内是批量保存（点 Save 才提交，`members-tab.tsx:196-207`），但角色选择用的是即时按钮组视觉（`members-tab.tsx:157-163`）——用户看到像 toggle 的按钮，以为点了就生效，其实要再点 Save。契约要求一致，当前是隐性陷阱 [P1]。
- **无审计日志入口**。谁归档了谁？谁改了角色？在一个"多人多 Agent"协作平台里，这是 P0 级缺失。
- **API keys / webhooks / 集成 完全没有**。对一个 agent 平台，这是生存线不是加分项 [P1]。

## 4. 不一致——模板化不够 [P1]

三个 EditDialog（members/departments/projects）长得像但各自手写：按钮顺序、destructive 按钮位置、字段间距 `space-y-3` 一致但 Footer 布局随机（`members-tab.tsx:247-260` vs `projects-tab.tsx:211-224`）——**危险按钮和主按钮在同一行，中间只隔一个 Close，视觉张力冲突**。`Field` 函数在 3 个文件里重复定义（`members-tab.tsx:277`, `departments-tab.tsx:314`, `projects-tab.tsx:241`）——不是 DRY 问题，是"没有统一 FormDialog 模板"的信号，所以永远无法保证一致。

## 5. 情感——管理者没有力量感 [P1]

现在是"员工自助办事大厅"。没有组织 logo、没有成员总数的仪表盘感、没有"这是我的工作场所"的归属感。危险操作和日常操作挤在同一个 Footer 里（`departments-tab.tsx:284-297`），destructive 按钮只是加了红字——**没有视觉隔离，没有 Danger Zone 区块**。GitHub 二十年前就知道把删除仓库放进独立的红色边框区。

---

## P0 + P1 清单（≤6 条）

1. **[P0]** 重构 IA：取消或合并 departments tab（与 org-chart 重叠）；把 organization tab 升级为含品牌、时区、locale、logo 的"工作区身份"首屏，并作为默认 tab。
2. **[P0]** 成员 EditDialog 补齐高频操作：**重置密码、重新发送邀请、查看审计记录**三个入口。
3. **[P0]** 新增 "我的账户" tab（或独立路由）：密码修改（需旧密码）、删除账户（输入账户名确认）——契约硬要求。
4. **[P0]** 新增 Audit Log tab（或在各对象详情内嵌时间线）：多人协作平台无此即不可交付。
5. **[P1]** 抽 `FormDialog` + `DangerZone` 模板，三处 EditDialog 改用；destructive 按钮独立分区，与 Save/Close 物理隔离。
6. **[P1]** 统一保存时机：所有字段要么全部批量（点 Save 生效），要么全部即时（带 toast 反馈）——当前角色按钮组的即时视觉是陷阱。
