import { kindForChar } from '../data/legend';
import type { Band, LevelDef, SpawnSpec, TileKind } from '../types';

/**
 * A read-only picture of a level, in tile units.
 *
 * The solvability check never touches Phaser: it builds this grid from the
 * level JSON and then reasons about it with plain numbers.
 *
 * One tile is one unit. The player's *feet* are the anchor: a tile at
 * `(x, y)` is the tile the player stands on when his feet are at row `y`.
 */

/** A rectangle in tile units, top-left origin. */
export interface TileRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A point in tile units. */
export interface TilePoint {
  x: number;
  y: number;
}

/** The kinds of thing that can block a path. */
export type BlockerKind = 'solid' | 'oneway' | 'spike' | 'spring';

/**
 * How a tile kind affects the player's movement.
 *
 * A new blocker or item type declares its effect here, and the reachability
 * search picks it up automatically. That is the whole extension point: a
 * later module adds a kind, says what it does, and the solvability check
 * understands it without touching the search.
 */
export interface BlockerBehaviour {
  /** The player cannot walk through this tile. */
  blocks: boolean;
  /** The player can stand on top of this tile. */
  stands: boolean;
  /** The player dies when they land here. */
  deadly?: boolean;
}

/**
 * The default behaviour of every tile kind the game knows.
 *
 * The map's `legend` maps a character to a kind, and this table says what
 * that kind does.
 */
export const BLOCKER_BEHAVIOUR: Record<BlockerKind, BlockerBehaviour> = {
  solid: { blocks: true, stands: true },
  oneway: { blocks: false, stands: true },
  spike: { blocks: false, stands: false, deadly: true },
  spring: { blocks: false, stands: false },
};

/**
 * Register a new tile kind.
 *
 * A later module that adds a blocker calls this once, and every level that
 * uses the new kind is checked with the new behaviour.
 */
export function registerBlockerKind(kind: string, behaviour: BlockerBehaviour): void {
  BLOCKER_BEHAVIOUR[kind as BlockerKind] = behaviour;
}

/** The behaviour of a tile kind. Unknown kinds are treated as empty space. */
export function behaviourOf(kind: TileKind | null): BlockerBehaviour | null {
  if (!kind) return null;
  return BLOCKER_BEHAVIOUR[kind] ?? null;
}

/** One thing in the level that the reachability rules know about. */
export interface LevelObject {
  /** Index in the level's `objects` array. */
  index: number;
  type: string;
  x: number;
  y: number;
  /** The raw object, for rules that need extra fields. */
  spec: SpawnSpec;
}

/**
 * A band block: a block that is solid in one colour band and a ghost in the
 * other.
 *
 * The player flips the channel with `C`, so a band block is ground for as
 * long as the player can make its band active. That is the point of the
 * mechanic, and the reason the check has to know about it.
 */
