import Phaser from 'phaser';
import { TEX } from '@/core/textures';
import { playSfx } from '@/core/sfx';
import { bus } from '@/core/EventBus';
import { Enemy } from '@/entities/Enemy';
import {
  TrackerBrain,
  TRACKER_CATCH_RADIUS,
  type TrackerMode,
} from '@/systems/tracker';
import type { GameScene } from '@/scenes/GameScene';

/**
 * The Tracker: the VHS Rewind enemy.
 *
 * The head of a tape that follows the picture. One rule, in two halves:
 *
 *  - while the courier **runs**, the Tracker **dives** at them
 *  - while the courier **stops**, the Tracker **crawls** along the floor
 *
 * So the way past it is to **stop and stomp it**: a crawling Tracker is low
 * and slow, and only a crawling Tracker can be stomped. A diving one is up
 * at head height, where the courier cannot land on it.
 *
 * A crawling Tracker is harmless — touching it costs nothing, it only has to
 * be jumped on. A diving one is the threat.
 *
 * The Tracker only wakes up when the courier is in shot *and* has stopped.
 * Far away it sits on the floor, and a courier running past does not rouse
 * it, so there is always a moment to stop and read the screen.
 *
 * It is an ordinary enemy otherwise: it hurts when you touch it from the
 * side, and it can be stomped from above.
 *
 * The decisions live in `src/systems/tracker.ts`; this class is the body.
 */
export class Tracker extends Enemy {
  /** The brain that decides what the Tracker does. */
  readonly brain = new TrackerBrain();

  /** The mode the Tracker was in last frame, so the sound plays once. */
  private lastMode: TrackerMode = 'crawl';

  /** True when the Tracker is on top of the courier. */
  private caught = false;

  /**
   * A crawling Tracker cannot hurt the courier.
   *
   * It is low on the floor and slow, the way past it is to jump on it, so
   * touching it should never cost a life. Only a *diving* Tracker is a
   * threat: that is the one up at head height, where the courier cannot land
   * on it.
   */
  get harmless(): boolean {
    return this.mode === 'crawl';
  }

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.tracker, 0);
    this.kind = 'tracker';
    this.points = 250;

    // The game scene collides and overlaps the enemies group, so the Tracker
    // has to be in it: otherwise the courier cannot reach it.
    scene.groups.enemies.add(this);
    // Group defaults are applied on add, so configure the body afterwards.
    this.body.setSize(24, 22);
    this.body.setOffset(4, 5);
    this.body.setAllowGravity(false);
    this.body.setImmovable(false);
    this.body.setVelocity(0, 0);
    this.speed = 0;
  }

  /** The mode the Tracker is in right now. */
  get mode(): TrackerMode {
    return this.brain.current;
  }

  protected tick(time: number, _delta: number): void {
    const scene = this.scene as GameScene;
    const player = scene.player;
    if (!player) return;

    const result = this.brain.update(
      {
        x: player.x,
        y: player.y,
        vx: player.body.velocity.x,
        vy: player.body.velocity.y,
      },
      { x: this.x, y: this.y },
      this.groundY(),
      _delta,
    );

    if (result.mode !== this.lastMode) {
      this.onModeChange(result.mode);
      this.lastMode = result.mode;
    }

    this.body.setVelocity(result.vx, result.vy);
    if (result.vx !== 0) this.setFlipX(result.vx < 0);

    // The Tracker is on top of the courier: say so, once.
    const distance = Math.hypot(player.x - this.x, player.y - this.y);
    if (distance < TRACKER_CATCH_RADIUS) {
      if (!this.caught) {
        this.caught = true;
        playSfx('sfx_tracker', 0.3);
        bus.emit('tracker:near', { x: this.x, y: this.y });
      }
    } else {
      this.caught = false;
    }
  }

  /**
   * The height the Tracker crawls at: the floor it hugs, in pixels.
   *
   * The level's solid grid is queried a little below the Tracker, and the
   * first solid tile found becomes the floor. The Tracker is a 24×22 body, so
   * its centre sits half a body above that floor — that is what keeps it low
   * enough for the courier to land on it.
   *
   * When nothing is found the Tracker keeps its own height, so it never sinks
   * out of the level.
   */
  private groundY(): number {
    const scene = this.scene as GameScene;
    const level = scene.level;
    if (!level) return this.y;

    const size = level.tileSize;
    const footY = this.body.bottom + 4;
    // Look down a few tiles for the first solid ground.
    for (let row = Math.floor(footY / size); row < Math.floor(footY / size) + 4; row++) {
      if (!level.isSolidAt(this.x, row * size + size / 2)) continue;
      // The floor is the top of that tile. The Tracker sits on it.
      return row * size - this.body.height / 2;
    }
    return this.y;
  }

  /** React to a new mode: the sound and the tell. */
  private onModeChange(mode: TrackerMode): void {
    if (mode === 'dive') {
      playSfx('sfx_tracker', 0.35);
      // The Tracker has noticed a moving courier: this is the moment to warn
      // the player about the new enemy.
      bus.emit('tracker:near', { x: this.x, y: this.y });
    }
  }
}
