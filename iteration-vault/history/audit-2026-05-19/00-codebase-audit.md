# Firefly 代码归档审计报告

> **日期**：2026-05-19
> **审计员**：Claude（firefly-product-update-orchestrator-skill 派生任务）
> **范围**：仓库根 + `web/` 全部业务代码 + `docs/` + `Modern_Interiors_Free_v2.2/`
> **深度**：深度（含 Next.js 16 / Drizzle / shadcn 最佳实践对比 + 重构方案 + 迁移成本）
> **PM 视角**：友好（非技术背景可读）
> **判定基线**：站在 2026-05-19 这个时间点，对"现在的代码归档"做体检，不评判功能完成度。

---

## 0. TL;DR（5 句话）

1. **代码核心层（`web/app/`、`web/drizzle/`、`web/i18n/`）很干净**，符合 Next.js 16 + Drizzle 标准约定，不要乱动。
2. **`web/lib/` 是重灾区**——14 个顶层文件 + 10 个子目录混在一层，含 4 个"单文件子目录"（`a2a/`、`hooks/`、`events/`、`stores/` 各只有 1 个文件）和 4 组命名歧义（`utils.ts` vs `utils/` 同名、`api.ts` vs `api-client.ts` 含义反直觉、`auth-*` 三剑客平铺、`skills-default*` 双胞胎）。
3. **仓库根散落 12+ 个文档**（PRD/DELIVERY/DESIGN/architecture-current/architecture-vision/SAVED_REPOS/架构图/step-d-tasks/step-d-tasks-2 ...），与已存在的 `docs/` 子目录形成**双轨制**——这是 PM 直觉感到"乱"的最大来源。
4. **Theater 子模块**散落 5 个目录是 Next.js App Router 的官方约定（type-first），不是真乱——但 PM 看到"6 个地方都有 theater"会以为是问题。
5. **根因诊断**：不是"没规划"，是"演进太快、归档跟不上"——M0-M3 一夜爆发 76 个文件、紧接着 theater 子模块加入、再到 overnight-loop 批量修代码债，每一波都没回头整理目录。

**4 个推荐动作（按收益/成本排序）**：

| 动作 | 成本 | 收益 | 风险 | 推荐度 |
|---|---|---|---|---|
| **A. 仓库根整理**：散落 .md 入 `docs/`、`.batch-2-all-done` 进 .gitignore、第三方资源入 `web/public/` | 30 分钟 | 高 | 低（纯文件移动） | 强烈推荐 |
| **B. `web/lib/` 重构**：解决 utils 重名 + api.ts 改名 + 单文件子目录清理 + auth/skills 子目录化 | 1-2 小时 + 回归 | 高 | 中（要改 import path） | 推荐 |
| **C. Theater 独立成 feature** | 3-4 小时 | 中（争议） | 中-高 | 不推荐 |
| **D. 项目全局重命名**（旧代号 `OrgNeuralMesh` → 新代号 `E-Commerce-MultiHuman-MultiAgent-OS` + 目标客户改写为电商 + 中文文件名英化） | 2-3 小时 | 高 | 中 | **推荐做**（PM 2026-05-19 已决定新代号 + 新定位） |

---

## 1. 项目本质（先校准认知）

读完所有顶层文档 + package.json + 8 大业务路由后，可以把这个项目的本质浓缩成 5 行：

| 维度 | 内容（应然 — PM 2026-05-19 决定） |
|---|---|
| **品牌名** | Firefly（萤火虫） |
| **内部代号** | `E-Commerce-MultiHuman-MultiAgent-OS` |
| **NPM 包名** | `e-commerce-multihuman-multiagent-os`（NPM 规范要求全小写） |
| **一句话定位** | 给每个员工配一个专属 AI Agent，Agent 之间通过 Google A2A v1.2 横向协作，每个跨人决策都有 HITL 闭环 |
| **目标客户** | 20–200 人 头部外贸和国内电商公司，组织协同 AI 转型 |

> ⚠️ **应然 vs 实然 差距**（2026-05-19 verify）：
> - 当前 [web/package.json:2](web/package.json) 实际值仍是旧值 `"name": "org-neural-mesh"`
> - 当前 [README.md:9](README.md) 实际值仍是旧代号 `OrgNeuralMesh`
> - 当前 [docs/plans/](docs/plans) 21 个规划文档全部用 `org-neural-mesh` / `OrgNeuralMesh` 命名
> - 当前 [DELIVERY.md](DELIVERY.md) / [DESIGN.md](DESIGN.md) / [web/README.md](web/README.md) 等均沿用旧代号
> - 当前代码注释、commit message、变量名（部分）也使用旧代号
>
> **PM 决定的新代号 / 包名 / 定位与代码当前真实状态不一致**，需要在重构方案 D-2 中统一执行"全局重命名"动作（详见 §7 方案 D）。
> 老版定位"AI-native 公司（软件/咨询/媒体/研究）"是项目早期定位，已被 PM 在 2026-05-19 调整为"外贸 + 国内电商"垂直行业。

**技术栈快照**：
- 前端：Next.js 16 + React 19 + Tailwind v4 + shadcn/ui（12 个 ui 组件）
- 图引擎：`@xyflow/react` v12（组织树 / SOP DAG）
- AI：Vercel AI SDK v6 + AI Gateway 多 provider 路由
- 数据库：Postgres 17 (Neon) + Drizzle ORM + pgvector
- 认证：Better Auth（含 GitHub / Google OAuth）
- 工作流：Inngest（task-review / theater-meeting / theater-overload）
- Demo 子模块：**Firefly Theater**（Phaser 4 像素办公室）

**8 大核心业务模块**（一一对应 `web/app/(app)/` 下 8 个路由）：

| 业务 | 路由 | 作用 |
|---|---|---|
| 我的 Agent | `/my-agent` | 与自己 agent 对话 + 与同事 agent 只读对话 |
| 仪表盘 | `/dashboard` | 全公司任务流 + KPI |
| 组织架构 | `/organization` | 可视化组织树（@xyflow/react） |
| 工作流 | `/workflows` | DAG SOP 编辑器 |
| A2A 消息 | `/messages` | 跨员工 agent 通信中心 + HITL 双向审批 |
| 技能 | `/skills` | 公司级技能库 + Override 链 + 版本回滚 |
| 知识库 | `/knowledge` | 三层命名空间 + RAG + 嵌入向量 |
| 设置 | `/settings` | 账户 / 组织 / 成员 / 部门 / 项目 |

外加 1 个 Demo 子模块：`/theater`（独立 Phaser 像素办公室，跑 multi-agent 会议演示）。

**这个项目目前处于什么阶段**（从代码痕迹推断）：
- 2026-04-24 第一波代码诞生（76 文件，M0-M3 完成）
- 2026-04-25 Theater 子模块加入（Phaser）
- 2026-04-27 启动 audit-staging（开始审计自己）
- 2026-04-28 把 `架构图.md` 拆成 `architecture-current.md`（实际） + `architecture-vision.md`（目标），承认"实际偏离目标"
- 2026-04-27~05-15 跑 overnight loop 批量修代码债（step-d-tasks-1 / -2）
- 2026-05-15 写 audit-fix-roadmap
- 2026-05-17 写 deploy-script
- 2026-05-19（**现在**）：处于"audit fix 后期，需要整理归档"——这正是 PM 直觉感受到的"乱"的源头。

---

## 2. 仓库根目录 — 详解 + 评分

**总评：D（明显混乱）**

仓库根（`firefly/`）目前的内容：

