import type { Band, LevelDef, SpawnSpec } from '../types';
import { buildGrid, type LevelGrid, type LevelObject } from './grid';
import { modelFor, type MovementModel } from './movement';

/**
 * The reachability rules.
 *
 * The solvability check answers one question: *from the spawn, can the player
 * reach everything they need to finish the level?* The rules below are the
 * parts that answer it for each kind of thing a level can hold.
 *
 * A rule is a small object with a name and a `check` function. The check
 * returns the things that are unreachable; an empty list means "fine".
 *
 * Adding a new blocker or item type: write a rule, register it, done. The
 * solver collects the rules and runs them all. A rule that does not know
 * about a type is simply not asked about it.
 *
 * Every rule is *conservative*: it reports a problem only when the level is
 * provably impossible, never when it merely looks hard. A false "this level
 * is impossible" would block a level that a player can finish, which is the
 * one failure mode this whole system exists to avoid.
 */

/** What a rule found. */
export interface ReachProblem {
  /** Which rule found it. */
  rule: string;
  /** The object it is about, when it is about one object. */
  objectIndex?: number;
  /** A sentence saying what is wrong. */
  message: string;
  /**
   * How bad it is.
   *
   * An `error` makes the level impossible and fails the check. A `warning`
   * is probably an authoring mistake, but the level can still be finished, so
   * it does not fail the check.
   */
  severity?: 'error' | 'warning';
}

/** The context a rule gets. */
export interface RuleContext {
  level: LevelDef;
  grid: LevelGrid;
  model: MovementModel;
  /** The tiles the player can stand on, reachable from the spawn. */
  reachable: Set<string>;
  /** The tiles the player can pass through in the air, reachable from the spawn. */
  air: Set<string>;
  /** The tiles the player can stand on, per band, as `x,y,band` keys. */
  bandTiles: Set<string>;
  /** The spawn point, in tile units. */
  spawn: { x: number; y: number };
}

/** A reachability rule. */
export interface ReachRule {
  /** The name of the rule, used in error messages. */
  name: string;
  /** The object types this rule applies to. Empty means "the level as a whole". */
  appliesTo: string[];
  /** Check the rule. Return the problems it finds. */
  check(context: RuleContext): ReachProblem[];
}

/** The key of a tile in the reachable set. */
export function tileKey(x: number, y: number): string {
  return `${x},${y}`;
}

/** True when the tile is in the reachable set. */
export function isReachable(reachable: Set<string>, x: number, y: number): boolean {
  return reachable.has(tileKey(x, y));
}

/**
 * True when the player can touch the tile at `(x, y)`.
 *
 * A thing the player has to reach can be picked up in mid-air, so the air
 * tiles count as well as the standing ones.
 */
export function canTouch(reachable: Set<string>, air: Set<string>, x: number, y: number): boolean {
  if (reachable.has(tileKey(x, y))) return true;
  if (air.has(tileKey(x, y))) return true;
  // The thing has a body, so standing right next to it counts too.
  if (reachable.has(tileKey(x, y + 1))) return true;
  if (reachable.has(tileKey(x - 1, y))) return true;
  if (reachable.has(tileKey(x + 1, y))) return true;
  if (reachable.has(tileKey(x, y - 1))) return true;
  return false;
}

/**
 * The rules, in the order they run.
 *
 * Order does not matter for correctness: every rule only reads the level and
 * the reachable set, never the output of another rule.
 */
const RULES: ReachRule[] = [];

/**
 * Register a rule.
 *
 * New blocker or item types add their rule here. The rule then applies to
 * every level automatically.
 */
export function registerRule(rule: ReachRule): void {
  RULES.push(rule);
}

/** Every registered rule. */
export function allRules(): readonly ReachRule[] {
  return RULES;
}

/** Remove every rule. Only used by the unit tests to stay isolated. */
export function clearRules(): void {
  RULES.length = 0;
}

/* ------------------------------------------------------------------ rules */

