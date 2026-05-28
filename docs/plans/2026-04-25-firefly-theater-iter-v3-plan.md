# 萤火虫剧场 — Iter v3 详细计划（视觉重制）

> 创建：2026-04-25
> 触发：用户反馈"完全错误，看起来是粗制滥造的东西"
> 目标：达到 Steam 高分像素游戏视觉质量
> 架构：技术栈不变（Phaser 4 + Next.js + PixelLab MCP）

---

## 0. 执行原则（强制）

1. **禁用 Wang tileset 拼装**——只用整张背景图
2. **PixelLab `view` 参数全场景统一 `high top-down`**
3. **prompt 严禁写 "top-down view"**（让 view 参数说话，避免视角分裂）
4. **物理 body 强制覆盖**：每面墙边缘、每件家具，逐一 `physics.add.staticBody`
5. **生成完任何资产先视觉自审**：视角统一性 + 风格一致性

---

## 1. PixelLab 资产清单（10 个新生成）

### 1a. 8 个房间整体背景图（重头戏）

每张 = 一个房间的完整内饰俯瞰：地板 + 四面墙 + 内置装饰 一体烘焙。
PixelLab `create_map_object`，`view: "high top-down"`。

| # | id | 尺寸 (px, w×h) | prompt 关键词 |
|---|---|---|---|
| 1 | `room_ceo_office` | 256×256 | complete CEO executive office interior, mahogany hardwood floor, beige plaster walls with crown molding, large built-in bookshelf along left wall, framed art on right wall, slight golden warm lighting, oblique top-down architectural view, Stardew Valley pixel art style |
| 2 | `room_meeting_room` | 320×256 | complete formal meeting room interior, navy blue carpet floor, beige walls, large whiteboard mounted on back wall, pulled-down projector screen, a wall clock, water dispenser in corner, oblique top-down architectural view, indie pixel art |
| 3 | `room_operations` | 320×256 | complete modern operations command room, cool blue tech floor, beige walls covered with KPI dashboard screens and kanban boards, neon accent lighting, oblique top-down architectural view, indie pixel art |
| 4 | `room_product` | 288×256 | complete product design studio, warm hardwood floor, beige walls covered with sticky notes and paper prototypes, cork board on left wall, design awards displayed, oblique top-down architectural view, indie pixel art |
| 5 | `room_tech` | 288×256 | complete software engineering room, dark moody hex pattern floor, dark walls with server rack posters and ASCII art prints, RGB neon strip lighting along ceiling edges, snack shelf in corner, oblique top-down architectural view, indie pixel art |
| 6 | `room_marketing` | 320×256 | complete creative marketing studio, warm wooden floor, beige walls covered with vibrant campaign posters and mood boards, pink and yellow accent lights, photography display in corner, oblique top-down architectural view, indie pixel art |
| 7 | `room_service` | 352×256 | complete customer service center, soft pale beige carpet floor, beige walls with smiley face emoji posters, satisfaction wall display, framed customer testimonials, oblique top-down architectural view, indie pixel art |
| 8 | `room_warehouse` | 400×256 | complete warehouse fulfillment area, polished concrete floor with safety yellow line markings, gray industrial walls with tall storage shelves built in, loading dock door on right wall, hanging fluorescent lights, oblique top-down architectural view, indie pixel art |

**预算**：8 × ~$0.02 = $0.16

### 1b. 1 张走廊地板纹理（用于房间外区域）

PixelLab `create_map_object`，作为 Phaser `tileSprite` 源平铺。

| # | id | 尺寸 | prompt |
|---|---|---|---|
| 9 | `corridor_floor` | 128×128 | seamlessly tileable polished gray-beige marble corridor floor texture for office building hallway, subtle veining pattern, no visible tile grid lines, oblique top-down view, indie pixel art texture |

**预算**：$0.02

### 1c. 1 件家具重生（圆桌视角统一）

| # | id | 尺寸 | 备注 |
|---|---|---|---|
| 10 | `meeting_room__round_conference_table_v2` | 96×96 | round wooden conference table with 8 chairs around it, **OBLIQUE high top-down view (not vertical)**, pixel art, no perspective text in prompt — let view param handle |

**预算**：$0.02

### 总预算
- 10 × ~$0.02 = **~$0.20**
- Tier 2 = 10 槽 → 一波同时排队即可

### 保留不变的资产（已验收 OK）
- 10 个角色 sprite sheets（CEO + 9 员工 base/walk/idle）
- 7 件 hero 家具：`ceo_office__mahogany_desk`, `operations__dual_monitor_desk`, `product__sketch_table`（v3 已重生）, `tech__dual_ultrawide_setup`, `marketing__mood_board`（v2 重生彩色版）, `service__service_desk_call`, `warehouse__cardboard_box_stack`
- 2 个鞭子光标

### 废弃的资产（保留磁盘 backup，代码不再加载）
- 8 个 `{room}_floor.png`（room floor tilesets）
- `generic_wall.png`（wall tileset）
- `hallway_floor.png` v1 + v2（被 corridor_floor.png 替代）

---

## 2. 代码改动清单

### 2a. `web/components/theater/scene/OfficeWorldScene.ts`

**preload 改动**：
- 删除：`floor_${room.id}` × 8、`wall_generic`、`hallway_floor`
- 新增：
  ```ts
  this.load.image('corridor_floor', '/theater/assets/backgrounds/corridor_floor.png');
  for (const room of ROOM_LAYOUT) {
    this.load.image(`bg_${room.id}`, `/theater/assets/backgrounds/room_${room.id}.png`);
  }
  ```

