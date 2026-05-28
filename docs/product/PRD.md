# Multi-Human Multi-Agent 组织协作平台 —— 产品需求文档（PRD v0.1）

> **状态**：骨架定稿，待工程师细化实现
> **文档类型**：产品需求文档（Product Requirements Document）
> **版本**：v0.1（2026-04-24）
> **核心命题**：从"1 人 + 多 agent"（Paperclip）和"多人 + 共享 agent 池"（Multica）推进到 **"多人各自拥有专属 agent + agent 之间横向协作"** 的组织级操作系统

---

## 0. 全局原则（读完整篇文档都必须记住的 6 条）

这 6 条原则贯穿每一页、每一个功能。任何实现上的权衡都以此为准。

1. **Agent 归属于人**：每个 agent 有且仅有一个 owner（员工）。Agent 是"员工的数字代表"，不是共享工具。
2. **Human-in-the-Loop 是默认、不是例外**：所有**跨人决策点**和**会产生外部后果的动作**都必须由人类点击确认。AI 只负责产生**建议 + 理由**。
3. **放大协作而非替代协作**：产品的目标是**降低组织内部协作损耗**，不是"替换员工"。员工在整个流程中始终是决策者。
4. **组织结构是动态图而非静态树**：支持员工、部门、项目、角色的动态变化。任何"一次导入定终身"的设计都是错的。
5. **审计永远可追溯**：任何 agent 发起的对话、决策、外部动作都必须可回看、可还原上下文、可归责到人。
6. **设计即契约**：PRD 指定的功能必须实现，不做降阶 fallback。对技术选型有疑问时在 PRD 阶段解决，不在实现阶段跳过。

---

## 1. 产品愿景与定位

### 1.1 一句话定义

> **给每个员工配一个专属 AI 代表，让代表之间横向协作，让协作过程自动沉淀为组织的数字神经系统。**

### 1.2 市场坐标

```
                Agent 归个人               Agent 归组织
             ┌──────────────────────┬──────────────────────┐
   放大个体  │  Cursor / Lovable     │   Paperclip           │
             │  1 人 + 1 agent      │   0 人 + N agent      │
             ├──────────────────────┼──────────────────────┤
   放大协作  │  【本产品】            │   Multica             │
             │  N 人 × N agent mesh │   N 人 + 共享池        │
             └──────────────────────┴──────────────────────┘
```

### 1.3 目标用户

- **主要**：20–200 人规模的 AI-native 公司（尤其是软件、咨询、媒体、研究机构）
- **次要**：传统公司内的创新部门、敏捷团队、项目制组织
- **不是目标**：1–5 人小团队（用 Cursor 够了）、500+ 人大企业（SSO/合规要求远超 MVP 能覆盖）

### 1.4 核心价值主张（对 3 类 stakeholder）

| 角色 | 获得的价值 |
|---|---|
| **CEO / 管理者** | 一个指令能扩散到全公司，得到经逐级 agent 审阅的决策简报，不必亲自拉会协调 |
| **员工** | 日常工作由 AI 副驾协助完成，跨部门对接由 agent 代劳，"翻译和传达"的时间被 80% 消除 |
| **组织本身** | 所有协作过程自动沉淀为可查询数据，天然形成 ERP / KPI / 合规审计的数据层 |

---

## 2. 核心概念与术语

生产级系统必须有统一的术语表，否则文档和代码会分裂。

| 术语 | 定义 | 例子 |
|---|---|---|
| **Employee** | 真实员工实体，稳定长期存在 | 张三（销售部） |
| **Agent** | 某位员工的专属 AI 代表，一对一绑定 | 张三的 agent |
| **Department** | 组织部门，稳定结构 | 销售部 |
| **Project** | 临时组织单元，可跨部门、多对多关联员工 | 2026-Q2 华东拓展项目 |
| **Role** | 员工在项目/部门中的角色（可多重） | 张三：华东区销售负责人 |
| **Skill** | 可复用的能力定义（prompt + 工具 + 数据） | "电话销售话术 v2" |
| **SOP / Routine** | 公司级或部门级的标准作业流程，以 DAG 表达 | 新客户开发流程 |
| **Task** | 一个具体可执行的工作单元，归属于一条 SOP 节点 | 本周撰写华东 A 客户方案 |
| **A2A Message** | Agent 之间的结构化消息 | 销售 agent → 法务 agent："这份合同是否可签？" |
| **Review** | 对完成产出的审阅动作，由审核 agent 建议 + 审核员工批准 | 主管对方案的通过/退回 |
| **Knowledge Base** | 公司级或部门级的结构化知识 | 产品文档、历史案例、SOP 模板 |

