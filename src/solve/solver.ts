import { buildGrid } from './grid';
import { modelFor, overdriveModelFor } from './movement';
import { computeReachability } from './reach';
import { allRules, makeContext, type ReachProblem } from './rules';
import type { LevelDef } from '../types';

/**
 * The solvability check.
 *
 * It answers the question the level validator could not: *can this level
 * actually be finished?*
 *
 * The check works in three steps:
 *
 *   1. build the grid and work out every tile the player can reach from the
 *      spawn, using the real jump, run and spring numbers
 *   2. run every reachability rule against the level
 *   3. report what could not be reached
 *
 * It is deliberately conservative. A problem is only reported when the level
 * is *provably* impossible. Anything the checker is not sure about is left
 * alone, because a false accusation is worse than a missed one: it would
 * block a level a player can finish.
 *
 * Pure logic, no Phaser and no `@/` imports, so it runs in plain Node and is
 * unit tested.
 */

/** The outcome of the solvability check. */
export interface SolvabilityResult {
  /** The level can be finished. */
  solvable: boolean;
  /** The problems that make the level impossible. */
  errors: ReachProblem[];
  /** Things that are probably wrong but do not make the level impossible. */
  warnings: ReachProblem[];
  /** How many standing tiles the player can reach. */
  reachableTiles: number;
}

/**
 * Check that a level can be finished.
 *
 * A problem that only makes the level *worse* — an unreachable checkpoint,
 * say — is a warning. A problem that makes the level impossible is an error,
 * and one error is enough to fail the level.
 */
export function checkSolvable(level: LevelDef): SolvabilityResult {
  const grid = buildGrid(level);
  const model = modelFor(grid.tileSize);
  const boostedModel = overdriveModelFor(grid.tileSize);
  const spawn = { x: level.playerStart?.x ?? 0, y: level.playerStart?.y ?? 0 };

  const reach = computeReachability(grid, spawn, model, boostedModel);
  const context = makeContext(level, grid, reach.tiles, reach.air, reach.bandTiles);

  const errors: ReachProblem[] = [];
  const warnings: ReachProblem[] = [];

  for (const rule of allRules()) {
    const problems = rule.check(context);
    for (const problem of problems) {
      // A rule can say how bad a problem is. The checkpoint rule only ever
      // produces warnings, and a rule that does not say is treated as an
      // error, because the whole point of the check is to catch levels that
      // cannot be finished.
      if (problem.severity === 'warning' || problem.rule === 'checkpoint') {
        warnings.push(problem);
      } else {
        errors.push(problem);
      }
    }
  }

  return {
    solvable: errors.length === 0,
    errors,
    warnings,
    reachableTiles: reach.tiles.size,
  };
}

/**
 * The solvability problems of a level as plain strings.
 *
 * The messages read well on their own, so the CLI can print them without
 * decorating them.
 */
export function solvabilityMessages(result: SolvabilityResult): {
  errors: string[];
  warnings: string[];
} {
  return {
    errors: result.errors.map((problem) => problem.message),
    warnings: result.warnings.map((problem) => problem.message),
  };
}