```
firefly/
├── .claude/                          [OK]  Claude 配置
├── .git/                             [OK]  git 内部
├── docs/                             [OK]  文档归档主目录（已存在）
├── Modern_Interiors_Free_v2.2/       [BAD] 第三方资源不该在仓库根
├── web/                              [OK]  Next.js 应用根
├── .batch-2-all-done                 [BAD] 工具临时产物不该进版本控制
├── .gitignore                        [OK]
├── architecture-current.md           [WARN] 应归 docs/architecture/
├── architecture-vision.md            [WARN] 应归 docs/architecture/
├── DELIVERY.md                       [WARN] 应归 docs/delivery/
├── DESIGN.md                         [WARN] 应归 docs/design/
├── PRD.md                            [WARN] 应归 docs/product/
├── PRD.pdf                           [WARN] PRD 的 PDF 副本——应归 docs/product/ 或 .gitignore
├── README.md                         [OK]  项目门面，必须在根
├── SAVED_REPOS.md                    [WARN] 应归 docs/references/
├── step-d-tasks.md                   [WARN] 临时任务清单，应归 docs/sessions/ 或 .archive/
├── step-d-tasks-2.md                 [WARN] 同上
└── 架构图.md                          [WARN] 中文名 + 应归 docs/architecture/
```

### 逐项详解

**`README.md`** — [评分：A]
- 内容：项目门面（一句话定义 + 8 大页面 + 5 个 Demo Story + 架构图 + 技术栈 + 本地运行指南）
- 评估：内容质量极高，是整个仓库最高质量的文档之一。位置正确（仓库根，GitHub 默认入口）。不要动。

**`PRD.md` / `PRD.pdf`** — [评分：C]
- 内容：650+ 行的完整产品需求文档（v0.1，2026-04-24）
- 问题：
  1. 产品文档不该放在仓库根（顶层应该只有项目门面）
  2. `PRD.pdf` 是 .md 的 PDF 副本——如果 PDF 是"快照分发版"应该有版本号（PRD-v0.1.pdf）；如果是工具自动生成的可以 .gitignore
- **应归位**：`docs/product/PRD.md`

**`DELIVERY.md`** — [评分：C]
- 内容：2026-04-24 那一波 M0-M3 的"交付报告"（76 个文件清单 + 流水线状态）
- 问题：这是**特定时间点的快照**，但文件名没带日期，将来再做一次交付就要覆盖了
- **应归位**：`docs/delivery/2026-04-24-m0-m3-delivery.md`

**`DESIGN.md`** — [评分：C]
- 内容：Design System（Tailwind tokens + Claude 配色 + 字体 + 图标库规则）
- 问题：本应是设计系统的"单一真值源"，但实际是从 `docs/plans/2026-04-24-org-neural-mesh-ui.md §2` 派生出来的二级文档（[DESIGN.md:3](DESIGN.md)）
- **应归位**：`docs/design/design-system.md`，或直接合并回 ui.md 避免双重维护

**`architecture-current.md` / `architecture-vision.md` / `架构图.md`** — [评分：D]
- 内容：三个互相引用的架构文档
  - `架构图.md`（中文名）— 入口，告诉读者"先看 current 再看 vision"
  - `architecture-current.md` — 当前实际架构
  - `architecture-vision.md` — 原始目标架构
  - 三者都引用 `docs/audit-staging-2026-04-27/architecture.md` 做"差距分析"
- 问题：
  1. **三个文档全部散落在仓库根**，但实际应该在 `docs/architecture/`
  2. **中文文件名**（`架构图.md`）与英文文件名混杂——开发协作中容易出错（终端补全、git diff 显示、CI 路径）
  3. `架构图.md` 实际只是"入口"，它应该改名 `README.md`（如果放进 `docs/architecture/`）
- **应归位**：
  - `docs/architecture/README.md`（原 `架构图.md`，作为目录入口）
  - `docs/architecture/current.md`
  - `docs/architecture/vision.md`
  - 互相引用的 link 一并更新

**`SAVED_REPOS.md`** — [评分：C]
- 内容：3 个参考仓库的描述（Agent Town / Star Office UI / Microverse）
- 问题：文件名全大写（SCREAMING_SNAKE_CASE），与 Linux/macOS 项目约定不符（README.md 这种"门面文件"才大写）
- **应归位**：`docs/references/repos.md` 或 `docs/references/saved-repos.md`

**`step-d-tasks.md` / `step-d-tasks-2.md`** — [评分：C]
- 内容：overnight loop 批量改代码债的任务清单（`step-d/overnight-batch-1` / `step-d/overnight-batch-2` 分支）
- 问题：
  1. 是**特定 session 的临时工作日志**，不是长期文档
  2. 文件名里"step-d"完全是上下文缺失的标识符——半年后没人知道 step-d 是什么
  3. `step-d-tasks.md` 里写的工作目录是 `D:\cursor_project\digital_transformation_e-commerce\firefly\web`，**与实际路径 `D:\cursor_project\projects\e-commerce_multihuman_multiagent_os\firefly\web` 已经不一致**（[step-d-tasks.md:6](step-d-tasks.md)）——证明这两个文件已经过期
- **应归位**：`docs/sessions/2026-04-27-step-d-batch-1.md` + `docs/sessions/2026-04-28-step-d-batch-2.md`，并在文件头加 `> 已完成，保留作为历史归档` 标记

**`.batch-2-all-done`** — [评分：F]
- 内容：未读，但根据命名是 overnight loop 工具产生的"批次完成"标记
- 问题：**这种工具临时产物绝对不该进版本控制**
- **应归位**：删除 + 加进 `.gitignore`（pattern 例：`.batch-*-all-done`）

**`docs/` 目录已存在** — [评分：B+]
- 内容：6 个分类子目录（plans / deployment / critique / pipeline / pitch / audit-staging-2026-04-27）+ 5 个散落顶层文件
- 评估：分类结构清晰（按文档**类型**而不是按时间），是仓库里**最好的归档实践**之一。但与仓库根的 7+ 个散落 .md **形成双轨制**——这才是真问题。
- 详见第 4 节。

**`Modern_Interiors_Free_v2.2/`** — [评分：F]
- 内容：第三方像素风资源包（Modern tiles_Free / Characters_free / Interiors_free / Old / LICENSE.txt / READ ME.txt / free_overview.png）
- 来源：从内部结构看是 itch.io 等设计资源站下载的免费 tileset（资源包名"Modern_Interiors_Free_v2.2"是上游命名）
- 用途：Phaser theater 子模块的美术资源
- 问题：
  1. 第三方资源/资产**绝不应该放在仓库根**——它和源代码不是一类东西
  2. 资源包内还有 `Old/` 子目录（多版本素材），如果不用应清理
  3. 文件名含空格（`Modern tiles_Free` / `READ ME.txt`）— 上游就这样，但在 Windows/PowerShell 操作时会变成持续摩擦点
- **应归位**：
  - 选项 A：移到 `web/public/assets/theater/`（如果要被前端直接 fetch）
  - 选项 B：移到 `assets/theater-tileset/`（如果只是被 `scripts/theater/build-character-sheets.mjs` 加工后输出到 public）— **推荐**，因为根据 `web/scripts/theater/build-character-sheets.mjs`（[web/scripts/theater](web/scripts/theater)）这是构建期使用的素材，不是运行期资产
  - 同时把 `Old/` 删了或单独存档

---

## 3. `web/` Next.js 应用根

**总评：B+（结构基本符合 Next.js 16 + Drizzle 约定，局部有问题）**

### 3.1 `web/` 顶层文件

```
web/
├── .next/                    [OK]  构建产物（已 .gitignore）
├── app/                      [OK]  Next.js App Router（详见 3.2）
├── components/               [OK]  组件（详见 3.3）
├── drizzle/                  [OK]  数据库迁移（详见 3.5）
├── i18n/                     [OK]  next-intl 配置
├── lib/                      [WARN] 业务逻辑（详见 3.4，有问题）
├── node_modules/             [OK]
├── public/                   [OK]  静态资源
├── scripts/                  [OK]  CLI 脚本（详见 3.6）
├── .env / .env.example       [OK]
├── .gitignore                [OK]
├── .npmrc                    [OK]
├── components.json           [OK]  shadcn/ui config
├── drizzle.config.ts         [OK]
├── eslint.config.mjs         [OK]
├── next-env.d.ts             [OK]  Next.js 自动生成
├── next.config.ts            [OK]
├── package.json              [OK]
├── pnpm-lock.yaml            [OK]
├── postcss.config.mjs        [OK]
├── proxy.ts                  [?]   见下文，需澄清是否 Next.js 16 约定
├── README.md                 [OK]
├── tsconfig.json             [OK]
└── tsconfig.tsbuildinfo      [WARN] 构建缓存通常应 .gitignore
```

