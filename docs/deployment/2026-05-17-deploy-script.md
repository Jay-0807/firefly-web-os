# 5-17 周六部署执行脚本（PM 30 分钟起床版）

> **写作时间**：2026-05-16 凌晨
> **执行时间**：明早 5-17 周六起床后
> **预计耗时**：30 分钟（最快）到 90 分钟（首次配置含申请账号）
> **目的**：把 Firefly 推到 Vercel，拿到可访问 URL，下周一给西鸣 demo

---

## 🌅 今晚战绩（PM 起床看这段就懂）

**Claude Code 在过去 4-5 小时完成的工作**：

| 类型 | 内容 | 状态 |
|---|---|---|
| 代码修复 | F1 DB 加 16 个二级索引 | ✅ commit eeef02b → merge 4208b66 |
| 代码修复 | F2 Inngest 3 函数加 retries+onFailure + UI/i18n 联动 | ✅ commit c8bc966 → merge ceaafea |
| 代码修复 | F3 30 个文件 fetch→apiFetch 迁移（净 -153 LOC） | ✅ commit fe95f29 → merge 5a7def7 |
| 代码修复 | F4 删 4 个未用重型依赖（连带 -355 transitive） | ✅ commit 284684d → merge 9d5c2df |
| 基础设施 | `.npmrc` node-linker=hoisted（让 Turbopack 在 Windows 能 build） | ✅ commit c813cee |
| 文档 | P0 plan + 70 问题路线图 + ICP-Vercel PM 手册 | ✅ commit 6754700 |
| Lockfile | F4 删依赖后的 lockfile（-1583 / +132 行） | ✅ commit 6506067 |
| 4 worktree | 物理目录已清理 | ✅ git worktree prune 完成 |

**关键发现（解释了为何今晚耗时长）**：
1. **Firefly 从未成功 build 过** —— DELIVERY.md 第 180 行已声明 "no `pnpm install/build/typecheck` ever ran on this codebase"。今晚是**史上第一次** firefly 完整 build 通过
2. **F3 agent 报告的 better-auth 错误是误判** —— 实际是 `node_modules` 半成品状态的伪错误，真问题是 pnpm 的 strict isolation + Windows directory junction + Turbopack 三方不兼容
3. **真正修复**：`.npmrc` 用 `node-linker=hoisted` 让 pnpm 像 npm 一样 flat 安装

**验证全绿**：
- ✅ typecheck: 0 errors
- ✅ lint: 0 errors / 56 warnings（与 baseline 一致）
- ✅ build: "Compiled successfully in 7.9s, 48 static pages generated"

---

## 🎯 5-17 周六上午执行流程（30 分钟版）

### 前置：开机后第一件事

打开 PowerShell，把这一行**复制粘贴**进去验证环境（昨晚装的 Node + pnpm 还在）：

```powershell
node --version; pnpm --version
```

期望看到 `v24.15.0` + `9.15.0`。看不到说明 PATH 没刷新——关闭 PowerShell 重开。

---

### Step 1: 创建 GitHub Repo（5 分钟）

**前提**：你已有 GitHub 账号（昨晚账号清单第 2.1）

1. 打开 https://github.com/new
2. Repository name 填：`firefly-private`（或你想要的，建议带 `-private` 提示是私有）
3. **必选 Private**（合同保密，不要 Public）
4. **不要** 勾"Initialize with README"等任何东西（我们已有内容要 push）
5. 点 "Create repository"
6. 复制页面上的 URL，形如：`https://github.com/jayyangstudy/firefly-private.git`

---

### Step 2: Push 集成分支到 GitHub（3 分钟）

在 PowerShell 跑（**把 `<你的URL>` 换成 Step 1 复制的 URL**）：

```powershell
$env:PATH = "C:\Users\jayya\AppData\Local\pnpm;C:\Program Files\nodejs;" + $env:PATH
cd D:\cursor_project\projects\digital_transformation_e-commerce\firefly
git remote add origin <你的URL>
git push -u origin step-d/p0-2026-05-15
```

