import Phaser from 'phaser';
import { TEX } from '@/core/textures';
import { playSfx } from '@/core/sfx';
import { bus } from '@/core/EventBus';
import { Enemy } from '@/entities/Enemy';
import {
  CHARGE_DASH_SPEED,
  ChargerBrain,
  dashLeavesFloor,
  type ChargerState,
} from '@/systems/charger';
import type { GameScene } from '@/scenes/GameScene';

/**
 * The Charger: the Green Glass dash-drone.
 *
 * Unlike every other enemy it does not patrol. It stands still, **winds up**
 * with a visible tell, and then **dashes** straight at the courier before it
 * has to stop and recover. A player who watches the wind-up can jump over it.
 *
 * The decisions live in `src/systems/charger.ts`; this class is the body.
 */
export class Charger extends Enemy {
  /** The brain that decides what the drone does. */
  readonly brain: ChargerBrain;

  /** The state the drone was in last frame, so the tell can be noticed. */
  private lastState: ChargerState = 'idle';
  private readonly glow: Phaser.GameObjects.Graphics;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.charger, 0);
    this.kind = 'charger';
    this.brain = new ChargerBrain(() => scene.time.now);
    this.brain.x = x;
    this.points = 250;

    this.body.setSize(24, 22);
    this.body.setOffset(4, 8);
    this.speed = 0;

    if (!scene.anims.exists('charger-cycle')) {
      scene.anims.create({
        key: 'charger-cycle',
        frames: [0, 1].map((frame) => ({ key: TEX.charger, frame })),
        frameRate: 3,
        repeat: -1,
      });
    }
    this.play('charger-cycle');

    // The game scene collides and overlaps the enemies group, so the drone has
    // to be in it: otherwise it floats through walls and the player cannot hit it.
    scene.groups.enemies.add(this);

    this.glow = scene.add.graphics().setDepth(this.depth - 1);
    this.once(Phaser.GameObjects.Events.DESTROY, () => this.glow.destroy());
  }

  /** The state the drone is in right now. */
  get phase(): ChargerState {
    return this.brain.current;
  }

  protected tick(time: number, _delta: number): void {
    const scene = this.scene as GameScene;
    const player = scene.player;
    if (!player) return;

    this.brain.x = this.x;
    const distance = Math.abs(player.x - this.x);
    // The drone only notices a courier on roughly its own level.
    const sameLevel = Math.abs(player.y - this.y) < 40;

    // A dash is stopped by a wall, by the edge of the world, or by a drop:
    // without the last one a drone that dashes at a courier on the far side
    // of a pit runs off the edge and falls out of the level for good.
    const offTheFloor = (dir: 1 | -1): boolean =>
      dashLeavesFloor(
        this.x,
        this.body.bottom,
        dir,
        this.body.halfWidth + 4,
        (px, py) => scene.level.hasFloorAt(px, py),
      );
    const blocked =
      this.body.blocked.left ||
      this.body.blocked.right ||
      this.x <= 18 ||
      this.x >= scene.level.widthPx - 18 ||
      offTheFloor(this.brain.direction);

    const state = this.brain.update(
      player.x,
      sameLevel,
      blocked,
      distance,
      !offTheFloor(player.x >= this.x ? 1 : -1),
    );

    if (state !== this.lastState) {
      this.onStateChange(state);
      this.lastState = state;
    }

    if (state === 'dash') {
      this.setVelocityX(this.brain.direction * CHARGE_DASH_SPEED);
      this.setFlipX(this.brain.direction < 0);
    } else {
      this.setVelocityX(0);
    }

    this.drawGlow(state);
  }

  /** React to a new state: the sound and the animation of the tell. */
  private onStateChange(state: ChargerState): void {
    if (state === 'windup') {
      // The tell: a rising chirp so the player hears it coming.
      playSfx('sfx_charge', 0.4);
      // The courier has come into range and the drone is about to lunge:
      // this is the moment to warn them about the new enemy.
      bus.emit('charger:near', { x: this.x, y: this.y });
    } else if (state === 'dash') {
      playSfx('sfx_dash', 0.45);
    }
  }

  /** A halo that grows while the drone winds up. */
  private drawGlow(state: ChargerState): void {
    const g = this.glow;
    g.clear();
    if (state !== 'windup') return;
    const p = this.brain.phaseProgress();
    g.fillStyle(0xff3d8b, 0.12 * p);
    g.fillCircle(this.x, this.y, 10 + 16 * p);
    g.lineStyle(2, 0xff3d8b, 0.25 + 0.55 * p);
    g.strokeCircle(this.x, this.y, 10 + 16 * p);
  }

  override kill(): void {
    this.glow.destroy();
    super.kill();
  }
}
