import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

/**
 * The Signal Cell: the Green Glass pickup.
 *
 * It is the first of the three new mechanics. Picking it up starts the
 * **overdrive**: for ten seconds the courier runs faster, jumps higher and
 * wears a shield that takes one hit from an enemy, not spikes or pits.
 *
 * JSON: `{ "type": "item.cell", "x": 12, "y": 13 }`
 *
 * The cell floats and hums. It is drawn in code like everything else in the
 * game — see `drawCell` in `src/core/textures.ts`.
 */
export class SignalCell extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;

  collected = false;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.cell);
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setDepth(DEPTH.items);
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.body.setSize(22, 22);
    this.body.setOffset(5, 5);

    // The game scene overlaps the player against this group to pick the cell up.
    scene.groups.cells.add(this);

    // A slow bob, plus a soft glow ring that pulses on the same beat.
    scene.tweens.add({
      targets: this,
      y: y - 5,
      duration: 900,
      delay: Math.random() * 400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  collect(): boolean {
    if (this.collected) return false;
    this.collected = true;
    this.body.enable = false;
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({
      targets: this,
      y: '-=22',
      alpha: 0,
      scale: 1.6,
      duration: 240,
      onComplete: () => this.destroy(),
    });
    return true;
  }
}
