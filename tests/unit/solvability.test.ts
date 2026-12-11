import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  buildGrid,
  canFlipAt,
  isGroundInBand,
  isWallInBand,
  registerBlockerKind,
} from '../../src/solve/grid';
import {
  arcHeightAt,
  jumpArcs,
  jumpDistance,
  jumpHeight,
  landingDistance,
  maxReach,
  modelFor,
  springArcs,
  springHeight,
} from '../../src/solve/movement';
import { computeReachability, reachableTiles } from '../../src/solve/reach';
import { checkSolvable, solvabilityMessages } from '../../src/solve/solver';
import { allRules, clearRules, registerRule } from '../../src/solve/rules';
import type { LevelDef, SpawnSpec, TileKind } from '../../src/types';

/**
 * The solvability check.
 *
 * The check has one job: never let a level through that a player cannot
 * finish, and never block a level a player can. The tests below are split
 * into the two halves of that promise.
 */

const LEGEND = { '#': 'solid', '=': 'oneway', '^': 'spike', S: 'spring' } as const;

/** Build a level from a map and a list of objects. */
function level(map: string[], objects: SpawnSpec[] = [], extra: Partial<LevelDef> = {}): LevelDef {
  return {
    id: 'test-1',
    world: 1,
    name: 'Test',
    playerStart: { x: 2, y: 0 },
    legend: { ...LEGEND },
    map,
    objects,
    ...extra,
  };
}

/**
 * A flat floor: one row of air above a row of ground.
 *
 * The player stands on row 0, so row 1 is the ground.
 */
function flatMap(width: number): string[] {
  return ['.'.repeat(width), '#'.repeat(width)];
}

/** A map with one hole in the floor, `gap` tiles wide, starting at `at`. */
function mapWithGap(width: number, at: number, gap: number): string[] {
  const row = '#'.repeat(at) + '.'.repeat(gap) + '#'.repeat(width - at - gap);
  return ['.'.repeat(width), row];
}

/**
 * A map with a hole that only a lane block can fill.
 *
 * The hole is six tiles wide, so no jump crosses it: the player has to flip
 * the band to make the block solid and walk over it. The floor is on the
 * last row, so there is room above it for a jammer to hover.
 */
function mapWithLaneGap(): string[] {
  const width = 12;
  const map: string[] = [];
  for (let i = 0; i < 5; i++) map.push('.'.repeat(width));
  map.push('#'.repeat(3) + '......' + '#'.repeat(width - 9));
  return map;
}

/** The row the player stands on in `mapWithLaneGap`. */
const LANE_FLOOR = 4;

/**
 * A map with a full-height Dead Channel Wall in it.
 *
 * The wall sits in the gap at column `at` and runs from the floor up to the
 * ceiling, so the only way past it is to burn it open.
 */
function mapWithDeadWall(width: number, at: number): string[] {
  const map: string[] = [];
  for (let i = 0; i < 4; i++) map.push('.'.repeat(width));
  map.push('#'.repeat(width));
  return map;
}

/* ------------------------------------------------------------------ model */

