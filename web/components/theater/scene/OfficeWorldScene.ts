import * as Phaser from 'phaser';
import { Character, type Direction4 } from './Character';
import { MapBuilder, ROOM_LAYOUT, TILE, MAP_COLS, MAP_ROWS } from './MapBuilder';
import { Pathfinder } from './Pathfinder';
import { useTheaterStore, type EmployeeSlim } from '@/lib/theater/store';
import { getTheaterBus } from '@/lib/theater/bus';
import type { TheaterEventMap } from '@/lib/theater/bus';

const PLAYER_SPEED = 80;
const NPC_SPEED = 60;
const CAMERA_ZOOM = 2.0; // 紧凑布局后默认 zoom 调小，能多看一点房间

type ManifestCharacter = {
  id: string;
  has_walk: boolean;
  has_idle: boolean;
};

type Manifest = {
  version: number;
  characters: ManifestCharacter[];
};

const FRAMES_WALK_PER_DIR = 6;
const FRAMES_IDLE_PER_DIR = 4;

export class OfficeWorldScene extends Phaser.Scene {
  private characters = new Map<string, Character>();
  private playerEmployeeId: string | null = null;
  private playerCharacter: Character | null = null;
  private keys?: { W: Phaser.Input.Keyboard.Key; A: Phaser.Input.Keyboard.Key; S: Phaser.Input.Keyboard.Key; D: Phaser.Input.Keyboard.Key; E: Phaser.Input.Keyboard.Key };
  private pathfinder = new Pathfinder();
  private manifest: Manifest | null = null;
  private bus = getTheaterBus();
  private nearbyEmployeeId: string | null = null;
  private nearbyHintLabel: Phaser.GameObjects.Text | null = null;
  private wasEDown = false;
  private readonly INTERACT_RADIUS_PX = 32;
  private mapObstacles: Phaser.GameObjects.GameObject[] = [];
  // Step D batch-2 P3: hold the unsubscribe handle so the zustand listener
  // is released on scene shutdown/destroy. Without this, every theater
  // mount → unmount cycle leaks one listener that closes over `this.characters`.
  private storeUnsubscribe?: () => void;

  constructor() {
    super('OfficeWorld');
  }

  preload() {
    this.load.json('manifest', '/theater/manifest.json');
    // v3.1：每房间一张完整背景图（无门，3 面墙 + 底部开口）
    const ROOMS = ['ceo_office', 'meeting_room', 'operations', 'product', 'tech', 'marketing', 'service', 'warehouse'];
    for (const r of ROOMS) {
      this.load.image(`bg_${r}`, `/theater/assets/backgrounds/room_${r}.png`);
    }
    // 走廊地板用程序生成（纯色公司地毯，保证无缝平铺）
    // 鞭子动画用的 sprite(挥鞭时弹出+摇摆)
    this.load.image('whip_swing', '/theater/cursors/whip-active.png');
  }

  private buildCorridorFloorTexture() {
    if (this.textures.exists('corridor_floor')) return;
    // 24×12 tile：扁菱形，宽高比 2:1（对应 60°/120° 角度，标准 isometric）
    // 比 16×8 多 50% 像素 → 边缘锯齿减弱
    const tileW = 24;
    const tileH = 12;
    const cx = tileW / 2 - 0.5;
    const cy = tileH / 2 - 0.5;
    const halfW = tileW / 2;
    const halfH = tileH / 2;
    const gfx = this.make.graphics({ x: 0, y: 0 }, false);

    const seamColor = 0x9a9181;        // 接缝深色
    const edgeColor = 0xa9a08e;        // 边缘过渡色（基色和接缝之间）
    const tileColor = 0xb8af9d;        // 菱形主色
    const tileHighlight = 0xc4bba9;    // 顶部高光

    gfx.fillStyle(seamColor, 1);
    gfx.fillRect(0, 0, tileW, tileH);

    for (let y = 0; y < tileH; y++) {
      for (let x = 0; x < tileW; x++) {
        const distNorm = Math.abs(x - cx) / halfW + Math.abs(y - cy) / halfH;
        let color: number | null = null;
        if (distNorm <= 0.78) {
          // 完全内部：上半高光，下半主色
          color = y < tileH * 0.42 ? tileHighlight : tileColor;
        } else if (distNorm <= 0.95) {
          // 边缘过渡带：用中间色软化阶梯
          color = edgeColor;
        }
        // distNorm > 0.95 保持接缝色（不画）
        if (color !== null) {
          gfx.fillStyle(color, 1);
          gfx.fillRect(x, y, 1, 1);
        }
      }
    }
    gfx.generateTexture('corridor_floor', tileW, tileH);
    gfx.destroy();
  }