---

## 3. 信息架构（8 个一级页面）

之前头脑风暴版 4 个页面穷尽性不够。本版补齐为 8 个，按"使用频率 × 视角"组织：

| 页面 | 视角 | 使用频率 |
|---|---|---|
| 1. 专属 Agent 工作台 | **员工视角**（个人日常） | 每天 |
| 2. Dashboard | **全局视角**（任务流转） | 每天（管理者） |
| 3. 组织架构图 | **组织视角**（结构） | 偶尔 |
| 4. 工作流 / SOP 编辑器 | **流程视角** | 迭代期 |
| 5. Agent 对话追溯 | **审计视角**（A2A 通信） | 按需 |
| 6. Skill 管理 | **能力视角** | 周级 |
| 7. 知识库管理 | **认知视角** | 周级 |
| 8. 组织与权限设置 | **管理视角** | 偶尔 |

### 3.1 页面 1 — 专属 Agent 工作台（员工的主场）

**定位**：员工一天 80% 时间停留的页面，类似 Claude Code 的布局。每个员工**只能**看到自己的 agent。

**布局**：三栏

| 区域 | 内容 |
|---|---|
| **左栏（对话区）** | 员工 ↔ 自己 agent 的对话。支持文字/文件/语音 |
| **中栏（产出区）** | Agent 生成的代码、文档、设计稿等结构化产出。支持版本历史 |
| **右栏（个人状态）** | (a) 个人统计（工作时长、任务通过率、平均审核轮次）<br>(b) 任务队列：当前 / 接下来 / 已完成 / 被退回<br>(c) 收到的 A2A 消息入箱（等待本人审批的跨 agent 通信） |

**关键交互（HITL 落点）**：
- **"提交审核"按钮**：agent 说"我认为完成了"之后，**必须员工点击该按钮**才能进入审核流（修补评价 4 漏洞 1）
- **"批准发送"按钮**：当 agent 要发起 `commit` 或 `request` 类 A2A 消息时，**必须员工点击**才能发出（修补风险 2）
- **右栏收件箱**：收到其他 agent 发来的 `request` / `commit` 消息时，员工决定"同意 / 拒绝 / 让 agent 自动回复（仅限 inform 类）"

### 3.2 页面 2 — Dashboard（全局任务总览 + ERP 可视化）

**定位**：管理者的主场。任务从下达到完成的全景视图。

**模块**：
1. **实时任务流**：CEO 下达任务 → 扩散 → 分派 → 执行 → 审核 → 合流 的全链路可视化，每个节点状态实时刷新
2. **组织健康度**：活跃 agent 数、进行中任务数、平均任务周期、审核通过率
3. **成本视图**：各部门 / 各员工 / 各 agent 的 token 消耗 + 外部 API 费用
4. **异常红旗**：审核连续不通过的任务、A2A 对齐死循环、超期任务

**关键交互**：
- 点击任何节点 → 下钻到该任务详情（涉及的员工、agent、产出、审核记录）
- 任何红旗 → 一键跳转到对应的对话追溯页面

### 3.3 页面 3 — 组织架构图

**定位**：组织结构的可视化入口。**支持 2 种视图切换**：
- **部门视图**（默认）：稳定树状结构（Dagre 纵向层级）
- **项目视图**：活跃项目的成员星状布局（lead 居中,成员辐射）

**节点详情（点击任何 agent 弹出 drawer）**：
- 使用的模型（Claude / GPT / 本地模型等）
- 已绑定的 skill 列表 + 版本
- 任务栏（已完成 / 进行中 / 接下来）
- 统计数据（工作时长、通过率、准确度、平均审核轮次）
- 所属员工（直接跳转到该员工的 agent 工作台，权限允许时）

**管理动作（仅限管理员）**：
- 增删员工 → 自动生成/归档对应 agent
- 调整部门/项目归属 → agent skill 自动调整（详见 §5 onboarding）

**已实现的组织导入增强**（相对 v0.1 原稿）：
- **三步流**：输入来源 → 预览可编辑表格 → 完成页展示凭据
- **本地图片上传**：拖拽 / 点选,Canvas 自动压缩 ≤2048px,base64 直传 Claude
- **三种账号模式**：`create`（自动建 Better Auth 账号 + 返回一次性初始密码）/ `bind`（绑定已存在 email）/ `none`（纯组织记录,无法登录）
- **凭据一次性展示**：初始密码只在完成页出现,管理员可复制 TSV 或下载 CSV,刷新即丢失

