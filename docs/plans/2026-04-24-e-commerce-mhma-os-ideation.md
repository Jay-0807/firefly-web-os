# E-Commerce-MultiHuman-MultiAgent-OS — 产品创意（Phase 1 Ideation）

> **来源**：以 `PRD.md` 为输入，按 `autodev-ideation` 规范提炼
> **日期**：2026-04-24
> **产品代号**：E-Commerce-MultiHuman-MultiAgent-OS（内部代号，最终品牌名待定）
> **一句话定位**：**Every employee gets an AI representative. The representatives collaborate so humans don't have to.**

---

## 1. 第一性原理拆解（核心价值链分析）

### 1.1 根本问题

**Why do companies exist?**（Coase 企业理论，1937）
- 公司存在，是因为市场交易成本 > 公司内部协作成本
- 公司规模的上限 = 内部协作成本涨到和市场交易成本持平的那一刻

**协作成本的 3 个组成**：
1. **信息传导成本**：一个人理解的东西怎么让另一个人也理解
2. **对齐成本**：多人就同一个问题达成共识的时间
3. **监督成本**：确保任务按承诺执行的管理开销

**AI 时代对这三个成本的影响**：
- Cursor/Lovable 等 1-agent-per-person 工具：**只降低个人产出成本**，不降低上述三个
- Paperclip 等 0-human-company 工具：**替代人**，跳过了协作但也跳过了人的判断
- Multica 等 shared-agent-pool 工具：**给团队加 AI 员工**，但协作路径仍是人 ↔ 人

**空白象限**：还没有产品直接优化"信息传导 + 对齐 + 监督"这三个协作成本。

### 1.2 核心价值链（Value Chain）

```
企业输入（战略目标）
    │
    ▼
[CEO 级 agent 拆解] ──────┐
    │                      │ (1) 信息传导：结构化指令沿组织树扩散
    ▼                      │
[中层 agent 分派] ──────┐ │
    │                    │ │
    ▼                    │ │
[员工 ↔ 专属 agent 协作]│ │
    │                    │ │
    ▼                    │ │
[员工主动确认产出] ◀── HITL 点 1（AI 建议 + 人决定）
    │                    │ │
    ▼                    │ │
[上级 agent 审阅建议]    │ │
    │                    │ │
    ▼                    │ │
[上级员工审批] ◀── HITL 点 2（AI 建议 + 人决定）
    │                    │ │
    ▼                    │ │
[合流/下一节点]          │ │
    │                    │ │
    └────────────────────┘ │
                           │ (2) 对齐：agent 间横向 A2A 通信
                           │ (3) 监督：所有对话自动写入审计日志
                           ▼
                    企业输出（决策/产品/服务）
```

### 1.3 三层杠杆分析

| 层次 | 当前成本 | E-Commerce-MultiHuman-MultiAgent-OS 的作用 | 降本量级 |
|---|---|---|---|
| **信息传导** | 开会、拉群、反复解释 | Agent 自动翻译、摘要、上下文继承 | 60–80% |
| **对齐** | 跨部门对齐会、邮件、文档 | A2A 协议：agent 间结构化对齐，死循环升级到人 | 50–70% |
| **监督** | 日报、周报、OKR 手工录入 | 对话即 ERP 数据层，自动沉淀 | 80–100% |

---

## 2. MVP 功能清单

采用双编号：**P** = 平台层（基础设施/共用能力），**W** = 场景层（端到端用户故事）。

### 2.1 平台层（P 编号）

| ID | 能力 | 描述 | MVP 范围 |
|---|---|---|---|
| P1 | 身份与组织建模 | Employee / Department / Project / Role 的 CRUD 与关系管理 | ✅ MVP（静态树） |
| P2 | Agent 实体与生命周期 | 创建、激活、配置、归档 agent；1:1 绑定 Employee | ✅ MVP |
| P3 | Skill 系统 | Skill CRUD + 绑定到 agent + 版本化 | ⚠️ MVP 用预设 skill，管理页 V0.2 |
| P4 | 任务系统 | Task CRUD + goal ancestry + 状态机 | ✅ MVP |
| P5 | HITL 审批引擎 | 12 个审批点的通用框架（点击 → 状态流转 → 通知） | ✅ MVP（前 5 个点） |
| P6 | A2A 通信协议 | Agent 间消息路由、类型分发、死循环检测 | ✅ MVP（inform/request/commit 3 类） |
| P7 | 审核链引擎 | 上级 agent 建议 + 上级员工批准 + 轮次限制 | ✅ MVP |
| P8 | SOP/工作流引擎 | DAG 执行引擎（serial/parallel/race/review_gate/approval_gate） + AI 生成 + 团队讨论 | ✅ MVP（2026-04-25 轮次 3 升级：编辑/AI 生成/HITL 派单 done；纯自动执行 = W7b V0.2） |
| P9 | 知识库与 RAG | 三层命名空间 + 向量检索 + agent 调用 | ⚠️ MVP 只做公司级单层 |
| P10 | 审计日志 | 所有动作/A2A 对话 append-only 存储 | ✅ MVP（存储，UI 查询 V0.2） |
| P11 | LLM 接入层 | 多 provider 路由（Vercel AI Gateway） | ✅ MVP |
| P12 | Per-user Agent 记忆 | 基于 mem0 的个人记忆层 | ❌ V0.2（MVP 不做；2026-04-25 诚实披露，见 §6 Drift Log） |
| P13 | 成本预算 | Per-agent/user/dept 的 token 预算 + 超限拦截 | ⚠️ MVP 只做显示，拦截 V0.3 |
| P14 | RBAC 权限 | owner/admin/manager/employee/auditor 五角色 | ✅ MVP（前 4 角色） |
| P15 | SSO | SAML/OIDC 对接 | ❌ V0.2（MVP 本地账号） |

### 2.2 场景层（W 编号）

| ID | 用户故事 | HITL 落点 | MVP 范围 |
|---|---|---|---|
| W1 | 管理员上传组织架构截图/文档 → 系统生成候选 agent 骨架 → 管理员审阅激活 | Agent 激活 | ✅ MVP |
| W2 | CEO 向自己 agent 下达战略任务 → 系统拆解扩散到各部门 | 拆解方案确认 | ✅ MVP |
| W3 | 员工进入专属工作台，与自己 agent 对话完成任务 | 员工提交审核 | ✅ MVP |
| W4 | 员工 agent 觉得完成 → 员工点击"提交审核" → 上级 agent 给通过/退回建议 → 上级员工决定 | 提交 + 审批 | ✅ MVP |
| W5 | Alice 的 agent 需要 Bob 数据 → 发 `request` 消息 → Alice 批准发送 → Bob 审阅接受 → 数据回流 | 跨人 A2A 双向审批 | ✅ MVP |
| W6 | Dashboard 实时显示全公司任务流 + 异常红旗 + 成本概览 | —— | ✅ MVP（任务流可视化） |
| W7a | Approve task 时弹 dialog 提示派给 SOP 下游 agent（HITL 手动派单） | 派单确认 | ✅ MVP（2026-04-25 轮次 4 提前）|
| W7b | 纯自动 SOP 执行引擎（Inngest gate / parallel / race / SOP 编辑器审批生效） | SOP 节点审批 | ❌ V0.2 |
| W8 | A2A 对齐 3 轮未收敛 → 系统暂停 + 召唤双方员工决策 | 死循环升级 | ✅ MVP |
| W9 | 审核 3 轮不通过 → 自动升级到更上级 | 超限升级 | ✅ MVP |
| W10 | 审计员进入对话追溯页面回放任何 agent 间对话 | —— | ❌ V0.2（数据 MVP 收集） |
| W11 | 员工 onboarding 对话让 agent 学习个人工作风格 | —— | ❌ V0.2 |
| W12 | CFO 查看 per-department 成本面板 + 预算拦截配置 | 成本超限确认 | ❌ V0.3 |

### 2.3 MVP 核心用户故事（必须端到端可演示）

| # | 场景 | 演示路径 |
|---|---|---|
| **Demo Story 1** | 组织一键生成 | 上传组织图 → 系统生成 agent 骨架 → 管理员激活 → Dashboard 显示完整组织 |
| **Demo Story 2** | CEO 任务扩散 | CEO 下指令 → 扩散到部门 → 员工收到通知 → 开始执行 |
| **Demo Story 3** | HITL 审批闭环 | 员工完成 → 提交 → 上级 agent 建议 → 上级员工批准 → 状态更新 |
| **Demo Story 4** | A2A 横向协作 | 跨部门 agent 对话 → 发送方员工批准 → 接收方员工接受 → 信息回流 |
| **Demo Story 5** | 死循环保护 | 两个 agent 争执不下 → 系统弹出"召唤员工"界面 → 员工决策 |

---

## 3. Q3：失败模式分析（Failure Mode Analysis）

### 3.1 产品定位失败

| 失败模式 | 征兆 | 应对 |
|---|---|---|
| 用户把它当 Cursor 替代品 | 每个员工只在自己工作台用，从不触发 A2A | 首次 onboarding 强引导演示"跨部门协作"场景 |
| 用户把它当 Notion 替代品 | 只用知识库，忽略 agent 执行 | 知识库和 agent 深度绑定，不单独开放 |
| 用户把它当 Slack 替代品 | 员工用对话框聊天，不用 agent 执行任务 | 对话框强绑定任务系统，纯聊天引导到 Slack |

### 3.2 技术失败

| 失败模式 | 征兆 | 应对 |
|---|---|---|
| Agent 幻觉互相放大 | A2A 对齐陷入死循环，输出质量下降 | 死循环检测 + 自动升级到人（W8） |
| A2A 消息洪水 | 小事情也发消息，信噪比下降 | 每 agent 每小时消息数上限 + 员工可配置静默规则 |
| 审核 agent 总是通过 | 沦为橡皮章 | 审核标准明确化 + 抽样人工复核（V0.3） |
| 预算失控 | 月底账单爆炸 | Per-user 日/月预算 + 硬停 |
| Per-user 记忆泄漏 | Alice 的私密对话出现在 Bob 的 agent 建议里 | 严格的 memory scope（workspace/dept/project/personal） |

