import { describe, expect, it } from 'vitest';
import { EchoField, LAG_MS, LagBrain, LagTrail, ECHO_LIFE_MS } from '../../src/systems/lag';
import {
  FlickerBrain,
  FlickerPass,
  FLICKER_OPEN_MS,
  FLICKER_PERIOD_MS,
  FLICKER_SOLID_MS,
  FLICKER_WARN_MS,
  flickerStateAt,
  stateRemaining,
  warnProgress,
} from '../../src/systems/flicker';
import { buildGrid, isGroundInBand, isWallInBand } from '../../src/solve/grid';
import { computeReachability } from '../../src/solve/reach';
import { modelFor } from '../../src/solve/movement';
import { levelFacts } from '../../src/ai/levelFacts';
import { TAPE } from '../../src/data/djLines';
import { MILESTONES } from '../../src/milestones/milestones';

/**
 * The three Chromatic Lag mechanics.
 *
 * The rules of each mechanic live in `src/systems`, away from Phaser, so
 * they can be tested here in plain Node. These tests are the promise that
 * each mechanic behaves the way the levels and Puku's lines say it does.
 */

/* ----------------------------------------------------------- the lag trail */

describe('the lag trail', () => {
  it('falls back to the spawn when it has no history yet', () => {
    const trail = new LagTrail();
    trail.reset(100, 200);
    expect(trail.lagged(0)).toEqual({ x: 100, y: 200 });
  });

  it('answers with the oldest point when nothing is old enough yet', () => {
    const trail = new LagTrail();
    trail.reset(0, 0);
    trail.push(10, 0, 100);
    // 100 ms is less than the lag, so the whole trail is "recent": the
    // answer is the oldest point we have.
    expect(trail.lagged(100)).toEqual({ x: 10, y: 0 });
  });

  it('answers with where the courier was a moment ago', () => {
    const trail = new LagTrail();
    trail.reset(0, 0);
    trail.push(0, 0, 0);
    trail.push(100, 0, 200);
    trail.push(200, 0, 400);
    // 600 ms ago is the start of the run.
    expect(trail.lagged(600)).toEqual({ x: 0, y: 0 });
    // 800 ms ago is 200 ms into the run.
    expect(trail.lagged(800)).toEqual({ x: 100, y: 0 });
    // 1000 ms ago is 400 ms into the run.
    expect(trail.lagged(1000)).toEqual({ x: 200, y: 0 });
  });

  it('always lags behind the courier', () => {
    const trail = new LagTrail();
    trail.reset(0, 0);
    trail.push(0, 0, 0);
    trail.push(500, 0, 500);
    // The latest point is where the courier is now.
    expect(trail.latest()).toEqual({ x: 500, y: 0 });
    // The lagged point is behind it.
    const lagged = trail.lagged(500);
    expect(lagged.x).toBeLessThan(trail.latest().x);
  });

  it('does not fill up with copies of the same spot', () => {
    const trail = new LagTrail();
    trail.push(10, 10, 0);
    trail.push(10, 10, 50);
    trail.push(10, 10, 100);
    expect(trail.lagged(100)).toEqual({ x: 10, y: 10 });
    // The trail keeps the oldest point, so the lag is still measurable.
    expect(trail.lagged(100 + LAG_MS)).toEqual({ x: 10, y: 10 });
  });

  it('forgets everything on reset', () => {
    const trail = new LagTrail();
    trail.push(50, 50, 0);
    trail.reset(7, 7);
    expect(trail.lagged(1000)).toEqual({ x: 7, y: 7 });
  });
});

/* ---------------------------------------------------------- the echo field */