### 3.4 页面 4 — 工作流 / SOP 编辑器（n8n 风格）

**定位**：公司的"组织制度"可视化为流程图。每个节点可执行，由 agent + 员工共同完成。

**节点类型（DAG 模型，修补评价 4 漏洞 3）**：
- `serial`（串行）
- `parallel`（并行 + 全部完成才进入下一步）
- `race`（任一完成即进入下一步）
- `review_gate`（必须人类审核通过才继续，强制 HITL）
- `approval_gate`（必须特定角色审批，可多人会签）

**节点属性**：
- 执行说明（任务描述）
- 分配的 agent（1 个或多个）
- 预计耗时 / 预算
- 输入/输出 schema
- 失败策略（重试次数 / 升级规则）

**SOP 生成流程（保留原头脑风暴的 3 步 + 明确化）**：
1. **Step 1**：公司知识库初始化 → 系统从上传文档中抽取候选 SOP
2. **Step 2**：中高层 **agent 群体**讨论 → 第一次迭代建议（AI 只给建议）
3. **Step 3**：中高层**真人**审阅 → 逐节点点击通过/修改（HITL 强制落点）

### 3.5 页面 5 — Agent 对话追溯（A2A 审计视角，新增）

**定位**：系统里所有 agent-to-agent 对话的可查询入口。**这是产品相对 Multica 的核心差异化之一，不能隐藏**。

**默认视图**：时间线 + 过滤器
- 过滤：参与方（员工/agent/部门）、消息类型（inform/request/commit/handoff/escalate/sync/block）、时间、任务关联
- 列表项：`[时间] [Alice 的 agent] → [Bob 的 agent] : 话题摘要 [类型标签]`

**对话详情页**：
- 完整消息链（带每条消息的类型、审批状态、引用的任务/SOP 节点）
- 涉及员工是否审批了 `commit`/`request` 类消息
- 涉及任务的前后文（为什么两个 agent 开始对话、最后得出什么结论）
- 一键跳转到关联的任务/SOP 节点

**关键价值**：
- 审计：出问题时能回放
- 责任归属：消息带 sender identity（员工 + 部门）
- 学习：优秀的 A2A 对齐可以沉淀为 skill

### 3.6 页面 6 — Skill 管理

**定位**：skill 的全生命周期管理。

**双来源明确区分**：
- **公开市场**：网上该岗位的开源热门 skill（标记来源 + 版本）
- **公司内部**：内部沉淀的 skill（由员工、SOP 沉淀、agent 经验回流 3 种路径产生）

**冲突解决规则（明确化，修补评价 1 漏洞）**：
- 优先级：员工个人自定义 > 公司内部 > 公开市场
- 员工可手动覆盖任一上层 skill 的生效版本
- Skill 变更支持 diff 预览 + rollback

**操作**：
- 上传 / 编辑 / 版本化 / 弃用
- 绑定到 agent（单个或批量）
- 查看使用统计（哪些 agent 用、触发频次、产出质量）

### 3.7 页面 7 — 知识库管理

**定位**：公司级/部门级/项目级的结构化知识管理。SOP 梳理、agent 回答、审核判断都依赖它。

**结构**：
- 三层命名空间：Company / Department / Project
- 支持文档、FAQ、历史决策、案例库、术语表
- 接入向量检索（agent RAG 调用）+ 关系存储（精确引用）

**导入源**：
- 手动上传（文档/URL/Notion/飞书）
- Slack/Teams/邮件归档
- 员工与 agent 的优质对话自动推荐入库（需员工同意）

### 3.8 页面 8 — 组织与权限设置（生产级必备）

**定位**：管理员的控制台。

**模块**：
- 员工管理（CRUD + SSO 对接 + 离职归档）
- 部门/项目管理
- 角色与权限（RBAC）
- Agent 代表权边界设置（哪些 agent 能做哪类决策）
- 外部 API key 管理 + 成本预算
- 数据出口策略（哪些对话可用于训练、哪些不可）
- 审计日志导出

---

## 4. 核心工作流（4 个关键流程的完整定义）

### 4.1 流程 A：组织 Onboarding（从 0 到可用）

**Step 1 — 输入公司结构**（任选其一或组合）：
- 上传文档（员工花名册 Excel、组织图 PDF）
- 自然语言描述（"我们有 CEO、3 个 VP、每个 VP 下 ..."）
- 上传架构截图（OCR + LLM 解析）

