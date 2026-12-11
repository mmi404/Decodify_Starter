import { TUNING } from '../config/physics';
import { OVERDRIVE_JUMP, OVERDRIVE_SPEED } from '../systems/overdrive';

/**
 * The movement model the solvability check uses.
 *
 * These numbers come straight from `src/config/physics.ts`, so the checker
 * reasons about the same jump, the same run speed and the same springs the
 * player actually has. If a knob is tuned in the game, the checker follows.
 *
 * The model is deliberately simple and *conservative*: it under-estimates what
 * the player can do rather than over-estimating it. A jump is a parabola, so
 * the height of a jump is `v² / (2·gravity)` and the time up is `v / gravity`.
 *
 * Pure maths, no Phaser and no `@/` imports, so it runs in plain Node.
 */

/** The numbers the checker reasons with. Mirrors `TUNING`. */
export interface MovementModel {
  /** Downward acceleration, px/s². */
  gravity: number;
  /** Terminal fall speed, px/s. */
  maxFall: number;
  /** Top running speed, px/s. */
  maxRun: number;
  /** Instant upward speed applied on jump, px/s. */
  jumpVelocity: number;
  /** Upward speed from a spring, px/s. */
  springVelocity: number;
  /** Upward speed after stomping an enemy, px/s. */
  stompBounce: number;
  /** Height of one tile, px. */
  tileSize: number;
}

/** The live game tuning, with the tile size of the level. */
export function modelFor(tileSize: number): MovementModel {
  return {
    gravity: TUNING.gravity,
    maxFall: TUNING.maxFall,
    maxRun: TUNING.maxRun,
    jumpVelocity: TUNING.jumpVelocity,
    springVelocity: TUNING.springVelocity,
    stompBounce: TUNING.stompBounce,
    tileSize,
  };
}

/**
 * The movement model of an overdriven courier.
 *
 * The Signal Cell speeds the courier up and makes them jump higher. A level
 * that only opens up while the overdrive is running has to be checked with
 * these numbers, otherwise the checker would call it impossible.
 *
 * The multipliers live in `src/systems/overdrive.ts`, next to the rules they
 * come from, so the checker and the game never drift apart.
 */
export function overdriveModelFor(tileSize: number): MovementModel {
  const base = modelFor(tileSize);
  return {
    ...base,
    maxRun: base.maxRun * OVERDRIVE_SPEED,
    jumpVelocity: base.jumpVelocity * OVERDRIVE_JUMP,
  };
}

/**
 * How high a launch of `velocity` px/s lifts the player, in pixels.
 *
 * `h = v² / (2·g)` for a launch that is not cut short.
 */
export function launchHeight(velocity: number, model: MovementModel): number {
  if (velocity <= 0) return 0;
  return (velocity * velocity) / (2 * model.gravity);
}

/**
 * How long a launch of `velocity` px/s takes to come back down to the launch
 * height, in seconds. This is the horizontal window the player has.
 */
export function airTime(velocity: number, model: MovementModel): number {
  if (velocity <= 0) return 0;
  return (2 * velocity) / model.gravity;
}

/**
 * How far the player travels horizontally during a jump, in pixels.
 *
 * The player can be at full run speed when they leave the ground, and the
 * horizontal control while airborne is at least as good as on the ground, so
 * the jump distance is `maxRun × airTime`.
 */
export function jumpDistance(velocity: number, model: MovementModel): number {
  return model.maxRun * airTime(velocity, model);
}

/**
 * The height of a normal jump, in pixels.
 *
 * A normal jump is `jumpVelocity`, but a player who releases the button early
 * gets a shorter hop. The checker uses the *full* jump, so it never claims a
 * level is impossible when a full-height jump would do it.
 */
export function jumpHeight(model: MovementModel): number {
  return launchHeight(model.jumpVelocity, model);
}

/**
 * The height of a spring launch, in pixels.
 */
export function springHeight(model: MovementModel): number {
  return launchHeight(model.springVelocity, model);
}

/**
 * The height of a stomp bounce, in pixels.
 */
export function stompHeight(model: MovementModel): number {
  return launchHeight(model.stompBounce, model);
}

/**
 * The horizontal distance the player covers in `seconds` at full speed.
 */
export function runDistance(seconds: number, model: MovementModel): number {
  return model.maxRun * seconds;
}

/**
 * One jump the player can make: how high it goes and how far it carries.
 */
export interface JumpArc {
  /** The peak height above the launch point, in tiles. */
  height: number;
  /**
   * The horizontal distance at which the player's feet come back down to the
   * launch height, in tiles.
   */
  reach: number;
}

