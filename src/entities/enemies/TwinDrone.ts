import Phaser from 'phaser';
import { TEX } from '@/core/textures';
import { playSfx } from '@/core/sfx';
import { bus } from '@/core/EventBus';
import { Enemy } from '@/entities/Enemy';
import { TwinBrain, type TwinState } from '@/systems/twin';
import { channel } from '@/systems/channel';
import type { GameScene } from '@/scenes/GameScene';
import type { Band } from '@/types';

/**
 * The Twin Drone: the Neon Dusk Strip enemy.
 *
 * It hovers above the ground and does not patrol. What makes it interesting is
 * its **armour band**: while the active lane colour is the one it is armoured
 * in, its shell is shut and the drone is a *solid wall* — you cannot walk
 * through it and you cannot stomp it.
 *
 * Flip the lane and the shell pops open. The drone goes limp, and then it can
 * be stomped.
 *
 * The decisions live in `src/systems/twin.ts`; this class is the body.
 */
export class TwinDrone extends Enemy {
  /** The brain that decides whether the shell is open. */
  readonly brain: TwinBrain;

  /** The band the shell is armoured in. */
  readonly armour: Band;

  /** The state the drone was in last frame, so the shell sound plays once. */
  private lastState: TwinState = 'shelled';

  private readonly shell: Phaser.GameObjects.Graphics;

  /**
   * The solid body of the shut shell.
   *
   * The drone hovers above head height, so its own body would never stop the
   * courier. The shell is the wall: a plate that hangs from the drone down to
   * the floor while it is shut, and vanishes when it pops open.
   */
  readonly shellBody: Phaser.GameObjects.Rectangle;

  constructor(scene: GameScene, x: number, y: number, armour: Band = 'A') {
    super(scene, x, y, TEX.twin, 0);
    this.kind = 'twin';
    this.armour = armour;
    this.brain = new TwinBrain(armour);
    this.points = 300;

    // The game scene collides and overlaps the enemies group, so the drone has
    // to be in it: otherwise the courier cannot reach it.
    scene.groups.enemies.add(this);
    // Group defaults are applied on add, so configure the body afterwards.
    // The drone hovers, so it does not fall and it does not patrol.
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.body.setSize(26, 24);
    this.body.setOffset(3, 4);
    this.body.setVelocity(0, 0);
    this.speed = 0;

    // The drone's own body never stops the courier: the shell is the wall.
    // The body still has to collide, because the overlap that stomps it
    // needs an intersecting body, and a body with every collision turned
    // off never intersects anything.

    // The shell is a plate on top of the drone. When it is shut the drone
    // blocks the way; when it is open the drone is just a target.
    this.shell = scene.add.graphics().setDepth(this.depth - 1);
    this.once(Phaser.GameObjects.Events.DESTROY, () => this.shell.destroy());

    // The solid shell reaches from the drone down to the floor, so the
    // courier really cannot walk past a shelled drone.
    const drop = this.floorDrop(scene, x, y);
    this.shellBody = scene.add.rectangle(x, y + drop / 2, 26, drop, 0, 0);
    this.shellBody.setData('owner', this);
    scene.physics.add.existing(this.shellBody, true);
    scene.groups.twinShells.add(this.shellBody);
    this.once(Phaser.GameObjects.Events.DESTROY, () => this.shellBody.destroy());
  }

  /**
   * How far the shell reaches down from the drone to the floor below it.
   *
   * The drone hovers, so without this the shell would float in the air and
   * the courier would walk straight under it.
   */
  private floorDrop(scene: GameScene, x: number, y: number): number {
    const level = scene.level;
    if (!level) return 32;
    const step = 8;
    for (let d = 16; d <= 96; d += step) {
      if (!level.isSolidAt(x, y + d)) continue;
      return d + step;
    }
    return 32;
  }

  /** The state the drone is in right now. */
  get phase(): TwinState {
    return this.brain.current;
  }

  /** True while the shell is shut, so the drone is a wall. */
  get isSolid(): boolean {
    return this.brain.solid;
  }

  protected tick(time: number, _delta: number): void {
    const state = this.brain.update(channel.band, time);

    if (state !== this.lastState) {
      this.onStateChange(state);
      this.lastState = state;
    }

    this.drawShell(state);
    // The shell is the wall: while it is shut the courier cannot walk through
    // the drone, and while it is open the drone is just a target.
    const body = this.shellBody.body as Phaser.Physics.Arcade.StaticBody;
    body.enable = state === 'shelled';
  }

  /** React to a new state: the sound and the shell's look. */
  private onStateChange(state: TwinState): void {
    if (state === 'opened') {
      playSfx('sfx_twin', 0.5);
      // The courier has met a twin drone: this is the moment to explain it.
      bus.emit('twin:opened', { x: this.x, y: this.y });
    }
  }

  /** Draw the armour plate: shut in the drone's band, open in the other. */
  private drawShell(state: TwinState): void {
    const g = this.shell;
    g.clear();
    if (state === 'stunned') return;

    const color = this.armour === 'A' ? 0xff3d8b : 0x19e3d0;
    if (state === 'shelled') {
      // A solid plate over the drone: this is the wall.
      g.fillStyle(color, 0.55);
      g.fillRect(this.x - 13, this.y - 12, 26, 24);
      g.lineStyle(2, color, 0.9);
      g.strokeRect(this.x - 13, this.y - 12, 26, 24);
    } else {
      // The shell is open: the two halves have folded back.
      g.lineStyle(2, color, 0.7);
      g.strokeRect(this.x - 15, this.y - 10, 12, 20);
      g.strokeRect(this.x + 3, this.y - 10, 12, 20);
    }
  }

  /** The drone was stomped: it is stunned for a moment. */
  stun(time: number): void {
    this.brain.stun(time);
    this.lastState = 'stunned';
    this.shell.clear();
  }

  override kill(): void {
    this.shell.destroy();
    super.kill();
  }
}