describe('the echo field', () => {
  it('has no target when nothing was dropped', () => {
    const field = new EchoField();
    expect(field.target(0)).toBeNull();
  });

  it('offers the echo as a target', () => {
    const field = new EchoField();
    field.drop(120, 240, 0);
    expect(field.target(100)).toEqual({ x: 120, y: 240, bornAt: 0 });
  });

  it('expires the echo, so a stale one cannot bait forever', () => {
    const field = new EchoField();
    field.drop(120, 240, 0);
    expect(field.target(ECHO_LIFE_MS - 1)).not.toBeNull();
    expect(field.target(ECHO_LIFE_MS)).toBeNull();
  });

  it('offers the oldest live echo first', () => {
    const field = new EchoField();
    field.drop(10, 0, 0);
    field.drop(20, 0, 100);
    expect(field.target(200)?.x).toBe(10);
  });

  it('falls over to the next echo when the first one expires', () => {
    const field = new EchoField();
    field.drop(10, 0, 0);
    field.drop(20, 0, 100);
    expect(field.target(ECHO_LIFE_MS + 50)?.x).toBe(20);
  });

  it('counts the live echoes', () => {
    const field = new EchoField();
    field.drop(10, 0, 0);
    field.drop(20, 0, 100);
    expect(field.count(200)).toBe(2);
    expect(field.count(ECHO_LIFE_MS + 50)).toBe(1);
  });

  it('forgets everything on reset', () => {
    const field = new EchoField();
    field.drop(10, 0, 0);
    field.reset();
    expect(field.target(100)).toBeNull();
  });
});

/* ------------------------------------------------------------ the lag brain */

describe('the lag drone brain', () => {
  it('goes for the lagged position when there is no echo', () => {
    const brain = new LagBrain();
    const target = brain.choose({ x: 10, y: 20 }, null);
    expect(target).toEqual({ x: 10, y: 20 });
  });

  it('goes for the echo when there is one', () => {
    const brain = new LagBrain();
    const target = brain.choose({ x: 10, y: 20 }, { x: 99, y: 99, bornAt: 0 });
    expect(target).toEqual({ x: 99, y: 99 });
  });

  it('flies towards its target', () => {
    const brain = new LagBrain(100);
    const velocity = brain.velocity({ x: 100, y: 0 }, { x: 0, y: 0 });
    expect(velocity.x).toBeGreaterThan(0);
    expect(velocity.y).toBeCloseTo(0, 5);
  });

  it('does not overshoot its target', () => {
    const brain = new LagBrain(100);
    // The target is 10 px away, so the drone slows down rather than
    // oscillating around it.
    const velocity = brain.velocity({ x: 10, y: 0 }, { x: 0, y: 0 });
    expect(velocity.x).toBeLessThan(100);
    expect(velocity.x).toBeGreaterThan(0);
  });

  it('sits still when it is on top of its target', () => {
    const brain = new LagBrain(100);
    expect(brain.velocity({ x: 5, y: 5 }, { x: 5, y: 5 })).toEqual({ x: 0, y: 0 });
  });
});

/* ---------------------------------------------------------- the data block */

