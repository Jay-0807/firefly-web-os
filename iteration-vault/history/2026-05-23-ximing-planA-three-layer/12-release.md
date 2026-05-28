---
phase: 12
created: 2026-05-23
status: plan (real git ops 等 PM 关卡 2 后启动 W1)
gan: light (self-check)
---

# Phase 12 — 版本管理 + git/GitHub release（计划）

## §1. 启动条件

按 AUTO-005：本 phase 不真实创建 git branch / commit / PR / release，因为 Phase 7 没真实改代码。

**真实 git 操作启动条件**（与 Phase 7 启动条件一致）：
1. Phase 1.5 §5 业务方校准动作 ≥ 3 项
2. 12 项 CONFIRM ≥ 8 项业务方回填
3. W1 启动日期已定
4. PM 走完 12.5 关卡 2 选 ✅ merge

## §2. branch 策略

| 阶段 | branch |
|---|---|
| 当前（设计阶段）| 暂无 — 全部在 iteration-vault/ |
| W1-W7 实施 | `ximing-planA-v1` （feature branch） |
| W7 末 → W8 验收 | `ximing-planA-v1-staging` (preview vercel) |
| W8 通过 → 上线 | merge to `main` + tag v1.0.0 |

## §3. Conventional Commits 规范

按 release-please + Conventional Commits 1.0：

```
<type>(<scope>): <subject>

[optional body]

[optional footer(s)]
```

**type**：feat / fix / docs / style / refactor / perf / test / chore / build / ci

**V1 PlanA 高频 commit 例**：
- `feat(ximing): 添加运营 Agent 日复盘 Skill (T-W2-01)`
- `feat(ximing): 添加任务卡详情页 (T-W3-03)`
- `feat(ximing): 添加第 7 步人工 checkpoint API (T-W6-02)`
- `fix(ximing): 修复强制人工选项关键词检测漏洞 (MF-01)`
- `docs(ximing): 添加权限矩阵 docs (Phase 8 §3.3)`
- `test(ximing): 添加 anomaly-detection 5 个单元测试 (T-W2-02)`

## §4. PR 模板

```markdown
## Summary
- [Phase 6 任务 ID] 完成的任务
- [Phase 9 must-fix ID] 修复的安全项

## Test plan
- [ ] 单元测试通过
- [ ] e2e 通过
- [ ] manual smoke test

## Phase 9 must-fix 关联
- (如关联)

## Karpathy 4 原则自检
- [ ] Think Before Coding
- [ ] Simplicity First
- [ ] Surgical Changes
- [ ] Goal-Driven Execution

## r4 三维自检
- [ ] 业务规则显性化
- [ ] 人工保留点字段化
- [ ] 数据来源标注
```

## §5. release-please 配置（W7 末配置）

`.github/release-please-config.json`:
```json
{
  "release-type": "node",
  "packages": {
    "web": {
      "release-type": "node",
      "include-component-in-tag": false
    }
  },
  "include-v-in-tag": true,
  "draft": false
}
```

`.github/workflows/release-please.yml` 走标准模板。

## §6. CI/CD（vercel 现有）

firefly 已部署在 https://firefly-web-os-private.vercel.app — vercel preview 自动触发。

**新增 CI workflow（W3 末配置）**：
- `pnpm typecheck` + `pnpm lint` + `pnpm test`
- preview deploy 时跑 e2e（5 个 user journey）
- 任何 PR 必须通过以上才能 merge

## §7. 上线流程（W8 验收通过后）

1. PM 在 12.5 早晨复盘选 ✅ merge → 标志 V1 通过
2. 后端：merge feature branch 到 main
3. release-please 自动 PR `chore(main): release 1.0.0`
4. PM 在 release PR 上批准
5. 自动 tag v1.0.0 + GitHub Release
6. vercel main 分支自动部署生产
7. 飞书通知西鸣业务方 V1 上线

## §8. 回滚预案

| 情景 | 行为 |
|---|---|
| 部署后 5 分钟内发现 critical bug | vercel rollback to 上个 deploy |
| 业务方使用 1-3 天发现重大问题 | revert merge commit + 紧急 fix branch |
| W8 验收 NPS < 4 | 不上线 main，留 staging，重做 Phase 7 |

## §9. 递交摘要（PM 早晨看）

**🌅 准备好走 ⛳ 关卡 2 早晨复盘**

执行总结：
- ✅ 17 个 phase 全部完成（计划层）
- ✅ 18 份文档落地 iteration-vault/
- ✅ 0 真实代码改动（按 AUTO-005）
- ✅ R1 红线通过 / R3 红线通过 / R4 红线通过
- ⚠️ R2 软触发（5 must-fix，详 09-review-reports §4.3）
- 1 个 WARN（5 must-fix 未在 06 显式任务化，详 11.5 §5.1）

PM 关卡 2 4 选项：
- ✅ merge — V1 设计阶段通过，进 W1 实施
- 🔄 局部 redo — 某 phase 重做（指明哪个 + 为什么）
- ❌ 整体重做 — 整套设计有问题（很罕见）
- ⏸ 推下夜 — 推迟决策（明天再看）

---

## §10. GAN 自检

| Redline | 自检 |
|---|---|
| R1-R7 | ✅ 全部 review |

✅ Phase 12 通过自检（计划层完整）。