**Step 2 — 系统生成候选骨架**：
- 员工实体 + 部门层级
- 每位员工的 agent 初始骨架（模型选型、默认 prompt、候选 skill 列表）
- **此时 agent 尚未激活**

**Step 3 — 管理员审阅并修订（HITL）**：
- 点击每个 agent 检查 skill 配置
- 调整模型选型 / 代表权边界
- 点击"激活"后 agent 才进入工作状态

**Step 4 — 员工个性化（可选但强推）**：
- 每个员工首次登录时，通过 10–15 分钟 onboarding 对话，让自己的 agent 了解：工作风格、常用模板、优先级偏好
- 这一步是"专属感"的灵魂，不做就只是通用模板

**明确的反 pattern**：
- ❌ 一键自动激活（生产环境风险过高）
- ❌ 架构图导入一次后不允许修改（违反原则 4）

### 4.2 流程 B：任务生命周期（带 HITL 闭环）

这是产品的核心流程。所有任务都按此执行，无例外。

```
┌──────────────┐
│ 1. 任务下达   │  CEO/员工 → 自己的 agent
└──────┬───────┘
       ▼
┌──────────────┐
│ 2. 拆解与分派 │  Agent 建议拆解方案 → 下达者【点击确认】→ 系统按 SOP 路由
└──────┬───────┘
       ▼
┌──────────────┐
│ 3. 执行      │  接收 agent 推送给员工 → 员工与自己 agent 协同完成
└──────┬───────┘
       ▼
┌──────────────┐  ← HITL 点 1
│ 4. 员工提交   │  Agent 认为完成 → 员工【点击"提交审核"】
└──────┬───────┘
       ▼
┌──────────────┐
│ 5. AI 审阅建议│  审核 agent 产出【建议通过/不通过 + 理由 + 红旗】
└──────┬───────┘
       ▼
┌──────────────┐  ← HITL 点 2
│ 6. 人工审批   │  审核员工【点击"通过"或"退回 + 批注"】
└──────┬───────┘
       ▼
       ├─── 通过 ──→ 工作流进入下一节点 + 状态更新
       └─── 退回 ──→ 返回员工工作台（带批注）
                     │
                     └─ 轮次计数 +1
                        │
                        ├─ 未超限（默认 3 轮）→ 重新执行
                        └─ 超限 → 自动升级到更上级人类（修补漏洞 2）
```

**HITL 点明确**：
- **点 1（员工提交）**：AI 建议完成，人类最终决定是否进入审核流
- **点 2（审批）**：AI 审阅给建议，人类最终决定通过/退回
- **超限升级**：AI 给升级建议（谁来处理），人类点击确认升级对象

### 4.3 流程 C：Agent 间协作（A2A 通信）

**场景**：员工 A 的 agent 发现需要员工 B 的数据/配合/决策。

**流程（按消息类型分支处理）**：

| 消息类型 | 语义 | 发起侧 HITL | 接收侧 HITL |
|---|---|---|---|
| `inform` | 同步信息（"我已经完成 X，通知你一下"） | 不需要 | 不需要（agent 自动处理） |
| `sync` | 对齐信息（"你那边数据更新了吗？"） | 不需要 | 不需要 |
| `request` | 请对方做某事 | **员工 A 点击批准发送** | **员工 B 点击接受/拒绝** |
| `commit` | 做出跨方承诺 | **员工 A 点击批准发送** | **员工 B 点击确认** |
| `handoff` | 交接任务 | **员工 A 点击批准** | **员工 B 点击接收** |
| `escalate` | 升级到上级 | 员工 A 可选批准或自动 | 上级员工 **必须点击处理** |
| `block` | 报告阻塞 | 不需要 | 相关员工 **必须点击响应** |

**死循环保护（修补风险 1）**：
- 两个 agent 之间同一话题对齐超过 3 轮（可配置）未收敛 → **自动暂停对齐 + 召唤双方员工**
- 员工看到：对齐历史摘要 + AI 诊断的争议点 + 2 个推荐行动（亲自对齐 / 接受某一方观点）
- 员工点击决定 → 对齐结束

**Agent 代表权边界**（每个 agent 都有明确配置）：
- 可代表员工做的事（默认：read only + inform + sync）
- 需要员工批准的事（默认：request + commit + handoff）
- 永远不能做的事（例：签署合同、承诺金额 > X、发送外部邮件）

### 4.4 流程 D：SOP 迭代（3 步流程具体化）

