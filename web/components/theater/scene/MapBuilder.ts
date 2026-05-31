import * as Phaser from 'phaser';
import floorDiamondsJson from '../../../scripts/theater/floor-diamonds.json';

// 每张房间 PNG 的地板菱形（归一化到 PNG 尺寸）
// 由 detect-floor-diamonds.mjs 生成：八边形 silhouette 底 2 边 → 镜像 → 完整菱形
const FLOOR_DIAMONDS_NORM = floorDiamondsJson as Record<
  string,
  { cx: number; cy: number; hw: number; hh: number }
>;

export const TILE = 16;
// v4.4: 菱形按"房间可见八边形"包裹 + 整体右移 2 tile
// - 32 个房间边中点仍都在菱形内（最紧 warehouse 底边中点 8.3% 余量）
// - 房间矩形角允许伸出菱形（视觉上是透明像素，无影响）
// - 菱形中心移到 (32.5, 15.5)，map = 65 × 31（diamond 顶点离图边 2.5 tile 左右、0.5 上下）
export const MAP_COLS = 65;
export const MAP_ROWS = 31;

// 菱形几何（tile 单位）
export const DIAMOND_CX = 32.5;
export const DIAMOND_CY = 15.5;
export const DIAMOND_HALF_W = 30;
export const DIAMOND_HALF_H = 15;

export type RoomBounds = {
  id: string;
  nameZh: string;
  x: number;
  y: number;
  w: number;
  h: number;
  centerTile: { x: number; y: number };
  workstations: Array<{ x: number; y: number }>;
  meetingChairs?: Array<{ x: number; y: number }>;
};

// 砖砌错位 2-3-3，整体平移到 cluster 中心 = (30.5, 15.5)
// Row 1 (y=7..14, +5 横错): CEO(18) | Meeting(28)
// Row 2 (y=12..19, 基准):   Operations(13) | Marketing(23) | Tech(33)
// Row 3 (y=17..24, +5 横错): Product(18) | Service(28) | Warehouse(38)
export const ROOM_LAYOUT: RoomBounds[] = [
  // Row 1
  {
    id: 'ceo_office',
    nameZh: 'CEO 办公室',
    x: 18, y: 7, w: 10, h: 7,
    centerTile: { x: 23, y: 10 },
    workstations: [{ x: 23, y: 10 }],
  },
  {
    id: 'meeting_room',
    nameZh: '会议室',
    x: 28, y: 7, w: 10, h: 7,
    centerTile: { x: 33, y: 10 },
    workstations: [],
    meetingChairs: [
      { x: 30, y: 9 }, { x: 32, y: 9 }, { x: 34, y: 9 }, { x: 36, y: 9 },
      { x: 30, y: 12 }, { x: 32, y: 12 }, { x: 34, y: 12 }, { x: 36, y: 12 },
    ],
  },
  // Row 2
  {
    id: 'operations',
    nameZh: '运营部',
    x: 13, y: 12, w: 10, h: 7,
    centerTile: { x: 18, y: 15 },
    workstations: [{ x: 16, y: 15 }, { x: 20, y: 15 }],
  },
  {
    id: 'marketing',
    nameZh: '营销部',
    x: 23, y: 12, w: 10, h: 7,
    centerTile: { x: 28, y: 15 },
    workstations: [{ x: 26, y: 15 }, { x: 30, y: 15 }],
  },
  {
    id: 'tech',
    nameZh: '技术部',
    x: 33, y: 12, w: 10, h: 7,
    centerTile: { x: 38, y: 15 },
    workstations: [{ x: 36, y: 15 }, { x: 40, y: 15 }],
  },
  // Row 3
  {
    id: 'product',
    nameZh: '产品部',
    x: 18, y: 17, w: 10, h: 7,
    centerTile: { x: 23, y: 20 },
    workstations: [{ x: 21, y: 20 }, { x: 25, y: 20 }],
  },
  {
    id: 'service',
    nameZh: '客服部',
    x: 28, y: 17, w: 10, h: 7,
    centerTile: { x: 33, y: 20 },
    workstations: [{ x: 31, y: 20 }, { x: 35, y: 20 }],
  },
  {
    id: 'warehouse',
    nameZh: '仓储部',
    x: 38, y: 17, w: 10, h: 7,
    centerTile: { x: 43, y: 20 },
    workstations: [{ x: 41, y: 20 }, { x: 45, y: 20 }],
  },
];

const TILE_FLOOR = 0;

export type BuildResult = {
  grid: number[][];
  walkableTiles: number[];
  rooms: RoomBounds[];
  obstacles: Phaser.GameObjects.GameObject[];
};

function isInDiamondPx(px: number, py: number): boolean {
  const dx = Math.abs(px - DIAMOND_CX * TILE) / (DIAMOND_HALF_W * TILE);
  const dy = Math.abs(py - DIAMOND_CY * TILE) / (DIAMOND_HALF_H * TILE);
  return dx + dy <= 1.0;
}

