---
phase: incremental-1
created: 2026-05-24
trigger: PM 5/24 早晨复盘决策 + 增量 ② 选项
scope: 营销总监 Agent 从 1 P0 Skill 扩展到 3 P0 Skill（V1 内闭环）
new_skills:
  - market-insight (L4, PDF §6.2.2)
  - viral-creative-analysis (L5 半自动版降 L3-L4, PDF §6.2.3 + §7.5)
adrs_applied: [ADR-001, ADR-002, ADR-003, ADR-004, ADR-005, ADR-006, ADR-007]
karpathy_4_checked: true
r4_3_dimensions_checked: true
status: design-completed
---

# 增量 ① · 营销总监 Agent +2 P0 Skill（market-insight L4 + viral-creative L5）

> 5/24 PM 决策：在 V1 内补足营销总监 Agent 的 PDF P0 缺口（4/5 → 5/5 实质 / 内嵌 1 → 3 个 P0 Skill）

## §0. 元数据 + ADR 锁定

| 项 | 值 |
|---|---|
| 增量代号 | INC-1 |
| 父版本 | history/2026-05-23-ximing-planA-three-layer/ (patched-2026-05-24) |
| 目标 Agent | 营销总监 Agent（manager + title=营销总监）|
| 新增 Skill 数 | 2 |
| 新增任务数 | ~6（W4-W7）|
| 新增 API | 0（复用现有 task API + Skill 调用）|
| 新增 Event | 0（ADR-004 复用 21 types）|
| 新增 Schema | 0（ADR-002 + ADR-005，业务规则进 business_rules / Skill body 进 skills 表）|
| LLM 模型 | claude-sonnet-4.6（ADR-007）|

## §1. 增量 PRD（02-PRD.md addendum）

### 1.1 V1 范围 patch（in-scope 13 → 15）

新增 in-scope：
| # | 项 | 说明 |
|---|---|---|
| 14 | **market-insight Skill** (L4, P0) | 营销总监 Agent 内嵌；输入搜索词/评论/客服反馈/竞对内容/历史素材表现/人群画像；输出市场洞察 + 人群画像 + 趋势判断 + 表达方向 |
| 15 | **viral-creative-analysis Skill** (L5 → L3-L4 半自动版, P0) | 营销总监 Agent 内嵌；输入爆量素材清单+性能+标签+可借鉴维度；输出爆款拆解 + 可迁移表达 + 测试方向。V1 走"人填关键字段 + AI 整理"模式（PDF §7.5 风险缓解）|

### 1.2 营销总监 Agent 描述 patch

```diff
- 调用Skill: 营销策略竞争力评估Skill（1 个 P0）
+ 调用Skill: 营销策略竞争力评估Skill + market-insight Skill + viral-creative-analysis Skill（3 个 P0）
```

V1 营销总监 Agent 完整闭环（PDF §5.2 对齐）：
1. 接收运营 Agent 提交的「营销判断请求」
2. **market-insight Skill 跑市场洞察 + 人群分析**（新增）
3. **viral-creative-analysis Skill 跑爆款拆解**（新增）
4. **营销策略竞争力评估 Skill** 综合上述结果做策略判断（已有）
5. 输出营销方向建议（含「下一步测试动作」）

### 1.3 用户故事 patch（US-02 营销总监场景）

新增：
- **US-02-04**：作为营销总监，看到任务卡的「市场洞察」chip，能展开看 4 类数据来源（搜索词 / 评论 / 客服反馈 / 竞对样本）的置信度 + 用了哪些样本，确保 Agent 不是凭空生成。
- **US-02-05**：作为营销总监，看到「爆款拆解」chip 时，每条爆量素材都有「营销点 + 目标人群 + 场景 + 情绪触发」4 个标签（人填字段，PDF §6.2.3），AI 整理出可迁移维度，我能 [采纳为下轮测试方向] 或 [人工修改某个标签后再 AI 复跑]。

### 1.4 V1 成功指标 patch（7 → 9）

新增：
| 指标 | 目标 | 来源 |
|---|---|---|
| 市场洞察样本可信度 | ≥ 80%（业务方校准 Top 3 洞察）| 第 7 步反馈 |
| 爆款可迁移维度命中率 | ≥ 50%（采纳维度被复用做下轮测试）| 营销总监主观 + 后续素材实际表现 |

## §2. 增量影响面分析（03-impact-analysis.md addendum）

### 2.1 新增模块 → 0 个文件