**关键**：这里只 push 集成分支（不 push 全部 branches），保持简洁。

GitHub 可能让你登录——按提示用浏览器扫码或输 token（GitHub CLI 会引导）。

成功后浏览器打开 GitHub repo 应该看到代码。

---

### Step 3: Vercel Import Project（10 分钟）

1. 打开 https://vercel.com/new
2. 看 "Import Git Repository" 列表，找你刚 push 的 `firefly-private`
3. 点 "Import"
4. **配置页面**重要选项：
   - **Framework Preset**: Next.js（应该自动检测）
   - **Root Directory**: 点 "Edit" → 选择 **`web`** 子目录（**重要**！firefly 的 Next.js 在 web/ 里，不在根目录）
   - **Build Command**: 留空（用默认的 `next build`，会被 .npmrc 的 hoisted 模式正确处理）
   - **Install Command**: 留空（默认 `pnpm install`）
   - **Output Directory**: 留空（默认 `.next`）
   - **Production Branch**: 改成 `step-d/p0-2026-05-15`（不是 main）

### Step 4: 配置环境变量（5 分钟）

在 Vercel "Configure Project" 页面下方的 **"Environment Variables"** 区域，加 3 个**必填**：

| Name | Value（从哪里拿） |
|---|---|
| `DATABASE_URL` | Neon 控制台 → 你的 firefly-prod project → Connection Details → **Pooled connection** 字符串 |
| `BETTER_AUTH_SECRET` | 在 PowerShell 跑这条生成: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`，复制输出 |
| `BETTER_AUTH_URL` | **暂时填 https://placeholder.vercel.app** —— 部署完拿到真实 URL 后再回来改 |

**强烈推荐**也加（不加 AI 功能全部不可用）：

| Name | Value |
|---|---|
| `AI_GATEWAY_API_KEY` | Vercel AI Gateway → firefly-prod project → API Key |

**注意**：不要填 `PIXELLAB_API_KEY`（旧的 key 已 revoke + theater scripts 已不再 import 它）。

3 个环境变量都设置成 **Production**, **Preview**, **Development** 全勾。

### Step 5: 点 "Deploy"（4 分钟自动构建）

Vercel 会：
1. Clone repo
2. cd web/
3. pnpm install（读 .npmrc，hoisted 模式装包）
4. pnpm build
5. 发布到 CDN

进度条会跑 3-5 分钟。建议**别离开页面**——错误第一时间看到。

### Step 6: 部署成功 → 拿到真实 URL → 回填 BETTER_AUTH_URL（2 分钟）

部署成功后，Vercel 给你一个 URL，形如：
```
https://firefly-private-xxx.vercel.app
```

**关键修正**：
1. 复制这个 URL
2. 回到 Vercel project → Settings → Environment Variables
3. 找到 `BETTER_AUTH_URL`，改成真实 URL（不带尾部 /）
4. **触发重新部署**：Deployments → 最新一个 → "..." → Redeploy

第二次部署 1-2 分钟（依赖已 cached）。

### Step 7: 注册第一个账号验收（5 分钟）

1. 访问你的 `https://firefly-private-xxx.vercel.app/signup`
2. 用真实邮箱 + 密码注册（**第一个注册的就是组织 CEO**，重要！）
3. 跑通 5 个核心场景验证：
   - [ ] 登录注册流程
   - [ ] /organization/import 用任意文本描述组织 → 看 AI 解析
   - [ ] 激活一个 agent → 进 /my-agent 跟它对话（验证 AI Gateway 通了）
   - [ ] /dashboard 看任务流（验证 SSE 通了）
   - [ ] 改个人资料（验证 Better Auth 通了）

**全部通过** → 截图发给我，今天的核心目标达成。

**某项不通** → 截图错误 + URL + 时间发给我，我帮你诊断。

---

## 🚀 然后做什么？

### 当天剩余时间（5-17 下午/晚上）

**Hosts 配置给西鸣 CEO**（PM Handbook §5.3）：
1. 在 PowerShell 跑：
   ```powershell
   Resolve-DnsName firefly-private-xxx.vercel.app | Select-Object -First 1 IPAddress
   ```
