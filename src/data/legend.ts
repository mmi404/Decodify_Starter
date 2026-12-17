import type { LevelDef, TileKind } from '../types';

/** Characters that mean "nothing here" and never need a legend entry. */
export const EMPTY_CHARS = new Set(['.', ' ', '_']);

export const TILE_KINDS: TileKind[] = ['solid', 'oneway', 'spike', 'spring'];

/** Resolve one map character to a tile kind, or null for empty. */
export function kindForChar(level: LevelDef, char: string): TileKind | null {
  if (EMPTY_CHARS.has(char)) return null;
  return level.legend[char] ?? null;
}

/** The width of a level in tiles (assumes a valid, rectangular map). */
export function levelWidth(level: LevelDef): number {
  return level.map[0]?.length ?? 0;
}

/** The height of a level in tiles. */
export function levelHeight(level: LevelDef): number {
  return level.map.length;
}

/** A rectangle of tiles: `w` x `h` tiles with its top-left tile at (x, y). */
export interface TileBlock {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The solid tiles of a level as a few rectangles, in tile units.
 *
 * A column's run of solid tiles is joined to the run on its left when both
 * cover the same rows. Two tiles stacked on each other are therefore always
 * in the same block, so a wall is one block from its foot to its top and no
 * side face is split by a seam between two blocks.
 */
export function solidBlocks(level: LevelDef): TileBlock[] {
  const width = levelWidth(level);
  const height = levelHeight(level);
  const blocks: TileBlock[] = [];
  /** The blocks that reach into the column being read. */
  let open: TileBlock[] = [];

  for (let x = 0; x <= width; x++) {
    const next: TileBlock[] = [];
    let start = -1;
    for (let y = 0; y <= height; y++) {
      const solid = y < height && kindForChar(level, level.map[y]?.[x] ?? '.') === 'solid';
      if (solid && start < 0) start = y;
      if (!solid && start >= 0) {
        const same = open.find((block) => block.y === start && block.h === y - start);
        if (same) {
          same.w += 1;
          next.push(same);
        } else {
          next.push({ x, y: start, w: 1, h: y - start });
        }
        start = -1;
      }
    }
    // A block that was not carried into this column ends here.
    blocks.push(...open.filter((block) => block.x + block.w === x));
    open = next;
  }

  return blocks;
}
