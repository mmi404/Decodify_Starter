import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

/**
 * The Echo Cache: the Chromatic Lag pickup.
 *
 * Picking it up drops a **decoy of the courier** where they are standing: a
 * translucent, RGB-split copy of them that lingers for a few seconds. The Lag
 * Drone chases the echo instead of the courier, so the echo is a decoy the
 * player can throw at the drone.
 *
 * It is deliberately plain: one pickup, one rule, one clear picture on
 * screen. The echo it leaves is visible, so the player can see the drone
 * change its mind.
 *
 * JSON: `{ "type": "item.echo", "x": 12, "y": 13 }`
 */
export class EchoCache extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;

  collected = false;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.echo, 0);
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setDepth(DEPTH.items);
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.body.setSize(20, 20);
    this.body.setOffset(6, 6);

    // The game scene overlaps the player against this group to take it.
    scene.groups.echoes.add(this);

    // A slow bob and a spin, so it reads as a pickup at a glance.
    scene.tweens.add({
      targets: this,
      y: y - 6,
      duration: 1100,
      delay: Math.random() * 400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    scene.tweens.add({
      targets: this,
      angle: 360,
      duration: 2800,
      repeat: -1,
      ease: 'Linear',
    });
  }

  /** True when the cache is still on the board. */
  canCollect(): boolean {
    return !this.collected;
  }

  /** Spend the cache: it opens, flashes and is gone. */
  collect(): boolean {
    if (!this.canCollect()) return false;
    this.collected = true;
    this.body.enable = false;
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({
      targets: this,
      y: '-=20',
      alpha: 0,
      scale: 1.5,
      duration: 240,
      onComplete: () => this.destroy(),
    });
    return true;
  }
}
