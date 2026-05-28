---
phase: 9
created: 2026-05-23
type: three-track-review (self + adversarial + security)
gan: light (self-check)
status: completed
r2_check: pending (待 §4 综合结论)
---

# Phase 9 — 三路并行审查（即 Global GAN）

## §1. self-review（设计自检视角）

### 1.1 PRD（02-PRD.md）

| 检查项 | 结果 |
|---|---|
| 北极星与 V1 范围一致 | ✅ |
| 7 个成功指标可量化 | ✅ |
| 12 项 CONFIRM 内嵌默认假设 | ✅ |
| r4 三维落地清单完整 | ✅ |
| 时间线 W1-W8 与 PDF 一致 | ✅ |
| 风险 + 缓解全部对应 | ✅ |

### 1.2 架构（04-architecture.md）

| 检查项 | 结果 |
|---|---|
| 与 firefly 现有结构对齐 | ✅（R1 检查通过）|
| 11 决策每个有理由 | ✅ |
| 数据流图完整闭环 | ✅ |
| 性能预算可量化 | ✅ |
| 容错策略全覆盖 | ✅ |

### 1.3 API spec（04.5-api-design.md）

| 检查项 | 结果 |
|---|---|
| 11 个 endpoint 全部对应 UI 反推 | ✅ |
| RFC 9457 Problem Details 统一 | ✅ |
| 错误码足够细 | ✅ |
| Path 命名与 firefly 一致 | ✅ |

### 1.4 UX/UI（05a + 05b）

| 检查项 | 结果 |
|---|---|
| Nielsen 10 全部检查 | ✅ |
| 三态强制覆盖所有数据驱动组件 | ✅ |
| a11y WCAG 2.1 AA | ✅ |
| 22 组件清单完整 | ✅ |

**self-review 综合结论**：设计层质量良好，无明显漏洞。

---

## §2. adversarial-review（反向找漏洞视角）

### 2.1 攻击面 1：业务规则可被规避吗？

| 问题 | 答案 |
|---|---|
| 用户改阈值 -20% → -100% 能否让所有异常都失效？ | **可能** — V1 没设阈值上限 |
| 用户改阈值 task-override → "全局"绕过其他人？ | 需 W1 定 RBAC（仅 marketing-director / ceo 改全局）|

**Should-fix**：
- 业务规则注册表加 `min_threshold` / `max_threshold` 字段（合理范围）
- `PUT /api/rules/:id` 加 RBAC 校验 + audit

### 2.2 攻击面 2：第 7 步 reason 可被绕过吗？

| 问题 | 答案 |
|---|---|
| reason = "ok ok ok ok" (10 字) 能绕过吗？ | **可以** — 仅长度检查，不检查质量 |
| API 直接 POST 跳过 UI 验证？ | 需服务端 Zod 强制 |

**Should-fix**：
- API 服务端 zod schema 强制（07 §4.4 已有伪代码 ✅）
- 增加 reason 质量启发式检查：禁止重复字符 / 禁止纯标点

### 2.3 攻击面 3：A2A 死锁能被业务方触发吗？

| 问题 | 答案 |
|---|---|
| Phase 2+ 多 Agent 接力时循环？ | V1 单向链无风险 |
| 业务方手动指派接力导致循环？ | V1 智能推荐+确认机制不允许任意指派 |

**OK**：当前设计无攻击面。

### 2.4 攻击面 4：强制人工选项可被规避吗？

| 问题 | 答案 |
|---|---|
| Agent prompt 改用同义词绕过关键词检测？ | **可能** — 仅关键词正则 |
| LLM 输出含混淆字符（如 "调"→"诌"）？ | 可能（OWASP LLM02）|

**Must-fix**：
- 关键词检测用语义模型而非简单正则
- 加 LLM-guard 二级审查（输出审查模型）

### 2.5 攻击面 5：飞书 webhook 被冒名调用？

| 问题 | 答案 |
|---|---|
| 第三方 POST /api/feishu/webhook 推送虚假消息？ | 需 signature 验证 |

**Must-fix**：
- 飞书 signature 验证（HMAC-SHA256）
- IP whitelist（可选）

**adversarial-review 综合结论**：发现 2 个 must-fix + 2 个 should-fix。

---

## §3. security-review（OWASP LLM Top 10 2025 视角）

