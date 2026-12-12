import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

/**
 * The Rewind Spool: the VHS Rewind pickup.
 *
 * It is a tape spool with a loose end of tape trailing off it. Picking it up
 * does not do anything on its own: it **banks** a rewind, and the courier
 * presses `X` later to spend it and snap back to the last relay antenna.
 *
 * One pickup, one rule: one spool buys one rewind.
 *
 * JSON: `{ "type": "item.spool", "x": 12, "y": 13 }`
 */
export class RewindSpool extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;

  collected = false;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.spool, 0);
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setDepth(DEPTH.items);
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.body.setSize(20, 20);
    this.body.setOffset(6, 6);

    // The game scene overlaps the player against this group to take it.
    scene.groups.spools.add(this);

    // A slow bob and a spin, so it reads as a pickup at a glance.
    scene.tweens.add({
      targets: this,
      y: y - 6,
      duration: 1200,
      delay: Math.random() * 400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    scene.tweens.add({
      targets: this,
      angle: 360,
      duration: 3200,
      repeat: -1,
      ease: 'Linear',
    });
  }

  /** True when the spool is still on the board. */
  canCollect(): boolean {
    return !this.collected;
  }

  /** Spend the spool: it spins off the board and is gone. */
  collect(): boolean {
    if (!this.canCollect()) return false;
    this.collected = true;
    this.body.enable = false;
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({
      targets: this,
      y: '-=24',
      alpha: 0,
      scale: 1.6,
      duration: 260,
      onComplete: () => this.destroy(),
    });
    return true;
  }
}