/**
 * The goal must be reachable.
 *
 * The goal is the one object the player has to touch to finish. If the player
 * cannot get to it, the level cannot be finished.
 */
registerRule({
  name: 'goal',
  appliesTo: [],
  check({ grid, reachable, spawn }) {
    const goals = grid.objectsOfType('goal');
    if (goals.length === 0) return [];
    const goal = goals[0]!;
    // The goal sits on the ground, so the player has to reach the tile it
    // stands on, or the tile above it (the goal has a body of its own).
    const spots = [
      { x: goal.x, y: goal.y },
      { x: goal.x, y: goal.y - 1 },
      { x: Math.floor(goal.x), y: Math.floor(goal.y) },
      { x: Math.floor(goal.x), y: Math.floor(goal.y) - 1 },
    ];
    for (const spot of spots) {
      if (isReachable(reachable, Math.floor(spot.x), Math.floor(spot.y))) return [];
    }
    return [
      {
        rule: 'goal',
        objectIndex: goal.index,
        message:
          `the goal at ${goal.x},${goal.y} cannot be reached from the spawn at ` +
          `${spawn.x},${spawn.y}`,
      },
    ];
  },
});

/**
 * Every cipher letter the level holds must be reachable.
 *
 * A letter the player can never pick up means the gate it belongs to can
 * never be spelled, which means the level cannot be finished.
 */
registerRule({
  name: 'glyph',
  appliesTo: ['glyph'],
  check({ grid, reachable, air }) {
    const problems: ReachProblem[] = [];
    for (const glyph of grid.objectsOfType('glyph')) {
      const x = Math.floor(glyph.x);
      const y = Math.floor(glyph.y);
      // A glyph floats in the air, so the player has to be able to reach the
      // tile it is in, or sweep through it with a jump.
      if (canTouch(reachable, air, x, y)) continue;
      problems.push({
        rule: 'glyph',
        objectIndex: glyph.index,
        message: `the letter "${String(glyph.spec.letter ?? '?')}" at ${glyph.x},${glyph.y} cannot be reached`,
      });
    }
    return problems;
  },
});

/**
 * Every cipher gate must be reachable.
 *
 * A gate the player cannot walk to blocks the way to the goal.
 */
registerRule({
  name: 'gate',
  appliesTo: ['gate.cipher'],
  check({ grid, reachable, air }) {
    const problems: ReachProblem[] = [];
    for (const gate of grid.objectsOfType('gate.cipher')) {
      const x = Math.floor(gate.x);
      const y = Math.floor(gate.y);
      if (canTouch(reachable, air, x, y)) continue;
      problems.push({
        rule: 'gate',
        objectIndex: gate.index,
        message: `the gate "${String(gate.spec.word ?? '?')}" at ${gate.x},${gate.y} cannot be reached`,
      });
    }
    return problems;
  },
});

/**
 * Every checkpoint must be reachable.
 *
 * A checkpoint the player cannot get to is dead weight, but it does not make
 * the level impossible — the player simply does not get it. It is still worth
 * reporting: an unreachable checkpoint is nearly always an authoring mistake.
 * It is reported as a warning, not an error.
 */
registerRule({
  name: 'checkpoint',
  appliesTo: ['checkpoint'],
  check({ grid, reachable }) {
    const problems: ReachProblem[] = [];
    for (const checkpoint of grid.objectsOfType('checkpoint')) {
      const x = Math.floor(checkpoint.x);
      const y = Math.floor(checkpoint.y);
      if (isReachable(reachable, x, y)) continue;
      if (isReachable(reachable, x, y + 1)) continue;
      problems.push({
        rule: 'checkpoint',
        objectIndex: checkpoint.index,
        message: `the checkpoint at ${checkpoint.x},${checkpoint.y} cannot be reached`,
      });
    }
    return problems;
  },
});

