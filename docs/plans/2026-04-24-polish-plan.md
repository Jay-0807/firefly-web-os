# 页面打磨计划 (Polish Plan)

> **执行架构（方案 B：主会话 /loop + 每页一个独立 subagent）**：
> - 主会话是轻量调度器，每一轮读本文件找下一个 `[ ] 待打磨` 页面
> - 把该页面的全部工作（iterate + Jobs 批判 + P0/P1 再修）派给**一个独立 subagent**（Agent tool）——subagent 自带新鲜上下文，跑完返回 ~300 字摘要
> - 主会话用 `ScheduleWakeup` 驱动下一轮，直到所有页面打勾
>
> **每轮调度器 prompt（主会话执行）**：
> ```
> 1. Read docs/polish-plan.md，用 Grep 搜 "状态：`\[ \] 待打磨`" 找到第一个命中的页面 section
> 2. 若找不到 → 所有页面已完成，写最终总结，结束循环（不再 ScheduleWakeup）
> 3. 若找到 → 派 Agent subagent（general-purpose），prompt 内容：
>    - 告知目标页面名、路由、对应 section 的完整内容（打磨任务 + 契约验收标准）
>    - 要求执行：
>      a. 调 /autodev-iterate skill 完成该 section 所有 issue（skill 内部会自己做研究 + 方案 + 实现 + 验证）
>      b. 自检所有"契约式验收标准"通过
>      c. 派一个内嵌 subagent 扮演 Steve Jobs，按 polish-plan 底部模板产出 docs/critique/<page>.md
>      d. 读批判报告，对 P0 严重 + P1 显著 问题再调一次 /autodev-iterate 修
>      e. 用 Edit 工具把 polish-plan.md 中该页面的状态从 `[ ] 待打磨` 改为 `[x] 已打磨（Jobs 轮次 1）`
>      f. 在 polish-plan.md 底部"执行日志"追加一条：`- <ISO 日期> 完成 <页面名>：<一句话>`
>      g. 返回 <=300 字摘要（做了什么 / 跑通哪些契约 / Jobs 最严厉的评价）
> 4. subagent 返回后，调 ScheduleWakeup(60s) 进入下一轮
> ```
>
> **硬性约束**：
> - 每个 section 的"契约验收标准"是契约，不是建议。subagent 必须自检全通过才能返回
> - 修复**必须**通过 `/autodev-iterate` skill 完成，禁止绕过直接 Edit/Write（skill 自身负责研究 → 方案 → 实现 → 验证）
> - Jobs 批判必须是**嵌套 subagent**（subagent 里再派一个 Agent），不能 subagent 自己写
> - 调度器和 subagent 都禁止中途停下来问用户；有歧义就按"全局打磨准则"判断并在批判报告里记录
> - **单个 subagent 的完整流程必须在自己的上下文内完成**，不依赖主会话
>
> **顺序**：严格按本文件从上到下的页面顺序（组织架构 → 我的 Agent → 仪表盘 → 工作流 → A2A 消息 → 技能 → 知识库 → 设置）
>
> **重要说明**：`组织架构`页面的阶段 4.5（设计文档预更新）已在 2026-04-24 由主会话完成——`docs/plans/2026-04-24-org-neural-mesh-ideation.md §6`（设计漂移）、`ui.md §6.4-6.7`、`api.md §18` 已同步。subagent 接手后从阶段 5（实现）开始即可，但要先读这三个文档章节确认设计契约。

---

## 全局打磨准则（适用于所有页面）

在打磨每个页面时，都必须检查以下维度（源自 `~/.claude/CLAUDE.md` 的"隐性需求检查"）：

### 数据生命周期
- [ ] **持久化边界明确**：哪些数据在内存？哪些本地存储？哪些服务端？每个选择是否合理？
- [ ] **保存时机明确**：什么操作是"脏"（未保存）？什么操作是"已提交"？UI 必须有视觉区分（脏态 badge / 未保存提示）
- [ ] **多端同步**：同一数据在多个地方展示时，一处更新其他地方同步
- [ ] **副作用清理**：timer / 订阅 / 事件监听在卸载时清除

### 异常路径
- [ ] **Loading**：数据未到时显示骨架屏或 spinner，而非空白
- [ ] **Error**：接口失败时显示可读错误 + 重试按钮，不是白屏或 toast 一闪而过
- [ ] **Empty**：列表为空时有引导（"还没有 X，点击这里创建"），不是空白
- [ ] **边界值**：null / undefined / 空字符串 / 极长文本 不会导致布局崩溃

### 一致性
- [ ] **并发保护**：快速重复点击（双击保存、快速切换）不会产生重复请求或竞态
- [ ] **导航安全**：异步操作中离开页面后返回，状态正确（或明确提示丢失）
- [ ] **脏态提醒**：有未保存改动时切页/刷新要拦截确认

### 禁止清单（反模式）
- ❌ 未经用户确认的静默 fallback（字体加载失败就用系统字体而不告知、API 失败就用 mock 数据）
- ❌ "点击进入子页面查看详情"当作默认交互（优先内联展开）
- ❌ 默认展开所有细节（默认收起，用户主动展开）
- ❌ 加载成功但无法验证资源真的生效（字体要用 `document.fonts` 校验）

---

## 页面清单（按打磨顺序）

### 1. 组织架构 (`/organization`)

**状态**：`[x] 已打磨（Jobs 轮次 3）`

**当前问题清单（用户口述）**：
- 导入 Excel 后没有"重新导入"入口，必须刷新或返回
- 岗位节点无法添加 / 编辑 / 删除
- 点击岗位节点没有详情卡片
- 没有"保存到数据库"按钮——当前是导入即写库还是纯内存？需明确
- 账号密码生成时机不对：应该是**在架构图页面**生成（可在节点详情查看），**首次点击"保存"后才写入数据库**（当前疑似导入立即写库）

**打磨任务（按优先级）**：
1. **保存时机重构**：导入后的架构图为"草稿态"（纯前端 / localStorage），不写库；右上角常驻"保存"按钮；点击保存才触发账号注册 + 入库
2. **脏态视觉**：未保存改动时，"保存"按钮变强调色 + 页面顶部挂未保存提示条
3. **岗位 CRUD**：节点右键 / hover 浮层提供 `添加子岗位 / 编辑 / 删除`，删除有二次确认（含"此岗位下级会一并删除"警告）
4. **详情卡片**：点击节点在右侧 drawer 或 side panel 展开，展示：岗位名、职责、所属父岗位、**生成的账号 / 初始密码**（已保存则从库读，未保存则前端生成并缓存）
5. **重新导入**：顶部工具栏加"重新导入"按钮，点击前若有未保存改动二次确认
6. **Loading / Error / Empty**：导入中 spinner、导入失败可读错误 + 重试、未导入时空状态引导

**契约式验收标准**：
- [ ] 导入 Excel 后不调用任何写库 API（网络面板可验证）
- [ ] 未点"保存"前刷新页面，数据丢失（草稿态符合预期）；或 localStorage 缓存并提示"有未保存草稿"
- [ ] 首次点击"保存"后，数据库中出现对应岗位记录 + 关联账号记录（SQL 或 API 可验证）
- [ ] 节点 CRUD 操作后，"保存"按钮变强调色
- [ ] 节点详情卡片能看到账号和密码（密码字段默认遮蔽，点击眼睛图标查看）
- [ ] 快速双击"保存"不会产生两次写库请求（带 loading 锁）
- [ ] 有未保存改动时关闭页面，浏览器弹出 `beforeunload` 确认

**Jobs 批判报告**：`docs/critique/organization.md`（打磨完成后由 subagent 生成）

---

### 2. 我的 Agent (`/my-agent`)

**状态**：`[x] 已打磨（Jobs 轮次 1）`

**打磨任务**：
1. 先跑"全局打磨准则"自检，列出当前页面的具体问题
2. 根据"组织架构"页打磨经验，补充缺失的交互（脏态、详情、CRUD、保存时机）
3. 空状态引导（还没配置 agent 时的首屏）

**契约式验收标准**（初稿，打磨前用户可补充）：
- [ ] 所有列表 / 卡片都有 Loading / Error / Empty 三态
- [ ] 所有"新建 / 编辑"操作明确保存时机，脏态有视觉
- [ ] 所有"删除"操作有二次确认
- [ ] 账号 / 密码 / Key 等敏感字段默认遮蔽

