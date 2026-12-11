import { describe, expect, it } from 'vitest';
import { prismFlip } from '../../src/systems/prism';
import { TWIN_OPEN_MS, TWIN_STUN_MS, TwinBrain } from '../../src/systems/twin';
import {
  NULL_JAM_RADIUS_PX,
  NULL_JAM_RADIUS_TILES,
  nullJamStrength,
  nullWallJams,
} from '../../src/systems/nullwall';
import { NULL_JAM_RADIUS_PX as SOLVER_NULL_JAM_RADIUS_PX } from '../../src/solve/grid';
import { buildGrid, canFlipAt, isWallInBand } from '../../src/solve/grid';
import { computeReachability } from '../../src/solve/reach';
import { modelFor } from '../../src/solve/movement';
import { levelFacts } from '../../src/ai/levelFacts';
import type { Band } from '../../src/types';

/**
 * The three Neon Dusk Strip mechanics.
 *
 * The rules of each mechanic live in `src/systems`, away from Phaser, so
 * they can be tested here in plain Node. These tests are the promise that
 * each mechanic behaves the way the levels and Puku's lines say it does.
 */

/* ------------------------------------------------------------ prism shard */

describe('the prism shard', () => {
  const player = { x: 0, y: 0, w: 24, h: 32 };

  it('swaps the lane', () => {
    const result = prismFlip('A', player, []);
    expect(result).toEqual({ ok: true, band: 'B' });
    expect(prismFlip('B', player, [])).toEqual({ ok: true, band: 'A' });
  });

  it('is refused when a block of the other lane would close on the courier', () => {
    // A pink block covering the courier's tile: flipping to band B would put
    // solid geometry inside them.
    const blocks = [{ band: 'B' as Band, rect: { x: 0, y: 0, w: 32, h: 32 } }];
    expect(prismFlip('A', player, blocks)).toEqual({ ok: false, reason: 'blocked' });
  });

  it('is refused only by the lane it would swap into', () => {
    // The block is in band A, the courier is in band A. Flipping into band B
    // is safe, because the band A block is a ghost there.
    const blocks = [{ band: 'A' as Band, rect: { x: 0, y: 0, w: 32, h: 32 } }];
    expect(prismFlip('A', player, blocks)).toEqual({ ok: true, band: 'B' });
  });

  it('lets the courier through a gap it does not quite fill', () => {
    // The block starts one pixel to the right of the courier: no overlap.
    const blocks = [{ band: 'B' as Band, rect: { x: 24, y: 0, w: 32, h: 32 } }];
    expect(prismFlip('A', player, blocks)).toEqual({ ok: true, band: 'B' });
  });
});

/* ------------------------------------------------------------- twin drone */

describe('the twin drone', () => {
  it('starts with its shell shut', () => {
    const brain = new TwinBrain('A');
    expect(brain.current).toBe('shelled');
    expect(brain.solid).toBe(true);
    expect(brain.vulnerable).toBe(false);
  });

  it('opens in the other lane', () => {
    const brain = new TwinBrain('A');
    expect(brain.update('B', 0)).toBe('opened');
    expect(brain.solid).toBe(false);
    expect(brain.vulnerable).toBe(true);
  });

  it('stays shut in its own lane', () => {
    const brain = new TwinBrain('A');
    expect(brain.update('A', 0)).toBe('shelled');
    expect(brain.solid).toBe(true);
  });

  it('keeps the shell open for a moment even if the courier flips back', () => {
    const brain = new TwinBrain('A');
    brain.update('B', 0);
    // The band is back to the armour band, but the shell is still open for
    // the rest of its window: the player is not punished for a quick change
    // of mind.
    expect(brain.update('A', 10)).toBe('opened');
    expect(brain.solid).toBe(false);
  });

  it('closes the open shell when the open time runs out', () => {
    const brain = new TwinBrain('A');
    brain.update('B', 0);
    expect(brain.update('B', TWIN_OPEN_MS - 1)).toBe('opened');
    expect(brain.update('B', TWIN_OPEN_MS)).toBe('shelled');
  });

  it('is stunned by a stomp, and recovers', () => {
    const brain = new TwinBrain('A');
    brain.stun(0);
    expect(brain.current).toBe('stunned');
    expect(brain.solid).toBe(false);
    expect(brain.stunned).toBe(true);
    expect(brain.update('B', TWIN_STUN_MS - 1)).toBe('stunned');
    expect(brain.update('B', TWIN_STUN_MS)).toBe('shelled');
  });

  it('reports how long the shell stays open', () => {
    const brain = new TwinBrain('A');
    expect(brain.openRemaining(0)).toBe(0);
    brain.update('B', 100);
    expect(brain.openRemaining(100)).toBe(TWIN_OPEN_MS);
    expect(brain.openRemaining(100 + TWIN_OPEN_MS)).toBe(0);
  });
});

/* -------------------------------------------------------------- null wall */

