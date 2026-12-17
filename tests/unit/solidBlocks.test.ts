import { describe, expect, it } from 'vitest';
import { solidBlocks, type TileBlock } from '@/data/legend';
import { allLevels } from '@/levels/worlds';
import type { LevelDef } from '@/types';

/**
 * Regression: a jump made while the courier was pressed against a wall two
 * tiles high or more was killed after a quarter of a tile.
 *
 * The solid tiles were built as one physics body per run of tiles in a row,
 * so the seam between the two rows of a wall lay on the wall's face at head
 * height: the courier's head went a pixel into the upper row's corner and the
 * physics pushed it back down instead of sideways. Two solid tiles stacked on
 * each other must therefore always belong to the same block.
 */

const LEGEND = { '#': 'solid', '=': 'oneway', '^': 'spike' } as const;

function level(map: string[]): LevelDef {
  return {
    id: 'test-1',
    world: 1,
    name: 'Test',
    playerStart: { x: 0, y: 0 },
    legend: { ...LEGEND },
    map,
  };
}

/** How many blocks cover the tile (x, y). */
function coverAt(blocks: TileBlock[], x: number, y: number): number {
  return blocks.filter((b) => b.x <= x && x < b.x + b.w && b.y <= y && y < b.y + b.h).length;
}

describe('the solid blocks of a level', () => {
  it('put a two-tile wall in one block', () => {
    const blocks = solidBlocks(level(['......', '..##..', '..##..', '######']));
    expect(coverAt(blocks, 2, 1)).toBe(1);
    expect(coverAt(blocks, 2, 2)).toBe(1);
    // The wall and the floor it stands on share the same columns, so they
    // are one block from the top of the wall to the bottom of the floor.
    expect(blocks).toEqual([{ x: 0, y: 3, w: 2, h: 1 }, { x: 2, y: 1, w: 2, h: 3 }, { x: 4, y: 3, w: 2, h: 1 }]);
  });

  it('keep a wall in one block when the floor beside it is at another height', () => {
    // A step: columns 0-1 are two tiles of floor, columns 2-3 are a wall that
    // reaches one tile higher, and there is nothing under column 4.
    const blocks = solidBlocks(level(['.....', '.....', '..##.', '####.', '####.']));
    expect(blocks).toEqual([
      { x: 0, y: 3, w: 2, h: 2 },
      { x: 2, y: 2, w: 2, h: 3 },
    ]);
  });

  it('join the two rows of a wall whose lower row is wider', () => {
    // A wall one tile wide standing on a plinth two tiles wide.
    const blocks = solidBlocks(level(['.......', '...#...', '..###..', '#######']));
    expect(coverAt(blocks, 3, 1)).toBe(1);
    expect(coverAt(blocks, 3, 2)).toBe(1);
    expect(blocks.some((b) => b.x === 3 && b.y === 1 && b.h === 1)).toBe(false);
  });

  it('cover every solid tile exactly once', () => {
    const map = [
      '..........',
      '...###....',
      '...###.##.',
      '##########',
      '##########',
      '####...###',
    ];
    const def = level(map);
    const blocks = solidBlocks(def);
    for (let y = 0; y < map.length; y++) {
      for (let x = 0; x < map[y].length; x++) {
        expect(coverAt(blocks, x, y), `tile ${x},${y}`).toBe(map[y][x] === '#' ? 1 : 0);
      }
    }
  });

  it('never put a non-solid tile in a block', () => {
    const map = ['....', '.#=.', '.#..', '####'];
    const def = level(map);
    for (const b of solidBlocks(def)) {
      for (let y = b.y; y < b.y + b.h; y++) {
        for (let x = b.x; x < b.x + b.w; x++) {
          expect(def.legend[map[y][x]], `tile ${x},${y}`).toBe('solid');
        }
      }
    }
  });

  it('have no wall face split between two blocks in any shipped level', () => {
    for (const def of allLevels()) {
      const blocks = solidBlocks(def);
      const solid = (x: number, y: number): boolean =>
        def.map[y]?.[x] !== undefined && def.legend[def.map[y][x]] === 'solid';
      for (let y = 1; y < def.map.length; y++) {
        for (let x = 0; x < def.map[y].length; x++) {
          if (!solid(x, y) || !solid(x, y - 1)) continue;
          const one = blocks.some((b) => b.x <= x && x < b.x + b.w && b.y <= y - 1 && y < b.y + b.h);
          expect(one, `${def.id} tile ${x},${y}`).toBe(true);
        }
      }
    }
  });
});
