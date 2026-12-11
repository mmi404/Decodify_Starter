/**
 * The solvability check.
 *
 * `npm run validate` runs this on every level, and the unit tests use it to
 * prove that impossible levels are caught.
 *
 * The module is split into four pieces:
 *
 *   - `movement` — the numbers the player really has, taken from the game
 *     config: jump height, run speed, spring power, tile size
 *   - `grid` — a read-only picture of the level in tile units, including the
 *     lane blocks and the static jammers
 *   - `reach` — the flood fill that works out what the player can reach
 *   - `rules` — one rule per kind of thing a level can hold
 *
 * Nothing here imports Phaser or uses an `@/` alias, so it all runs in plain
 * Node.
 *
 * Adding a new blocker or item type:
 *
 *   1. tell the grid what the new tile kind does with `registerBlockerKind`
 *   2. write a rule for the new object type with `registerRule`
 *
 * That is all. The solver picks both up automatically.
 */

export { checkSolvable, solvabilityMessages, type SolvabilityResult } from './solver';
export {
  allRules,
  canTouch,
  clearRules,
  isReachable,
  makeContext,
  registerRule,
  rulesFor,
  tileKey,
  type ReachProblem,
  type ReachRule,
  type RuleContext,
} from './rules';
export {
  buildGrid,
  canFlipAt,
  insideGrid,
  isBandSolidIn,
  isGroundInBand,
  isWallInBand,
  registerBlockerKind,
  behaviourOf,
  BLOCKER_BEHAVIOUR,
  type BandBlock,
  type BlockerBehaviour,
  type Jammer,
  type LevelGrid,
  type LevelObject,
} from './grid';
export {
  arcHeightAt,
  bestArcHeight,
  jumpArcs,
  jumpDistance,
  jumpHeight,
  landingDistance,
  launchHeight,
  maxReach,
  modelFor,
  runDistance,
  springArcs,
  springHeight,
  stompHeight,
  REACH_MARGIN,
  type JumpArc,
  type MovementModel,
} from './movement';
export { bandKey, computeReachability, key, reachableTiles, type Reachability } from './reach';
