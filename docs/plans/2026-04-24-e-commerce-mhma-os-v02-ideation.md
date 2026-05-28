# E-Commerce-MultiHuman-MultiAgent-OS — V0.2 增量 Ideation

> **类型**：增量（非 greenfield）。基于 MVP §2.1/§2.2 延后项 + Jobs 8 份批判 P2/愿景段 + global-review SUGGESTIONS + ideation §6 设计漂移补齐。
> **日期**：2026-04-24
> **产出路径**：直接给下一阶段 autodev-design 做 V0.2 选型；**不重写 `ideation.md`**（它是 MVP 真值）

---

## 1. 候选来源（MECE 四分）

| 来源 | 编号前缀 | 数量 |
|---|---|---|
| MVP 延后（ideation §2.1/§2.2 V0.2+ 标注） | M- | 7 |
| Jobs 批判 P2 / 愿景段 | J- | 3 |
| Global Review SUGGESTIONS | G- | 1 |
| 设计漂移补齐（ideation §6） | D- | 1 |

共 12 条候选。每条可变成至少 1 个 engineering task。

---

## 2. 候选明细 + RICE 矩阵

RICE = (Reach × Impact × Confidence) / Effort，各维度 1-10 打分。

### M-1. SOP 全 5 节点 + W7 节点审批

- **来源**：MVP §2.1 P8 "MVP 只做串行和 review_gate" + §2.2 W7
- **内容**：补全 parallel / race / approval_gate 三种节点类型的**执行引擎 + UI 可配置**；W7 管理员对 AI 建议的 SOP 节点逐一审批后生效
- **依赖**：需要后端 DAG 执行器（目前 MVP 没有真引擎，只有 draft 编辑）
- **RICE**：R 5 · I 7 · C 6 · E 8 → **26**
- **粒度**：3-4 person-weeks · V0.3 档（依赖执行器）

### M-2. Knowledge 三层命名空间

- **来源**：MVP §2.1 P9 "MVP 只做公司级单层"
- **内容**：schema 已有 `namespace: 'company' | 'department' | 'project'` enum，只需 UI 展开 department/project 并按 session scope 过滤
- **依赖**：无（前端改动 + API 过滤扩展）
- **RICE**：R 7 · I 6 · C 9 · E 3 → **126**
- **粒度**：1 person-week · **V0.2 档**

### M-3. Per-user mem0 个人记忆

- **来源**：MVP §2.1 P12 "MVP 降阶为 JSONB，mem0 V0.2"
- **内容**：接 mem0（或 pgvector 自建）作为 per-employee 记忆层，agent 跨会话保留工作风格 + 历史偏好
- **依赖**：mem0 license / 向量 db；注意 §6 设计漂移里 2026-04-25 诚实披露了"MVP 不做"
- **RICE**：R 6 · I 8 · C 4 · E 8 → **24**（C 低因 mem0 集成有很多未知）
- **粒度**：2-3 person-weeks · V0.3 档

### M-4. P13 成本预算拦截

- **来源**：MVP §2.1 P13 "MVP 只做显示，拦截 V0.3"
- **内容**：per-agent/user/dept token 预算表 + pre-request check + 超限硬停 dialog
- **依赖**：LLM usage 记录已有（AI Gateway 返回 usage）；需要预算配置 UI + 中间件
- **RICE**：R 4 · I 7 · C 6 · E 6 → **28**
- **粒度**：1-2 person-weeks · V0.3 档

### M-5. P15 SSO (SAML/OIDC)

- **来源**：MVP §2.1 P15 "MVP 本地账号，SSO V0.2"
- **内容**：Better Auth 的 SAML/OIDC provider 配置 + 企业租户 metadata 交换
- **依赖**：Better Auth SAML plugin（需确认版本支持度）
- **RICE**：R 3 · I 9 · C 7 · E 8 → **24**（企业采购门槛高，但零散客户不受益）
- **粒度**：2 person-weeks · V0.3 档

### M-6. W10 审计日志查询 UI

- **来源**：MVP §2.2 W10 "数据 MVP 收集，UI V0.2"
- **内容**：`audit_log` 表已 append-only 收集全部 HITL / A2A / 任务动作；V0.2 只做**查询 UI**：按人/按资源/按时间段筛选 + 单事件详情
- **依赖**：无（只读 UI，数据完备）
- **RICE**：R 5 · I 8 · C 9 · E 3 → **120**
- **粒度**：1 person-week · **V0.2 档**（企业合规刚需）

### M-7. W11 员工 onboarding 对话（学个性）