**create 改动**：MapBuilder.build() 调用方式不变，内部重写

### 2b. `web/components/theater/scene/MapBuilder.ts`（核心重写）

```ts
static build(scene): { obstacles: GameObjects[], rooms: RoomBounds[] } {
  const obstacles: Phaser.GameObjects.GameObject[] = [];

  // 第 1 层：corridor_floor 平铺整张地图（Phaser tileSprite）
  scene.add.tileSprite(0, 0, MAP_COLS*TILE, MAP_ROWS*TILE, 'corridor_floor')
    .setOrigin(0,0).setDepth(-100);

  for (const room of ROOM_LAYOUT) {
    // 第 2 层：房间背景图，按房间尺寸缩放贴图
    const bg = scene.add.image(room.x*TILE, room.y*TILE, `bg_${room.id}`)
      .setOrigin(0,0)
      .setDisplaySize(room.w*TILE, room.h*TILE)
      .setDepth(-90);
    
    // 第 3 层：房间标签
    scene.add.text(...).setDepth(-40);
    
    // 第 4 层：墙体物理（不可见，仅 collision body）
    // 4 段墙：top, bottom, left, right
    // 在房间矩形边缘放 static rectangles，但 setVisible(false)
    const doorTile = room.doorTile;
    const wallSegments = computeWallSegmentsExcludingDoor(room, doorTile);
    for (const seg of wallSegments) {
      const wall = scene.add.rectangle(seg.x, seg.y, seg.w, seg.h, 0xff0000, 0)
        .setOrigin(0,0);
      scene.physics.add.existing(wall, true);
      obstacles.push(wall);
    }
    
    // 第 5 层：hero family object 居中 + 物理
    const objKey = `obj_${room.id}`;
    if (scene.textures.exists(objKey)) {
      const img = scene.add.image(...).setDepth(...);
      const collider = scene.add.rectangle(...,0xff0000, 0);
      scene.physics.add.existing(collider, true);
      obstacles.push(collider);
    }
  }

  return { obstacles, rooms: ROOM_LAYOUT };
}
```

**返回值变化**：从 `{grid, walkableTiles, rooms}` → `{obstacles, rooms}`（不再用 grid，因为没 tile 概念了；寻路改用 navmesh 或保留 grid 但只用于寻路逻辑）

实际上为了寻路兼容：保留 grid 计算（基于 ROOM_LAYOUT 推导），grid 仅供 EasyStar 用。

### 2c. `OfficeWorldScene.ts` 把 obstacles 接到 player collider

```ts
const map = MapBuilder.build(this);
this.physics.add.collider(this.playerCharacter.sprite, map.obstacles);
```

### 2d. 资产路径调整
新建目录 `web/public/theater/assets/backgrounds/`，存放 9 张 background PNG（8 房间 + 1 corridor）

### 2e. download-assets.mjs 增加 backgrounds 下载
扩展 asset-registry.json：
```json
{
  "room_backgrounds": {
    "ceo_office": "<id>",
    "meeting_room": "<id>",
    ...
  },
  "corridor_floor": "<id>"
}
```
脚本下载到 `public/theater/assets/backgrounds/room_*.png` 和 `corridor_floor.png`

---

## 3. 执行顺序

```
T+0   阶段 A 已完成：design.md §10.6/10.7/§5.5 + iter-v3-plan.md（本文）
      ↓
T+0   阶段 B：PixelLab 10 张资产 1 波并行排队（10 槽全开）
      ↓ 后台等约 3-5 分钟
T+0   阶段 C 并行：MapBuilder 重写 + 物理 body 接入（~30 分钟代码）
      ↓
T+5   阶段 D：下载 10 张资产到 backgrounds/
      ↓
T+5   阶段 E：typecheck + build + 跑 dev server
      ↓
T+5   阶段 F：自审清单（10.7）逐项过
      ↓
T+15  完成
```

---

## 4. 验证清单（阶段 F 必跑）

- [ ] 视觉打开 /theater 看到：
  - [ ] 8 个房间各有独特一体感背景（不是色块）
  - [ ] 房间外是真实 corridor 纹理（不是网格）
  - [ ] 圆会议桌是斜俯视（不是垂直俯视）
  - [ ] 所有家具+背景视角一致
- [ ] 物理：WASD 走到墙边停下、走到家具旁停下，不能穿过
- [ ] 路径：从 CEO 办公室门走出，能进会议室门，能进各部门门
- [ ] typecheck 0 error
- [ ] build PASS

---

## 5. 风险与应对

| 风险 | 应对 |
|---|---|
| 房间背景图尺寸严格匹配房间游戏尺寸，否则要 setDisplaySize 强拉伸（像素糊） | 预案：用 `setDisplaySize` 让 PixelLab 输出不论多少都拉到房间像素尺寸；接受轻微像素拉伸（pixelated 模式下还能看） |
| 走廊 tileSprite 平铺看到接缝 | prompt 强调 "seamlessly tileable"，且生成单张 128×128 而非多 tile |
| 物理 body 数量过多影响性能 | 每房间 4 段墙 + 1 家具 = 5 个 static body × 8 房间 = 40 个，远低于 Phaser 上限 |
| 房间背景里 PixelLab 自动加了"假家具"和我们的 hero 家具重叠 | prompt 写"with built-in fixtures only, NO loose furniture in the center"，把中央留给 hero object |

---

**确认开干？** 若是，立即进入阶段 B：10 张 PixelLab 资产并行排队。