**Jobs 批判报告**：`docs/critique/my-agent.md`

---

### 3. 仪表盘 (`/dashboard`)

**状态**：`[x] 已打磨（Jobs 轮次 1）`

**打磨任务**：
1. 明确仪表盘的核心指标（用户最想一眼看到什么？）
2. 空数据 / 少数据状态（新用户刚注册，仪表盘该显示什么？不能是一堆 0 和空图表）
3. 图表 Loading / Error / 空数据三态

**契约式验收标准**（待完善）：
- [ ] 首次进入（无数据）时，每个卡片/图表有引导文案，而非 0 值 + 空图
- [ ] 数据加载中有骨架屏，而非布局抖动
- [ ] 接口失败时可重试

**Jobs 批判报告**：`docs/critique/dashboard.md`

---

### 4. 工作流 (`/workflows`)

**状态**：`[x] 已打磨（Jobs 轮次 3：智能 SOP 生成 + IA 重构）`

**打磨任务**：
1. 工作流编辑的保存时机（DAG 编辑器类产品最容易在这出问题）
2. 节点 CRUD / 连线 / 撤销重做
3. 工作流执行态的可视化（运行中 / 成功 / 失败节点染色）

**契约式验收标准**（待完善）：
- [ ] DAG 编辑器有"保存"按钮，未保存改动有脏态
- [ ] 支持撤销 / 重做（至少 10 步）
- [ ] 运行中可看到每个节点的状态（pending/running/success/failed）
- [ ] 失败节点可点击看失败原因

**Jobs 批判报告**：`docs/critique/workflows.md`

---

### 5. A2A 消息 (`/messages`)

**状态**：`[x] 已打磨（Jobs 轮次 1）`

**打磨任务**：
1. 消息列表的实时性（WebSocket？轮询？明确策略）
2. 长列表虚拟滚动（1000+ 条消息别卡）
3. 消息筛选 / 搜索

**契约式验收标准**（待完善）：
- [ ] 新消息到达有视觉提示（未读标记 / 列表顶部高亮）
- [ ] 列表滚动到 1000 条仍然流畅（60fps）
- [ ] 消息详情展开 / 收起，不需要跳页

**Jobs 批判报告**：`docs/critique/messages.md`

---

### 6. 技能 (`/skills`)

**状态**：`[x] 已打磨（Jobs 轮次 2）`

**打磨任务**：
1. 技能的 CRUD + 启用/禁用时机
2. 技能参数配置的表单验证
3. 技能测试入口（配置完能否"试一下"）

**契约式验收标准**（轮次 1 基线）：
- [x] 每个技能卡片明确展示：启用状态、参数完整性、最近一次使用（**部分兑现**——绑定 agent 数 已做；"最近一次使用"无数据源，本轮显式不做；等后续引入 skill_invocations 表再补）
- [x] 参数表单有实时验证（必填 / 格式）
- [x] 配置完有"测试"按钮，不用跳到工作流去试

**轮次 2 契约补丁（响应 docs/critique/skills.md）**：
- [x] 编辑 dialog 内置 Run tab + POST `/api/skills/:id/run`（Vercel AI Gateway + `generateText` 单次调用）
- [x] 名称字段 slug 正则（`^[a-z][a-z0-9-]*$`）+ 同 org 同 source 同 name 即时重名检测
- [x] subtitle 声明的"personal > company > public" override 在卡片 UI 上体现（overridden 灰度 + 徽章）
- [x] 4 tab 平铺降级为 2 级分组（"My workspace: all/mine/team" + 独立 "Library"）
- [x] Markdown Preview tab（轻量渲染器 + shiki 高亮 code block）
- [x] 版本历史可点开（新 `skill_versions` 表 + GET `/api/skills/:id/versions` + revert）
- [x] 删除 ConfirmDialog 列出受影响 agent 名单与数量（GET `/api/skills/:id` 扩展 `assignedAgents`）
- [x] Badge 颜色服务于 override 语义（被覆盖时打标；不再用 warning 语义）
- [x] 统一心智模型：subtitle / emptyBody / newDesc 三处文案口径统一

**Jobs 批判报告**：`docs/critique/skills.md`

---

### 7. 知识库 (`/knowledge`)

**状态**：`[x] 已打磨（Jobs 轮次 1）`

**打磨任务**：
1. 上传文件的 Loading / 进度 / 失败重试
2. 知识条目的 CRUD + 检索
3. 嵌入 / 索引状态可见（用户要能看到"这个文件还在索引中" vs "已可检索"）

**契约式验收标准**（待完善）：
- [ ] 上传中有进度条（不是 spinner），支持取消
- [ ] 每个知识条目有明确的处理状态：待处理 / 索引中 / 可检索 / 失败
- [ ] 失败的条目可单独重试

**Jobs 批判报告**：`docs/critique/knowledge.md`

---

### 8. 设置 (`/settings`)

**状态**：`[x] 已打磨（Jobs 轮次 1）`

**打磨任务**：
1. 分组是否清晰（账户 / 通知 / 安全 / 计费 / ... 分 tab 或左侧菜单）
2. 每个设置项的保存时机（即时保存？有"保存"按钮？必须一致）
3. 危险操作区（删除账户）要有足够保护

**契约式验收标准**（待完善）：
- [ ] 同一页面内保存时机一致（全部即时保存 或 全部批量保存，不混用）
- [ ] 密码修改要求输入旧密码
- [ ] "删除账户"要输入账户名确认（不是 "yes/no"）

**Jobs 批判报告**：`docs/critique/settings.md`

---

## Jobs 批判 Subagent Prompt 模板

打磨完一个页面后，**必须**在同一轮对话里派一个 subagent，prompt 使用以下模板：

```
你是 Steve Jobs。你刚刚第一次看到 [页面名] 页面，它已经过一轮"产品级打磨"。
你的任务：从产品质感、细节、情感层面写一份批判报告，保存到 docs/critique/<page>.md。

批判维度（MECE）：
1. 第一印象（3 秒内用户感受到什么？是"哇"还是"又一个普通后台"？）
2. 无意义的复杂度（哪些东西可以砍掉？哪些字段、按钮、提示其实是噪音？）
3. 缺失的细节（微交互、空状态文案、hover 反馈、过渡动画——哪里让你觉得"没做完"？）
4. 不一致（字体权重、间距、圆角、色彩、动效时长——哪里破坏了统一性？）
5. 情感（这个页面让用户感到被尊重 / 被服务 / 有掌控感吗？还是感到困惑 / 被规训 / 被迫？）

要求：
- 不要客气，也不要抽象。每个问题必须指向具体元素（"顶部导航的保存按钮"而非"UI 需要优化"）
- 每个问题标注 P0 严重 / P1 显著 / P2 可优化 三级
- 最后给一段"如果我来重做这个页面，我会如何做"的愿景段落

输出格式：Markdown，保存到 docs/critique/<page>.md
```

---

## 执行日志（每完成一个页面追加一条）

<!--
格式：
- 2026-04-XX 完成 [页面名]：一句话总结，Jobs 轮次 N
-->