describe('the data block', () => {
  it('is solid at the start of the beat', () => {
    expect(flickerStateAt(0)).toBe('solid');
  });

  it('warns before it opens', () => {
    expect(flickerStateAt(FLICKER_SOLID_MS)).toBe('warn');
    expect(flickerStateAt(FLICKER_SOLID_MS + FLICKER_WARN_MS - 1)).toBe('warn');
  });

  it('opens after the warning', () => {
    expect(flickerStateAt(FLICKER_SOLID_MS + FLICKER_WARN_MS)).toBe('open');
  });

  it('goes back to solid on the next beat', () => {
    expect(flickerStateAt(FLICKER_PERIOD_MS)).toBe('solid');
  });

  it('opens for the same part of every beat', () => {
    // Every block shares the beat, so the level reads as one rhythm.
    for (let beat = 0; beat < 4; beat++) {
      const at = beat * FLICKER_PERIOD_MS + FLICKER_SOLID_MS + FLICKER_WARN_MS;
      expect(flickerStateAt(at)).toBe('open');
    }
  });

  it('reports the warning as it grows', () => {
    expect(warnProgress(FLICKER_SOLID_MS)).toBe(0);
    expect(warnProgress(FLICKER_SOLID_MS + FLICKER_WARN_MS)).toBeCloseTo(1, 5);
    // Outside the warning there is no warning to show.
    expect(warnProgress(0)).toBe(0);
  });

  it('reports how long the state lasts', () => {
    expect(stateRemaining(0)).toBe(FLICKER_SOLID_MS);
    expect(stateRemaining(FLICKER_SOLID_MS)).toBe(FLICKER_WARN_MS);
    expect(stateRemaining(FLICKER_SOLID_MS + FLICKER_WARN_MS)).toBe(FLICKER_OPEN_MS);
  });

  it('follows the beat when nobody is touching it', () => {
    const brain = new FlickerBrain();
    expect(brain.update(0, false)).toBe('solid');
    expect(brain.update(FLICKER_SOLID_MS + FLICKER_WARN_MS, false)).toBe('open');
    expect(brain.solid).toBe(false);
  });

  it('never closes on the courier', () => {
    const brain = new FlickerBrain();
    // The block is open and the courier is standing on it. The beat wants it
    // solid again, but it has to wait.
    brain.update(FLICKER_SOLID_MS + FLICKER_WARN_MS, true);
    expect(brain.current).toBe('open');
    expect(brain.update(FLICKER_PERIOD_MS, true)).toBe('open');
    expect(brain.solid).toBe(false);
  });

  it('closes again once the courier steps clear', () => {
    const brain = new FlickerBrain();
    brain.update(FLICKER_SOLID_MS + FLICKER_WARN_MS, true);
    expect(brain.update(FLICKER_PERIOD_MS, true)).toBe('open');
    // The courier steps off: the block may go solid again.
    expect(brain.update(FLICKER_PERIOD_MS, false)).toBe('solid');
    expect(brain.solid).toBe(true);
  });

  it('is solid while it warns, so the courier can still stand on it', () => {
    const brain = new FlickerBrain();
    expect(brain.update(FLICKER_SOLID_MS + 10, false)).toBe('warn');
    expect(brain.solid).toBe(true);
  });
});

/* --------------------------------------------- getting through a data block */

describe('getting through a data block', () => {
  /** A pillar one tile wide and three tall, standing on the floor. */
  const pillar = { x: 1280, y: 384, w: 32, h: 96 };

  it('does not count a courier who is not at the block', () => {
    const pass = new FlickerPass(pillar);
    expect(pass.update(100, false, true)).toBe(false);
    expect(pass.update(900, false, true)).toBe(false);
  });

  it('does not count a courier waiting beside the block for the beat', () => {
    const pass = new FlickerPass(pillar);
    // Standing against the solid block, then against the open one.
    expect(pass.update(1272, true, false)).toBe(false);
    expect(pass.update(1272, true, true)).toBe(false);
    expect(pass.update(1272, true, true)).toBe(false);
  });

  it('counts the courier who walks through the open block', () => {
    const pass = new FlickerPass(pillar);
    pass.update(1272, false, true);
    expect(pass.update(1288, true, true)).toBe(false);
    // The middle of the courier (x = 1296) crosses the middle of the block.
    expect(pass.update(1304, true, true)).toBe(true);
  });

  it('counts it only once, however long the courier stays in the block', () => {
    const pass = new FlickerPass(pillar);
    pass.update(1272, false, true);
    pass.update(1288, true, true);
    expect(pass.update(1304, true, true)).toBe(true);
    expect(pass.update(1308, true, true)).toBe(false);
    expect(pass.update(1320, false, true)).toBe(false);
    expect(pass.update(1340, false, true)).toBe(false);
  });

  it('does not count a courier who steps in and backs out again', () => {
    const pass = new FlickerPass(pillar);
    pass.update(1272, false, true);
    expect(pass.update(1288, true, true)).toBe(false);
    expect(pass.update(1272, false, true)).toBe(false);
  });

  it('does not count a courier who jumps on the spot inside the block', () => {
    const pass = new FlickerPass(pillar);
    pass.update(1272, false, true);
    pass.update(1288, true, true);
    // The block holds open while the courier is in it, and the courier
    // leaves the ground and lands again without going anywhere.
    expect(pass.update(1288, true, true)).toBe(false);
    expect(pass.update(1288, false, true)).toBe(false);
    expect(pass.update(1288, true, true)).toBe(false);
  });

  it('does not count a courier who walks through while the block is closed', () => {
    const pass = new FlickerPass(pillar);
    pass.update(1272, false, false);
    expect(pass.update(1288, true, false)).toBe(false);
    expect(pass.update(1304, true, false)).toBe(false);
    expect(pass.update(1320, false, false)).toBe(false);
  });

  it('counts a courier who goes back through the other way', () => {
    const pass = new FlickerPass(pillar);
    pass.update(1320, false, true);
    expect(pass.update(1304, true, true)).toBe(false);
    expect(pass.update(1288, true, true)).toBe(true);
  });
});