**关于 `web/proxy.ts`**（[web/proxy.ts:1-54](web/proxy.ts)）：

读完文件后判定——**这是 Next.js Middleware 的实现**（cookie check + redirect to /login）。Next.js 16 引入了把 `middleware.ts` 重命名为 `proxy.ts` 的约定（支持 Node.js runtime 不限于 Edge）。如果是 Next.js 16 官方约定，这个文件名是**对的**。

**待 PM/工程验证**：
- 跑 `grep "proxy" web/node_modules/next/dist` 查 Next.js 16 是否真的 ship 了 `proxy.ts` 约定
- 或者直接看 [next.config.ts](web/next.config.ts) 是否有 middleware 显式配置
- 如果 Next.js 16 不支持 `proxy.ts`，那需要改回 `middleware.ts`，否则它根本没生效（守门函数没运行 = 任何人都能访问受保护页面）

**`tsconfig.tsbuildinfo`**：TypeScript 增量编译缓存，通常应 .gitignore（[tsconfig.json](web/tsconfig.json) 的 `incremental: true` 会生成它）。

### 3.2 `web/app/` — Next.js App Router

**总评：A（项目最干净的部分）**

```
web/app/
├── (app)/                    [OK] Route Group：8 个核心页面共享 layout
│   ├── dashboard/
│   ├── knowledge/
│   ├── messages/
│   ├── my-agent/
│   ├── organization/
│   ├── settings/
│   ├── skills/
│   ├── workflows/
│   └── layout.tsx
├── .well-known/              [OK] A2A agent-card.json 标准端点
├── actions/                  [WARN] Server actions（详见下文）
│   └── locale.ts
├── api/                      [OK] 16 个 REST endpoint
│   ├── a2a/
│   ├── agents/
│   ├── auth/
│   ├── dashboard/
│   ├── departments/
│   ├── employees/
│   ├── events/
│   ├── inngest/
│   ├── knowledge/
│   ├── org/
│   ├── projects/
│   ├── skills/
│   ├── sops/
│   ├── tasks/
│   ├── theater/
│   └── users/
├── login/                    [OK] 独立登录页（不在 (app) layout）
├── signup/                   [OK] 独立注册页
├── theater/                  [OK] Phaser 子模块入口
├── theater-demo/             [OK] 独立 demo 页
├── error.tsx                 [OK] 全局错误边界
├── global-error.tsx          [OK] 全局 error 全局（覆盖 layout）
├── globals.css               [OK] 全局样式
├── layout.tsx                [OK] 根 layout
├── not-found.tsx             [OK] 404 页
└── page.tsx                  [OK] Landing 首页
```

**评估**：
- `(app)/` Route Group 把 8 个需要登录的页面归到一组，共享侧边栏 layout——**这是 Next.js 15+ 的最佳实践**。
- `/login`、`/signup`、`/theater-demo` 不在 `(app)` 内，因为这几个页面不需要侧边栏——**职责分离正确**。
- `app/api/` 16 个 endpoint 按业务名分文件夹——**约定清晰**。
- `app/actions/` 只有一个 `locale.ts`——Server Actions 是 Next.js 14+ 推荐的"表单提交"方式（替代 API route），目前用得很少。**这是个"开了头但没推广"的实践点**，不算问题。

**唯一可议**：
- **`theater/` + `theater-demo/` 两个 demo 路由**：[web/app/theater/](web/app/theater)（生产 demo） vs [web/app/theater-demo/](web/app/theater-demo)（旧 demo？）。从 `proxy.ts` 里 `publicRoutes` 把 `/theater-demo` 列为公开（[web/proxy.ts:7](web/proxy.ts)）来看，theater-demo 是无需登录的访客版，theater 是登录后的完整版。**职责合理，但命名可以更清晰**（`theater/` → `theater/full`, `theater-demo/` → `theater/public` 或者用 route group `(theater)/` 包起来）。

### 3.3 `web/components/`

**总评：B+（基本干净，有 1 个分层问题）**

```
web/components/
├── dashboard/        [OK] 业务组件
├── knowledge/        [OK] 业务组件
├── layout/           [OK] 2 个：app-shell.tsx, notification-bridge.tsx
├── messages/         [OK] 业务组件
├── my-agent/         [OK] 业务组件
├── organization/     [OK] 业务组件
├── settings/         [OK] 业务组件
├── shared/           [OK] 6 个跨页面共享件（agent-avatar/deadlock-watcher/...）
├── skills/           [OK] 业务组件
├── tasks/            [OK] 业务组件
├── theater/          [OK] 11 个 Phaser-related .tsx + scene/
├── ui/               [OK] 12 个 shadcn/ui 标准组件（avatar/badge/button/...）
└── workflows/        [OK] 业务组件
```

**评估**：
- `ui/` 是 shadcn/ui 标准约定（components.json 配置 `aliases.ui: '@/components/ui'`）—— [OK]
- `shared/` 6 个跨页面共享件——命名清晰
- `layout/` 2 个布局件——分层合理
- 业务组件按 8 大模块平铺——与 `app/(app)/` 一一对应，**镜像约定正确**

**唯一可议**：
- **没有 `features/` vs `ui/` 分层**：现在 12 个目录全平铺。如果项目增长到 50+ 个业务模块，这种平铺会膨胀。但 **20 万行内规模，这种平铺反而最易懂**——不要预先优化。
- **`tasks/` 在 components/ 但 app/(app)/ 没对应路由**：tasks 应该是 my-agent / dashboard / messages 共用的横切组件。这个组件目录的存在说明 tasks 是"跨页面 widget"——也算 shared，建议合并到 `shared/tasks/` 或保持现状（如果文件数量 ≥ 5 个）。

### 3.4 `web/lib/` — 逻辑层（重灾区）

**总评：C（明显问题，建议重构）**

```
web/lib/
├── a2a/                          [BAD]  单文件子目录（只有 deadlock.ts）
│   └── deadlock.ts
├── ai/                           [OK]   13 个 AI 相关文件
├── db/                           [OK]   schema/ 拆 10 文件
├── events/                       [BAD]  单文件子目录（只有 bus.ts）
│   └── bus.ts
├── hooks/                        [BAD]  单文件子目录（只有 use-event-stream.ts）
│   └── use-event-stream.ts
├── inngest/                      [OK]   functions/ + client.ts
├── sop/                          [OK]   3 个文件
├── stores/                       [BAD]  单文件子目录（只有 org-draft-store.ts）
│   └── org-draft-store.ts
├── theater/                      [OK]   5 个 Phaser-related .ts
├── utils/                        [BAD]  与顶层 utils.ts 同名！
│   ├── draft-password.ts
│   ├── image.ts
│   └── password.ts
├── api-client.ts                 [WARN] 命名歧义（其实是 client side fetch wrapper）
├── api.ts                        [WARN] 命名歧义（其实是 server side response helper）
├── audit.ts                      [OK]
├── auth-client.ts                [WARN] 应归 auth/
├── auth-provisioning.ts          [WARN] 应归 auth/
├── auth.ts                       [WARN] 应归 auth/
├── env.ts                        [OK]
├── errors.ts                     [OK]
├── rbac.ts                       [OK]
├── session.ts                    [OK]
├── shiki.ts                      [OK]   代码高亮配置
├── skills-default-data.ts        [WARN] 应归 skills/
├── skills-default.ts             [WARN] 应归 skills/
└── utils.ts                      [BAD]  与 utils/ 同名！
```

**4 大问题**：

#### 问题 1：`utils.ts` 与 `utils/` 同名 [严重]

```
web/lib/
├── utils.ts        ← cn() / formatNumber() / formatRelativeTime()
└── utils/
    ├── draft-password.ts
    ├── image.ts
    └── password.ts
```

- 在大小写敏感的文件系统（Linux/macOS）这两个能共存（`utils.ts` 是文件、`utils/` 是目录）。
- 在 **Windows 的某些场景**（如 `.zip`/`.tar` 打包再解开）会被视为冲突。
- 更严重的是**心智负担**：import 语句 `import { cn } from '@/lib/utils'` 到底解析到 `utils.ts` 还是 `utils/index.ts`？依赖 TypeScript / bundler 的 module resolution，**新人 100% 会困惑**。

