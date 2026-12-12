import { describe, expect, it } from 'vitest';
import {
  RewindBank,
  REWIND_LANDING_SPEED,
  resolveRewind,
  rewindTarget,
} from '../../src/systems/spool';
import { REWINDS_PER_SPOOL as SPOOL_REWIND_COUNT } from '../../src/systems/spool';
import {
  TrackerBrain,
  TRACKER_CRAWL_LEASH,
  TRACKER_CRAWL_SPEED,
  TRACKER_DIVE_RADIUS,
  TRACKER_DIVE_SPEED,
  TRACKER_DIVE_TIME,
  TRACKER_SENSE_RADIUS,
  TRACKER_STILL_SPEED,
  TRACKER_WAKE_DELAY,
  courierIsStill,
} from '../../src/systems/tracker';
import {
  SignalBridge,
  bridgeOverlaps,
  bridgeRect,
  courierStandsOn,
  courierStandsOnSolidBridge,
} from '../../src/systems/bridge';
import { buildGrid, isGroundInBand, isWallInBand } from '../../src/solve/grid';
import { computeReachability } from '../../src/solve/reach';
import { modelFor } from '../../src/solve/movement';
import { levelFacts } from '../../src/ai/levelFacts';
import { TAPE } from '../../src/data/djLines';
import { MILESTONES } from '../../src/milestones/milestones';
import { GAME } from '../../src/config/game';

/**
 * The three VHS Rewind mechanics.
 *
 * The rules of each mechanic live in `src/systems`, away from Phaser, so
 * they can be tested here in plain Node. These tests are the promise that
 * each mechanic behaves the way the levels and Puku's lines say it does.
 */

/* ---------------------------------------------------------- the rewind spool */

describe('the rewind spool', () => {
  it('starts empty', () => {
    const bank = new RewindBank();
    expect(bank.available).toBe(0);
    expect(bank.armed).toBe(false);
  });

  it('banks one rewind per spool', () => {
    const bank = new RewindBank();
    bank.add();
    expect(bank.available).toBe(SPOOL_REWIND_COUNT);
    expect(bank.armed).toBe(true);
  });

  it('banks several spools at once', () => {
    const bank = new RewindBank();
    bank.add();
    bank.add();
    bank.add();
    expect(bank.available).toBe(3);
  });

  it('never banks a negative or fractional amount', () => {
    const bank = new RewindBank();
    bank.add(-4);
    expect(bank.available).toBe(0);
    bank.add(2.7);
    expect(bank.available).toBe(2);
    bank.add(Number.NaN);
    expect(bank.available).toBe(2);
  });

  it('spends a rewind', () => {
    const bank = new RewindBank();
    bank.add();
    expect(bank.spend()).toBe(true);
    expect(bank.available).toBe(0);
  });

  it('refuses to spend when it is empty', () => {
    const bank = new RewindBank();
    expect(bank.spend()).toBe(false);
    expect(bank.available).toBe(0);
  });

  it('empties on reset', () => {
    const bank = new RewindBank();
    bank.add();
    bank.add();
    bank.reset();
    expect(bank.available).toBe(0);
  });

  it('rewinds to the last antenna', () => {
    expect(rewindTarget({ x: 320, y: 180 }, { x: 10, y: 20 })).toEqual({ x: 320, y: 180 });
  });

  it('rewinds to the start when there is no antenna yet', () => {
    expect(rewindTarget(null, { x: 10, y: 20 })).toEqual({ x: 10, y: 20 });
  });

  it('lands the courier standing still', () => {
    expect(REWIND_LANDING_SPEED).toBe(0);
  });

  it('spends a rewind and moves the courier to the antenna', () => {
    const bank = new RewindBank();
    bank.add();
    const outcome = resolveRewind(bank, { x: 320, y: 180 }, { x: 10, y: 20 });
    expect(outcome.ok).toBe(true);
    expect(outcome.x).toBe(320);
    expect(outcome.y).toBe(180);
    // The rewind was spent.
    expect(bank.available).toBe(0);
  });

  it('does nothing when the bank is empty', () => {
    const bank = new RewindBank();
    const outcome = resolveRewind(bank, { x: 320, y: 180 }, { x: 10, y: 20 });
    expect(outcome.ok).toBe(false);
    expect(outcome.reason).toBe('empty');
    // The courier stays where they are.
    expect(outcome.x).toBe(10);
    expect(outcome.y).toBe(20);
  });
});