  private buildGlowTexture() {
    if (this.textures.exists('glow_orb')) return;
    const size = 24;
    const center = size / 2;
    const gfx = this.make.graphics({ x: 0, y: 0 }, false);
    for (let r = center; r > 0; r--) {
      const alpha = Math.pow(1 - r / center, 1.6);
      gfx.fillStyle(0xffffff, alpha);
      gfx.fillCircle(center, center, r);
    }
    gfx.generateTexture('glow_orb', size, size);
    gfx.destroy();
  }

  async create() {
    this.buildGlowTexture();
    this.buildCorridorFloorTexture();
    const manifest = this.cache.json.get('manifest') as Manifest;
    this.manifest = manifest;

    await this.loadCharacterSpritesFromManifest(manifest);

    const map = MapBuilder.build(this);
    this.pathfinder.setGrid(map.grid, map.walkableTiles);
    this.mapObstacles = map.obstacles;

    this.physics.world.setBounds(0, 0, MAP_COLS * TILE, MAP_ROWS * TILE);
    this.cameras.main.setBounds(0, 0, MAP_COLS * TILE, MAP_ROWS * TILE);
    this.cameras.main.setZoom(CAMERA_ZOOM);
    this.cameras.main.setBackgroundColor('#0d0c0a');
    // 像素对齐：camera scroll 到整数像素，避免文字 / 角色被插值模糊
    this.cameras.main.setRoundPixels(true);

    this.keys = this.input.keyboard!.addKeys('W,A,S,D,E') as typeof this.keys;

    this.subscribeToStore();
    this.subscribeToBus();
    this.installMeetingTrigger();
    this.installCameraControls();
    this.installDebugOverlay(map.rooms);
  }

  /** 按 P 键切换 debug 可视化:
   *  - 青色:每个房间的地板菱形(workstation 应在内)
   *  - 红色:背墙物理 collider 的 AABB(实际阻挡范围)
   *  - 黄色:workstation tile 中心
   *  - 紫色:cluster 外菱形 collider AABB */
  private installDebugOverlay(rooms: import('./MapBuilder').RoomBounds[]) {
    const layer = this.add.graphics().setDepth(9999).setVisible(false);
    const pKey = this.input.keyboard!.addKey('P');

    const draw = () => {
      layer.clear();
      // 房间地板菱形 + 背墙
      for (const room of rooms) {
        const fd = MapBuilder.computeFloorDiamondTilesPublic(room);
        if (!fd) continue;
        const fcx = fd.cx * TILE;
        const fcy = fd.cy * TILE;
        const fhw = fd.hw * TILE;
        const fhh = fd.hh * TILE;
        // 地板菱形 outline (青色)
        layer.lineStyle(1, 0x00ffff, 1);
        layer.strokePoints(
          [
            new Phaser.Math.Vector2(fcx, fcy - fhh),
            new Phaser.Math.Vector2(fcx + fhw, fcy),
            new Phaser.Math.Vector2(fcx, fcy + fhh),
            new Phaser.Math.Vector2(fcx - fhw, fcy),
          ],
          true,
        );
        // workstation tile 中心 (黄色)
        layer.fillStyle(0xffff00, 1);
        for (const ws of room.workstations) {
          layer.fillCircle(ws.x * TILE + TILE / 2, ws.y * TILE + TILE / 2, 2);
        }
      }
      // 物理 collider AABB(红色 = 房间背墙,紫色 = cluster 外围菱形)
      for (const obs of this.mapObstacles) {
        const body = (obs as Phaser.GameObjects.GameObject & {
          body?: Phaser.Physics.Arcade.StaticBody;
        }).body;
        if (!body) continue;
        const isOuter = body.width > 200; // cluster 边长很大;房间墙较短
        layer.lineStyle(1, isOuter ? 0xff00ff : 0xff0000, 0.7);
        layer.strokeRect(body.x, body.y, body.width, body.height);
      }
    };

    pKey.on('down', () => {
      const next = !layer.visible;
      layer.setVisible(next);
      if (next) draw();
      console.log(`[debug] overlay ${next ? 'on' : 'off'}`);
    });
  }