export class MapBuilder {
  static build(scene: Phaser.Scene): BuildResult {
    const grid: number[][] = Array.from({ length: MAP_ROWS }, () =>
      Array.from({ length: MAP_COLS }, () => TILE_FLOOR),
    );
    const obstacles: Phaser.GameObjects.GameObject[] = [];

    const cxPx = DIAMOND_CX * TILE;
    const cyPx = DIAMOND_CY * TILE;
    const hwPx = DIAMOND_HALF_W * TILE;
    const hhPx = DIAMOND_HALF_H * TILE;

    // ====== 第 1 层：corridor 地板 ======
    if (scene.textures.exists('corridor_floor')) {
      // tileSprite 只覆盖菱形 bbox（Phaser 4 WebGL 不支持 GeometryMask，直接靠下面 4 三角形遮罩剪成菱形）
      scene.add
        .tileSprite(cxPx - hwPx, cyPx - hhPx, hwPx * 2, hhPx * 2, 'corridor_floor')
        .setOrigin(0, 0)
        .setDepth(-100);

      // 4 个黑色三角形覆盖菱形外的 bbox 4 角，把矩形地板"裁"成菱形外观
      const bgColor = 0x0d0c0a;
      const occluder = scene.add.graphics().setDepth(-99);
      occluder.fillStyle(bgColor, 1);
      const bboxL = cxPx - hwPx;
      const bboxT = cyPx - hhPx;
      const bboxR = cxPx + hwPx;
      const bboxB = cyPx + hhPx;
      occluder.fillPoints(
        [
          new Phaser.Math.Vector2(bboxL, bboxT),
          new Phaser.Math.Vector2(cxPx, bboxT),
          new Phaser.Math.Vector2(bboxL, cyPx),
        ],
        true,
      );
      occluder.fillPoints(
        [
          new Phaser.Math.Vector2(cxPx, bboxT),
          new Phaser.Math.Vector2(bboxR, bboxT),
          new Phaser.Math.Vector2(bboxR, cyPx),
        ],
        true,
      );
      occluder.fillPoints(
        [
          new Phaser.Math.Vector2(bboxR, cyPx),
          new Phaser.Math.Vector2(bboxR, bboxB),
          new Phaser.Math.Vector2(cxPx, bboxB),
        ],
        true,
      );
      occluder.fillPoints(
        [
          new Phaser.Math.Vector2(bboxL, cyPx),
          new Phaser.Math.Vector2(cxPx, bboxB),
          new Phaser.Math.Vector2(bboxL, bboxB),
        ],
        true,
      );
    }

    // ====== 菱形 outline ======
    const outline = scene.add.graphics().setDepth(-95);
    outline.lineStyle(2, 0xf4f3ee, 0.7);
    outline.strokePoints(
      [
        new Phaser.Math.Vector2(cxPx, cyPx - hhPx),
        new Phaser.Math.Vector2(cxPx + hwPx, cyPx),
        new Phaser.Math.Vector2(cxPx, cyPx + hhPx),
        new Phaser.Math.Vector2(cxPx - hwPx, cyPx),
      ],
      true,
    );

    // ====== 第 2 层：每间房间背景图 + 标签 ======
    for (const room of ROOM_LAYOUT) {
      const bgKey = `bg_${room.id}`;
      const roomPxX = room.x * TILE;
      const roomPxY = room.y * TILE;
      const roomPxW = room.w * TILE;
      const roomPxH = room.h * TILE;
      const roomDepth = -90 + room.y * 0.01;

      if (scene.textures.exists(bgKey)) {
        scene.add
          .image(roomPxX, roomPxY, bgKey)
          .setOrigin(0, 0)
          .setDisplaySize(roomPxW, roomPxH)
          .setDepth(roomDepth);
      } else {
        scene.add
          .rectangle(roomPxX, roomPxY, roomPxW, roomPxH, MapBuilder.fallbackColorForRoom(room.id))
          .setOrigin(0, 0)
          .setDepth(roomDepth);
      }

      const labelX = (room.x + room.w / 2) * TILE;
      const labelY = (room.y + 0.5) * TILE;
      const label = scene.add
        .text(labelX, labelY, room.nameZh, {
          fontFamily: 'Inter, "PingFang SC", "Microsoft YaHei", sans-serif',
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#f4f3ee',
          backgroundColor: 'rgba(13,12,10,0.85)',
          padding: { x: 6, y: 3 },
        })
        .setOrigin(0.5, 0.5)
        .setDepth(-30);
      // 关键：Text 默认 resolution=1，camera zoom 2× 后会插值模糊
      // setResolution(3) 让 text texture 以 3× 分辨率烘焙，被 zoom 放大也清晰
      label.setResolution(3);
    }

    // ====== 物理:菱形 4 条边作为 angled wall(外层 cluster 菱形)======
    // 重要:Phaser Arcade 物理是轴对齐 AABB,旋转 rect 的 AABB 会比 rect 本身大很多
    // (旋转 26.57° 时 AABB 厚度 ≈ length×0.447 + thickness×0.894,长边会产生大量幽灵碰撞 = 空气墙)
    // 修复:把每条边切成 SEGMENTS_PER_EDGE 段,每段 length 缩小 → AABB 厚度大幅减小
    const SEGMENTS_PER_EDGE = 4;
    const outerEdges: Array<{ x1: number; y1: number; x2: number; y2: number }> = [
      { x1: cxPx, y1: cyPx - hhPx, x2: cxPx + hwPx, y2: cyPx },
      { x1: cxPx + hwPx, y1: cyPx, x2: cxPx, y2: cyPx + hhPx },
      { x1: cxPx, y1: cyPx + hhPx, x2: cxPx - hwPx, y2: cyPx },
      { x1: cxPx - hwPx, y1: cyPx, x2: cxPx, y2: cyPx - hhPx },
    ];
    for (const edge of outerEdges) {
      for (let i = 0; i < SEGMENTS_PER_EDGE; i++) {
        const t1 = i / SEGMENTS_PER_EDGE;
        const t2 = (i + 1) / SEGMENTS_PER_EDGE;
        MapBuilder.addAngledWall(
          scene,
          {
            x1: edge.x1 + (edge.x2 - edge.x1) * t1,
            y1: edge.y1 + (edge.y2 - edge.y1) * t1,
            x2: edge.x1 + (edge.x2 - edge.x1) * t2,
            y2: edge.y1 + (edge.y2 - edge.y1) * t2,
          },
          obstacles,
        );
      }
    }

    // ====== 房间背墙物理:floor diamond NW + NE 边各自向上平移 wall_h 形成的 2 个平行四边形 ======
    // 这才是 iso 真正的背墙体积(不是 floor 上方整片矩形)。
    // wall_h = (cy_norm - hh_norm) * room.h —— floor 上沿到房间顶部的高度。
    // 透明角 (PNG flood-fill clip 后) 自然不在这两个平行四边形内 → 不挡 brick stagger 重叠区。
    for (const room of ROOM_LAYOUT) {
      const fd = MapBuilder.computeFloorDiamondTiles(room);
      if (!fd) continue;
      MapBuilder.regenerateWorkstations(room, fd);

      const norm = FLOOR_DIAMONDS_NORM[room.id];
      const wallH = (norm.cy - norm.hh) * room.h; // tile units

      for (let dy = 0; dy < room.h; dy++) {
        for (let dx = 0; dx < room.w; dx++) {
          const tx = room.x + dx;
          const ty = room.y + dy;
          const tcx = tx + 0.5;
          const tcy = ty + 0.5;
          if (MapBuilder.isInBackWall(tcx, tcy, fd, wallH)) {
            const wall = scene.add
              .rectangle(tx * TILE + TILE / 2, ty * TILE + TILE / 2, TILE, TILE, 0xff0000, 0)
              .setOrigin(0.5, 0.5);
            scene.physics.add.existing(wall, true);
            obstacles.push(wall);
            // 同步标记 grid → A* pathfinder 也避开,NPC 不再穿墙
            if (ty >= 0 && ty < MAP_ROWS && tx >= 0 && tx < MAP_COLS) {
              grid[ty][tx] = 1;
            }
          }
        }
      }
    }

    for (let y = 0; y < MAP_ROWS; y++) {
      for (let x = 0; x < MAP_COLS; x++) {
        const px = (x + 0.5) * TILE;
        const py = (y + 0.5) * TILE;
        if (!isInDiamondPx(px, py)) grid[y][x] = 1;
      }
    }

    return { grid, walkableTiles: [TILE_FLOOR], rooms: ROOM_LAYOUT, obstacles };
  }

