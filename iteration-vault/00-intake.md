# Phase 0 · 需求接收 & 大小分级

**日期**: 2026-05-28
**触发方式**: PM 主动 + `/firefly-web-os-orchestrator-skill` 入口
**编排器版本**: v4(17 阶段 + 8 模块 + 2 ⛳ 关卡)
**前置 bug 修复**: commit `8409736` 已推 origin/main(Vercel 自动部署),修参会人数 + 物理空气墙

---

## PM 原话

> 根据我给的 PRD 文档给我完整 firefly 针对剧场和用户交互的小版本迭代 prd 文档,交互上我希望有所升级

**PM 提交的源 PRD**: `D:\wechat\xwechat_files\wxid_2v0m9h4a7j4u12_59eb\msg\file\2026-05\PRD-decision-theater.md`(已读入对话上下文,核心命题:决策记忆能力变更 + 像素剧场交互升级)

---

## 澄清后的"PM 真实诉求"(3 个 AskUserQuestion 收敛后)

1. **启动时机**: 先修 27cd38d 留下的 2 个老 bug,再走 PRD ✅(已完成,见 commit 8409736)
2. **Scope**: M1 + M2,分 2 批夜间跑
3. **🔑 方向调整**: **"先不升级吧,把 sop、组织协同和 skill 如何与 theater 做到同步"**

第 3 条是本次迭代的真正灵魂 —— 否定了源 PRD B 部分 9 项"花哨交互升级",改为**让 theater 跟底层数据模型同步联动**。

---

## 大小分级:**完整级(分批)**

- 跨数据库(2 张新表 + pgvector 索引) / 后端 hook(meeting → A2A / actionItems → tasks / skill matcher 接入) / 前端 Phaser(决策卡 + 暂停态 + 同话题复用反馈) / SSE 协议扩展
- 全 M1+M2 约 2-3 周,**单次完整流水线只跑 M1**,M2 第 2 批夜跑

---

## Memory 摘要(v4.1 强制 Read)

只有 1 份 memory 文件:`project_firefly_github_remotes.md`

**关键事实**:
- firefly 主仓有 2 个 GitHub remote:
  - `origin` = `firefly-web-os-private`(私有,Vercel 部署源,所有日常 push 走这里)
  - `public` = `firefly-web-os`(公开镜像,2026-05-28 建立)
- 用户说"push"不带限定词时,默认 origin,**不要主动推 public**
- worktree PR 流程(claude/* 分支)继续 origin
- 同步 public 需显式 `git push public main`

**对本次迭代的影响**: M1/M2 收尾的 release push 只推 origin。

---

## 项目当前上下文(本次迭代起点)

- **最新部署**: commit `8409736`(8409736..HEAD 之上没有未 push 改动)
- **iteration-vault 状态**: 新建,本次迭代首次使用
- **当前分支**: `claude/zen-hamilton-bb3046`(worktree),`git push origin HEAD:main` fast-forward 可用
- **Stack**: Next.js 16 + Turbopack + Phaser 3 + Drizzle (Neon Postgres + pgvector) + Vercel AI Gateway (Claude Sonnet 4.6) + Inngest
- **Theater 已具备**: 10 personas + 4 topic 模板 + CEO moderator 编排 + 头顶气泡 + SSE 流式 transcript + 自动会议报告

## 已读 memory 摘要(显性化抄写,防衰减)

- **GitHub remotes 区分**: push 默认 origin,不动 public;同步 public 用 `git push public main`
- **firefly 项目根**: `D:\cursor_project\projects\e-commerce_multihuman_multiagent_os\firefly`
- **当前 worktree**: `D:\cursor_project\projects\e-commerce_multihuman_multiagent_os\firefly\.claude\worktrees\zen-hamilton-bb3046`(从 origin/main 出来,fast-forward 同步)

---

## 预估关卡 + 时间

| 关卡 | 模式 | 预估 |
|---|---|---|
| ⛳ PRD 关卡 1(Phase 2) | PM 必参与 | ~30 分钟(读 PRD + 三选项审批) |
| 🌙 Phase 2.5-12 autonomous | 夜间自治 | 6-10 小时(M1 范围,GAN 引擎每阶段跑) |
| ⛳ 早晨复盘 关卡 2(Phase 12.5) | PM 必参与 | ~15 分钟(4 步清单 + 4 选项) |
| 🌙 Batch 2(M2 范围) | 第二夜跑 | 4-8 小时 |
| ⛳ Batch 2 早晨复盘 | PM 必参与 | ~15 分钟 |

---

## 下一步

→ Phase 1(需求澄清 & 反问 完成)
→ Phase 1.5(用户研究 ≈ 用户使用旅程,本项目 PM 即用户,简化)
→ Phase 2(PRD ⛳ 关卡 1,产出后交 PM 审)
