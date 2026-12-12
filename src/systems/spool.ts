/**
 * The VHS Rewind: the Rewind Spool.
 *
 * A tape spool is a promise: *you can go back to the last place the signal
 * was clean*. The courier picks the spool up and it is **banked** — one
 * rewind in their pocket — and pressing `X` spends it to snap back to the
 * last relay antenna (the checkpoint).
 *
 * The rules live here, away from Phaser, so they can be unit tested in plain
 * Node and so the solvability check can reason about them.
 *
 * One rule: one spool buys one rewind. That is the whole mechanic.
 */

/** How many rewinds a single spool is worth. */
export const REWINDS_PER_SPOOL = 1;

/**
 * The courier's rewinds: a small bank of "go back" charges.
 *
 * The bank is deliberately simple. It holds a count, it never goes below zero,
 * and a rewind is only ever spent when there is one to spend.
 */
export class RewindBank {
  /** How many rewinds the courier is carrying. */
  private count = 0;

  /** How many rewinds the courier has. */
  get available(): number {
    return this.count;
  }

  /** True when the courier can rewind right now. */
  get armed(): boolean {
    return this.count > 0;
  }

  /**
   * Bank a spool: add its rewinds to the bank.
   *
   * Returns the new total, so the scene can show the counter.
   */
  add(rewinds = REWINDS_PER_SPOOL): number {
    const amount = Number.isFinite(rewinds) ? Math.max(0, Math.floor(rewinds)) : 0;
    this.count += amount;
    return this.count;
  }

  /**
   * Spend one rewind.
   *
   * Returns false when the bank is empty, so the key press does nothing and
   * the player learns why: they have no spool.
   */
  spend(): boolean {
    if (this.count <= 0) return false;
    this.count -= 1;
    return true;
  }

  /** Empty the bank. Used when a level starts. */
  reset(): void {
    this.count = 0;
  }
}

/**
 * Where a rewind takes the courier.
 *
 * A rewind goes to the last relay antenna the courier touched. When there is
 * no antenna yet, it goes to the level's start: the spool is never wasted on
 * a jump into the void.
 */
export function rewindTarget(
  checkpoint: { x: number; y: number } | null,
  spawn: { x: number; y: number },
): { x: number; y: number } {
  return checkpoint ? { x: checkpoint.x, y: checkpoint.y } : { x: spawn.x, y: spawn.y };
}

/**
 * The courier's speed at the moment of the rewind.
 *
 * A rewind is a cut, not a launch: the courier arrives standing still, so
 * they never get flung out of the antenna at speed.
 */
export const REWIND_LANDING_SPEED = 0;

/**
 * The outcome of pressing the rewind key.
 *
 * `ok` is false when there was no spool to spend, and the scene says so
 * instead of moving the courier.
 */
export interface RewindOutcome {
  /** True when the courier was actually moved. */
  ok: boolean;
  /** Where the courier ended up, in pixels. */
  x: number;
  y: number;
  /** Why the rewind did not happen, when it did not. */
  reason?: 'empty';
}

/**
 * Work out what a rewind press does.
 *
 * The bank is spent only when there is a rewind to spend, and the courier
 * lands standing still at the antenna (or the spawn, when there is no
 * antenna yet).
 */
export function resolveRewind(
  bank: RewindBank,
  checkpoint: { x: number; y: number } | null,
  spawn: { x: number; y: number },
): RewindOutcome {
  if (!bank.spend()) {
    return { ok: false, x: spawn.x, y: spawn.y, reason: 'empty' };
  }
  const target = rewindTarget(checkpoint, spawn);
  return { ok: true, x: target.x, y: target.y };
}
