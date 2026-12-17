import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { maxVerticalSpeed, TUNING } from '@/config/physics';
import { bus } from '@/core/EventBus';
import { input } from '@/systems/InputManager';
import { overdrive, OVERDRIVE_JUMP, OVERDRIVE_SPEED } from '@/systems/overdrive';
import { approach } from '@/utils/math';
import type { PlayerSpec } from '@/content/player';

export const PLAYER_ANIM = {
  idle: 'player-idle',
  run: 'player-run',
  jump: 'player-jump',
  fall: 'player-fall',
  hurt: 'player-hurt',
} as const;

/**
 * The reference character controller.
 *
 * The feel comes from four things working together:
 *   1. acceleration toward a target speed (not instant velocity)
 *   2. a variable-height jump (release early to cut the jump)
 *   3. coyote time (jump shortly after leaving a ledge)
 *   4. a jump buffer (press slightly before landing)
 *
 * All numbers live in src/config/physics.ts and are live-editable with `~`.
 *
 * Want your own hero? Subclass this in src/content/player.ts and override
 * `update()` — see docs/EXTENDING.md.
 */
export class Player extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;

  readonly spec: PlayerSpec;
  dead = false;
  /** Scene time until which the respawn blink plays (visual only). */
  blinkUntil = 0;

  private coyote = 0;
  private buffer = 0;
  private jumpCutDone = true;
  private invulnUntil = 0;
  /** True from a hit until the knockback has brought the courier back down. */
  private knocked = false;
  private facing = 1;
  /** True while the Signal Cell's overdrive is running. */
  private overdriven = false;
  /** Until when the red hurt tint is still showing. */
  private hurtTintUntil = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, spec: PlayerSpec) {
    super(scene, x, y, spec.texture, spec.anims.idle[0] ?? 0);
    this.spec = spec;

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setDepth(DEPTH.player);
    this.body.setSize(spec.body.width, spec.body.height);
    this.body.setOffset(spec.body.offsetX, spec.body.offsetY);
    this.body.setCollideWorldBounds(false);
    this.play(PLAYER_ANIM.idle);
  }

  /** Facing direction: 1 = right, -1 = left. */
  get direction(): number {
    return this.facing;
  }

  isInvulnerable(time: number): boolean {
    return time < this.invulnUntil;
  }

  /** Give the courier a short moment of safety (e.g. after a shield break). */
  grantInvulnerability(time: number, ms: number): void {
    this.invulnUntil = Math.max(this.invulnUntil, time + ms);
  }

  /**
   * True while the courier is still in the air from a hit's knockback.
   *
   * A hit throws him up and away, and coming down on the enemy that hit him
   * must not count as a stomp: that is a fall he did not choose.
   */
  get knockedBack(): boolean {
    return this.knocked;
  }

  override update(time: number, delta: number): void {
    if (this.dead) return;

    const dt = Math.min(delta, 40) / 1000;
    // A body that is rising has already left the ground, even though this
    // frame's step still found it standing there (the frame of a jump or of
    // a spring launch). Counting that frame as ground would let a jump
    // pressed at the pad replace the spring's push with a hop.
    const onGround = this.body.blocked.down && this.body.velocity.y >= 0;

    // The Signal Cell's overdrive: a faster run and a higher jump for a while.
    const boosted = overdrive.active;
    const maxRun = boosted ? TUNING.maxRun * OVERDRIVE_SPEED : TUNING.maxRun;
    const jumpVelocity = boosted ? TUNING.jumpVelocity * OVERDRIVE_JUMP : TUNING.jumpVelocity;
    this.showOverdrive(boosted, time);

    // Terminal velocity is enforced here so the tuning panel can change it.
    this.body.setMaxVelocity(maxRun * 2.2, maxVerticalSpeed(this.body.velocity.y));

    // --- coyote time + jump buffer -------------------------------------
    this.coyote = onGround ? TUNING.coyoteMs : Math.max(0, this.coyote - delta);
    if (input.consumeJump()) this.buffer = TUNING.jumpBufferMs;
    else this.buffer = Math.max(0, this.buffer - delta);

    // --- horizontal movement -------------------------------------------
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const target = dir * maxRun;
    const accel = onGround ? (dir !== 0 ? TUNING.runAccel : TUNING.runDecel) : TUNING.airAccel;
    this.body.setVelocityX(approach(this.body.velocity.x, target, accel * dt));

    if (dir !== 0) {
      this.facing = dir;
      this.setFlipX(dir < 0);
    }

    // --- jump ------------------------------------------------------------
    // A grounded jump wins. If there is no coyote time left, the subclass gets
    // a chance to spend the press on an air jump instead.
    if (this.buffer > 0) {
      if (this.coyote > 0) {
        this.body.setVelocityY(-jumpVelocity);
        this.buffer = 0;
        this.coyote = 0;
        this.jumpCutDone = false;
        bus.emit('player:jumped', { x: this.x, y: this.y });
      } else if (this.tryAirJump()) {
        this.buffer = 0;
        this.jumpCutDone = false;
        bus.emit('player:jumped', { x: this.x, y: this.y });
      }
    }

    // Release early => shorter hop. Only cut once per jump. A spring launch
    // is never cut: the spring's power is fixed.
    if (!input.jumpHeld && !this.jumpCutDone && this.body.velocity.y < 0) {
      this.body.setVelocityY(this.body.velocity.y * TUNING.jumpCut);
      this.jumpCutDone = true;
    }

    // --- animation -------------------------------------------------------
    const vx = Math.abs(this.body.velocity.x);
    if (!onGround) {
      this.play(this.body.velocity.y < 0 ? PLAYER_ANIM.jump : PLAYER_ANIM.fall, true);
    } else {
      // The knockback is over the moment he stands again.
      this.knocked = false;
      if (vx > 18) {
        this.play(PLAYER_ANIM.run, true);
      } else {
        this.play(PLAYER_ANIM.idle, true);
      }
    }

    // --- invulnerability blink -------------------------------------------
    if (time < this.blinkUntil) {
      // Respawn blink: alpha 0.3 <-> 1, four flickers over ~600 ms.
      this.setAlpha(0.3 + 0.7 * (0.5 + 0.5 * Math.cos((this.blinkUntil - time) / 150 * Math.PI * 2)));
    } else {
      this.setAlpha(this.isInvulnerable(time) ? 0.45 + 0.25 * Math.sin(time / 55) : 1);
    }
  }

  /**
   * Show that the courier is overdriven.
   *
   * A green tint and a slow pulse make the charge visible on the sprite, so
   * the player can tell at a glance that the Signal Cell is running. The tint
   * is skipped while the hurt tint is up, so a hit still reads as a hit.
   */
  private showOverdrive(boosted: boolean, time: number): void {
    if (!boosted) {
      if (this.overdriven) {
        this.overdriven = false;
        if (!this.hurtTintUntil) this.clearTint();
      }
      return;
    }
    this.overdriven = true;
    if (this.hurtTintUntil > time) return;
    // The shield wears off before the charge does: the pulse stops once the
    // courier has no shield left, but the tint stays until the charge ends.
    const pulse = overdrive.hasShield ? 0.5 + 0.5 * Math.sin(time / 90) : 1;
    this.setTint(Phaser.Display.Color.GetColor(90 + 90 * pulse, 255, 150 + 60 * pulse));
  }

  /** A stomp bounce. Refills the jump so chaining feels good. */
  bounce(strength = TUNING.stompBounce): void {
    this.body.setVelocityY(-strength);
    this.jumpCutDone = true;
  }

  /**
   * Extension hook for extra air jumps.
   *
   * The default does nothing. Override it in a `Player` subclass, apply your
   * own upward velocity, and return `true` when you have handled the press.
   * See docs/CHALLENGES.md, challenge 8.
   */
  protected tryAirJump(): boolean {
    return false;
  }

  springBounce(): void {
    this.body.setVelocityY(-TUNING.springVelocity);
    // The spring's push is fixed: letting go of the jump key must not cut it
    // short, and a jump pressed at the pad must not replace it with a hop.
    this.jumpCutDone = true;
    this.coyote = 0;
    this.buffer = 0;
  }

  /**
   * Take a hit. Returns false when still invulnerable (nothing happened).
   */
  hurt(fromX: number, time: number): boolean {
    if (this.dead || this.isInvulnerable(time)) return false;

    this.invulnUntil = time + TUNING.invulnMs;
    this.knocked = true;
    const away = this.x < fromX ? -1 : 1;
    this.body.setVelocity(away * TUNING.knockbackX, -TUNING.knockbackY);
    this.play(PLAYER_ANIM.hurt, true);

    this.setTint(0xff8a8a);
    this.hurtTintUntil = time + 150;
    this.scene.time.delayedCall(150, () => {
      this.hurtTintUntil = 0;
      // The overdrive tint takes over again if the charge is still running.
      if (!this.overdriven) this.clearTint();
    });
    return true;
  }

  /** Death animation. The scene decides when to restart. */
  kill(): void {
    if (this.dead) return;
    this.dead = true;
    this.body.checkCollision.none = true;
    this.body.setVelocity(0, -260);
    this.body.setAllowGravity(true);
    this.play(PLAYER_ANIM.hurt, true);
    this.setTint(0xff6b6b);
    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      y: this.y - 48,
      duration: 550,
      delay: 120,
    });
  }
}