/* ------------------------------------------------------------- the tracker */

describe('the tracker', () => {
  it('counts a courier that is drifting as still', () => {
    expect(courierIsStill(0, 0)).toBe(true);
    expect(courierIsStill(TRACKER_STILL_SPEED - 1, 0)).toBe(true);
  });

  it('counts a courier that is running as moving', () => {
    expect(courierIsStill(120, 0)).toBe(false);
    expect(courierIsStill(-120, 0)).toBe(false);
  });

  it('does not count a courier jumping straight up as running', () => {
    // Jumping is not running, so the Tracker keeps crawling while the
    // courier is in the air. That is the window to land on it.
    expect(courierIsStill(0, 200)).toBe(true);
  });

  /**
   * A brain that has already woken up on a still courier.
   *
   * The Tracker only wakes on a courier that stops and stays stopped, so the
   * tests that are about what it does *after* that have to wake it first.
   */
  function awakeBrain(): TrackerBrain {
    const brain = new TrackerBrain();
    // Long enough for the wake-up delay to elapse.
    for (let i = 0; i < 40; i++) {
      brain.update({ x: 90, y: 100, vx: 0, vy: 0 }, { x: 0, y: 100 }, 200, 50);
    }
    return brain;
  }

  it('dives when the courier runs', () => {
    const brain = awakeBrain();
    const result = brain.update({ x: 90, y: 100, vx: 100, vy: 0 }, { x: 0, y: 100 }, 200);
    expect(result.mode).toBe('dive');
    expect(result.vx).toBeGreaterThan(0);
  });

  it('crawls when the courier stands still', () => {
    // A still courier wakes it, and then it crawls towards them.
    const brain = awakeBrain();
    const result = brain.update({ x: 90, y: 100, vx: 0, vy: 0 }, { x: 0, y: 100 }, 200);
    expect(result.mode).toBe('crawl');
    expect(result.vx).toBe(TRACKER_CRAWL_SPEED);
  });

  it('keeps crawling while the courier jumps straight up', () => {
    // Jumping is not running, so the Tracker stays low and can be stomped.
    const brain = awakeBrain();
    const result = brain.update({ x: 90, y: 100, vx: 0, vy: 400 }, { x: 0, y: 100 }, 200);
    expect(result.mode).toBe('crawl');
  });

  it('aims above the courier when it dives', () => {
    const brain = awakeBrain();
    // The Tracker is level with the courier and to the side. A dive has to
    // lift it, so it climbs rather than charging straight in.
    const result = brain.update({ x: 90, y: 100, vx: 100, vy: 0 }, { x: 0, y: 100 }, 200);
    expect(result.vy).toBeLessThan(0);
  });

  it('dives faster than it crawls', () => {
    expect(TRACKER_DIVE_SPEED).toBeGreaterThan(TRACKER_CRAWL_SPEED);
  });

  it('aims the dive at a fixed spot, not at the courier', () => {
    // A dive that chased the courier would fly into them however they
    // moved, and there would be nothing to do about it. Aimed at a fixed
    // spot it can be sidestepped.
    const brain = awakeBrain();
    // The dive starts at the courier's column, 90.
    const start = brain.update({ x: 90, y: 100, vx: 100, vy: 0 }, { x: 0, y: 100 }, 200);
    expect(start.vx).toBeGreaterThan(0);
    // The courier runs away to the right. The dive keeps going right, at the
    // speed it was aimed with, rather than chasing the courier faster.
    const after = brain.update({ x: 400, y: 100, vx: 100, vy: 0 }, { x: 0, y: 100 }, 200);
    expect(after.vx).toBeCloseTo(start.vx, 0);
  });

  it('gives up the dive and goes back to crawling', () => {
    // A dive is a lunge, not a chase. If it kept diving for as long as the
    // courier kept running there would be no way out.
    const brain = awakeBrain();
    // The courier runs for longer than one lunge.
    let mode = 'crawl';
    for (let i = 0; i < 60; i++) {
      mode = brain.update({ x: 90, y: 100, vx: 100, vy: 0 }, { x: 0, y: 100 }, 200, 50).mode;
    }
    expect(mode).toBe('crawl');
  });

  it('dives again once the courier stops and runs off', () => {
    // After the lunge the Tracker has to see the courier stop again before
    // it will spring another one.
    const brain = awakeBrain();
    for (let i = 0; i < 60; i++) {
      brain.update({ x: 90, y: 100, vx: 100, vy: 0 }, { x: 0, y: 100 }, 200, 50);
    }
    // The courier stops for a moment.
    for (let i = 0; i < 40; i++) {
      brain.update({ x: 90, y: 100, vx: 0, vy: 0 }, { x: 0, y: 100 }, 200, 50);
    }
    // And runs again.
    const result = brain.update({ x: 90, y: 100, vx: 100, vy: 0 }, { x: 0, y: 100 }, 200);
    expect(result.mode).toBe('dive');
  });

  it('crawls towards the courier, not away', () => {
    // The Tracker is left of the courier: it crawls left to reach them.
    const left = new TrackerBrain();
    for (let i = 0; i < 40; i++) {
      left.update({ x: 40, y: 100, vx: 0, vy: 0 }, { x: 90, y: 100 }, 200, 50);
    }
    const leftResult = left.update({ x: 40, y: 100, vx: 0, vy: 0 }, { x: 90, y: 100 }, 200);
    expect(leftResult.vx).toBeLessThan(0);

    // And right when the courier is on its other side.
    const right = new TrackerBrain();
    for (let i = 0; i < 40; i++) {
      right.update({ x: 140, y: 100, vx: 0, vy: 0 }, { x: 90, y: 100 }, 200, 50);
    }
    const rightResult = right.update({ x: 140, y: 100, vx: 0, vy: 0 }, { x: 90, y: 100 }, 200);
    expect(rightResult.vx).toBeGreaterThan(0);
  });

  it('stops crawling when it is over the courier', () => {
    const brain = awakeBrain();
    const result = brain.update({ x: 90, y: 100, vx: 0, vy: 0 }, { x: 90, y: 100 }, 200);
    expect(result.vx).toBe(0);
  });

  it('keeps its distance while it crawls', () => {
    // The crawler has a leash: it stops at the courier's feet rather than
    // trundling into them.
    const brain = awakeBrain();
    const result = brain.update({ x: 90, y: 100, vx: 0, vy: 0 }, { x: 85, y: 100 }, 200);
    expect(result.vx).toBe(0);
  });

  it('keeps crawling until it reaches the leash', () => {
    const brain = awakeBrain();
    const result = brain.update(
      { x: 90, y: 100, vx: 0, vy: 0 },
      { x: 90 - TRACKER_CRAWL_LEASH - 10, y: 100 },
      200,
    );
    expect(result.vx).toBe(TRACKER_CRAWL_SPEED);
  });

  it('crawls to where the courier stopped, not where they are going', () => {
    // The courier stops, waking the Tracker, then runs off to the right and
    // stops again further along. A crawler that chased the live position
    // would trundle after them forever, unable to catch up. It goes to the
    // spot where it woke up.
    const brain = awakeBrain();
    // The courier is now still, but out of shot and far to the right.
    const result = brain.update({ x: 400, y: 100, vx: 0, vy: 0 }, { x: 0, y: 100 }, 200);
    // The marked column is where the courier stopped: 90.
    expect(result.mode).toBe('crawl');
    expect(result.vx).toBe(TRACKER_CRAWL_SPEED);
  });

  it('waits at the spot where it woke up', () => {
    // The Tracker crawls to where the courier stopped and then stays there.
    // It does not follow the courier down the level like a rolling obstacle.
    const brain = awakeBrain();
    // The crawler is already at the marked column, 90.
    const result = brain.update({ x: 90, y: 100, vx: 0, vy: 0 }, { x: 90, y: 100 }, 200);
    expect(result.mode).toBe('crawl');
    expect(result.vx).toBe(0);
  });

  it('lets the courier land on a crawler that is waiting', () => {
    // The whole point of the leash: a waiting crawler is on the floor, so
    // the courier can be on top of it.
    const brain = awakeBrain();
    const result = brain.update({ x: 90, y: 100, vx: 0, vy: 0 }, { x: 85, y: 190 }, 190);
    expect(result.vy).toBe(0);
    expect(result.vx).toBe(0);
  });

  it('hugs the floor while it crawls', () => {
    const brain = awakeBrain();
    // The Tracker is above the floor, so it drops onto it.
    const falling = brain.update({ x: 90, y: 100, vx: 0, vy: 0 }, { x: 0, y: 50 }, 200);
    expect(falling.vy).toBeGreaterThan(0);
    // And it never sinks through it.
    const sunk = brain.update({ x: 90, y: 100, vx: 0, vy: 0 }, { x: 0, y: 260 }, 200);
    expect(sunk.vy).toBeLessThan(0);
  });

  it('does not sit exactly on the courier when it dives', () => {
    const brain = new TrackerBrain();
    for (let i = 0; i < 40; i++) {
      brain.update({ x: 20, y: 0, vx: 0, vy: 0 }, { x: 0, y: 0 }, 200, 50);
    }
    const result = brain.update({ x: 20, y: 0, vx: 100, vy: 0 }, { x: 0, y: 0 }, 200);
    // Close by, so it slows right down rather than slamming into them.
    expect(result.vx).toBeLessThan(TRACKER_DIVE_SPEED);
    expect(result.vx).toBeGreaterThan(0);
  });

  it('keeps a diving tracker clear of the courier', () => {
    // The Tracker's body is wide. The dive has to keep enough distance that
    // the two bodies cannot touch, or a dive would hurt the courier by
    // accident.
    expect(TRACKER_DIVE_RADIUS).toBeGreaterThanOrEqual(40);
  });

  it('switches mode as the courier changes', () => {
    const brain = awakeBrain();
    brain.update({ x: 90, y: 100, vx: 100, vy: 0 }, { x: 0, y: 100 }, 200);
    expect(brain.current).toBe('dive');
    brain.update({ x: 90, y: 100, vx: 0, vy: 0 }, { x: 0, y: 100 }, 200);
    expect(brain.current).toBe('crawl');
  });

  it('ignores a courier who is out of shot', () => {
    // The Tracker follows the picture. A courier far away is not in the
    // picture, so the Tracker stays on the floor and waits.
    const brain = new TrackerBrain();
    const result = brain.update(
      { x: 0, y: 100, vx: 0, vy: 0 },
      { x: TRACKER_SENSE_RADIUS + 40, y: 100 },
      200,
    );
    expect(result.mode).toBe('crawl');
    expect(result.vx).toBe(0);
  });

  it('does not wake up on a courier who is running past', () => {
    // A moving courier does not rouse the Tracker. The courier has to stop
    // first, so a dive is never something they cannot avoid.
    const brain = new TrackerBrain();
    const result = brain.update(
      { x: 0, y: 100, vx: 200, vy: 0 },
      { x: TRACKER_SENSE_RADIUS - 40, y: 100 },
      200,
    );
    expect(result.mode).toBe('crawl');
    expect(result.vx).toBe(0);
    expect(brain.isAwake).toBe(false);
  });

  it('does not wake up on a courier who is only slowing down', () => {
    // The courier slides to a halt, and part way through the slide they are
    // briefly moving almost not at all. That is not stopping, so the Tracker
    // must not wake up and dive the moment the courier sets off again.
    const brain = new TrackerBrain();
    const result = brain.update(
      { x: 0, y: 100, vx: TRACKER_STILL_SPEED - 1, vy: 0 },
      { x: TRACKER_SENSE_RADIUS - 40, y: 100 },
      200,
      16,
    );
    expect(result.mode).toBe('crawl');
    expect(brain.isAwake).toBe(false);
  });

  it('wakes up on a courier who stops in shot', () => {
    const brain = new TrackerBrain();
    // The courier has to stand still for a moment, not for a single frame.
    for (let i = 0; i < 40; i++) {
      brain.update(
        { x: 0, y: 100, vx: 0, vy: 0 },
        { x: TRACKER_SENSE_RADIUS - 40, y: 100 },
        200,
        50,
      );
    }
    expect(brain.current).toBe('crawl');
    expect(brain.isAwake).toBe(true);
  });

  it('waits a moment before it wakes up', () => {
    // One frame of stillness is not enough: the courier has to mean it.
    const brain = new TrackerBrain();
    brain.update(
      { x: 0, y: 100, vx: 0, vy: 0 },
      { x: TRACKER_SENSE_RADIUS - 40, y: 100 },
      200,
      TRACKER_WAKE_DELAY - 10,
    );
    expect(brain.isAwake).toBe(false);
  });

  it('dives at a courier who runs once it is awake', () => {
    const brain = new TrackerBrain();
    // Wake it up on a still courier...
    for (let i = 0; i < 40; i++) {
      brain.update({ x: 90, y: 100, vx: 0, vy: 0 }, { x: 0, y: 100 }, 200, 50);
    }
    expect(brain.isAwake).toBe(true);
    // ...and now it dives when the courier runs.
    const result = brain.update({ x: 90, y: 100, vx: 200, vy: 0 }, { x: 0, y: 100 }, 200);
    expect(result.mode).toBe('dive');
  });
});