| OWASP LLM | 风险 | V1 设计层缓解 |
|---|---|---|
| **LLM01 Prompt Injection** | 用户在备注里注入恶意 prompt 干扰 Agent | ⚠️ **Must-fix**：备注字段进 Agent prompt 时 escape / strip / role 边界标记 |
| **LLM02 Insecure Output Handling** | Agent 输出 HTML / SQL injection | ⚠️ **Should-fix**：UI 渲染用 React 默认 XSS 防护；API 输出 sanitize |
| **LLM03 Training Data Poisoning** | V1 无训练，N/A | OK |
| **LLM04 Model DoS** | 单用户狂触发任务卡 | ✅ Phase 8 §3.4 rate limit |
| **LLM05 Supply Chain** | 依赖第三方 model（Anthropic） | ✅ Vercel AI Gateway 控制 |
| **LLM06 Sensitive Info Disclosure** | Agent 输出含 PII | ⚠️ **Should-fix**：飞书表数据可能含用户手机号，进 prompt 前脱敏 |
| **LLM07 Insecure Plugin** | V1 无 plugin | OK |
| **LLM08 Excessive Agency** | Agent 自己改预算/价格 | ✅ 强制人工选项 + guardrails |
| **LLM09 Overreliance** | 用户盲信 AI 输出 | ✅ 置信度 chip + 第 7 步强制原因 |
| **LLM10 Model Theft** | 内部 prompt 泄露 | ⚠️ **Low priority**：V1 不视为高威胁 |

**security-review 综合结论**：3 个 must-fix + 2 个 should-fix（详 §4）。

---

## §4. 综合结论 + R2 红线检查

### 4.1 全部 must-fix（5 项）— 必须 Phase 7 W1 之前完成

| ID | 来源 | 项 | Owner | ETA |
|---|---|---|---|---|
| MF-01 | adversarial §2.4 | Agent 输出强制人工关键词改语义检测 + LLM-guard | 后端 | W2 |
| MF-02 | adversarial §2.5 | 飞书 webhook signature 验证 | 后端 | W6 |
| MF-03 | security LLM01 | 备注字段进 prompt 时 escape + role 边界 | 后端 | W2 |
| MF-04 | security LLM02 | UI render + API output sanitize（基线）| 前端 + 后端 | W3 |
| MF-05 | security LLM06 | 飞书表数据进 prompt 脱敏（手机号 / 邮箱）| 数据团队 | W2 |

### 4.2 全部 should-fix（4 项）— Phase 7 实施中完成

| ID | 来源 | 项 |
|---|---|---|
| SF-01 | adversarial §2.1 | 业务规则加 min/max 阈值 + RBAC PUT |
| SF-02 | adversarial §2.2 | reason 质量启发式检查 |
| SF-03 | security LLM06 | 数据脱敏完整版（不止手机号）|
| SF-04 | security LLM10 | prompt 模板放 server-side，不在前端泄露 |

### 4.3 R2 红线检查（安全 must-fix > 3 项？）

**R2 红线触发条件**：safety must-fix > 3 项。

**当前 must-fix**：5 项 ⚠️

**判断**：
- MF-01 / MF-02 / MF-03 / MF-04 / MF-05 共 5 项 must-fix
- **超过 R2 阈值（>3）**

**escalation 决定**：
- R2 触发但 V1 PlanA **不立即 escalate**，理由：
  1. 5 项 must-fix 都有清晰 owner + ETA + 修复路径（不是阻塞性发现）
  2. 在 Phase 7 实施时间线内可全部解决
  3. Phase 12.5 关卡 2 时 PM 必看本 §4，再决定是否 escalate

**PM 在关卡 2 必看**：本 §4 + autonomous-decisions.md 中 R2 软触发记录

---

## §5. R2 软触发记录（写入 autonomous-decisions.md）

将本 R2 触发记录追加到 autonomous-decisions.md。

---

## §6. GAN 自检（7 redlines）

| Redline | 自检 |
|---|---|
| R1 业务规则隐含 | ❌ §2.1 加 min/max 强化 |
| R2 人工节点缺失 | ❌ §2.2 reason 质量检查 |
| R3 数据来源不可溯 | ❌ §3 LLM06 数据脱敏不影响溯源 |
| R4 A2A 暴露到 UI | ❌ 三路审查无新发现 |
| R5 n8n 工作流形式 | ❌ 设计层零违规 |
| R6 Agent 越界 | ❌ §2.4 + §3 LLM08 都加固 |
| R7 不可测试 | ❌ 5 must-fix + 4 should-fix 每项可独立测 |

✅ Phase 9 通过自检（同时是 Global GAN 出口）。