export interface BandBlock {
  index: number;
  /** The band that makes this block solid. */
  band: Band;
  /** The top-left corner, in tiles. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * A static jammer: a hovering drone that jams the channel flip while the
 * player is inside its radius.
 *
 * The jammer drifts, but it never leaves the box around its start position,
 * so the checker uses that box as the jam zone.
 */
export interface Jammer {
  index: number;
  /** The centre of the jammer, in tiles. */
  x: number;
  y: number;
  /** How far the jammer drifts, in tiles. */
  driftX: number;
  driftY: number;
  /** The jam radius, in tiles. */
  radius: number;
}

/**
 * A Dead Channel Wall: a shutter of dead pixels that bars the way.
 *
 * The wall is solid like any other block, but it burns open when the courier
 * is overdriven (see the Signal Cell). Once it is open it stays open, so the
 * checker can treat "the cell is reachable" as the condition for "the wall is
 * passable".
 */
export interface DeadBlock {
  index: number;
  /** The top-left corner, in tiles. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A Signal Cell: the pickup that starts the overdrive. */
export interface SignalCellSpot {
  index: number;
  /** The tile the cell is in. */
  x: number;
  y: number;
}

/** The grid plus the objects, ready to reason about. */
export interface LevelGrid {
  def: LevelDef;
  width: number;
  height: number;
  /** The tile kind at `(x, y)`, or null for empty space. */
  kindAt(x: number, y: number): TileKind | null;
  /** True when the tile is solid (blocks from every side). */
  isSolid(x: number, y: number): boolean;
  /** True when the tile is a one-way platform (stand on top, jump up through). */
  isOneway(x: number, y: number): boolean;
  /** True when the tile is a spike (deadly, but you can jump over it). */
  isSpike(x: number, y: number): boolean;
  /** True when the tile is a spring (bounces you up). */
  isSpring(x: number, y: number): boolean;
  /** True when the tile is covered by a Dead Channel Wall. */
  isDeadWall(x: number, y: number): boolean;
  /** The band blocks of the level. */
  bandBlocks: BandBlock[];
  /** The band block covering `(x, y)`, if any. */
  bandBlockAt(x: number, y: number): BandBlock | undefined;
  /** The Dead Channel Walls of the level. */
  deadBlocks: DeadBlock[];
  /** The Dead Channel Wall covering `(x, y)`, if any. */
  deadBlockAt(x: number, y: number): DeadBlock | undefined;
  /**
   * The Dead Channel Walls that have already burned open.
   *
   * A wall burns open when the courier touches it while overdriven, and then
   * it stays open. The reachability search runs twice: once with every wall
   * still solid, and once with the walls the player can burn open out of the
   * way.
   */
  openDeadWalls: Set<number>;
  /** The Signal Cells of the level. */
  cells: SignalCellSpot[];
  /** The static jammers of the level. */
  jammers: Jammer[];
  /** The objects of the level. */
  objects: LevelObject[];
  /** The objects of one type. */
  objectsOfType(type: string): LevelObject[];
  /** The tile size in pixels. */
  tileSize: number;
}

/**
 * How far a static jammer drifts, in pixels.
 *
 * The jammer hovers around its start point, so the checker treats the whole
 * box it can wander in as its position.
 */
export const JAMMER_DRIFT_X = 48;
export const JAMMER_DRIFT_Y = 12;

/**
 * The radius of a static jammer's jam, in pixels.
 *
 * This is the number the game uses (`JAM_RADIUS` in `StaticJammer.ts`): five
 * tiles. It is repeated here so the solver stays free of Phaser imports, and
 * the unit test checks the two agree.
 */
export const JAM_RADIUS_PX = 160;

/** Build the grid for a level definition. */
export function buildGrid(def: LevelDef): LevelGrid {
  const width = def.map[0]?.length ?? 0;
  const height = def.map.length;
  const tileSize = def.tileSize ?? 32;

  const kindAt = (x: number, y: number): TileKind | null => {
    if (x < 0 || y < 0 || x >= width || y >= height) return null;
    const row = def.map[y];
    if (!row) return null;
    const char = row[x] ?? '.';
    return kindForChar(def, char);
  };

  const objects: LevelObject[] = (def.objects ?? []).map((spec, index) => ({
    index,
    type: spec.type,
    x: spec.x,
    y: spec.y,
    spec,
  }));

  // The band blocks, in tiles. A band block is solid in one band only.
  const bandBlocks: BandBlock[] = objects
    .filter((object) => object.type === 'block.band')
    .map((object) => {
      const raw = object.spec;
      const w = typeof raw.w === 'number' ? raw.w : 1;
      const h = typeof raw.h === 'number' ? raw.h : 1;
      return {
        index: object.index,
        band: raw.band === 'B' ? 'B' : 'A',
        x: object.x,
        y: object.y,
        w,
        h,
      };
    });

  const bandBlockAt = (x: number, y: number): BandBlock | undefined =>
    bandBlocks.find(
      (block) =>
        x >= block.x && x < block.x + block.w && y >= block.y && y < block.y + block.h,
    );

  // The Dead Channel Walls, in tiles. A wall is solid until the courier is
  // overdriven, so it is a wall for the first pass of the reachability search.
  const deadBlocks: DeadBlock[] = objects
    .filter((object) => object.type === 'block.dead')
    .map((object) => {
      const raw = object.spec;
      const w = typeof raw.w === 'number' ? raw.w : 1;
      const h = typeof raw.h === 'number' ? raw.h : 1;
      return {
        index: object.index,
        x: object.x,
        y: object.y,
        w,
        h,
      };
    });

  const deadBlockAt = (x: number, y: number): DeadBlock | undefined =>
    deadBlocks.find(
      (block) =>
        x >= block.x && x < block.x + block.w && y >= block.y && y < block.y + block.h,
    );

  // The Signal Cells, in tiles.
  const cells: SignalCellSpot[] = objects
    .filter((object) => object.type === 'item.cell')
    .map((object) => ({
      index: object.index,
      x: object.x,
      y: object.y,
    }));

  // The static jammers, in tiles.
  const jammers: Jammer[] = objects
    .filter((object) => object.type === 'enemy.jammer')
    .map((object) => ({
      index: object.index,
      x: object.x,
      y: object.y,
      driftX: JAMMER_DRIFT_X / tileSize,
      driftY: JAMMER_DRIFT_Y / tileSize,
      radius: JAM_RADIUS_PX / tileSize,
    }));

  const grid: LevelGrid = {
    def,
    width,
    height,
    kindAt,
    isSolid: (x, y) => behaviourOf(kindAt(x, y))?.blocks === true,
    isOneway: (x, y) => kindAt(x, y) === 'oneway',
    isSpike: (x, y) => kindAt(x, y) === 'spike',
    isSpring: (x, y) => kindAt(x, y) === 'spring',
    isDeadWall: (x, y) => deadBlockAt(x, y) !== undefined,
    bandBlocks,
    bandBlockAt,
    deadBlocks,
    deadBlockAt,
    openDeadWalls: new Set<number>(),
    cells,
    jammers,
    objects,
    objectsOfType: (type) => objects.filter((object) => object.type === type),
    tileSize,
  };

  return grid;
}

/** True when the point is inside the grid. */
export function insideGrid(grid: LevelGrid, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < grid.width && y < grid.height;
}

/**
 * True when the tile at `(x, y)` blocks the player from passing through it
 * horizontally at that height.
 *
 * Spikes do not block: they kill, but a jump goes over them. One-way
 * platforms do not block either: you fall onto them from above and jump up
 * through them from below.
 */
export function blocksHorizontally(grid: LevelGrid, x: number, y: number): boolean {
  return grid.isSolid(x, y);
}

/**
 * True when the tile at `(x, y)` blocks the player from standing there.
 *
 * A spike is deadly but you can land on it and die; for reachability the
 * checker treats it as "you would rather not be here", so it is not a
 * standing spot but it is not a wall either.
 */
export function blocksStanding(grid: LevelGrid, x: number, y: number): boolean {
  return grid.isSolid(x, y);
}

/**
 * The tile right below `(x, y)`, or undefined when the row is off the grid.
 */
export function below(grid: LevelGrid, x: number, y: number): TileKind | null {
  return grid.kindAt(x, y + 1);
}

/**
 * True when the player can be standing with his feet at row `y`, in column
 * `x`: the tile itself is free and there is ground under it (solid or
 * one-way).
 */
export function canStand(grid: LevelGrid, x: number, y: number): boolean {
  if (!insideGrid(grid, x, y)) return false;
  if (blocksStanding(grid, x, y)) return false;
  const ground = below(grid, x, y);
  return ground === 'solid' || ground === 'oneway';
}

/**
 * True when the tile at `(x, y)` is a wall in the given band.
 *
 * A plain solid tile is a wall in every band. A band block is a wall only in
 * its own band: in the other band it is a ghost the player passes through. A
 * Dead Channel Wall is a wall until it has burned open.
 */
export function isWallInBand(grid: LevelGrid, x: number, y: number, band: Band): boolean {
  if (grid.isSolid(x, y)) return true;
  const dead = grid.deadBlockAt(x, y);
  if (dead !== undefined && !grid.openDeadWalls.has(dead.index)) return true;
  const block = grid.bandBlockAt(x, y);
  return block !== undefined && block.band === band;
}

/**
 * True when the tile at `(x, y)` is a band block of the given band.
 */
export function isBandSolidIn(grid: LevelGrid, x: number, y: number, band: Band): boolean {
  const block = grid.bandBlockAt(x, y);
  return block !== undefined && block.band === band;
}

/**
 * True when a shut Dead Channel Wall is in the player's way at `(x, feetRow)`.
 *
 * The player's feet are at `feetRow`. When the wall covers that row the
 * player runs into it and cannot pass. When the wall's top is above the feet
 * the player clears it and carries on; when the feet are exactly at the top
 * the player lands on it, which the search handles as an ordinary ledge.
 */
export function deadWallBlocks(grid: LevelGrid, x: number, feetRow: number): boolean {
  const wall = grid.deadBlockAt(x, feetRow);
  if (wall === undefined) return false;
  if (grid.openDeadWalls.has(wall.index)) return false;
  // The player clears the wall by landing on top of it, which puts the feet
  // one row above the wall's top. Any lower and the player runs into it.
  return feetRow >= wall.y;
}

/**
 * True when the player can stand on the top of the tile at `(x, y)` in the
 * given band.
 *
 * A band block is ground for the player when its band is active, and a hole
 * when it is not. A Dead Channel Wall is ground while it is closed, and a
 * hole once it has burned open. That is the whole mechanic, and the reason
 * the reachability check has to know which band the player is in.
 */
export function isGroundInBand(grid: LevelGrid, x: number, y: number, band: Band): boolean {
  const dead = grid.deadBlockAt(x, y);
  if (dead !== undefined && !grid.openDeadWalls.has(dead.index)) return true;
  if (behaviourOf(grid.kindAt(x, y))?.stands === true) return true;
  return isBandSolidIn(grid, x, y, band);
}

/**
 * True when the player can flip the channel while standing at `(x, y)`.
 *
 * A flip is refused while a static jammer jams the channel, and refused when
 * a block of the *other* band would appear inside the player. The second case
 * is handled by the reachability search itself: the player simply has to
 * stand somewhere else before they flip.
 *
 * The jammer drifts, so the checker uses the worst case: the jammer as close
 * to the player as it ever gets.
 */
export function canFlipAt(
  grid: LevelGrid,
  x: number,
  y: number,
  jammers: readonly Jammer[] = grid.jammers,
): boolean {
  for (const jammer of jammers) {
    // The closest the jammer ever gets to the player's tile.
    const dx = Math.max(0, Math.abs(x - jammer.x) - jammer.driftX);
    const dy = Math.max(0, Math.abs(y - jammer.y) - jammer.driftY);
    const nearest = Math.hypot(dx, dy);
    if (nearest < jammer.radius) return false;
  }
  return true;
}

/**
 * The distance from a tile to a jammer's closest possible position, in tiles.
 *
 * The player stomps a jammer by hitting it from above, so the checker needs
 * to know how close the player can get to it.
 */
export function distanceToJammer(jammer: Jammer, x: number, y: number): number {
  const dx = Math.max(0, Math.abs(x - jammer.x) - jammer.driftX);
  const dy = Math.max(0, Math.abs(y - jammer.y) - jammer.driftY);
  return Math.hypot(dx, dy);
}
