import { describe, expect, it } from 'vitest';
import {
  OVERDRIVE_JUMP,
  OVERDRIVE_MS,
  OVERDRIVE_SPEED,
  OverdriveState,
} from '../../src/systems/overdrive';
import {
  CHARGE_DASH_MS,
  CHARGE_DASH_SPEED,
  CHARGE_RECOVER_MS,
  CHARGE_SIGHT_PX,
  CHARGE_WINDUP_MS,
  ChargerBrain,
  dashLeavesFloor,
} from '../../src/systems/charger';
import {
  DEAD_WALL_OPEN_MS,
  DeadWall,
} from '../../src/systems/deadwall';

/**
 * The three Green Glass mechanics.
 *
 * The rules of each mechanic live in `src/systems`, away from Phaser, so
 * they can be tested here in plain Node. These tests are the promise that
 * each mechanic behaves the way the levels and Puku's lines say it does.
 */

/* ------------------------------------------------------------- overdrive */

describe('the overdrive', () => {
  it('is off to begin with', () => {
    const over = new OverdriveState();
    expect(over.active).toBe(false);
    expect(over.hasShield).toBe(false);
    expect(over.charge(0)).toBe(0);
    expect(over.remainingMs(0)).toBe(0);
  });

  it('runs for ten seconds when a cell is picked up', () => {
    const over = new OverdriveState();
    over.start(1000);
    expect(over.active).toBe(true);
    expect(over.remainingMs(1000)).toBe(OVERDRIVE_MS);
    expect(over.remainingMs(1000 + OVERDRIVE_MS)).toBe(0);
  });

  it('counts the charge down as the clock runs', () => {
    const over = new OverdriveState();
    over.start(0);
    expect(over.charge(0)).toBe(1);
    expect(over.charge(OVERDRIVE_MS / 2)).toBeCloseTo(0.5, 5);
    expect(over.charge(OVERDRIVE_MS)).toBe(0);
  });

  it('ends exactly once, so the "power down" sound plays once', () => {
    const over = new OverdriveState();
    over.start(0);
    expect(over.tick(OVERDRIVE_MS - 1)).toBe(false);
    expect(over.tick(OVERDRIVE_MS)).toBe(true);
    expect(over.active).toBe(false);
    expect(over.tick(OVERDRIVE_MS + 1)).toBe(false);
  });

  it('takes the shield down with it when it ends', () => {
    const over = new OverdriveState();
    over.start(0);
    over.tick(OVERDRIVE_MS);
    expect(over.hasShield).toBe(false);
  });

  it('absorbs one hit and then lets the next one through', () => {
    const over = new OverdriveState();
    over.start(0);
    expect(over.absorbHit()).toBe(true);
    expect(over.absorbHit()).toBe(false);
    // The overdrive itself is still running, only the shield is gone.
    expect(over.active).toBe(true);
  });

  it('has no shield to absorb a hit with when it is off', () => {
    const over = new OverdriveState();
    expect(over.absorbHit()).toBe(false);
  });

  it('refills and re-shields when a second cell is picked up', () => {
    const over = new OverdriveState();
    over.start(0);
    over.absorbHit();
    over.start(OVERDRIVE_MS - 100);
    expect(over.remainingMs(OVERDRIVE_MS - 100)).toBe(OVERDRIVE_MS);
    expect(over.hasShield).toBe(true);
  });

  it('is stopped by a reset, so a new attempt starts clean', () => {
    const over = new OverdriveState();
    over.start(0);
    over.reset();
    expect(over.active).toBe(false);
    expect(over.hasShield).toBe(false);
  });

  it('makes the courier faster and higher-jumping than normal', () => {
    expect(OVERDRIVE_SPEED).toBeGreaterThan(1);
    expect(OVERDRIVE_JUMP).toBeGreaterThan(1);
  });
});

/* --------------------------------------------------------------- charger */