/**
 * A moving platform must not be the only way up.
 *
 * The check does not model the platform's travel in detail. Instead it asks
 * the conservative question: if the platform were not there at all, could the
 * player still get where they need to go? A moving platform only ever *adds*
 * options, so a level that is reachable without it is reachable with it.
 *
 * That means the checker never reports "this platform is unreachable" — it
 * would be wrong, because a platform comes to you. What it does check is that
 * the level does not *depend* on the platform for something the static
 * geometry cannot do.
 */
registerRule({
  name: 'platform',
  appliesTo: ['platform.moving'],
  check() {
    // Moving platforms only ever widen the set of moves. The static reach
    // check below already covers what is reachable without them, so there is
    // nothing to report here.
    return [];
  },
});

/**
 * A lane block must be usable.
 *
 * A `block.band` is solid in one colour band and a ghost in the other, and
 * the player can flip at any time. A band block therefore only blocks the
 * path while its band is active — and the player can always flip, so a block
 * never makes a level impossible by itself.
 *
 * The one thing that can go wrong: a block that is *never* solid where the
 * player needs it. That happens when the block sits inside the jam radius of
 * a static jammer that the player cannot get rid of, because the flip to its
 * band is refused right where the block is.
 *
 * The rule is conservative: it only complains when the block is jammed
 * solid *and* the jammer is out of reach, which is the case where the block
 * really is a wall.
 */
registerRule({
  name: 'band',
  appliesTo: ['block.band'],
  check({ grid, bandTiles }) {
    const problems: ReachProblem[] = [];

    for (const block of grid.bandBlocks) {
      // The player has to be able to stand on top of the block, in the band
      // that makes it solid. If they cannot, the block is a wall in every
      // band and the level is broken.
      const top = block.y - 1;
      const usableIn = canStandInBand(bandTiles, block.x, top, block.band);
      if (usableIn) continue;

      // A band block the player never touches is only a problem when it is
      // the only way forward. The reachability rules already report the
      // things behind it, so there is nothing to add here — unless the block
      // is jammed, in which case it can never be made solid at all.
      const jammed = grid.jammers.some((jammer) => {
        const dx = Math.max(0, Math.abs(block.x - jammer.x) - jammer.driftX);
        const dy = Math.max(0, Math.abs(block.y - jammer.y) - jammer.driftY);
        return Math.hypot(dx, dy) < jammer.radius;
      });
      if (!jammed) continue;

      problems.push({
        rule: 'band',
        objectIndex: block.index,
        message:
          `the band ${block.band} block at ${block.x},${block.y} sits inside a jammer's radius, ` +
          'so it can never be made solid',
      });
    }
    return problems;
  },
});

/**
 * Coins are optional, so an unreachable coin is never an error.
 *
 * The rule exists so a new type of optional pickup can be added later; the
 * solver asks every rule, and this one says "I do not care".
 */
registerRule({
  name: 'optional',
  appliesTo: ['coin'],
  check() {
    return [];
  },
});

/**
 * A Signal Cell must be reachable when the level has a Dead Channel Wall.
 *
 * A cell on its own is optional — a level can hand out a free speed boost.
 * But a Dead Channel Wall only burns open while the courier is overdriven,
 * and the overdrive comes from a cell. So when a level has a wall, the cell
 * that opens it has to be within reach: otherwise the wall is a wall for good
 * and the level cannot be finished.
 *
 * The rule is deliberately narrow: a level with a cell and no wall is never
 * reported, because the boost really is a gift.
 */
registerRule({
  name: 'cell',
  appliesTo: ['item.cell'],
  check({ grid, reachable, air }) {
    if (grid.deadBlocks.length === 0) return [];
    // With no cell at all the walls can never open: that is a wall problem,
    // not a cell problem, and the `dead` rule reports it.
    const cells = grid.objectsOfType('item.cell');
    if (cells.length === 0) return [];

    const problems: ReachProblem[] = [];
    for (const cell of cells) {
      const x = Math.floor(cell.x);
      const y = Math.floor(cell.y);
      if (canTouch(reachable, air, x, y)) continue;
      problems.push({
        rule: 'cell',
        objectIndex: cell.index,
        message:
          `the signal cell at ${cell.x},${cell.y} cannot be reached, ` +
          'so the dead channel walls can never be burned open',
      });
    }
    return problems;
  },
});