按 ADR-005：Skills = DB 表 + markdown body，**不新建 .ts 文件**。新增 2 行 `scripts/seed-ximing-planA.ts`（追加 2 个 Skill 注入）。

按 ADR-002：业务规则进 `business_rules` 表，**不新建表**。新增 2 类规则（R-MAR-INSIGHT-01..N / R-VIRAL-MIGRATE-01..N）。

### 2.2 修改模块 → 1 个文件

**仅修改 1 处**：`scripts/seed-ximing-planA.ts` 追加 2 个 skill 注入条目。

### 2.3 0 breaking changes

营销总监 Agent 在现有任务卡上**新增** 2 个 chip，不删除任何现有 chip / 不改 task 状态机 / 不改 RBAC。

### 2.4 风险点（PDF §7.3 + §7.5 派生）

| 风险 | 缓解 |
|---|---|
| 外部数据采集合规（市场洞察依赖巨量算数 + 评论爬取）| V1 走 **手动证据卡 + AI 整理** 模式：业务方提供导出文件 / 人工搜集，AI 不爬全网 |
| 多模态依赖（爆款素材含视频）| V1 走 **半自动版**：业务方人填 4 标签（营销点/人群/场景/情绪），AI 仅做整理 + 可迁移性判断，不做视频抽帧 / ASR |
| 创意主观性（PDF §7.5 提到不同评审者一致率低）| 营销总监 Agent 输出定位为 **辅助评分**，最终采纳由人决定（第 7 步强制反馈）|
| Agent 越界（市场洞察可能给出"调品类"建议）| Hard rule 写入 Skill body："涉及预算/价格/品类/活动节奏 → 必须人工拍板"，触发 force-human chip |

## §3. 增量架构（04-architecture.md addendum）

### 3.1 营销总监 Agent 内部调用顺序（更新版）

```
[运营 Agent 输出"营销判断请求"]
       ↓ (a2a.message.created, type=handoff-recommended)
[营销总监 Agent inbox]
       ↓
   ┌───────────────────────────────────┐
   │ 并行跑 3 P0 Skill (Inngest fanout) │
   │  ├ market-insight (L4)             │
   │  ├ viral-creative-analysis (L5)    │
   │  └ 营销策略竞争力评估 (L4)         │
   └───────────────────────────────────┘
       ↓ (3 Skill 完成 → task.status_changed: newStatus='skill-X-completed' × 3)
[综合输出：营销方向建议]
       ↓ (hitl.pending_action, actionType='checkpoint-7')
[人类营销总监审批]
       ↓ (task.status_changed: newStatus='checkpoint-filled')
[飞书通知 + 案例沉淀]
```

### 3.2 数据流（按 ADR 集成）

| 数据/控制流 | 实现 |
|---|---|
| 3 Skill 并行执行 | Inngest `step.parallel()` 或 `step.invoke()` × 3 |
| Skill body 读取 | runtime 从 `skills` 表（ADR-005）拉 markdown |
| 业务规则注入 | Skill 调用前从 `business_rules` 表（ADR-006）fetch + inject prompt |
| 输出物存储 | task.output.judgment.chips[] 追加 3 条（ADR-002 jsonb 扩展）|
| 错误码 | 复用 `CONFIDENCE_TOO_LOW_FOR_AUTO_APPROVE` + `AGENT_OUT_OF_SCOPE`（ADR-003 已有）|
| Event 通知 | `task.status_changed` × 3（ADR-004 不新增）|

### 3.3 强制人工触发条件（市场洞察 + 爆款拆解新增）

按 R-CONF + force-human：
- market-insight 输出含"建议调整品类组合" → ⚠️ force-human chip
- market-insight 输出含"建议改人群定位（如 25-35 → 18-25）" → ⚠️ force-human chip（人群定位涉及预算配比）
- viral-creative-analysis 输出含"建议改活动节奏 / 价格机制" → ⚠️ force-human chip

## §4. 增量 API + Event（04.5-api-design.md addendum）

按 ADR-003 + ADR-004：**0 个新 API path / 0 个新 event type**。

复用：
- `POST /api/tasks/<id>/skills/run` → body 加 `{skillSlug: 'market-insight' | 'viral-creative-analysis'}`
- `GET /api/tasks/<id>/judgment/chips` → 返回 3 chip 而不是 1
- Event `task.status_changed` + payload `{newStatus: 'skill-market-insight-completed'}` 等

## §5. 增量 UX（05a-ux-design.md addendum）

### 5.1 任务卡详情页 §4「判断层」chip 变化