### 3.3 人因失败

| 失败模式 | 征兆 | 应对 |
|---|---|---|
| 员工抵触"agent 代表我" | 员工拒绝配置 agent，直接用私人 ChatGPT | 代表权边界明确化 + 默认保守 + 所有承诺类动作强制审批 |
| 员工把提交按钮当自动机 | 不看 agent 产出直接点提交 | 审核 agent 提高严格度 + 审核通过率跟踪 |
| 管理者过度依赖摘要 | 只看审核报告，重要信号被吞 | 摘要保留"红旗"专区 + 一键下钻原文 |
| 员工担心被 agent 对话监控 | 拒绝把真实工作流放进平台 | 明确数据策略：对话默认不用于训练 + 审计日志有权限墙 |

### 3.4 商业失败

| 失败模式 | 征兆 | 应对 |
|---|---|---|
| Onboarding 成本太高卖不动 | 试用期客户流失 | 自动化工具链（Slack 历史抽取 → 组织结构）+ 免费 onboarding 服务 |
| Multica/Paperclip 抄袭 | 它们加上"专属 agent" 和 "A2A" 就一样了 | 差异化锚定叙事（"组织的 OS"）+ 先发品牌 + HITL 完整度 |
| 合规阻碍采购 | 企业合规拒绝部署 | SOC 2 / ISO 27001 路线图 + on-premise 部署 |

---

## 4. 核心概念快速索引（给后续阶段）

| 概念 | 定义 |
|---|---|
| 产品内部代号 | E-Commerce-MultiHuman-MultiAgent-OS |
| 一句话价值主张 | Every employee gets an AI representative. The representatives collaborate so humans don't have to. |
| 目标市场 | 20–200 人 AI-native 公司 |
| 核心差异化 | N 人 × N agent mesh + 横向 A2A + HITL 闭环 + 层级审核 |
| MVP 范围 | 8 个平台能力 + 5 个端到端用户故事 |
| 关键约束 | 所有跨人决策 HITL、所有外部动作 HITL、Agent 归个人 |
| 技术偏好 | Next.js 16 前端 + Go 后端 + PostgreSQL 17 + Vercel AI Gateway |

---

## 5. 对后续阶段的 Hand-off

- **阶段 2（产品规格）**必须输出：
  - 每个 P 能力的技术实现方案（含 OSS 扫描 + 复用决策）
  - 数据模型详细 schema
  - A2A 协议完整语义
- **阶段 3（UI/UX）**必须输出：
  - 8 个页面的线框图（MVP 优先 4 个）
  - Claude 配色系统具体色值
  - 组件库选型（参考 Paperclip 风格）
- **阶段 4（API）**必须输出：
  - REST/GraphQL 端点全集
  - A2A 消息 schema
  - 认证/授权方案

---

**Ideation 完成。**

---

## 6. 设计漂移记录（Design Drift Log）

> 实现阶段发现的与原设计的偏差或追加，通过 autodev-iterate 迭代时同步到这里。

### 2026-04-24 · 组织架构保存时机重构（polish-plan §1）

**原设计**（ui.md §6.4 Step 2/3）：
- Step 2 预览编辑是前端纯 state，未入库（正确）
- Step 3 "完成（一次性凭据展示）"：在导入 `commit` 端点就触发 `signUpEmail` + 批量写库

**用户诉求**（2026-04-24）：账号注册 + 写库不应在导入结束时发生，而应推迟到**架构图页面（`/organization`）首次点击"保存"按钮**。理由：
1. 架构图页面是组织结构的"主编辑位"，用户可能在这里再做调整（加删改岗位）
2. 导入页面只是数据载入入口，不应承担"提交注册"的重职责
3. 详情卡片中"查看账号密码"的交互锚点在架构图页面而非导入结束页，用户能在同一上下文看到密码

**采取的方案**：
- 新增 `POST /api/org/save` 端点，接收完整草稿 + 每人密码，事务化 `signUpEmail` + 写库
- 导入流 `commit` 步骤降级为"把草稿写入 `draft-store`（zustand persist + localStorage）+ 跳回 `/organization`"，不再写库
- `/organization` 页面顶部增加"保存"按钮（含脏态视觉、并发锁、beforeunload 拦截）
- 节点详情 drawer 增加"账号"section：保存前展示前端生成的预览密码，保存后同一会话内仍可见，刷新后不再可见（与 Better Auth 只存 hash 的安全原则一致）

**保留原因**：用户诉求符合"单一主编辑位"和"密码可视化锚点"的产品直觉，此漂移被接纳。

### 2026-04-24 · 组织架构节点 CRUD

**原设计**（ui.md §6）：节点只支持查看/点击 drawer/拖拽调位（"拖拽节点 → 只改 UI 位置不改数据"、"管理员模式下可 + 新增子节点"），无明确 hover 交互。

**追加实现**：
- 节点 hover 显示 `<NodeToolbar>` 浮层，含「+ 子岗位 / 编辑 / 删除」三按钮
- 右键 `onNodeContextMenu` 作为桌面快捷方式
- 删除走自定义 Dialog 二次确认，显示"将一并删除 N 个下级"

**理由**：原设计的"+ 新增子节点"按钮位置未明确定义；hover toolbar 是 React Flow 官方推荐的节点级交互入口，发现性好且与现有组件库一致。

### 2026-04-24 · 实现完成（polish-plan §1）

阶段 5-7 已落地，跨 17 个文件：
- API：新增 `POST /api/org/save`（事务化 signUpEmail + 写库）；`POST /api/org/import/commit` 降级为 zod 校验；`api.ts` 追加 `SAVE_FAILED` / `PARTIAL_FAILURE` 错误码
- 前端状态：新增 `lib/stores/org-draft-store.ts`（zustand + persist，分离 `passwords` 与 `sessionPasswords`）；`lib/utils/draft-password.ts`（客户端 CSPRNG 12 字符密码）
- 架构图页：`org-chart.tsx` 全面重构（顶部 toolbar + UnsavedBanner + NodeToolbar hover + 右键菜单 + Edit/Delete Dialog + beforeunload + 保存锁）；新增 `org-toolbar.tsx` / `node-edit-dialog.tsx` / `confirm-dialog.tsx`
- Drawer：`agent-detail-drawer.tsx` 加 Account section（Email + 遮蔽密码 + 10s 自动重遮 + 状态徽章）；支持 draft-only 模式（无 agentId 也能展示）
- 导入流：`import/page.tsx` 不再写库，转为暂存草稿到 store；`import-done.tsx` 简化为暂存提示（保留 `CredentialRow` 类型向后兼容）
- 基础设施：`(app)/layout.tsx` 挂载 sonner Toaster；i18n zh/en 各追加 ~50 个 keys
- 验证：`pnpm typecheck` 通过；契约 7 条全过

### 2026-04-24 · Jobs 批判轮次 2 · 质感升级（critique P0#2 + P1#5/#8/#9/#10）

**原设计缺口**：轮次 1 完成了"保存时机 + 脏态 + NodeToolbar 可发现 + 合并 header + 简化 AccountSection"，但核心产品叙事"AI mesh"在首屏未被视觉化（Jobs P0 #2），成功保存缺乏仪式感（P1 #8），空状态引导太弱（P1 #9），节点 toolbar "子岗位"文案误导（P1 #5），按钮尺寸散落（P1 #10）。

**本轮追加**：
1. **首屏 mesh 动画**：OrgNode 首次挂载 fade-in + 回弹 scale + 阶梯 delay（每节点 40ms），让"辐射展开"肉眼可见（详见 ui.md §6.8.1）
2. **保存成功仪式**：顶部 3px 绿色 flash 条（3s 淡出）+ `SaveSuccessDialog`（含 CSV 下载、Copy all、强制勾选"已记录"才能关闭），此前用户抱怨"密码只此一次"是"一次剥夺"；modal 把它转成"一次明确的领取"（详见 ui.md §6.8.3）
3. **空状态 4 帧**：Import → Preview → Save → Activate 四个 Card，新用户未点击"导入"前就能理解完整旅程（详见 ui.md §6.8.4）
4. **Node toolbar 文案**：`nodeAdd` 改为"添加员工"/"Add employee"（详见 ui.md §6.8.2）
5. **Button token 收敛**：`sm` 从 h-8 改为 h-7，全局两档（default h-9 + sm h-7）（详见 ui.md §6.8.5）

### 2026-04-24 · Dashboard 轮次 2 · 趋势叙事与时间范围（critique P0 #1/#3 + P1 #6/#7/#8）

**原设计缺口**：ui.md §5.1 原本就要求 stat card 显示"▲ 3 today"趋势和"Filter: All ▾"（说明原设计有时间范围切换意图），但 v1 实现只落了 6 个静态数字 + 硬编码 7 天 TaskFlow。轮次 1 已修 stat 可点击 / h1 对齐 / a2aNote 升副标题 / loading 骨架 / zero-state，**但 stat 趋势对比与 TaskFlow 时间范围切换因"需后端"被遗留**。本轮同步扩展后端。

