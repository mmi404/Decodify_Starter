import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

/**
 * The Prism Shard: the Neon Dusk Strip pickup.
 *
 * It is the first of the three new mechanics. Picking it up **swaps the
 * active lane immediately**, and the swap is *jam-proof*: it works inside a
 * Null Wall's jam radius, where the `C` key is dead.
 *
 * JSON: `{ "type": "item.prism", "x": 12, "y": 13 }`
 *
 * The shard floats and turns. It is drawn in code like everything else in the
 * game — see `drawPrism` in `src/core/textures.ts`.
 */
export class PrismShard extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;

  collected = false;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.prism);
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setDepth(DEPTH.items);
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.body.setSize(20, 20);
    this.body.setOffset(6, 6);

    // The game scene overlaps the player against this group to take the shard.
    scene.groups.prisms.add(this);

    // A slow bob, plus a spin, so it reads as a pickup at a glance.
    scene.tweens.add({
      targets: this,
      y: y - 6,
      duration: 1000,
      delay: Math.random() * 400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    scene.tweens.add({
      targets: this,
      angle: 360,
      duration: 2600,
      repeat: -1,
      ease: 'Linear',
    });
  }

  /**
   * True when the shard is still on the board and the courier is touching it.
   *
   * The shard is only really spent once the swap has been accepted, so the
   * scene asks this first and calls `collect()` once it knows the lane can
   * change.
   */
  canCollect(): boolean {
    return !this.collected;
  }

  /** Spend the shard: it lifts away, fades out and is gone. */
  collect(): boolean {
    if (!this.canCollect()) return false;
    this.collected = true;
    this.body.enable = false;
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({
      targets: this,
      y: '-=26',
      alpha: 0,
      scale: 1.7,
      duration: 260,
      onComplete: () => this.destroy(),
    });
    return true;
  }
}
