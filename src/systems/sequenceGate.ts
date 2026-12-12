/**
 * The Signal Blackout: the Sequence Gate.
 *
 * A dead broadcast door. It shows a short sequence of arrows, and the courier
 * has to **repeat it** — press the same arrows in the same order — to open it.
 *
 * The arrows are pressed with the number keys `1`–`4`, not with the arrow
 * keys: the arrow keys are how the courier moves, and a gate that ate the
 * courier's movement keys would be unreadable. Each arrow is drawn with its
 * number underneath, so the mapping is on the screen.
 *
 * One rule: *repeat the arrows you see*. The sequence is shown on the gate
 * itself, and the arrow the courier is on right now is bright while the rest
 * are dim. Get it right and the door slides open. Get it wrong and the
 * sequence starts again from the beginning.
 *
 * The sequence is short (two to four arrows) so that it can be read off the
 * screen at a glance, and so that a courier who is not sure of the order can
 * simply try again — a wrong answer costs a moment, not a life.
 *
 * The rules live here, away from Phaser, so they can be unit tested in plain
 * Node and so the solvability check can reason about them.
 */

/** The four arrows the courier can press. */
export type GateInput = 'up' | 'down' | 'left' | 'right';

/**
 * A Sequence Gate.
 *
 * The gate knows the sequence and how far the courier has got through it.
 * The scene feeds it arrow presses and draws whatever the gate says.
 */
export class SequenceGate {
  /** The arrows the courier has to press, in order. */
  private readonly sequence: readonly GateInput[];

  /** How many arrows the courier has got right so far. */
  private progress = 0;

  /** True once the whole sequence has been entered. */
  private open = false;

  constructor(sequence: readonly GateInput[] = []) {
    this.sequence = sequence.slice();
  }

  /** The arrows to show on the gate. */
  get pattern(): readonly GateInput[] {
    return this.sequence;
  }

  /** How many arrows the courier has got right so far. */
  get matched(): number {
    return this.progress;
  }

  /** True once the whole sequence has been entered. */
  get isOpen(): boolean {
    return this.open;
  }

  /**
   * Press an arrow.
   *
   * Returns what the scene should do:
   *
   * - `open`   the sequence was right and the gate is open
   * - `step`   the arrow was right, keep going
   * - `reset`  the arrow was wrong, the sequence starts again
   * - `done`   the gate was already open
   */
  press(input: GateInput): 'open' | 'step' | 'reset' | 'done' {
    if (this.open) return 'done';
    if (this.sequence.length === 0) {
      // A gate with no sequence opens on the first press, so a level that
      // forgets to author one is never a dead end.
      this.open = true;
      return 'open';
    }
    if (this.sequence[this.progress] === input) {
      this.progress += 1;
      if (this.progress >= this.sequence.length) {
        this.open = true;
        return 'open';
      }
      return 'step';
    }
    // Wrong arrow: start the sequence again from the beginning.
    this.progress = 0;
    return 'reset';
  }

  /** Start the sequence again. Used when a level starts. */
  reset(): void {
    this.progress = 0;
    this.open = false;
  }
}

/**
 * How long each arrow stays lit, in milliseconds.
 *
 * Long enough to read, short enough that a four-arrow sequence is not a
 * chore. The whole sequence takes about two seconds.
 */
export const GATE_STEP_MS = 500;

/**
 * The arrow symbols, in the order they are drawn.
 *
 * The glyphs are the same characters the key prompt uses elsewhere in the
 * game, so the gate reads as arrows without any extra explanation.
 */
export const GATE_ARROWS: Record<GateInput, string> = {
  up: '↑',
  down: '↓',
  left: '←',
  right: '→',
};

/**
 * The number key each arrow is pressed with.
 *
 * The arrow keys are how the courier moves, so they cannot be the gate's
 * keys. The numbers are free, and each arrow is drawn with its number so
 * the mapping is on the screen rather than in a manual.
 */
export const GATE_KEYS: Record<GateInput, string> = {
  up: '1',
  down: '2',
  left: '3',
  right: '4',
};

/**
 * The key codes the gate listens for, in Phaser's numbering.
 *
 * Phaser names its keyboard events after the KEY CODE, not after the DOM
 * code: the digit row is ONE (49) to FOUR (52) and the number pad is
 * NUMPAD_ONE (97) to NUMPAD_FOUR (100).
 *
 * The numbers live here rather than in the scene so the rule stays free of
 * Phaser and can be tested in plain Node.
 */
export const GATE_KEY_CODES: Record<GateInput, readonly number[]> = {
  up: [49, 97],
  down: [50, 98],
  left: [51, 99],
  right: [52, 100],
};

/**
 * The arrow the courier pressed, from a key code.
 *
 * Returns null for a key that is not one of the gate's keys, so the caller
 * can ignore it.
 */
export function gateInputFromKey(keyCode: number): GateInput | null {
  for (const arrow of ['up', 'down', 'left', 'right'] as GateInput[]) {
    if (GATE_KEY_CODES[arrow].includes(keyCode)) return arrow;
  }
  return null;
}

/**
 * The longest sequence a gate may have.
 *
 * Four arrows is the most a courier can be expected to read off the screen at
 * a glance. Longer sequences get rejected by the level loader.
 */
export const MAX_SEQUENCE_LENGTH = 4;

/**
 * Normalise a sequence written in a level file.
 *
 * The file writes the arrows as plain words: `"up,down,up"`. This turns that
 * into the sequence the gate plays. Anything unrecognised is dropped, and a
 * sequence that ends up empty opens on the first press.
 */
export function parseSequence(text: string | undefined): GateInput[] {
  if (!text) return [];
  const parts = text
    .split(/[\s,]+/)
    .map((part) => part.trim().toLowerCase())
    .filter((part) => part.length > 0);
  const out: GateInput[] = [];
  for (const part of parts) {
    if (part === 'up' || part === 'down' || part === 'left' || part === 'right') {
      out.push(part);
    }
  }
  return out.slice(0, MAX_SEQUENCE_LENGTH);
}
