# Step D batch-2 反方代码审查报告

> Adversarial Reviewer：怀疑主义视角，2026-04-28
> 审查范围：`step-d/overnight-batch-1..step-d/overnight-batch-2` 共 30 commit

## 摘要

发现 **3 个真问题**（P6 用户输入会被覆盖、P3 shutdown override 不会被 Phaser 调用、C3 0 个 call site 迁移）+ **5 个潜在问题/设计妥协** + **若干已 verify 无碍**。verifier 极易把这三条全标 PASS（typecheck/lint 通过、人工 smoke test 看不出来）。

---

## 真问题（建议白天就修）

### R1 [P6, commit `085e9db`] SkillEditDialog 用户输入会被异步 fetch 覆盖（race condition）

- **commit**：`085e9db [step-d-2] P6 skip body column on skills list endpoint`
- **文件**：`web/app/(app)/skills/page.tsx` line 500-534
- **问题**：list endpoint 不再返回 `body` (返 `''`)，dialog 打开时同步 `setBody(skill.body)` → textarea 显示空，detail 异步 fetch 回来再 `setBody(data.body)` 覆盖。**如果用户在 fetch 期间（典型 100-500ms）开始打字，输入会被悄无声息覆盖**。dirty check 也会因此短暂为 false。
- **验证**：Read `web/app/(app)/skills/page.tsx` line 500-534；line 517 `setBody(data.body)` 与 line 531 `setBody(skill.body)` 双写 body，无 race guard
- **修法**：detail load 期间禁用 textarea（loading state），或仅在 `body === ''` 且用户未编辑时 setBody，或保留 `lastUserEditAt` 时间戳，detail 比它早就不覆盖
- **估时**：15 分钟

### R2 [P3, commit `ffbd753`] Phaser Scene `shutdown()`/`destroy()` override 不会被自动调用

- **commit**：`ffbd753 [step-d-2] P3 release zustand listener on Phaser scene shutdown/destroy`
- **文件**：`web/components/theater/scene/OfficeWorldScene.ts` line 496-504
- **问题**：Phaser 在 `Systems.shutdown()` 里仅 `events.emit(Events.SHUTDOWN, this, data)`，**SceneManager 全程没有任何 `scene.shutdown()` method 调用**。Phaser convention 是用户写 `this.events.on('shutdown', ...)` 或 `scene.events.once(Events.SHUTDOWN, ...)`。当前实现的 method override 是死代码，**zustand listener 仍在泄漏**。leftover 注释承认了 destroy() 不靠谱，但**误判 shutdown() 是主要释放点**。
- **验证**：
  - `web/node_modules/phaser/src/scene/Systems.js` line 772-788 — shutdown 只 emit 事件
  - Grep `scene.shutdown` 整个 `web/node_modules/phaser/src` 0 个 method 调用点
  - line 1303 `scene.sys.shutdown(data)` 走的是 sys 层
- **修法**：在 `subscribeToStore()` 末尾加 `this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.storeUnsubscribe?.(); })`，删 method override
- **估时**：10 分钟

### R3 [C3, commit `7ff04f3`] apiFetch 0 个 call site 迁移，本任务等于没解决问题

- **commit**：`7ff04f3 [step-d-2] C3 apiFetch util + ApiClientError (migration LDB)`
- **文件**：`web/lib/api-client.ts` （仅新建，无任何调用方）
- **问题**：30+ 个旧 fetch 复制粘贴是 C3 要解决的根因。新建 util 本身不解决问题——commit message 标 "migration LDB" (left-deferred-by-design？)，但任务描述 C3 的 status 标 done 会误导后续维护者认为已经解决。
- **验证**：Grep `apiFetch` 整个 `web/` 仅 1 个文件命中（util 自己）
- **修法**：要么把 status 改回 todo + 加 leftover 说明只完成了 util，要么至少迁移 5-10 个高频 caller 作示范
- **估时**：迁移 10 个 caller 约 60 分钟

---

## 潜在问题 / 设计妥协（建议看一眼但不阻塞）

### R4 [P9, commit `b7c72cd`] 1500ms leading-edge throttle 让网络抖动放大成 "卡 N 秒"

- **文件**：`web/app/(app)/messages/page.tsx` line 121-136
- **问题**：第一个事件 fire 后 fetch 失败（网络抖一下），1500ms 内的后续事件全被丢弃；用户要等到 1500ms 后下一次 a2a 事件来才有机会重试。会议高峰期可能感觉"列表卡了"。
- **验证**：Read `messages/page.tsx` line 121-136；`if (now - lastLoadAtRef.current < 1500) return;` 不区分 success/fail
- **建议**：失败时回滚 `lastLoadAtRef.current` 让下个事件能立即重试，或加 trailing-edge debounce 兜底

### R5 [P7, commit `abf96bf`] `useMemo([nodes])` 节省效果有限

- **文件**：`web/components/workflows/sop-editor.tsx` line 730-755
- **问题**：`nodesById` deps 是 `[nodes]`；nodes 来自 ReactFlow `useNodesState`，每次 onNodesChange 都返新数组引用，**Map 每次都重建**。但 drawerIncoming/Outgoing 等下游 useMemo deps 用的是 `nodesById`，所以**当 selectedId 不变、nodes 数组只是引用变（位置拖动）时，仍会重建 Map**。原始 `find` 在小图（< 50 节点）反而更快。优化在 100+ 节点 + 频繁选中切换才有意义。
- **验证**：Read `sop-editor.tsx` line 730-755 deps 是 `[nodes]`
- **建议**：可接受（实际生产 100+ 节点时确实有用），但该 commit message 说 "8s runtime poll + 100+ node"——**poll 本身只更新 runtime（独立 state），不会让 nodes 数组变**，所以 Map 重建并不像 commit message 描述的那么频繁——其实 OK，但理由说错了

