# Firefly 剧场 — 编码规则（Phase 5.5）

> 始终加载到 subagent；本规则覆盖项目通用规则中的冲突部分。

---

## 1. 语言与文案

- **UI 文案中文**：所有用户可见字符串通过 `next-intl` 的 `t('key')`，key 加在 `web/i18n/messages/{zh,en}.json` 的 `theater.*` namespace
- **PixelLab prompt 英文**：`web/scripts/theater/prompts.ts` 内构造的 prompt **只能英文**，中文仅作注释
- **代码注释中文 OK**：业务逻辑复杂时用中文注释解释 why
- **变量名英文**：snake_case 数据库 / camelCase TS

---

## 2. 视觉与样式

- **图标**：仅 Lucide React（`lucide-react@0.469.0`）；禁止 emoji unicode 出现在 JSX 文本节点 / template / aria-label / placeholder
- **颜色**：仅使用 `web/app/theater/theater.css` 定义的 `--color-theater-*` 和 `--color-glow-*` token
- **字体**：UI 用 `--font-theater-ui`（Inter + Noto Sans SC）；DialogueBox 用 `--font-theater-dialogue`（JetBrains Mono + Noto Sans SC）
- **像素化**：所有 sprite/tileset 渲染时 CSS `image-rendering: pixelated`；Phaser config `pixelArt: true` + `roundPixels: true`
- **缩放**：Camera zoom 必须整数倍（2.0 / 3.0），禁小数

---

## 3. Phaser 编码

- Scene class 文件单独放 `components/theater/scene/`，不和 React 组件混
- Phaser 仅在 client 加载：`'use client'` + `dynamic(import, { ssr: false })`
- 卸载时必须 `game.destroy(true)`
- React ↔ Phaser 通信只能通过 `lib/theater/bus.ts`，禁止直接 prop 传 game/scene 实例
- Tween 时长统一从 `theater.css` 的 transition tokens 取（DialogueBox 200ms / scenes 400ms）
- LimeZu 4 方向 sprite 顺序为 `right/up/left/down`；PixelLab 默认 `down/left/right/up`——加载时强制 remap，统一在 `Character.ts` 的 `DIRECTION_FRAME_OFFSETS` 常量

---

## 4. 状态管理

- **Phaser 内部状态**：放在 Scene/Character 实例属性
- **跨组件共享状态**：放 Zustand store（`lib/theater/store.ts`）
- **服务端来的实时数据**：SSE → bus → store；不在 React 组件里直接 EventSource
- **TanStack Query**：仅用于 bootstrap 一次性查询和 mutate；后续更新走 SSE

---

## 5. API 实现规则

- 所有 `/api/theater/*` 必须经过 `requireSession()` + `tenantGuard()`
- 响应格式：`{success: true, data: ...}` 或 `{success: false, error: {code, message}}`
- 错误 code 大写 SNAKE_CASE，message 中文
- 写入数据库：用 Drizzle（不裸 SQL）
- 触发 Inngest：`inngest.send()` 不要直接 import job 函数
- SSE：用 `web/lib/events/publisher.ts` 现有 `publish(channel, event)` API；channel 命名 `theater:{tenantId}`

---

## 6. 红线（与全局红线一致 + 剧场特有）

| # | 红线 | 检查方式 |
|---|---|---|
| 1 | 禁止 TODO/FIXME/HACK/XXX/pass | `grep -rEn "\\b(TODO|FIXME|HACK|XXX)\\b" web/components/theater web/app/theater web/app/api/theater web/lib/theater web/lib/inngest/functions/theater-*` |
| 2 | 禁止 mock/dummy/fake | 同上目录扫描 |
| 3 | 禁止降阶 | 不能跳过 design.md 已声明的功能；任何"延期"必须引用 env-capabilities.yaml |
| 4 | 依赖版本最新 | `pnpm outdated` 检查 phaser/easystar/motion |
| 5 | 优先复用开源 | 任何新引入的依赖必须在 oss-scan.md 出现 |
| 6 | 禁止 emoji 作 UI 图标 | grep emoji unicode（U+1F300–1F9FF, U+2600–26FF）在 .tsx text node |
| 7 | 自导自演降阶 | 任何"V0.2 延期"必须有真实 env 证据 |

---

## 7. 素材生产纪律

- **首角色风格未锁定前不准批量跑**：M0-T2 完成 + 人工 QA gate 通过才进 M1
- **每次 PixelLab 调用必须传 `style_reference_seed`**（除 CEO 首次）
- **base_prompt_suffix 不可变**：写入 `prompts.ts` 后只准 append 不准修改
- **失败 retry ≤ 3 次**：超过写 `failed.log`，不阻塞 pipeline
- **manifest.json 是真理**：前端绝不硬编码 PNG 路径，全从 manifest 读
- **版本标记**：每次脚本运行更新 `manifest.json.version` 时间戳

---

## 8. 性能预算

| 指标 | 上限 |
|---|---|
| 首屏到可交互 | < 3s |
| FPS（30 角色同场） | ≥ 50 |
| DialogueBox 弹出延迟 | < 100ms |
| SSE 事件到 UI 更新 | < 500ms |
| 内存（10 分钟交互后） | < 200MB |

任何 PR 不得让上述指标恶化。

---

## 9. 命名约定

- 数据库表：`theater_*`（snake_case）
- API 路径：`/api/theater/{kebab-case}`
- React 组件：`PascalCase` 文件 + 同名 default export
- Phaser 类：`PascalCase` 文件
- Zustand store：`useTheaterStore`
- SSE 事件 type：`theater.{noun}.{verb}`（如 `theater.meeting.gathering`）
- 翻译 key：`theater.{section}.{key}`

---

## 10. PR 提交规范

每个 task 完成后单独 commit，commit message：

```
feat(theater/M{N}-T{X}): {简短描述}

详细 task 引用: docs/plans/2026-04-25-firefly-theater-plan.md#m{n}-t{x}
acceptance_criteria 全部通过
```

---

**Rules 完成。** 开发 subagent 必须遵守本规则全部 10 条。
