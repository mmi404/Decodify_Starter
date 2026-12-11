import type { Band } from '../types';

/**
 * The Twin Drone: the Neon Dusk Strip enemy.
 *
 * A twin drone wears an armoured shell in one colour band. While the active
 * band is the one it is armoured in, the shell is **solid**: the drone is a
 * wall, and running into it hurts.
 *
 * Flip the lane and the shell opens: the drone goes limp and can be stomped.
 *
 * The rules live here, away from Phaser, so they can be unit tested in plain
 * Node and so the solvability check can reason about them.
 */

/** The states a twin drone is in. */
export type TwinState = 'shelled' | 'opened' | 'stunned';

/** How long the shell stays open after a flip, in ms. */
export const TWIN_OPEN_MS = 1_600;

/** How long a drone stays stunned after being stomped, in ms. */
export const TWIN_STUN_MS = 900;

/**
 * The brain of one twin drone.
 *
 * The drone watches the active band. When the band matches its armour the
 * shell is shut (`shelled`); when the band is the other one the shell pops
 * open (`opened`) and the drone can be stomped.
 *
 * A drone that has been opened closes again after `TWIN_OPEN_MS`, so the
 * player cannot leave an open drone behind forever and walk through it for
 * free. The window runs even when the courier flips back, so a quick change
 * of mind is not punished.
 */
export class TwinBrain {
  /** The band the shell is armoured in. */
  readonly armour: Band;

  private state: TwinState = 'shelled';
  private openedUntil = 0;
  private stunnedUntil = 0;
  /** The band the shell last opened for, so it only pops once per flip. */
  private openBand: Band | null = null;

  constructor(armour: Band = 'A') {
    this.armour = armour;
  }

  /** The state the drone is in right now. */
  get current(): TwinState {
    return this.state;
  }

  /** True while the shell is shut and the drone is a wall. */
  get solid(): boolean {
    return this.state === 'shelled';
  }

  /** True when the drone can be stomped. */
  get vulnerable(): boolean {
    return this.state === 'opened';
  }

  /** True while the drone is stunned by a stomp. */
  get stunned(): boolean {
    return this.state === 'stunned';
  }

  /**
   * Advance the drone by one frame.
   *
   * `band` is the active colour band, `now` the clock in ms. Returns the state
   * the drone is in after the update.
   */
  update(band: Band, now: number): TwinState {
    if (this.state === 'stunned') {
      if (now < this.stunnedUntil) return this.state;
      // The drone comes round again: it shuts its shell in its own band.
      this.state = 'shelled';
      this.openedUntil = 0;
      this.openBand = null;
      return this.state;
    }

    if (this.state === 'opened' && now >= this.openedUntil) {
      // The open window is over: the shell closes again, whatever the band
      // is doing. It stays shut until the band changes once more, so the
      // drone does not pop open and shut again on the same flip.
      this.state = 'shelled';
      this.openedUntil = 0;
      this.openBand = null;
      return this.state;
    }

    if (band === this.armour) {
      // The active band matches the armour: the shell is shut.
      return this.state;
    }

    // The active band is the other one: the shell is open. It only opens
    // once per flip: if the window closed while the band stayed the same,
    // the drone waits for the next flip.
    if (this.state !== 'opened' && this.openBand !== band) {
      this.state = 'opened';
      this.openedUntil = now + TWIN_OPEN_MS;
      this.openBand = band;
    }
    return this.state;
  }

  /** The drone was stomped: it is stunned for a moment. */
  stun(now: number): void {
    this.state = 'stunned';
    this.stunnedUntil = now + TWIN_STUN_MS;
    this.openedUntil = 0;
    this.openBand = null;
  }

  /** How long the shell stays open, in ms, from `now`. */
  openRemaining(now: number): number {
    if (this.state !== 'opened') return 0;
    return Math.max(0, this.openedUntil - now);
  }
}