  // 鼠标拖拽 pan + 滚轮 zoom
  // - 左键空白处按住拖拽：相机平移，自动 stopFollow
  // - 滚轮：以光标为锚点缩放（标准地图 UX），zoom 范围 [0.5, 4]
  // - 点角色仍触发 character pointerdown（whip / dialogue），不冲突
  private installCameraControls() {
    let isDragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let camStartScrollX = 0;
    let camStartScrollY = 0;

    this.input.on(
      Phaser.Input.Events.POINTER_DOWN,
      (pointer: Phaser.Input.Pointer, currentlyOver: Phaser.GameObjects.GameObject[]) => {
        // 只接左键、且没点到任何 interactive 对象
        if (pointer.button !== 0) return;
        if (currentlyOver && currentlyOver.length > 0) return;
        isDragging = true;
        dragStartX = pointer.x;
        dragStartY = pointer.y;
        camStartScrollX = this.cameras.main.scrollX;
        camStartScrollY = this.cameras.main.scrollY;
        this.cameras.main.stopFollow();
      },
    );

    this.input.on(Phaser.Input.Events.POINTER_MOVE, (pointer: Phaser.Input.Pointer) => {
      if (!isDragging) return;
      const zoom = this.cameras.main.zoom;
      const dx = (dragStartX - pointer.x) / zoom;
      const dy = (dragStartY - pointer.y) / zoom;
      this.cameras.main.setScroll(camStartScrollX + dx, camStartScrollY + dy);
    });

    this.input.on(Phaser.Input.Events.POINTER_UP, () => {
      isDragging = false;
    });

    this.input.on(
      'wheel',
      (
        pointer: Phaser.Input.Pointer,
        _gameObjects: unknown,
        _deltaX: number,
        deltaY: number,
      ) => {
        const cam = this.cameras.main;
        const oldZoom = cam.zoom;
        const factor = deltaY > 0 ? 0.9 : 1.1;
        const newZoom = Phaser.Math.Clamp(oldZoom * factor, 0.5, 4);
        if (newZoom === oldZoom) return;
        // 以光标为锚点缩放：缩放前后光标对应世界坐标保持不变
        const worldX = cam.scrollX + pointer.x / oldZoom;
        const worldY = cam.scrollY + pointer.y / oldZoom;
        cam.setZoom(newZoom);
        cam.setScroll(worldX - pointer.x / newZoom, worldY - pointer.y / newZoom);
      },
    );
  }

  private busOffs: Array<() => void> = [];

  private subscribeToBus() {
    // 收到平台 SSE 推来的"会议召集"事件 → 让 NPC 寻路到会议室
    const offGather = this.bus.on('meeting:gathering', (payload) => {
      this.handleMeetingGathering(payload);
    });
    // 会议结束 → NPC 各自寻路回工位 + glow 熄灭
    const offComplete = this.bus.on('meeting:completed', () => {
      this.dispersAfterMeeting();
    });
    // 会议 transcript:让发言者头顶弹气泡,强化"小人真的在对话"的剧场感
    // 右侧 ConversationPanel 同时流式显示完整文字,两边互补
    const offTranscript = this.bus.on('meeting:transcript', (payload) => {
      this.popupSpeechBubble(payload.speakerEmployeeId, payload.chunk);
    });
    // Agent 加班申请：自动从工位寻路到 CEO 办公室
    const offOvertime = this.bus.on('overtime:walking', (payload) => {
      this.handleOvertimeWalking(payload.fromEmployeeId);
    });
    // M1 v4.11:升级 → 红色 overlay + 召唤决策人(CEO 从办公室寻路入会议室)
    const offEscalated = this.bus.on('meeting:escalated', (payload) => {
      this.handleMeetingEscalated(payload.summonedEmployeeId);
    });
    // M1 v4.11:决策记录 → 金色闪光 + 清 overlay
    const offDecided = this.bus.on('decision:recorded', () => {
      this.handleDecisionRecorded();
    });
    this.busOffs.push(offGather, offComplete, offTranscript, offOvertime, offEscalated, offDecided);
  }

  private escalationOverlay: Phaser.GameObjects.Rectangle | null = null;
  private escalationBanner: Phaser.GameObjects.Text | null = null;