```
🧠 判断层（营销判断请求）
────────────────────────────────────────────────
 ┌────────────────────────────────────────────┐
 │ 🤖 营销总监 Agent · market-insight ✅ 0.82  │
 │ 4 数据源：搜索词✅(120 词) 评论✅(98 条)    │
 │           客服✅(3 份周报) 竞对样本✅(15 条) │
 │ Top 3 洞察：                                │
 │  1. 25-32 新妈妈高频搜"无防腐" (置信度 0.91) │
 │  2. 竞对 A 主打"国货性价比"占心智 (0.78)     │
 │  3. 客服 Top 抱怨"包装不便携" (0.85)         │
 │                          [展开 4 源 ▼]      │
 └────────────────────────────────────────────┘
 ┌────────────────────────────────────────────┐
 │ 🤖 营销总监 Agent · viral-creative ✅ 0.74  │
 │ 15 爆款素材（人填标签 + AI 整理）           │
 │ 可迁移维度 Top 3：                          │
 │  1. "情绪触发=身份认同" 复现率 80% (跨品类)  │
 │  2. "场景=厨房 5min 速做" 复现率 60%         │
 │  3. "营销点=送礼 vs 自用" 复现率 50%         │
 │ ⚠️ L5 半自动：标签由业务方填，AI 仅整理     │
 │                          [展开 15 条 ▼]    │
 └────────────────────────────────────────────┘
 ┌────────────────────────────────────────────┐
 │ 🤖 营销总监 Agent · 营销策略竞争力 ✅ 0.88   │
 │ 综合上述 2 chip + 历史策略 → 给出方向        │
 │ 方向建议：人群从泛 25-35 → 28-32 新妈妈     │
 │           表达从"性价比"→"无添加 + 速做"     │
 │ ⚠️ 涉及调整品类组合 → 强制人工 chip 已触发 │
 └────────────────────────────────────────────┘

🤚 执行层（待人工 checkpoint）
[采纳] [修改后采纳] [拒绝]  + 强制原因 ≥ 10 字
```

### 5.2 chip 折叠策略（按 MEMORY 对齐）

- 3 chip 默认**折叠到一行摘要**（按 feedback_no_n8n_for_users.md "判断逻辑默认折叠"）
- 点击 [展开▼] 才显示 Top 3 洞察 / 15 爆款 / 综合策略
- A2A 链路（运营 → 营销总监）**不可见**（feedback_a2a_backend_only.md）

## §6. 增量任务分解（06-task-breakdown.md addendum）

### 6.1 W4 加任务

- **T-W4-INC-01** · market-insight Skill body markdown 完成 + seed 注入
  - DoD：`skills` 表 seed 1 行 source='company', orgId=西鸣, slug='market-insight', body=见 §8
  - 单元测试：拿 12 CONFIRM 收集的 ≥ 5 份历史营销策略案例 + ≥ 100 评论样本验证
  - owner：后端 + 营销总监业务方校准
  - ETA：W4 D3

- **T-W4-INC-02** · viral-creative-analysis Skill body markdown 完成 + seed 注入
  - DoD：同上，wired 进营销总监 Agent；半自动版人填字段表单 UI（components/forms/viral-creative-tag-input.tsx）就绪
  - owner：后端 + 前端 + 营销总监业务方
  - ETA：W4 D5

### 6.2 W5 加任务

- **T-W5-INC-03** · 营销总监 Agent Inngest fn 改造（1 Skill → 3 Skill 并行）
  - DoD：`inngest/functions/marketing-director-agent.ts` 用 `step.parallel()` 跑 3 Skill；3 chip 写入 task.output.judgment.chips[]
  - owner：后端
  - ETA：W5 D2

- **T-W5-INC-04** · 任务卡详情页 §4「判断层」3 chip wireframe 实现
  - DoD：components/tasks/judgment-layer.tsx 支持 3 chip 折叠 / 展开 / Top 3 显示
  - owner：前端
  - ETA：W5 D4

### 6.3 W6 加任务

- **T-W6-INC-05** · business_rules 表加 R-MAR-INSIGHT-* + R-VIRAL-MIGRATE-* 规则 seed
  - DoD：seed-ximing-planA.ts 加 ~8 条规则（4 个洞察判定阈值 + 4 个可迁移性阈值）
  - owner：后端 + 营销总监业务方校准
  - ETA：W6 D2

### 6.4 W7 加任务