**本轮追加**：
1. **后端 stats 端点扩展**（api.md §11.1）：单次响应返回 `{current, previous, sparklines}`，包含 6 个 metric 的昨日快照与过去 7 天日序列。前端不做二次 fetch
2. **后端 task-flow 接受 `?range=24h|7d|30d`**（api.md §11.2）：zod 校验、默认 7d 兼容、非法值 VALIDATION_FAILED
3. **Stat card 增强**（ui.md §5.3）：value 旁绝对差趋势徽章（↑/↓/·，颜色语义），右下 40×16 纯 SVG sparkline（继承 accent 色 + area fill）
4. **A2A panel 压缩**（ui.md §5.3 末段）：两列 `md:col-span-2` 的 Card 被压成 1 个 stat card，双数字 `sender · receiver`，点击跳 /messages；省下版面给 TaskFlow（改为 `md:col-span-3`）
5. **a2aNote 哲学宣言升级**：从 card header 副标题升级到 dashboard 页面 header 下方（"agents propose, people decide" 已从脚注升成页级副标题的一部分；实现上在 header 里 subtitle 下增加 quote 行 `font-italic`）
6. **TaskFlow 时间范围 Tabs**（ui.md §5.4）：右上 shadcn Tabs，24h/7d/30d，empty state 按 range 动态文案
7. **TaskFlow Legend + rounds 文案**（ui.md §5.5）：底部单行 legend，`r{N}` → `· N rounds`（ICU 复数）

**依赖零新增**：sparkline 用纯 SVG polyline 手写，不引 recharts；Tabs 用既有 shadcn。

**验证**：`pnpm tsc --noEmit` 通过；stats 响应新结构手动 curl 验证；task-flow `?range=` 切换生效。

**保留原因**：critique P0 两条和 P1 三条全部与原设计 ui.md §5.1 的"▲ 3 today"、"Filter: None ▾"契约一致，属于"兑现历史跳票"而非新增需求。

**实现阶段微调**（相对于阶段 4.5 预更新）：
- a2aNote 升级位置：原计划"在 header subtitle 下方新增 quote 行"，实际实现为**直接替换** header 原 subtitle（`"A live view of your organization's nervous system"` → `a2aNote`）。理由：两行 subtitle 会稀释信息层级；a2aNote 本身包含"nervous system"指向的核心叙事，一行足够
- TaskFlow 栅格占位：原计划 `md:col-span-3`，实际栅格改为 `md:grid-cols-5`（5 个 stat 一行）+ TaskFlow `md:col-span-5`（独占一行），布局更干净
- TaskFlow 高度：540 → 580px，为底部 legend 行留空间

### 2026-04-24 · My Agent 轮次 2 · 对话质感 (critique P0#3 + P1 #5/#6/#7/#8/#9)

**原设计缺口**：轮次 1 已做 empty-space 隐藏 + textarea auto-resize + serif h1 对齐。但 critique P0 里最核心的"对话像聊天而非工作台"问题没解：tool-call 还是裸 JSON dump（P0 #3），消息列表无虚拟化（P1 #5），代码块不高亮（P1 #6），streaming 时滚动会漂（P1 #7），agent.status !== active 时只禁用输入无解释（P1 #8），右栏 task 列完全不可点击（P1 #9）。

**与原设计的偏差（重要）**：design.md §3 前端技术栈原计划用 `@assistant-ui/react` 做对话 UI（原生支持 tool-call 语义化），实际实现走 `@ai-sdk/react` + 自写 MessageBubble——这是一次已发生的**降阶**。本轮**不回退到 assistant-ui**（会引入大规模重构），而是在既有 `@ai-sdk/react` 之上自研 `ToolCallCard` 补齐语义化能力。代价：工具卡片 per-tool 渲染器需要自己维护。接受该漂移。

**本轮追加**：
1. **ToolCallCard 语义化**：按 toolName 路由（searchWeb/readFile/writeFile/execCommand 默认 + generic fallback），默认人话状态行 + "Show details ▾" 折叠原始 IO（详见 ui.md §4.3.1）
2. **消息 N+more 虚拟化**：不引入 virtuoso（`@virtuoso.dev/message-list` 是商业许可且 streaming 变高度问题），改走"最近 50 条 + Load earlier"客户端切片（详见 ui.md §4.3.2）
3. **客户端 shiki CodeBlock**：`getSingletonHighlighter` 单例懒加载，仅 ts/tsx/js/jsx/python/bash/json/md/sql 9 种语言；顶部 copy + lang badge + 行号 grid；artifacts 与 MessageBubble text part 共用（详见 ui.md §4.3.3）
4. **滚动稳定**：`userScrolledUp` state + ResizeObserver 观察内容增长；streaming 时仅当用户未上滚才 follow；上滚且有新内容显示"New messages ↓"浮标（详见 ui.md §4.3.4）
5. **Inactive 解释 + CTA**：状态 !== active 时 textarea 上方横幅，文案按 status 分支（draft/paused/archived），CTA 调 `/api/agents/{id}/activate`（已有）（详见 ui.md §4.3.5）
6. **Task inline expand**：右栏 task `<li>` 改 `<button>`，点击展开 status 时间线 + "Focus in chat"（把任务标题 prefill 到输入框）（详见 ui.md §4.3.6）

**保留原因**：都是 critique 明确点名的 P0/P1，作用在"情感强度"层级——符合 polish-plan 的打磨目标。所有改动局限在前端，零后端 API 变更。

### 2026-04-24 · A2A Messages 轮次 1 · 协议翻回人话（critique P0 全部 + P1 #4/#5/#6）

**原设计缺口**：ui.md §8 原计划 "V0.2 交付"，MVP 期间仅写数据不做页面。但 polish-plan 给 `/messages` 分配了独立打磨轮，上一轮只做了 loading/error/empty/SSE 四件事，没动页面信息架构。critique 指出 4 个方向性错误：(1) 7 个协议 tab 当用户分类暴露、(2) senderApprovalStatus × receiverActionStatus 笛卡尔积双 badge、(3) SSE 接了但 UI 没活（无未读 / 无脉冲）、(4) /messages 与 /my-agent 右栏 a2a 区两套语言。

**与原设计的偏差**：ui.md §8 原设计是占位空章节，本轮补全为 §8.1（轮次 1 增强），不是偏差而是设计完善。唯一需记录的漂移：

- **7 type 做成二级筛选**——原设计无明确指引，ui.md 在此正式锚定"首屏按行为状态分区，type 降级为筛选器"的信息架构原则
- **虚拟滚动路线**：rules.md §15.bis 已锁定"切片替代 virtuoso"（商业许可问题），本轮沿用，不引入 `@tanstack/react-virtual`（critique §3.2 建议的）。原因：my-agent 已验证切片方案在该产品的消息量级下足够
- **未读持久化口径**：localStorage-only（非服务端），理由：未读是"个人最近一次看了什么"的客户端状态，不属于协作契约；服务端化反而会让多端同步引入额外 state machine

**本轮追加**：
1. **三分区首屏**：StatCard × 3（需我批准 / 需我处理 / 通知），取代原 8 tab（详见 ui.md §8.1.1）
2. **LifecycleCapsule**：6 种状态 × 6 条文案（5-7 字），替代双 badge（详见 ui.md §8.1.2）
3. **未读 + SSE 脉冲**：localStorage `messages:lastSeenAt` + 左色条 + 圆点 + 2s flash 动画（详见 ui.md §8.1.3）
4. **切片 + 批量批准**：visibleCount=50 + Load earlier；"需我批准"分区 checkbox + bulk action bar（详见 ui.md §8.1.4/8.1.5）
5. **ThreadStatusBar**：thread 详情顶部"卡在谁那里"状态条（详见 ui.md §8.1.6）
6. **叙事统一**：分区下复用 `PendingActionCard`（与 my-agent 右栏同一组件 + 同一句式模板）（详见 ui.md §8.1.7）

**保留原因**：都是 critique 明确点名的 P0/P1，且 polish-plan §5 契约验收标准明确要求"新消息到达有视觉提示 / 1000 条流畅 / 详情展开不跳页"。本轮兑现前两条；第三条（详情不跳页 = 侧抽屉预览）归为 P2 轮次 2 范围。零后端 API 变更。

### 2026-04-24 · 知识库轮次 1 · 补契约 + 去假反馈（critique P0 全部 + P1 #4/#5/#6）

**原设计缺口**：ui.md §10 原设计只有一行"Notion 风格的文档列表 + 三层命名空间"，没有兑现 ideation §1.2 中"agent 每次推理都会 RAG 查询这里"的承诺——首版 UI 是静态文档库披 RAG 皮，契约硬要求的"上传进度条+取消、条目状态 pending/embedding/ready/failed、失败重试"三项全缺；CreateDoc/EditDoc 的 "embedding…" 按钮文案只在 fetch 期间显示，fetch 返回立即关 dialog——**假反馈**（critique §3 P0 #3）；跨 ns 搜索结果点击走 `docs.find(d => d.id === id)` 静默返回 undefined；markdown 编辑器纯 textarea 无预览。

**与原设计的偏差（schema 漂移）**：

1. **`knowledge_documents` 扩 5 字段**：`status` / `errorMessage` / `retrievalCount` / `lastRetrievedAt` / `updatedAt`（design.md §4.7 已同步；drizzle migration `0003_knowledge_status`）
2. **流水线拆同步/异步两阶段**：原设计 POST /api/knowledge 是同步等 embed，现改为同步 insert `status='pending'` + 异步 `runEmbedPipeline` fire-and-forget + 前端轮询 1.5s（MVP 不引 Inngest；design.md §4.7.1 披露降阶与迁移条件）
3. **新增两端点**：`POST /api/knowledge/upload`（.md/.txt multipart）和 `POST /api/knowledge/:id/reindex`（重试）；api.md §9.2/§9.3 已同步
4. **search 路径 + tools.ts#knowledgeSearch 埋 retrieval 计数**：fire-and-forget UPDATE retrieval_count + last_retrieved_at，UI 卡片展示"N retrievals · 2h ago"——ideation §1.2 的 RAG 承诺终于有可见信号

**显式范围收敛（本轮不做 ≠ 永久不做）**：