**Step 1 — 知识库初始化**：
- 管理员上传现有流程文档、历史案例、SOP 草稿
- 系统用 LLM 抽取出**候选 SOP 列表**（每条有置信度）

**Step 2 — 中高层 Agent 群体讨论（AI 建议）**：
- 系统召集相关部门主管的 agent，进行结构化讨论
- 每个 agent 从各自部门视角审视 SOP 并提出修改建议
- 系统产出**修订方案 v1**（带每条修改的依据）

**Step 3 — 中高层真人审阅（HITL 强制）**：
- 相关部门主管逐节点审阅
- 每个节点必须【点击通过】或【修改后点击通过】
- 审批完成后 SOP 才发布到工作流页面生效

**修订流程**：SOP 发布后可继续迭代，每次迭代走一遍 Step 2 + 3，版本留存可 rollback。

---

## 5. 数据模型（核心实体关系）

```
Employee ──owns──> Agent
    │               │
    │               ├──has──> Skill (via agent_skill)
    │               ├──has──> AgentMemory (per-user 记忆)
    │               └──bound──> RepresentationBoundary (代表权边界)
    │
    ├──member_of──> Department  (稳定)
    ├──participates──> Project   (动态，多对多)
    └──plays──> Role (在 Dept 或 Project 中)

SOP ──consists_of──> SOPNode (DAG 结构)
       SOPNode ──assigned_to──> Agent(s)

Task ──derived_from──> SOPNode
Task ──owned_by──> Employee
Task ──parent──> Task (goal ancestry，继承自 Paperclip)
Task ──reviewed_by──> Agent + Employee (review_agent 给建议，review_human 批准)

A2AMessage
  ├─ sender_agent, sender_employee
  ├─ receiver_agent, receiver_employee
  ├─ type: inform | sync | request | commit | handoff | escalate | block
  ├─ sender_approval_required: bool
  ├─ sender_approval_status: pending | approved | rejected | auto
  ├─ receiver_action_required: bool
  ├─ receiver_action_status: pending | accepted | rejected
  ├─ related_task_id, related_sop_node_id
  └─ conversation_thread_id (连贯对齐)

Skill
  ├─ source: public | company | personal
  ├─ version
  ├─ override_chain (personal > company > public)
  └─ used_by_agents

KnowledgeBase
  └─ Namespace (Company | Department | Project)
      └─ Document / FAQ / Decision / Case

AuditLog (所有 action 的完整记录)
```

**关键约束**：
- 每个 Agent 有且仅有一个 owner Employee（1:1）
- Employee ↔ Project 是多对多（修补静态树问题）
- A2AMessage 必须携带 sender identity（不接受匿名消息）
- Task 支持 parent/child 形成树形 goal ancestry（继承自 Paperclip）

---

## 6. A2A 协议完整语义

**消息结构（schema）**：

```json
{
  "message_id": "uuid",
  "conversation_thread_id": "uuid",
  "timestamp": "ISO8601",
  "sender": {
    "agent_id": "uuid",
    "employee_id": "uuid",
    "employee_name": "Alice",
    "department": "Sales",
    "authority_scope": ["read_customer_data", "propose_deal"]
  },
  "receiver": {
    "agent_id": "uuid",
    "employee_id": "uuid"
  },
  "type": "request | inform | sync | commit | handoff | escalate | block",
  "content": {
    "summary": "...",
    "body": "...",
    "structured_data": { ... }
  },
  "approval": {
    "sender_approval_required": true,
    "sender_approval_status": "approved",
    "sender_approval_by": "employee_id",
    "sender_approval_timestamp": "..."
  },
  "action": {
    "receiver_action_required": true,
    "receiver_action_status": "pending",
    "deadline": "..."
  },
  "links": {
    "related_task_id": "...",
    "related_sop_node_id": "...",
    "reply_to_message_id": "..."
  },
  "audit": {
    "created_by": "agent_id",
    "approved_by": "employee_id",
    "confidence_score": 0.87
  }
}
```

**协议行为规则**：
1. 所有 `commit` / `request` / `handoff` 消息的 sender 侧 **必须员工显式 approve** 才能发出
2. 消息带 `authority_scope`，receiver 侧 agent 必须校验 sender 是否有权做此事
3. 对齐死循环检测：同一 `conversation_thread_id` 在同一 topic 下往返超过阈值 → 触发 escalate 到人
4. 所有消息默认写入 AuditLog，不可删除
5. **未来考虑**兼容 Google A2A Protocol（降低生态绑定风险，MVP 可先自研协议，路线图里切换）

