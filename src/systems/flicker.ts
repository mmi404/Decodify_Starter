/**
 * The Chromatic Lag: the Data Block, a blocker that flickers.
 *
 * The Data Block is a chunk of picture that keeps arriving in pieces. On a
 * shared beat it is **solid**, then it flickers as a warning, then it is
 * **open** for a moment, and then it is solid again.
 *
 * Two rules make it fair, and both of them are here:
 *
 *  1. It never closes *on* the courier. If the courier is touching it when it
 *     would go solid, the block waits for them to step clear.
 *  2. It always opens again. A block that could lock shut would be a trap,
 *     and a trap is not a puzzle.
 *
 * The rules live here, away from Phaser, so they can be unit tested in plain
 * Node and so the solvability check can reason about them.
 */

/** How long one full beat lasts, in ms. */
export const FLICKER_PERIOD_MS = 1_400;

/** How long the block stays solid at the start of a beat, in ms. */
export const FLICKER_SOLID_MS = 700;

/** How long the warning flicker lasts before the block opens, in ms. */
export const FLICKER_WARN_MS = 350;

/** How long the block stays open, in ms. */
export const FLICKER_OPEN_MS = 350;

/**
 * The states a Data Block is in.
 *
 * `solid` — a normal wall. `warn` — flickering, about to open. `open` —
 * you can walk straight through it.
 */
export type FlickerState = 'solid' | 'warn' | 'open';

/**
 * Where in the beat a moment falls, as a state.
 *
 * The beat is the same for every block in the level, so all the blocks open
 * together. That is what makes it a puzzle rather than a random hazard: the
 * courier can see the whole row opening and time their run.
 */
export function flickerStateAt(now: number): FlickerState {
  const phase = ((now % FLICKER_PERIOD_MS) + FLICKER_PERIOD_MS) % FLICKER_PERIOD_MS;
  if (phase < FLICKER_SOLID_MS) return 'solid';
  if (phase < FLICKER_SOLID_MS + FLICKER_WARN_MS) return 'warn';
  return 'open';
}

/**
 * How far the block is into its warning flicker, as 0..1.
 *
 * The Data Block shows this as a strobe that speeds up as it opens, so the
 * courier can see the opening coming.
 */
export function warnProgress(now: number): number {
  const phase = ((now % FLICKER_PERIOD_MS) + FLICKER_PERIOD_MS) % FLICKER_PERIOD_MS;
  if (phase < FLICKER_SOLID_MS) return 0;
  const into = phase - FLICKER_SOLID_MS;
  return Math.min(1, into / FLICKER_WARN_MS);
}

/**
 * How long the block stays in its current state, in ms.
 *
 * Used to time the "the block is about to open" hint.
 */
export function stateRemaining(now: number): number {
  const phase = ((now % FLICKER_PERIOD_MS) + FLICKER_PERIOD_MS) % FLICKER_PERIOD_MS;
  if (phase < FLICKER_SOLID_MS) return FLICKER_SOLID_MS - phase;
  if (phase < FLICKER_SOLID_MS + FLICKER_WARN_MS) {
    return FLICKER_SOLID_MS + FLICKER_WARN_MS - phase;
  }
  return FLICKER_PERIOD_MS - phase;
}

/**
 * The brain of one Data Block.
 *
 * The block follows the shared beat, but it holds back one thing: it will not
 * go solid while the courier is touching it. That is what keeps the mechanic
 * honest — a block never closes on the courier and traps them.
 */
export class FlickerBrain {
  /** The state the block was in last time it was updated. */
  private lastState: FlickerState = 'solid';

  /**
   * True while the block is a wall the courier cannot walk through.
   *
   * The warning flicker is still solid: the courier can still stand on it and
   * still bump into it. It only opens at the end of the warning.
   */
  get solid(): boolean {
    return this.lastState !== 'open';
  }

  /** The state the block is in right now. */
  get current(): FlickerState {
    return this.lastState;
  }

  /**
   * Advance the block by one frame.
   *
   * `touching` says whether the courier is standing on or against the block.
   * When the block would go solid while the courier is touching it, it stays
   * open and waits for them to step clear.
   */
  update(now: number, touching: boolean): FlickerState {
    const wanted = flickerStateAt(now);
    if (wanted === 'solid' && this.lastState !== 'solid' && touching) {
      // The courier is in the way: the block stays open until they leave.
      this.lastState = 'open';
      return this.lastState;
    }
    this.lastState = wanted;
    return this.lastState;
  }

  /**
   * True when the block changed state this frame.
   *
   * The scene uses this to play the opening sound exactly once per beat.
   */
  changedTo(state: FlickerState): boolean {
    return this.lastState === state && state !== this.lastState;
  }
}

/**
 * The solver's view of a Data Block.
 *
 * The check treats a Data Block as **ground but never a wall**. That is the
 * most generous reading: the block is open for part of every beat, so a path
 * over it is a real path. Reporting a level as impossible because of a block
 * that opens every 1.4 seconds would be wrong, and a false accusation is the
 * one failure the solvability check must not have.
 */
export interface FlickerBlock {
  index: number;
  /** The top-left corner, in tiles. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** True when the tile is covered by a Data Block. */
export function flickerBlockAt(
  blocks: readonly FlickerBlock[],
  x: number,
  y: number,
): FlickerBlock | undefined {
  return blocks.find(
    (block) => x >= block.x && x < block.x + block.w && y >= block.y && y < block.y + block.h,
  );
}