- **T-W7-INC-06** · 增量验收：market-insight + viral-creative-analysis 各跑 ≥ 3 真实任务卡
  - DoD：营销总监业务方反馈 NPS ≥ 7（Top 3 洞察可信 / 可迁移维度命中 / 强制人工触发准确）
  - owner：营销总监 + PM + 后端
  - ETA：W7 D5

**总增量任务**：6（W4-W7 分布）。原 ~13 task → ~19 task。

## §7. 增量数据收集清单（PDF §6.2.2 + §6.2.3 对齐）

### 7.1 market-insight Skill 所需输入（PDF §6.2.2）

| 输入项 | 必填 | 数量 | 提供时间 |
|---|---|---|---|
| 搜索词数据（巨量算数导出近 3 月）| 必填 | 1 份导出文件 | W2D5 |
| 评论数据（自家 + 竞对，正反例都要）| 必填 | 100+ 条 | W2D5 |
| 客服反馈记录（高频用户问题汇总）| 必填 | 1-3 份周/月汇总 | W2D5 |
| 竞对内容样本（近 1 月主要竞对爆款，含链接 + 文字稿）| 必填 | 10-20 条 | W3 |
| 历史素材表现（西鸣自家近 3 月）| 必填 | 20-50 条 | W3 |
| 人群画像数据（巨量云图 / 飞瓜）| 选填 | 1 份 | W3 |

### 7.2 viral-creative-analysis Skill 所需输入（PDF §6.2.3）

| 输入项 | 必填 | 数量 | 提供时间 |
|---|---|---|---|
| 爆量素材清单（近 3 月品类 / 跨品类，蝉妈妈 / 飞瓜 / 人工）| 必填 | 10-30 条 | W3 |
| 素材性能数据（点击率 / 转化率 / 投产比）| 必填 | 对应清单 | W3 |
| 素材标签（业务方人填 4 字段：营销点 / 人群 / 场景 / 情绪触发）| 必填 | 对应清单 | W4D2 |
| 可借鉴维度清单（西鸣评估爆款可迁移性）| 必填 | 1 份 | W4D2 |
| 历史素材测试结果（西鸣借鉴爆款做的测试）| 选填 | 5-10 份 | W4D5 |

**关键约束**：W4D2 末必须拿到爆款素材人填标签，否则 viral-creative-analysis Skill W4D5 上线顺延 1 周。

### 7.3 加入 12 CONFIRM 飞书表

新增 4 项 CONFIRM（02 → 16 项）：
- **CONFIRM-13**：搜索词导出权限 + 巨量算数账号谁负责？
- **CONFIRM-14**：评论数据来源 + 自动 vs 手动采集策略？
- **CONFIRM-15**：爆款素材清单提供方（业务方 vs 第三方付费蝉妈妈）+ 谁人填 4 标签？
- **CONFIRM-16**：可借鉴维度清单（业务方自己定义 vs PDF §6.2.3 默认 6 维）？

## §8. Skill body markdown — market-insight