  /** 计算某房间的地板菱形（tile 坐标） */
  private static computeFloorDiamondTiles(
    room: RoomBounds,
  ): { cx: number; cy: number; hw: number; hh: number } | null {
    const norm = FLOOR_DIAMONDS_NORM[room.id];
    if (!norm) return null;
    return {
      cx: room.x + norm.cx * room.w,
      cy: room.y + norm.cy * room.h,
      hw: norm.hw * room.w,
      hh: norm.hh * room.h,
    };
  }

  /** debug 用:对外暴露 floor diamond 计算 */
  static computeFloorDiamondTilesPublic(
    room: RoomBounds,
  ): { cx: number; cy: number; hw: number; hh: number } | null {
    return MapBuilder.computeFloorDiamondTiles(room);
  }

  /** 判断 tile 中心是否在背墙平行四边形内
   *  - NW 平行四边形:floor NW 边(从 (cx-hw, cy) 到 (cx, cy-hh))向上平移 wallH 形成
   *  - NE 平行四边形:floor NE 边(从 (cx, cy-hh) 到 (cx+hw, cy))向上平移 wallH 形成
   *  - 透明角 / floor 区域 / 房间下半 都自动不在内 */
  private static isInBackWall(
    tcx: number,
    tcy: number,
    fd: { cx: number; cy: number; hw: number; hh: number },
    wallH: number,
  ): boolean {
    // NW: 参数 s ∈ [0,1] 沿 NW 边走;t ∈ [0,1] 是垂直平移量
    // 边上 y(s) = cy - s*hh,墙内 y 在 [y(s) - wallH, y(s)]
    const sNW = (tcx - (fd.cx - fd.hw)) / fd.hw;
    if (sNW >= 0 && sNW <= 1) {
      const edgeY = fd.cy - sNW * fd.hh;
      if (tcy <= edgeY && tcy >= edgeY - wallH) return true;
    }
    // NE: s ∈ [0,1] 从 (cx, cy-hh) 到 (cx+hw, cy)
    // 边上 y(s) = (cy - hh) + s*hh
    const sNE = (tcx - fd.cx) / fd.hw;
    if (sNE >= 0 && sNE <= 1) {
      const edgeY = fd.cy - fd.hh + sNE * fd.hh;
      if (tcy <= edgeY && tcy >= edgeY - wallH) return true;
    }
    return false;
  }

