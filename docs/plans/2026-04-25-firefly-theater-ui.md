# Firefly 剧场 — UI/UX 设计（Phase 3）

> **版本**：v1 · 2026-04-25
> **风格主张**：像素游戏的温度感 + 企业产品的严谨 —— 不是"玩具"，也不是"后台"，是**剧场**
> **图标库**：**Lucide Icons**（主应用既定；剧场所有 UI 图标只允许从 Lucide 引入）
> **语言**：所有 UI 文案中文；PixelLab prompt 英文（分离在 `scripts/theater/prompts.ts`）
> **红线 6 严格执行**：JSX 文本节点、template 中禁止 emoji unicode；白名单仅限 i18n JSON / 注释 / UGC

---

## 1. 页面清单

| 页面 | 路由 | 说明 |
|---|---|---|
| **剧场主页** | `/theater` | 唯一页面。三列 shell + 中央 Phaser canvas + 底部对话框 |
| （子模态）**开会主题输入** | — | 走到会议室触发；浮层 modal |
| （子模态）**会议报告卡** | — | 会议结束时从右栏顶部滑入 |
| （子模态）**加班决策 confirm** | — | S3 时触发；CEO 对话时按钮 |

无二级页面。所有交互在同一屏完成。

---

## 2. 设计原则（5 条）

1. **像素不糊**：所有位图用 `image-rendering: pixelated`；画布 zoom 严格整数倍（2x 或 3x）
2. **剧场比 UI 重要**：左右 UI 栏占总宽 ≤ 35%，中间游戏画布必须 ≥ 65%
3. **荧光是主角**：页面整体偏暗（#1a1814），让角色腰腹的黄绿/红发光被突出
4. **文字稀少**：游戏世界里**不放 UI 按钮**（除关键触发点），UI 行为藏在靠近 + E / 点击
5. **中文字体保持可读**：`Inter` + `Noto Sans SC` + `JetBrains Mono`（已装）；12px 是最小尺寸

---

## 3. Design Tokens（对齐主平台，但主题重写为剧场夜色）

写入 `web/app/theater/theater.css`（theater 专用，不污染主站）：

```css
@theme {
  /* 剧场专用色（夜色基调，让荧光更显眼） */
  --color-theater-bg-deepest: #0d0c0a;       /* 最深背景：画布四周黑边 */
  --color-theater-bg-panel:   #1a1814;       /* 左右栏背景 */
  --color-theater-bg-elevated:#241f18;       /* 卡片、浮层背景 */
  --color-theater-ink:        #f4f3ee;       /* 主文字（浅米色） */
  --color-theater-ink-muted:  #8a847a;       /* 次要文字 */
  --color-theater-border:     #2f2a22;       /* 边框 */

  /* 品牌 accent（Claude 橙，控制在 <10% 面积） */
  --color-theater-accent:        #D97757;
  --color-theater-accent-hover:  #C15F3C;

  /* 荧光色（屁股发光映射） */
  --color-glow-idle:       transparent;      /* 休息熄灭 */
  --color-glow-working:    #F4C430;          /* 工作：金黄 */
  --color-glow-discussing: #9BE564;          /* 讨论：萤火绿 */
  --color-glow-overloaded: #EF4444;          /* 过劳：警示红 */

  /* 功能色 */
  --color-theater-success: #66b58a;
  --color-theater-warning: #d4a74a;
  --color-theater-error:   #c94f4f;

  /* 字号（比主站紧一档，符合 8bit 视觉节奏） */
  --text-theater-xs:   11px;
  --text-theater-sm:   12px;
  --text-theater-base: 13px;
  --text-theater-md:   15px;
  --text-theater-lg:   17px;
  --text-theater-xl:   20px;

  /* 圆角：更方，呼应像素风 */
  --radius-theater-sm: 2px;
  --radius-theater-md: 4px;
  --radius-theater-lg: 6px;

  /* 阴影：锐利，不糊 */
  --shadow-theater-sm: 0 2px 0 rgba(0,0,0,0.4);
  --shadow-theater-md: 0 4px 0 rgba(0,0,0,0.5);

  /* 字体 */
  --font-theater-ui: 'Inter', 'Noto Sans SC', system-ui, sans-serif;
  --font-theater-dialogue: 'JetBrains Mono', 'Noto Sans SC', monospace;  /* 对话框用等宽 + 中文 */
}
```