/* ---------------------------------------------------------- the signal bridge */

describe('the signal bridge', () => {
  it('starts in one lane only', () => {
    const bridge = new SignalBridge('A');
    expect(bridge.current).toBe('A');
    expect(bridge.solidIn('A')).toBe(true);
    expect(bridge.solidIn('B')).toBe(false);
  });

  it('measures a bridge in tiles, not in tiles twice', () => {
    // A bridge of 6 by 1 tiles is 192 by 32 pixels. The loader and the entity
    // must not both multiply by the tile size, or the bridge becomes a slab
    // that swallows the level.
    const rect = bridgeRect(1088, 480, 6, 1, GAME.TILE_SIZE);
    expect(rect.w).toBe(192);
    expect(rect.h).toBe(32);
  });

  it('keeps a bridge to the tiles it was given', () => {
    // A tall bridge is a few tiles across and a few tiles deep.
    const rect = bridgeRect(0, 0, 3, 2, GAME.TILE_SIZE);
    expect(rect.w).toBe(96);
    expect(rect.h).toBe(64);
  });

  it('puts the bridge where it was placed', () => {
    const rect = bridgeRect(1088, 480, 6, 1, GAME.TILE_SIZE);
    expect(rect.x).toBe(1088);
    expect(rect.y).toBe(480);
  });

  it("retunes to the courier's lane", () => {
    const bridge = new SignalBridge('A');
    expect(bridge.retuneTo('B')).toBe(true);
    expect(bridge.current).toBe('B');
    expect(bridge.solidIn('B')).toBe(true);
    expect(bridge.solidIn('A')).toBe(false);
  });

  it('reports when it did not change, so the sound plays once', () => {
    const bridge = new SignalBridge('A');
    expect(bridge.retuneTo('A')).toBe(false);
    expect(bridge.retuneCount).toBe(0);
    expect(bridge.retuneTo('B')).toBe(true);
    expect(bridge.retuneCount).toBe(1);
    expect(bridge.retuneTo('B')).toBe(false);
    expect(bridge.retuneCount).toBe(1);
  });

  it('forgets its retunes on reset', () => {
    const bridge = new SignalBridge('A');
    bridge.retuneTo('B');
    bridge.reset('A');
    expect(bridge.current).toBe('A');
    expect(bridge.retuneCount).toBe(0);
  });

  it('overlaps a body that is on it', () => {
    const bridge = { x: 100, y: 100, w: 32, h: 32 };
    const body = { x: 110, y: 90, w: 20, h: 20 };
    expect(bridgeOverlaps(bridge, body)).toBe(true);
  });

  it('does not overlap a body that is beside it', () => {
    const bridge = { x: 100, y: 100, w: 32, h: 32 };
    const body = { x: 140, y: 90, w: 20, h: 20 };
    expect(bridgeOverlaps(bridge, body)).toBe(false);
  });

  it('counts a courier standing on it as standing on it', () => {
    const bridge = { x: 100, y: 100, w: 32, h: 32 };
    // The courier's feet are on the bridge's top edge.
    const body = { x: 110, y: 80, w: 20, h: 20 };
    expect(courierStandsOn(bridge, body)).toBe(true);
  });

  it('does not count a courier brushing past its side as standing on it', () => {
    const bridge = { x: 100, y: 100, w: 32, h: 32 };
    // Same height, but to the side of the bridge.
    const body = { x: 140, y: 80, w: 20, h: 20 };
    expect(courierStandsOn(bridge, body)).toBe(false);
  });

  it('does not count a courier falling past it as standing on it', () => {
    const bridge = { x: 100, y: 100, w: 32, h: 32 };
    // The courier is well below the bridge's top edge.
    const body = { x: 110, y: 200, w: 20, h: 20 };
    expect(courierStandsOn(bridge, body)).toBe(false);
  });

  it('counts a courier on a bridge in the right lane as standing on it', () => {
    const bridge = { x: 100, y: 100, w: 32, h: 32 };
    const body = { x: 110, y: 80, w: 20, h: 20 };
    const rule = new SignalBridge('A');
    expect(courierStandsOnSolidBridge(bridge, body, 'A', (b) => rule.solidIn(b))).toBe(true);
  });

  it('does not count a courier on a bridge in the wrong lane', () => {
    // The bridge is a hole in lane B, so a courier in lane B falls through it.
    // Their feet pass the top edge on the way down, but they are not standing
    // on it, and the hole must not retune itself into a floor and save them.
    const bridge = { x: 100, y: 100, w: 32, h: 32 };
    const body = { x: 110, y: 80, w: 20, h: 20 };
    const rule = new SignalBridge('A');
    expect(courierStandsOnSolidBridge(bridge, body, 'B', (b) => rule.solidIn(b))).toBe(false);
  });
});