2. 拿到一个 IP（如 76.76.21.21）
3. 把 IP + 你要给西鸣的临时域名（如 `ff-jay.cn` 如果你已经买了）配给 CEO 改 hosts

**或者**直接把 Vercel URL 发给 CEO 看也行——CEO 可能能科学上网。

### 周日 5-18

- 阿里云购买域名（如果还没买）
- 启动 ICP 备案（PM Handbook §4）

### 周一 5-19

- 转 ¥26,500 给西鸣（合同 4.2 条截止日）
- 安排首次访谈（用今晚 Claude Code 生成的访谈提纲）

---

## ⚠️ 紧急故障应对

### 部署 Build 失败

第一时间截图错误回到 Claude Code，**不要乱改**。今晚整个集成验证过了，按理 Vercel 也应该过。如果失败大概率是：
1. 环境变量没填全或填错
2. Vercel 的 Node 版本不对（应该是 20+，看 Vercel 设置 → Node Version 要选 `22.x` 或 `auto`）

### 注册账号成功但 /my-agent 跑不通 AI

99% 是 `AI_GATEWAY_API_KEY` 没填或额度用完。检查 Vercel AI Gateway 余额。

### Vercel 国内访问慢/不通

正常——Vercel CDN 国内不稳定。给西鸣演示可以：
1. 让对方科学上网
2. 或者本周末配 Cloudflare 中转（PM Handbook §5.2）

---

## 💰 今天该花的钱

| 项目 | 金额 | 何时支付 |
|---|---|---|
| Vercel Pro（如选 Pro） | $20 / ~¥140 | 配置时 |
| Neon Postgres Launch | $19 / ~¥133 | 配置时 |
| AI Gateway 充值 | $30 / ~¥210 | 测试用 |
| 西鸣首期款 | ¥26,500 | **周一 5-19 前**（合同 4.2） |

合计今天能掏出的：约 $69 ≈ ¥480 + 西鸣首期款 ¥26,500。

---

## 📞 紧急联系（如果哪步卡住）

回到这个 Claude Code 对话，告诉我**具体哪一步 + 截图错误**，我会立刻接手诊断。

**记忆里已经存了**：
- 项目背景（Firefly + 智态-西鸣首单 + r4 商业哲学）
- 已有 skills 生态（63 个，AG-01 抽取专用 skill 已注册）
- 今晚所有 commits + 验证结果

所以你不需要重复解释，直接说"5-17 上午第 X 步卡住，截图见..."就够了。

---

## ✅ 今晚 Claude Code 给你的全部交付物

按重要性排序：

1. **[firefly](../../firefly) git 集成分支 `step-d/p0-2026-05-15`** — 真正的代码改进，6 个新 commit
2. **[ICP+Vercel PM 手册](ICP-Vercel-PM-Handbook.md)** — 部署全套（不只是今晚的事，含 ICP 备案 + Cloudflare 中转）
3. **[本文档：5-17 部署脚本](2026-05-17-deploy-script.md)** — 你现在看的
4. **[P0 修复 plan](../plans/2026-05-15-p0-fix-plan.md)** — F1-F4 实施细节（已全部 merge）
5. **[70 问题 8 周路线图](../plans/2026-05-15-audit-fix-roadmap.md)** — 后续 5-22 → 7-12 的工作排期
6. **[智态-西鸣首次访谈提纲 v1](../../../咨询合同/智态-西鸣-首次访谈提纲-v1-2026-05-15.md)** — 下周访谈用
7. **AG-01 隐性知识抽取 skill** (`D:\cursor_project\skills\firefly-knowledge-extractor\`) — 访谈后整理用
8. **本机 skills 生态** 从 63 → 64 项

---

## 🌙 PM 现在可以放心睡觉

整个 P0 修复 + 文档交付 已完成。明早 30 分钟跑完 §"5-17 周六上午执行流程" 就有可访问的 Firefly URL。

晚安。