**实际验证**：项目里 `import { cn } from '@/lib/utils'` 会被 TypeScript module resolution 优先匹配到 `utils.ts`（因为 `utils.ts` 比 `utils/index.ts` 解析优先级高，且 `utils/` 下没有 `index.ts`）。所以现状是**勉强能跑**，但反模式。

**修复方案**：
- 方案 A（推荐，最简单）：把 `utils/` 改名 `utils-private/` 或 `internal-utils/`——但奇怪
- 方案 B（推荐）：把 `utils.ts` 的内容拆进 `utils/` 下（`utils/cn.ts` + `utils/format.ts`），删 `utils.ts`，加 `utils/index.ts` 做 re-export
- 方案 C：把 `utils/` 的 3 个文件提升到 `lib/` 根（`lib/draft-password.ts` / `lib/image.ts` / `lib/password.ts`），删 `utils/`——但 `password.ts` / `draft-password.ts` 都是 password 相关，可以合并

#### 问题 2：`api.ts` vs `api-client.ts` 含义反直觉 [中]

实际读了文件后：
- **`lib/api.ts`** 是**服务端**用的 API 响应辅助（status code 表、`apiError` / `apiOk` shape）— [web/lib/api.ts:1-40](web/lib/api.ts)
- **`lib/api-client.ts`** 是**客户端**用的 fetch wrapper（`apiFetch` + `ApiClientError`）— [web/lib/api-client.ts:1-40](web/lib/api-client.ts)

直觉上 `api.ts` 应该是"对 API 的客户端"才对（因为 client 是 server 的反义）。现在的命名让 server-side 拿了"主名"，client-side 被加了 `-client` 后缀。

**问题严重性**：中。20 个组件 import `from '@/lib/api'` 还是 `from '@/lib/api-client'`，开发者需要每次查文件。

**修复方案**：
- 重命名 `api.ts` → `api-server.ts`（与 `api-client.ts` 配对）
- 或者建子目录 `lib/api/` → `lib/api/server.ts` + `lib/api/client.ts` + `lib/api/index.ts`

`api-client.ts` 的 doc 里也已经承认这是"还没在 30 个 call site 推广的新工具"（[web/lib/api-client.ts:23-26](web/lib/api-client.ts)），所以现在改名是好时机。

#### 问题 3：`auth-*` 三剑客平铺 [中]

```
web/lib/
├── auth.ts             ← server-only, Better Auth 主配置
├── auth-client.ts      ← client side, useSession / signIn / signOut
└── auth-provisioning.ts ← server-only, 批量为 employee 创建 Better Auth user
```

三个文件都是 auth 相关，但散在 `lib/` 根。**应该归一个子目录**。

**修复方案**：
- 建 `lib/auth/`：
  - `lib/auth/server.ts`（原 `lib/auth.ts`）
  - `lib/auth/client.ts`（原 `lib/auth-client.ts`）
  - `lib/auth/provisioning.ts`（原 `lib/auth-provisioning.ts`）
- 影响：所有 `import { auth } from '@/lib/auth'` → `@/lib/auth/server`，可以加 `lib/auth/index.ts` 做 re-export 减少改动

#### 问题 4：`skills-default*` 双胞胎 [低]

```
web/lib/
├── skills-default-data.ts    ← 纯数据导出（无 server-only 守卫）
└── skills-default.ts          ← server-only wrapper（DB 操作）
```

读 [web/lib/skills-default.ts:1-30](web/lib/skills-default.ts) 后明白动机——拆数据是为了让 verify scripts 也能读（不能引 server-only）。**动机合理**，但命名让人困惑（"default-data" vs "default" 谁是谁的子集？）。

**修复方案**：
- 建 `lib/skills/`：
  - `lib/skills/data.ts`（原 `skills-default-data.ts`）
  - `lib/skills/server.ts`（原 `skills-default.ts`）
- 命名职责清晰：`data` = 静态数据，`server` = server-only 操作

#### 问题 5：单文件子目录（4 个）[中]

```
web/lib/
├── a2a/        ← 只 1 个文件
│   └── deadlock.ts
├── hooks/      ← 只 1 个文件
│   └── use-event-stream.ts
├── events/     ← 只 1 个文件
│   └── bus.ts
└── stores/     ← 只 1 个文件
    └── org-draft-store.ts
```

**问题**：单文件子目录是"预留扩展"的典型味道——开发者建目录时想"将来会加更多 a2a 文件 / hooks 文件"，但**实际上没加**。Karpathy 第 2 原则（**Simplicity First**）反对这种"为将来准备的目录"。

**修复方案**（每个一种）：
- `a2a/deadlock.ts` → `lib/a2a-deadlock.ts`（或如果做 A2A 协议扩展，保留 `a2a/` 但加文件）
- `hooks/use-event-stream.ts` → 应该在 `components/` 而不是 `lib/`（hooks 是 React 概念，给组件用），考虑移到 `components/shared/use-event-stream.ts` 或 `lib/hooks-event-stream.ts`
- `events/bus.ts` → `lib/event-bus.ts`
- `stores/org-draft-store.ts` → `lib/store-org-draft.ts`

**注意**：如果未来 1-2 周内确认会加更多 hooks / stores / events，可以保留目录"等长大"。但 4 个目录全都 1 个文件，说明**这 4 个判断都失误了**，应该回收。

### 3.5 `web/drizzle/` — 数据库迁移

**总评：A（极干净）**

```
web/drizzle/
├── 0000_lucky_toad.sql
├── 0001_awesome_maria_hill.sql
├── 0002_majestic_stone_men.sql
├── 0003_boring_hemingway.sql
├── 0004_vengeful_xorn.sql
├── 0005_add_business_indexes.sql
├── 0005_add_business_indexes.runbook.md   ← 业务索引迁移的运维说明
└── meta/                                   ← drizzle 自动生成的 metadata
```

**评估**：
- `0000-0004` 是 drizzle-kit 自动生成的 sql（含 drizzle 自动起的随机名）— 约定
- `0005_add_business_indexes.sql` + `.runbook.md` 配对——**这是项目里最好的 DBA 实践**：每个有运维风险的迁移配一份 runbook（[web/drizzle/0005_add_business_indexes.runbook.md](web/drizzle/0005_add_business_indexes.runbook.md)）
- `meta/` 是 drizzle-kit 内部状态，不要动

**对比 Drizzle 官方推荐**：完全符合。

### 3.6 `web/lib/db/schema/` — Schema 拆分

**总评：A**

```
web/lib/db/schema/
├── a2a.ts              ← A2A 消息表
├── agent.ts            ← Agent 表
├── audit.ts            ← 审计日志表
├── auth.ts             ← Better Auth 4 张表
├── index.ts            ← 聚合 re-export
├── knowledge.ts        ← knowledge_documents 表
├── org.ts              ← organizations / departments / projects 表
├── task.ts             ← tasks 表
├── theater.ts          ← theater 子模块的表
└── workflow.ts         ← sops 表
```

**评估**：按业务域拆 schema 文件——**Drizzle 推荐做法**。`index.ts` 做聚合 re-export 让 import 简洁。完美。

### 3.7 `web/scripts/`

**总评：B+**

```
web/scripts/
├── theater/                        ← 资产生成流水线（12 个文件）
├── migrate.ts                      [OK]
├── seed.ts                         [OK]
├── setup.ts                        [OK]
├── verify-agent-mesh.ts            [WARN] 应归 verify/
├── verify-handoff.ts               [WARN] 同上
├── verify-prompt-init.ts           [WARN] 同上
├── verify-skill-init.ts            [WARN] 同上
├── verify-sop-generation.ts        [WARN] 同上
└── verify-sop-meeting-persist.ts   [WARN] 同上
```

**评估**：
- `migrate.ts` / `seed.ts` / `setup.ts` 是部署初始化脚本——约定标准
- 6 个 `verify-*.ts` 是验证脚本（手动跑或 CI 跑），平铺还能接受，但**建议归到 `scripts/verify/`** 让分类清晰

