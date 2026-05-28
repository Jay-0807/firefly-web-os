# 萤火虫剧场 — 素材生产清单（最终版）

> 创建时间：2026-04-25
> Style reference seed: `2866ca4f-895d-4acc-af34-e061b767855e` (CEO v2)
> 模式：PixelLab Pro mode（8 方向 + AI 自由生成）

---

## 1. 人物（10 人，男女 5:5，破刻板印象）

| # | id | 角色 | 性别 | 年龄 | 关键造型 | 触角 | 翅膀 | 发光 |
|---|---|---|---|---|---|---|---|---|
| 1 | ceo | CEO | 男 | 30+ | 深蓝西装 + 橙色口袋巾 + 深棕短发 | ❌ | ✅ | ✅ |
| 2 | coo | COO 运营 VP | 女 | 20+ | 干练短发 + 灰马甲 + 平板 | ✅ | ✅ | ✅ |
| 3 | ops | 运营专员 | 男 | 20+ | 蓝衬衫 + 头戴耳机 + 数据夹 | ✅ | ✅ | ✅ |
| 4 | pm | 产品经理 | 女 | 20+ | 彩色衬衫 + 工牌 + 便签笔 | ✅ | ✅ | ✅ |
| 5 | designer | 设计师 | 男 | 20+ | 彩色染发 + 大毛衣 + 耳机挂脖 | ✅ | ✅（更艳） | ✅ |
| 6 | cto | CTO 技术 VP | 女 ⭐ | 20-30 | 黑卫衣 + 眼镜 + 笔记本背包 | ✅ | ✅ | ✅ |
| 7 | engineer | 工程师 | 男 | 20+ | 印花 T 恤 + 牛仔裤 + 运动鞋 | ✅ | ✅ | ✅ |
| 8 | marketer | 营销经理 | 女 ⭐ | 20+ | 亮色西装 + 领结 + 咖啡杯 | ✅ | ✅ | ✅ |
| 9 | service | 客服主管 | 男 ⭐ | 20+ | 浅色衬衫 + 耳麦 + 工牌 | ✅ | ✅ | ✅ |
| 10 | warehouse | 物流经理 | 女 ⭐ | 20+ | 工装马甲 + 安全帽 + 装运板 | ✅ | ✅ | ✅ |

⭐ = 主动破除刻板印象设定

## 2. 动画（每角色 2 套）

| 动画 ID | 用途 |
|---|---|
| `walk` | 寻路、走动 |
| `breathing-idle` | 站立呆立（休息 + 工作共用，靠荧光区分） |

**萤光状态机**（Phaser overlay，**不消耗 PixelLab**）：
- 🌑 熄灭 = 休息
- 🟡 黄稳 = 工作
- 🟢 黄绿脉冲 = 讨论
- 🔴 红 = 过劳

## 3. 场景 tileset（8 房间 × 2 = 16）

| 房间 | floor | wall |
|---|---|---|
| ceo_office | 暖木地板 | 橙调墙 + 奖杯架 |
| meeting_room | 商务地毯 | 白板墙 |
| operations | 冷蓝地板 | 数据屏墙 |
| product | 暖木地板 | 便签 + 用户旅程墙 |
| tech | 暗色地砖 | 机架海报墙 |
| marketing | 暖光地板 | 创意拼贴墙 |
| service | 柔米地毯 | 笑脸海报墙 |
| warehouse | 工业混凝土 | 货架墙 |

## 4. 主题家具/装饰（36 件）

| 房间 | 物件 |
|---|---|
| ceo_office (6) | mahogany_desk, leather_sofa, trophy_case, tall_bookshelf, executive_chair, decorative_globe |
| meeting_room (6) | long_conference_table, ergonomic_meeting_chair, whiteboard, projector_screen, water_pitcher_set, wall_clock |
| operations (4) | dual_monitor_desk, kanban_board, kpi_screen_wall, data_flowchart_frame |
| product (4) | sketch_table, sticky_note_wall, paper_prototype_stack, designer_desk_lamp |
| tech (4) | dual_ultrawide_setup, mechanical_keyboard, server_rack_poster, snack_corner_shelf |
| marketing (4) | mood_board, campaign_poster_wall, ring_light, product_display_shelf |
| service (4) | call_screen, headset_stand, smiley_wall_poster, empathy_mirror |
| warehouse (4) | cardboard_box_stack, packaging_station, warehouse_shelf, electric_forklift |

## 5. 鼠标光标（2 个）

- whip-idle.png（32×32）
- whip-active.png（32×32）

## 6. 调度（4 波次）

| 波 | 内容 | 槽位 |
|---|---|---|
| W1 | 9 个角色 base 并行 | 9/10 |
| W2 | 20 个动画并行 | 滚动调度 |
| W3 | 16 个 tileset 并行 | 10/10 |
| W4 | 36 个 objects + 2 个 cursors 滚动 | 滚动 |

---

## 总预算
- ~394 gens × $0.005 = **~$1.97**
- ~30-40 分钟生产时间