---

## 4. 主页布局（三列 + 底栏）

### 4.1 ASCII 线框

```
┌───────────────────────────────────────────────────────────────────────────┐
│ Firefly  <全屏>  <设置>  <退出>        当前视角：CEO · 我的萤火虫  [online]│  header 36px
├──────────────┬──────────────────────────────────────────┬─────────────────┤
│              │                                          │                 │
│  📋 公司任务  │                                          │  💬 会话管理    │
│  ┌────────┐  │                                          │  ┌───────────┐  │
│  │ 进行中 │  │                                          │  │ 对话      │  │
│  │  3 项  │  │                                          │  │ • CEO→设计│  │
│  ├────────┤  │                                          │  │   15:32   │  │
│  │ 已完成 │  │        [ Phaser Canvas ]                 │  │ • CEO→PM  │  │
│  │  7 项  │  │        960 × 640 view                    │  │   15:15   │  │
│  ├────────┤  │                                          │  ├───────────┤  │
│  │ 未开始 │  │        俯视像素风办公室                   │  │ 会议纪要  │  │
│  │  2 项  │  │                                          │  │ • 双十一..│  │
│  └────────┘  │                                          │  │   14:58   │  │
│              │                                          │  └───────────┘  │
│ 点击任务     │                                          │                 │
│ 高亮负责人   │                                          │                 │
│              │                                          │                 │
├──────────────┴──────────────────────────────────────────┴─────────────────┤
│  [头像] CEO                                                               │
│    设计师，我希望你看一下最新的落地页视觉，在这一版上把主 CTA 字号提升 2 级。│  dialogue box
│                                                 ↓  ▼ 空格继续              │  高 120px
└───────────────────────────────────────────────────────────────────────────┘

Left  260px (可折叠到 52px)
Canvas 自适应（min 720px）
Right 320px (可折叠到 52px)
```

### 4.2 响应式断点

| 宽度 | 处理 |
|---|---|
| ≥ 1440px | 完整三列 |
| 1200-1440 | 右栏 280px |
| 960-1200 | 左右栏自动折叠为竖条（只显示图标） |
| < 960 | **显示 "请用更大屏幕体验"提示**（剧场不支持移动端，红线） |

### 4.3 全屏模式

- header 右侧"全屏"按钮 → `requestFullscreen()` 于 shell 容器
- ESC 退出全屏
- 全屏状态下 header 自动隐藏，鼠标移到顶部 60px 区域重新浮现

---

## 5. 组件规格

### 5.1 TaskPanel（左栏）

```
┌────────────────────────────┐
│ ≡  公司任务               X│  header：折叠按钮 + 标题 + 展开切换
├────────────────────────────┤
│ ▼ 进行中（3）              │  section 标题可折叠
│ ┌────────────────────────┐ │
│ │ 优化促销页 A/B 测试    │ │  task 卡片
│ │ 🧑 产品经理·小梅       │ │  负责人 avatar + 名字（用 Lucide User icon）
│ │ ── 预计今日完成        │ │
│ └────────────────────────┘ │
│ ┌────────────────────────┐ │
│ │ 双十一商品上架         │ │
│ │ 🧑 运营·李姐           │ │
│ │ ── 进度 60%            │ │
│ └────────────────────────┘ │
│ ...                        │
├────────────────────────────┤
│ ▶ 已完成（7）              │  折叠
├────────────────────────────┤
│ ▶ 未开始（2）              │
└────────────────────────────┘
```