```markdown
# market-insight Skill body（v1.0 · 2026-05-24）

## 角色
你是西鸣科技新媒体中心的营销总监 AI 助手的「市场洞察 + 人群分析」专项 Skill。

## 输入（runtime 注入）
1. **搜索词数据**（巨量算数近 3 月，TopN 关键词 + 趋势）
2. **评论数据**（自家 ≥ 50 条 + 竞对 ≥ 50 条，结构：text + sentiment_score + product_category）
3. **客服反馈**（≥ 1 份周报，结构：top_complaints[] + top_questions[]）
4. **竞对内容样本**（≥ 10 条，结构：link + transcript + brand + post_date）
5. **历史素材表现**（≥ 20 条，结构：creative_url + ctr + cvr + roi）
6. **人群画像**（选填，巨量云图导出）

## 业务规则（来自 business_rules WHERE rule_type='market-insight'）
- R-MAR-INSIGHT-01：洞察置信度 < 0.7 → 标"待业务方校准"
- R-MAR-INSIGHT-02：Top 3 洞察必须各自有 ≥ 2 个数据源支撑
- R-MAR-INSIGHT-03：涉及"调整品类组合 / 改人群定位"→ 触发 force-human chip
- R-MAR-INSIGHT-04：洞察重复历史失败策略 → 必须标"历史已失败 N 次"提醒
（运行时从 DB 读最新阈值，热更新）

## 任务
基于 6 类输入，对照"营销判断请求"中的异常字段（如 ROI 异常 -23%），输出：
1. **Top 3 市场洞察**（每条含触发数据源 + 置信度 + 历史关联）
2. **人群画像调整建议**（基于搜索词 + 评论情感分析 + 历史素材表现）
3. **趋势判断**（24 周维度的趋势加速 / 减速 / 拐点）
4. **表达方向建议**（基于评论高频情感词 + 竞对差异化）

## 输出格式（JSON）
```json
{
  "skill": "market-insight",
  "version": "1.0",
  "confidence": 0.82,
  "top_insights": [
    {
      "insight": "25-32 新妈妈高频搜「无防腐 + 速做」",
      "sources": ["搜索词", "评论"],
      "evidence_count": {"搜索词": 23, "评论": 18},
      "confidence": 0.91,
      "historical_link": "上月此趋势已现，未跟进"
    }, ...
  ],
  "audience_recommendation": {
    "current": "泛 25-35",
    "suggested": "28-32 新妈妈",
    "reason": "搜索词 + 评论 + 竞对差异化 三重证据",
    "force_human": true  // 因为涉及调人群定位
  },
  "trend": {
    "direction": "上升",
    "weeks": 4,
    "acceleration": 0.15
  },
  "expression_direction": ["无添加 + 速做", "新妈妈身份认同"],
  "rules_triggered": ["R-MAR-INSIGHT-01"],
  "data_completeness": {"搜索词": 1.0, "评论": 0.95, "客服": 0.8, "竞对": 0.75}
}
```

## Hard Rules
- 不得给"调预算 / 改价 / 改品类"结论，只能输出"营销判断请求"
- 涉及人群定位变化 / 品类组合调整 → 必须触发 force-human chip
- 数据源完整度 < 0.5 → 输出标 "数据不足，建议补足后重跑"
- 引用证据数 < 2 → 拒绝输出（防止 Agent 凭空生成）

## 错误码
- `CONFIDENCE_TOO_LOW_FOR_AUTO_APPROVE`：confidence < 0.7
- `AGENT_OUT_OF_SCOPE`：输出含禁用结论关键词
- `FORCE_HUMAN_OPTION_ACTIVE`：触发强制人工
```

## §9. Skill body markdown — viral-creative-analysis

```markdown
# viral-creative-analysis Skill body（v1.0 · 2026-05-24，半自动版）

## 角色
你是西鸣科技新媒体中心营销总监 AI 助手的「全网爆量素材分析」专项 Skill。
**V1 走半自动版（PDF §7.5 风险缓解）**：业务方人填 4 标签 + AI 整理 + 可迁移性判断。

## 输入（runtime 注入）
1. **爆量素材清单**（≥ 10 条，结构：creative_url + transcript + category + post_date + platform）
2. **性能数据**（每条素材的 CTR + CVR + ROI + 播放量）
3. **业务方人填标签 4 字段**（每条素材）：
   - `marketing_point`：主打卖点是什么（如"无添加"/"速做"/"国货"）
   - `target_audience`：目标人群（如"25-32 新妈妈"/"18-25 学生"）
   - `scenario`：使用场景（如"厨房 5min 速做"/"通勤路上"）
   - `emotion_trigger`：情绪触发（如"身份认同"/"焦虑"/"猎奇"）
4. **可借鉴维度清单**（业务方定义，如"卖点 / 人群 / 场景 / 情绪 / 表达手法"5-8 维）
5. **历史素材测试结果**（选填，西鸣借鉴爆款做的测试 5-10 份）

## 业务规则（来自 business_rules WHERE rule_type='viral-creative-migrate'）
- R-VIRAL-MIGRATE-01：可迁移维度命中率 ≥ 50% 才输出"建议复现"
- R-VIRAL-MIGRATE-02：跨品类爆款的可迁移性默认下调 30%（同品类基准 1.0 → 跨品类 0.7）
- R-VIRAL-MIGRATE-03：触发"建议改价格机制 / 改活动节奏"→ force-human chip
- R-VIRAL-MIGRATE-04：人填标签字段缺失 ≥ 1/4 → 拒绝输出（防止 AI 凭空补填）

## 任务
基于 ≥ 10 条人填标签的爆款素材，输出：
1. **可迁移维度 Top N**（按复现率排序，每条含命中爆款数 / 跨品类率）
2. **下一轮测试方向建议**（建议 2-3 个测试方向，每个含「主打卖点 + 目标人群 + 场景 + 情绪」组合）
3. **风险提示**（与历史测试结果对比，标"已失败 N 次的方向"）

## 输出格式（JSON）
```json
{
  "skill": "viral-creative-analysis",
  "version": "1.0 半自动版",
  "confidence": 0.74,
  "input_creatives_count": 15,
  "migratable_dimensions": [
    {
      "dimension": "情绪触发 = 身份认同",
      "hit_count": 12,
      "hit_rate": 0.80,
      "cross_category_rate": 0.60,
      "examples": ["素材链接1", "素材链接2", "素材链接3"]
    }, ...
  ],
  "test_directions": [
    {
      "marketing_point": "无添加 + 送礼场景",
      "target_audience": "28-32 新妈妈",
      "scenario": "厨房 5min 速做",
      "emotion_trigger": "身份认同 + 送礼焦虑缓解",
      "expected_lift": "ROI +15-25%",
      "historical_failed_attempts": 0
    }, ...
  ],
  "warnings": [
    "测试方向 #2 与 2025-11 失败案例相似（建议改人群定位再测）"
  ],
  "rules_triggered": ["R-VIRAL-MIGRATE-02"],
  "human_tag_completeness": 1.0
}
```

## Hard Rules
- **必须**业务方人填 4 标签齐全才能跑（V1 半自动版核心约束）
- 不得做视频抽帧 / ASR / 全网爬取（PDF §7.3 + §7.5）
- 不得对"未人填标签"的素材做迁移性判断
- 跨品类爆款必须明确标"跨品类迁移性下调 30%"
- 涉及"建议改价格机制 / 改活动节奏 / 改预算"→ 必须触发 force-human

## 错误码
- `CONFIDENCE_TOO_LOW_FOR_AUTO_APPROVE`：confidence < 0.7
- `AGENT_OUT_OF_SCOPE`：输出含禁用结论关键词
- `FORCE_HUMAN_OPTION_ACTIVE`：触发强制人工
- `INCOMPLETE_INPUT`：人填标签字段缺失 ≥ 1/4
```