/* -------------------------------------------------- the solver knows them */

describe('the solvability check knows the VHS Rewind mechanics', () => {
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
      id: 'test-4',
      world: 4,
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

  it('reads a spool, a tracker and a bridge out of the level', () => {
    const level = blankLevel();
    level.objects = [
      { type: 'goal', x: 8, y: 8 },
      { type: 'item.spool', x: 3, y: 7 },
      { type: 'enemy.tracker', x: 5, y: 8 },
      { type: 'block.bridge', x: 6, y: 8, w: 2, h: 1 },
    ];
    const grid = buildGrid(level);
    expect(grid.spools).toHaveLength(1);
    expect(grid.trackers).toHaveLength(1);
    expect(grid.bridges).toHaveLength(1);
    expect(grid.bridges[0]!.w).toBe(2);
  });

  it('treats a bridge as a wall in the lane it is not tuned to', () => {
    const level = blankLevel();
    level.objects = [
      { type: 'goal', x: 8, y: 8 },
      { type: 'block.bridge', x: 5, y: 8, w: 1, h: 1, band: 'A' },
    ];
    const grid = buildGrid(level);
    // A bridge in lane A is solid in lane A...
    expect(isWallInBand(grid, 5, 8, 'A')).toBe(false);
    expect(isGroundInBand(grid, 5, 8, 'A')).toBe(true);
    // ...and a hole in lane B.
    expect(isWallInBand(grid, 5, 8, 'B')).toBe(true);
    expect(isGroundInBand(grid, 5, 8, 'B')).toBe(false);
  });

  it('does not treat a tracker as a wall', () => {
    const level = blankLevel();
    level.objects = [
      { type: 'goal', x: 8, y: 8 },
      { type: 'enemy.tracker', x: 5, y: 8 },
    ];
    const grid = buildGrid(level);
    expect(isWallInBand(grid, 5, 8, 'A')).toBe(false);
  });

  it('lets the courier walk over a spool', () => {
    const level = blankLevel();
    level.objects = [
      { type: 'goal', x: 8, y: 8 },
      { type: 'item.spool', x: 5, y: 7 },
    ];
    const grid = buildGrid(level);
    const model = modelFor(grid.tileSize);
    const reach = computeReachability(grid, level.playerStart, model);
    expect(reach.tiles.has('8,8')).toBe(true);
  });

  it('knows the three mechanics from the level facts', () => {
    const level = blankLevel();
    level.objects = [
      { type: 'goal', x: 8, y: 8 },
      { type: 'item.spool', x: 3, y: 7 },
      { type: 'enemy.tracker', x: 5, y: 8 },
      { type: 'block.bridge', x: 6, y: 8, w: 1, h: 1 },
    ];
    const facts = levelFacts(level);
    expect(facts.mechanics).toContain('rewind spool');
    expect(facts.mechanics).toContain('tracker');
    expect(facts.mechanics).toContain('signal bridge');
  });
});

/* ------------------------------------------------------- Puku and milestones */

describe('the VHS Rewind lines and milestones', () => {
  it('has a tape for each new mechanic, all within 60 characters', () => {
    for (const kind of ['spool_intro', 'tracker_intro', 'bridge_intro'] as const) {
      const lines = TAPE[kind];
      expect(lines.length).toBeGreaterThanOrEqual(12);
      for (const line of lines) {
        expect(line.length).toBeLessThanOrEqual(60);
      }
    }
  });

  it('has a milestone for each new mechanic', () => {
    const metrics = MILESTONES.map((milestone) => milestone.metric);
    expect(metrics).toContain('spoolsCollected');
    expect(metrics).toContain('rewindsUsed');
    expect(metrics).toContain('trackersStomped');
    expect(metrics).toContain('bridgesCrossed');
  });
});