/**
 * Every Dead Channel Wall needs a Signal Cell of its own.
 *
 * A wall burns open only while the courier is overdriven, and one Signal Cell
 * buys ten seconds of overdrive: it opens one wall, not the whole level. So a
 * level with three walls needs three cells, each one reachable before its
 * wall. Without that, the last wall is shut for good and the level cannot be
 * finished.
 *
 * The reachability search already refuses to open a wall it has no cell for,
 * so this rule does not repeat the search: it says *which* wall is stuck and
 * how many cells the level is short, so the reason is worth saying out loud.
 */
registerRule({
  name: 'dead-cells',
  appliesTo: ['block.dead'],
  check({ grid }) {
    if (grid.deadBlocks.length === 0) return [];
    const cells = grid.objectsOfType('item.cell');
    if (cells.length === 0) return [];

    // The walls the search could open, and the ones it had to leave shut.
    const shut = grid.deadBlocks.filter((wall) => !grid.openDeadWalls.has(wall.index));
    if (shut.length === 0) return [];

    return shut.map((wall) => ({
      rule: 'dead-cells',
      objectIndex: wall.index,
      message:
        `the dead channel wall at ${wall.x},${wall.y} has no signal cell to open it: ` +
        'the overdrive from one cell lasts ten seconds and opens one wall, ' +
        `so this level needs ${grid.deadBlocks.length} cells for its ${grid.deadBlocks.length} walls`,
    }));
  },
});

/**
 * A Dead Channel Wall must have a cell behind it that opens it.
 *
 * The wall itself is handled by the reachability search: the search opens
 * the walls the player can reach and reports the things behind them as
 * unreachable. What this rule adds is the case the search cannot see: a
 * level that has a wall and no cell at all. There the wall can never open,
 * so the level is impossible and the reason is worth saying out loud.
 */
registerRule({
  name: 'dead',
  appliesTo: ['block.dead'],
  check({ grid }) {
    if (grid.deadBlocks.length === 0) return [];
    if (grid.cells.length > 0) return [];

    return grid.deadBlocks.map((wall) => ({
      rule: 'dead',
      objectIndex: wall.index,
      message:
        `the dead channel wall at ${wall.x},${wall.y} has no signal cell to open it, ` +
        'so it can never be burned through',
    }));
  },
});

/**
 * Enemies and NPCs do not block the path: the player can stomp an enemy or
 * walk past it, and an NPC is just talk.
 */
registerRule({
  name: 'passable',
  appliesTo: [
    'enemy.walker',
    'enemy.glitch',
    'enemy.jammer',
    'enemy.charger',
    'npc.keeper',
  ],
  check() {
    return [];
  },
});

/**
 * A Prism Shard must be reachable.
 *
 * The shard is the only flip that works inside a jam, so a level with a Null
 * Wall depends on it: a shard the courier can never touch cannot open the
 * way. There the unreachable shard is an error.
 *
 * A level with shards but no Null Wall may simply be handing out a treat,
 * so there an unreachable shard is only a warning: the level is still
 * finishable without it.
 */
registerRule({
  name: 'prism',
  appliesTo: ['item.prism'],
  check({ grid, reachable, air }) {
    const loadBearing = grid.nullWalls.length > 0;
    const problems: ReachProblem[] = [];
    for (const shard of grid.prisms) {
      const x = Math.floor(shard.x);
      const y = Math.floor(shard.y);
      if (canTouch(reachable, air, x, y)) continue;
      problems.push({
        rule: 'prism',
        objectIndex: shard.index,
        severity: loadBearing ? 'error' : 'warning',
        message:
          `the prism shard at ${shard.x},${shard.y} cannot be reached` +
          (loadBearing
            ? ', and it is the only flip that works inside a null wall'
            : ''),
      });
    }
    return problems;
  },
});

