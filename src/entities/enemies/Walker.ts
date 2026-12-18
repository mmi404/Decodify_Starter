import { TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';

/**
 * The simplest enemy: walks, turns at walls, turns at ledges.
 *
 * It queries the level's solid grid instead of raycasting, which is cheap and
 * easy to reason about. Copy this class to make your own patrol enemy.
 */
export class Walker extends Enemy {
  protected dir = -1;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.walker, 0);
    this.kind = 'walker';
    this.body.setSize(24, 26);
    this.body.setOffset(4, 6);
    this.speed = 62;
    this.play('walker-walk');
    scene.groups.enemies.add(this);
  }

  protected tick(_time: number, _delta: number): void {
    if (this.body.blocked.left) this.dir = 1;
    if (this.body.blocked.right) this.dir = -1;

    // Look one body-width ahead, at foot level. No floor there? Turn around.
    // A one-way plank is floor too: without it a walker on a plank would see
    // a drop on every side and turn round on every frame.
    const level = (this.scene as GameScene).level;
    if (level) {
      const aheadX = this.x + this.dir * (this.body.halfWidth + 4);
      const footY = this.body.bottom + 4;
      if (!level.hasFloorAt(aheadX, footY)) this.dir *= -1;
    }

    this.setVelocityX(this.dir * this.speed);
    this.setFlipX(this.dir > 0);
  }
}