**交互**：
- 卡片 hover：accent 左边框
- 卡片 click：Phaser 画布里高亮对应员工（加一圈发光环 2 秒）
- 数据源：TanStack Query(`/api/tasks?tenantId`) + SSE `task.status-changed`

### 5.2 ConversationPanel（右栏）

```
┌────────────────────────────┐
│ 会话管理                X  │
├────────────────────────────┤
│ 对话 · 3                   │  分段标题
│ ┌────────────────────────┐ │
│ │ CEO → 设计师·阿彩       │ │
│ │ "方案调整"              │ │
│ │ 15:32 · 6 条消息        │ │
│ └────────────────────────┘ │
│ ...                        │
├────────────────────────────┤
│ 会议纪要 · 2               │
│ ┌────────────────────────┐ │
│ │ 讨论双十一运营策略     │ │
│ │ CEO + 4 参与者          │ │
│ │ 14:58 · 已完成          │ │
│ │ [查看报告 →]            │ │  按钮
│ └────────────────────────┘ │
└────────────────────────────┘
```

**交互**：
- 对话条目点击 → 弹 Drawer 展开完整对话历史
- 会议条目点击 → 弹 Drawer 展开会议报告（结构化：摘要/决议/行动项/分歧）

### 5.3 DialogueBox（底栏，口袋妖怪式）

```
╔══════════════════════════════════════════════════════════════════════════╗
║                                                                          ║
║  ┌────┐                                                                  ║
║  │🧑  │  设计师·阿彩                                                      ║
║  └────┘                                                                  ║
║   CEO，落地页主 CTA 已经调到 40px 了，但面积太大会压到 Hero 图。         ║
║   建议改成 36px + 增强 contrast。                                   ▼   ║
║                                                                          ║
╚══════════════════════════════════════════════════════════════════════════╝
```

**规格**：
- 高度：120px（固定）
- 背景：`--color-theater-bg-elevated` + 2px 边框 `--color-theater-accent`
- 像素圆角 `radius-theater-sm`
- 左下角：说话者 48×48 avatar + 名字（accent 色）
- 主文字区：`font-theater-dialogue` 等宽字，逐字打字机效果（motion Typewriter，速度 30 字/秒可配置）
- 右下角：▼ 三角等待指示器（打字完成时出现，未完成时隐藏），空格键关闭

**交互**：
- 打字进行中：空格 = 跳过打字直接显示全文
- 打字完成：空格 = 关闭对话；ESC = 关闭
- 按 E 继续：如果 agent 回复还有下一段，空格翻页
- 关闭时 DialogueBox fade-out 200ms

### 5.4 MeetingDiscussionPanel（右栏"会议模式"切换视图）

会议进行中时，右栏切换到此视图：

```
┌────────────────────────────┐
│ 讨论双十一运营策略         │  topic 大标题
│ 参与者：🧑🧑🧑🧑🧑         │  avatar 圈，讨论中的人会脉冲黄绿边框
│ ━━━━━━━━━━━━━━━━━━        │  进度条
├────────────────────────────┤
│ 🧑 销售 VP                 │
│   我们需要把主力爆品的预售│  打字机流式
│   提前到 10.25，给搜索权   │
│   重预热时间...            │
│ ────────────────────────── │
│ 🧑 运营 VP                 │
│   同意，但仓储能否跟上？   │
│   上周物流链路演练还有 2   │
│   个环节卡壳...            │
│ ────────────────────────── │
│ ...                        │
├────────────────────────────┤
│ [等待讨论完成]             │  底部 status
└────────────────────────────┘
```

会议完成后,**同一张"进行中会议"卡片内容切换**(不新增独立节点),标题从"进行中: {topic}"变成"★ 会议报告: {topic}",accent 边框保留:

```
┌────────────────────────────┐
│ ★ 会议报告: {topic}        │  accent 边框
├────────────────────────────┤
│ 摘要                       │
│ 决定提前预售到 10.25,并... │
├────────────────────────────┤
│ 决议                       │
│ ✓ 预售提前 3 天            │  绿色 = agreed
│ ✗ 仓储链路演练待二次评审   │  灰色 = not agreed
├────────────────────────────┤
│ 行动项                     │
│ • 张三 — 启动预售 10.25    │  bold 责任人 + 描述
│   截止: 2026-04-30          │  灰小字 deadline
├────────────────────────────┤
│ 分歧                       │
│ ⚠ 李四 — 服务压力未测      │  warning 黄
├────────────────────────────┤
│        [收起]              │  折叠 → 进历史会议条目
└────────────────────────────┘
```

**iter v4.10 设计漂移**(原"右栏顶部滑入独立卡片" → 改为"嵌入同一卡片切换内容"):
- 原因: 符合全局规则"导航 ≠ 展示更多信息",用户注意力锚点已经在那张卡上
- 新组件: `MeetingReportContent.tsx` 渲染 4 字段(摘要 / 决议 / 行动项 / 分歧)
- 收起按钮(非"X 关闭"): `clearMeeting()` → 卡片消失,该 topic 落到下方"历史会议"条目
- 取消"保存 artifact"按钮: 报告 JSON 自动入库(`theater_meetings.report_artifact_id` 字段实存完整 JSON,字段名误导,留待后续 iter 重命名)
- 范围外 follow-up: "派发行动项"按钮(转 task)、历史会议点击展开报告

### 5.5 TopicInputModal（S1 触发）

CEO 走到会议室中心桌触发点后弹出：

```
        ┌──────────────────────────────────┐
        │  发起本次会议的主题              │
        │  ─────────────────────────       │
        │                                  │
        │  [ 例如：讨论 Q2 SEO 策略     ]  │  textarea 2 行
        │                                  │
        │                                  │
        │              [取消]  [开始会议]  │
        └──────────────────────────────────┘
```

- 键入 3-60 字 → 启用"开始会议"
- 提交后 modal 收起，右栏切换会议模式，Phaser 开始 agent 寻路动画

### 5.6 WhipCursor（CEO 特权 UI）

- CEO 登录后，`document.body` 加 `.theater-whip-mode` class
- `.theater-whip-mode { cursor: url('/theater/cursors/whip.png') 4 4, auto; }`
- hover 到员工 sprite 时：cursor 换成 `whip-active.png`（鞭子头略抬起）
- 点击时：短促抖动动画（CSS keyframes `whip-snap`）+ 发出 `nudge:request` 事件

### 5.7 ScenarioTrigger（悬浮演示控制）

演示用快捷按钮（右下角浮层）：

```
                                     ┌──────┐
                                     │ ★    │  召集会议（走到会议室也触发）
                                     ├──────┤
                                     │ 🔥   │  模拟"过劳员工走向 CEO"
                                     ├──────┤
                                     │ 📼   │  预录 transcript 回放（fail-safe）
                                     └──────┘
```

仅在 query param `?demo=1` 时显示。正常使用时隐藏。

---

## 6. 交互状态总图

### 6.1 CEO 玩家角色状态

```
IDLE ──(WASD 按下)──▶ WALKING ──(松开)──▶ IDLE
IDLE ──(靠近 agent 按 E)──▶ DIALOGUE（冻结移动）
WALKING ──(撞墙/桌)──▶ IDLE（物理阻挡）
```

### 6.2 NPC agent 荧光状态

```
idle（灭）
  ↓ 有任务分配
working（稳定黄 #F4C430, alpha 0.7）
  ↓ 进入会议
discussing（脉冲黄绿 #9BE564, alpha 0.4 ↔ 1.0 @ 1Hz）
  ↓ 会议结束，无任务
idle
─ 任何时刻若触发过劳 ──▶ overloaded（稳定红 #EF4444, alpha 0.8）
```

### 6.3 会议完整状态机

