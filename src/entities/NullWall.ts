import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import { NULL_JAM_RADIUS_PX } from '@/systems/nullwall';
import type { GameScene } from '@/scenes/GameScene';

/**
 * The Null Wall: the Neon Dusk Strip blocker.
 *
 * A slab of dead signal. It is solid in **both** bands, and it jams the lane
 * flip around it: inside its radius the `C` key does nothing.
 *
 * The Prism Shard is the way through — its flip is jam-proof, so a shard is
 * the one pickup that still works when you are standing at a Null Wall.
 *
 * JSON: `{ "type": "block.null", "x": 20, "y": 12, "w": 1, "h": 4 }`
 * (x, y) is the TOP-LEFT tile; the wall covers `w` × `h` tiles.
 */
export class NullWall extends Phaser.GameObjects.Container {
  /** The wall's pixel rect, for the overlap and the jam test. */
  readonly rect: { x: number; y: number; w: number; h: number };

  /** The solid body that lives in the scene's static group. */
  readonly solid: Phaser.GameObjects.Rectangle;

  /** The radius of the jam this wall puts out, in pixels. */
  readonly jamRadius = NULL_JAM_RADIUS_PX;

  private art: Phaser.GameObjects.Graphics;
  private readonly aura: Phaser.GameObjects.Graphics;

  /**
   * A wall of `w` by `h` tiles, its top-left tile at `left`, `top` pixels.
   */
  constructor(scene: GameScene, left: number, top: number, w: number, h: number) {
    const size = GAME.TILE_SIZE;
    const width = w * size;
    const height = h * size;
    super(scene, left + width / 2, top + height / 2);
    this.rect = { x: left, y: top, w: width, h: height };

    scene.add.existing(this);
    this.setDepth(DEPTH.platforms);

    // The wall is drawn as a column of dead-signal tiles.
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
      TEX.nullWall,
    );
    this.add([this.art, tile]);

    // The jam aura: a soft glow that shows how far the jam reaches. It is
    // drawn in the world, not in the container, so it can spill past the wall.
    this.aura = scene.add.graphics().setDepth(this.depth - 2);
    this.drawAura();

    // The solid body. It is solid in every band, so the collider never checks
    // the band for it.
    this.solid = scene.add.rectangle(left + width / 2, top + height / 2, width, height, 0, 0);
    this.solid.setData('owner', this);
    scene.physics.add.existing(this.solid, true);
    scene.groups.nullWalls.add(this.solid);
  }

  /** The centre of the wall, in pixels. */
  get center(): { x: number; y: number } {
    return { x: this.rect.x + this.rect.w / 2, y: this.rect.y + this.rect.h / 2 };
  }

  /** True when this wall jams the lane flip at the given pixel position. */
  jamsAt(x: number, y: number): boolean {
    const nearestX = Math.max(this.rect.x, Math.min(x, this.rect.x + this.rect.w));
    const nearestY = Math.max(this.rect.y, Math.min(y, this.rect.y + this.rect.h));
    return Math.hypot(x - nearestX, y - nearestY) < this.jamRadius;
  }

  /** The soft glow that shows the jam radius. */
  private drawAura(): void {
    const g = this.aura;
    g.clear();
    const cx = this.rect.x + this.rect.w / 2;
    const cy = this.rect.y + this.rect.h / 2;
    g.fillStyle(0x9a6cff, 0.07);
    g.fillCircle(cx, cy, this.jamRadius);
    g.lineStyle(1, 0x9a6cff, 0.22);
    g.strokeCircle(cx, cy, this.jamRadius);
  }

  override destroy(fromScene?: boolean): void {
    this.aura?.destroy();
    this.solid?.destroy();
    super.destroy(fromScene);
  }
}