/**
 * A Twin Drone must be reachable.
 *
 * The drone is armour in one band and a target in the other. The courier has
 * to be able to get to it to fight it, so a drone nobody can reach is a
 * mistake in the level: it is either dead weight or an accidental wall.
 *
 * The reachability search already knows how to walk past a drone in the open
 * band, so this rule only complains when the drone itself is walled off.
 */
registerRule({
  name: 'twin',
  appliesTo: ['enemy.twin'],
  check({ grid, reachable, air }) {
    const problems: ReachProblem[] = [];
    for (const drone of grid.twins) {
      const x = Math.floor(drone.x);
      const y = Math.floor(drone.y);
      if (canTouch(reachable, air, x, y)) continue;
      problems.push({
        rule: 'twin',
        objectIndex: drone.index,
        message: `the twin drone at ${drone.x},${drone.y} cannot be reached`,
      });
    }
    return problems;
  },
});

/**
 * A Null Wall must be passable.
 *
 * The wall is a solid slab of dead signal in every band, so the only way
 * past it is over the top. When neither the tile on top of the wall nor the
 * floor beside it is reachable, the wall seals the level off and nothing
 * behind it can be reached.
 */
registerRule({
  name: 'null',
  appliesTo: ['block.null'],
  check({ grid, reachable, air }) {
    const problems: ReachProblem[] = [];
    for (const wall of grid.nullWalls) {
      const overTop = canTouch(reachable, air, wall.x, wall.y - 1);
      const alongSide = canTouch(reachable, air, wall.x + wall.w, wall.y + wall.h);
      if (overTop || alongSide) continue;
      problems.push({
        rule: 'null',
        objectIndex: wall.index,
        message:
          `the null wall at ${wall.x},${wall.y} cannot be climbed or passed, ` +
          'so it seals the level off',
      });
    }
    return problems;
  },
});

/**
 * An Echo Cache must be reachable when the level has a Lag Drone.
 *
 * The cache is bait: it drops a decoy of the courier, and the Lag Drone goes
 * after the decoy instead. A level with a drone and no reachable cache gives
 * the player no way to make the drone look away, so an unreachable cache is
 * an error there.
 *
 * A level with caches but no drone may simply be handing out a treat, so
 * there an unreachable cache is only a warning.
 */
registerRule({
  name: 'echo',
  appliesTo: ['item.echo'],
  check({ grid, reachable, air }) {
    const loadBearing = grid.lagDrones.length > 0;
    const problems: ReachProblem[] = [];
    for (const cache of grid.echoCaches) {
      const x = Math.floor(cache.x);
      const y = Math.floor(cache.y);
      if (canTouch(reachable, air, x, y)) continue;
      problems.push({
        rule: 'echo',
        objectIndex: cache.index,
        severity: loadBearing ? 'error' : 'warning',
        message:
          `the echo cache at ${cache.x},${cache.y} cannot be reached` +
          (loadBearing
            ? ', and it is the only way to draw the lag drone away'
            : ''),
      });
    }
    return problems;
  },
});

/**
 * A Lag Drone must be reachable.
 *
 * The drone is stompable like any other enemy, so it never blocks the path.
 * But a drone nobody can reach is dead weight, and in a level that is built
 * around baiting it, it means the puzzle has no answer. So an unreachable
 * drone is an error.
 */
registerRule({
  name: 'lag',
  appliesTo: ['enemy.lag'],
  check({ grid, reachable, air }) {
    const problems: ReachProblem[] = [];
    for (const drone of grid.lagDrones) {
      const x = Math.floor(drone.x);
      const y = Math.floor(drone.y);
      if (canTouch(reachable, air, x, y)) continue;
      problems.push({
        rule: 'lag',
        objectIndex: drone.index,
        message: `the lag drone at ${drone.x},${drone.y} cannot be reached`,
      });
    }
    return problems;
  },
});