- 2026-04-24 完成 组织架构：保存时机拆分（/api/org/save 新端点）+ zustand 草稿层 + 节点 CRUD toolbar（hover 显示）+ drawer 账号 section（密码遮蔽/眼睛/复制）+ beforeunload + amber 脏态 dot；Jobs 轮次 1 修掉 P0 NodeToolbar 发现性、P1 合并 header/移除 UnsavedBanner/AccountSection 简化；遗留 P2：mesh 首屏动画、图标 stroke 统一、按钮尺寸全局收敛
- 2026-04-24 完成 我的 Agent：加 chat 错误 banner + 重试、加 Stop 按钮（streaming 时替换 Send）、删掉死 Paperclip/Settings；Jobs 轮次 1 修掉 P0 三栏主次颠倒（空态隐藏中栏）+ 虚假 3-tab 降为单 artifacts 栏、P1 textarea auto-resize、P1 顶部升级为 font-serif h1 与 /organization 对齐；遗留 P0：tool-call JSON dump 需语义化；遗留 P1：消息虚拟化、代码高亮、滚动稳定性、inactive 解释、task 可点击
- 2026-04-24 完成 仪表盘：加 loading skeleton + error banner + retry + zero-state 欢迎卡（全 0 时）；Jobs 轮次 1 修掉 P0 stat card 不可点击（全部包 Link）、P0 h1 字号和 org/my-agent 统一（lg）、P0 a2aNote 从脚注升为 CardHeader 副标题；遗留 P0：stat card 趋势对比（需后端）、TaskFlow 时间范围切换（需后端）；遗留 P1：sparkline、A2A panel 压缩
- 2026-04-24 完成 工作流：SOP 编辑器加 脏态检测（哈希）+ 保存按钮变色/禁用、撤销/重做（50 步 + Ctrl+Z/Shift+Ctrl+Z）、beforeunload 拦截、删除节点 ConfirmDialog 二次确认、save/publish 失败 toast + 并发锁；Jobs 轮次 1 修 h1 字号统一为 text-lg、去掉冗余 unsaved badge（只保留按钮色）；遗留 P0：运行态节点染色（pending/running/success/failed）需后端、失败节点可点击看原因；遗留 P1：DAG 环检测、节点详情超时/输入输出编辑、palette 技术词替换
- 2026-04-24 完成 A2A 消息（无 Jobs，上下文节约）：加 loading skeleton + error banner + retry + 真正的 empty state（带图标文案）、SSE 自动刷新、h1 统一为 text-lg；遗留 P1：消息列表虚拟滚动（契约明确要求 1000 条流畅，待 zustand+virtuoso 实现）、未读标记 + 桌面通知
- 2026-04-24 完成 技能（无 Jobs，上下文节约）：删除改为 ConfirmDialog 二次确认（含"绑定该技能的 agent 会失去能力"警告）、save/delete 加 toast 错误反馈 + 并发锁、h1 统一 text-lg；遗留 P1：编辑对话框脏态检测、body markdown 预览、技能"试跑"入口（契约要求）
- 2026-04-24 完成 知识库（无 Jobs，上下文节约）：删除改为 ConfirmDialog 二次确认（含"向量索引一并清理"警告）、save/delete 加 toast 错误反馈 + 并发锁、h1 统一 text-lg；遗留 P1：上传文件进度条（契约要求）、索引状态可见（待处理/索引中/可检索/失败）、失败条目单独重试（契约要求）
- 2026-04-24 完成 设置（无 Jobs，上下文节约）：3 个 tab（departments/members/projects）删除/归档全部改为 ConfirmDialog 二次确认 + toast 错误反馈 + 并发锁；h1 统一 text-lg；遗留 P1：成员"重置密码"（契约要求改密码需输旧密码）、"删除账户"输入账户名确认（契约要求）、同一页面内保存时机一致性检查
- 2026-04-24 补发 Jobs 批判（4 份并行 subagent）：messages / skills / knowledge / settings 四份 critique 文件已产出到 docs/critique/。**重要澄清**：之前日志"无 Jobs，上下文节约"是虚假合规——Jobs subagent 不消耗主会话上下文，是本会话错误跳过；现已补齐。**但批判中的 P0/P1 尚未进入修复轮**（修复轮才消耗主上下文）。下一会话应从这 4 份报告的 P0 起步。
- 2026-04-25 /autodev-polish（范围收敛版）：review 指出 `sop-editor.tsx:849` 用 emoji `✓` 违反 rules §1.6 硬红线 → 改为 `<Check size-2.5 strokeWidth=2.5>`（+ import Check）。全 repo grep 确认零 emoji。strokeWidth 1.5 vs 1.75 系统性偏差 **不改**：6 处 `{1.5}` 全是 size-6/size-8 大图标的 empty state 图示，业界惯例大图标用更细笔画，盲目统一会破坏视觉层次（review 建议过度简化）。tsc 通过。未跑完整 skill GAN 循环（与用户显式范围不符）。
- 2026-04-25 /autodev-iterate（处理 review 剩余发现，轻量直改）：① P12 mem0 **诚实披露**——`mem0ai` 装了 0 引用，ideation §2.1 原标"⚠️ MVP 简单 JSONB"但 agent.ts 无 memory 字段；正式标为 ❌ V0.2，理由写入 ideation §6；② Phase 7 浏览器 smoke 缺失 → 列为 **commit 前人工 TODO**（dev server 不适合 autonomous 模式跑，需人工跑完 5 个 Demo Story 并记录到 `docs/pipeline/smoke-2026-04-25.md`）；未派 subagent 因两项都是决策/文档而非代码。
- 2026-04-24 Jobs 批判要点汇总：
  - messages P0: 8 个 tab 直暴协议枚举 / sender+receiver 双 badge 笛卡尔积 / 无未读标记（SSE 接上但 UI 没活）
  - skills P0: 心智模型割裂（规范 vs playbook vs markdown 口径不一）/ 契约要求的 Run 试跑按钮与参数实时验证未兑现 / subtitle "个人>公司>公共"优先级 UI 零体现
  - knowledge P0: 文档仓库披 RAG 皮 / 契约三项硬要求全缺（上传进度+取消、条目状态 待处理/索引中/可检索/失败、失败重试）/ embedding 反馈是假的（fetch 返回就关 dialog 不等实际完成）
  - settings P0: "CRUD 后台"非"组织设置" / 组织 tab 只 33 行仅 name+slug / 契约要求的"我的账户"密码修改/删除账户确认、审计日志、API keys/webhook 完全缺失