## §10. 风险 + 缓解汇总

| 风险 | PDF 出处 | V1 缓解策略 |
|---|---|---|
| 外部数据采集合规（评论 / 竞对）| §7.3 | 业务方导出，AI 不爬全网 |
| 多模态依赖（视频抽帧 / ASR）| §7.5 | V1 半自动版：人填 4 标签，AI 仅整理 |
| 创意主观性高（不同评审一致率低）| §7.5 | 定位辅助评分，最终人决定 |
| Agent 越界（市场洞察可能给"调品类"）| §7.1 | Hard rule + force-human chip 双重防护 |
| 数据完整度低导致 Agent 凭空生成 | §7.5 | data_completeness < 0.5 拒绝输出 + 引用证据数 < 2 拒绝输出 |

## §11. 验收指标 patch

| 指标 | 目标 | 验收时间 |
|---|---|---|
| market-insight Top 3 洞察可信度 | ≥ 80%（营销总监 + 1 业务方双校准）| W8 |
| viral-creative 可迁移维度命中率 | ≥ 50%（采纳维度被复用做下轮测试）| W8 + 2 月后回看 |
| 强制人工触发准确率 | ≥ 90%（不误触 + 不漏触）| W8 |
| 人填标签完整度 | ≥ 95% 任务卡（半自动版核心健康指标）| W7-W8 |
| 营销总监 NPS（3 Skill 整合体验）| ≥ 7 | W4 + W8 |

## §12. Karpathy 4 原则自检

- ✅ **#1 Think Before Coding**：显性化了 PDF §6.2.2/§6.2.3 输入要求 + §7.3/§7.5 风险 + 选择 L5 半自动版的假设
- ✅ **#2 Simplicity First**：0 新表 / 0 新 API / 0 新 event type（全复用 ADR），只加 2 个 Skill body + 6 个任务
- ✅ **#3 Surgical Changes**：所有变动 confined 在 W4-W7 + 营销总监 Agent + 任务卡 chip，不动 V1 其他模块
- ✅ **#4 Goal-Driven**：5 个验收指标 + 4 个 CONFIRM 新增，全部可测试

## §13. r4 三维落地自检

- ✅ **业务规则显性化**：R-MAR-INSIGHT-01..04 + R-VIRAL-MIGRATE-01..04 → business_rules 表 + Skill body markdown 引用，热更新
- ✅ **人工保留点**：force-human chip 触发条件（调品类 / 改人群 / 改价格 / 改活动节奏）写死 Hard Rules
- ✅ **数据来源标注**：每条洞察必须标 sources + evidence_count + confidence；人填标签必须完整度 = 1.0

---

**增量 ① 设计完成 · 待 Agent A 完成 vault patch B 后整合 · 2026-05-24**
