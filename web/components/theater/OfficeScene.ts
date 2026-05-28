import * as Phaser from 'phaser';

const TILE = 16;
const CHAR_W = 16;
const CHAR_H = 32;
const WORLD_COLS = 40;
const WORLD_ROWS = 30;
const CAMERA_ZOOM = 2.5;

export class OfficeScene extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private keys!: {
    W: Phaser.Input.Keyboard.Key;
    A: Phaser.Input.Keyboard.Key;
    S: Phaser.Input.Keyboard.Key;
    D: Phaser.Input.Keyboard.Key;
  };
  private obstacles: Phaser.GameObjects.Rectangle[] = [];
  private lastDir: 'down' | 'up' | 'left' | 'right' = 'down';

  constructor() {
    super('Office');
  }

  preload() {
    this.load.spritesheet('adam_run', '/theater/assets/Adam_run.png', {
      frameWidth: CHAR_W,
      frameHeight: CHAR_H,
    });
    this.load.spritesheet('adam_idle', '/theater/assets/Adam_idle.png', {
      frameWidth: CHAR_W,
      frameHeight: CHAR_H,
    });
  }

  create() {
    const worldW = WORLD_COLS * TILE;
    const worldH = WORLD_ROWS * TILE;

    this.add
      .rectangle(0, 0, worldW, worldH, 0x2e2a26)
      .setOrigin(0, 0);

    for (let x = 0; x < WORLD_COLS; x++) {
      for (let y = 0; y < WORLD_ROWS; y++) {
        if ((x + y) % 2 === 0) {
          this.add
            .rectangle(x * TILE, y * TILE, TILE, TILE, 0x35302a)
            .setOrigin(0, 0);
        }
      }
    }

    for (let x = 0; x < WORLD_COLS; x++) {
      this.addWall(x, 0);
      this.addWall(x, WORLD_ROWS - 1);
    }
    for (let y = 1; y < WORLD_ROWS - 1; y++) {
      this.addWall(0, y);
      this.addWall(WORLD_COLS - 1, y);
    }

    const desks: Array<[number, number, number, number]> = [
      [6, 5, 4, 2],
      [14, 5, 4, 2],
      [22, 5, 4, 2],
      [30, 5, 4, 2],
      [6, 12, 4, 2],
      [14, 12, 4, 2],
      [22, 12, 4, 2],
      [30, 12, 4, 2],
      [16, 21, 8, 4],
    ];
    for (const [x, y, w, h] of desks) {
      this.addDesk(x, y, w, h);
    }

    this.cameras.main.setBackgroundColor('#111');

    // LimeZu frame order per row (6 frames each): right → up → left → down
    const directions: Array<'right' | 'up' | 'left' | 'down'> = [
      'right',
      'up',
      'left',
      'down',
    ];
    directions.forEach((dir, idx) => {
      const start = idx * 6;
      const end = start + 5;

      this.anims.create({
        key: `run-${dir}`,
        frames: this.anims.generateFrameNumbers('adam_run', {
          start,
          end,
        }),
        frameRate: 10,
        repeat: -1,
      });
      this.anims.create({
        key: `idle-${dir}`,
        frames: this.anims.generateFrameNumbers('adam_idle', {
          start,
          end,
        }),
        frameRate: 4,
        repeat: -1,
      });
    });

    this.player = this.physics.add.sprite(
      5 * TILE,
      16 * TILE,
      'adam_idle',
      0,
    );
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.setSize(10, 8);
    body.setOffset(3, 22);

    this.player.play('idle-down');

    this.physics.add.collider(this.player, this.obstacles);

    this.physics.world.setBounds(0, 0, worldW, worldH);

    this.cameras.main.setZoom(CAMERA_ZOOM);
    this.cameras.main.startFollow(this.player, true, 0.15, 0.15);
    this.cameras.main.setBounds(0, 0, worldW, worldH);

    this.keys = this.input.keyboard!.addKeys('W,A,S,D') as typeof this.keys;
  }

  private addWall(tileX: number, tileY: number) {
    const rect = this.add
      .rectangle(
        tileX * TILE,
        tileY * TILE,
        TILE,
        TILE,
        0x4a3a2a,
      )
      .setOrigin(0, 0);
    this.physics.add.existing(rect, true);
    this.obstacles.push(rect);
  }

  private addDesk(
    tileX: number,
    tileY: number,
    widthTiles: number,
    heightTiles: number,
  ) {
    const w = widthTiles * TILE;
    const h = heightTiles * TILE;

    const rect = this.add
      .rectangle(tileX * TILE, tileY * TILE, w, h, 0x8b5a2b)
      .setOrigin(0, 0)
      .setStrokeStyle(1, 0x3a2812);
    this.physics.add.existing(rect, true);
    this.obstacles.push(rect);

    this.add
      .rectangle(
        tileX * TILE + 2,
        tileY * TILE + 2,
        w - 4,
        h - 4,
        0xa67240,
      )
      .setOrigin(0, 0);
  }

  update() {
    const SPEED = 80;
    let vx = 0;
    let vy = 0;

    if (this.keys.A.isDown) vx = -SPEED;
    else if (this.keys.D.isDown) vx = SPEED;
    if (this.keys.W.isDown) vy = -SPEED;
    else if (this.keys.S.isDown) vy = SPEED;

    if (vx !== 0 && vy !== 0) {
      const diag = Math.SQRT1_2;
      vx *= diag;
      vy *= diag;
    }

    this.player.setVelocity(vx, vy);

    if (vx === 0 && vy === 0) {
      this.player.play(`idle-${this.lastDir}`, true);
    } else {
      let dir: 'down' | 'up' | 'left' | 'right';
      if (Math.abs(vy) >= Math.abs(vx)) {
        dir = vy > 0 ? 'down' : 'up';
      } else {
        dir = vx > 0 ? 'right' : 'left';
      }
      this.lastDir = dir;
      this.player.play(`run-${dir}`, true);
    }

    this.player.setDepth(this.player.y);
  }
}
