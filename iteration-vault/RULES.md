# RULES — 实施前必读

> Phase 5.9 v4 模块 5 压缩产出。Phase 7 实施时强制 Read 本文 + INDEX.md,不读全量。

## 7 条 Quality Redlines(违反任一 = 重写)

1. **decision_precedent.decided_by 必须 NOT NULL + 必须是真人 employee** — 责任锚点,无法绕过
2. **report.actionItems 的 ownerEmployeeId 必须约束到参会者** — LLM hallucinate 时 fallback CEO,不允许写入 hallucinated id
3. **a2a_messages 写入失败不能阻塞 meeting 主流程** — try/catch,console.error,继续往下
4. **skill 注入总字数 ≤ 1200 字/人** — frontmatter summary 优先 + top-1 body 前 500 字截断
5. **decisionCard ESC 键不响应** — 防误关,必须显式按按钮
6. **meeting status 终态 completed/failed 不能往回** — 状态机不变式
7. **不动 0006 migration** — 0007 单独,跟 W1 西鸣 PlanA 隔离

## 4 条 Karpathy 原则(每个 code task 前自检)

1. **Think Before Coding** — 显性化假设(写在 task description)
2. **Simplicity First** — 不预留扩展(M2 才接入 embedding,M1 直接 placeholder null)
3. **Surgical Changes** — 只动本次必需,不顺手 refactor 无关代码
4. **Goal-Driven Execution** — 每个文件加 AC 编号注释,实施完 grep 验证

## R4 哲学第 1-3 维(强制应用)

- **业务规则显性化**: skill 注入策略 / actionItem owner fallback 链 / 升级触发条件都写注释
- **人工保留点**: decisionCard 必须有人按按钮才推进 / decided_by 必须真人
- **数据来源标注**: skill body 来自 skills.body / agent_skills.enabled 来自 db / precedent.embedding M1 是 null,M2 才 OpenAI ada

## 测试关键路径

```
1. M1.2 migration 0007 → pnpm db:migrate
2. M1.3 meeting-runner refactor → pnpm tsx scripts/verify-theater-multiagent.ts
3. M1.4 /decide endpoint → curl POST 测试
4. M1.5-6 前端 → pnpm typecheck + lint + build
5. M1.7 → pnpm dev:next-only 起 server,浏览器走 demo
```

## Push 规则(对应 memory)

- push 默认 `origin/main`(private 仓,Vercel 部署源)
- **不主动推 public**,除非 PM 明示
- commit message 用 firefly 风格 `feat(theater): ...` / `feat(db): ...`,中文正文
- 加 Co-Authored-By Claude

## 失败处理

- typecheck 失败 → 必须修,不允许 commit
- lint warnings → 不阻塞,但新增的不能有 warning
- build 失败 → 必须修
- 用户回归(参会人数 / 空气墙 / DemoCard 不显示)→ 重新进 Phase 3 影响面 + Phase 10 验收
