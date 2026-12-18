import { describe, expect, it } from 'vitest';
import { blinkTarget } from '@/systems/blink';
import { jamStrength } from '@/systems/channel';

const T = 32;
const FOOT = 480; // top of the floor row (row 15)

/** Build an isSolidAt from a set of solid "col,row" cells. */
const grid = (cells: string[]) => {
  const set = new Set(cells);
  return (px: number, py: number) => set.has(`${Math.floor(px / T)},${Math.floor(py / T)}`);
};
const floor = (from: number, to: number) => {
  const out: string[] = [];
  for (let c = from; c <= to; c++) out.push(`${c},15`);
  return out;
};
/** A floor test that also counts the given "col,row" cells as floor. */
const withFloor = (solid: (px: number, py: number) => boolean, extra: string[]) => {
  const set = new Set(extra);
  return (px: number, py: number) => solid(px, py) || set.has(`${Math.floor(px / T)},${Math.floor(py / T)}`);
};

describe('blinkTarget', () => {
  const x = 10 * T + 16;

  it('blinks 2 tiles on a flat floor', () => {
    expect(blinkTarget(x, FOOT, 1, T, grid(floor(0, 30)))).toBe(x + 2 * T);
  });

  it('returns null when a wall is one tile ahead', () => {
    expect(blinkTarget(x, FOOT, 1, T, grid([...floor(0, 30), '11,14']))).toBeNull();
  });

  it('falls back to 1 tile when a wall is at +2', () => {
    expect(blinkTarget(x, FOOT, 1, T, grid([...floor(0, 30), '12,14']))).toBe(x + T);
  });

  it('falls back to 1 tile when there is a pit at +2', () => {
    expect(blinkTarget(x, FOOT, 1, T, grid([...floor(0, 11), ...floor(13, 30)]))).toBe(x + T);
  });

  it('returns null when there is a pit at +1 and +2', () => {
    expect(blinkTarget(x, FOOT, 1, T, grid(floor(0, 10)))).toBeNull();
  });

  it('does not blink through a wall to a valid tile beyond it', () => {
    expect(blinkTarget(x, FOOT, 1, T, grid([...floor(0, 30), '11,14']))).toBeNull();
  });

  it('mirrors for dir -1', () => {
    const solid = grid(floor(0, 30));
    expect(blinkTarget(x, FOOT, -1, T, solid)).toBe(x - 2 * T);
    expect(blinkTarget(x, FOOT, -1, T, grid([...floor(0, 30), '8,14']))).toBe(x - T);
    expect(blinkTarget(x, FOOT, -1, T, grid([...floor(0, 30), '9,14']))).toBeNull();
    expect(blinkTarget(x, FOOT, -1, T, grid(floor(10, 30)))).toBeNull();
  });

  it('lands on a one-way plank when the floor test knows about planks', () => {
    // A plank at row 12, columns 9-13: there is no solid tile under it at
    // all, so a floor test that only knows solid tiles refuses every landing.
    const solid = grid([]);
    const plank = ['9,12', '10,12', '11,12', '12,12', '13,12'];
    expect(blinkTarget(x, 12 * T, 1, T, solid)).toBeNull();
    expect(blinkTarget(x, 12 * T, 1, T, solid, 2, withFloor(solid, plank))).toBe(x + 2 * T);
    expect(blinkTarget(x, 12 * T, -1, T, solid, 2, withFloor(solid, plank))).toBe(x - T);
  });

  it('still refuses a landing beyond the end of a plank', () => {
    const solid = grid([]);
    const plank = ['10,12', '11,12', '12,12'];
    // The walker stands on the last tile of the plank (column 12).
    expect(blinkTarget(12 * T + 16, 12 * T, 1, T, solid, 2, withFloor(solid, plank))).toBeNull();
  });

  it('takes the plank as floor only, never as a wall on the way', () => {
    // The floor test says column 12 is floor, but the wall test must stay
    // the solid grid: a plank is passed through, not walked into.
    const solid = grid(['11,11']);
    const plank = ['10,12', '11,12', '12,12', '13,12'];
    // A wall at body height one tile ahead stops the blink even though the
    // plank continues under it.
    expect(blinkTarget(x, 12 * T, 1, T, solid, 2, withFloor(solid, plank))).toBeNull();
  });
});

describe('jamStrength', () => {
  it('is 1 at distance 0', () => expect(jamStrength(0, 128)).toBe(1));
  it('is linear', () => expect(jamStrength(64, 128)).toBe(0.5));
  it('is 0 at and beyond the radius', () => {
    expect(jamStrength(128, 128)).toBe(0);
    expect(jamStrength(500, 128)).toBe(0);
  });
  it('clamps negative distance to 1', () => expect(jamStrength(-20, 128)).toBe(1));
});