`web/scripts/theater/` 详情：
```
├── asset-registry.json
├── auto-queue-diag-anims.mjs
├── build-character-sheets.mjs
├── character-registry.json
├── clip-room-bgs.mjs
├── config.json
├── detect-floor-diamonds.mjs
├── download-assets.mjs
├── floor-diamonds.json
├── production-list.md
├── prompts.ts
└── wave3-4-generate-scenes.mjs
```
这是 Theater 像素办公室美术资产的**生成流水线**——从 PixelLab API 下载素材、切图、组装 character sheet、检测地砖位置。`.mjs` 是 Node ES module 脚本，`.json` 是配置/注册表，`production-list.md` 是生产清单。**自成体系，分类合理**。

### 3.8 `web/i18n/`

**总评：A**

```
web/i18n/
├── messages/           ← 翻译 JSON
├── config.ts
└── request.ts
```

`next-intl` 标准结构。已被 `next.config.ts` 的 `createNextIntlPlugin('./i18n/request.ts')` 引用（[web/next.config.ts:4](web/next.config.ts)）。完美。

### 3.9 `web/public/` 略——前端默认资源目录，未深入勘察

---

## 4. `docs/` — 已存在的归档目录

**总评：B（结构清晰但与仓库根散落 md 双轨）**

```
docs/
├── audit-staging-2026-04-27/    [OK]  5 个 audit 文件
│   ├── architecture.md
│   ├── code-debt.md
│   ├── performance.md
│   ├── security.md
│   └── ux-product.md
├── critique/                    [OK]  8 个按页面名 critique（与 components/ 镜像）
│   ├── dashboard.md
│   ├── knowledge.md
│   ├── messages.md
│   ├── my-agent.md
│   ├── organization.md
│   ├── settings.md
│   ├── skills.md
│   └── workflows.md
├── deployment/                  [OK]  2 个
│   ├── 2026-05-17-deploy-script.md
│   └── ICP-Vercel-PM-Handbook.md
├── pipeline/                    [OK]  5 个 yaml + 2 个 md
│   ├── config.yaml
│   ├── env-capabilities.yaml
│   ├── global-review.md
│   ├── resume-plan.md
│   ├── state-org-neural-mesh.yaml
│   └── state.yaml
├── pitch/                       [OK]  1 个
│   └── 2026-04-25-investor-pitch.md
├── plans/                       [OK]  21 个详细规划文档（YYYY-MM-DD 前缀）
│   ├── 2026-04-24-org-neural-mesh-{api,design,ideation,index,oss-scan,plan,rules,ui,v02-ideation,verification}.md
│   ├── 2026-04-25-firefly-theater-{api,design,ideation,index,iter-v3-plan,oss-scan,plan,rules,ui}.md
│   └── 2026-05-15-{audit-fix-roadmap,p0-fix-plan}.md
├── adversarial-review-batch-2.md  [WARN] 应归子目录
├── audit-2026-04-27.md            [WARN] 应归 audit-staging-2026-04-27/ 或它的姊妹
├── polish-plan.md                 [WARN] 应归 plans/ 或新建 polish/
├── theater-demo-screenshot.png    [WARN] 应归 pitch/ 或 assets/
└── verification-report-batch-2.md [WARN] 应归 audit-staging-/ 同期或新建 verify/
```

**评估**：
- **`plans/` 的 YYYY-MM-DD 前缀命名是项目里最好的归档惯例**——所有大块设计文档都按这个命名，时间线清晰
- **`critique/` 按页面名镜像 `components/` 8 大模块**——查找方便
- **`audit-staging-2026-04-27/` 按"事件日期"建子目录**——也是好实践
- 但 **docs/ 根的 5 个散落文件**（adversarial-review-batch-2 / audit-2026-04-27 / polish-plan / theater-demo-screenshot / verification-report-batch-2）破坏了一致性

**关键问题**：仓库根的 PRD/DELIVERY/DESIGN/architecture-current/architecture-vision/SAVED_REPOS/架构图 **不在 `docs/` 内**，但 `docs/` 已经是文档归档主目录。**这就是 PM 直觉感到"乱"的最大来源——双轨制**：
- 顶层散落（旧）vs `docs/`（新）
- 没人清理过去的散落

---

## 5. 跨目录主题分析

### 5.1 Theater 子模块跨 5 个父目录散落

| 路径 | 角色 |
|---|---|
| `web/app/theater/` | Phaser 主入口 layout + page + 自定义 css |
| `web/app/theater-demo/` | 无需登录的 public demo 入口 |
| `web/app/api/theater/` | Theater API endpoint |
| `web/components/theater/` | 11 个 .tsx + `scene/` 子目录（PhaserGame / OfficeScene / DialogueBox / MeetingReport / TaskPanel / Shell / ConversationPanel / ...） |
| `web/lib/theater/` | 5 个 .ts（bus / meeting-runner / report-schema / sse-client / store） |
| `web/scripts/theater/` | 12 个 .mjs/.json 美术资产流水线 |

**这看起来很乱，但实际上是 Next.js App Router 的官方约定**：
- App Router 强制 `app/` 必须在 `web/app/`（不能改）
- Type-first 分层（components/lib/scripts 各管一类）是 Next.js 官方推荐
- 每个 type 内部按 feature 子目录（`components/theater/`）

**社区争议**：
- **Type-first**（现状）：导航深 + feature 散落，但符合 Next.js 默认约定
- **Feature-first**（如 `web/features/theater/{components,lib,scripts}`）：feature 聚拢，但 `app/` 必须在 `web/app/`，所以 routes 还是要散

**结论**：Theater 散落是**约定带来的"看起来乱"**，不是真乱。但可以做一个改进：
- 在 `web/features/theater/README.md` 写一份"Theater 全景导航"，列出散落在 5 个地方的所有文件清单——让 PM 和新人能一处看全。
- 不要做物理目录搬迁（成本高、收益低）。

### 5.2 命名混乱热力图

| 命名 | 实际含义 | 困惑度 | 建议 |
|---|---|---|---|
| `lib/utils.ts` + `lib/utils/` | 一个是文件（cn + format helpers），一个是目录（password / image） | 极高 | 合并到 `utils/`（删 utils.ts，内容拆进 utils/cn.ts + utils/format.ts） |
| `lib/api.ts` | **服务端**响应辅助 | 高 | 改名 `api-server.ts` 或归 `api/server.ts` |
| `lib/api-client.ts` | 客户端 fetch wrapper | 中 | 改名 `api/client.ts` 配对 |
| `lib/skills-default.ts` | server wrapper | 中 | 归 `skills/server.ts` |
| `lib/skills-default-data.ts` | 纯数据 | 中 | 归 `skills/data.ts` |
| `lib/auth.ts` | Better Auth 主配置 | 低-中 | 归 `auth/server.ts` |
| `lib/auth-client.ts` | Better Auth client | 低-中 | 归 `auth/client.ts` |
| `lib/auth-provisioning.ts` | 批量建 user | 低-中 | 归 `auth/provisioning.ts` |
| `org-neural-mesh`（包名） vs `Firefly`（UI 名） vs `OrgNeuralMesh`（代号） | 一物三名 | 高 | 已是 PM 决定，但需在 README/package.json 显式告知，避免新人误以为是两个项目 |
| `架构图.md`（中文文件名） | 架构入口 | 中 | 改名 `docs/architecture/README.md` |
| `SAVED_REPOS.md`（全大写） | 参考仓库列表 | 低 | 改 `docs/references/repos.md` |
| `theater/` vs `theater-demo/`（app/ 内） | full vs public 版本 | 低 | 可改 `(theater)/full` + `(theater)/public`，或保持现状加注释 |

---

## 6. 根因诊断

不是"没规划"，是"演进太快归档跟不上"——证据链：