---

## 7. Human-in-the-Loop 全局清单（强制审批点）

本产品的 **HITL 落点是灵魂**。下面列出所有强制人类点击确认的位置，不得缺失：

| # | 位置 | 谁点击 | 点什么 | 理由 |
|---|---|---|---|---|
| 1 | 任务拆解后 | 任务下达者 | 确认拆解方案 | 避免 agent 拆错方向 |
| 2 | 员工完成任务时 | 执行员工 | "提交审核"按钮 | AI 判断"完成"不可信 |
| 3 | 审核结果 | 审核员工 | "通过" / "退回+批注" | AI 只提供建议 |
| 4 | 发送跨人 commit/request/handoff | 发送方员工 | "批准发送"按钮 | 避免 agent 代签 |
| 5 | 接收跨人 commit/request/handoff | 接收方员工 | "接受" / "拒绝" | 避免 agent 代承诺 |
| 6 | 对齐死循环 (≥3 轮) | 双方员工 | "亲自对齐" / "接受某方" | 防止 agent 幻觉放大 |
| 7 | 审核超限 (≥3 轮不通过) | 更上级员工 | 确认升级对象并处理 | 防止无限循环 |
| 8 | Agent 激活 | 管理员 | "激活"按钮 | 防止配置不全直接上线 |
| 9 | SOP 发布 | 中高层真人 | 逐节点"通过" | 防止流程未审就执行 |
| 10 | 成本超预算 | 员工 / 管理员 | "继续"或"中止" | 防止失控花费 |
| 11 | Agent 发起外部动作（邮件/API/签约） | 员工 | "批准"按钮 | 硬边界，永远 HITL |
| 12 | 知识库新增内容 | 知识库管理员 | "入库确认" | 防止低质量知识污染 |

**规则**：任何新增功能如涉及跨人决策或外部后果，必须纳入本清单。

---

## 8. 权限模型（RBAC 草案）

### 8.1 角色

| 角色 | 描述 |
|---|---|
| `owner` | 系统所有者（通常是公司老板或管理员） |
| `admin` | 管理员（组织/权限/SSO 配置） |
| `manager` | 部门/项目负责人（审阅下属产出） |
| `employee` | 普通员工（自己的 agent + 自己的任务） |
| `auditor` | 审计员（只读所有对话、任务、决策，不参与执行） |
| `guest` | 受限只读（可查看自己有权限的内容） |

### 8.2 权限矩阵（核心）

| 动作 | owner | admin | manager | employee | auditor |
|---|:-:|:-:|:-:|:-:|:-:|
| 修改组织架构 | ✅ | ✅ | ❌ | ❌ | ❌ |
| 激活/停用 agent | ✅ | ✅ | ❌ | ❌ | ❌ |
| 审批下属任务 | ✅ | ✅ | 限本部门 | ❌ | ❌ |
| 访问本人 agent 工作台 | ✅ | ✅ | ✅ | ✅ | 只读 |
| 访问他人 agent 工作台 | ✅ | ❌ | 限本部门 | ❌ | 只读 |
| 查看 A2A 对话追溯 | ✅ | ✅ | 限本部门 | 限自己 | ✅ 全部 |
| 管理 skill | ✅ | ✅ | 部门级 | 个人级 | ❌ |
| 管理知识库 | ✅ | ✅ | 部门级 | ❌ | 只读 |
| 导出审计日志 | ✅ | ✅ | ❌ | ❌ | ✅ |

---

## 9. 技术架构（底座选型）

### 9.1 选型决策

**代码底座**：**Multica（multi-user 已就绪）+ 自建扩展层**
- 复用 Multica 的：身份/工作区/Kanban/skill compounding/关系 + JSONB 记忆模型
- 扩展层增加：agent-owned-by-user、A2A 通信协议、层级审核机制、代表权边界

**哲学借鉴**：**Paperclip 的编排机制**
- Goal ancestry（任务血缘）
- Budget enforcement（预算强制）
- Heartbeat 机制（任务续跑）
- Task atomicity（任务原子 checkout）

**协议层**：**自研 A2A**（MVP）→ **迁移到 Google A2A Protocol**（路线图）

**Per-user 记忆**：**mem0**（已成熟）+ Multica 的 skill 表结合

### 9.2 技术栈建议

