import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import { DeadWall as DeadWallState } from '@/systems/deadwall';
import type { GameScene } from '@/scenes/GameScene';

/**
 * The Dead Channel Wall: the Green Glass blocker.
 *
 * A shutter of dead pixels that bars the way. It is solid, and there is only
 * one way through it: while the courier is **overdriven** (see the Signal
 * Cell) the wall burns through and opens. It stays open, so the courier never
 * has to worry about it closing again.
 *
 * JSON: `{ "type": "block.dead", "x": 20, "y": 12, "w": 1, "h": 4 }`
 * (x, y) is the TOP-LEFT tile; the wall covers `w` × `h` tiles.
 */
export class DeadWall extends Phaser.GameObjects.Container {
  /** The state machine of the wall. */
  readonly wallState: DeadWallState;

  /** The wall's pixel rect, for the overlap test. */
  readonly rect: { x: number; y: number; w: number; h: number };

  /** The solid body that lives in the scene's static group. */
  readonly solid: Phaser.GameObjects.Rectangle;

  private art: Phaser.GameObjects.Graphics;

  /**
   * A wall of `w` by `h` tiles, its top-left tile at `left`, `top` pixels.
   */
  constructor(scene: GameScene, left: number, top: number, w: number, h: number) {
    const size = GAME.TILE_SIZE;
    const width = w * size;
    const height = h * size;
    super(scene, left + width / 2, top + height / 2);
    this.wallState = new DeadWallState(() => scene.time.now);
    this.rect = { x: left, y: top, w: width, h: height };

    scene.add.existing(this);
    this.setDepth(DEPTH.platforms);

    // The wall is drawn as a row of dead-pixel tiles.
    this.art = scene.add.graphics();
    for (let ty = 0; ty < h; ty++) {
      for (let tx = 0; tx < w; tx++) {
        this.art.fillStyle(0xffffff, 1);
        this.art.fillRect(left + tx * size, top + ty * size, size, size);
      }
    }
    // The texture on top of the fill, so the wall has its own art.
    const tile = scene.add.tileSprite(
      left + width / 2,
      top + height / 2,
      width,
      height,
      TEX.deadWall,
    );
    this.add([this.art, tile]);

    // The solid body. It is disabled once the wall opens. The overlap handler
    // finds the wall again through `owner`, because the static group holds the
    // rectangle, not the container.
    this.solid = scene.add.rectangle(left + width / 2, top + height / 2, width, height, 0, 0);
    this.solid.setData('owner', this);
    scene.physics.add.existing(this.solid, true);
    scene.groups.deadWalls.add(this.solid);
  }

  /** True while the wall still blocks the way. */
  get isSolid(): boolean {
    return this.wallState.solid;
  }

  /** True when the wall has finished opening. */
  get opened(): boolean {
    return this.wallState.state === 'open';
  }

  /**
   * The courier touched the wall.
   *
   * Returns true when the wall started opening.
   */
  touch(overdriven: boolean): boolean {
    const started = this.wallState.touch(overdriven);
    if (started) {
      (this.solid.body as Phaser.Physics.Arcade.StaticBody).enable = false;
      this.scene.tweens.add({
        targets: this,
        alpha: 0,
        y: this.y - 10,
        duration: 420,
        ease: 'Cubic.easeIn',
      });
    }
    return started;
  }

  /** Advance the opening animation. */
  tick(): boolean {
    return this.wallState.tick();
  }

  override destroy(fromScene?: boolean): void {
    this.solid?.destroy();
    super.destroy(fromScene);
  }
}