- **来源**：MVP §2.2 W11 V0.2
- **内容**：新员工首次登录有引导对话，agent 问 5-10 个问题了解工作风格（沟通偏好 / 决策风格 / 审批习惯），写入 per-user profile
- **依赖**：M-3 mem0 前置（否则 profile 无处存）
- **RICE**：R 6 · I 8 · C 5 · E 7 → **34**
- **粒度**：1-2 person-weeks · V0.3 档

### J-1. Undo 软删除（全局 pattern）

- **来源**：organization.md §5 Jobs 愿景 + multiple critiques "没有 undo"
- **内容**：所有 CRUD 操作改为**软删除 + 5 秒 undo toast**（"Alice 已删除，[撤销]"）。schema 加 `deletedAt` 字段，list 查询过滤 IS NULL
- **依赖**：无（schema migration + 统一 toast + 查询过滤）
- **RICE**：R 10 · I 6 · C 9 · E 4 → **135**（横切性最强：组织/技能/知识/成员/SOP 全受益）
- **粒度**：1 person-week · **V0.2 档**（一次投入全产品受益）

### J-2. Agent 人格化（avatar + 活动感 + 第一人称语感）

- **来源**：my-agent.md §1/§4 "没有人格化锚点 / 没有它在替我做什么的被动反馈" + organization.md "mesh 首屏动画 / active agent 脉动光环"
- **内容**：
  - status bar 去掉冗余 Bot 图标，只留 AgentAvatar + serif name
  - 右栏加"agent 正在跑 Task X..."活动指示（连 SSE 的 task.in_progress）
  - 节点 active 态加 1px 呼吸光环（CSS animation `@keyframes agent-breath`）
  - 任务列表文案改第一人称："你的 agent 已起草回复，[查看]"
- **依赖**：无（纯前端视觉 + SSE 订阅已有）
- **RICE**：R 10 · I 5 · C 8 · E 3 → **133**（影响每个打开 my-agent 的人）
- **粒度**：1 person-week

### J-3. 消息桌面通知 + sidebar unread badge

- **来源**：messages.md §5 Jobs 愿景
- **内容**：SSE 推新 A2A 待审批时触发 browser `Notification` API（需权限申请）+ sidebar 的 A2A Messages 入口加红点 badge 显示未读数
- **依赖**：Notification 权限流；已有 messages/unread localStorage + SSE
- **RICE**：R 8 · I 5 · C 9 · E 3 → **120**
- **粒度**：0.5 person-week

### G-1. W2 CEO 任务拆解 UI

- **来源**：global-review "W2 CEO 任务扩散：server 端 `/api/tasks/[id]/decompose` 完整实现，但前端 0 UI 入口"
- **内容**：my-agent workbench 检测到 CEO 级（`session.role = 'owner'`）+ chat 里提到"拆解 / 分派 / 扩散"等关键词时，agent tool call 走 decompose endpoint；返回 proposal 后前端弹"拆解方案预览"dialog，用户逐条勾选后调 `/decompose/confirm`
- **依赖**：已有 decompose + confirm 两端点；需要前端 proposal dialog + agent tool schema
- **RICE**：R 9 · I 9 · C 9 · E 5 → **146**（最高：闭合 Demo Story 2，server 全就绪仅缺 UI）
- **粒度**：1-2 person-weeks · **V0.2 档**（demo 走不通就无法发布）

### D-1. Knowledge PDF/DOCX 解析 + Inngest job queue

- **来源**：ideation §6 设计漂移 2026-04-24"PDF/DOCX 文件解析 + Inngest MVP 延后"
- **内容**：
  - PDF/DOCX 用 `pdf-parse` / `mammoth` 解析为 markdown（server 侧）
  - Knowledge embedding 流水线从 fire-and-forget 升级为 Inngest durable job（失败重试 + 幂等）
- **依赖**：Inngest 订阅（付费）或 Trigger.dev 替代；新增 2 个 npm 依赖
- **RICE**：R 6 · I 7 · C 6 · E 8 → **32**（infra 引入成本重）
- **粒度**：2 person-weeks · V0.3 档（除非客户明确要文件上传）

### J-4. Skill usage stats（skill_invocations 表 + 最近触发）

- **来源**：skills.md 轮次 1 契约表标注的"部分兑现"（"最近一次使用"无数据源）
- **内容**：新增 `skill_invocations (id, skill_id, agent_id, task_id, invoked_at, latency_ms, output_preview)` 表；agent tool runtime 每次调用写一条；skills page 卡片加"上次触发"时间
- **依赖**：agent tool runtime 已经集中（`lib/ai/tools.ts`），注入写入点成本低
- **RICE**：R 5 · I 5 · C 8 · E 4 → **50**
- **粒度**：1 person-week · V0.3 档

---

## 3. RICE 排序（高→低）