describe('the charger', () => {
  /** A brain whose clock the test drives. */
  function brain(): { brain: ChargerBrain; set: (t: number) => void } {
    let now = 0;
    const b = new ChargerBrain(() => now);
    return { brain: b, set: (t) => { now = t; } };
  }

  it('stands still while nobody is near', () => {
    const { brain: b, set } = brain();
    b.x = 10;
    set(0);
    expect(b.update(1000, false, false, 990)).toBe('idle');
    expect(b.update(1000, false, false, 100)).toBe('idle');
  });

  it('notices the courier on roughly the same height', () => {
    const { brain: b, set } = brain();
    b.x = 10;
    set(0);
    expect(b.update(100, true, false, 90)).toBe('windup');
  });

  it('ignores a courier who is on another level', () => {
    const { brain: b, set } = brain();
    b.x = 10;
    set(0);
    expect(b.update(100, false, false, 90)).toBe('idle');
  });

  it('does not notice a courier beyond its sight', () => {
    const { brain: b, set } = brain();
    b.x = 10;
    set(0);
    expect(b.update(10 + CHARGE_SIGHT_PX + 1, true, false, CHARGE_SIGHT_PX + 1)).toBe('idle');
  });

  it('aims the dash at the courier', () => {
    const left = brain();
    left.brain.x = 100;
    left.set(0);
    left.brain.update(50, true, false, 50);
    expect(left.brain.direction).toBe(-1);

    const right = brain();
    right.brain.x = 100;
    right.set(0);
    right.brain.update(150, true, false, 50);
    expect(right.brain.direction).toBe(1);
  });

  it('keeps the aim it chose when it started the wind-up', () => {
    const { brain: b, set } = brain();
    b.x = 100;
    set(0);
    b.update(50, true, false, 50);
    // The courier steps the other way during the wind-up: the dash is already
    // aimed, so it still goes where it was going to go.
    set(CHARGE_WINDUP_MS);
    b.update(150, true, false, 100);
    expect(b.direction).toBe(-1);
  });

  it('winds up before it dashes, so the player has a tell', () => {
    const { brain: b, set } = brain();
    b.x = 100;
    set(0);
    expect(b.update(150, true, false, 50)).toBe('windup');
    set(CHARGE_WINDUP_MS - 1);
    expect(b.update(150, true, false, 50)).toBe('windup');
    set(CHARGE_WINDUP_MS);
    expect(b.update(150, true, false, 50)).toBe('dash');
  });

  it('reports how far through the wind-up it is, for the growing halo', () => {
    const { brain: b, set } = brain();
    b.x = 100;
    set(0);
    b.update(150, true, false, 50);
    set(CHARGE_WINDUP_MS / 2);
    b.update(150, true, false, 50);
    expect(b.phaseProgress()).toBeCloseTo(0.5, 5);
    // The halo only draws during the wind-up, so the progress resets for the
    // next phase.
    set(CHARGE_WINDUP_MS);
    b.update(150, true, false, 50);
    expect(b.current).toBe('dash');
    expect(b.phaseProgress()).toBe(0);
  });

  it('stops the dash when it runs into something', () => {
    const { brain: b, set } = brain();
    b.x = 100;
    set(0);
    b.update(150, true, false, 50);
    set(CHARGE_WINDUP_MS);
    expect(b.update(150, true, false, 50)).toBe('dash');
    set(CHARGE_WINDUP_MS + 10);
    expect(b.update(150, true, true, 50)).toBe('recover');
  });

  it('stops the dash when it has run long enough', () => {
    const { brain: b, set } = brain();
    b.x = 100;
    set(0);
    b.update(150, true, false, 50);
    set(CHARGE_WINDUP_MS);
    b.update(150, true, false, 50);
    set(CHARGE_WINDUP_MS + CHARGE_DASH_MS);
    expect(b.update(150, true, false, 50)).toBe('recover');
  });

  it('cannot move again until it has recovered', () => {
    const { brain: b, set } = brain();
    b.x = 100;
    set(0);
    b.update(150, true, false, 50);
    set(CHARGE_WINDUP_MS);
    b.update(150, true, false, 50);
    set(CHARGE_WINDUP_MS + CHARGE_DASH_MS);
    expect(b.update(150, true, false, 50)).toBe('recover');
    set(CHARGE_WINDUP_MS + CHARGE_DASH_MS + CHARGE_RECOVER_MS - 1);
    expect(b.update(150, true, false, 50)).toBe('recover');
    set(CHARGE_WINDUP_MS + CHARGE_DASH_MS + CHARGE_RECOVER_MS);
    expect(b.update(150, true, false, 50)).toBe('idle');
  });

  it('goes back to watching once it has recovered', () => {
    const { brain: b, set } = brain();
    b.x = 100;
    set(0);
    b.update(150, true, false, 50);
    set(CHARGE_WINDUP_MS);
    b.update(150, true, false, 50);
    set(CHARGE_WINDUP_MS + CHARGE_DASH_MS);
    b.update(150, true, false, 50);
    set(CHARGE_WINDUP_MS + CHARGE_DASH_MS + CHARGE_RECOVER_MS);
    expect(b.update(150, true, false, 50)).toBe('idle');
  });

  it('dashes fast enough to matter', () => {
    expect(CHARGE_DASH_SPEED).toBeGreaterThan(200);
  });

  it('does not wind up for a dash it could not make', () => {
    const { brain: b, set } = brain();
    b.x = 100;
    set(0);
    // A pit between the drone and the courier: nothing to dash on.
    expect(b.update(50, true, false, 50, false)).toBe('idle');
    // The floor is there again.
    expect(b.update(50, true, false, 50, true)).toBe('windup');
  });

  it('does not dash off the end of the floor', () => {
    const T = 32;
    const FOOT = 14 * T; // the floor starts at row 14
    // A floor that ends at column 44, with a pit from 44 on.
    const floor = (px: number, py: number) =>
      py >= FOOT && px < 44 * T;
    // Standing on the last tile, a body-width and a margin ahead is the pit.
    expect(dashLeavesFloor(43.6 * T, FOOT, 1, 16, floor)).toBe(true);
    // One tile further back the floor still goes on under the whole body.
    expect(dashLeavesFloor(42.6 * T, FOOT, 1, 16, floor)).toBe(false);
    // The other way round there is floor for miles.
    expect(dashLeavesFloor(43.6 * T, FOOT, -1, 16, floor)).toBe(false);
  });

  it('takes a plank as floor when it looks for the edge', () => {
    const T = 32;
    const plank = new Set(['10,12', '11,12', '12,12']);
    const hasFloor = (px: number, py: number) => plank.has(`${Math.floor(px / T)},${Math.floor(py / T)}`);
    expect(dashLeavesFloor(11.5 * T, 12 * T, -1, 16, hasFloor)).toBe(false);
    expect(dashLeavesFloor(10.4 * T, 12 * T, -1, 16, hasFloor)).toBe(true);
  });
});

