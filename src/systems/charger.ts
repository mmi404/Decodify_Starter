/**
 * Charger: the brain of the Green Glass dash-drone.
 *
 * The Charger is the second Green Glass mechanic, and it behaves nothing like
 * the enemies that came before it:
 *
 *   - the **Walker** patrols back and forth, forever;
 *   - the **Glitch Walker** patrols and then blinks two tiles ahead;
 *   - the **Static Jammer** hovers and jams the channel;
 *   - the **Charger** stands still, *winds up*, and then **dashes** at the
 *     courier in one straight line before it has to recover.
 *
 * The wind-up is the whole point: it is the telegraph. A player who sees the
 * drone flash can step aside or jump over it. A player who touches the drone
 * while it is dashing gets hurt.
 *
 * The rules live here, away from Phaser, so they can be unit tested in plain
 * Node.
 */

/** What the Charger is doing right now. */
export type ChargerState =
  /** Waiting for the courier to come into range. */
  | 'idle'
  /** Winding up: the tell. The dash is about to start. */
  | 'windup'
  /** Dashing towards the courier. */
  | 'dash'
  /** Recovering after a dash; the drone cannot move yet. */
  | 'recover';

/** How long the wind-up lasts, in ms. */
export const CHARGE_WINDUP_MS = 620;

/** How long the recovery after a dash lasts, in ms. */
export const CHARGE_RECOVER_MS = 700;

/** How fast the drone dashes, in px/s. */
export const CHARGE_DASH_SPEED = 340;

/** How far the courier can be and still be noticed, in px. */
export const CHARGE_SIGHT_PX = 260;

/**
 * True when the floor ends just ahead of a drone that is about to dash in
 * `dir`.
 *
 * A wall stops a dash, and so does a drop. Without this a drone that dashes
 * at a courier on the far side of a pit runs off the edge, falls out of the
 * level and is gone for the rest of the attempt. `reach` is how far ahead of
 * its centre the drone's body reaches plus a small margin, so it stops with
 * its whole body still on the floor.
 */
export function dashLeavesFloor(
  x: number,
  footY: number,
  dir: 1 | -1,
  reach: number,
  hasFloorAt: (px: number, py: number) => boolean,
): boolean {
  return !hasFloorAt(x + dir * reach, footY + 4);
}

/**
 * The Charger state machine.
 *
 * It is told what it sees (where the courier is, whether something is in the
 * way) and it answers with a state and a direction. The Phaser entity does
 * the moving; this decides *when* to move.
 */
export class ChargerBrain {
  private state: ChargerState = 'idle';
  /** Scene time the current phase started. */
  private phaseStart = 0;
  /** The direction of the last dash. */
  private dashDir: 1 | -1 = 1;

  constructor(private now: () => number = () => 0) {}

  /** What the drone is doing. */
  get current(): ChargerState {
    return this.state;
  }

  /** The direction of the dash in progress, or the last one. */
  get direction(): 1 | -1 {
    return this.dashDir;
  }

  /**
   * How far through the current phase we are, 0 to 1.
   *
   * Only the wind-up and the recovery have a measured length. The idle and
   * dash phases have no progress bar, so they report 0.
   */
  phaseProgress(): number {
    const duration = this.phaseDuration();
    if (duration <= 0) return 0;
    return Math.min(1, Math.max(0, (this.now() - this.phaseStart) / duration));
  }

  private phaseDuration(): number {
    if (this.state === 'windup') return CHARGE_WINDUP_MS;
    if (this.state === 'recover') return CHARGE_RECOVER_MS;
    return 0;
  }

  /**
   * Advance the drone.
   *
   * @param playerX   where the courier is, in px
   * @param sameLevel whether the courier is roughly at the drone's height
   * @param blocked   true when a wall, a drop or the edge of the world stops
   *                  a dash
   * @param distance  how far the courier is, in px
   * @param canDash   false when there is no floor to dash on towards the
   *                  courier: the drone holds its ground instead of winding
   *                  up for a dash it could not make
   */
  update(
    playerX: number,
    sameLevel: boolean,
    blocked: boolean,
    distance: number,
    canDash = true,
  ): ChargerState {
    const time = this.now();

    switch (this.state) {
      case 'idle': {
        // The courier has to be in range, on roughly the same height, and the
        // drone must actually see them: a courier behind a wall is not seen.
        // A courier it could not reach without leaving the floor is not
        // worth a wind-up either.
        if (sameLevel && distance <= CHARGE_SIGHT_PX && canDash) {
          this.dashDir = playerX >= this.x ? 1 : -1;
          this.state = 'windup';
          this.phaseStart = time;
        }
        return this.state;
      }

      case 'windup': {
        if (time - this.phaseStart >= CHARGE_WINDUP_MS) {
          this.state = 'dash';
          this.phaseStart = time;
        }
        return this.state;
      }

      case 'dash': {
        // The dash ends when it hits something, or when it has run long
        // enough that it must recover.
        if (blocked || time - this.phaseStart >= CHARGE_DASH_MS) {
          this.state = 'recover';
          this.phaseStart = time;
        }
        return this.state;
      }

      case 'recover': {
        if (time - this.phaseStart >= CHARGE_RECOVER_MS) {
          this.state = 'idle';
          this.phaseStart = time;
        }
        return this.state;
      }
    }
  }

  /** The drone's own position, kept here so the brain can aim at the courier. */
  x = 0;

  /** How long a dash may last before the drone has to recover, in ms. */
  static readonly DASH_MS = 900;
}

/** How long a dash may last before the drone has to recover, in ms. */
export const CHARGE_DASH_MS = ChargerBrain.DASH_MS;