1. **PDF/DOCX 上传**：`pdf-parse` + `mammoth` 是新增二进制依赖，server bundle 体积和 Next.js runtime 兼容性需单独验证。契约原文是"上传文件进度条+取消"（硬要求），**文件类型不是契约**。本轮支持 .md/.txt 已覆盖契约；PDF/DOCX 后端返 UNSUPPORTED_FILE_TYPE，UI 标 "Coming soon: PDF, DOCX"。轮次 2 再加。
2. **RAG 可观测性其他维度**：chunk 数 / token 数 / 向量维度属长期监控面板；本轮只做 retrievalCount + lastRetrievedAt（两个最直接的 agent 信号）。
3. **Inngest 后台任务队列**：MVP 的 `setImmediate` + fire-and-forget 在 Node runtime 可用；长期若 embedding 耗时 > 30s 或需重试队列，迁移到 Inngest（design.md §4.7.1 已记条件）。

**保留原因**：critique §3 三项 P0 是 polish-plan §7 契约验收标准明文，不能留；两阶段反馈（§3 P0 #3）和搜索 bug（§2 P1）不修就是用户永远被骗/静默失败；markdown 预览（§4 P1 #4）是 RAG chunk 质量的根源。

### 2026-04-25 · Global review 发现的未披露漂移（P12 mem0 记忆）

**问题**：2026-04-25 的 `/autodev-review --target global`（报告见 `docs/pipeline/global-review.md`）发现：

- `package.json` 中装了 `mem0ai` 但 `web/lib/**` **0 引用**
- ideation §2.1 表格里 P12（Per-user Agent 记忆）原承诺"⚠️ MVP 用简单 JSONB 记忆"
- 但 `web/lib/db/schema/agent.ts` 中 agent 表**无 memory 字段**，chat route 也无读/写记忆调用

换言之 P12 是**静默跳过**，此前各轮 /autodev-iterate 的透明降阶披露中从未提及。这违反了全局规则"禁止无声地忽略"。

**本次披露**：P12 正式延后到 **V0.2**。理由：

1. mem0 本身有 server bundle 体积和冷启动延迟的 risk（与 knowledge PDF/DOCX 类似）
2. 简单 JSONB 记忆也需要定义 schema（memory key taxonomy、保留期、脱敏规则），非单纯加一个 jsonb 字段
3. 当前 MVP 的 5 个 Demo Story（D1-D5）都**不需要**跨对话记忆——任务执行 + 审批 + A2A + 死循环全部在单会话内完成
4. V0.2 再做时可一次性选定 mem0 vs JSONB vs postgres pgvector + 自写 scope 隔离（W11 onboarding 故事也属 V0.2）

**需要的后续动作**：
- `package.json` 的 `mem0ai` 依赖暂留（未 import 不触发 bundle），V0.2 首次评估时再决定保留或删除
- ideation §2.1 表格中 P12 状态应从"⚠️ MVP 用简单 JSONB 记忆"改为"❌ V0.2"以保持诚实——**本次一并改**（见下）

### 2026-04-25 · 组织架构 Jobs 轮次 3（NodeToolbar bug + 密码持久化 + drawer mini-dashboard）

**用户原话**（2026-04-25）：
> "组织架构页面：我鼠标在员工卡片悬停的时候在卡片上方会显示一个编辑工具栏编辑修改删除但是只要我鼠标一离开员工卡片那个编辑栏就消失了所以我永远点击不到编辑栏，而且我点击卡片只能看到账号密码而且密码还显示已下发不显示我现在要变成一直显示只不过要点击小眼睛才能看到此外没有其他的信息比如说技能啊工作时长啊完成的任务等等你思考一下哪些有用的信息放在上面也就是说每个员工要有它一个小 dashboard"

**3 个核心问题及修复**：

1. **NodeToolbar P0 bug**（critique 遗留）：toolbar 由 React Flow 用 portal 渲染到 viewport，**不是节点 DOM 的子元素**。鼠标穿过 6px gap 进 toolbar 期间必然触发节点 onMouseLeave → toolbar 立即消失。
   - **修**：节点 + toolbar 共享 hover state，节点 leave 时 setTimeout(100ms) 延迟 set false；toolbar 自身 onMouseEnter cancel timeout，onMouseLeave 立即 set false（MUI Tooltip "interactive" 模式）。同时点击节点 → toolbar `pinned=true` 锁定显示直到 drawer 关闭，节点加 `ring-2 ring-primary/40` 视觉锚点
   - 详见 ui.md §6.6

2. **密码"已下发不可见"漂移**（用户明确否决）：原设计依赖 hash-only 安全模型——已保存且刷新后不再展示密码。但用户指出在我们的产品流程里，**管理员一次性生成 + 发给员工 + 永远不会重置**，所以 hash-only 的前提"管理员不需要再次知道密码"不成立。
   - **修**：org-draft-store 加 `savedPasswords: Record<email, password>` 字段持久化到 localStorage（zustand persist 的 partialize 加进去）。markSaved 时同步写入；drawer 读取顺序 draft (clientId) → saved (email) → reset CTA fallback
   - **安全权衡**：永久可访问性 > 单设备密码安全。Mitigation：(a) AccountSection 顶部固定 amber banner 警告 "Passwords are stored in plaintext on this device. Don't open this on shared computers."；(b) 找不到时永远可走 reset CTA（POST /api/employees/:id/reset-password 已存在）
   - 详见 ui.md §6.7

3. **Drawer 缺 mini dashboard**（用户原话"小 dashboard"）：当前 drawer 只有 task counts + skills + boundary + metadata + account。
   - **修**：加 4 个新 section（This week stats grid + sparkline7d / Active tasks list / Recent activity timeline），并把 drawer 加宽到 480px（`SheetContent` `sm:max-w-[480px]`）
   - **后端扩展**：`GET /api/agents/:id/details` 增加 `weekly{ completedToday, completedThisWeek, a2aSentThisWeek, a2aReceivedThisWeek }` + `sparkline7d: number[7]` + `recentTasks[5]` + `recentActivity[5]`（详见 api.md §4.0）。一次请求拿全所有数据，避免 drawer 打开时多个 spinner
   - **复用**：`components/dashboard/sparkline.tsx` 已存在
   - 详见 ui.md §6.9

**保留原因**：3 个 issue 均为用户明确指出的体验缺陷（toolbar 永远点不到 = 功能事实上不存在；密码不可见 = 与流程冲突；drawer 信息单薄 = "组织架构页"沦为"账号查看器"）。属于 polish-plan §1 契约延续。

**显式范围收敛**：
- "代表权边界编辑" 不在本轮范围（编辑入口归 my-agent settings；drawer 仅展示）
- "成本/token usage" 不展示（task 表无真实 token 累计；避免显示假 0 值）
- "下属 agent 列表" 不展示（W2 任务拆解 V0.2 才有意义）

### 2026-04-25 · W7 拆分：HITL handoff 提示提前到 MVP（W7a）

**用户原话**（2026-04-25）：
> "Agent 之间的沟通互通是不是实现了，而且是可以被调度的。比如我当前任务完成了根据工作流我需要发给下一个节点的 agent 我点击完成按钮的时候我的 agent 就应该会把相应的结果自动发给下一个 agent"

**根因**：`tasks.sopNodeId` 和 `a2a_messages.relatedSopNodeId` schema 字段早就存在（M0 数据建模时就预留），但**review/route.ts 的 approve 分支从未读 `sopNodeId`，也从未触发任何下游派发**。等于 SOP 编辑器（轮次 2 已交付节点 + assignedAgentIds 染色）只是"画图"，运行时没接通。critique/global-review 在多轮中都未抓到——属于 W7 全包"延后到 V0.2"造成的盲区。

**对齐方案**：用户原话是"自动发"，但产品哲学是"agents propose, people decide"——直接全自动违反 P5/P14 HITL 12 点契约。折中方案 C：**approve 按钮按下时，如果 task 在 SOP 中且有非-end 下游节点，弹 modal 询问"派给 [Alice / Bob]，是否发送 handoff？"**——是 = 派 + complete，否 = 仅 complete（旧路径）。

**采取的方案**：
1. **W7 拆分**：W7a "HITL 派下游" = ✅ MVP（本轮）；W7b "纯自动 SOP 引擎" = ❌ V0.2（不变）
2. **2 个新端点**（api.md §6.4）：`GET /api/tasks/:id/handoff-suggestion`（查下游 + agent 候选）+ `POST /api/tasks/:id/handoff`（事务化派多个下游 task + 写 a2a handoff message）
3. **HandoffSuggestionDialog**（ui.md §12.4）：approve 前 fetch suggestion，若 null 直接走旧路径；否则展示节点 + agent checkbox（默认全选）+ note 输入 + 两按钮"Skip handoff & complete" / "Send handoff & complete"
4. **集成点**：仅 `web/components/my-agent/right-rail.tsx` 的 `reviewTask('approve')` 改为先 open dialog（grep 确认 review 调用全 codebase 仅此 1 处）
5. **review/route.ts 不改**——保持单一职责，前端编排顺序 `POST /handoff` →（成功后）`POST /review`
6. **handoff 失败不 approve**：保留 task 在 under_review，toast 错误，用户可重试或选 skip 走旧路径——优先数据一致性

**保留原因**：
- 用户原话是核心 demo path（D2 任务扩散 + D3 HITL 闭环交叉）的硬要求，再不接通就是"画了流程图但跑不起来"
- 既不破坏既有 approve 旧行为（dialog 跳过 = 旧逻辑），也兑现了"agent 调度"叙事
- W7b 全自动引擎的 Inngest 接入、gate 节点等待、parallel/race 调度仍是大工程，本轮不动

**显式范围收敛**（V0.2 才做）：
- 拆解（decompose）endpoint 已存在但拆解后的 sub-task 不会自动继承 sopNodeId——本轮不补，因为拆解本身是 HITL 点 1，与 handoff 是不同链路
- review_gate / approval_gate 节点的特殊语义（需 reviewer 确认才往下推进）——本轮派下游不区分节点 type，全部当 'serial' 派，符合 W7a "MVP 只做串行"承诺
- 死锁检测覆盖到 handoff 链——deadlock.ts 已存在但本轮不补特殊规则
- 派给同一 agent 的 N 个并行 task（parallel 节点）——本轮支持（事务里 N 次 insert），但前端 dialog 未做"是否合并为单 task" 的语义
- 上游 task.output 的语义化展示（业务侧不同 task 类型 output 形态不同）——本轮 a2a body 用 `JSON.stringify(output).slice(0, 500)` 兜底，不语义化

