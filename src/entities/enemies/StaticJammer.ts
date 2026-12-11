import Phaser from 'phaser';
import { GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import { jamStrength } from '@/systems/channel';
import type { GameScene } from '@/scenes/GameScene';

/** Channel flip is jammed within this many pixels (4 tiles). */
// 5 tiles in a straight line ≈ 4 tiles of reach along the floor (it hovers ~2 tiles up).
export const JAM_RADIUS = GAME.TILE_SIZE * 5;

/**
 * A floating TV-static drone. While the player is inside its radius the
 * channel flip (C) is jammed; GameScene aggregates every jammer each frame.
 */
export class StaticJammer extends Enemy {
  private readonly x0: number;
  private readonly y0: number;
  private readonly ring: Phaser.GameObjects.Graphics;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.jammer, 0);
    this.kind = 'jammer';
    this.x0 = x;
    this.y0 = y;
    this.points = 300;
    scene.groups.enemies.add(this);
    // Group defaults are applied on add, so configure the body afterwards.
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.body.setSize(24, 22);
    this.body.setOffset(4, 8);
    this.body.setVelocity(0, 0);

    if (!scene.anims.exists('jammer-static')) {
      scene.anims.create({
        key: 'jammer-static',
        frames: [0, 1, 2].map((frame) => ({ key: TEX.jammer, frame })),
        frameRate: 12,
        repeat: -1,
      });
    }
    this.play('jammer-static');

    this.ring = scene.add.graphics().setDepth(this.depth - 1);
    this.once(Phaser.GameObjects.Events.DESTROY, () => this.ring.destroy());
  }

  /** Jam strength this jammer exerts at a world position. */
  strengthAt(px: number, py: number): number {
    return jamStrength(Phaser.Math.Distance.Between(px, py, this.x, this.y), JAM_RADIUS);
  }

  protected tick(time: number, _delta: number): void {
    const nx = this.x0 + Math.sin(time * 0.0011) * 48;
    const ny = this.y0 + Math.sin(time * 0.0025) * 12;
    this.body.reset(nx, ny);

    this.ring.clear();
    const player = (this.scene as GameScene).player;
    if (!player) return;
    const strength = this.strengthAt(player.x, player.y);
    if (strength > 0) {
      const alpha = 0.05 + 0.25 * strength;
      this.ring.fillStyle(0xff2e93, alpha * 0.5);
      this.ring.fillCircle(this.x, this.y, JAM_RADIUS);
      this.ring.lineStyle(2, 0xff2e93, alpha);
      this.ring.strokeCircle(this.x, this.y, JAM_RADIUS);
    }
  }

  override kill(): void {
    this.ring.destroy();
    super.kill();
  }
}