/* -------------------------------------------------------------- deadwall */

describe('the dead channel wall', () => {
  it('is shut to begin with', () => {
    const wall = new DeadWall(() => 0);
    expect(wall.state).toBe('closed');
    expect(wall.solid).toBe(true);
  });

  it('does not open for a courier who is not overdriven', () => {
    const wall = new DeadWall(() => 0);
    expect(wall.touch(false)).toBe(false);
    expect(wall.state).toBe('closed');
    expect(wall.solid).toBe(true);
  });

  it('opens for an overdriven courier', () => {
    const wall = new DeadWall(() => 0);
    expect(wall.touch(true)).toBe(true);
    expect(wall.state).toBe('opening');
  });

  it('takes a moment to finish opening', () => {
    let now = 0;
    const wall = new DeadWall(() => now);
    wall.touch(true);
    expect(wall.tick()).toBe(false);
    now = DEAD_WALL_OPEN_MS;
    expect(wall.tick()).toBe(true);
    expect(wall.state).toBe('open');
    expect(wall.solid).toBe(false);
  });

  it('reports the end of the opening exactly once', () => {
    let now = 0;
    const wall = new DeadWall(() => now);
    wall.touch(true);
    now = DEAD_WALL_OPEN_MS;
    expect(wall.tick()).toBe(true);
    expect(wall.tick()).toBe(false);
  });

  it('stays open once it is open, so the player never has to go back', () => {
    let now = 0;
    const wall = new DeadWall(() => now);
    wall.touch(true);
    now = DEAD_WALL_OPEN_MS;
    wall.tick();
    expect(wall.touch(false)).toBe(false);
    expect(wall.state).toBe('open');
  });

  it('is not re-opened by a second touch while it is opening', () => {
    const wall = new DeadWall(() => 0);
    expect(wall.touch(true)).toBe(true);
    expect(wall.touch(true)).toBe(false);
  });
});