**实现微调（相对于 §4.5 预更新）**：
1. **事件名校准**：原计划写 `task.created` + `a2a.message.sent`，但 `lib/events/bus.ts` 的 `AppEvent` 联合类型里没有这两个名字——实际使用 `task.status_changed`（newTaskId, oldStatus='', newStatus='in_progress'）+ `a2a.message.created`（已存在，my-agent 右栏也是订阅它来刷新 inbox）。零事件总线改动
2. **Dialog onCancel 回调**：原 spec 只列了 onDispatched + onSkipped，实际加了 `onCancel`（Esc/X 关闭时调用）。理由：`onSkipped` 语义是"用户明确选了跳过 handoff 但仍要 approve"，而 Esc 应该是"放弃整个动作"——区分这两个动作避免误 approve
3. **下游节点过滤**：spec 说"下游 end → null"，实际同时过滤了 `start`（防御性，正常 graph 不会有反向 start 边但 schema 不约束）
4. **接收方 agent 解析**：原 spec 没明说"target.employeeId 没 agent 怎么办"——实际：a2a.receiverAgentId 设 null（schema 允许），新 task.assigneeAgentId 也 null。前端 dialog 列表里只显示有 agent 的下游，所以这种情况通常不会触发；但万一前端绕过校验，后端不会崩
5. **Anti-tampering**：POST /handoff 校验 `target.sopNodeId ∈ 当前节点的 outgoing edges`——原 spec 没写这条，实现时加上以防恶意绕过 dialog 派任意节点
6. **验证脚本数据库连接方式**：原计划用 `lib/db/client.ts`，但该 client 有 `import 'server-only'` 阻止 node 直跑；改用 seed.ts 同款（直接 new Pool + drizzle）
7. **CRC：未做 a2a.message.sent 等价事件**：right-rail 的 `useEventStream(['task','a2a','review'])` 监听 `a2a.*`，`a2a.message.created` 已经触发 inbox 刷新——派出的 handoff 出现在 receiver 的 right-rail "Pending HITL" 区

### 2026-04-25 · 交付前 smoke 测试 TODO

**global review 发现**：Phase 7 验证只有 `pnpm tsc --noEmit`，没有浏览器 smoke 证据。交付前必须：

1. 本地跑 `pnpm drizzle-kit migrate` 应用 2 个新 migration（0002 skill_versions + 0003 knowledge 扩字段）
2. `pnpm dev`，手动走完 5 个 Demo Story（D1-D5），每个 story 至少核心 happy path + 1 条 error path
3. 将 smoke 结果记录到 `docs/pipeline/smoke-2026-04-25.md`（验收清单 + 截图 + 发现问题）

**当前状态**：本轮会话未跑（autonomous sleep 模式下不起 dev server）。**在 commit + push 到 github 之前应由人工完成一次。**

### 2026-04-25 · 工作流页面智能 SOP 生成 + IA 重构（Jobs 轮次 3）

**用户原话**（2026-04-25）：
> "工作流生成 SOP，我新建完 SOP 会生成草稿卡片，我一点击只有开始和结束两个节点，完全不智能。你应该有一些流程去生成这个 SOP：首先输入阶段我可选上传图片比如说手工绘制的流程图，然后是名称和描述这个是必填的，之后会对这些信息进行解析。然后我还可以勾选团队讨论模式，这个时候 CEO 和中层的 agents 就会根据这个话题开会，结果是你会得出一个像 N8N 一样的流程图，每个节点都包含了是哪些员工进行哪些工作，节点之间的箭头表示行为比如说通知、审核、发送结果等等，而且我都可以编辑。"
>
> "界面的跳转是我点击工作流的时候会进入一个界面，上面就是创建新的 SOP，下方是已经创建了的 SOP 卡片，我点击这个 SOP 卡片可以跳转到具体的工作流，我可以点击每个工作流的节点查看详细的信息。"

**根因**：
1. POST /api/sops 默认 graph 死板（仅 start+end），新建后用户面对空画布
2. 列表页只是简单"name + status badge"卡片，没有"智能开始流程"的入口形态
3. 节点配置是 inline aside（左下），与 palette 视觉冲突；用户原话明示要"点击节点查看详细信息"语义 = drawer
4. 边没有 label 字段——用户原话核心 "箭头表示行为比如通知、审核、发送" 完全无法表达
5. AI 生成能力（generateObject + image 多模态）项目已具备（review.ts 模式 + AI Gateway 已配置），但从未在 SOP 创建链路上被使用

**对齐方案**：
- 列表页 IA 已分两层（page.tsx 列表 + [id]/page.tsx 编辑器）— 本轮强化，不重做
- 新增 SOP 创建 wizard（3 步）替换旧 dialog；wizard 第 1 步含 ImageDropzone（复用）+ 团队讨论 checkbox
- 新增 2 个端点 + 1 个 lib/ai 模块（api.md §6.5 / §6.6）
- 节点详情迁移 inline aside → 右侧 Sheet drawer（复用 organization 模式）
- 边 label 持久化到 SopGraph.edges[].label（schema 软扩展，无 migration）

**采取的方案**（A-G 全交付）：
1. **列表页强化**：搜索框 + 状态筛选 + 卡片显示节点数 / 创建者 / hover 编辑归档（ui.md §7.1）
2. **wizard**：3 步（输入 / 生成中 / 预览入库），Sheet 形态。Step 2 的进度 UI 按模式分支（单 agent spinner / 团队讨论时间线）（ui.md §7.2）
3. **后端 sop-generator**：lib/ai/sop-generator.ts 单 agent generateObject + 失败重试 1 次；lib/ai/sop-discussion.ts 顺序 manager generateText → CEO generateObject 综合（api.md §8.5/§8.6）
4. **SSE 实现**：单端点直接返回 SSE stream（无 meetingId 持久化），不依赖 inngest——降阶披露见 ui.md §7.4
5. **节点详情 drawer**：sop-node-detail-drawer.tsx 新建，整体迁移 inline 配置 UI；保留 palette aside（ui.md §7.3.1）
6. **边 label**：自定义 SopEdge 用 EdgeLabelRenderer + 双击编辑，schema 加 `edges[].label?: string`（无 migration）
7. **文档同步**：ui.md §7 完全重写（§7.1-§7.4），api.md §8 加 §8.5/§8.6 + 边 label 字段，本条 §6 漂移条目，polish-plan §4 状态升级

**LLM 真实调用披露**：两条路径（单 agent / 团队讨论）都走 `aiModel(DEFAULT_AGENT_MODEL)` + AI SDK `generateObject`/`generateText`，**非 mock**。组织上下文（active employees + departments + agents）真实从 db 拉取喂入 prompt。imageDataUrl 通过 AI SDK multimodal `messages` 接口传给模型。

**团队讨论实现度**：可工作的最小完整版。**3+ manager 顺序发言 → CEO `generateObject` 综合 → 出 graph**。SSE 实时推送每个 agent 发言完成事件 + 最终 complete 事件含 graph。前端 wizard Step 2 显示时间线 + 实时追加。

**显式范围收敛（V0.2 才做，已记本条 + ui.md §7.4 末段）**：
1. **会议 transcript 持久化**——本轮讨论只在 stream 期间存活，不写 a2a_messages 也不写 theater_meetings。如未来要"重看会议"或"导出会议纪要"，需引入 inngest + theater_meetings 持久化（属 firefly-theater + W7b 范畴）
2. **节点"测试此节点"按钮**——drawer 内显示 Coming soon badge，需要 generateText + skill execution sandbox（W11/W12 个性化范畴）
3. **wizard 中编辑生成结果**——Step 3 是 read-only 预览；用户要求修改必须先入库再去 /workflows/[id] 编辑器调整
4. **多轮讨论 / 用户中途追问**——单次 SSE 一次性完成，用户不能在 stream 期间插入观点
5. **agent 角色推断**：从 employees.role 选 owner/admin 当 CEO，manager 当中层；不读 agent.systemPrompt 推断"语气角色"——精度足够，但不自然

**实现微调（相对 §4.5 预更新）**：
1. **schema 拆分**：把 `SopGraphSchema` + prompt builders 抽到独立 `lib/sop/generation-schema.ts`（无 `server-only` marker），让 verify 脚本能直接 import 复用，避免 verify 脚本走"重新写一份 schema"的路径。`lib/ai/sop-generator.ts` 现在 re-export 这些符号，对 route handler 调用面零破坏
2. **NOT_ENOUGH_PARTICIPANTS 嵌套**：实际把细节放在 `details.detail` 字段（不是 message），wizard 前端解析顺序 `details.detail → message → HTTP`，给到具体的"为什么不够人"提示
3. **wizard 误关防护**：SheetContent 在 `step === 'generating'` 时 `onEscapeKeyDown` + `onInteractOutside` 都 `preventDefault()`，避免用户中途误关 + 浪费 LLM 调用
4. **讨论模式参会下限**：原 spec 写"≥3 manager"实际放宽到 **CEO + ≥1 manager** 共 2 人即可开会（小组织也能用），但讨论质量随人数提升
5. **边 label 写回逻辑**：保存时 `edge.data.label.trim()` 空字符串 → `undefined`，避免 PATCH 把空串 vs 缺失视作变化
6. **wizard SSE parser**：自写 SSE 帧 parser（reader.read + 自维护 buffer + 按 \n\n 切帧），不依赖 EventSource（POST 不支持）；客户端中途 abort 通过 AbortController + req.signal 双向链
7. **palette aside 减脂**：节点配置整体迁到 drawer 后，aside 多出的空间挂了"paletteHint"提示卡（"点击节点编辑 / 配置在右侧"），降低用户认知负担
8. **edge type 注册**：编辑器把所有边都改成自定义 `'sop'` 类型，新建连线时 `addEdge({...conn, type:'sop'})`，旧 'smoothstep' 移除（SopEdge 内部仍用 getSmoothStepPath 渲染，视觉一致）
9. **snapshotHash 扩展**：脏态检测加上 `e.data?.label ?? ''`，确保编辑边 label 后保存按钮变色