describe('the movement model', () => {
  const model = modelFor(32);

  it('reads its numbers from the game tuning', () => {
    // 650 px/s against 1900 px/s² gives 111 px, which is 3.47 tiles.
    expect(jumpHeight(model) / 32).toBeCloseTo(3.47, 1);
    expect(model.gravity).toBe(1900);
    expect(model.maxRun).toBe(265);
  });

  it('knows how far a jump carries the player', () => {
    // 265 px/s for 0.684 s is 181 px, which is 5.67 tiles.
    expect(jumpDistance(model.jumpVelocity, model) / 32).toBeCloseTo(5.67, 1);
  });

  it('knows how high a spring throws the player', () => {
    // 1000 px/s against 1900 px/s² gives 263 px, which is 8.2 tiles.
    expect(springHeight(model) / 32).toBeCloseTo(8.2, 1);
  });

  it('offers a family of jumps, because the player can cut the jump short', () => {
    const arcs = jumpArcs(model);
    expect(arcs.length).toBeGreaterThan(1);
    // The list runs from the shortest hop to the full jump.
    expect(arcs[0]!.height).toBeLessThan(arcs[arcs.length - 1]!.height);
    expect(arcs[0]!.reach).toBeLessThan(arcs[arcs.length - 1]!.reach);
  });

  it('gives a spring a single, much bigger arc', () => {
    const arcs = springArcs(model);
    const tallest = arcs.reduce((max, arc) => Math.max(max, arc.height), 0);
    expect(tallest).toBeGreaterThan(jumpHeight(model) / 32);
  });

  it('shapes the arc as a parabola', () => {
    const arc = { height: 4, reach: 8 };
    expect(arcHeightAt(arc, 0)).toBe(0);
    expect(arcHeightAt(arc, 4)).toBeCloseTo(4);
    expect(arcHeightAt(arc, 8)).toBe(0);
    // Outside the arc there is nothing.
    expect(arcHeightAt(arc, 9)).toBe(0);
    expect(arcHeightAt(arc, -1)).toBe(0);
  });

  it('leaves a margin on every horizontal reach', () => {
    // Nine tenths of the real reach, so no level depends on the last pixel.
    const arcs = jumpArcs(model);
    const full = arcs[arcs.length - 1]!;
    expect(full.reach).toBeLessThan(jumpDistance(model.jumpVelocity, model) / 32);
    expect(maxReach(arcs)).toBeCloseTo(full.reach, 5);
  });

  it('finds the shortest jump that reaches a drop', () => {
    const arcs = jumpArcs(model);
    const distance = landingDistance(2, arcs);
    expect(distance).toBeDefined();
    // A hop is enough for a two-tile drop, so the distance is short.
    expect(distance!).toBeLessThan(4);
  });

  it('cannot reach a drop no jump is high enough for', () => {
    const arcs = jumpArcs(model);
    const tallest = arcs.reduce((max, arc) => Math.max(max, arc.height), 0);
    expect(landingDistance(Math.ceil(tallest) + 2, arcs)).toBeUndefined();
  });
});

/* ------------------------------------------------------------------- grid */

describe('the level grid', () => {
  it('reads the tile kinds out of the legend', () => {
    const grid = buildGrid(level(['.#.', '###']));
    expect(grid.width).toBe(3);
    expect(grid.height).toBe(2);
    // Row 0 is ".#." — the middle tile is solid.
    expect(grid.isSolid(1, 0)).toBe(true);
    expect(grid.isSolid(0, 0)).toBe(false);
    expect(grid.isSolid(1, 1)).toBe(true);
  });

  it('treats a band block as solid only in its own band', () => {
    const grid = buildGrid(
      level(['.....', '.....'], [{ type: 'block.band', x: 2, y: 1, band: 'A', w: 2, h: 1 }]),
    );
    expect(isWallInBand(grid, 2, 1, 'A')).toBe(true);
    expect(isWallInBand(grid, 2, 1, 'B')).toBe(false);
    // And the block is ground for the player only in its own band.
    expect(isGroundInBand(grid, 2, 1, 'A')).toBe(true);
    expect(isGroundInBand(grid, 2, 1, 'B')).toBe(false);
  });

  it('refuses a flip inside the jam radius of a static jammer', () => {
    const grid = buildGrid(
      level(['.......', '.......'], [{ type: 'enemy.jammer', x: 3, y: 0 }]),
    );
    // The jam radius is five tiles.
    expect(canFlipAt(grid, 3, 0)).toBe(false);
    expect(canFlipAt(grid, 8, 0)).toBe(false);
    expect(canFlipAt(grid, 20, 0)).toBe(true);
  });

  it('takes a new tile kind from the blocker table', () => {
    // A later module adds a new kind and says what it does. The grid and
    // the reachability search pick it up without any change.
    registerBlockerKind('crumble', { blocks: false, stands: false, deadly: true });
    const grid = buildGrid(
      level(['..c..', '.....'], [], { legend: { ...LEGEND, c: 'crumble' as TileKind } }),
    );
    // A crumbling tile is not a wall, so the player can walk through it.
    expect(grid.isSolid(2, 0)).toBe(false);
    // But it is not ground either, so the player cannot stand on it.
    expect(isGroundInBand(grid, 2, 1, 'A')).toBe(false);
  });
});

