import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import { BAND_COLOR } from '@/entities/BandBlock';
import { SignalBridge as BridgeRule, bridgeRect } from '@/systems/bridge';
import type { GameScene } from '@/scenes/GameScene';
import type { Band } from '@/types';

/**
 * The Signal Bridge: the VHS Rewind blocker.
 *
 * A stretch of tape that is only there on one colour. In one lane it is solid
 * floor; in the other lane it is a strip of nothing at all.
 *
 * The bridge **retunes** to the courier's lane the moment they cross it, so
 * it stays solid behind them. A bridge you set by crossing it.
 *
 * The rule lives in `src/systems/bridge.ts`; this class is the body.
 *
 * JSON: `{ "type": "block.bridge", "x": 20, "y": 14, "band": "A", "w": 4, "h": 1 }`
 * (x, y) is the TOP-LEFT tile; the bridge covers `w` × `h` tiles.
 */
export class SignalBridge extends Phaser.GameObjects.Container {
  /** The bridge's pixel rect, for the overlap and the body. */
  readonly rect: { x: number; y: number; w: number; h: number };

  /** The solid body that lives in the scene's bridge group. */
  readonly solid: Phaser.GameObjects.Rectangle;

  /** The rule: which lane the bridge is solid in, and the retune. */
  readonly rule: BridgeRule;

  private art: Phaser.GameObjects.Graphics;
  private tape: Phaser.GameObjects.TileSprite;

  constructor(scene: GameScene, left: number, top: number, w: number, h: number, band: Band) {
    const size = GAME.TILE_SIZE;
    // w and h are TILES, not pixels: the bridge covers a w × h block of tiles.
    const rect = bridgeRect(left, top, w, h, size);
    const width = rect.w;
    const height = rect.h;
    super(scene, left + width / 2, top + height / 2);
    this.rect = rect;
    this.rule = new BridgeRule(band);

    scene.add.existing(this);
    this.setDepth(DEPTH.platforms);

    // The bridge is drawn as a run of tape tiles. The container sits at the
    // middle of the bridge, so the tile sprite is centred on the container's
    // own origin.
    this.tape = scene.add.tileSprite(0, 0, width, height, TEX.bridge);
    this.add(this.tape);

    // The lane tint: the bridge glows in the lane it is solid in, so the
    // courier can see which colour it is on. The graphics is a scene-level
    // object drawn in world coordinates, like the band blocks.
    this.art = scene.add.graphics().setDepth(DEPTH.platforms);
    this.draw();

    // The solid body. It is always present; the scene's collider only lets it
    // bite in the lane the bridge is currently tuned to.
    this.solid = scene.add.rectangle(left + width / 2, top + height / 2, width, height, 0, 0);
    this.solid.setData('owner', this);
    scene.physics.add.existing(this.solid, true);
    // A bridge is a bridge: you step onto it from the side you came from and
    // you never walk into its end. Only the top face collides, so the courier
    // walks straight on from the bank instead of bumping into the end wall.
    const body = this.solid.body as Phaser.Physics.Arcade.StaticBody;
    body.checkCollision.down = false;
    body.checkCollision.left = false;
    body.checkCollision.right = false;
    body.checkCollision.up = true;
    scene.groups.bridges.add(this.solid);
  }

  /** The lane the bridge is solid in right now. */
  get band(): Band {
    return this.rule.current;
  }

  /** The centre of the bridge, in pixels. */
  get center(): { x: number; y: number } {
    return { x: this.rect.x + this.rect.w / 2, y: this.rect.y + this.rect.h / 2 };
  }

  /**
   * Retune the bridge to the courier's lane.
   *
   * Returns true when the bridge actually changed, so the scene plays the
   * sound and the Puku line once per change.
   */
  retuneTo(band: Band): boolean {
    const changed = this.rule.retuneTo(band);
    if (changed) this.draw();
    return changed;
  }

  /** True when the bridge is solid in the given lane. */
  solidIn(band: Band): boolean {
    return this.rule.solidIn(band);
  }

  /** The lane tint and the edge lines. */
  private draw(): void {
    const { x, y, w, h } = this.rect;
    const color = BAND_COLOR[this.rule.current];
    const g = this.art;
    g.clear();
    g.fillStyle(color, 0.16);
    g.fillRect(x, y, w, h);
    g.lineStyle(2, color, 0.9);
    // The bright top edge: the surface the courier stands on.
    g.lineBetween(x, y + 1, x + w, y + 1);
    g.lineStyle(1, 0xffffff, 0.35);
    g.strokeRect(x + 1, y + 1, w - 2, h - 2);
  }

  override destroy(fromScene?: boolean): void {
    this.art?.destroy();
    this.solid?.destroy();
    super.destroy(fromScene);
  }
}
