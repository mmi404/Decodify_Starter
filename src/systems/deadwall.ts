/**
 * Dead Channel Wall: the third Green Glass mechanic.
 *
 * A wall of dead pixels bars the way. It is solid: the courier cannot walk
 * through it and cannot stomp through it.
 *
 * The way past it is the Signal Cell. While the courier is overdriven the
 * wall burns through and opens — **for good**, so the courier never has to
 * worry about a wall closing on them again.
 *
 * The rules live here, away from Phaser, so they can be unit tested in plain
 * Node and so the solvability check can reason about them.
 */

/** The states a Dead Channel Wall goes through. */
export type DeadWallState = 'closed' | 'opening' | 'open';

/** How long the opening animation takes, in ms. */
export const DEAD_WALL_OPEN_MS = 420;

/**
 * One Dead Channel Wall.
 *
 * The wall opens when the courier touches it *while overdriven*. A courier who
 * is not overdriven simply bumps into it.
 */
export class DeadWall {
  /** The state of the wall. */
  state: DeadWallState = 'closed';

  /** Scene time the opening animation started (-1 when it did not). */
  private openingAt = -1;

  constructor(private now: () => number = () => 0) {}

  /** True while the wall still blocks the way. */
  get solid(): boolean {
    return this.state !== 'open';
  }

  /**
   * The courier touched the wall.
   *
   * Returns true when the wall started opening, false when nothing happened
   * (the wall was already open, or the courier was not overdriven).
   */
  touch(overdriven: boolean): boolean {
    if (this.state !== 'closed') return false;
    if (!overdriven) return false;
    this.state = 'opening';
    this.openingAt = this.now();
    return true;
  }

  /**
   * Advance the opening animation.
   *
   * Returns true on the frame the wall finishes opening, so the caller can
   * play the sound exactly once.
   */
  tick(): boolean {
    if (this.state !== 'opening') return false;
    if (this.now() - this.openingAt < DEAD_WALL_OPEN_MS) return false;
    this.state = 'open';
    return true;
  }
}