### R6 [S3, commit `506cac3`] redaction 不彻底——sparkline7d / recentTasks 仍可被非 owner 看到

- **文件**：`web/app/api/agents/[id]/details/route.ts` line 320-340
- **问题**：`canSeeSensitive` 仅 redact systemPrompt / representationBoundary / weekly.a2a* / recentActivity；但 **`stats` / `sparkline7d` / `recentTasks` 对所有 employee 仍开放**。攻击者通过 sparkline 工作量曲线可推断"这个员工最近忙啥"，违背任务声明的"防 peer-on-peer surveillance"目标。
- **验证**：git show `506cac3` line 333-339；stats / sparkline7d / recentTasks 没条件包裹
- **建议**：把 sparkline7d 和 recentTasks 也判断 canSeeSensitive；stats 总数可保留

### R7 [S4, commit `6cb5d26`] cookie sanity check 让 enumerate 更容易（轻微）

- **文件**：`web/proxy.ts` line 14-33
- **问题**：现在攻击者只需要构造任意 `aaaaaaaa.bbbbbbbb` 通过 middleware 进到路由层；route 层 requireSession 才真正拒绝。本身不引入越权（route 仍拦），但**让 attacker 区分"未登录"和"cookie 格式错"——前者重定向 /login，后者也重定向**——确实没有副信道。审视后这条不是真问题，**但任务声明这个 check 防"middleware-level access"，实际 middleware 层未做任何鉴权（除了 redirect），所以 check 的实际安全增益接近 0**，文案夸大。
- **验证**：Read `proxy.ts` line 14-33
- **建议**：保留实现，更新注释说明这只是友好的格式校验，不要写成"安全增强"

### R8 [P10, commit `7f56831`] `unoptimized=true` 实质上是 native `<img>`，CLS 修了但 webp/avif/srcset 全丢

- **文件**：`web/components/shared/agent-avatar.tsx` line 31-69
- **问题**：unoptimized 跳过 next/image 的图像优化管线，相当于 `<img>` + width/height 标记。任务的 leftover 已诚实说明 "想真正吃到 webp 优化得列入 remotePatterns"——这本来就是 P10 应做的根源解。**但 commit message 标 "killCLS" + 去掉 webp 不算性能提升只算降级**——name 与效果不匹配
- **验证**：git show `7f56831` line 64-72
- **建议**：把 `next.config.ts` remotePatterns 加 `https://avatars.githubusercontent.com` + `https://lh3.googleusercontent.com` + 用户自传 host 通配，去掉 `unoptimized`

---

## 我看了看没问题（已 verify 过的怀疑）

- **U6 router.refresh**：仅 `web/components/my-agent/workbench.tsx:133` 一个 reload 点替换；其他 reload/refresh 没漏改（Grep 验证 my-agent 目录只 1 处）。cross-agent tab 的 conversation state 由 server component 持有，refresh 后会重拉，OK
- **U5 CSS rename**：Grep `var(--claude-` 0 命中，`var(--firefly-` 0 命中（说明都用 Tailwind utility class 间接引用 `--color-firefly-*`）；globals.css 内部引用全用新名 — 没 dangling
- **U1 / U7 / U8 / U10 i18n**：4 个 commit stat 都同时改了 `en.json` + `zh.json`，行数对称（U1 +10/+10、U8 +11/+11、U10 +9/+9）— 双语同步
- **U3 reject dialog autoFocus**：Radix Dialog 默认 focus content 第一个可聚焦元素；textarea 有 autoFocus 是 belt-and-suspenders，不冲突。`setRejectingTaskId(null)` 在 `toast.success(...)` 后但同步执行——dialog 不会闪
- **P5 dashboard 3-query**：FILTER (WHERE) 是标准 PG，用 drizzle `sql\`\`` template 参数化插值（`${session.orgId}`），无注入；时间用 `startOfYesterday`/`startOfToday` 是同一调用进程内 Date，时区一致
- **P4 a2a threads body 删除**：response shape 中只 expose summary / structuredData，前端无 body 消费点（Grep `thread.body` 0 命中）
- **P2 memo**：NODE_TYPES 是 module-level const，传给 ReactFlow 的 `nodeTypes` prop 引用稳定；node `data` prop 改变时 memo 浅比较会触发 re-render，无吞 prop 风险
- **S7 sanitize**：INJECTION_MARKERS 覆盖中英常见 marker；全角【新指令】等 unicode 变体确实未覆盖，但配合 XML wrapper + 系统提示，纵深防御 OK；不是阻塞性
- **U8 missingFields fallback "—"**：审美上不优雅但 functional，可接受

---

## 给 verifier 的盲点提示

1. **R1 (P6) skill body race**：typecheck / lint 全过；只能通过手工"打开 skill dialog → 立刻输入 → 看输入是否被冲掉"复现。verifier 极易标 PASS
2. **R2 (P3) Phaser shutdown 死代码**：tsc 通过，没 runtime 报错（method 永不被调），但泄漏依旧。需要装 zustand listener counter（`store.listenerCount`）才能验
3. **R3 (C3) 0 caller migration**：grep apiFetch 1 个文件——commit 自己 done，但**任务的"修代码债"目标完全没达成**
4. **R6 (S3) sparkline 侧信道**：黑盒测试看不出，需要明确 threat model 才会注意
5. **R7 (S4) 安全增益虚构**：cookie shape check 实际安全收益接近 0，注释写成 "block obviously-malformed values" 显得有用，但 middleware 本身没鉴权——这条 commit message 比 R2 更具误导性
