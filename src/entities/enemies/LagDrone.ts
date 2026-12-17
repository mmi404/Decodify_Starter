import Phaser from 'phaser';
import { TEX } from '@/core/textures';
import { playSfx } from '@/core/sfx';
import { bus } from '@/core/EventBus';
import { Enemy } from '@/entities/Enemy';
import { LagBrain, LAG_CATCH_RADIUS, type LagPoint } from '@/systems/lag';
import { echoField, lagTrail } from '@/systems/lagState';
import type { GameScene } from '@/scenes/GameScene';

/**
 * The Lag Drone: the Chromatic Lag enemy.
 *
 * It never goes where you are. It goes where you **were**, about half a
 * second ago — the picture of the courier arrives late, and so does the drone.
 *
 * The one way to move it is the Echo Cache: while a live echo exists, the
 * drone chases the echo instead. That is the whole puzzle — bait the drone,
 * then walk past it.
 *
 * Otherwise it is an ordinary enemy: it hurts when you touch it from the
 * side, and it can be stomped from above.
 *
 * The decisions live in `src/systems/lag.ts`; this class is the body.
 */
export class LagDrone extends Enemy {
  /** The brain that decides where the drone goes. */
  readonly brain: LagBrain;

  /** The state the drone was in last frame, so the sound plays once. */
  private hunting = true;

  /** Whether the drone was already sitting on its target last frame. */
  private onTarget = false;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.lagDrone, 0);
    this.kind = 'lag';
    this.brain = new LagBrain(78);
    this.points = 250;

    // The game scene collides and overlaps the enemies group, so the drone
    // has to be in it: otherwise the courier cannot reach it.
    scene.groups.enemies.add(this);
    // Group defaults are applied on add, so configure the body afterwards.
    // The drone flies, so it does not fall.
    this.body.setAllowGravity(false);
    this.body.setImmovable(false);
    this.body.setSize(24, 22);
    this.body.setOffset(4, 5);
    this.body.setVelocity(0, 0);
    this.speed = 0;
  }

  /** True while the drone is chasing the courier rather than an echo. */
  get huntingCourier(): boolean {
    return this.hunting;
  }

  protected tick(time: number, _delta: number): void {
    const echo = echoField.target(time);
    const lagged = lagTrail.lagged(time);
    const target = this.brain.choose(lagged, echo);
    this.brain.setTarget(target);

    const chasingEcho = echo !== null;
    if (chasingEcho !== !this.hunting) {
      // The drone changed its mind about what it is chasing: say so once.
      this.hunting = !chasingEcho;
      this.setFrame(chasingEcho ? 1 : 0);
      bus.emit(chasingEcho ? 'lag:echoed' : 'lag:near', { x: this.x, y: this.y });
    }

    const velocity = this.brain.velocity(target, { x: this.x, y: this.y });
    this.body.setVelocity(velocity.x, velocity.y);

    // The drone arrived: its eye flares and it says something. Only the
    // moment of arriving counts: a drone that sits on its target for a
    // second would otherwise say it again on every frame.
    const arrived = this.arrived(target);
    if (arrived && !this.onTarget) {
      playSfx('sfx_lag', 0.25);
      bus.emit('lag:near', { x: this.x, y: this.y });
    }
    this.onTarget = arrived;
  }

  /** True when the drone is on top of its target. */
  private arrived(target: LagPoint): boolean {
    return Math.hypot(target.x - this.x, target.y - this.y) < LAG_CATCH_RADIUS;
  }
}