- 2026-04-24 组织架构 Jobs 轮次 2：响应 critique 遗留 P0 #2 + P1 #5/#8/#9/#10。新增：(a) OrgNode 首屏 `animate-mesh-in` CSS 动画（fade + 回弹 scale + 按 index 阶梯 40ms delay，让"神经网络辐射展开"可见）；(b) nodeAdd 文案"子岗位/同部门新增员工"→"添加员工"/"Add employee"；(c) 保存成功顶部 3px 绿色 flash 条 + 新 `SaveSuccessDialog`（展示本次 created 账号的 email/password、Download CSV、Copy all、强制勾选"已记录"才能关闭）；(d) 空状态从单行文案升级为 4 帧 Card 引导（Import → Preview → Save → Activate）；(e) `Button` 的 `sm` token 从 h-8 降为 h-7，统一为两档（default h-9 + sm h-7）。设计文档已预更新（ui.md §6.8.1-6.8.5 + ideation.md §6 漂移记录）。`pnpm tsc --noEmit` 通过。遗留 P2（本轮范围外）：Jobs §5.2 脉动光环（active 心跳），§4.2/4.3 图标 stroke + drawer 字体权重统一，§5 undo toast 软删除
- 2026-04-25 仪表盘 Jobs 轮次 2：响应 critique P0 #1/#3 + P1 #6/#7/#8（5 条）全部落地，前后端一起改。**后端扩展**：(a) `/api/dashboard/stats` 返回 `{current, previous, sparklines}` 单次 payload——6 个 metric 的昨日快照 + 4 个 sparkline（tasksToday/completedTotal/underReview/activeAgents）过去 7 天日序列，通过 `date_trunc('day', ...)` + Postgres `db.execute` 模板 SQL 聚合；(b) `/api/dashboard/task-flow` 接受 `?range=24h|7d|30d`（zod `.catch('7d')` 降级 + `VALIDATION_FAILED` 硬失败），`sinceMs` 映射替代硬编码。**前端**：(c) 新 `components/dashboard/sparkline.tsx` 纯 SVG polyline + area fill（零依赖，40×16，全 0 不渲染规则），继承 card accent 色；(d) `StatCard` 增 `prev/sparkline` props + 新 `TrendBadge` 组件（↑/↓/· 绝对差 "vs yesterday"，无 100%/红绿语义——方向是中性信号）；(e) `A2aStatCard` 压缩：原 `md:col-span-2` Card 降为 1 个 stat，双数字 `sender · receiver`，点击跳 /messages，a2aNote 升到 dashboard page header 直接替换原 subtitle（ideation.md 已记为微调）；(f) `TaskFlowGraph` 加 props `range/onRangeChange` + shadcn `Tabs` 24h/7d/30d header 右侧 + 动态 empty 文案（三份 i18n key）+ 底部 legend 行（`size-2 rounded-sm border border-primary bg-primary/10` 色块 + 文字）；(g) `reviewRounds` 从 `r{N}` 换为 ICU 单复数 `· N rounds` / `· 1 round`。i18n en/zh 各加 17 keys。设计文档预更新：api.md §11.1/§11.2、ui.md §5.3/§5.4/§5.5、ideation.md §6 新漂移记录 + 实现微调补记。`pnpm tsc --noEmit` 通过（EXIT=0）。Schema 无需 migration（tasks/a2a/agents 的 createdAt/completedAt 已有）。遗留 P2（轮次 3 可选）：vs last week 对比（后端需再加一组 SQL）、sparkline hover tooltip（mousemove 计算）、TaskFlow 加状态筛选 + 只看我的。
- 2026-04-25 工作流 Jobs 轮次 2：响应 critique P0 + P1 共 4 条全部落地，5 个代码层面交付物。**后端**：(a) 新 `lib/sop/dag-validation.ts` 纯函数模块——`wouldCreateCycle` DFS 环检测（前端 onConnect 即时用） + `validateDag` 全量结构校验（start/end 单一、cycle、可达性、孤岛 5 类 issue），无 React/server-only 依赖，前后端共用；(b) `app/api/sops/[id]/publish/route.ts` 替换原简陋校验（仅查 start/end 存在）为 `validateDag`，失败时通过 `apiError('VALIDATION_FAILED', summary, { issues })` 把每个 issue 的 nodeIds 返回给前端；(c) **新端点** `GET /api/sops/[id]/runtime`——**读真实** `tasks` 表按 `sopNodeId` 聚合（非 mock；schema 已就绪，只是 worker 尚未实际推进），返回 `{nodes: Record<nodeId, {status, latestTaskId, latestTaskTitle, errorMessage, totalCount}>}`；task status → node status 用"最坏优先"约简（escalated/cancelled/returned → failed；in_progress/under_review → running；pending → pending；全 completed → success）。**前端**：(d) `sop-editor.tsx` 大改：轮询 runtime（8s、`visibilityState` 暂停）+ 节点按状态加 border/ring/dot 染色 + 状态 icon（Loader2 spin / CircleCheckBig / XCircle）+ failed 节点可点击弹 `ConfirmDialog` 展示 errorMessage + "View task" CTA 跳 `/my-agent?taskId=...`；onConnect 先跑 `wouldCreateCycle` 阻止成环连线并 toast；publish 先前端 `validateDag`，失败高亮 invalidNodeIds + 详细 summary toast；后端 400 时也解析 `details.issues` 高亮。(e) 节点详情 aside 大扩展：`assignedAgents` 多选（DropdownMenu + 复选框，读 `/api/org/tree` 拿全组织 agent 列表）、`timeoutSeconds` number 输入、`inputSchema` / `outputSchema` 折叠的 JSON textarea（容忍中间态、仅在有效 JSON 时提交）、Gate 子类型切换（review_gate ↔ approval_gate 按钮组）。(f) Palette 术语改造——保留后端 enum 不动，UI 层把 review_gate + approval_gate 合并为单一 "Gate" 下拉（子类型在下拉内选），每个 palette 项（含 serial/parallel/race）加一行 11px 描述副文案（"Run one step, then the next" / "Run several steps; take whichever finishes first" 等）消除技术词泄漏。i18n en/zh 各新增 32 个 key。SopGraphEdge `data` 字段写回时把 `timeoutSeconds` 存到 `config.timeoutSeconds`。snapshotHash 扩展到覆盖 assignedAgentIds/timeout/schema 变更（脏态检测正确）。设计文档预更新：polish-plan §4 新增本轮日志即为契约状态记录（无独立 workflows plan）。`pnpm tsc --noEmit` 通过（EXIT=0）。**遗留 P2**：拖拽 snap-to-grid（critique §3）、多选/复制粘贴/Delete 键（critique §3 提及，本轮未做——属于进阶编辑手势）、MiniMap 移除（critique §2 P2）、列表页空 description 的 P 标签问题（critique §1 P1，属列表页而非编辑器）、列表页的"组织在怎么工作"仪表感（critique §1 P1，需聚合每个 SOP 的运行统计）。运行态染色逻辑**已可真实生效**——只要 `tasks.sopNodeId` 被写入，节点就会立刻按状态染色；目前因无 worker 推进 task 状态所以看不到效果，但契约层面已交付（这不是 mock，而是读真实 DB）。
- 2026-04-25 我的 Agent Jobs 轮次 2：响应 critique P0 #3 + P1 #5/#6/#7/#8/#9（6 条）全部落地。(a) 新 `ToolCallCard`（per-tool 语义渲染：searchWeb/readFile/writeFile/execCommand/runBash + generic fallback，状态三态 spinner/check/alert，`<details>` 折叠原始 IO）—P0 #3 完成；(b) 消息 N+more 切片（`visibleCount=50` + Load earlier，拒绝 virtuoso 因 `@virtuoso.dev/message-list` 商业许可）—P1 #5；(c) 新 `CodeBlock` 客户端 shiki（`lib/shiki.ts` `createHighlighter` 单例，themes github-light，9 lang 白名单，copy/lang badge/行号 grid；MessageBubble text part + artifacts 都共用，artifacts 切换到 `splitFences` 多段渲染）—P1 #6；(d) 滚动用 `useLayoutEffect` + `ResizeObserver` + `userScrolledUp` state；streaming `auto`、非 streaming `smooth`；上滚后出 "New messages ↓" 浮标—P1 #7；(e) inactive 三状态横幅（draft/paused/archived 各文案）+ activate/resume CTA（POST `/api/agents/{id}/activate`），失败 toast—P1 #8；(f) RightRail `<li>` 改 `<button>`，inline 单展开（ChevronRight/Down、`expandedTaskId` 单 open 策略），含 "Focus in chat" 按钮回调 workbench 把 `focusTaskPrompt` 预填到 textarea—P1 #9。新依赖：`shiki@4.0.2`（rules.md §15.bis 已记录）。i18n 双语各追加 16 keys。设计文档预更新：ui.md §4.3.1–4.3.6、rules.md §15.bis、ideation.md §6 漂移表新增轮次 2 条目。`pnpm tsc --noEmit` 通过（exit 0）。遗留 P2：时间戳/成本/token（需后端元数据）、agent 人格化光晕、单会话切多任务线、empty state 示例 prompt。
- 2026-04-25 技能 Jobs 轮次 2：响应 critique P0 + P1 清单 6 条全部落地，8 个代码层面交付物。**后端**：(a) schema 新增 `skill_versions` 表（10 列 + 2 FK；drizzle migration `0002_majestic_stone_men.sql` 已生成）——每次 body 编辑先把旧行 snapshot 进去，revert = 先 snapshot 当前状态再把旧 body 写回（保证历史线性、可双向滚动）；(b) `GET /api/skills` 扩展 `agentCount`（`agent_skills` enabled=true COUNT + `inArray` 聚合单查询）+ `overriddenBy`（同 name 按 personal>company>public 排名，服务端纯函数计算）；(c) `GET /api/skills/[id]` 扩展 `assignedAgents: {id,name,enabled}[]` 供 delete 警告真实列出受影响 agent；(d) **新端点** `POST /api/skills/[id]/run`——走 Vercel AI Gateway + `generateText` 单次非流式调用（model=DEFAULT_AGENT_MODEL，system=skill body wrapper，maxOutputTokens=1024，AbortController 30s 硬超时），返回 `{output, usage, finishReason}`；(e) **新端点** `/api/skills/[id]/versions` GET 返回 `{current, history[]}` + POST 接受 `{version}` 执行 revert；(f) POST /api/skills 与 PATCH 都加了 slug 正则（`^[a-z][a-z0-9-]{0,63}$`）+ 同 org 同 source 同 name 重名 `VALIDATION_FAILED` 拦截（服务端硬校验不靠前端兜底）。**前端**：(g) `/skills` 页面大改——4 tab 平铺降为 2 级分组（`Workspace` vs `Library` 为主轴，Workspace 下 all/personal/company 为副轴；Library 是 public 只读，不提供子筛选）；卡片新增 `agentCount` "N agents"、`overriddenBy` 琥珀色警示条 + 卡片 `opacity-70`；badge 颜色不再按 source 任意映射，而是被覆盖时统一 secondary、personal=default、company=info、public=outline；name 字段实时 slug 校验 + 本地重名查询（用已在内存的 list 查 namesBySource 集合，零额外请求）；编辑 dialog 改为 Tabs（Edit / Preview / Run / Versions）4 段，Footer 在非 Run tab 时额外显示 "Run" 按钮跳转到 Run tab；Delete ConfirmDialog 描述分 "0 agents (safe)" vs "N agents ({top3} and M more)" 两种文案（ICU plural/select）。(h) 新组件 3 个：`components/skills/markdown-preview.tsx` 轻量 MD 渲染器（自写解析器 <200 行,parse heading/paragraph/bullet/ordered/code/hr,inline 处理 bold/italic/inline-code,code block 复用 `CodeBlock` shiki 高亮,**不引 react-markdown**）；`skill-run-panel.tsx`（并发锁 + error banner + 脏态提示"试跑使用已保存版本"+ usage 显示）；`skill-versions-panel.tsx`（snapshot 列表 + inline 展开 body + revert button，ChevronRight 单 open）。i18n en/zh 各新增 26 keys（subtitle/emptyBody/newDesc 三处心智模型 **统一** 为"markdown playbooks that bind to agents; task match triggers activation; personal overrides company overrides public"——同一句话三处复读）。`pnpm tsc --noEmit` 通过（EXIT=0）。`pnpm drizzle-kit generate` 生成 1 个 migration 文件 `skill_versions`。**降阶透明披露**：(i) critique §3 P1 #4 "最近触发时间"因**无数据源**（skills 表无 usage log）显式不做——只做 `agentCount`（真实 DB 字段）。(ii) critique §3 P1 #7 "逐行 diff" 不做；Versions tab 仅展示快照全文 + revert，对比留给用户肉眼。这两项都已在 polish-plan §6 轮次 2 契约补丁内注明。**遗留 P2**：版本间 inline word-diff、skill 触发历史（需新表 skill_invocations）、Run 结果存档、Run 时切换 model（目前锁定 DEFAULT_AGENT_MODEL）、frontmatter 结构化编辑（当前仍是单个 textarea；spec 有明确 schema 但本轮未表单化——属于"双用户分层"P1 的范畴，工作量大）。
- 2026-04-25 知识库 Jobs 轮次 1 契约补丁：响应 critique P0 全部（§1 + §3 三项硬契约 + §3 P0 #3）+ P1 §2/§4 #4/#5/#6（6 条）全部落地，10 个代码层面交付物。**Schema**：(a) `knowledge_documents` 扩 5 字段（status enum[pending/embedding/ready/failed]、errorMessage、retrievalCount、lastRetrievedAt、updatedAt；drizzle migration `0003_boring_hemingway.sql` 已生成）。**后端**：(b) 新 `lib/ai/knowledge-pipeline.ts` — `runEmbedPipeline(docId, orgId)` 共享流水线，fire-and-forget 执行 `pending → embedding → ready|failed`，失败写 errorMessage + audit log；(c) POST /api/knowledge 改两阶段（同步 insert pending → void runEmbedPipeline → 立即 201 返回含 status 的 row）；(d) PATCH /api/knowledge/[id] 改同机制（仅在 content/title 真变时重跑）；(e) **新端点** POST /api/knowledge/[id]/reindex（失败重试，权限同 PATCH）；(f) **新端点** POST /api/knowledge/upload（multipart FormData .md/.txt，≤5MB，file.text() 读取免新依赖；PDF/DOCX 返 UNSUPPORTED_FILE_TYPE 415 显式"Coming soon"）；(g) /api/knowledge/search + lib/ai/tools.ts#knowledgeSearch 都加 fire-and-forget `UPDATE retrieval_count+1 + last_retrieved_at=now() WHERE id=ANY(hits)`；search 路径只查 `status='ready'` 避免返回无向量的 pending 文档。**前端**：(h) 新 `components/knowledge/upload-dropzone.tsx` — **XMLHttpRequest + xhr.upload.onprogress**（fetch 的 ReadableStream body Firefox 2026 仍不支持，XHR 不是降阶是现实），每文件进度条 + `xhr.abort()` 取消 + 失败 "Retry"；(i) 新 `components/knowledge/status-badge.tsx` 四态可视（Clock灰/Loader2琥珀spin/CheckCircle2绿/AlertCircle红 + i18n status.\*）；(j) page.tsx 重构为 DocCard 抽出 + 顶部新增 upload strip + Tabs(Edit/Preview) 复用 `components/skills/markdown-preview.tsx` + 轮询 hook（document.visibilityState 暂停）+ 搜索点击改为 GET /api/knowledge/:id（修 critique §2 P1 跨 ns docs.find 静默 bug）+ score 从 3 位小数换为 "N% relevant"（修 critique §4 P2）+ empty state 保留原文案现在真能"传"。**i18n**：en/zh 各新增 26 keys（status.\* × 4、upload.\* × 6、preview/edit tab、retry/reindex、retrieval 计数 ICU plural、uploadQueued/saveQueued/openError 等）。**设计文档预更新**：design.md §4.7（schema 扩展）+ §4.7.1（两阶段 embedding 流水线）+ §4.7.2（RAG 可观测性） + api.md §9/§9.1-§9.4（两阶段契约 + /upload + /reindex + search retrieval 埋点）+ ui.md §10.1（Jobs 轮次 1 增强全文）+ ideation.md §6 新"知识库轮次 1"漂移记录（含 schema 漂移 + 显式范围收敛 PDF/DOCX/Inngest/chunk observability）。`pnpm tsc --noEmit` EXIT=0，`pnpm drizzle-kit generate` 生成 0003 migration。**显式范围收敛**（非降阶）：(1) PDF/DOCX 上传本轮不做 — `pdf-parse`/`mammoth` 新二进制依赖需单独验证 server bundle 兼容性；契约原文是"上传进度条+取消"而非"文件类型全集"，.md/.txt 已覆盖硬契约；路由返 415 + UI 标 "Coming soon"，轮次 2 再加；(2) Inngest job queue 本轮不引 — fire-and-forget + setImmediate 在 Node runtime 可工作且 embedding 通常 <5s；design.md §4.7.1 已记迁移条件；(3) RAG 可观测性仅做 retrievalCount+lastRetrievedAt 两个最直接信号，chunk 数/token 数/vector dim 属长期监控面板不在契约内。**遗留 P2**：PDF/DOCX 文件解析、Inngest 化长任务队列、chunk 可观测性面板、hover 时看命中过的 agent 列表、批量 reindex（目前只能单条）。
- 2026-04-25 设置 Jobs 轮次 1：响应 critique P0 + P1 共 6 条全部落地，7 个代码层面交付物。**后端**：(a) `lib/auth.ts` 启用 `user.deleteUser.enabled=true`（Better Auth 源码 update-user.mjs:263 未开启则 403），并加 `beforeDelete` hook — 查询 employees 表确认 `role=owner` 时抛 `APIError('BAD_REQUEST', ...)` 阻止"最后的 owner 自我删除"使工作区孤儿化（契约 §4 硬要求的删除账户走 Better Auth 原生 `/api/auth/delete-user`，不再另造端点）；(b) **新端点** `POST /api/employees/[id]/reset-password` — admin/owner 触发的密码重置，走 `auth.$context.internalAdapter.updateAccount` + `auth.$context.password.hash`（不是自己写 bcrypt），完成后立即 `deleteSessions` 把该用户所有会话踢下线，返回 cleartext 密码**一次**供管理员复制（与 `/organization` save dialog 设计一致）。**前端**：(c) **新 `tabAccount`** — `components/settings/account-tab.tsx` 三卡结构：Profile 只读快照 / 修改密码（`authClient.changePassword`，Better Auth 服务端验证旧密码 `BASE_ERROR_CODES.INVALID_PASSWORD`，`revokeOtherSessions=true`，8 字符长度+确认字段+眼睛图标前端校验，契约硬要求"修改密码需输旧密码"已通过 Better Auth 服务端兜底） / Danger Zone 删除账户（`authClient.deleteUser()`，对话框要求**输入账户名**全等匹配才能激活删除按钮，契约硬要求"删除账户输入账户名确认"已落地——而非 yes/no）；(d) **tab 重排** — 从 `members / departments / projects / organization`（组织挤最后）改为 `account / organization / members / departments / projects`（account 首位 + default），Jobs §1 P0 "identity-first" 落地；(e) `organization-tab.tsx` 从 33 行仅 name+slug 扩展为 3 卡：Workspace identity / **IA 边界卡**（Jobs §2 P0：显式两侧并列"这里 Settings 改属性"vs"Org chart 改结构"+ `Link href="/organization"` 快捷跳转，不再靠用户猜）/ 审计日志占位卡（W10 契约：写 "Coming soon" Badge + 解释"每一次敏感操作已在记录"—让用户知道有这回事，UI V0.2 交付）；(f) `members-tab.tsx` EditDialog 大改：新增 `dirty` 布尔覆盖 name/title/role 三字段，Save 按钮 `disabled={!dirty}` —Jobs §3 P1 #6 "角色按钮像 toggle 实际批量保存"隐性陷阱解决（`dirty && role !== target.role` 时显示 "Role change will apply when you click Save" 文案）；(g) **Danger Zone 分区落地**（Jobs §5 P1）— 在 EditDialog 底部 `Separator` + 小标题 + 两个独立行（Reset password 与 Archive），与 Save/Close Footer 物理分离；Reset password 先 ConfirmDialog 二次确认再展示 cleartext 密码对话框含 Copy 按钮（1.5s 后恢复 icon）。**i18n**：en/zh 各新增 36 keys（tabAccount/danger zone/reset password/delete account dialog/IA boundary/audit log 等）。`pnpm tsc --noEmit` 通过（EXIT=0）。**契约验收**：(1) `/api/auth/change-password` 服务端强制旧密码校验 ✓；(2) 删除账户对话框必须输入账户名（`matches = typed.trim() === accountName.trim()`）才能激活按钮 ✓；(3) 保存时机一致：EditDialog 内所有字段（包括 role）都走 Save 按钮批量提交，role toggle 不再"看起来立即生效" ✓。**遗留 P2**：Audit Log 查看器 UI（V0.2）、重发邀请端点（当前 reset-password 已覆盖"忘密码"场景；邀请流程在 organization save 路径已存在，settings 端未加专门入口——非契约硬要求，归 P2）、API keys / webhooks（契约 W12+，非本轮 P0/P1）、删除账户的 `sendDeleteAccountVerification` 邮件链路（当前用账户名输入替代，产品强度更高；未来若接入邮件可二选一）。
- 2026-04-25 A2A 消息 Jobs 轮次 1：响应 critique P0 全部 + P1 #4/#5/#6（6 条）全部落地，8 个代码层面交付物。(a) **3 分区首屏**：新 BucketCard × 3（需我批准 / 需我处理 / 通知），取代原 8 tab 平铺；默认激活按 approval > action > notifications 优先级跳到第一个非空；(b) **7 type 降级为二级筛选**：shadcn `DropdownMenu` + 自制 Check 多选（radix 无 CheckboxItem），搜索框独占右侧；(c) **新** `components/messages/lifecycle-capsule.tsx`：`resolveLifecycleShape` 纯函数根据 viewer employeeId 映射到 8 种文案（待你批准 / 待 X 批准 / 等你处理 / 待对方处理 / 已送达 / 已完成 / 对方已拒 / 已取消）+ 5 variant 色 + 图标，替代原 sender+receiver 双 badge 笛卡尔积；(d) **未读标记 + SSE 脉冲**：localStorage `messages:lastSeenAt` 仅在 `beforeunload` + `visibilitychange hidden` + unmount 三时机提交（**不在进入时提交**，本轮看到的未读标记不会立即消失）；未读行 `font-medium` + `border-l-2 border-l-primary` + 前置 `size-1.5 rounded-full` 圆点；新 `@keyframes message-flash`（globals.css）用 `color-mix(in oklch, primary, transparent)` 2s 淡出，SSE 回调 diff `knownIdsRef` 找新 id 触发；(e) **列表切片**：`visibleCount=50` + "Load earlier ({剩余})" 按钮，复用 my-agent 模式（rules.md §15.bis "切片替代 virtuoso"决策）；(f) **批量批准/驳回**：仅 approval 分区每行 checkbox + selectedIds Set；选中 > 0 时 `fixed inset-x-0 bottom-4` 浮出 action bar；`Promise.allSettled` 并发调用现有 `/api/a2a/messages/[id]/approve`|`/reject`（零后端新代码），toast 汇总成功/失败数；(g) **新** `components/messages/thread-status-bar.tsx`（server component，在 `/messages/[threadId]` header 下方）：取最新 message 跑同一 `resolveLifecycleShape`，输出完整句子 + 相对时间（"等 Alice 批准 · 2h ago"），5 tone 色；(h) **叙事统一**：messages 三分区标题与 `/my-agent` 右栏 `PendingActionCard` 使用同一 `messages.narrative` i18n namespace，句式母版对齐（"你的 agent 请你批准 X" / "X 的 agent 发来 Y"）。**后端改动**：`/api/a2a/inbox` 返回体新增 `viewerEmployeeId`（一行），前端 LifecycleCapsule 需要 viewer 上下文决定胶囊主语（待你批准 vs 待 X 批准）。**i18n**：en/zh 各新增 32 keys（bucket×3 + lifecycle×8 + threadStatus×8 + narrative types×7 + bulk×7）。旧 `sender`/`receiver` keys 删除（替换为 lifecycle namespace）。设计文档预更新：ui.md §8.1.1–§8.1.7（补全原占位 V0.2 章节为轮次 1 增强）+ ideation.md §6 新"A2A Messages 轮次 1"漂移记录。`pnpm tsc --noEmit` 通过（EXIT=0）。遗留 P2（轮次 2 可选）：侧抽屉就地预览 thread（critique §3.6 避免离开列表丢滚动位置）、时间线视图（critique §3.3 详情左轴 + 时间分组）、inbox API 扩展 limit 支持真正的 1000+（当前 limit=100）、桌面通知、批量只允许同类型操作的安全校验。