/**
 * A Data Block must be passable.
 *
 * The block opens on a shared beat, so it is never a permanent wall: the
 * reachability search already treats it as ground rather than a wall, which
 * is the generous reading and keeps the check from accusing a level that a
 * player can finish.
 *
 * What the search cannot see is a block that has nowhere to go: a block that
 * is the only floor under a ledge the player has to reach, with nothing
 * around it. The check asks for the simple thing — is there ground beside or
 * above the block that the player can stand on? — and reports the block when
 * there is not.
 */
registerRule({
  name: 'flicker',
  appliesTo: ['block.flicker'],
  check({ grid, reachable, air }) {
    const problems: ReachProblem[] = [];
    for (const block of grid.flickerBlocks) {
      // The top of the block: the courier can land there while it is solid.
      const overTop = canTouch(reachable, air, block.x, block.y - 1);
      // The floor beside it: the courier can walk past it.
      const alongSide = canTouch(reachable, air, block.x + block.w, block.y + block.h);
      if (overTop || alongSide) continue;
      problems.push({
        rule: 'flicker',
        objectIndex: block.index,
        message:
          `the data block at ${block.x},${block.y} cannot be climbed or passed, ` +
          'so it seals the level off',
      });
    }
    return problems;
  },
});

/**
 * A Rewind Spool must be reachable.
 *
 * The spool is the courier's way back to the last antenna. A spool the
 * courier can never touch is a pickup that is not there, so it is an error
 * in a level that has one: the level meant to give the player a rewind and
 * did not.
 */
registerRule({
  name: 'spool',
  appliesTo: ['item.spool'],
  check({ grid, reachable, air }) {
    const problems: ReachProblem[] = [];
    for (const spool of grid.spools) {
      const x = Math.floor(spool.x);
      const y = Math.floor(spool.y);
      if (canTouch(reachable, air, x, y)) continue;
      problems.push({
        rule: 'spool',
        objectIndex: spool.index,
        message: `the rewind spool at ${spool.x},${spool.y} cannot be reached`,
      });
    }
    return problems;
  },
});

/**
 * A Tracker must be reachable.
 *
 * The Tracker is stompable like any other enemy, so it never blocks the path.
 * But a Tracker nobody can reach is dead weight, and in a level built around
 * the Tracker's dive-and-crawl rule it means the puzzle has no answer. So an
 * unreachable Tracker is an error.
 */
registerRule({
  name: 'tracker',
  appliesTo: ['enemy.tracker'],
  check({ grid, reachable, air }) {
    const problems: ReachProblem[] = [];
    for (const tracker of grid.trackers) {
      const x = Math.floor(tracker.x);
      const y = Math.floor(tracker.y);
      if (canTouch(reachable, air, x, y)) continue;
      problems.push({
        rule: 'tracker',
        objectIndex: tracker.index,
        message: `the tracker at ${tracker.x},${tracker.y} cannot be reached`,
      });
    }
    return problems;
  },
});

/**
 * A Signal Bridge must be passable.
 *
 * The bridge is solid in one lane and a hole in the other, and the courier
 * can flip lanes, so the bridge is never a wall for good. What the search
 * cannot see is a bridge that has nowhere to go: a bridge that is the only
 * floor under a ledge the courier has to reach, with nothing around it.
 * The check asks for ground beside or above it, and reports the bridge when
 * there is not.
 */
registerRule({
  name: 'bridge',
  appliesTo: ['block.bridge'],
  check({ grid, reachable, air }) {
    const problems: ReachProblem[] = [];
    for (const bridge of grid.bridges) {
      // The top of the bridge: the courier can land there while it is solid.
      const overTop = canTouch(reachable, air, bridge.x, bridge.y - 1);
      // The floor beside it: the courier can walk past it.
      const alongSide = canTouch(reachable, air, bridge.x + bridge.w, bridge.y + bridge.h);
      if (overTop || alongSide) continue;
      problems.push({
        rule: 'bridge',
        objectIndex: bridge.index,
        message:
          `the signal bridge at ${bridge.x},${bridge.y} cannot be climbed or passed, ` +
          'so it seals the level off',
      });
    }
    return problems;
  },
});