| 层 | 技术 | 理由 |
|---|---|---|
| 前端 | Next.js 16 App Router + React + Tailwind + shadcn/ui | 生态成熟，Vercel 部署友好 |
| 后端 | Go (Chi + sqlc) 或 TypeScript (Hono) | Multica 用 Go，保持一致 |
| 数据库 | PostgreSQL 17 + pgvector | 关系 + JSONB + 向量检索一站式 |
| 消息队列 | PostgreSQL LISTEN/NOTIFY（MVP）→ Redis Streams（扩容期） | A2A 消息路由 |
| 任务调度 | 自研 heartbeat（借鉴 Paperclip） | 核心竞争力所在 |
| LLM 接入 | Vercel AI Gateway | 多 provider 路由 + 观测 + failover |
| 向量检索 | pgvector（小规模）+ 外挂 Qdrant（大规模） | 知识库 RAG |
| 部署 | Docker Compose（自托管）+ Vercel（SaaS） | 双形态并存 |
| 审计日志 | PostgreSQL append-only 表 + 每日快照归档 | 合规要求 |

### 9.3 部署形态

| 形态 | 目标客户 | 定价 |
|---|---|---|
| **Cloud SaaS** | 小团队、试用 | 按 seat + token 用量 |
| **Self-hosted** | 中型公司、合规要求 | 年度订阅 + 支持费 |
| **On-premise** | 大型企业、保密场景 | 企业合约 |

---

## 10. 非功能性要求

### 10.1 安全

- **认证**：SSO（SAML/OIDC）支持，MVP 先支持 Google/Microsoft/GitHub
- **Prompt 注入防护**：A2A 消息强制 schema 校验，不允许 agent 将自由文本作为 agent 指令直接执行
- **Agent 冒充防护**：每条 A2A 消息的 sender identity 由后端签发，agent 无法伪造
- **外部动作沙盒**：agent 发起外部动作（API 调用、邮件等）必须通过受限工具层，不允许直连
- **数据加密**：传输 TLS 1.3，存储 AES-256，敏感字段字段级加密

### 10.2 成本控制

- **Per-agent budget**：每个 agent 有日/月 token 预算
- **Per-user budget**：每个员工有聚合预算
- **Per-department budget**：部门级预算汇总
- **超限策略**：软警告 → 硬停（员工确认继续可以释放硬停）
- **成本看板**：Dashboard 实时显示

### 10.3 审计与合规

- 所有 action 写入 AuditLog（不可删除、不可修改）
- 每条 A2A 消息永久留存（满足 SOC 2 / ISO 27001 基线）
- 支持 GDPR / CCPA 的数据导出和删除请求
- 对话内容默认**不用于**训练任何模型（opt-in 才能用于内部模型改进）

### 10.4 性能目标

- Agent 工作台首屏渲染 < 1.5s
- A2A 消息端到端送达 < 2s（正常网络）
- Dashboard 任务状态更新延迟 < 3s
- 支持单租户最多 500 并发员工 + 2000 个 agent（MVP 上限）

### 10.5 可观测性

- 结构化日志（OpenTelemetry）
- Agent 行为 tracing（每个 task 完整链路）
- 健康度指标（任务成功率、审核通过率、A2A 死循环率）
- 错误率告警（超阈值自动升级到人工）

---

## 11. MVP 范围 vs 完整版路线图

### 11.1 MVP（黑客松 / 首个试点客户版本）

**必须**：
- ✅ 员工/部门 CRUD（不做 Project，静态 tree 先跑通）
- ✅ Agent 激活 + 绑定员工（1:1）
- ✅ 专属 agent 工作台（页面 1）核心三栏
- ✅ 任务生命周期完整闭环（含 HITL 点 1 + 2）
- ✅ A2A 基础协议（inform / request / commit 三种类型，含 HITL 点 4 + 5）
- ✅ Dashboard 任务流可视化（页面 2）
- ✅ 组织架构图（页面 3，仅部门视图）
- ✅ 基础 RBAC（owner / admin / manager / employee 四角色）
- ✅ 审计日志写入（查询可先不做 UI）

**不做（明确标注，避免降阶 fallback）**：
- ❌ Project 动态组织 → 下一迭代
- ❌ SOP 编辑器（页面 4） → 下一迭代
- ❌ Agent 对话追溯专门页面（页面 5） → 但数据必须从 Day 1 就收集
- ❌ Skill 管理页面（页面 6） → 下一迭代（MVP 用 hardcoded skill）
- ❌ 知识库管理页面（页面 7） → 下一迭代
- ❌ SSO → 下一迭代（MVP 用本地账号）
- ❌ Google A2A Protocol 兼容 → 自研协议先上

### 11.2 完整版路线图