/* ------------------------------------------------------------ reachability */

describe('the reachability search', () => {
  const model = modelFor(32);

  it('reaches the far end of a flat floor', () => {
    const grid = buildGrid(level(flatMap(40), [], { playerStart: { x: 2, y: 0 } }));
    const reach = computeReachability(grid, { x: 2, y: 0 }, model);
    expect(reach.tiles.has('39,0')).toBe(true);
  });

  it('does not reach across a gap that is wider than a jump', () => {
    // A twelve-tile hole: no jump is twelve tiles wide.
    const grid = buildGrid(
      level(mapWithGap(30, 5, 12), [], { playerStart: { x: 1, y: 0 } }),
    );
    const reach = computeReachability(grid, { x: 1, y: 0 }, model);
    expect(reach.tiles.has('5,0')).toBe(false);
    expect(reach.tiles.has('16,0')).toBe(false);
  });

  it('reaches across a gap that a jump does clear', () => {
    const grid = buildGrid(
      level(mapWithGap(30, 5, 4), [], { playerStart: { x: 1, y: 0 } }),
    );
    const reach = computeReachability(grid, { x: 1, y: 0 }, model);
    expect(reach.tiles.has('9,0')).toBe(true);
  });

  it('reaches a letter that floats above the floor', () => {
    const grid = buildGrid(
      level(flatMap(20), [{ type: 'glyph', x: 5, y: 0, letter: 'A' }], {
        playerStart: { x: 2, y: 0 },
      }),
    );
    const reach = computeReachability(grid, { x: 2, y: 0 }, model);
    expect(reach.air.has('5,0')).toBe(true);
  });

  it('crosses a lane block in the band that makes it solid', () => {
    // The floor has a hole that a band A block fills.
    const grid = buildGrid(
      level(mapWithGap(30, 5, 3), [{ type: 'block.band', x: 5, y: 1, band: 'A', w: 3, h: 1 }], {
        playerStart: { x: 1, y: 0 },
      }),
    );
    const reach = computeReachability(grid, { x: 1, y: 0 }, model);
    // The block is solid in band A, so the player walks over it.
    expect(reach.tiles.has('6,0')).toBe(true);
    expect(reach.tiles.has('7,0')).toBe(true);
    expect(reach.tiles.has('9,0')).toBe(true);
  });

  it('crosses a lane block by flipping the band on the way', () => {
    // The hole is filled by a band B block, so the player has to flip.
    const grid = buildGrid(
      level(mapWithGap(30, 5, 3), [{ type: 'block.band', x: 5, y: 1, band: 'B', w: 3, h: 1 }], {
        playerStart: { x: 1, y: 0 },
      }),
    );
    const reach = computeReachability(grid, { x: 1, y: 0 }, model);
    expect(reach.tiles.has('7,0')).toBe(true);
    expect(reach.tiles.has('9,0')).toBe(true);
  });

  it('cannot cross a lane block whose band the player cannot reach', () => {
    // A band B block fills the hole, but a jammer hovers above it: the flip
    // to band B is refused exactly where the player needs it, and the
    // jammer is too high up to stomp.
    const grid = buildGrid(
      level(
        mapWithLaneGap(),
        [
          { type: 'block.band', x: 3, y: LANE_FLOOR + 1, band: 'B', w: 6, h: 1 },
          { type: 'enemy.jammer', x: 3, y: 0 },
        ],
        { playerStart: { x: 1, y: LANE_FLOOR } },
      ),
    );
    const reach = computeReachability(grid, { x: 1, y: LANE_FLOOR }, model);
    // The player cannot flip to band B at the block, so it stays a hole.
    expect(reach.tiles.has('5,4')).toBe(false);
  });

  it('crosses a lane block once the jammer that blocked the flip is stomped', () => {
    // The same level, but the jammer hovers low enough for the player to
    // jump on it and take it out of the way.
    const grid = buildGrid(
      level(
        mapWithLaneGap(),
        [
          { type: 'block.band', x: 3, y: LANE_FLOOR + 1, band: 'B', w: 6, h: 1 },
          { type: 'enemy.jammer', x: 3, y: 2 },
        ],
        { playerStart: { x: 1, y: LANE_FLOOR } },
      ),
    );
    const reach = computeReachability(grid, { x: 1, y: LANE_FLOOR }, model);
    expect(reach.tiles.has('5,4')).toBe(true);
  });

  it('reaches the goal of every shipped level', () => {
    // Every level in the game must be finishable.
    const paths = [
      'src/levels/channel1/1-1.json',
      'src/levels/channel1/1-2.json',
      'src/levels/channel1/1-3.json',
      'src/levels/channel2/2-1.json',
      'src/levels/channel3/3-1.json',
      'src/levels/channel4/4-1.json',
    ];
    for (const path of paths) {
      const def = JSON.parse(readFileSync(resolve(process.cwd(), path), 'utf8')) as LevelDef;
      const result = checkSolvable(def);
      expect(
        solvabilityMessages(result).errors,
        `${def.id} must be finishable`,
      ).toEqual([]);
      expect(result.solvable).toBe(true);
    }
  });
});

