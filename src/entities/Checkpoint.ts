import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import type { GameScene } from '@/scenes/GameScene';

const TEX_KEY = 'checkpoint-mast';
const W = 32;
const H = 64;
const OFF_COLOR = 0xff6b6b;
const ON_COLOR = 0x19e3d0;
/** Light position relative to the mast's top-centre (px from the top). */
const LIGHT_Y = 6;

/** Draws the antenna mast once: grey pole, three crossbars, a small dish. */
function ensureMastTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(TEX_KEY)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(0x6c6688, 1);
  g.fillRect(14, 10, 4, H - 10); // pole
  g.fillStyle(0x8d87a8, 1);
  g.fillRect(8, 22, 16, 2); // crossbars
  g.fillRect(10, 32, 12, 2);
  g.fillRect(6, 44, 20, 2);
  g.fillStyle(0x4a4466, 1);
  g.fillRect(10, H - 4, 12, 4); // base
  g.fillStyle(0xb3adcc, 1);
  g.fillTriangle(16, 16, 26, 10, 26, 22); // dish
  g.generateTexture(TEX_KEY, W, H);
  g.destroy();
}

/**
 * A relay antenna. Touching it saves a respawn point (position, letters, band).
 *
 * JSON: `{ "type": "checkpoint", "x": 62, "y": 14 }` (tile where the player
 * stands; the mast sits on the floor of that tile).
 */
export class Checkpoint extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;

  readonly tileX: number;
  readonly tileY: number;
  isLit = false;

  private light: Phaser.GameObjects.Arc;
  private pulse?: Phaser.Tweens.Tween;

  constructor(scene: GameScene, cx: number, cy: number, lit = false) {
    ensureMastTexture(scene);
    const size = GAME.TILE_SIZE;
    // Mast bottom sits on the bottom edge of the tile.
    super(scene, cx, cy + size / 2 - H / 2, TEX_KEY);
    this.tileX = Math.floor(cx / size);
    this.tileY = Math.floor(cy / size);

    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.setDepth(DEPTH.items);
    this.body.setSize(24, H);
    scene.groups.checkpoints.add(this);

    // The lamp is its own light: it stays lit even in the blackout, so a
    // relay antenna is a beacon in the dark.
    this.light = scene.add
      .circle(this.x, this.y - H / 2 + LIGHT_Y, 4, OFF_COLOR)
      .setDepth(DEPTH.caption);

    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      this.pulse?.remove();
      this.light.destroy();
    });

    this.setLit(lit);
  }

  /** Light the antenna (bright teal + soft pulse) or dim it (red). */
  setLit(on: boolean): void {
    this.isLit = on;
    this.pulse?.remove();
    this.pulse = undefined;
    this.light.setFillStyle(on ? ON_COLOR : OFF_COLOR);
    this.light.setAlpha(on ? 1 : 0.7);
    this.light.setScale(1);
    if (on) {
      this.pulse = this.scene.tweens.add({
        targets: this.light,
        alpha: { from: 1, to: 0.45 },
        scale: { from: 1.3, to: 0.9 },
        duration: 700,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }
}