describe('the null wall', () => {
  const wall = { x: 0, y: 0, w: 32, h: 64 };

  it('jams the flip inside its radius', () => {
    expect(nullWallJams(wall, 0, 0)).toBe(true);
    expect(nullWallJams(wall, 100, 0)).toBe(true);
  });

  it('does not jam the flip far away from it', () => {
    expect(nullWallJams(wall, 400, 400)).toBe(false);
  });

  it('measures the jam from the edge of the wall, not from its centre', () => {
    // The wall is two tiles tall, so a courier 100 px above its top edge is
    // 100 px from the wall, but further from the centre.
    expect(nullWallJams(wall, 0, -100)).toBe(true);
    expect(nullWallJams(wall, 0, -200)).toBe(false);
  });

  it('is strongest right at the wall and fades to nothing', () => {
    expect(nullJamStrength(0)).toBe(1);
    expect(nullJamStrength(NULL_JAM_RADIUS_PX)).toBe(0);
    expect(nullJamStrength(NULL_JAM_RADIUS_PX * 2)).toBe(0);
    expect(nullJamStrength(NULL_JAM_RADIUS_PX / 2)).toBeCloseTo(0.5, 5);
  });

  it('never reports a negative strength', () => {
    expect(nullJamStrength(-100)).toBe(1);
  });

  it('uses the same radius in the game and in the solver', () => {
    expect(NULL_JAM_RADIUS_PX).toBe(SOLVER_NULL_JAM_RADIUS_PX);
    expect(NULL_JAM_RADIUS_TILES).toBeCloseTo(NULL_JAM_RADIUS_PX / 32, 5);
  });
});

/* -------------------------------------------------- the solver knows them */

describe('the solvability check knows the Neon Dusk mechanics', () => {
  /** A small flat level with a floor and a goal, used as a blank canvas. */
  function blankLevel(): {
    id: string;
    world: number;
    name: string;
    playerStart: { x: number; y: number };
    legend: Record<string, 'solid' | 'oneway' | 'spike' | 'spring'>;
    map: string[];
    objects?: Array<Record<string, unknown> & { type: string; x: number; y: number }>;
  } {
    return {
      id: 'test-1',
      world: 2,
      name: 'Test',
      playerStart: { x: 1, y: 8 },
      legend: { '#': 'solid', '=': 'oneway' },
      map: [
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '##########',
      ],
      objects: [{ type: 'goal', x: 8, y: 8 }],
    };
  }

  it('reads a prism shard, a twin drone and a null wall out of the level', () => {
    const level = blankLevel();
    level.objects = [
      { type: 'goal', x: 8, y: 8 },
      { type: 'item.prism', x: 3, y: 7 },
      { type: 'enemy.twin', x: 5, y: 8, band: 'A' },
      { type: 'block.null', x: 6, y: 6, w: 1, h: 2 },
    ];
    const grid = buildGrid(level);
    expect(grid.prisms).toHaveLength(1);
    expect(grid.twins).toHaveLength(1);
    expect(grid.twins[0]!.band).toBe('A');
    expect(grid.nullWalls).toHaveLength(1);
    expect(grid.nullWalls[0]!.radius).toBeCloseTo(NULL_JAM_RADIUS_PX / 32, 5);
  });

  it('treats a shelled twin drone as a wall in its armour lane only', () => {
    const level = blankLevel();
    level.objects = [
      { type: 'goal', x: 8, y: 8 },
      { type: 'enemy.twin', x: 5, y: 8, band: 'A' },
    ];
    const grid = buildGrid(level);
    expect(isWallInBand(grid, 5, 8, 'A')).toBe(true);
    expect(isWallInBand(grid, 5, 8, 'B')).toBe(false);
  });

  it('refuses a lane flip inside a null wall jam radius', () => {
    const level = blankLevel();
    level.objects = [
      { type: 'goal', x: 8, y: 8 },
      { type: 'block.null', x: 4, y: 6, w: 1, h: 2 },
    ];
    const grid = buildGrid(level);
    // Right beside the wall: the flip is dead.
    expect(canFlipAt(grid, 5, 8)).toBe(false);
    // Well away from it: the flip works.
    expect(canFlipAt(grid, 9, 8)).toBe(true);
  });

  it('lets a prism shard open a lane the null wall has jammed', () => {
    const level = blankLevel();
    level.objects = [
      { type: 'goal', x: 9, y: 8 },
      { type: 'item.prism', x: 5, y: 8 },
      { type: 'block.null', x: 4, y: 6, w: 1, h: 2 },
    ];
    const grid = buildGrid(level);
    const model = modelFor(grid.tileSize);
    const reach = computeReachability(grid, level.playerStart, model);
    // The shard is on the courier's way, so it is touchable.
    expect(reach.air.has('5,8') || reach.tiles.has('5,8')).toBe(true);
  });

  it('knows the three mechanics from the level facts', () => {
    const level = blankLevel();
    level.objects = [
      { type: 'goal', x: 8, y: 8 },
      { type: 'item.prism', x: 3, y: 7 },
      { type: 'enemy.twin', x: 5, y: 8, band: 'A' },
      { type: 'block.null', x: 6, y: 6, w: 1, h: 2 },
    ];
    const facts = levelFacts(level);
    expect(facts.mechanics).toContain('prism shard');
    expect(facts.mechanics).toContain('twin drone');
    expect(facts.mechanics).toContain('null wall');
  });
});