| 时间点 | 事件 | 留下的归档遗产 |
|---|---|---|
| 2026-04-23 | SAVED_REPOS.md 立项参考调研（[SAVED_REPOS.md:3](SAVED_REPOS.md)） | 顶层散落 1 个 md |
| 2026-04-24 | 第一波代码诞生（M0-M3，76 文件）— DELIVERY.md 记录 | 顶层散落 6+ 个 md（PRD/DELIVERY/DESIGN/architecture-current/architecture-vision/架构图） |
| 2026-04-25 | Theater 子模块加入 | docs/plans/ 加 9 个 firefly-theater-*.md（按规范）；Modern_Interiors_Free_v2.2 资源包入根（破规范） |
| 2026-04-27 | audit-staging 启动 | docs/audit-staging-2026-04-27/ 建立（按规范） |
| 2026-04-27 | overnight loop batch-1 开跑 | step-d-tasks.md 写在根（破规范，文件名带过期路径） |
| 2026-04-28 | architecture 双轨化（current vs vision） | 顶层散落再加 1 个（architecture-current.md） |
| 2026-04-28 | overnight loop batch-2 开跑 | step-d-tasks-2.md 写在根（破规范） |
| 2026-05-15 | audit-fix-roadmap 写完 | docs/plans/2026-05-15-audit-fix-roadmap.md（按规范） |
| 2026-05-17 | 部署脚本 | docs/deployment/2026-05-17-deploy-script.md（按规范） |
| 2026-05-19 | **现在** | 多种风格并存，需要清理 |

**模式**：项目自己已经建立了"docs/<topic>/<YYYY-MM-DD>-<slug>.md"的规范（plans/ 21 个文件证明）。**但临时任务文件、设计文档、架构文档持续被丢进根目录没有归档**。

**这不是设计能力问题，是过程纪律问题**——团队知道怎么归档（docs/ 结构证明），但在快速迭代时忘了或没时间归档。

---

## 7. 重构方案（按收益/成本排序）

### 方案 A — 仓库根整理（成本：30 分钟，收益：高，风险：低）

**目标**：把顶层 8-10 个散落文档全部归到 docs/，让顶层只剩"项目门面 + 顶级目录 + 配置文件"。

**具体动作**：

```bash
# 在 firefly/ 根执行（PowerShell）
mkdir docs\product, docs\delivery, docs\design, docs\architecture, docs\references, docs\sessions

# 移动散落 .md
Move-Item PRD.md                  docs\product\PRD.md
Move-Item PRD.pdf                 docs\product\PRD-v0.1.pdf    # 加版本号
Move-Item DELIVERY.md             docs\delivery\2026-04-24-m0-m3.md
Move-Item DESIGN.md               docs\design\design-system.md
Move-Item architecture-current.md docs\architecture\current.md
Move-Item architecture-vision.md  docs\architecture\vision.md
Move-Item 架构图.md                docs\architecture\README.md
Move-Item SAVED_REPOS.md          docs\references\repos.md
Move-Item step-d-tasks.md         docs\sessions\2026-04-27-step-d-batch-1.md
Move-Item step-d-tasks-2.md       docs\sessions\2026-04-28-step-d-batch-2.md

# 清理工具产物
Remove-Item .batch-2-all-done
Add-Content .gitignore "`n# Overnight loop artifacts`n.batch-*-all-done"

# 第三方资源
Move-Item Modern_Interiors_Free_v2.2 web\public\assets\theater-tileset
# 或：移到 assets/theater-tileset/ + 把 Modern_Interiors_Free_v2.2/Old/ 删除

# 整理 docs/ 根的散落
Move-Item docs\audit-2026-04-27.md docs\audit-staging-2026-04-27\summary.md
Move-Item docs\adversarial-review-batch-2.md docs\audit-staging-2026-04-27\adversarial-review-batch-2.md
Move-Item docs\verification-report-batch-2.md docs\audit-staging-2026-04-27\verification-report-batch-2.md
Move-Item docs\theater-demo-screenshot.png docs\pitch\theater-demo-screenshot.png
Move-Item docs\polish-plan.md docs\plans\2026-04-30-polish-plan.md  # 推测日期，需确认
```

**后续修正**（必须做，否则文档内的 link 失效）：
1. 全文搜索 `(architecture-current.md)` / `(architecture-vision.md)` / `(架构图.md)` / `(PRD.md)` / 等 link，批量替换为新路径
2. README.md 里多处提到 `[`架构图.md`](架构图.md)`（[README.md:75](README.md)），改成 `[docs/architecture/](docs/architecture/)`
3. web/README.md 里 `../PRD.md`（[web/README.md:9](web/README.md)）改成 `../docs/product/PRD.md`
4. 跑 `pnpm tsc --noEmit`、`pnpm lint`、`pnpm build` 确认代码侧无回归（理论上不影响代码，但稳）

**风险评估**：
- 文件移动本身不会破坏 build（这些是文档不是代码）
- 风险点是**文档内部的 relative link 失效**——容易补，但要补全
- 建议在 step-d-tasks 等历史文件头部加 `> 已归档：本任务清单已在 2026-04-XX 完成，保留作为历史记录` 让读者明白上下文

**收益评估**：
- PM 视角：仓库根只剩 6 个项目（README + .git + .gitignore + .claude + docs + web），打开仓库**第一眼就清爽**
- 新人视角：找文档去 docs/，找代码去 web/，**两条主线清晰**
- AI 协作视角：未来 Claude 找 PRD 会去 `docs/product/PRD.md` 而不是猜测十几个根 .md

### 方案 B — `web/lib/` 重构（成本：1-2 小时 + 全局回归，收益：高，风险：中）

**目标**：消除 4 大问题，让 lib/ 一眼能懂职责分布。

**B-1：解决 `utils.ts` vs `utils/` 重名**（30 分钟）

推荐做法（最干净）：

```bash
# 拆 utils.ts 进 utils/
# 创建 web/lib/utils/cn.ts —— 装 cn() 函数
# 创建 web/lib/utils/format.ts —— 装 formatNumber, formatRelativeTime
# 创建 web/lib/utils/index.ts —— re-export 三者，让现有 `from '@/lib/utils'` 仍能工作
# 删除 web/lib/utils.ts

# index.ts 内容：
# export { cn } from './cn';
# export { formatNumber, formatRelativeTime } from './format';
# export * from './password';
# export * from './draft-password';
# export * from './image';
```

**B-2：`api.ts` 改名**（15 分钟）

```bash
Rename-Item web\lib\api.ts web\lib\api-server.ts
# 然后全局搜索 `from '@/lib/api'` 改为 `from '@/lib/api-server'`
# 或者：建 web/lib/api/server.ts + web/lib/api/client.ts + web/lib/api/index.ts（re-export）
```

**B-3：单文件子目录清理**（20 分钟）

```bash
# a2a/
Move-Item web\lib\a2a\deadlock.ts web\lib\a2a-deadlock.ts
Remove-Item web\lib\a2a -Recurse

# hooks/
# 思考：use-event-stream 应该在 components/shared/ 还是 lib/？React Hooks 通常放 components/。
# 暂保守：移到 lib/hooks-event-stream.ts 或 lib/use-event-stream.ts
Move-Item web\lib\hooks\use-event-stream.ts web\lib\use-event-stream.ts
Remove-Item web\lib\hooks -Recurse

# events/
Move-Item web\lib\events\bus.ts web\lib\event-bus.ts
Remove-Item web\lib\events -Recurse

# stores/
Move-Item web\lib\stores\org-draft-store.ts web\lib\store-org-draft.ts
Remove-Item web\lib\stores -Recurse
```

**B-4：auth/ 子目录化**（30 分钟）

```bash
mkdir web\lib\auth
Move-Item web\lib\auth.ts             web\lib\auth\server.ts
Move-Item web\lib\auth-client.ts      web\lib\auth\client.ts
Move-Item web\lib\auth-provisioning.ts web\lib\auth\provisioning.ts