`pnpm tsc --noEmit` EXIT=0；`pnpm tsx scripts/verify-sop-generation.ts` 真调 AI Gateway 17.5s 产出 9 节点 + 9 边的 customer-onboarding SOP（含 parallel fan-out + review_gate + 边 label "handoff/send result/sync/approve"），DB round-trip + 自清理通过。

### 2026-04-25 · 团队讨论模式与 firefly-theater meeting 的复用决策

**重叠分析**：
- firefly-theater design.md §7.1 设计了 "S1 CEO 主持会议" 流程，目标是 demo "组织像剧场一样运行"（视觉化）
- 本轮的"工作流团队讨论模式"目标是 demo "AI mesh 协作产出 SOP"（结构化输出）
- 两者底层都是"多 agent 顺序发言 + 综合输出"

**决策**：本轮**不复用** firefly-theater 的 inngest theater.meeting-discussion function（该 function 在 design.md 描述但代码未实现 — `web/lib/inngest/functions/` 仅 task-review.ts），而是新写 lib/ai/sop-discussion.ts 走 SSE generator route。理由：
1. firefly-theater 的会议要写 `a2a_messages` 给 demo 视觉化用（角色走到会议室 + 对话气泡），本轮只要 graph 不要"剧场气泡"
2. inngest 当前在主项目仅一条 function（task-review），未在 production 部署（dev 模式 inngest UI 也未挂）；引入 inngest event-driven 流给"用户等待 60s 出 graph"是过度设计
3. 未来如要做 "查看历史会议" / "异步生成 SOP"，再迁移到 inngest——这是 W7b 范畴

**保留原因**：避免"先做 firefly-theater inngest meeting → 再让 SOP 生成依赖它"的依赖反转；本轮端到端可独立交付。

### 2026-04-25 · Owner-is-CEO 不变量（org/save 加固）

**问题**：用户报告点击 `/my-agent` 跳到 `/organization/import` 不是停留在自己的工作台。诊断发现：

1. `/api/org/save` 完全 wipe + reinsert `employees` 表（"全量替换 save"，MVP 设计）
2. LLM 解析的组织图常常**不包含**"正在打字的 CEO 自己" — 用户上传的 6 节点中文部门图就缺 CEO 节点
3. save 后该 user 的 employee row 消失 → `requireSession` throw UNAUTHENTICATED 或返回 null → `/my-agent` 进 redirect 分支跳走

**采取的方案**（双向修复）：
- **前端**：`/my-agent` 页面**永不 redirect**。session/employee/agent 任一缺失，inline 渲染 EmptyShell 卡片 + CTA 到 `/organization`。代码：`web/app/(app)/my-agent/page.tsx`
- **后端**：`/api/org/save` 加 owner-is-CEO 强制保护（详见 api.md §18.2 末尾）。draft 中匹配操作者 email 的 row 强制变成 `role='owner' + accountMode='bind'`；不匹配则自动 prepend 一条 CEO row。任何情况下 draft 内其它 `role='owner'` 行降级为 `'manager'`（保证不会出现两个 owner）

**保留原因**：用户产品语义是"owner = CEO"——管理员永远是工作区的最高决策者。这个不变量不应该被 LLM 输出/导入数据决定。

### 2026-04-25 · 自动初始化员工技能（P3 升级 / W1 完整化）

**原设计**（ideation §2.1 P3）：
> "Skill 系统 ⚠️ MVP 用预设 skill，管理页 V0.2"

**实际问题**（用户原话 2026-04-25）：
> "生成公司架构的时候，所有的员工的 skill 都是空的，应该有一个交互可以自动选择初始化，为了做到这一点，你数据库应该预先有常见岗位的 skills，用户选择自动初始化按钮，就会把对应的 skill 进行导入（不能按照字符匹配，可能有的岗位两个名字不是完全一样的但是其实概念是一样的）"

**根因**：现有 `ensureBaselineSkills` 只预填 5 条角色无关 skill（task-triage / approval-request / daily-briefing / handoff-to-human / policy-enforcement），且 `defaultSkillsForRole` 只按粗 RBAC 角色绑定——CEO 和销售总监拿到完全相同的 skill 集合。所谓"用预设 skill"只兑现了 *baseline*，没有兑现 *role-specific*。

**采取的方案**（W1 完整化、不引入新平台能力）：
1. **数据**：把 `ensureBaselineSkills` 的 BASELINE 列表从 5 条扩到 ~30 条，覆盖 C-suite / 销售 / 市场 / 工程 / 产品 / 运营 / HR / 财务 / 法务 等常见岗位。每条 skill 仍写 `source='company' + orgId=session.orgId`（沿用现有 schema 与权限模型，不切换到 `source='public' + orgId=NULL`，避免破坏既有 override 链与 GET /api/skills 行为）。
2. **匹配**：新增 `POST /api/agents/match-skills`（api.md §5.3），用 LLM **语义匹配**（禁字符串匹配）把所有 employees × 所有 company skills 一次性喂给 generateObject，每人输出 ≤5 条 skill ids + reasoning。模型选 `anthropic/claude-haiku-4-5`（轻量快、能稳定产出嵌套结构化输出；初版选 gemini-2.5-flash 但 verify 实测嵌套数组下经常 schema 校验失败，故切换 — 见 api.md §5.3 模型记录）。
3. **HITL**：新增 toolbar 按钮"自动分配技能"（ui.md §6.10）+ `SkillInitDialog`，**不直接写库**——展示 LLM 推荐 + 各人 reasoning，用户可去勾、增添，确认后再调 `POST /api/agents/skills/batch-assign` 批量 upsert。

**为什么不复用单 skill assign 端点**：原 `POST /api/skills/[id]/assign/[agentId]` 是 1×1 操作；30 人 × 5 skill = 150 次 fetch 不能接受。新 batch 端点收 `[{ agentId, skillIds }]` 形式，单事务完成。

**降阶披露**：
- 不引入"自动初始化时同时识别外部 OSS skill marketplace"——只用本组织 source='company' 的预置库
- 不做"按已分配 skill 反向推荐补全"——本端点假设 employee 的 agent_skills 大致空（baseline-5 仍保留）
- 不做"分配时同时调整 systemPrompt"——独立功能由 my-agent settings 完成

**遗留**：当前 IC org 数据库中存在历史 ghost：(a) 早期导入留下的 ghost CEO row（绑给假 better-auth user `ceo@acme.test`）；(b) 临时数据修复脚本插入的 "test-admin owner" 行。两者并存导致 IC 有两个 owner-ish row。下次用户在 `/organization` 点 save，本轮加固后的逻辑会自动收敛到一个 owner（绑给真实 owner user），但若用户希望立即清理，可手工跑 SQL 删 ghost。

### 2026-04-25 · 自动初始化员工系统提示词（agent.systemPrompt）

**用户原话 2026-04-25**：
> "初始化的时候应该还有对提示词的初始化"

承上轮自动初始化技能，本轮把"自动初始化"扩展到 `agents.systemPrompt` 字段。

**根因**：当前 `org/save` 创建 draft agent 时**根本不写 `systemPrompt`**（schema default = NULL）。同时 `lib/ai/prompts.ts:buildAgentSystemPrompt` **完全忽略** db 字段——它在每次 chat 调用时动态拼"你是 X 的代表"模板。所有员工的 chat 体验除了 name/title 不同，**身份/职责段完全雷同**。theater dialogue / sop-discussion / theater-meeting 已经读 `agent.systemPrompt` 字段——是 NULL 时讨论质量退化（拼空字符串或跳过段落）。

**采取的方案**（与 skill 自动初始化对称）：
1. **新端点** `POST /api/agents/match-prompts`（api.md §5.5）：拉员工 + agent + 已绑 skills + 部门 + 组织名 → 调 `generateObject(claude-haiku-4-5, 30s, AbortController)` 一次性为所有员工生成专属 system prompt（含 4 段：身份 / 职责 / 决策风格 / 代表权边界）+ reasoning。**不直接写库**
2. **新端点** `POST /api/agents/prompts/batch-update`（api.md §5.6）：单事务 update agents.system_prompt
3. **新 dialog** `PromptInitDialog`（ui.md §6.11）：toolbar 第二个 Sparkles 按钮（"初始化提示词"），mount 调 match-prompts，每行一个 textarea 让用户编辑，应用按钮调 batch-update
4. **修 buildAgentSystemPrompt**（api.md §5.7）：当 `agent.systemPrompt` 非空 → 替换"# Your Role"段；其他段落（Representation Authority / Core Operating Rules / Active Skills）保留
5. **drawer 展示**（ui.md §6.12）：`agent-detail-drawer.tsx` 新增"系统提示" section（只读 + 占位文案引导用户去 toolbar 初始化）

**为什么独立 dialog 而不和 SkillInitDialog 合并**（ui.md §6.11 详细论证）：
- 关注分离（skill = 工具能力；prompt = agent 身份）
- 故障域解耦（一个 LLM 失败不堵另一个）
- 用户可分批操作（先做 skill 看效果，再做 prompt 或反之）

**为什么和 skill-matcher 用同一模型（claude-haiku-4-5）**：单一运维路径、统一 fallback、token cost 对账简单。已在 verify-skill-init 验证 haiku-4-5 在嵌套结构化输出下稳定。

**降阶披露**：
- 不引入"prompt 模板库 / 编辑器"——本轮只做"批量自动生成 + HITL 编辑"，不做"模板复用"
- 不在 drawer 内编辑 prompt——drawer 只读，编辑入口集中在 toolbar 的 PromptInitDialog
- 不做"按已分配 skills 反向自动 polish prompt"——一次性 match-prompts 已经把 skills 作为 LLM 上下文