/* -------------------------------------------------- the solver knows them */

describe('the solvability check knows the Chromatic Lag mechanics', () => {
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
      id: 'test-3',
      world: 3,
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

  it('reads an echo cache, a lag drone and a data block out of the level', () => {
    const level = blankLevel();
    level.objects = [
      { type: 'goal', x: 8, y: 8 },
      { type: 'item.echo', x: 3, y: 7 },
      { type: 'enemy.lag', x: 5, y: 8 },
      { type: 'block.flicker', x: 6, y: 8, w: 1, h: 1 },
    ];
    const grid = buildGrid(level);
    expect(grid.echoCaches).toHaveLength(1);
    expect(grid.lagDrones).toHaveLength(1);
    expect(grid.flickerBlocks).toHaveLength(1);
    expect(grid.flickerBlocks[0]!.w).toBe(1);
  });

  it('treats a data block as ground but never as a wall', () => {
    const level = blankLevel();
    level.objects = [
      { type: 'goal', x: 8, y: 8 },
      { type: 'block.flicker', x: 5, y: 8, w: 1, h: 1 },
    ];
    const grid = buildGrid(level);
    // The block opens on a beat, so a path through it is a real path.
    expect(isWallInBand(grid, 5, 8, 'A')).toBe(false);
    expect(isWallInBand(grid, 5, 8, 'B')).toBe(false);
    // But the courier can stand on it while it is solid.
    expect(isGroundInBand(grid, 5, 8, 'A')).toBe(true);
  });

  it('does not treat a lag drone as a wall', () => {
    const level = blankLevel();
    level.objects = [
      { type: 'goal', x: 8, y: 8 },
      { type: 'enemy.lag', x: 5, y: 8 },
    ];
    const grid = buildGrid(level);
    expect(isWallInBand(grid, 5, 8, 'A')).toBe(false);
  });

  it('lets the courier walk over a data block', () => {
    const level = blankLevel();
    level.objects = [
      { type: 'goal', x: 8, y: 8 },
      { type: 'block.flicker', x: 5, y: 8, w: 2, h: 1 },
    ];
    const grid = buildGrid(level);
    const model = modelFor(grid.tileSize);
    const reach = computeReachability(grid, level.playerStart, model);
    // The goal is still reachable past the block.
    expect(reach.tiles.has('8,8')).toBe(true);
  });

  it('knows the three mechanics from the level facts', () => {
    const level = blankLevel();
    level.objects = [
      { type: 'goal', x: 8, y: 8 },
      { type: 'item.echo', x: 3, y: 7 },
      { type: 'enemy.lag', x: 5, y: 8 },
      { type: 'block.flicker', x: 6, y: 8, w: 1, h: 1 },
    ];
    const facts = levelFacts(level);
    expect(facts.mechanics).toContain('echo cache');
    expect(facts.mechanics).toContain('lag drone');
    expect(facts.mechanics).toContain('data block');
  });
});

/* ------------------------------------------------------- Puku and milestones */

describe('the Chromatic Lag lines and milestones', () => {
  it('has a tape for each new mechanic, all within 60 characters', () => {
    for (const kind of ['echo_intro', 'lag_intro', 'flicker_intro'] as const) {
      const lines = TAPE[kind];
      expect(lines.length).toBeGreaterThanOrEqual(12);
      for (const line of lines) {
        expect(line.length).toBeLessThanOrEqual(60);
      }
    }
  });

  it('has a milestone for each new mechanic', () => {
    const metrics = MILESTONES.map((milestone) => milestone.metric);
    expect(metrics).toContain('echoesCollected');
    expect(metrics).toContain('lagDronesStomped');
    expect(metrics).toContain('flickersPassed');
  });
});