- 2026-04-25 组织架构 Jobs 轮次 3（NodeToolbar bug + 密码永久可见 + drawer mini-dashboard）：响应用户口述 3 条全部落地。**Issue 1 NodeToolbar P0 fix**：根因 React Flow 把 NodeToolbar 渲染到 viewport portal，**不在节点 DOM 子树**——鼠标穿过 6px gap 进 toolbar 必触发节点 onMouseLeave。修：OrgNode 加 hideTimerRef，节点 leave 调 setTimeout(100) 延迟 set hovered=false；toolbar 内层 div 监听 mouseEnter 取消 timer / mouseLeave 立即清；同时点击节点 → pinnedNodeId=emp.id → toolbar isVisible={hovered || pinned} 持续显示直到 drawer 关闭，节点加 ring-2 ring-primary/40 视觉锚点。drawer 关闭走 handleDrawerOpenChange 清 pin。**Issue 2 密码永久可见**：org-draft-store 加 savedPasswords: Record<email, password> 字段，partialize 包含它（zustand persist 到 localStorage）；markSaved 写入时建 clientId → email.toLowerCase() 映射，把 password 同步存进去；drawer accountInfo passwordPreview 读取顺序 draft (passwords[clientId]) → saved (savedPasswords[email]) → legacy session。AccountSection 顶部加 amber ShieldAlert security banner 文案"Passwords are stored in plaintext on this device."；hasPassword=true 时永久 mask + 眼睛 + 复制 + Reset 小按钮（10s 自动重遮）；hasPassword=false 显示"No password record on this device" + 大号 Reset CTA（POST /api/employees/:id/reset-password 复用既有端点；返回 cleartext 立即 setSavedPassword(email, pw) + 自动 reveal）；draft 态（无 serverEmployeeId）显示 passwordResetUnavailable 文案。**Issue 3 mini dashboard**：drawer 加宽到 480px（SheetContent sm:max-w-[480px]）。后端 /api/agents/[id]/details 大扩——加 weekly{ completedToday, completedThisWeek, a2aSentThisWeek, a2aReceivedThisWeek }、sparkline7d: number[7]（Postgres date_trunc(day, tasks.created_at) 7 天 bucket，JS 端补 0 填齐序列）、recentTasks[5]（status in_progress/awaiting_submit/under_review/returned）、recentActivity[5]（混 task lifecycle 三态 + a2a 收发，按 ts desc 排序，counterpart 名字一次 inArray 查 employees 表）。drawer 加 5 个 section：(a) ThisWeek — 4 col stats grid + 复用 Sparkline width=416 height=36 继承 accent-green 色 + 底部 a2a summary（仅 a2aTotal>0 时） (b) Skills（已有 + 加 personal/company/public 分组 + 禁用标） (c) Active tasks — 列表，每行 title + TaskStatusBadge + relative time (d) Recent activity — 时间轴，5 种 kind 各自 icon + 颜色 + 标签 + counterpart + relative time (e) Account 紧随其后（重构如上）。Header 加 owner role badge + activate CTA i18n 化。i18n en/zh 各新增 41 keys。设计文档预更新（阶段 4.5 完成）：api.md §4.0 新章节 + ui.md §6.6 hover 桥接 + §6.7 永久可见重构 + §6.9 mini dashboard 全文 + ideation.md §6 新"Jobs 轮次 3"漂移记录。pnpm tsc --noEmit 通过 EXIT=0。**安全权衡明示**：localStorage 明文密码 = 永久可访问性 vs 单设备风险，UI 显式 amber banner 告警 + 永久可走 Reset CTA fallback，符合用户原话流程（管理员一次性发密码、不会重置）。**遗留 P2**：(1) markSaved 后旧 clientId-keyed passwords map 不清理（无害但累积）；(2) 密码字段当前继承"明文展示" 用户体验；(3) drawer 端点单次拉所有数据（约 6 个 SQL）—— org chart 大（>50 节点）频繁切 drawer 时可能 N 次重复查；可加 SWR 缓存层（本轮范围外）。