/**
 * A Flare must be reachable.
 *
 * A Flare is the courier's light. A Flare nobody can touch is a pickup that
 * is not there, so it is an error in a level that has one: the level meant to
 * light the tower and did not.
 */
registerRule({
  name: 'flare',
  appliesTo: ['item.flare'],
  check({ grid, reachable, air }) {
    const problems: ReachProblem[] = [];
    for (const flare of grid.flares) {
      const x = Math.floor(flare.x);
      const y = Math.floor(flare.y);
      if (canTouch(reachable, air, x, y)) continue;
      problems.push({
        rule: 'flare',
        objectIndex: flare.index,
        message: `the flare at ${flare.x},${flare.y} cannot be reached`,
      });
    }
    return problems;
  },
});

/**
 * An Umbra must be reachable.
 *
 * The Umbra is stompable like any other enemy, so it never blocks the path.
 * But an Umbra nobody can reach is dead weight, and in a level built around
 * the "light it up and it comes out" rule it means the puzzle has no answer.
 * So an unreachable Umbra is an error.
 */
registerRule({
  name: 'umbra',
  appliesTo: ['enemy.umbra'],
  check({ grid, reachable, air }) {
    const problems: ReachProblem[] = [];
    for (const umbra of grid.umbras) {
      const x = Math.floor(umbra.x);
      const y = Math.floor(umbra.y);
      if (canTouch(reachable, air, x, y)) continue;
      problems.push({
        rule: 'umbra',
        objectIndex: umbra.index,
        message: `the umbra at ${umbra.x},${umbra.y} cannot be reached`,
      });
    }
    return problems;
  },
});

/**
 * A Sequence Gate must be reachable.
 *
 * The gate is a wall until the courier repeats its arrows, and they can
 * always do that standing next to it. So the gate never makes a level
 * impossible by itself — but a gate nobody can reach seals the level off, and
 * the arrows on it would never be pressed. So the courier has to be able to
 * stand beside the gate or land on top of it.
 */
registerRule({
  name: 'sequence',
  appliesTo: ['block.sequence'],
  check({ grid, reachable, air }) {
    const problems: ReachProblem[] = [];
    for (const gate of grid.sequenceGates) {
      // The courier stands beside the gate and presses the arrows, so a tile
      // next to the door is enough.
      let beside = false;
      for (let dy = 0; dy < gate.h && !beside; dy++) {
        for (let dx = -1; dx <= gate.w && !beside; dx++) {
          if (canTouch(reachable, air, gate.x + dx, gate.y + dy)) beside = true;
        }
      }
      // Standing on top of the gate is enough too.
      if (!beside && canTouch(reachable, air, gate.x, gate.y - 1)) beside = true;
      if (beside) continue;
      problems.push({
        rule: 'sequence',
        objectIndex: gate.index,
        message:
          `the sequence gate at ${gate.x},${gate.y} cannot be reached, ` +
          'so its arrows could never be pressed',
      });
    }
    return problems;
  },
});

/** The rules that know about a given object type. */export function rulesFor(type: string): ReachRule[] {
  return RULES.filter((rule) => rule.appliesTo.includes(type));
}

/** Build the context a rule needs. */
export function makeContext(
  level: LevelDef,
  grid: LevelGrid,
  reachable: Set<string>,
  air: Set<string> = new Set(),
  bandTiles: Set<string> = new Set(),
): RuleContext {
  return {
    level,
    grid,
    model: modelFor(grid.tileSize),
    reachable,
    air,
    bandTiles,
    spawn: { x: level.playerStart?.x ?? 0, y: level.playerStart?.y ?? 0 },
  };
}

/**
 * True when the player can stand on the tile at `(x, y)` in the given band.
 */
export function canStandInBand(
  bandTiles: Set<string>,
  x: number,
  y: number,
  band: Band,
): boolean {
  return bandTiles.has(`${x},${y},${band}`);
}

/** Re-exported for convenience. */
export { buildGrid };
export type { LevelObject, SpawnSpec };