/* --------------------------------------------------------------- the check */

describe('the solvability check', () => {
  it('passes a level the player can finish', () => {
    const result = checkSolvable(
      level(flatMap(30), [{ type: 'goal', x: 25, y: 0 }], { playerStart: { x: 2, y: 0 } }),
    );
    expect(result.errors).toEqual([]);
    expect(result.solvable).toBe(true);
  });

  it('fails a level whose goal is walled off by a gap that is too wide', () => {
    const result = checkSolvable(
      level(mapWithGap(30, 5, 12), [{ type: 'goal', x: 20, y: 0 }], { playerStart: { x: 1, y: 0 } }),
    );
    expect(result.solvable).toBe(false);
    expect(solvabilityMessages(result).errors.join(' ')).toContain('goal');
  });

  it('fails a level whose letter cannot be picked up', () => {
    // The letter floats in a sealed pocket beyond a hole that is too wide.
    const result = checkSolvable(
      level(mapWithGap(30, 5, 12), [{ type: 'glyph', x: 20, y: 0, letter: 'X' }], {
        playerStart: { x: 1, y: 0 },
      }),
    );
    expect(result.solvable).toBe(false);
    expect(solvabilityMessages(result).errors.join(' ')).toContain('letter');
  });

  it('fails a level whose gate cannot be reached', () => {
    const result = checkSolvable(
      level(mapWithGap(30, 5, 12), [{ type: 'gate.cipher', x: 20, y: 0, word: 'CODE' }], {
        playerStart: { x: 1, y: 0 },
      }),
    );
    expect(result.solvable).toBe(false);
    expect(solvabilityMessages(result).errors.join(' ')).toContain('gate');
  });

  it('fails a level whose lane block can never be made solid', () => {
    // The floor has a hole that only a band B block fills, and a jammer
    // hovers far above it, so the flip is refused where it is needed and
    // the drone cannot be stomped.
    const result = checkSolvable(
      level(
        mapWithLaneGap(),
        [
          { type: 'block.band', x: 3, y: LANE_FLOOR + 1, band: 'B', w: 6, h: 1 },
          { type: 'enemy.jammer', x: 3, y: 0 },
          { type: 'goal', x: 10, y: LANE_FLOOR },
        ],
        { playerStart: { x: 1, y: LANE_FLOOR } },
      ),
    );
    expect(result.solvable).toBe(false);
    expect(solvabilityMessages(result).errors.join(' ')).toContain('goal');
  });

  it('warns about an unreachable checkpoint without failing the level', () => {
    const result = checkSolvable(
      level(
        mapWithGap(30, 5, 12),
        [
          { type: 'checkpoint', x: 20, y: 0 },
          { type: 'goal', x: 2, y: 0 },
        ],
        { playerStart: { x: 1, y: 0 } },
      ),
    );
    expect(result.solvable).toBe(true);
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(solvabilityMessages(result).warnings.join(' ')).toContain('checkpoint');
  });

  it('does not complain about an unreachable coin', () => {
    const result = checkSolvable(
      level(mapWithGap(30, 5, 12), [{ type: 'coin', x: 20, y: 0 }], {
        playerStart: { x: 1, y: 0 },
      }),
    );
    expect(result.errors).toEqual([]);
  });

  it('counts the tiles the player can stand on', () => {
    const result = checkSolvable(
      level(flatMap(20), [{ type: 'goal', x: 15, y: 0 }], { playerStart: { x: 2, y: 0 } }),
    );
    expect(result.reachableTiles).toBeGreaterThan(10);
  });
});