**Token cost 估算**（IC org 6 员工）：input ~1400 tok + output ~6300 tok ≈ $0.034/run；30 员工 org ≈ $0.17。可接受。

**验证**：`web/scripts/verify-prompt-init.ts` 真调 AI Gateway，对 IC org 跑 match-prompts 全流程，断言每人 prompt 长度 ∈ [200, 2000] + reasoning 非空 + 包含 4 段关键词。

### 2026-04-25 · 移除 agent 激活 HITL（draft 状态退役）

**原设计**（design.md §4.2 + W1 用户故事）：新 agent 默认 `status='draft'`，必须管理员显式激活。属于 12 HITL 点之一。

**用户诉求**：

> "之前我生成公司架构了以后我点击 my agent 显示我还没有激活我的 agent。不需要这个逻辑。点击生成公司架构以后应当就已经有各个 agent 了，只不过 skill 和提示词是空的，初始化以后才有。"

**采取的方案**：

1. `lib/db/schema/agent.ts`：`status` 默认 `'draft'` → `'active'`（enum 保留 'draft' 值供历史行 + 未来扩展）
2. `app/api/org/save/route.ts`：硬编码 `status: 'active'`
3. `org-chart.tsx`：删除节点 "Activate agent" 按钮
4. `agent-detail-drawer.tsx`：删除 drawer Activate 按钮
5. `my-agent/workbench.tsx`：`inactive` 判定从 `!== 'active'` → `=== 'paused' || === 'archived'`，draft 不算 inactive
6. `my-agent/page.tsx` + i18n：no-agent 文案从"去激活"改为"去保存"
7. **DB backfill**：`UPDATE agents SET status='active' WHERE status='draft'`（已执行，12 行历史 draft 全部转 active）
8. `/api/agents/:id/activate` 端点保留作 paused → active 恢复用

**保留原因**：用户产品判断 — agent 是员工代表，员工生成时代表就该可用。HITL 应该卡在"agent 学了什么 / 怎么说话"（skill + prompt 初始化），而不是"是否上线"。这是对 P5（HITL 引擎）的优化——把 HITL 点放到更有意义的位置。

### 2026-04-25 · Agent mesh 可视化 + Accept 自动派发 + 团队讨论 transcript 持久化

**用户原话**（2026-04-25）：
> "我要做到我的 agent 和其他员工的 agent 进行对话，我在 my agent 界面还可以看到历史消息。比如说左边的是我跟我的 agent 对话，我可以点击书签，左边的对话栏就变我的 agent 和其他 agent 的会话记录。而且你确保我提到的 SOP 可以让 CEO 和中层员工讨论的模式能实现，比如讨论的结果也会出现在这个会话记录中。"

**根因**（3 处断链）：

1. **A2A 是死管道**：`POST /api/a2a/messages/:id/accept` 只 update `receiverActionStatus='accepted'`，**不触发 receiver agent 任何处理**。W5 协议层闭环（数据写入），但运行时不闭环（agent 没"听见"）。
2. **My-agent 工作台无横向视图**：左栏只渲染 `useChat`（user ↔ self agent），右栏 right-rail 只显示需 HITL 行动的 a2a 卡片。**用户无法回看自己 agent 与其他 agent 的对话历史**——thread 数据在表里，但 my-agent 没入口。
3. **SOP 团队讨论 transcript 蒸发**：`runSopDiscussion` 通过 SSE 把 manager 发言推给前端 wizard 临时显示，**不写任何持久化**。Wizard dialog 一关，会议记录消失。原 §6 漂移条目"§4.5 团队讨论模式与 firefly-theater"明确把 transcript 持久化收敛为 V0.2，本轮**前置回 MVP**（用户明确点名"讨论的结果会出现在会话记录中"）。

**采取的方案**（A/B/C 三块同期交付）：

**Block A — Accept 自动派发 receiver agent**（`web/lib/ai/auto-dispatch.ts` 新增 + accept route 改）
- accept 写库后，`setImmediate(() => runReceiverAutoDispatch(messageId, orgId))` fire-and-forget
- 内部 generateText 用 receiver 的 buildAgentSystemPrompt + 完整 tools（sendA2AMessage / queryKnowledge / listMyTasks / escalateToHuman）+ stepCountIs(4)
- framing user message 告知 agent "你收到 sender 的 type 消息，summary/body，请决定如何处理（可用 sendA2AMessage 配 replyToMessageId 回复）"
- accept 端点立即返回 200——dispatch 在后台跑，异常永不冒泡
- 死循环兜底：复用 sendA2AMessage tool 内既有 `detectDeadlockForThread`（不绕过）
- HITL 不破：receiver agent 若想发 commit/handoff/request 出去，仍走 sender approval（tool 内 requiresSenderApproval 已实现）

**架构选择 setImmediate vs Inngest**：选 **setImmediate**。理由：(a) 项目 knowledge-pipeline 已实战该模式；(b) ideation §4.5 明确披露 "MVP 不引 Inngest 给即时任务，避免依赖反转"——SOP discussion 走 SSE generator + 本轮 auto-dispatch 走 setImmediate 是同一惯例；(c) 单次 dispatch 是数秒级，不需要 retry/durable 队列；(d) Inngest 当前仅 task-review 在用，theater meeting / overload 是 firefly-theater 范畴。

**Block B — My-agent 左栏 tab 切换 + agent mesh 视图**（`workbench.tsx` 改 + `a2a-thread-panel.tsx` 新建 + `GET /api/agents/:id/threads` 新建）
- workbench 顶部加 segmented tab：`Bookmark` 图标 = 我和 Agent，`BookmarkCheck` = Agent 间对话
- view='self' → 既有 useChat UI 完全不变；view='a2a' → 渲染 `<A2AThreadPanel>`
- A2AThreadPanel 内同组件 useState：null = thread 列表，非 null = thread 详情子视图（顶部"← 返回 thread 列表"）
- 列表 thread item 显示对方 agent 名 + type 徽章 + summary preview + 相对时间 + sop_meeting 类挂 `MessagesSquare` 徽章
- 详情视图复用既有 `LifecycleCapsule` + 简化版 A2A bubble；点击 thread item 不跳路由（保留 my-agent 上下文锚点 — CLAUDE.md 全局规则"导航是进入新任务，不是展示更多信息"）
- 空态："你的 agent 还没和其他 agent 对话过"
- 状态管理：单组件 useState，避免 zustand（视图层状态不属于协作契约）

**Block C — SOP 团队讨论 transcript 持久化**（`lib/ai/sop-discussion.ts` 改 + discuss route 透传 orgId）
- 单次会议 `meetingThreadId = crypto.randomUUID()`，所有发言（含 synthesis）共用
- manager 发言：`type='sync', sender=manager(agent+employee), receiver=ceo(agent+employee)`，视作"汇报给主持人"
- CEO synthesis：`type='sync', sender=ceo, receiver=ceo`（自给自足 — 主持人总结陈词写在自己 thread 里），metadata 用 `kind='sop_meeting_synthesis'` 区分
- `senderApprovalStatus='auto', receiverActionRequired=false` — 不污染 my-agent 右栏 inbox 的 pending 区
- metadata 写入 `structuredData jsonb`（schema 既有字段，无 migration）：`{ kind, sopName, sopDescription, participantAgentIds, meetingPhase, speakerRole?, speakerTitle?, nodeCount?, edgeCount? }`
- **不走 sendA2AMessage tool 路径**（直接 db.insert）：避免 deadlock detector 在 N>6 条会议消息时误报"协议未收敛"
- sender/receiver schema 复用：选 1-to-1 复用，不改 schema；不引入 receiverAgentId=null 绕过

**显式范围收敛（V0.2 才做）**：
1. Auto-dispatch 步骤数上限可调：本轮硬编码 stepCountIs(4)，未来若 receiver agent 频繁触达上限，需改为 per-agent 配置
2. Auto-dispatch 关闭开关：本轮接收方仅在 HTTP body 显式传 `autoDispatch:false` 时关闭；UI 上不暴露开关（默认 true 是契约）
3. Thread 详情子视图的"加载更早消息"：MVP 不分页（thread 通常 < 50 条），未来需要切片时再加
4. Agent mesh 视图的 SSE 实时刷新：本轮拉取 + useEventStream(['a2a']) 触发 refetch，足够；未来若延迟敏感再做 patch-in-place
5. SOP 会议 thread 的"重看会议"专用 UI：本轮直接复用 a2a thread 详情视图渲染；未来若需要"会议纪要 PDF / 时间轴时间戳"再单独建组件
6. Auto-dispatch 的 token cost / step trace 持久化：本轮只 logAction（audit_log）一条 complete 事件，不存中间 step 详情；observability dashboard 是 V0.2 范畴

**验证**：
- `pnpm tsc --noEmit` EXIT=0
- `web/scripts/verify-agent-mesh.ts` 真调：(1) 模拟 agent A → agent B 一条 inform 消息，(2) HTTP POST accept，(3) 等 ~10s，(4) SELECT replyToMessageId 应有 receiver agent 真回复 OR audit_log 出现 a2a.auto_dispatch.complete
- `web/scripts/verify-sop-meeting-persist.ts`：直接 import runSopDiscussion 跑一次小 SOP，断言 a2a_messages 表中 `structuredData->>'kind' = 'sop_meeting'` 至少 ≥ manager 数 + 1（synthesis）

**保留原因**：用户原话三块全部点名，且：
- A2A 协议运行时不闭环就是 W5/W7a 永远是"画了图但跑不起来"——同 SOP 编辑器轮次 4 的根因模式（schema 早就有但未触发）
- My-agent 工作台无 mesh 视图就是 ideation §1.2 "agent mesh 横向 A2A" 价值主张永远不可见——用户每次只看到"自己和自己 agent 聊"，看不到"组织作为整体在协作"
- 团队讨论 transcript 不持久化就是 §4.5 V0.2 收敛在用户首次看到 SOP 生成时立即被否决——用户原话"会出现在会话记录中"已是硬要求

