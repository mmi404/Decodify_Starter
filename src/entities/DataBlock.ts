import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import { playSfx } from '@/core/sfx';
import { bus } from '@/core/EventBus';
import { FlickerBrain, FlickerPass, warnProgress, type FlickerState } from '@/systems/flicker';
import type { GameScene } from '@/scenes/GameScene';

/**
 * The Data Block: the Chromatic Lag blocker.
 *
 * A slab of picture that keeps arriving in pieces. On a shared beat it is
 * solid, then it flickers as a warning, then it is open for a moment, and
 * then it is solid again.
 *
 * Two things keep it fair:
 *
 *  - it never closes **on** the courier: while they are touching it, it
 *    waits for them to step clear
 *  - it always opens again, so it can never lock a level away
 *
 * So the risk is visible and fair: the block may open under your feet, and
 * you can always see the beat coming.
 *
 * JSON: `{ "type": "block.flicker", "x": 20, "y": 12, "w": 3, "h": 1 }`
 * (x, y) is the TOP-LEFT tile; the block covers `w` × `h` tiles.
 */
export class DataBlock extends Phaser.GameObjects.Container {
  /** The block's pixel rect, for the overlap and the body. */
  readonly rect: { x: number; y: number; w: number; h: number };

  /** The solid body that lives in the scene's static group. */
  readonly solid: Phaser.GameObjects.Rectangle;

  /** The brain that follows the shared beat. */
  readonly brain = new FlickerBrain();

  /** Notices when the courier really gets through the block. */
  private readonly pass: FlickerPass;

  /** The state the block was in last frame, so the sound plays once. */
  private lastState: FlickerState = 'solid';

  /** The warning flicker, drawn over the block. */
  private readonly glow: Phaser.GameObjects.Graphics;

  /**
   * A block of `w` by `h` tiles, its top-left tile at `left`, `top` pixels.
   */
  constructor(scene: GameScene, left: number, top: number, w: number, h: number) {
    const size = GAME.TILE_SIZE;
    const width = w * size;
    const height = h * size;
    super(scene, left + width / 2, top + height / 2);
    this.rect = { x: left, y: top, w: width, h: height };
    this.pass = new FlickerPass(this.rect);

    scene.add.existing(this);
    this.setDepth(DEPTH.platforms);

    // The block is drawn as a row of scrambled-picture tiles.
    const tile = scene.add.tileSprite(
      left + width / 2,
      top + height / 2,
      width,
      height,
      TEX.dataBlock,
    );
    this.add(tile);

    // The warning glow: a strobe that speeds up as the block opens.
    this.glow = scene.add.graphics().setDepth(this.depth - 1);

    // The solid body. It is enabled while the block is solid and disabled
    // while it is open.
    this.solid = scene.add.rectangle(left + width / 2, top + height / 2, width, height, 0, 0);
    this.solid.setData('owner', this);
    scene.physics.add.existing(this.solid, true);
    scene.groups.flickerBlocks.add(this.solid);
  }

  /** The centre of the block, in pixels. */
  get center(): { x: number; y: number } {
    return { x: this.rect.x + this.rect.w / 2, y: this.rect.y + this.rect.h / 2 };
  }

  /**
   * Advance the block by one frame.
   *
   * `touching` says whether the courier is standing on or against the block.
   * The block holds open while they are touching it, so it never closes on
   * them. `cx` is the middle of the courier's body, and is what tells a
   * courier who got through the block from one who only stood by it.
   */
  tick(now: number, cx: number, touching: boolean): void {
    const state = this.brain.update(now, touching);
    const body = this.solid.body as Phaser.Physics.Arcade.StaticBody;
    body.enable = state !== 'open';

    if (state !== this.lastState) {
      this.onStateChange(state);
      this.lastState = state;
    }

    if (this.pass.update(cx, touching, state === 'open')) {
      bus.emit('flicker:passed', { x: this.center.x, y: this.center.y });
    }

    this.drawGlow(now, state);
  }

  /** React to a new state: the sound of the block opening. */
  private onStateChange(state: FlickerState): void {
    if (state === 'open') {
      playSfx('sfx_flicker', 0.35);
      bus.emit('flicker:opened', { x: this.center.x, y: this.center.y });
    }
  }

  /**
   * The warning strobe.
   *
   * It only shows while the block is about to open, and it gets brighter as
   * the opening gets closer, so the courier can time their run.
   */
  private drawGlow(now: number, state: FlickerState): void {
    const g = this.glow;
    g.clear();
    if (state !== 'warn') return;
    const progress = warnProgress(now);
    // The strobe gets faster and brighter as the block opens.
    const brightness = 0.25 + progress * 0.55;
    g.fillStyle(0x9a6cff, brightness * 0.35);
    g.fillRect(this.rect.x - 2, this.rect.y - 2, this.rect.w + 4, this.rect.h + 4);
    g.lineStyle(2, 0xffffff, brightness);
    g.strokeRect(this.rect.x - 1, this.rect.y - 1, this.rect.w + 2, this.rect.h + 2);
  }

  override destroy(fromScene?: boolean): void {
    this.glow?.destroy();
    this.solid?.destroy();
    super.destroy(fromScene);
  }
}
