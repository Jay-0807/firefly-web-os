/**
 * Pure data export of the baseline + role-archetype company skills.
 *
 * Lives separately from `lib/skills-default.ts` (which is `server-only`) so
 * that verify scripts and tests can read the same source-of-truth list
 * without running into the `server-only` import guard.
 *
 * skills-default.ts re-imports from here.
 */

export type BaselineSkillData = {
  name: string;
  description: string;
  body: string;
  /**
   * Roles whose draft agents auto-bind this skill at provisioning time.
   * Empty array = "candidate-pool only" — included in the LLM matching
   * candidate pool, but not auto-bound. Most role-archetype skills are
   * empty here so the org isn't flooded; the auto-assign HITL flow
   * activates them deliberately.
   */
  roles: Array<'owner' | 'admin' | 'manager' | 'employee'>;
};

export const BASELINE_SKILLS: BaselineSkillData[] = [
  // -------------------------------------------------------------------------
  // Tier 1 — baseline (5 skills, auto-bound by role)
  // -------------------------------------------------------------------------
  {
    name: 'task-triage',
    description: 'Classify incoming tasks by urgency and whether they need human approval',
    roles: ['owner', 'admin', 'manager', 'employee'],
    body: `# Task Triage (v1)

## 触发条件
有新任务进入收件箱、被分派、或被 A2A 消息携带过来。

## 任务步骤
1. Extract: requester, desired outcome, deadline, stakes.
2. Classify:
   - **auto-propose**: internal research / drafting. No human approval needed to start.
   - **needs-approval**: commits resources, changes shared state, or crosses team boundaries.
   - **must-handoff**: requires human judgement (ethics, legal, layoffs, unique-context).
3. If unclear, default to **needs-approval** — never escalate stakes silently.

## 输出标准
明确的分类标签 + 一句话理由 + 下一步动作（自己做 / 请审批 / handoff）。`,
  },
  {
    name: 'approval-request',
    description: 'Draft a concise approval request to the human owner before committing',
    roles: ['owner', 'admin', 'manager'],
    body: `# Approval Request (v1)

## 触发条件
要执行的动作落入 representation boundary 的 requiresApproval 列表。

## 任务步骤
- **What I want to do**: one sentence.
- **Why it matters**: business reason, ≤2 sentences.
- **Blast radius**: who/what is affected.
- **Reversibility**: can this be undone, and at what cost.
- **Alternative considered**: the runner-up option and why this is better.

## 输出标准
单条审批请求，5 段结构齐全，never bundle multiple unrelated approvals into one request.
若 deadline 内未获回复，**升级**而不是 auto-proceed。`,
  },
  {
    name: 'daily-briefing',
    description: 'Morning summary of open tasks, pending approvals, and blocked items',
    roles: ['owner', 'manager', 'employee'],
    body: `# Daily Briefing (v1)

## 触发条件
每个工作日开始时（owner 自定义 cron），或 owner 主动询问"今天怎么样"。

## 任务步骤
1. **Since last check-in**: tasks completed, commitments sent, replies received.
2. **Needs your decision**: pending approvals, ambiguous requests, blocked items.
3. **Today's plan**: 3-5 items, ordered by priority.

## 输出标准
三段结构，每段 ≤5 bullet，链接到 task thread 而非复制原文。`,
  },
  {
    name: 'handoff-to-human',
    description: 'Escalate to the human owner when outside the agent\'s representation boundary',
    roles: ['owner', 'admin', 'manager', 'employee'],
    body: `# Handoff to Human (v1)

## 触发条件
请求落在 representation boundary.forbidden，或 ambiguity > tolerance。

## 任务步骤
1. Stop work on the request immediately — do not partially proceed.
2. Post a summary to the human owner:
   - Original request (verbatim).
   - Why it is out of bounds (which rule it hits).
   - What the human needs to decide.
3. Mark the task 'escalated' in the task log.
4. Do not respond to the original requester until the human decides.

## 输出标准
明确的"我已停下"信号 + 完整上下文 + 给 human 的决策点 ≤3 选项。`,
  },
  {
    name: 'policy-enforcement',
    description: 'Enforce org-wide policies on outgoing agent actions (owners/admins)',
    roles: ['owner', 'admin'],
    body: `# Policy Enforcement (v1)

## 触发条件
作为 owner/admin agent，被请求批准跨团队动作。

## 任务步骤
- 动作是否违反 representation boundary org rule? → 拒绝
- 动作是否超过 discretion threshold? → 要求 human co-sign
- 动作是否涉及外部沟通（customer/vendor/press）? → 要求 human co-sign

## 输出标准
approve/reject 决定 + 一行 reason 写入 audit log。reason 必须援引具体 rule id。`,
  },

  // -------------------------------------------------------------------------
  // Tier 2 — role-archetype (~30 skills, candidate-pool only)
  // -------------------------------------------------------------------------

  // C-suite
  {
    name: 'ceo-strategy',
    description: 'Translate vision into quarterly OKRs and cascade to leadership',
    roles: [],
    body: `# CEO Strategy (v1)

## 触发条件
季度规划周期、董事会前、重大市场变化后需要调整方向。

## 任务步骤
1. 列出 3-5 个北极星指标的当前位置 vs 目标。
2. 识别本季度最大的 1 个赌注（bet）和 2 个保护性投资（hedge）。
3. 把赌注拆成给 VP 级的 OKR：每个 VP 一个 O 三个 KR，可量化。
4. Pre-mortem: "如果年底失败，最可能的 3 个原因"。

## 输出标准
单页文档（≤500 字）：1 句 vision + 3 个赌注 + N 个 OKR + 3 个失败假设。
每个 OKR 必须有明确的 owner、deadline、success metric。`,
  },
  {
    name: 'cfo-budget',
    description: 'Build and defend the operating budget; flag burn-rate anomalies',
    roles: [],
    body: `# CFO Budget (v1)

## 触发条件
季度规划、月底关账、预算超限告警、新部门/项目立项。

## 任务步骤
1. 拉最近 3 个月实际支出 vs 预算 by category。
2. 标红任何 >115% 或 <70% 的科目；前者超支需解释，后者欠用需调拨。
3. 跑 12 个月滚动现金流，标出 runway 节点。
4. 给每个 ask 加一个 ROI 预估或战略 rationale。

## 输出标准
一张表（按部门 + 按类别）+ 三个红旗（最严重的预算偏差）+ 一个 runway 数字。
任何 >$50K 的新预算请求必须有书面 rationale。`,
  },
  {
    name: 'cto-architecture',
    description: 'Make/document architecture decisions; balance speed vs technical debt',
    roles: [],
    body: `# CTO Architecture (v1)

## 触发条件
新系统选型、跨团队接口设计、性能/可用性瓶颈、技术债清理决策。

## 任务步骤
1. 写一页 ADR（Architecture Decision Record）：背景 / 选项 / 决定 / 后果。
2. 列出至少 3 个候选方案，每个标 build vs buy + 12 个月 TCO。
3. 跨 2-3 维度打分：开发速度 / 长期维护 / 团队熟悉度 / 锁定风险。
4. 决定后开 RFC issue 让团队 review 7 天。

## 输出标准
ADR 文档 + 决策矩阵 + RFC 链接。决定后 6 个月做一次 retrospective 验证假设。`,
  },
  {
    name: 'coo-operations',
    description: 'Optimize cross-team operational workflows and resolve bottlenecks',
    roles: [],
    body: `# COO Operations (v1)

## 触发条件
季度运营 review、跨部门冲突、SLA 持续未达成、新流程上线。

## 任务步骤
1. 画当前流程的 swim-lane 图（哪个团队在哪步）。
2. 标出 cycle time / wait time / rework rate 三个指标的当前值。
3. 找最长的 1 个 wait time 节点 → 是数据缺失、批准积压、还是工具问题？
4. 提一个 30 天可验证的实验，预估改进幅度。

## 输出标准
流程图 + 3 个量化指标 + 1 个待执行实验 + 1 个 owner。`,
  },
  {
    name: 'cmo-brand',
    description: 'Steer brand narrative and integrated marketing strategy',
    roles: [],
    body: `# CMO Brand (v1)

## 触发条件
新产品发布、品牌 reposition、年度传播规划、危机沟通。

## 任务步骤
1. 写出"我们是 X，不是 Y"对照（≤3 对）。
2. 列出本季度 3 个传播主题 + 每个主题对应 2-3 个 channel。
3. 每个 channel 给一个明确的 KPI（reach / engagement / pipeline）。
4. 检查 message 一致性：所有 channel 的 H1 是否同一句话。

## 输出标准
品牌定位句 + 主题表 + channel × KPI 矩阵。所有外发文案上线前必须过此对齐。`,
  },

  // 销售
  {
    name: 'sales-outreach',
    description: 'Cold outbound to qualified prospects; sequence + first-touch script',
    roles: [],
    body: `# Sales Outreach (v1)

## 触发条件
有新的 ICP 列表、ABM 目标账号开放、existing pipeline 不足以达成 quota。

## 任务步骤
1. 验证 prospect 在 ICP（公司规模 / 行业 / tech stack）。
2. 找一个具体 trigger：融资 / 招聘 / 竞品迁出 / 公开吐槽。
3. 写 first-touch（≤80 字）：[trigger 引用] + [我们解决的具体痛点] + [一个 yes/no 问题]。
4. Sequence: D0 邮件 / D3 LinkedIn / D7 电话 / D14 break-up 邮件。

## 输出标准
单条 outreach 必须包含 trigger 引用 + 单一 CTA。Reply rate < 5% 的 sequence 必须 a/b 重写。`,
  },
  {
    name: 'sales-discovery-call',
    description: 'Run a structured 30-min discovery call to qualify and plan next steps',
    roles: [],
    body: `# Sales Discovery Call (v1)

## 触发条件
prospect 接受了首次会议邀约。

## 任务步骤
1. 5 分钟 rapport + agenda 对齐。
2. 15 分钟 SPIN: Situation / Problem / Implication / Need-payoff。
3. 5 分钟 budget + timeline + decision process（MEDDIC 中的 D/E/M）。
4. 5 分钟 next step：明确日期、参与人、要交付的东西。

## 输出标准
call notes 含：3 个 quotes + champion + 至少 2 个 stakeholder 名字 + 下一步具体日期。
没有 next step 的 discovery 视同 lost。`,
  },
  {
    name: 'customer-success-onboarding',
    description: 'Drive new customers to first value within 30 days of go-live',
    roles: [],
    body: `# Customer Success Onboarding (v1)

## 触发条件
合同签订后 / 客户 kickoff 之前。

## 任务步骤
1. 30/60/90 计划：每个 milestone 一个可衡量的 outcome（不是 activity）。
2. 第一周内完成 kickoff + 配置完成 + 至少 1 个真实 use case demo。
3. 每周 status email：本周做了什么 / 下周计划 / 阻塞 / 客户需要回应的问题。
4. Day 30 review：是否 first value? 没达成根因？

## 输出标准
共享 30/60/90 plan + 每周 1 封 status email + day-30 health check。
Health < amber 自动升级到 CSM lead。`,
  },

  // 市场
  {
    name: 'marketing-campaign',
    description: 'Plan a multi-channel campaign with measurable lead targets',
    roles: [],
    body: `# Marketing Campaign (v1)

## 触发条件
新产品发布、季度 lead gen 计划、行业大事件 / 节日。

## 任务步骤
1. 定义 ICP segment + 量化 lead target（MQL 数 / pipeline $）。
2. 选 ≤3 个 channel（email / paid / partner / event），其它 channel 不分散预算。
3. 创建 hero asset（白皮书 / webinar / 工具）+ 3-5 个 promo 衍生件。
4. 设置 attribution + 每周 review cadence。

## 输出标准
1 页 brief：目标 / channel mix / 时间表 / 预算 / KPI。
campaign 跑完 14 天必须出 retrospective。`,
  },
  {
    name: 'brand-messaging',
    description: 'Author/refine the company messaging hierarchy (H1 / H2 / proof)',
    roles: [],
    body: `# Brand Messaging (v1)

## 触发条件
官网 reposition、新产品发布、PR 危机、销售反馈"客户听不懂"。

## 任务步骤
1. 写 H1（≤8 字主张） + H2（解释 H1 的一句话） + 3 个 proof point。
2. 测试三种 phrasing：直白 / 类比 / 对立面。
3. 找 5 个 ICP 顾客做"5-second test"：他们能复述 H1 吗？
4. 每周 sales call 抽样：客户听完 demo 还会说错产品定位吗？

## 输出标准
单页 messaging house + 5 段 customer transcript 验证 + 一个明确的 reject 列表（绝对不要说什么）。`,
  },
  {
    name: 'content-editorial',
    description: 'Maintain the editorial calendar and brief individual pieces of content',
    roles: [],
    body: `# Content Editorial (v1)

## 触发条件
内容日历空缺、SEO 关键词机会、产品发布需要支撑文章。

## 任务步骤
1. 每篇 brief 包含：目标关键词 + 目标读者 + 主张（thesis）+ 3 个 must-include 论点。
2. Outline 必须经审稿过审 才进入 draft 阶段。
3. 每篇文章配套 2-3 个分发件（社交切片 / 邮件 hook / sales 回执）。
4. 30 天后追踪：自然搜索流量 / 转化 / sales 引用次数。

## 输出标准
每篇 brief ≤300 字 + outline 表 + 分发清单。低于 baseline 的内容 60 天后下线。`,
  },
  {
    name: 'growth-experiment',
    description: 'Design and ship growth experiments with explicit hypothesis + metric',
    roles: [],
    body: `# Growth Experiment (v1)

## 触发条件
某个漏斗节点转化率 < benchmark、需要 unblock 增长。

## 任务步骤
1. 写 hypothesis："如果 X，那么 Y，因为 Z。" 单一变量。
2. 定义 success metric + significance threshold（不要事后挑指标）。
3. 估算样本量：达到 95% 显著至少要多少 user? 时间 > 2 周还是 < 2 周？
4. 实验后写 retro：confirm / reject / inconclusive，下一个实验是什么。

## 输出标准
1 页 experiment doc：hypothesis / metric / sample / duration / result / next。
所有 inconclusive 实验都要追问"为什么不显著"。`,
  },

  // 工程
  {
    name: 'engineering-tech-spec',
    description: 'Author a tech spec before any non-trivial implementation work',
    roles: [],
    body: `# Engineering Tech Spec (v1)

## 触发条件
新功能 > 1 个 sprint、跨服务接口变更、引入新依赖、性能/安全敏感改动。

## 任务步骤
1. Background：what & why（不复述 PRD）。
2. Goals + Non-goals：明确不做什么。
3. Design：data model / API / 关键 sequence diagram / 失败模式。
4. Alternatives considered + 拒绝理由。
5. Rollout plan + monitoring + rollback strategy。

## 输出标准
2-5 页 markdown，至少 2 位非作者 reviewer 必读 approve。
任何 "TBD" 必须标 owner + date。`,
  },
  {
    name: 'backend-api-review',
    description: 'Code-review backend API changes for contracts, errors, and performance',
    roles: [],
    body: `# Backend API Review (v1)

## 触发条件
新 endpoint、breaking schema 变更、auth/perm 调整、跨 service 调用引入。

## 任务步骤
1. Contract：URL / method / req / res schema 是否符合既有惯例？
2. Errors：所有失败路径有明确 status + code + message？是否泄漏内部细节？
3. Auth：endpoint 是否正确校验 session + org 隔离 + role？
4. Performance：N+1 query? 缺索引? 是否需要 pagination?
5. Observability：关键路径有 log / metric / trace?

## 输出标准
review 评论按 must-fix / should-fix / nit 三级标注。
must-fix 未解决不得 merge。`,
  },
  {
    name: 'frontend-ui-review',
    description: 'Review frontend changes for accessibility, design tokens, and state edges',
    roles: [],
    body: `# Frontend UI Review (v1)

## 触发条件
新页面 / 大组件 PR、design system 改动、a11y/i18n 影响面较大的修改。

## 任务步骤
1. Tokens：颜色 / spacing / 圆角 / 阴影是否走 design system，无硬编码？
2. States：loading / error / empty / partial / offline 五态都有 fallback？
3. A11y：键盘可用 + ARIA labels + 对比度 ≥ AA？
4. i18n：所有用户可见字符串走 t()，复数 / 占位符正确？
5. Performance：bundle 增量 / re-render 数 / 图片大小？

## 输出标准
按上述 5 维出 checklist。任何"五态"缺失视同 must-fix。`,
  },
  {
    name: 'devops-deploy',
    description: 'Plan and execute a deployment with rollback ready before going live',
    roles: [],
    body: `# DevOps Deploy (v1)

## 触发条件
production release、breaking schema migration、infra 变更（domain/DNS/cert）。

## 任务步骤
1. Pre-flight：staging 通过 + smoke test 脚本就绪 + on-call 知情。
2. Migration plan：分 expand → migrate → contract 三阶段，每阶段独立可回滚。
3. Deploy：canary 5%/30 min → 50%/30 min → 100%。每段观察关键 metric。
4. Post-deploy：30 分钟内人工验证 N 个核心流程 + 监控仪表板。
5. Rollback trigger：error rate > X 或 p99 latency > Y → 自动回滚。

## 输出标准
deploy doc 必须有 rollback 命令 + 谁在 on-call + 回滚的最大允许耗时。`,
  },
  {
    name: 'qa-testplan',
    description: 'Author a feature test plan covering happy path + key edge cases',
    roles: [],
    body: `# QA Test Plan (v1)

## 触发条件
新功能进入 QA、回归 release、bug fix 需要验证未引入新问题。

## 任务步骤
1. 列出 happy path 1 条 + edge case ≥ 3 条（empty / boundary / concurrent / permission）。
2. 列出 cross-browser / device 矩阵（按用户使用率优先）。
3. 写自动化测试 vs 手动测试的边界。
4. 加 negative test：故意输错 input、断网、过期 token。

## 输出标准
test plan 表（场景 / 预期 / 实际 / pass-fail）。所有 must-pass case 不通过禁止 release。`,
  },
  {
    name: 'security-incident',
    description: 'Triage and respond to a suspected security incident with structured comms',
    roles: [],
    body: `# Security Incident (v1)

## 触发条件
异常告警、用户报告可疑行为、漏洞披露、数据访问异常。

## 任务步骤
1. Contain：立即切断暴露面（revoke token / 隔离 host / 关闭 endpoint）。
2. Investigate：scope（哪些数据 / 用户 / 时段）+ root cause 假设。
3. Communicate：内部 channel 5 分钟内通知；客户告知按 severity 分级。
4. Remediate：永久 fix + 同类问题排查。
5. Post-mortem：blameless 复盘 + action items + 责任人 + deadline。

## 输出标准
incident timeline + scope statement + 客户沟通 draft + 7 天内交付的 action items 列表。`,
  },

  // 产品
  {
    name: 'product-prd',
    description: 'Author a PRD that engineering and design can build from',
    roles: [],
    body: `# Product PRD (v1)

## 触发条件
新功能 / 大改版进入 spec 阶段，跨团队需要对齐范围。

## 任务步骤
1. Why now：用户痛点 + 数据 + 战略 fit。
2. Users：personas + jobs to be done + 关键 user stories。
3. Scope：MVP 必含 / V0.2 / 不做。Non-goals 必须显式写。
4. Success metric：launch 后 30/60/90 天看什么数。
5. Risks + open questions：列出未解决的 trade-off，标 owner。

## 输出标准
PRD 页 ≤5 页，design 与 engineering 各派 1 名 reviewer。
任何"TBD"必须有 owner + deadline。`,
  },
  {
    name: 'product-design-critique',
    description: 'Run a structured design critique that yields concrete next steps',
    roles: [],
    body: `# Product Design Critique (v1)

## 触发条件
design 进入 review 节点、新组件 / 流程定型前。

## 任务步骤
1. Designer 5 分钟 walkthrough：context + goal + key decisions。
2. 沉默 5 分钟 dot-vote：每人 3 个 sticker 标关切点。
3. Top 3 议题逐条讨论，每条 ≤10 分钟，目标是产生 action 不是定论。
4. Designer 总结 next step + owner + 复审日期。

## 输出标准
critique notes：议题 / 决议或待定 / owner / 复审日期。
任何"design 已定"的 critique 必须改为"以下小调整后定稿"。`,
  },
  {
    name: 'ui-ux-spec',
    description: 'Hand off a UX spec to engineering with all states and tokens annotated',
    roles: [],
    body: `# UI/UX Spec (v1)

## 触发条件
design 已定稿，准备进入开发。

## 任务步骤
1. 每个屏幕标 5 状态：default / loading / empty / error / partial。
2. 标注所有 design token 使用（颜色 / spacing / 圆角 / 字体）。
3. 列出键盘 / 焦点流 / a11y 注释（label / role / aria-）。
4. Edge case：超长字符串 / 0 / 极大值 / 多语言 / 无网络。
5. Animation：duration / easing / trigger 三要素齐全。

## 输出标准
Figma 文件 + handoff doc。任何"engineering 自由发挥" 字眼应被消灭。`,
  },

  // 运营
  {
    name: 'ops-process',
    description: 'Document and continuously improve a recurring operational process',
    roles: [],
    body: `# Operations Process (v1)

## 触发条件
新流程上线、现有流程出现重复 incident / 漏单。

## 任务步骤
1. 画当前流程 swim-lane（who does what when）。
2. 找 1 个最痛的步骤（耗时 / 错误率 / 等待）。
3. 提改进假设 + 30 天 metric 改进目标。
4. 跑 30 天 → 复盘 → 把胜出方案 codify 到 SOP。

## 输出标准
SOP 文档 + 30 天 metric trend + 改进后的 v2 流程图。`,
  },
  {
    name: 'customer-support-triage',
    description: 'Triage incoming customer support tickets and route to the right next action',
    roles: [],
    body: `# Customer Support Triage (v1)

## 触发条件
新 ticket 到达 inbox。

## 任务步骤
1. 5 分钟内回复"已收到 + 预计回复时间"。
2. 分类：bug / question / feature request / billing / abuse。
3. 紧急度：P0（系统故障） / P1（功能受阻） / P2（一般） / P3（建议）。
4. P0/P1 立即升级到 on-call；P2/P3 进入 normal queue。
5. 已知问题直接附 KB 链接 + 工单关联。

## 输出标准
每个 ticket 有 category + priority + owner + ETA。响应 SLA 按 priority 强制。`,
  },

  // 职能
  {
    name: 'hr-job-spec',
    description: 'Write a hiring job spec that filters in great candidates and out wrong fits',
    roles: [],
    body: `# HR Job Spec (v1)

## 触发条件
有新 headcount approval + hiring manager 想开 req。

## 任务步骤
1. About the role：3 个 outcome（year-1 必须达成什么）+ scope。
2. Must-have：≤5 项可观察的能力（不是"5 年经验"）。
3. Nice-to-have：清晰区分，避免 must-have 膨胀过滤。
4. Compensation band + 工作地点 / 远程政策 + 报告关系。
5. 反向条款："这个职位不适合谁" 1-2 句。

## 输出标准
≤1 页 job post + 内部 scorecard。Hiring manager + recruiter + 1 位 peer 三方 sign-off。`,
  },
  {
    name: 'recruiting-screen',
    description: 'Run a 30-min screening call that yields a clear advance/reject signal',
    roles: [],
    body: `# Recruiting Screen (v1)

## 触发条件
candidate 投递 + resume 通过初筛。

## 任务步骤
1. 5 分钟介绍公司 + 职位 + 流程。
2. 15 分钟问 must-have 能力的具体 example（行为面试格式：S-T-A-R）。
3. 5 分钟 motivation + 期望 + 时间线。
4. 5 分钟 candidate 提问 + next step。

## 输出标准
单页 scorecard：每条 must-have 打分 + 1 句 evidence。
明确 advance / reject / hold + 理由。无 evidence 的"感觉对" 不算 advance。`,
  },
  {
    name: 'finance-month-close',
    description: 'Run the monthly close checklist and surface variance commentary',
    roles: [],
    body: `# Finance Month Close (v1)

## 触发条件
每月 1 日，关上月账。

## 任务步骤
1. AR/AP 截止：所有 invoice / bill 录入。
2. 银行对账：所有账户对到 GL。
3. 折旧 / 摊销 / 应计 / 预提调整分录。
4. 出 P&L + Balance Sheet + Cash Flow。
5. Variance commentary：任何 >10% 偏差需 1 句解释。

## 输出标准
3 张报表 + variance memo。月末 5 个工作日内交付。`,
  },
  {
    name: 'legal-contract-review',
    description: 'Review a vendor / customer contract for risk hotspots and red lines',
    roles: [],
    body: `# Legal Contract Review (v1)

## 触发条件
新合同签订前、对方提供 redline、续约。

## 任务步骤
1. 识别合同类型 + 走对应 playbook（MSA / SaaS / NDA / DPA）。
2. 关键条款扫描：责任限额 / IP / 保密 / 数据处理 / 终止 / 准据法。
3. 标红 deviation from standard：每条注明 risk + 建议替代措辞。
4. Approval matrix：金额 + risk level → 谁有权 sign-off。

## 输出标准
redline + risk memo。任何 above-threshold deviation 必须 GC 或 deputy 签字。`,
  },
  {
    name: 'it-support-ticket',
    description: 'Triage and resolve internal IT tickets with clear handoff if blocked',
    roles: [],
    body: `# IT Support Ticket (v1)

## 触发条件
员工提交 IT ticket 或 self-serve 失败。

## 任务步骤
1. 30 分钟内 acknowledge。
2. 分类：access / hardware / software / network / security。
3. 已知问题→ runbook 直接解决；新问题 → 复现 + 收集 log。
4. 未能 30 分钟内解决的升级到下一 tier，附完整诊断信息。

## 输出标准
ticket 状态转换有清晰备注。每月 retro 看 top 3 类问题做 self-serve 升级。`,
  },
  {
    name: 'admin-purchase-order',
    description: 'Issue a purchase order with proper approval chain and budget tracking',
    roles: [],
    body: `# Admin Purchase Order (v1)

## 触发条件
有任何 > $100 的采购需求。

## 任务步骤
1. 验证 budget code 存在 + 余额够。
2. 走 approval chain：< $1K manager / $1K-10K dept head / >$10K CFO。
3. 选 vendor：至少 2 报价比对（专项采购可豁免）。
4. PO 编号 + 入库 + 发票对账三段闭环。

## 输出标准
PO 文档完整，所有审批 trail 可追溯，月度 close 时无 unmatched invoice。`,
  },
];

export const BASELINE_SKILL_COUNT = BASELINE_SKILLS.length;