  /** 重新生成 workstations / meetingChairs（mutate room）
   *  策略（以 ROOM 几何为基础，无需依赖 floor 检测）：
   *  - cx_room = room.x + w/2，cy_lower = room.y + 5（h=7 房间下部，避免角色头进背墙区）
   *  - 部门房 2 ws：cx ± 2，单行（间距 4 tile，scale 0.4 角色宽 3.2 tile，0.8 tile 间隙不重叠）
   *  - CEO 1 ws：cx, cy_lower
   *  - 会议室 8 椅：2 行 × 4 列，cx ± (3, 1)，y = cy_lower 与 cy_lower-1 */
  private static regenerateWorkstations(
    room: RoomBounds,
    _fd: { cx: number; cy: number; hw: number; hh: number },
  ): void {
    const round = (v: number) => Math.round(v);
    const cx = round(room.x + room.w / 2);
    const cyLower = room.y + Math.round(room.h * 0.7); // h=7 → +5

    if (room.id === 'meeting_room') {
      const chairs: Array<{ x: number; y: number }> = [];
      const xOffsets = [-3, -1, 1, 3];
      const yRows = [cyLower - 1, cyLower];
      for (const ry of yRows) {
        for (const dx of xOffsets) {
          chairs.push({ x: cx + dx, y: ry });
        }
      }
      room.meetingChairs = chairs;
      room.workstations = [];
      return;
    }
    if (room.id === 'ceo_office') {
      room.workstations = [{ x: cx, y: cyLower }];
      return;
    }
    // 部门房：2 张工位（左右），间距 ±1，y 上移 1 → 双人靠近 + 上移
    room.workstations = [
      { x: cx - 1, y: cyLower - 1 },
      { x: cx + 1, y: cyLower - 1 },
    ];
  }

  /** 在两点之间加一段 angled rect 作为静态物理碰撞边 */
  private static addAngledWall(
    scene: Phaser.Scene,
    edge: { x1: number; y1: number; x2: number; y2: number },
    obstacles: Phaser.GameObjects.GameObject[],
  ): void {
    const midX = (edge.x1 + edge.x2) / 2;
    const midY = (edge.y1 + edge.y2) / 2;
    const length = Math.sqrt((edge.x2 - edge.x1) ** 2 + (edge.y2 - edge.y1) ** 2);
    const angle = Math.atan2(edge.y2 - edge.y1, edge.x2 - edge.x1);
    // 厚度 TILE/4(原 TILE/2)进一步压缩 AABB 包围盒,配合分段调用减少空气墙
    const wall = scene.add
      .rectangle(midX, midY, length, TILE / 4, 0xff0000, 0)
      .setOrigin(0.5, 0.5);
    wall.setRotation(angle);
    scene.physics.add.existing(wall, true);
    obstacles.push(wall);
  }

  private static fallbackColorForRoom(id: string): number {
    const colors: Record<string, number> = {
      ceo_office: 0x6b4d2c,
      meeting_room: 0x4a4a5a,
      operations: 0x2d3a52,
      product: 0x4d3d2a,
      tech: 0x282838,
      marketing: 0x5a3d4a,
      service: 0x3a4d3a,
      warehouse: 0x4a4232,
    };
    return colors[id] ?? 0x4a3a2a;
  }
}
