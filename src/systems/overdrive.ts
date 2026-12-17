/**
 * Overdrive: the state the Signal Cell gives the courier.
 *
 * The cell is the first of the three Green Glass mechanics. It is a pickup
 * that changes play *for a while*: while the overdrive lasts the courier runs
 * faster, jumps higher and wears a shield that takes one hit from an enemy,
 * not spikes or pits.
 *
 * The rules live here, away from Phaser, so they can be unit tested in plain
 * Node and so the solvability check can reason about them.
 */

/** How long the overdrive lasts, in ms. */
export const OVERDRIVE_MS = 10_000;

/** Run speed multiplier while overdriven. */
export const OVERDRIVE_SPEED = 1.35;

/** Jump velocity multiplier while overdriven. */
export const OVERDRIVE_JUMP = 1.15;

/**
 * The overdrive state of one attempt.
 *
 * A fresh state has no overdrive. `start` gives the courier a full charge and
 * a fresh shield; `tick` counts the charge down.
 */
export class OverdriveState {
  /**
   * When the overdrive runs out, in ms on the level clock, or 0 when it is off.
   *
   * The level clock (`gameState.levelTimeMs`) is the time the level has
   * actually been played. The frame timestamp must not be used: the game
   * scene is not stepped while it is paused, but that clock runs on, so a
   * charge measured on it is spent in the pause menu.
   */
  private endsAt = 0;

  /** True while the courier still wears the shield. */
  private shield = false;

  /** True when the overdrive is running. */
  active = false;

  /**
   * Start (or restart) the overdrive.
   *
   * Picking up a second cell while overdriven refills the charge and puts the
   * shield back, so a cell is never wasted.
   */
  start(now: number, durationMs = OVERDRIVE_MS): void {
    this.endsAt = now + durationMs;
    this.active = true;
    this.shield = true;
  }

  /**
   * Count the charge down.
   *
   * Returns true when the overdrive just ended, so the caller can play the
   * "power down" sound exactly once.
   */
  tick(now: number): boolean {
    if (!this.active) return false;
    if (now < this.endsAt) return false;
    this.active = false;
    this.shield = false;
    this.endsAt = 0;
    return true;
  }

  /** Stop the overdrive (a new attempt, or the level ending). */
  reset(): void {
    this.active = false;
    this.shield = false;
    this.endsAt = 0;
  }

  /** True while the shield is up. */
  get hasShield(): boolean {
    return this.active && this.shield;
  }

  /**
   * Use the shield on a hit from an enemy.
   *
   * Returns true when the hit was absorbed (no life is lost), false when
   * there was no shield and the hit lands. Spikes and pits never come here:
   * they kill at once.
   */
  absorbHit(): boolean {
    if (!this.hasShield) return false;
    this.shield = false;
    return true;
  }

  /** How much of the charge is left, 0 to 1. */
  charge(now: number): number {
    if (!this.active) return 0;
    const left = this.endsAt - now;
    if (left <= 0) return 0;
    return Math.min(1, left / OVERDRIVE_MS);
  }

  /** Milliseconds of charge left, or 0 when the overdrive is off. */
  remainingMs(now: number): number {
    if (!this.active) return 0;
    return Math.max(0, this.endsAt - now);
  }
}

/** The overdrive of the current attempt. */
export const overdrive = new OverdriveState();
