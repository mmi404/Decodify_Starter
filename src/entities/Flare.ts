import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

/**
 * The Flare: the Signal Blackout pickup.
 *
 * A cartridge of emergency light. Picking it up **lights the tower** for a
 * few seconds: a warm circle around the courier that shows the level, the
 * letters and the things that live in the dark.
 *
 * One pickup, one rule: one Flare burns for a fixed while, and then it is
 * gone. The courier chooses when to spend it.
 *
 * JSON: `{ "type": "item.flare", "x": 12, "y": 13 }`
 */
export class Flare extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;

  collected = false;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.flare, 0);
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setDepth(DEPTH.items);
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.body.setSize(20, 20);
    this.body.setOffset(6, 6);

    // The game scene overlaps the player against this group to take it.
    scene.groups.flares.add(this);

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
      duration: 3600,
      repeat: -1,
      ease: 'Linear',
    });
  }

  /** True when the flare is still on the board. */
  canCollect(): boolean {
    return !this.collected;
  }

  /** Spend the flare: it flares up and is gone. */
  collect(): boolean {
    if (!this.canCollect()) return false;
    this.collected = true;
    this.body.enable = false;
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({
      targets: this,
      y: '-=20',
      alpha: 0,
      scale: 1.8,
      duration: 260,
      onComplete: () => this.destroy(),
    });
    return true;
  }
}