| 阶段 | 交付 | 时间预估 |
|---|---|---|
| **V0.1 MVP** | 上述 MVP 清单 | 4–6 周 |
| **V0.2** | SOP 编辑器 + Skill 管理 + 知识库 | +4 周 |
| **V0.3** | Project 动态组织 + Agent 对话追溯页面 | +3 周 |
| **V0.4** | SSO + 完整 RBAC + 审计日志 UI | +3 周 |
| **V0.5** | Google A2A Protocol 兼容 + 成本预算系统 | +3 周 |
| **V1.0 GA** | 性能优化 + On-premise 部署包 + SLA | +4 周 |

---

## 12. 风险与缓解清单

| # | 风险 | 严重度 | 缓解措施 |
|---|---|:-:|---|
| 1 | Agent 间对话幻觉放大 | 高 | HITL 点 6（死循环升级到人） |
| 2 | 员工抵触 "agent 代表我" | 高 | 代表权边界 + 所有 commit/request 强制员工批准 |
| 3 | 静态组织架构脱离现实 | 中 | V0.3 引入 Project 动态组织 |
| 4 | 首次 onboarding 成本高 | 中 | 自动化工具链（从 Slack 历史抽取）在 V1.0 |
| 5 | Paperclip 硬套导致重写 60% | 高 | **决定不用 Paperclip 代码底座**，用 Multica |
| 6 | A2A 协议被 Google 标准化 | 中 | V0.5 兼容官方协议 |
| 7 | 审计日志存储爆炸 | 中 | 热数据 PG + 冷数据 S3 分层 |
| 8 | LLM 成本超预算 | 中 | Per-agent/user/dept 三层预算 + HITL 点 10 |
| 9 | 多 agent 死锁（A 等 B，B 等 A） | 中 | 超时 + 死循环检测 + 升级 |
| 10 | 员工绕过 agent 用私人 ChatGPT | 低 | 产品价值足够大时不是问题；可加访问分析工具 |

---

## 13. 开放问题（需进一步讨论）

本 PRD 骨架不回避的 5 个真问题：

1. **员工首次 onboarding 对话要多深？** 太浅 agent 不"懂"员工，太深员工会烦。需要用户研究。
2. **Agent 是否支持"委托"（A 的 agent 请 B 的 agent 代行）？** 这会让代表权链变长，审计复杂度陡增。倾向 MVP 不支持。
3. **A2A 对齐的"置信度"如何量化？** 现在靠 LLM 自评不可靠。需要研究评估体系。
4. **知识库入库的 HITL 粒度？** 每条都审太累，全自动入库会污染。需要"AI 预分类 + 人类抽检"的方案。
5. **跨公司场景（甲方 agent ↔ 乙方 agent）要不要支持？** 巨大的想象空间，但协议安全和身份问题翻倍。v1 不做。

---

## 附录 A — 术语对照（中英）

| 中文 | English |
|---|---|
| 员工 | Employee |
| 部门 | Department |
| 项目 | Project |
| 代表权 | Representation Authority |
| 代表权边界 | Representation Boundary |
| 专属 agent | Personal Agent / Delegated Agent |
| 工作流 / 流程 | SOP / Routine / Workflow |
| 审核 | Review |
| 审批 | Approval |
| 对齐死循环 | A2A Conversation Deadlock |
| 任务血缘 | Goal Ancestry |
| 代表性行动 | Delegated Action |
| 人机协同审批点 | HITL Checkpoint |

---

## 附录 B — 核心差异化 vs 竞品

| 维度 | Cursor | Paperclip | Multica | **本产品** |
|---|---|---|---|---|
| Agent 数量 | 1:1 | 1:N | N:N | **N:N** |
| Agent 归属 | 个人 | 个人（owner） | 工作区共享 | **员工专属** |
| Agent 间通信 | N/A | 层级（CEO→Worker） | 无 | **横向 A2A mesh** |
| 人参与度 | 高（共同编码） | 低（0 人公司） | 中（Kanban 分派） | **高（HITL 闭环）** |
| 组织建模 | 无 | 虚拟公司（AI only） | 扁平 workspace | **层级 + 动态项目** |
| 审计能力 | 弱 | 中 | 中 | **强（A2A 全追溯）** |
| 目标 | 放大个体能力 | 替代整个公司 | 放大个体产能 | **放大组织协作** |

---

**文档结束**

> 本 PRD 遵循"设计即契约"原则。任何实现偏离本文档的技术决策必须在偏离前提出并更新 PRD。
