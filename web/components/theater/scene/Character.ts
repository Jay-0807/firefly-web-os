import * as Phaser from 'phaser';
import type { AgentState } from '@/lib/theater/bus';

// v3.1: 45° 斜俯视世界——动画方向用 4 个对角线
// 屏幕"右"= 世界 NE（右后），屏幕"下"= 世界 SE（右前），等等
export type Direction4 = 'north-east' | 'south-east' | 'south-west' | 'north-west';

const TILE = 16;
const FRAMES_PER_DIR_WALK = 6;
const FRAMES_PER_DIR_IDLE = 4;

// 在 sprite sheet 里的行索引：south-east, north-east, south-west, north-west
// （PixelLab animate_character directions 参数里的传入顺序决定）
const DIR_FRAME_OFFSET: Record<Direction4, number> = {
  'south-east': 0,
  'north-east': 1,
  'south-west': 2,
  'north-west': 3,
};

const STATE_TINT: Record<AgentState, number> = {
  idle: 0xffffff,
  working: 0xfff4c0,
  discussing: 0xc0ffd0,
  overloaded: 0xffc0c0,
};

const GLOW_COLOR: Record<AgentState, number | null> = {
  idle: null,
  working: 0xf4c430,
  discussing: null, // 不再用 glow,改用头顶 "..." 轮播表示说话
  overloaded: 0xef4444,
};

export type CharacterInit = {
  scene: Phaser.Scene;
  spriteId: string;
  employeeId: string;
  displayName: string;
  spawnTileX: number;
  spawnTileY: number;
};

export class Character {
  readonly employeeId: string;
  readonly displayName: string;
  readonly sprite: Phaser.Physics.Arcade.Sprite;
  private glowOverlay: Phaser.GameObjects.Sprite | null = null;
  private currentDir: Direction4 = 'south-east';
  private currentState: AgentState = 'idle';
  private isMoving = false;
  private spriteId: string;

  constructor(init: CharacterInit) {
    const { scene, spriteId, employeeId, displayName, spawnTileX, spawnTileY } = init;
    this.spriteId = spriteId;
    this.employeeId = employeeId;
    this.displayName = displayName;

    this.sprite = scene.physics.add.sprite(
      spawnTileX * TILE + TILE / 2,  // tile 中心，不是左上角
      spawnTileY * TILE + TILE / 2,
      `${spriteId}_idle`,
      DIR_FRAME_OFFSET['south-east'] * FRAMES_PER_DIR_IDLE,
    );
    // scale 0.4 → 角色高度 51px = 3.2 tiles，放在房间下半身体不进背墙区
    this.sprite.setScale(0.4);
    this.sprite.setOrigin(0.5, 0.85);
    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.setSize(36, 16);
    body.setOffset(46, 93);

    this.glowOverlay = scene.add.sprite(this.sprite.x, this.sprite.y, 'glow_orb');
    this.glowOverlay.setBlendMode(Phaser.BlendModes.ADD);
    this.glowOverlay.setOrigin(0.5, 0.5);
    this.glowOverlay.setVisible(false);
    this.glowOverlay.setScale(1.6);

    this.playIdle();
  }

  setDirection(dir: Direction4) {
    if (dir === this.currentDir) return;
    this.currentDir = dir;
    this.refreshAnimation();
  }

  setMoving(moving: boolean) {
    if (moving === this.isMoving) return;
    this.isMoving = moving;
    this.refreshAnimation();
  }

  setState(state: AgentState) {
    if (state === this.currentState) return;
    this.currentState = state;
    this.applyTintAndGlow();
  }

  applyTintAndGlow() {
    // 角色本体不染色——状态只由 glow overlay 表达,说话用 popup 气泡
    const glowColor = GLOW_COLOR[this.currentState];
    if (glowColor === null || !this.glowOverlay) {
      this.glowOverlay?.setVisible(false);
    } else {
      this.glowOverlay.setVisible(true);
      this.glowOverlay.setTint(glowColor);
      this.glowOverlay.scene.tweens.killTweensOf(this.glowOverlay);
      this.glowOverlay.setAlpha(0.85);
    }
  }

  private playIdle() {
    // Idle 静态：用 base.png（PixelLab 原始 4 方向 base，保留翅膀+发光腹）
    // base.png 布局：1 行 × 4 帧 = south/north/east/west，按 DIR_FRAME_OFFSET 取帧
    this.sprite.anims.stop();
    if (this.sprite.scene.textures.exists(`${this.spriteId}_base`)) {
      this.sprite.setTexture(`${this.spriteId}_base`).setFrame(DIR_FRAME_OFFSET[this.currentDir]);
    } else if (this.sprite.scene.textures.exists(`${this.spriteId}_idle`)) {
      // 兜底：base.png 没加载成功时回退到 idle 动画首帧
      this.sprite.setTexture(`${this.spriteId}_idle`).setFrame(DIR_FRAME_OFFSET[this.currentDir] * FRAMES_PER_DIR_IDLE);
    }
  }

  private playWalk() {
    const animKey = `${this.spriteId}_walk_${this.currentDir}`;
    if (this.sprite.scene.anims.exists(animKey)) {
      this.sprite.play({ key: animKey, repeat: -1 }, true);
    } else {
      const fallbackFrame = DIR_FRAME_OFFSET[this.currentDir] * FRAMES_PER_DIR_WALK;
      this.sprite.setTexture(`${this.spriteId}_walk`).setFrame(fallbackFrame);
    }
  }

  private refreshAnimation() {
    if (this.isMoving) this.playWalk();
    else this.playIdle();
  }

  updatePerFrame() {
    if (this.glowOverlay) {
      this.glowOverlay.setPosition(this.sprite.x, this.sprite.y - 38);
      this.glowOverlay.setDepth(this.sprite.y + 0.5);
    }
    this.sprite.setDepth(this.sprite.y);
  }

  /**
   * 自动寻路到目标 tile，沿路径播放走路动画。
   * @param path  EasyStar 返回的 tile 序列（含起点）
   * @param onArrive  抵达回调
   */
  walkAlongPath(path: Array<{ x: number; y: number }>, onArrive?: () => void) {
    if (!path || path.length <= 1) {
      this.setMoving(false);
      onArrive?.();
      return;
    }
    const STEP_MS = 220;
    const tweens: Phaser.Types.Tweens.TweenBuilderConfig[] = [];
    let prev = path[0];
    for (let i = 1; i < path.length; i++) {
      const node = path[i];
      const dx = node.x - prev.x;
      const dy = node.y - prev.y;
      // 推断动画方向（NE/SE/SW/NW 四对角）
      let dir: Direction4 = this.currentDir;
      if (dx > 0 && dy < 0) dir = 'north-east';
      else if (dx > 0 && dy >= 0) dir = 'south-east';
      else if (dx <= 0 && dy < 0) dir = 'north-west';
      else if (dx <= 0 && dy >= 0) dir = 'south-west';
      const targetX = node.x * TILE + TILE / 2;
      const targetY = node.y * TILE + TILE / 2;
      tweens.push({
        targets: this.sprite,
        x: targetX,
        y: targetY,
        duration: STEP_MS,
        ease: 'Linear',
        onStart: () => {
          this.setDirection(dir);
          this.setMoving(true);
        },
      });
      prev = node;
    }
    this.sprite.scene.tweens.chain({
      tweens,
      onComplete: () => {
        this.setMoving(false);
        onArrive?.();
      },
    });
  }

  destroy() {
    this.glowOverlay?.destroy();
    this.sprite.destroy();
  }
}