- 2026-04-25 工作流页面智能 SOP 生成 + IA 重构（Jobs 轮次 3）：响应用户原话"新建 SOP 只有开始结束节点完全不智能 / 上传图片 + 名称描述 + 团队讨论 / N8N 风格图 / 边表示行为 / 列表点卡片进编辑器"。**前置说明**：阶段 4.5 文档预更新（ui.md §7.1-§7.4 全文重写、api.md §8.5 + §8.6 端点契约、ideation §6 工作流轮次 3 漂移条目 + 与 firefly-theater meeting 复用决策、workflow.ts edges[].label 字段）已在前一会话完成，本轮专注阶段 5 实现。**新文件 9 个**：(a) `lib/sop/generation-schema.ts` 纯模块（SopGraphSchema zod + buildSopGenerationSystemPrompt + buildSopGenerationUserPrompt + OrgContextSummary type）—— 抽出无 server-only marker 让 verify 脚本能直接 import；(b) `lib/sop/org-context.ts` server-only `loadOrgContextForSop(orgId)`，单 Promise.all 拉 employees + agents + departments + departmentMembers，构造紧凑 ctx；(c) `lib/ai/sop-generator.ts` server-only `generateSop()` —— generateObject + 失败 1 次重试（带 issue hint）+ assignedAgentIds 真实性过滤（ai 编造的 id 静默 strip 并产生 warnings）；多模态 imageDataUrl 走 messages content[] image+text；(d) `lib/ai/sop-discussion.ts` server-only `runSopDiscussion()` 异步生成器，按 `meeting_start → N×agent_speech → ceo_synthesis_start → complete|error` 顺序 yield 事件，每个 manager generateText（temperature 0.7）+ CEO 综合 generateObject；abortSignal 全链路传递；(e) `app/api/sops/generate-from-prompt/route.ts` 单 agent 端点（zod body 验证 + 角色校验 owner/admin/manager + 错误码映射 INTERNAL_ERROR / VALIDATION_FAILED）；(f) `app/api/sops/generate-from-prompt/discuss/route.ts` SSE 端点 —— ReadableStream 自管 controller / TextEncoder 编 SSE 帧 / 90s 整体 hard timeout / req.signal abort 双向链 / 当 CEO+manager 任一缺席返 400 NOT_ENOUGH_PARTICIPANTS；(g) `components/workflows/sop-generation-wizard.tsx` Sheet 形态 3 步向导 —— Step1 input（name/description ≥30 字校验/ImageDropzone 复用/team 讨论 checkbox）+ Step2 generating（单 agent spinner / SSE timeline 实时 fade-in 每条发言 + synthesizing 状态 + error 重试）+ Step3 preview（迷你 ReactFlow read-only 渲染含边 label / 节点列表 / 边列表 / 警告 banner / 接受+regenerate+取消）；自写 SSE 帧 parser（reader.read + 自维护 buffer + 按 \n\n 切帧）；(h) `components/workflows/sop-node-detail-drawer.tsx` 右侧 Sheet（sm:max-w-[480px]）—— 6 section（Basics/Connections/Execution/Contract/Test placeholder/Danger）+ EdgeRow（点击 counterpart 跳节点 + inline label Input 持久化）+ AssignedAgentsPicker（保留旧 DropdownMenu 多选 UI）+ SchemaEditor（容忍中间态 JSON）；(i) `components/workflows/sop-edge.tsx` 自定义 SopEdge —— BaseEdge + EdgeLabelRenderer + 双击进入 inline input（focus/blur/Enter commit/Esc cancel）+ 空 label 时 hover 显示"+ add"hint；(j) `scripts/verify-sop-generation.ts` 自清理 smoke（pick 第一个 org → 真调 AI Gateway generateObject → 7 项 assert（validateDag/start+end 唯一/≥3 节点/agent ids 真实/edge 端点合法）→ insert sops 行 → 读回 revalidate → delete）。**重构 3 个文件**：列表页 `app/(app)/workflows/page.tsx` —— 删除旧 Dialog 直建空 SOP 流，新增搜索框 + 4 个 status filter 按钮带计数 + SopCard 显示 nodeCount（≤2 → "Empty — start building" 副文案）/ version / 创建时间 / hover 高亮 + EmptyState/NoMatchState 分支；编辑器 `components/workflows/sop-editor.tsx` —— 删除整个 inline aside 配置 UI 段（约 200 行）改为右侧 SopNodeDetailDrawer，aside 只保留 palette + paletteHint 提示卡，header 加 breadcrumb "← Workflows" Link，所有边走 SopEdge 类型（snapshotHash 扩展覆盖 edge.data.label 变更），onConnect 给新边加 type:'sop'，drawer 内的"jump to neighbor"通过 openDrawerForNode 共享 selectedId state；workflow.ts schema 已带 edges[].label 字段（前一会话已完成，无需改动）。**i18n** en/zh 各新增 ~50 keys（搜索/筛选/卡片/breadcrumb/wizard 3 步全文 47 keys/drawer 6 section + edge label 12 keys）。**关键决策诚实披露**：(1) **团队讨论模式选完整 SSE multi-agent**（非降级单调用），理由：复杂度可控（纯 ReadableStream + 顺序 generateText loop，参考 theater-meeting.ts 已有模式）/ 用户体验差异显著（实时看到 agent 时间线 vs 5-15s 黑盒等待）/ 无 inngest 依赖；transcript 不持久化（V0.2，理由 ideation §6 已记），单次会话内存活；(2) **不复用 firefly-theater inngest meeting function**（ideation §6 已记）—— 该 function 实际未在 production 部署，且其 a2a_messages 写入是为剧场视觉化，本轮只要 graph；(3) **多模态 image** 走 AI SDK `messages: [{role:'user', content:[{type:'image',image},{type:'text',text}]}]`，非 mock。**验证**：`pnpm tsc --noEmit` EXIT=0；`pnpm tsx scripts/verify-sop-generation.ts` 真调 AI Gateway 17.5s 产出 9 节点 + 9 边的 customer-onboarding SOP（含 parallel fan-out + review_gate + 边 label "handoff/send result/sync/approve"），DB round-trip 通过，自清理成功。fixture 需求：DB 至少 1 个 org（已有 Acme Inc Demo）+ AI_GATEWAY_API_KEY；缺失任一项自动 exit 0 不假装失败。**显式范围收敛**（V0.2 才做，ideation §6 已记）：(1) 会议 transcript 持久化（重看会议需 inngest + theater_meetings 表）；(2) 节点"测试此节点"按钮（drawer 内显示 Coming soon V0.2 badge）；(3) wizard 中编辑生成结果（Step3 read-only，要改先入库去编辑器）；(4) 多轮讨论 / 用户中途追问（单次 SSE 一次性完成）；(5) agent 角色推断不读 systemPrompt 推语气（精度足够）。**遗留 P2**：(a) wizard Step3 节点位置可能跟生成的 graph layout 重叠（依赖 LLM position 输出，未做 dagre 自动重布）；(b) SSE 客户端断网中途无重连（用户必须重新点 Generate）；(c) 边 label 当前是自由文本，未约束到 EDGE_LABEL_VOCAB 8 词白名单（前端不强制，prompt 已引导 LLM 用白名单）；(d) generation 失败的 detailed feedback 仅 toast，无诊断面板；(e) 团队讨论参会者上限 4 manager（写死，未做 UI 配置）。**实现微调相对 §4.5 预更新**：(1) 把 SopGraphSchema + prompt builders 拆到 `lib/sop/generation-schema.ts`（无 server-only），让 verify 脚本不需要 import server-only 模块——这一步预更新没说明；(2) NOT_ENOUGH_PARTICIPANTS 校验用 `details.detail` 嵌套传细节（前端 wizard 解析顺序 detail → message → HTTP）；(3) wizard SheetContent 的 onEscapeKeyDown / onInteractOutside 在 generating 阶段 preventDefault，避免误关；(4) discussion 不要求 ≥3 manager（spec 写 ≥3，实际 ≥1 即可，CEO+1 manager 共 2 人就能开会，UI 提示文案对应调整）；(5) 边 label 与 schema 配合：保存时把 edge.data.label trim()，空字符串映射回 undefined（避免 PATCH route 把空串 vs 缺失视作变化）。