/* ------------------------------------------------------------ green glass */

describe('the dead channel wall', () => {
  it('is a wall while it is shut', () => {
    const grid = buildGrid(
      level(flatMap(20), [{ type: 'block.dead', x: 10, y: 0, w: 1, h: 1 }]),
    );
    expect(grid.isDeadWall(10, 0)).toBe(true);
    expect(isWallInBand(grid, 10, 0, 'A')).toBe(true);
    expect(isWallInBand(grid, 10, 0, 'B')).toBe(true);
  });

  it('stops being a wall once it has burned open', () => {
    const grid = buildGrid(
      level(flatMap(20), [{ type: 'block.dead', x: 10, y: 0, w: 1, h: 1 }]),
    );
    grid.openDeadWalls.add(0);
    expect(isWallInBand(grid, 10, 0, 'A')).toBe(false);
  });

  it('is found from the grid as a rectangle in tiles', () => {
    const grid = buildGrid(
      level(flatMap(20), [{ type: 'block.dead', x: 10, y: 0, w: 3, h: 2 }]),
    );
    expect(grid.deadBlocks).toHaveLength(1);
    expect(grid.deadBlocks[0]).toMatchObject({ x: 10, y: 0, w: 3, h: 2 });
    expect(grid.deadBlockAt(12, 1)).toBeDefined();
    expect(grid.deadBlockAt(13, 1)).toBeUndefined();
  });

  it('lets the player through when a cell opens it', () => {
    // The cell is on the near side of the wall, so the player can pick it up,
    // burn the wall open and carry on to the goal.
    const result = checkSolvable(
      level(
        mapWithDeadWall(30, 12),
        [
          { type: 'item.cell', x: 4, y: 0 },
          { type: 'block.dead', x: 12, y: 0, w: 1, h: 4 },
          { type: 'goal', x: 25, y: 4 },
        ],
        { playerStart: { x: 2, y: 4 } },
      ),
    );
    expect(result.errors).toEqual([]);
    expect(result.solvable).toBe(true);
  });

  it('reports a level as impossible when the cell is behind the wall', () => {
    // The only cell is on the far side of the only wall, so the wall can
    // never be burned open.
    const result = checkSolvable(
      level(
        mapWithDeadWall(30, 12),
        [
          { type: 'item.cell', x: 20, y: 0 },
          { type: 'block.dead', x: 12, y: 0, w: 1, h: 4 },
          { type: 'goal', x: 25, y: 4 },
        ],
        { playerStart: { x: 2, y: 4 } },
      ),
    );
    expect(result.solvable).toBe(false);
    expect(solvabilityMessages(result).errors.join(' ')).toContain('goal');
  });

  it('reports a wall that has no cell to open it', () => {
    const result = checkSolvable(
      level(
        mapWithDeadWall(30, 12),
        [
          { type: 'block.dead', x: 12, y: 0, w: 1, h: 4 },
          { type: 'goal', x: 25, y: 4 },
        ],
        { playerStart: { x: 2, y: 4 } },
      ),
    );
    expect(result.solvable).toBe(false);
    expect(solvabilityMessages(result).errors.join(' ')).toContain('dead channel wall');
  });

  it('does not complain about a cell in a level with no walls', () => {
    // A cell on its own is a gift, not a problem.
    const result = checkSolvable(
      level(flatMap(30), [{ type: 'item.cell', x: 20, y: 0 }, { type: 'goal', x: 25, y: 0 }], {
        playerStart: { x: 2, y: 0 },
      }),
    );
    expect(result.errors).toEqual([]);
  });

  it('lets the overdrive open a gap that is too wide to jump', () => {
    // A six-tile gap: a normal jump carries about five tiles, so only the
    // overdriven courier gets across. The cell is on the near side, so the
    // player can pick it up and then jump.
    const result = checkSolvable(
      level(
        mapWithGap(30, 8, 6),
        [
          { type: 'item.cell', x: 4, y: 0 },
          { type: 'goal', x: 25, y: 0 },
        ],
        { playerStart: { x: 2, y: 0 } },
      ),
    );
    expect(result.errors).toEqual([]);
    expect(result.solvable).toBe(true);
  });

  it('calls a level impossible when the gap needs the overdrive and there is no cell', () => {
    const result = checkSolvable(
      level(mapWithGap(30, 8, 6), [{ type: 'goal', x: 25, y: 0 }], {
        playerStart: { x: 2, y: 0 },
      }),
    );
    expect(result.solvable).toBe(false);
    expect(solvabilityMessages(result).errors.join(' ')).toContain('goal');
  });

  it('reports a cell the player cannot reach when the level has a wall', () => {
    const result = checkSolvable(
      level(
        mapWithGap(30, 5, 12),
        [
          { type: 'item.cell', x: 20, y: 0 },
          { type: 'block.dead', x: 10, y: 0, w: 1, h: 1 },
          { type: 'goal', x: 25, y: 0 },
        ],
        { playerStart: { x: 1, y: 0 } },
      ),
    );
    expect(result.solvable).toBe(false);
    expect(solvabilityMessages(result).errors.join(' ')).toContain('signal cell');
  });
});

/* ------------------------------------------------------------------ rules */

describe('the reachability rules', () => {
  it('are all registered', () => {
    const names = allRules().map((rule) => rule.name);
    expect(names).toContain('goal');
    expect(names).toContain('glyph');
    expect(names).toContain('gate');
    expect(names).toContain('band');
  });

  it('accept a new rule for a new object type', () => {
    const before = allRules().length;
    registerRule({
      name: 'test-rule',
      appliesTo: ['test.thing'],
      check() {
        return [];
      },
    });
    expect(allRules().length).toBe(before + 1);
    clearRules();
    registerRule({
      name: 'goal',
      appliesTo: [],
      check() {
        return [];
      },
    });
  });
});

/* ------------------------------------------------------------- reachability */

describe('the reachability helper', () => {
  it('is the same as the search itself', () => {
    const grid = buildGrid(level(flatMap(20), [], { playerStart: { x: 2, y: 0 } }));
    const reach = reachableTiles(grid, { x: 2, y: 0 }, modelFor(32));
    expect(reach.tiles.size).toBeGreaterThan(0);
  });
});