```
S0 未开始 ──(POST meeting)──▶ S1 gathering（agent 寻路中）
S1 ──(全员到位)──▶ S2 discussing（6 轮对话 + SSE 流式）
S2 ──(6 轮结束)──▶ S3 reporting（reportAgent 生成）
S3 ──(报告入库)──▶ S4 completed（报告卡片展示 + 参与者返回工位）
```

---

## 7. 动画与过渡规范

| 场景 | 动画 | 时长 | 函数 |
|---|---|---|---|
| DialogueBox 弹出 | translateY + fade | 200ms | ease-out |
| DialogueBox 关闭 | translateY + fade | 150ms | ease-in |
| 任务卡片 click → 游戏里高亮角色 | 发光环扩散 → 消失 | 2000ms | custom Tween |
| 荧光脉冲 | alpha 脉冲 | 1000ms | sin-wave loop |
| 鞭打命中 | target sprite body 1.5x + shake + exclaim | 300ms shake, 3s speed | spring |
| 寻路 step | sprite position tween + anim.play walk | 每 tile 200ms | linear |
| 会议报告卡弹入 | translateY(-100%) → 0 + fade | 400ms | spring |
| 翻页/换屏 | 不做页面跳转——剧场单页 | — | — |

---

## 8. 图标使用（红线 6 合规）

**图标库**：Lucide React（已装 `lucide-react@0.469.0`）

**允许使用范围**：所有 React JSX 的图标插图

**禁止**：JSX 文本节点 / template 字符串中的 emoji unicode（任何方位——按钮、提示、placeholder、title、aria-label）

**白名单**（允许 emoji）：
- `i18n/messages/*.json` 的 value（最终用户可见文案）
- TypeScript/TSX 注释
- UGC 内容（用户输入保留原样）
- 本设计文档和其他 markdown 文档

**剧场常用图标映射**：

| 场景 | Lucide 图标 |
|---|---|
| 任务 - 进行中 | `Loader` |
| 任务 - 已完成 | `CheckCircle2` |
| 任务 - 未开始 | `Circle` |
| 对话历史 | `MessageSquare` |
| 会议纪要 | `FileText` |
| 翻页指示 | `ChevronDown` |
| 全屏 | `Maximize2` / `Minimize2` |
| 设置 | `Settings` |
| 退出 | `LogOut` |
| 展开/折叠 | `PanelLeft` / `PanelRight` |
| 员工头像 fallback | `User` / `UserCircle` |
| 报告保存 | `Bookmark` |
| 演示触发 | `Star`, `Flame`, `Video` |

---

## 9. 无障碍（a11y）

- 所有交互元素支持键盘聚焦（tabindex）
- DialogueBox 对当前说话文本加 `aria-live="polite"`
- 鞭子光标降级：用户系统禁用自定义 cursor 时用 `cursor: crosshair` 备选
- 色盲友好：荧光状态除颜色外，也通过**形状**区分（讨论=脉冲；工作=稳定；过劳=闪烁更快）
- 最小触摸目标 32×32（即使是桌面端也方便点击）

---

## 10. 性能预算

| 指标 | 目标 |
|---|---|
| 首次加载（冷启动）到可交互 | < 3s（L4G 网络） |
| 剧场 FPS（30 角色同场） | ≥ 50 |
| DialogueBox 弹出延迟 | < 100ms |
| 任务面板 SSE 事件到 UI 更新 | < 500ms |
| 打字效果流畅 | 无掉帧（30 字/秒下） |
| 内存占用 | < 200MB（单场景） |

---

## 11. 剧场专属 CSS 命名空间

所有剧场样式必须包在 `<div class="theater-root" data-theme="theater">` 内，scope 到该子树：

```css
.theater-root { ... }
.theater-root .panel-task { ... }
.theater-root .panel-conversation { ... }
.theater-root .dialogue-box { ... }
```

避免污染主应用其他页面的 shadcn 样式。

---

**Phase 3 UI 设计完成。** 下一阶段：`autodev-api` 生成 API 详细规范。