  private handleMeetingEscalated(summonedEmployeeId: string) {
    const cam = this.cameras.main;
    // 1) 红色 overlay 全屏脉冲(M1 v4.11 AC-T7-6)
    if (!this.escalationOverlay) {
      const w = MAP_COLS * TILE;
      const h = MAP_ROWS * TILE;
      this.escalationOverlay = this.add
        .rectangle(w / 2, h / 2, w, h, 0xef4444, 0.18)
        .setDepth(800);
      this.tweens.add({
        targets: this.escalationOverlay,
        alpha: { from: 0.18, to: 0.32 },
        duration: 900,
        yoyo: true,
        repeat: -1,
      });
    }
    // 2) 顶部横幅(2 秒渐隐)
    this.escalationBanner = this.add
      .text(cam.scrollX + cam.width / 2 / cam.zoom, cam.scrollY + 24, '⚠️ 协商陷入死循环,正在召唤老板', {
        fontFamily: 'Inter, "PingFang SC", "Microsoft YaHei", sans-serif',
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#ffffff',
        backgroundColor: '#ef4444',
        padding: { x: 10, y: 6 },
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(2000);
    this.escalationBanner.setResolution(3);
    this.tweens.add({
      targets: this.escalationBanner,
      alpha: 0,
      delay: 2500,
      duration: 800,
      onComplete: () => {
        this.escalationBanner?.destroy();
        this.escalationBanner = null;
      },
    });
    // 3) 召唤 CEO 从办公室寻路到会议室(若已经在则跳过)
    this.summonToMeetingRoom(summonedEmployeeId);
  }

  private handleDecisionRecorded() {
    // 1) 金色闪光 (会议室中央)
    const meetingRoom = ROOM_LAYOUT.find((r) => r.id === 'meeting_room');
    if (meetingRoom) {
      const cx = (meetingRoom.x + meetingRoom.w / 2) * TILE;
      const cy = (meetingRoom.y + meetingRoom.h / 2) * TILE;
      const burst = this.add.circle(cx, cy, 30, 0xfbbf24, 0.8).setDepth(900);
      this.tweens.add({
        targets: burst,
        alpha: 0,
        scale: { from: 0.5, to: 3 },
        duration: 700,
        onComplete: () => burst.destroy(),
      });
    }
    // 2) 清红色 overlay
    if (this.escalationOverlay) {
      this.tweens.add({
        targets: this.escalationOverlay,
        alpha: 0,
        duration: 400,
        onComplete: () => {
          this.escalationOverlay?.destroy();
          this.escalationOverlay = null;
        },
      });
    }
  }

  private summonToMeetingRoom(employeeId: string) {
    const character = this.characters.get(employeeId);
    const meetingRoom = ROOM_LAYOUT.find((r) => r.id === 'meeting_room');
    if (!character || !meetingRoom?.meetingChairs) return;
    const fromTileX = Math.floor(character.sprite.x / TILE);
    const fromTileY = Math.floor(character.sprite.y / TILE);
    // 选第一张椅子(若被占可改成最近空椅,M1 简化)
    const chair = meetingRoom.meetingChairs[0];
    if (!chair) return;
    this.pathfinder.findPath({
      fromTileX,
      fromTileY,
      toTileX: chair.x,
      toTileY: chair.y,
      callback: (path) => {
        if (!path) return;
        character.walkAlongPath(path, () => {
          character.setState('discussing');
        });
      },
    });
  }

  private handleOvertimeWalking(fromEmployeeId: string) {
    const character = this.characters.get(fromEmployeeId);
    if (!character) return;
    const ceoOffice = ROOM_LAYOUT.find((r) => r.id === 'ceo_office');
    if (!ceoOffice) return;
    const fromTileX = Math.floor(character.sprite.x / TILE);
    const fromTileY = Math.floor(character.sprite.y / TILE);
    // 走到 CEO 办公室门口下方 1 格（开口位置）
    const toTileX = ceoOffice.x + Math.floor(ceoOffice.w / 2);
    const toTileY = ceoOffice.y + ceoOffice.h - 2;
    this.pathfinder.findPath({
      fromTileX, fromTileY, toTileX, toTileY,
      callback: (path) => {
        if (!path) return;
        character.walkAlongPath(path, () => {
          this.popupSpeechBubble(fromEmployeeId, '我完成了最多任务，能不能加加班费？');
        });
      },
    });
  }

  private installMeetingTrigger() {
    // CEO 走进会议室 → 触发底部 MeetingTopicBar 让 CEO 输入议题
    // 召集逻辑在 MeetingTopicBar 提交时执行（不在这里立即召集）
    const meeting = ROOM_LAYOUT.find((r) => r.id === 'meeting_room');
    if (!meeting) return;
    const cx = (meeting.x + meeting.w / 2) * TILE;
    const cy = (meeting.y + meeting.h / 2) * TILE;
    let inZone = false;
    this.events.on(Phaser.Scenes.Events.UPDATE, () => {
      if (!this.playerCharacter) return;
      const px = this.playerCharacter.sprite.x;
      const py = this.playerCharacter.sprite.y;
      const dx = Math.abs(px - cx);
      const dy = Math.abs(py - cy);
      const inside = dx < 2 * TILE && dy < 1.5 * TILE;
      if (inside && !inZone) {
        inZone = true;
        this.bus.emit('meeting:approach-room', undefined);
      } else if (!inside && inZone) {
        inZone = false;
        this.bus.emit('meeting:leave-room', undefined);
      }
    });
  }

  private handleMeetingGathering(payload: TheaterEventMap['meeting:gathering']) {
    const meetingRoom = ROOM_LAYOUT.find((r) => r.id === 'meeting_room');
    if (!meetingRoom?.meetingChairs) return;
    payload.participantIds.forEach((empId, idx) => {
      const character = this.characters.get(empId);
      const chairTile = meetingRoom.meetingChairs?.[idx];
      if (!character || !chairTile) return;
      const fromTileX = Math.floor(character.sprite.x / TILE);
      const fromTileY = Math.floor(character.sprite.y / TILE);
      // 椅子 idx 对应固定朝向(8 椅 = 2 行 × 4 列):
      //   idx 0,1 (back-left)   → 'south-east'  ↘
      //   idx 2,3 (back-right)  → 'south-west'  ↙
      //   idx 4,5 (front-left)  → 'north-east'  ↗
      //   idx 6,7 (front-right) → 'north-west'  ↖
      // 让 8 个人围坐时彼此面对面 + 朝向地板中心
      const seatDir: Direction4 =
        idx < 2 ? 'south-east' : idx < 4 ? 'south-west' : idx < 6 ? 'north-east' : 'north-west';
      this.pathfinder.findPath({
        fromTileX,
        fromTileY,
        toTileX: chairTile.x,
        toTileY: chairTile.y,
        callback: (path) => {
          if (!path) return;
          character.walkAlongPath(path, () => {
            character.setState('discussing');
            character.setDirection(seatDir);
            character.setMoving(false);
          });
        },
      });
    });
  }

  private originalSpawns = new Map<string, { x: number; y: number }>();

  private dispersAfterMeeting() {
    for (const [empId, character] of this.characters) {
      const spawn = this.originalSpawns.get(empId);
      if (!spawn) continue;
      const fromTileX = Math.floor(character.sprite.x / TILE);
      const fromTileY = Math.floor(character.sprite.y / TILE);
      if (fromTileX === spawn.x && fromTileY === spawn.y) continue;
      this.pathfinder.findPath({
        fromTileX,
        fromTileY,
        toTileX: spawn.x,
        toTileY: spawn.y,
        callback: (path) => {
          if (!path) return;
          character.walkAlongPath(path, () => {
            character.setState('idle');
          });
        },
      });
    }
  }

  private popupSpeechBubble(speakerEmployeeId: string, chunk: string) {
    const character = this.characters.get(speakerEmployeeId);
    if (!character) return;
    const display = `${character.displayName}: ${chunk.slice(0, 36)}${chunk.length > 36 ? '...' : ''}`;
    const text = this.add
      .text(character.sprite.x, character.sprite.y - 50, display, {
        fontFamily: 'Inter, "PingFang SC", "Microsoft YaHei", sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#f4f3ee',
        backgroundColor: '#0d0c0a',
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5, 1)
      .setDepth(10000);
    text.setResolution(3);
    this.tweens.add({
      targets: text,
      alpha: { from: 1, to: 0 },
      duration: 4000,
      onComplete: () => text.destroy(),
    });
  }

  private async loadCharacterSpritesFromManifest(manifest: Manifest) {
    if (!manifest?.characters) return;
    const promises: Promise<void>[] = [];
    for (const ch of manifest.characters) {
      const baseUrl = `/theater/assets/characters/${ch.id}`;
      promises.push(
        new Promise((resolve) => {
          this.load.spritesheet(`${ch.id}_walk`, `${baseUrl}/walk.png`, {
            frameWidth: 128, frameHeight: 128,
          });
          this.load.spritesheet(`${ch.id}_idle`, `${baseUrl}/idle.png`, {
            frameWidth: 128, frameHeight: 128,
          });
          this.load.spritesheet(`${ch.id}_base`, `${baseUrl}/base.png`, {
            frameWidth: 128, frameHeight: 128,
          });
          this.load.once('complete', () => resolve());
        }),
      );
    }
    if (promises.length > 0) {
      this.load.start();
      await Promise.all(promises);
    }
    for (const ch of manifest.characters) {
      this.createDirectionalAnimations(ch.id);
    }
  }

  private createDirectionalAnimations(spriteId: string) {
    // 顺序须与 PixelLab animate_character 传入的 directions 数组一致
    // 也要和 Character.ts 的 DIR_FRAME_OFFSET 对应
    const dirs: Direction4[] = ['south-east', 'north-east', 'south-west', 'north-west'];
    dirs.forEach((dir, idx) => {
      const walkKey = `${spriteId}_walk_${dir}`;
      const idleKey = `${spriteId}_idle_${dir}`;
      const start = idx * FRAMES_WALK_PER_DIR;
      const end = start + FRAMES_WALK_PER_DIR - 1;

      if (this.textures.exists(`${spriteId}_walk`) && !this.anims.exists(walkKey)) {
        this.anims.create({
          key: walkKey,
          frames: this.anims.generateFrameNumbers(`${spriteId}_walk`, { start, end }),
          frameRate: 10,
          repeat: -1,
        });
      }

      const idleStart = idx * FRAMES_IDLE_PER_DIR;
      const idleEnd = idleStart + FRAMES_IDLE_PER_DIR - 1;
      if (this.textures.exists(`${spriteId}_idle`) && !this.anims.exists(idleKey)) {
        this.anims.create({
          key: idleKey,
          frames: this.anims.generateFrameNumbers(`${spriteId}_idle`, { start: idleStart, end: idleEnd }),
          frameRate: 4,
          repeat: -1,
        });
      }
    });
  }

  private subscribeToStore() {
    const store = useTheaterStore;
    let prevViewer = store.getState().viewer;
    let prevEmployees = store.getState().employees;
    // Step D batch-2 P3: capture unsubscribe so the listener is released
    // when the scene shuts down.
    this.storeUnsubscribe?.();
    this.storeUnsubscribe = store.subscribe((state) => {
      if (state.viewer && state.viewer !== prevViewer) {
        prevViewer = state.viewer;
        this.spawnAllCharacters(state);
        this.assignPlayer(state.viewer.employeeId);
      }
      if (state.employees !== prevEmployees) {
        prevEmployees = state.employees;
        for (const [id, emp] of Object.entries(state.employees)) {
          this.characters.get(id)?.setState(emp.state);
        }
      }
    });

    // Step D batch-2 P3 R2 follow-up: Phaser does NOT call user-defined
    // shutdown()/destroy() methods on Scene — Systems.shutdown only emits
    // the SHUTDOWN event. The earlier method-override approach was dead
    // code and the listener kept leaking. Subscribe to the event instead.
    // `once` so a second subscribeToStore() call (e.g. on scene re-init)
    // doesn't stack listeners.
    this.events.once('shutdown', () => {
      this.storeUnsubscribe?.();
      this.storeUnsubscribe = undefined;
    });
    this.events.once('destroy', () => {
      this.storeUnsubscribe?.();
      this.storeUnsubscribe = undefined;
    });
  }

  private spawnAllCharacters(state: ReturnType<typeof useTheaterStore.getState>) {
    if (!state.viewer) return;
    const employees = Object.values(state.employees);

    // 调试日志：bootstrap 拿了多少人 / 多少 dept
    console.log(
      `[theater spawn] employees=${employees.length} depts=${Object.values(state.departments).length}`,
      employees.map((e) => ({ name: e.name, title: e.title, sprite: e.characterSpriteId })),
    );

    // === sprite → room 直接映射（10 个 sprite 全部覆盖）===
    const SPRITE_TO_ROOM_ID: Record<string, string> = {
      ceo: 'ceo_office',
      coo: 'operations',
      ops: 'operations',
      pm: 'product',
      designer: 'product',
      cto: 'tech',
      engineer: 'tech',
      marketer: 'marketing',
      service: 'service',
      warehouse: 'warehouse',
    };
    const deptRooms = ROOM_LAYOUT.filter(
      (r) => r.id !== 'ceo_office' && r.id !== 'meeting_room' && r.workstations.length > 0,
    );

    // === spawn ===
    const usedSlots = new Map<string, number>();
    let unassignedIdx = 0;
    for (const emp of employees) {
      if (this.characters.has(emp.id)) continue;
      const spawn = this.findSpawnTileForEmployee(
        emp,
        SPRITE_TO_ROOM_ID,
        deptRooms,
        usedSlots,
        unassignedIdx,
      );
      unassignedIdx++;
      this.originalSpawns.set(emp.id, spawn);
      const character = new Character({
        scene: this,
        spriteId: emp.characterSpriteId,
        employeeId: emp.id,
        displayName: emp.name,
        spawnTileX: spawn.x,
        spawnTileY: spawn.y,
      });
      character.setState(emp.state);
      character.applyTintAndGlow();
      character.sprite.setInteractive({ useHandCursor: false });
      character.sprite.on('pointerdown', () => {
        // 鞭子模式下:任何角色(包括自己)都能被抽。点自己 → 自我鞭策梗
        if (state.whipMode) {
          this.bus.emit('whip:click', { targetEmployeeId: emp.id });
          this.flashWhip(character);
        } else {
          this.bus.emit('dialogue:open', { partnerEmployeeId: emp.id });
        }
      });
      this.characters.set(emp.id, character);
    }
    console.log(
      `[theater spawn] created ${this.characters.size} characters; per-room counts:`,
      Object.fromEntries(
        Array.from(this.characters.values()).reduce((acc, c) => {
          const tx = Math.floor(c.sprite.x / TILE);
          const ty = Math.floor(c.sprite.y / TILE);
          const room = ROOM_LAYOUT.find(
            (r) => tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h,
          );
          const k = room?.id ?? '<outside>';
          acc.set(k, (acc.get(k) ?? 0) + 1);
          return acc;
        }, new Map<string, number>()),
      ),
    );
  }

  private flashWhip(target: Character) {
    const pointer = this.input.activePointer;
    const wp = this.cameras.main.getWorldPoint(pointer.x, pointer.y);

    // 1) 鞭子轨迹线 — 光标到角色头部,白线闪过
    const lash = this.add.graphics().setDepth(11000);
    lash.lineStyle(3, 0xffffff, 1);
    lash.beginPath();
    lash.moveTo(wp.x, wp.y);
    lash.lineTo(target.sprite.x, target.sprite.y - 16);
    lash.strokePath();
    this.tweens.add({
      targets: lash,
      alpha: { from: 1, to: 0 },
      duration: 180,
      onComplete: () => lash.destroy(),
    });

    // 2) 红色冲击星号 — 在角色头顶弹出
    const star = this.add
      .text(target.sprite.x, target.sprite.y - 28, '★', {
        fontFamily: 'Inter, sans-serif',
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#ef4444',
        stroke: '#0d0c0a',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0.5)
      .setDepth(11000);
    star.setResolution(3);
    this.tweens.add({
      targets: star,
      scale: { from: 0.4, to: 1.6 },
      alpha: { from: 1, to: 0 },
      y: star.y - 18,
      duration: 600,
      ease: 'Cubic.Out',
      onComplete: () => star.destroy(),
    });

    // 3) 角色 squash 抖动 + 红色 tint(被打的反馈)
    const sprite = target.sprite;
    const baseScale = sprite.scaleX;
    sprite.setTint(0xff5555);
    this.tweens.chain({
      tweens: [
        { targets: sprite, scaleX: baseScale * 1.18, scaleY: baseScale * 0.85, duration: 60 },
        { targets: sprite, scaleX: baseScale * 0.92, scaleY: baseScale * 1.08, duration: 80 },
        { targets: sprite, scaleX: baseScale, scaleY: baseScale, duration: 100 },
      ],
    });
    this.time.delayedCall(180, () => sprite.clearTint());

    // 4) 镜头微震
    this.cameras.main.shake(120, 0.004);
  }

  private findSpawnTileForEmployee(
    emp: EmployeeSlim,
    spriteToRoomId: Record<string, string>,
    deptRooms: (typeof ROOM_LAYOUT)[number][],
    usedSlots: Map<string, number>,
    unassignedIdx: number,
  ): { x: number; y: number } {
    const ceoRoom = ROOM_LAYOUT.find((r) => r.id === 'ceo_office')!;

    // 1) 用 characterSpriteId 直接查房间（每个 sprite 都有自然归属）
    const roomId = spriteToRoomId[emp.characterSpriteId];
    let room = roomId ? ROOM_LAYOUT.find((r) => r.id === roomId) : undefined;

    // 2) 兜底：sprite 没在映射表里 → round-robin 到部门房
    if (!room) {
      if (deptRooms.length > 0) {
        room = deptRooms[unassignedIdx % deptRooms.length];
      } else {
        return ceoRoom.workstations[0];
      }
    }

    // 同房间多人按工位顺序分配（4 张工位 2×2 网格，避免重叠）
    const used = usedSlots.get(room.id) ?? 0;
    const idx = used % room.workstations.length;
    usedSlots.set(room.id, used + 1);
    return room.workstations[idx];
  }

  private assignPlayer(employeeId: string) {
    this.playerEmployeeId = employeeId;
    this.playerCharacter = this.characters.get(employeeId) ?? null;
    if (this.playerCharacter) {
      this.cameras.main.startFollow(this.playerCharacter.sprite, true, 0.15, 0.15);
      // 接物理碰撞：玩家与所有 map obstacles（墙 + 家具 + 地图四周）
      if (this.mapObstacles.length > 0) {
        this.physics.add.collider(this.playerCharacter.sprite, this.mapObstacles);
      }
    }
  }

  update() {
    this.pathfinder.tick();

    if (this.playerCharacter && this.keys) {
      // v3.5 菱形世界：WASD 4 键 = 菱形 4 条对角轴方向
      // W = NE 方向（屏幕上+右）   D = SE 方向（屏幕下+右）
      // S = SW 方向（屏幕下+左）   A = NW 方向（屏幕上+左）
      // 2:1 扁菱形 → 水平分量 cos(atan(0.5))≈0.894，垂直分量 sin(atan(0.5))≈0.447
      const SPEED = PLAYER_SPEED;
      const COS = 0.894;
      const SIN = 0.447;
      let vx = 0;
      let vy = 0;
      if (this.keys.W.isDown) { vx += COS; vy += -SIN; }     // NE
      if (this.keys.D.isDown) { vx += COS; vy += +SIN; }     // SE
      if (this.keys.S.isDown) { vx += -COS; vy += +SIN; }    // SW
      if (this.keys.A.isDown) { vx += -COS; vy += -SIN; }    // NW

      // 限速到 SPEED（双键合成时归一化）
      const mag = Math.sqrt(vx * vx + vy * vy);
      if (mag > 0) {
        const k = SPEED / Math.max(mag, 1);
        vx = vx * k;
        vy = vy * k;
      } else {
        vx = 0; vy = 0;
      }
      this.playerCharacter.sprite.setVelocity(vx, vy);

      if (Math.abs(vx) < 0.1 && Math.abs(vy) < 0.1) {
        this.playerCharacter.setMoving(false);
      } else {
        // 4 对角动画：根据 vx/vy 符号定方向
        let dir: Direction4;
        if (vy < 0) dir = vx >= 0 ? 'north-east' : 'north-west';
        else if (vy > 0) dir = vx >= 0 ? 'south-east' : 'south-west';
        else dir = vx > 0 ? 'south-east' : 'south-west';
        this.playerCharacter.setDirection(dir);
        this.playerCharacter.setMoving(true);
      }
    }

    for (const ch of this.characters.values()) {
      ch.updatePerFrame();
    }

    this.checkProximity();
    this.checkInteractKey();
  }

  private checkProximity() {
    if (!this.playerCharacter) return;
    const px = this.playerCharacter.sprite.x;
    const py = this.playerCharacter.sprite.y;
    let closest: { id: string; dist: number } | null = null;
    for (const [id, ch] of this.characters) {
      if (id === this.playerEmployeeId) continue;
      const dx = ch.sprite.x - px;
      const dy = ch.sprite.y - py;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist <= this.INTERACT_RADIUS_PX && (!closest || dist < closest.dist)) {
        closest = { id, dist };
      }
    }
    const newId = closest?.id ?? null;
    if (newId !== this.nearbyEmployeeId) {
      this.nearbyEmployeeId = newId;
      this.refreshNearbyHint();
    }
    if (this.nearbyHintLabel && this.nearbyEmployeeId) {
      const ch = this.characters.get(this.nearbyEmployeeId);
      if (ch) {
        this.nearbyHintLabel.setPosition(ch.sprite.x, ch.sprite.y - 60);
        this.nearbyHintLabel.setDepth(ch.sprite.y + 200);
      }
    }
  }

  private refreshNearbyHint() {
    if (this.nearbyHintLabel) {
      this.nearbyHintLabel.destroy();
      this.nearbyHintLabel = null;
    }
    if (!this.nearbyEmployeeId) return;
    const ch = this.characters.get(this.nearbyEmployeeId);
    if (!ch) return;
    this.nearbyHintLabel = this.add
      .text(ch.sprite.x, ch.sprite.y - 60, `[E] ${ch.displayName}`, {
        fontFamily: 'Inter, sans-serif',
        fontSize: '10px',
        color: '#f4f3ee',
        backgroundColor: '#241f18',
        padding: { x: 4, y: 2 },
      })
      .setOrigin(0.5, 1);
  }

  private checkInteractKey() {
    if (!this.keys) return;
    const eDown = this.keys.E.isDown;
    if (eDown && !this.wasEDown && this.nearbyEmployeeId) {
      this.bus.emit('dialogue:open', { partnerEmployeeId: this.nearbyEmployeeId });
    }
    this.wasEDown = eDown;
  }
}