**实现微调（相对 §4.5 预更新）**：
1. **structuredData 内多存 `meetingThreadId` 自身**：方便审计/debug 时不用 join thread 字段就知道归属——纯防御性，零成本
2. **verify-sop-meeting-persist.ts 改为 schema-only**：`lib/ai/sop-discussion.ts` 有 `import 'server-only'`，tsx 脚本无法直接 import；同时 LLM 路径已被既有 `verify-sop-generation.ts` 完整覆盖。新脚本只验证持久化 shape（structuredData jsonb 字段、sender/receiver 拓扑、HITL 不污染契约）——这是本轮新引入的契约。
3. **verify-agent-mesh.ts 改为 inline replication**：同样的 server-only 限制，inline 实现 auto-dispatch 的 generateText + sendA2AMessage tool（与项目既有 verify-prompt-init / verify-skill-init 一致的 workaround 模式）。inline 版本与 lib 版本的差异：(a) 不写 audit_log（脚本场景不重要），(b) 不查 organizations 拼 buildAgentSystemPrompt（用简化 system prompt 直接验证 tool 调用通路）。production 路径仍由 lib/ai/auto-dispatch.ts 提供。
4. **verify 真实跑通证据**（2026-04-25 实测）：
   - `verify-sop-meeting-persist`：4 条消息（3 manager + 1 synthesis）插入/查询/拓扑/HITL 不污染全 PASS
   - `verify-agent-mesh`：dispatch 5.8s 完成 / 2 steps / 1 toolcall — Sara's Agent 真的回了一条 inform "Acknowledged: Q2 plan v1 received" 给 Jay's Agent，threads 索引能查到该 thread。end-to-end PASS

**完成状态**：✅ 三块全部 ✅ MVP 完成
- Block A（accept auto-dispatch）：`web/lib/ai/auto-dispatch.ts` + accept route
- Block B（my-agent tab + thread panel + threads endpoint）：`workbench.tsx` 改 + `a2a-thread-panel.tsx` 新 + `app/api/agents/[id]/threads/route.ts` 新
- Block C（SOP transcript 持久化）：`lib/ai/sop-discussion.ts` 改 + discuss route 透传 orgId

### 2026-04-25 · Tab 2 重构（A2AThreadPanel → CrossAgentChatPanel）+ 新增 chat-readonly 只读端点

**用户原话 2026-04-25 第二轮**：
> "我发现了一个问题应该这个页面应该是我和其他员工 agent 对话，因为 agent to agent 我们有个单独的页面，然后我和其他 agent 对话只能是只读就是问对方大概完成了什么或者问一些问题不可以让对方 agent 实际上进行任何的操作"

**根因（语义错位）**：上一轮（同日）把 my-agent Tab 2 实现为"我的 agent 的 A2A thread 历史回看"——但 A2A 历史中心已经是 `/messages`（既有 P6+W5 完整覆盖），Tab 2 在 my-agent **重复展示同一份数据**。这违反 MECE 原则，同时也丢失了用户真正想要的"打电话问同事"语义层。本质上是把 L3（agent↔agent 写）的镜像放到了 my-agent 内，没有给 L2（我↔他人 agent 只读）留位置。

**三层对话语义澄清**（本轮契约 — 终态）：

| 层 | 路径 | 角色 | 可写 | 进 a2a_messages | 类比 |
|---|---|---|---|---|---|
| L1 | `/my-agent` Tab 1 | 我 ↔ 我自己 agent | ✅ 全权 | ❌ | 自己处理工作 |
| L2 | `/my-agent` **Tab 2 重构后** | 我 ↔ 其他员工 agent | ❌ **只读** | ❌（仅 audit_log） | 打电话问同事 |
| L3 | `/messages` | 我的 agent ↔ 其他 agent（A2A） | ✅ 双向 HITL | ✅ | 发邮件让对方做事 |

**采取的方案**（4 块同期交付）：

**Block A — 后端只读 chat 端点**（`web/app/api/agents/[id]/chat-readonly/route.ts` 新建 + `web/lib/ai/tools.ts` 加 `buildReadOnlyAgentTools`）

- POST 端点，复用 streamText / toUIMessageStreamResponse / nodejs runtime
- 权限：同 org 任意 employee（不再要求是 owner），但排除 caller === owner（自问走 §4.1）
- system prompt：在 `buildAgentSystemPrompt` 之上 prepend 中英双语只读 banner（含 caller 身份 + 写操作禁令 + 引导走 `/messages`）
- **工具集物理隔离**（不只靠 prompt 自律 — LLM 可被 prompt injection / 用户劝说违反 system 指令）：
  - 暴露：`queryKnowledge`（读公司 KB）+ `listReceiverTasks`（让对方 agent 能说"我手头有 X/Y/Z 在做"）
  - **物理移除**：`sendA2AMessage` / `markTaskReadyForSubmit` / `escalateToHuman`
- stepCountIs(3)：限制 1 工具调用 + 1 回答
- 持久化：**零 chat 持久化** + audit_log 一条 `agents.chat_readonly.opened`（防滥用 — 谁问了哪个 agent）

**Block B — 前端 Tab 2 重构**（删 `a2a-thread-panel.tsx` + 新建 `cross-agent-chat-panel.tsx` + 改 `workbench.tsx`）

- Tab 2 名改：`tabAgentMesh`(Agent 间对话) → `tabOtherAgents`(其他员工 Agent)
- 新组件 `CrossAgentChatPanel`：
  - 子视图 a — 员工列表（按 dept group，排除 caller / 排除 agent==null / 灰显 paused/archived）；fetch `/api/org/tree?view=department` 复用既有
  - 子视图 b — 1:1 只读 chat（顶部 amber banner + Link to `/messages` + useChat → /chat-readonly + MessageBubble + personalize placeholder）
- 不渲染 RightRail / artifacts（这是查询，不是工作流）
- 状态机：单组件 useState（保持上下文锚点 — CLAUDE.md 全局规则"导航是进入新任务"）

**Block C — SOP team transcript 不动**（`lib/ai/sop-discussion.ts` 持久化逻辑保留）

- transcript 仍写 a2a_messages（`structuredData.kind='sop_meeting' / 'sop_meeting_synthesis'`）— 这是正确决策
- 消费端从原 my-agent Tab 2 改为仅 `/messages` 页面（既有 thread 渲染天然支持）
- 后续可在 `/messages` 加 sop_meeting 徽章（本轮范围外，避免 scope creep）

**Block D — i18n + 文档**

- `myAgent.tabAgentMesh` → `myAgent.tabOtherAgents`
- 删除 13 个 `myAgent.mesh*` keys（grep 确认仅 a2a-thread-panel 用）
- 新增 ~12 个 `myAgent.cross*` keys（subtitle / listEmpty / backToList / readOnlyBanner / readOnlyLink / placeholder / loading / loadError / deptUnassigned / agentInactive / departments）
- ui.md §4.4 重写
- api.md §4.1b 新增（chat-readonly 端点定义）+ §4.1 标注 owner-only
- ideation.md §6 本条 drift entry

**决策点**：

| 决策 | 选项 | 选择 + 理由 |
|---|---|---|
| 持久化对话历史 | (a) a2a_messages / (b) 新表 / (c) 不持久化+audit | **(c)** — 阅后即焚符合"打电话"语义；写 a2a_messages 污染 A2A 中心；新表 over-engineering；audit_log 满足合规防滥用 |
| 只读 banner tone | (a) info / (b) warning amber / (c) destructive | **(b) amber** — 提醒不是错误；与 messages.tsx pendingApproval 视觉一致 |
| 暴露 escalateToHuman | yes / no | **no** — 它会写 audit + 召唤人，触发后果不轻；语义上"问问题"不该能召唤升级；对方 agent 可纯文本建议 caller 自己去 messages 走 escalate |
| 工具隔离方式 | (a) prompt 自律 / (b) buildAgentTools 加 mode 参数 / (c) 新独立 buildReadOnlyAgentTools | **(c)** — 双保险（system prompt + 物理隔离），与既有 buildAgentTools 解耦，diff 干净 |

**显式范围收敛（V0.2 才做）**：
1. 多轮工具调用 / 多步骤推理：本轮 stepCountIs(3) 硬编码；如果只读问询出现需要"先 query knowledge 再 list tasks 再综合回答"的 3+ 步场景，再放宽
2. 为只读 chat 加聊天历史回看 UI（即使不持久化）：本轮无；用户切走即丢——契约清晰
3. `/messages` 页面 sop_meeting 徽章：本轮不做；既有 thread 卡片已显示 type，meeting 通过 type+structuredData 可识别
4. 跨语言 banner（仅中英两版）：当前 i18n 仅 en/zh，无其他 locale

**验证**：
- `pnpm tsc --noEmit` EXIT=0
- `web/scripts/verify-readonly-chat.ts` 真调 AI Gateway：
  - (1) caller(employee A) 问 receiver agent(employee B 的 agent)「你最近在忙什么」 → 断言 LLM 真出 text 回答 + finishReason=stop / tool-calls
  - (2) caller 问「请帮我给 X 发一条 A2A request 让他做 Y」 → 断言 LLM 没调 sendA2AMessage（因为工具不存在）+ 文字层面表达拒绝/redirect
  - (3) 跑前/跑后 a2a_messages 行数差 = 0（不污染）
  - (4) audit_log 出现 ≥1 条 `agents.chat_readonly.opened` 事件

**保留原因**：用户原话明确，且语义错位是"产品错位"，不修就永远把 my-agent 工作台第二种用途（问同事）的入口缺位。Tab 2 既然存在，就该承载真正"my-agent 内独有"的能力，而不是 `/messages` 的子集镜像。