/**
 * How high the arc of a jump is at a given horizontal distance.
 *
 * A jump is a parabola: it leaves the ground at `d = 0`, peaks at half the
 * reach and comes back down at `d = reach`. The height at `d` is
 *
 *     h(d) = H · 4 · (d / R) · (1 - d / R)
 *
 * where `H` is the peak height and `R` the reach of that jump.
 *
 * Returns 0 outside the jump: before the take-off and after the landing.
 */
export function arcHeightAt(arc: JumpArc, distance: number): number {
  if (arc.reach <= 0) return 0;
  if (distance < 0 || distance > arc.reach) return 0;
  const t = distance / arc.reach;
  return arc.height * 4 * t * (1 - t);
}

/**
 * The highest the arc of any jump in the family reaches at `distance`.
 *
 * The player picks the jump that suits the ledge in front of them, so the
 * model takes the best of the family.
 */
export function bestArcHeight(arcs: readonly JumpArc[], distance: number): number {
  let best = 0;
  for (const arc of arcs) {
    const height = arcHeightAt(arc, distance);
    if (height > best) best = height;
  }
  return best;
}

/**
 * The furthest the player can be carried horizontally, in tiles.
 */
export function maxReach(arcs: readonly JumpArc[]): number {
  return arcs.reduce((max, arc) => Math.max(max, arc.reach), 0);
}

/**
 * Every jump the player can make, from the shortest hop to the full jump.
 *
 * The player can release the jump button early (`jumpCut`), which cuts the
 * upward velocity. That means the player has a whole *family* of jumps
 * available, not just one: any peak height between a hop and the full jump.
 *
 * The family matters for the checker: a short hop lands close by, a full jump
 * carries far. The player picks whichever suits the ledge in front of them.
 *
 * The list is ordered from the shortest hop to the full jump.
 */
export function jumpArcs(model: MovementModel, steps = 24): JumpArc[] {
  return arcsFor(model, model.jumpVelocity, steps);
}

/**
 * Every arc a spring launch can make.
 *
 * A spring throws the player up at one fixed speed, so there is only one
 * arc. It is modelled as a family anyway, so the same code can reason about
 * it.
 */
export function springArcs(model: MovementModel, steps = 8): JumpArc[] {
  return arcsFor(model, model.springVelocity, steps);
}

/** The family of arcs between a hop and a full launch of `full`. */
function arcsFor(model: MovementModel, full: number, steps: number): JumpArc[] {
  const arcs: JumpArc[] = [];
  for (let i = 1; i <= steps; i++) {
    // The cut jump: the player releases early and the upward velocity is
    // multiplied by `jumpCut`. Modelling the family as a ramp from the cut
    // jump up to the full jump covers everything in between.
    const velocity = full * (i / steps);
    arcs.push({
      height: launchHeight(velocity, model) / model.tileSize,
      reach: (jumpDistance(velocity, model) * REACH_MARGIN) / model.tileSize,
    });
  }
  return arcs;
}

/**
 * The smallest horizontal distance at which a jump of any strength can come
 * back down to `drop` tiles below the launch point.
 *
 * A short hop lands close by but does not go high enough; a full jump goes
 * high enough but lands far away. The answer is the shortest jump that
 * reaches the height, which is what a player would actually do.
 *
 * Returns undefined when no jump reaches that height at all.
 */
export function landingDistance(
  drop: number,
  arcs: readonly JumpArc[],
): number | undefined {
  let best: number | undefined;
  for (const arc of arcs) {
    if (arc.height < drop) continue;
    if (drop < 0) continue;
    // The player comes down to `drop` below the launch point on the way
    // down. Where that is depends on the shape of the arc: the further the
    // drop, the earlier on the descending branch it happens.
    const ratio = arc.height <= 0 ? 1 : drop / arc.height;
    if (ratio > 1) continue;
    // The descending root of the parabola 4u(1-u) = ratio.
    const u = (1 + Math.sqrt(Math.max(0, 1 - ratio))) / 2;
    const distance = u * arc.reach;
    if (best === undefined || distance < best) best = distance;
  }
  return best;
}

/**
 * The margin shaved off every horizontal reach.
 *
 * A player who jumps at full run speed really does cover the whole arc, but
 * asking them to land on the very last pixel of it is not something a level
 * should depend on. Nine tenths leaves a comfortable margin.
 */
export const REACH_MARGIN = 0.9;