# 加 web/lib/auth/index.ts 做 re-export：
# export * from './server';   # 注意 server-only 是否会被传染——需要 verify
# export * from './client';
# export * from './provisioning';
```

**风险**：`'server-only'` 包的副作用——如果 `lib/auth/index.ts` 同时 re-export server + client，client 组件 import index 会触发 'server-only' 报错。**所以不应该建 index.ts**，让调用方显式 import `from '@/lib/auth/server'` 或 `from '@/lib/auth/client'`。

**B-5：skills/ 子目录化**（15 分钟）

```bash
mkdir web\lib\skills
Move-Item web\lib\skills-default.ts      web\lib\skills\server.ts
Move-Item web\lib\skills-default-data.ts web\lib\skills\data.ts
```

**B 整体风险评估**：
- 总改动量：~50-80 个 import path
- 验证：`pnpm tsc --noEmit`（0 errors） + `pnpm lint` + `pnpm build`（0 errors）+ 至少 8 大页面冒烟（点一遍 /my-agent、/dashboard、/organization、/workflows、/messages、/skills、/knowledge、/settings + 登录/注册）
- 推荐用 git 一个分支 + 单独 PR + CI 通过后再 merge

**收益评估**：
- PM 视角：`web/lib/` 从 14 文件 + 10 目录变成"清晰几个子目录 + 几个顶层文件"
- 开发视角：再也不用纠结 `api.ts` 是 client 还是 server
- AI 协作视角：Claude 找 auth/skills 逻辑直接去对应子目录

### 方案 C — Theater 独立成 feature/（成本：3-4 小时，收益：中-低，风险：中-高）

**目标**：把跨 5 个父目录的 theater 收拢。

**问题**：Next.js App Router 强制 `app/` 必须在 `web/app/`。所以 routes（`app/theater/` + `app/theater-demo/` + `app/api/theater/`）**不能移**。只能移 components/lib/scripts。

**可选做法**：
```
web/features/theater/
├── components/      ← 原 web/components/theater/
├── lib/             ← 原 web/lib/theater/
├── scripts/         ← 原 web/scripts/theater/
└── README.md        ← Theater 全景导航
```

**评估**：
- **收益**：feature 一处看全
- **代价**：
  - 80+ 个 import path 要改
  - 与 Next.js 社区主流 type-first 约定不一致
  - shadcn/ui 等工具的 `aliases.ui: '@/components/ui'` 默认假设 components/ 在 web/
  - 未来加新业务时还要纠结"是 feature 化还是 type 化"
- **替代方案**（强烈推荐）：**保留 type-first 现状 + 加一份 `docs/architecture/theater-map.md`** 列出 theater 所有相关文件清单，新人/PM 看清单一处看全，物理不动。

**结论：不推荐做 C，做替代方案**。

### 方案 D — 项目全局重命名（成本：2-3 小时，收益：高，风险：中）

**触发原因**：PM 在 2026-05-19 决定更新项目身份：
- 内部代号：`OrgNeuralMesh` → `E-Commerce-MultiHuman-MultiAgent-OS`
- NPM 包名：`org-neural-mesh` → `e-commerce-multihuman-multiagent-os`（全小写以符合 NPM 规范）
- 目标客户：从"AI-native 公司"调整为"20-200 人头部外贸和国内电商公司组织协同 AI 转型"
- 品牌名：`Firefly` 保持不变

**D-1：中文文件名英化**
- `架构图.md` → `docs/architecture/README.md`（在方案 A 已做）

**D-2：项目全局重命名（包名 + 代号 + 定位）**

**影响范围**（按改动量估计）：

| 位置 | 出现 | 类型 | 改名风险 |
|---|---|---|---|
| `web/package.json:2` | 1 处 | NPM `name` 字段 | 低（改即可，注意 `pnpm install` 同步 lock） |
| `README.md` | 多处 + 第 9 行明确写"内部代号" | 文档 | 低 |
| `web/README.md` | 多处 | 文档 | 低 |
| `docs/plans/2026-04-24-org-neural-mesh-*.md` | **10 个文件名**含旧代号 | 文档**文件名** | 中（改名要同步更新所有引用 link） |
| `DELIVERY.md` / `DESIGN.md` / `architecture-current.md` / `architecture-vision.md` / `架构图.md` | 多处 | 文档 | 低 |
| `docs/audit-staging-2026-04-27/*.md` 5 个 | 待 verify | 文档 | 低 |
| `docs/critique/*.md` 8 个 | 待 verify | 文档 | 低 |
| 代码注释（lib/*、components/*） | 待 verify | 代码注释 | 低 |
| `web/i18n/messages/*.json` 的 `appName` | 1 处（如有） | UI 字符串 | 低 |
| `PRD.md` §1.3 目标用户 / 定位 | 多处 | 文档 | 低 |
| commit message 历史 | 多处 | 历史（不可改） | N/A |

**执行步骤**（推荐顺序）：

1. **`web/package.json` 的 `name`** 改为 `e-commerce-multihuman-multiagent-os`
   - 跑 `pnpm install` 让 `pnpm-lock.yaml` 同步
   - 跑 `pnpm tsc --noEmit && pnpm lint && pnpm build` verify 不破坏 build
2. **顶层文档 全文 search/replace**：
   - 全文 `OrgNeuralMesh` → `E-Commerce-MultiHuman-MultiAgent-OS`（保留 PascalCase 风格）
   - 全文 `org-neural-mesh` → `e-commerce-multihuman-multiagent-os`（kebab-case 用于包名等）
   - 范围：README.md / web/README.md / DESIGN.md / architecture-*.md
3. **`docs/plans/` 10 个文件改名**：
   - `2026-04-24-org-neural-mesh-*.md` → `2026-04-24-e-commerce-mhma-os-*.md`（10 个文件名都会很长，建议用缩写 `e-commerce-mhma-os`，否则每个文件名 50+ 字符）
   - 改完跑 `grep -r "org-neural-mesh-" docs/` 找所有引用，更新 link
4. **i18n `appName`**（如有）—— verify UI 显示
5. **代码注释里的 `OrgNeuralMesh`** —— 用 IDE 全局 search/replace 改
6. **目标客户定位修订**：
   - `README.md` §1 / `PRD.md` §1.3 / `DESIGN.md` / `docs/pitch/2026-04-25-investor-pitch.md` 里的"目标用户"/"AI-native 公司"段落
   - 改写为"20-200 人头部外贸和国内电商公司，组织协同 AI 转型"
7. **`DELIVERY.md` 这种"历史快照"文档不改**——里面提到的 OrgNeuralMesh 是 historical fact，保留作为时点记录
8. **加 CHANGELOG**：在 README 或新建 `CHANGELOG.md` 加一行：
   > 2026-05-19：内部代号 OrgNeuralMesh → E-Commerce-MultiHuman-MultiAgent-OS。目标客户从 AI-native 软件/咨询/媒体公司调整为头部外贸/国内电商公司。早期 commit message 与已完成迭代文档中的旧代号是历史痕迹，不会被回溯修改。

**重要 caveat**：commit message 历史 + 已完成的设计文档（DELIVERY.md）**不要回溯修改**——git history 是不可变真相，强行 rewrite history 风险大于收益。

**估时**：2-3 小时（package.json 0.5h + 顶层文档 1h + docs/plans/ 改名 + link 0.5h + 代码注释 0.5h + verify 0.5h）
**风险**：中（包名修改后 pnpm install 要 verify build；docs/plans/ 大量 link 更新；目标客户改写要在多处统一）
**收益**：高（项目身份统一，新人不会被旧代号困惑；定位从"AI-native"对齐到"电商"也让 PRD/pitch 与现实匹配）

---

## 8. 推荐执行顺序

| 阶段 | 动作 | 耗时 | 风险 | 前置 |
|---|---|---|---|---|
| 1 | **方案 A** 仓库根整理 | 30 分钟 | 低 | 无 |
| 1.5 | 更新文档内 link + README link | 15 分钟 | 低 | 方案 A |
| 2 | **方案 B-1** utils 重名解决 | 30 分钟 | 中 | 无 |
| 3 | **方案 B-3** 单文件子目录清理 | 20 分钟 | 中 | 无 |
| 4 | **方案 B-2** api.ts 改名 | 15 分钟 | 中 | 无 |
| 5 | **方案 B-4** auth/ 子目录化 | 30 分钟 | 中 | 无 |
| 6 | **方案 B-5** skills/ 子目录化 | 15 分钟 | 低 | 无 |
| 7 | **方案 D-2** 项目全局重命名（包名 + README + docs/plans/ + 目标客户） | 2-3 小时 | 中 | 完成 A 之后做 |
| **跳过** | **方案 C** Theater feature 化 | 3-4 小时 | 中-高 | 不推荐做 |

**总耗时（推荐路径）**：约 2.5-3 小时。
**回归验证**：每个阶段后跑 `pnpm tsc --noEmit && pnpm lint && pnpm build`，最后做一遍 8 大页面 + theater 的冒烟测试。

---

## 9. Next.js 16 + Drizzle 最佳实践对比

| 维度 | Firefly 现状 | Next.js 16 / Drizzle 推荐 | 评分 |
|---|---|---|---|
| App Router 结构 | `app/(app)/` route group + `app/api/` REST + `app/.well-known/` | 同上（Vercel 官方 template） | A |
| Route group 用法 | 8 个登录后页面共享 layout | 同上 | A |
| Server Actions | 只有 1 个 `app/actions/locale.ts` | 推荐用于表单（替代 POST endpoint） | B-（用得少） |
| Middleware/Proxy | `web/proxy.ts` 实现 cookie check | Next.js 16 重命名 `middleware.ts` → `proxy.ts`（需验证） | 待 verify |
| Components 分层 | `components/{ui, layout, shared, <feature>×8, theater}` | 同上（shadcn/ui 约定 + feature 按页面镜像） | A |
| Lib 分层 | 14 顶层 + 10 子目录，4 个单文件子目录 | 子目录按主题（auth/db/ai 等），顶层只放真的"找不到归属"的 | C |
| Drizzle schema 拆分 | 按业务域拆 10 文件 + `index.ts` re-export | 同上 | A |
| Drizzle migrations | 6 个序号 sql + 关键迁移配 runbook.md | 同上 | A+（runbook 是加分项） |
| ENV 校验 | `lib/env.ts` 集中 | 推荐用 zod（已用 zod） | A |
| 包名 vs 项目名 | 包名 `org-neural-mesh`，品牌 `Firefly` | 通常一致，分离要在 README 显示告知 | B（功能可用，但隐性） |
| 第三方资源归位 | `Modern_Interiors_Free_v2.2/` 在仓库根 | 应在 `public/` 或独立 `assets/` 子目录 | F |
| 文档归位 | 双轨制（顶层散落 + docs/） | 单一归档目录 `docs/` | D |

**整体**：代码组织对齐主流约定，**问题集中在文档归档 + lib/ 杂草**两个点。这两个点都是低风险高收益的整改方向。

---

## 10. PM 决策点

读完报告后请回答 4 个问题：

1. **是否执行方案 A（仓库根整理）？** — 强烈推荐 ✓
2. **是否执行方案 B（`web/lib/` 重构）？** — 推荐，但可分 6 个小 PR 渐进做
3. **是否执行方案 C（Theater feature 化）？** — 不推荐，做替代方案（写 theater-map.md）即可
4. **是否执行方案 D（项目全局重命名）？** — PM 2026-05-19 已决定新代号 `E-Commerce-MultiHuman-MultiAgent-OS` + 新目标客户（外贸/国内电商）。但当前 [README.md:9](README.md) + [web/package.json:2](web/package.json) + [docs/plans/](docs/plans) 21 个文件名仍是旧值 `OrgNeuralMesh` / `org-neural-mesh`。**强烈建议在方案 A 完成后立刻做 D**（避免方案 A 整理时还在用旧名字写新归档）

---

## 11. 本报告的"自我审计"（Karpathy 4 原则）

| 原则 | 在本报告中的应用 |
|---|---|
| **Think Before Coding** | 报告里显性写出"`proxy.ts` 是否 Next.js 16 约定"是假设，需要 verify；不直接判定它是 bug |
| **Simplicity First** | 推荐方案 A/B/D，**反对**方案 C（feature 化）的过度抽象；反对"为将来准备的目录" |
| **Surgical Changes** | 每个动作精确到具体文件，不"顺手优化"无关代码；建议每阶段单独 PR |
| **Goal-Driven Execution** | 每个动作配验证标准（`tsc 0` / `lint 0` / `build 0` / 8 页面冒烟） |

---

## 12. 附录 A — 完整文件清单（已勘察部分）

### A.1 仓库根（17 项）

```
firefly/
├── .claude/                  (Claude 配置)
├── .git/                     (git 内部)
├── .batch-2-all-done         (FILE: overnight loop 工具标记)
├── .gitignore
├── README.md                 (项目门面)
├── PRD.md                    (产品需求 v0.1, 650+ 行)
├── PRD.pdf                   (PRD 的 PDF 副本)
├── DELIVERY.md               (2026-04-24 交付报告)
├── DESIGN.md                 (Design System)
├── architecture-current.md   (当前架构)
├── architecture-vision.md    (目标架构)
├── 架构图.md                  (架构入口，中文名)
├── SAVED_REPOS.md            (3 个参考仓库)
├── step-d-tasks.md           (overnight loop batch-1 任务)
├── step-d-tasks-2.md         (overnight loop batch-2 任务)
├── docs/                     (文档归档主目录)
├── Modern_Interiors_Free_v2.2/  (第三方 Phaser tileset)
└── web/                      (Next.js 应用根)
```

### A.2 `web/` 顶层（22 项）

```
web/
├── .next/, node_modules/     (构建/依赖)
├── app/                      (App Router)
├── components/               (UI 组件)
├── drizzle/                  (Postgres 迁移)
├── i18n/                     (next-intl)
├── lib/                      (业务逻辑层)
├── public/                   (静态资源)
├── scripts/                  (CLI 脚本)
├── .env, .env.example, .gitignore, .npmrc
├── components.json           (shadcn/ui 配置)
├── drizzle.config.ts         (Drizzle 配置)
├── eslint.config.mjs         (ESLint flat config)
├── next-env.d.ts             (Next.js 类型)
├── next.config.ts            (Next.js 配置 + next-intl plugin)
├── package.json              (name: "org-neural-mesh")
├── pnpm-lock.yaml            (pnpm lock)
├── postcss.config.mjs        (PostCSS + Tailwind)
├── proxy.ts                  (Middleware? — 需验证 Next.js 16 约定)
├── README.md                 (web 入口文档)
├── tsconfig.json             (TS 配置)
└── tsconfig.tsbuildinfo      (TS 增量缓存 — 建议 .gitignore)
```

### A.3 `web/app/` (App Router) - 详见 §3.2

### A.4 `web/components/` - 详见 §3.3

### A.5 `web/lib/` - 详见 §3.4

### A.6 `web/drizzle/` - 详见 §3.5 / §3.6

### A.7 `web/scripts/` - 详见 §3.7

### A.8 `docs/` - 详见 §4

---

## 13. 附录 B — 未深入的部分（供后续探索）

本次未深入的内容（PM 可决定要不要二次深扫）：

- **`web/public/`** — 静态资源具体内容（应该有 Phaser theater 用的图片/音效）
- **`web/components/theater/scene/`** — Phaser scene 子目录的具体文件
- **`web/lib/inngest/functions/`** — 4 个 Inngest 函数（task-review, theater-meeting, theater-overload, index）的实现
- **`docs/plans/`** 21 个具体规划文档的内容（仅看了 README 索引）
- **`docs/audit-staging-2026-04-27/`** 5 个审计报告的具体发现
- **`web/app/api/`** 16 个 endpoint 的具体实现深度
- **`.claude/`** Claude 配置（用了哪些 agent / skill / hook）
- **`Modern_Interiors_Free_v2.2/Modern tiles_Free/{Characters_free,Interiors_free,Old}/`** 像素资源具体内容

---

**报告完。下一步建议**：

1. PM 看完，对 4 个方案 + 11 个执行步骤逐一拍板（用第 10 节的 4 个决策问题）
2. 决定要不要进入"动手改"阶段
3. 如果要改，先单独跑方案 A（30 分钟、低风险），完成后再决定是否继续 B
4. 方案 B 建议分 6 个小 PR 渐进做（B-1 到 B-5 + Karpathy 自检），每个 PR 跑一遍 tsc/lint/build 再 merge

如果决定继续，可以**单独**告诉我执行哪个方案，我就只跑那个动作（不进 12 阶段流水线）。