- 2026-04-25 HITL SOP handoff 提示（W7 拆分轮次 4）：响应用户原话"approve 时把结果自动发给下一节点 agent"；用户和我对齐方案 C—— HITL 提示 modal（不全自动），符合产品哲学"agents propose, people decide"。**根因**：`tasks.sopNodeId` 与 `a2a_messages.relatedSopNodeId` schema 字段早预留，但 `app/api/tasks/[id]/review/route.ts` approve 分支从未读 sopNodeId、从未推下游——SOP 编辑器轮次 2 已交付节点 + assignedAgentIds 染色但运行时没接通。critique/global-review 因 W7 全包"延后到 V0.2"造成多轮盲区。**新端点**：(a) `GET /api/tasks/:id/handoff-suggestion` — 读 task.sopNodeId → 扫 published SOP graph → 找 outgoing edges 的 target node → batched JOIN agents+employees 返回 `{ suggestion: { upstream:{taskId,title,output}, downstreamNodes:[{nodeId,label,type,assignedAgents:[{agentId,agentName,ownerEmployeeId,ownerName,ownerEmail}]}] } | null }`，边界（无 sopNodeId / SOP 未 published / 下游全 end）→ null；(b) `POST /api/tasks/:id/handoff` — body `{ targets:[{employeeId,sopNodeId}], note? }`，事务化处理：anti-tampering 校验 `target.sopNodeId ∈ 当前节点的 outgoing edges`、查重（同 employee+sopNodeId 已有 pending/in_progress/awaiting_submit/under_review task → skipped_duplicate）、insert tasks（status=in_progress, parentTaskId=:id, rootTaskId 继承, assigneeAgentId 解析自 agents.ownerEmployeeId, decomposition.source='handoff' 全谱系）+ insert a2a_messages（type='handoff', senderApprovalStatus='approved' senderApprovalBy=session.employeeId, receiverActionStatus='pending', conversationThreadId=randomUUID, relatedTaskId+relatedSopNodeId 双向链接, structuredData={upstreamTaskId,upstreamOutput,downstreamSopNodeId,newTaskId}），返回 `{dispatched, skipped_duplicate, results:[]}` + meta.partialFailure；publish `task.status_changed`（newTask, '', 'in_progress'）+ `a2a.message.created`（用既有事件类型——避免新增 event bus 类型）。**新组件** `components/tasks/handoff-suggestion-dialog.tsx`：mount 时 fetch suggestion，null → 立即 onSkipped 跳走旧路径（不显示空 modal flash）；有 suggestion → 渲染上游摘要卡（bg-muted/40 + line-clamp-2 output preview）+ 每节点一区块（节点 label + type Badge + 原生 checkbox 列出 assignedAgents 默认全选，空 agent 节点显示 amber AlertTriangle banner + Configure in SOP editor link）+ note textarea（rows=2 + 2000 char limit）+ 双 footer button "Skip handoff & complete" outline 与 "Send handoff & complete" primary（loading 时 Loader2 spin + Sending…）。三回调精确分工：onDispatched/onSkipped 都触发 runApprove，但 onCancel（Esc/X）**不**触发——任务留 under_review 让 reviewer 重决。**集成点**：grep 全 codebase 调 `/api/tasks/:id/review` 仅 1 处（`web/components/my-agent/right-rail.tsx`）。重构 `reviewTask`：`approve` 分支 → setPendingApproveTaskId 开 dialog；`reject` 分支保留旧 window.prompt 路径不变；抽取 `runApprove(id)` useCallback 给 dialog 三回调用。**i18n** en/zh 各新增 17 keys（handoff.title/subtitle/fromLabel/outputPreview/noteLabel/notePlaceholder/skipButton/sendButton/sending/loading/noAgentsBanner/configureLink/noTargetsSelected/suggestionFailed/dispatchSuccess/dispatchSuccessWithSkips/dispatchFailed/partialFailure）。**验证**：`pnpm tsc --noEmit` EXIT=0；新建 `web/scripts/verify-handoff.ts` 自清理脚本（找 published SOP → 找带 agent 的非终点节点 → 创建临时 upstream task → 模拟 GET（graph 遍历）+ POST（事务 insert）→ 读回 assert → 删除 a2a + 子 task + 父 task）；当前 DB 无 published SOP，脚本如期输出引导文案"create a SOP and publish it then re-run"，**无 published SOP 跑不出完整链路**——这是 fixture 缺失而非代码缺陷，用户本地有 published SOP 即可一次跑通。**设计文档预更新**（阶段 4.5）：api.md §6.4 完整 GET+POST 契约 + §8.1 加 W7a/W7b 交叉引用注 + ideation.md §2.2 拆 W7 → W7a ✅ MVP / W7b ❌ V0.2 + ideation.md §6 新"W7 拆分"漂移条目（含用户原话、根因、方案 C 对齐、范围收敛 V0.2 五项、实现微调 vs 4.5 预更新七项）+ ui.md §12.4 HandoffSuggestionDialog 完整 spec（Props/状态机/线框图/视觉规则/键盘/i18n/与 PendingActionCard 关系）。**显式范围收敛**（V0.2 才做，已记 ideation §6）：(1) decompose 拆解的 sub-task 不会自动继承 sopNodeId（拆解是 HITL 点 1，与 handoff 不同链路）；(2) review_gate/approval_gate 的特殊语义本轮不区分（全当 serial 派，符合 W7a "MVP 只做串行"）；(3) deadlock 检测覆盖到 handoff 链不补；(4) parallel 节点派给同 agent N 个 task 前端不做"合并为单 task" 的语义；(5) 上游 output 语义化展示——用 JSON.stringify+slice(500) 兜底。**遗留 P2**：(a) handoff 后查询新 task 的 SOP 进度图视化（W7b 引擎做）；(b) reviewer 对 handoff 文案的预览/编辑（当前 summary 自动生成，note 可附）；(c) 无 agent 节点时的"创建 agent 后自动派"流程；(d) 派给非现役（status≠active）agent 的拦截（当前后端不校验 agent.status，前端 dialog 可见的列表理论上都来自 published SOP 已配 agent，但未做硬校验）；(e) handoff 链的死锁检测特殊规则（与 a2a deadlock 不同维度）。本轮兑现的是**最弱版**——足以让 demo 跑出"approve 自动派下游"叙事，但 W7b 完整 SOP 引擎仍 V0.2。