| 排名 | 候选 | RICE | 档位 | 粒度 |
|---|---|---|---|---|
| 1 | G-1 CEO 任务拆解 UI | **146** | V0.2 | 1-2 p-w |
| 2 | J-1 Undo 软删除全局 | **135** | V0.2 | 1 p-w |
| 3 | J-2 Agent 人格化 | **133** | V0.2 | 1 p-w |
| 4 | M-2 Knowledge 三层 ns | **126** | V0.2 | 1 p-w |
| 5 | M-6 W10 审计日志 UI | **120** | V0.2 | 1 p-w |
| 6 | J-3 桌面通知 + 未读 badge | **120** | V0.2 | 0.5 p-w |
| 7 | J-4 Skill usage stats | 50 | V0.3 | 1 p-w |
| 8 | M-7 Onboarding 对话 | 34 | V0.3（依赖 M-3） | 1-2 p-w |
| 9 | D-1 PDF/DOCX + Inngest | 32 | V0.3 | 2 p-w |
| 10 | M-4 成本预算拦截 | 28 | V0.3 | 1-2 p-w |
| 11 | M-1 SOP 全节点 + 审批 | 26 | V0.3（前置 DAG 执行器） | 3-4 p-w |
| 12 | M-3 mem0 记忆 / M-5 SSO | 24 | V0.3 | 2-3 p-w |

---

## 4. 前 5 条理由（一行）

1. **G-1 CEO 任务拆解 UI**：server 已全就绪，Demo Story 2 目前 UI 断链，V0.2 不做等于 demo 走不通
2. **J-1 Undo 软删除**：投入低（schema + toast + 查询过滤），横切所有 CRUD，一次性让产品"掌控感"质变
3. **J-2 Agent 人格化**：影响每个 my-agent 访客的第一印象，产品叙事的视觉兑现，纯前端无 infra 成本
4. **M-2 Knowledge 三层 ns**：schema 已有 enum，只展开 UI，能马上让知识库从"单租户 demo" 变"多租户生产"
5. **M-6 W10 审计日志 UI**：企业合规刚需（SOC2 / 采购问卷常问），数据已收集，只做查询 UI 即可兑现

---

## 5. 推荐：V0.2 最小两条

> "如果 V0.2 只能做 2 条，我会做..."

**#1 G-1（CEO 任务拆解 UI）+ #2 J-1（Undo 软删除全局）**

**选择理由**：
- G-1 是**存量未闭合**——server 做完了，MVP 却因为缺 UI 让 Demo D2 走不通，是**债务**不是新功能，优先偿还
- J-1 是**横切高 ROI**——1 person-week 投入让产品 7 个页面的 CRUD 操作全部获得"可撤销"掌控感，相当于一次投入、处处受益
- 这两条加起来约 2 person-weeks，V0.2 sprint 1 就能交付
- 两条都**不引入新依赖**、不需要新 infra（Inngest、mem0、SAML 都延后到 V0.3），风险可控
- 交付后产品从"能演示"变成"有 demo 闭环 + 误操作友好"，适合首批付费客户的试用心理门槛

**次优组合**（若预算允许再加 1 条）：**#5 M-6（审计日志 UI）**——1 person-week，让产品获得企业合规叙事。

---

## 6. V0.3 延后清单（不展开）

- M-1 SOP 全节点 + W7 审批（前置 DAG 执行器，~1 sprint）
- M-3 mem0 per-user 记忆（agent 质量质变但集成风险高）
- M-4 P13 成本预算拦截（admin 小众，高端客户再做）
- M-5 P15 SSO（企业合规叙事的一半，配合 M-6 一起打包更好）
- M-7 Onboarding 对话（依赖 mem0 前置）
- D-1 PDF/DOCX + Inngest（file-first 客户出现时补）
- J-4 Skill usage stats（内部可观测性，不是客户价值）
- W12 CFO 成本面板（V0.3+，仍保留）

---

## 7. 对下一阶段的 Hand-off

- **autodev-design V0.2**：针对 top-5 的每条单独做技术方案，重点产出：
  - G-1：agent tool schema `proposeTaskDecomposition` + 前端 `TaskDecompositionDialog` 组件规格
  - J-1：`softDelete` 混入 schema 的 migration 模板 + `withSoftDelete` 查询辅助
  - J-2：`AgentActivityIndicator` 组件 + CSS `@keyframes agent-breath` token
  - M-2：`/api/knowledge?namespace=...&scope=...` 参数契约
  - M-6：`GET /api/audit` 分页 + 过滤字段
- **autodev-plan V0.2**：sprint 1 = G-1 + J-1；sprint 2 = J-2 + M-2 + J-3；sprint 3 = M-6

---

**V0.2 Ideation 完成。**
