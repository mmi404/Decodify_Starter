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

/**
 * A Prism Shard: the pickup that swaps the lane on its own.
 *
 * The shard is the only flip that works inside a jammer's or a Null Wall's
 * radius, so the reachability search treats it as a second way to change band.
 */
export interface PrismShardSpot {
  index: number;
  /** The tile the shard is in. */
  x: number;
  y: number;
}

/**
 * A Twin Drone: an armoured drone that is a wall in one band.
 *
 * The shell is shut in its armour band, so the courier cannot walk through it
 * and cannot stomp it. In the other band the shell is open and the drone is
 * just a target.
 */
export interface TwinDroneSpot {
  index: number;
  /** The band the shell is shut in. */
  band: Band;
  /** The tile the drone is in. */
  x: number;
  y: number;
}

/**
 * A Null Wall: a slab of dead signal that jams the lane flip around it.
 *
 * The wall itself is solid. Around it is a jam radius in which the `C` key
 * does nothing, so the courier has to pick their lane before they get close.
 */
export interface NullWallSpot {
  index: number;
  /** The top-left corner, in tiles. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** The radius of the jam, in tiles. */
  radius: number;
}

/**
 * An Echo Cache: the pickup that leaves a decoy of the courier behind.
 *
 * The cache is optional: it is bait for the Lag Drone, not a key. The rule
 * for it only complains when the level depends on it (see `rules.ts`).
 */
export interface EchoCacheSpot {
  index: number;
  /** The tile the cache is in. */
  x: number;
  y: number;
}

/**
 * A Lag Drone: the enemy that flies to where the courier was a moment ago.
 *
 * The drone is stompable like any other enemy, and it can always be stomped
 * from above, so it never blocks the path.
 */
export interface LagDroneSpot {
  index: number;
  /** The tile the drone is in. */
  x: number;
  y: number;
}

/**
 * A Data Block: the blocker that flickers between solid and open.
 *
 * The block opens on a beat, so it is *ground* (the courier can stand on it
 * while it is solid, and walk through the gap when it is open) but never a
 * wall the check should complain about.
 */
export interface FlickerBlockSpot {
  index: number;
  /** The top-left corner, in tiles. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * A Rewind Spool: the pickup that banks a rewind.
 *
 * The spool is a gift: it gives the courier a way back to the last antenna.
 * It never blocks a path, so the only thing the check has to know is where it
 * is, for the "the spool must be reachable" rule.
 */
export interface RewindSpoolSpot {
  index: number;
  /** The tile the spool is in. */
  x: number;
  y: number;
}

/**
 * A Tracker: the enemy that dives while the courier moves.
 *
 * The Tracker is stompable like any other enemy, so it never blocks the path.
 */
export interface TrackerSpot {
  index: number;
  /** The tile the Tracker is in. */
  x: number;
  y: number;
}

/**
 * A Signal Bridge: a stretch of tape that is solid in one lane only.
 *
 * The bridge retunes to the courier's lane when they cross it, so the courier
 * can always make it solid by being in the right lane. The lane the courier
 * is in can always be changed (the `C` flip), so a bridge never makes a
 * level impossible: it is ground in one lane and a hole in the other.
 */
export interface SignalBridgeSpot {
  index: number;
  /** The top-left corner, in tiles. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** The lane the bridge starts on. */
  band: Band;
}

/**
 * A Flare: the pickup that lights the tower.
 *
 * A Flare never blocks a path: it is a gift. The only thing the check has to
 * know is where it is, for the "the Flare must be reachable" rule.
 */
export interface FlareSpot {
  index: number;
  /** The tile the Flare is in. */
  x: number;
  y: number;
}

/**
 * An Umbra: the enemy that only exists in the light.
 *
 * The Umbra is stompable like any other enemy, so it never blocks the path.
 * It is harmless while it is hidden, so it is never a wall either.
 */
export interface UmbraSpot {
  index: number;
  /** The tile the Umbra is in. */
  x: number;
  y: number;
}

/**
 * A Sequence Gate: a door that opens when the courier repeats its arrows.
 *
 * The gate is a wall until the sequence is entered, and the sequence is
 * entered by pressing keys — which a player can always do while standing
 * next to the gate. So a gate never makes a level impossible, but the courier
 * does have to be able to *reach* it, or the level would be unclearable.
 */
export interface SequenceGateSpot {
  index: number;
  /** The top-left corner, in tiles. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** How many arrows the gate asks for. */
  length: number;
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
  /** The Prism Shards of the level. */
  prisms: PrismShardSpot[];
  /** The Twin Drones of the level. */
  twins: TwinDroneSpot[];
  /** The Null Wall covering `(x, y)`, if any. */
  nullWallAt(x: number, y: number): NullWallSpot | undefined;
  /** The Twin Drone at `(x, y)`, if any. */
  twinAt(x: number, y: number): TwinDroneSpot | undefined;
  /** The Null Walls of the level. */
  nullWalls: NullWallSpot[];
  /** The Echo Caches of the level. */
  echoCaches: EchoCacheSpot[];
  /** The Lag Drones of the level. */
  lagDrones: LagDroneSpot[];
  /** The Data Blocks of the level. */
  flickerBlocks: FlickerBlockSpot[];
  /** The Data Block covering `(x, y)`, if any. */
  flickerBlockAt(x: number, y: number): FlickerBlockSpot | undefined;
  /** The Rewind Spools of the level. */
  spools: RewindSpoolSpot[];
  /** The Trackers of the level. */
  trackers: TrackerSpot[];
  /** The Signal Bridges of the level. */
  bridges: SignalBridgeSpot[];
  /** The Signal Bridge covering `(x, y)`, if any. */
  bridgeAt(x: number, y: number): SignalBridgeSpot | undefined;
  /** The Flares of the level. */
  flares: FlareSpot[];
  /** The Umbras of the level. */
  umbras: UmbraSpot[];
  /** The Sequence Gates of the level. */
  sequenceGates: SequenceGateSpot[];
  /** The Sequence Gate covering `(x, y)`, if any. */
  sequenceGateAt(x: number, y: number): SequenceGateSpot | undefined;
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

/**
 * The radius of a Null Wall's jam, in pixels.
 *
 * This is the number the game uses (`NULL_JAM_RADIUS_PX` in
 * `src/systems/nullwall.ts`): four tiles. It is repeated here so the solver
 * stays free of Phaser imports, and the unit test checks the two agree.
 */
export const NULL_JAM_RADIUS_PX = 128;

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

  // The Prism Shards, in tiles.
  const prisms: PrismShardSpot[] = objects
    .filter((object) => object.type === 'item.prism')
    .map((object) => ({
      index: object.index,
      x: object.x,
      y: object.y,
    }));

  // The Twin Drones, in tiles. The shell is shut in the drone's armour band.
  const twins: TwinDroneSpot[] = objects
    .filter((object) => object.type === 'enemy.twin')
    .map((object) => ({
      index: object.index,
      band: object.spec.band === 'B' ? 'B' : 'A',
      x: object.x,
      y: object.y,
    }));

  // The Null Walls, in tiles.
  const nullWalls: NullWallSpot[] = objects
    .filter((object) => object.type === 'block.null')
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
        radius: NULL_JAM_RADIUS_PX / tileSize,
      };
    });

  const nullWallAt = (x: number, y: number): NullWallSpot | undefined =>
    nullWalls.find(
      (wall) =>
        x >= wall.x && x < wall.x + wall.w && y >= wall.y && y < wall.y + wall.h,
    );

  const twinAt = (x: number, y: number): TwinDroneSpot | undefined =>
    twins.find((drone) => drone.x === x && drone.y === y);

  // The Echo Caches, in tiles.
  const echoCaches: EchoCacheSpot[] = objects
    .filter((object) => object.type === 'item.echo')
    .map((object) => ({
      index: object.index,
      x: object.x,
      y: object.y,
    }));

  // The Lag Drones, in tiles.
  const lagDrones: LagDroneSpot[] = objects
    .filter((object) => object.type === 'enemy.lag')
    .map((object) => ({
      index: object.index,
      x: object.x,
      y: object.y,
    }));

  // The Data Blocks, in tiles.
  const flickerBlocks: FlickerBlockSpot[] = objects
    .filter((object) => object.type === 'block.flicker')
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

  const flickerBlockAt = (x: number, y: number): FlickerBlockSpot | undefined =>
    flickerBlocks.find(
      (block) =>
        x >= block.x && x < block.x + block.w && y >= block.y && y < block.y + block.h,
    );

  // The Rewind Spools, in tiles.
  const spools: RewindSpoolSpot[] = objects
    .filter((object) => object.type === 'item.spool')
    .map((object) => ({
      index: object.index,
      x: object.x,
      y: object.y,
    }));

  // The Trackers, in tiles.
  const trackers: TrackerSpot[] = objects
    .filter((object) => object.type === 'enemy.tracker')
    .map((object) => ({
      index: object.index,
      x: object.x,
      y: object.y,
    }));

  // The Signal Bridges, in tiles.
  const bridges: SignalBridgeSpot[] = objects
    .filter((object) => object.type === 'block.bridge')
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
        band: raw.band === 'B' ? 'B' : 'A',
      };
    });

  const bridgeAt = (x: number, y: number): SignalBridgeSpot | undefined =>
    bridges.find(
      (bridge) =>
        x >= bridge.x && x < bridge.x + bridge.w && y >= bridge.y && y < bridge.y + bridge.h,
    );

  // The Flares, in tiles.
  const flares: FlareSpot[] = objects
    .filter((object) => object.type === 'item.flare')
    .map((object) => ({
      index: object.index,
      x: object.x,
      y: object.y,
    }));

  // The Umbras, in tiles.
  const umbras: UmbraSpot[] = objects
    .filter((object) => object.type === 'enemy.umbra')
    .map((object) => ({
      index: object.index,
      x: object.x,
      y: object.y,
    }));

  // The Sequence Gates, in tiles.
  const sequenceGates: SequenceGateSpot[] = objects
    .filter((object) => object.type === 'block.sequence')
    .map((object) => {
      const raw = object.spec;
      const w = typeof raw.w === 'number' ? raw.w : 1;
      const h = typeof raw.h === 'number' ? raw.h : 1;
      const sequence = typeof raw.sequence === 'string' ? raw.sequence : '';
      return {
        index: object.index,
        x: object.x,
        y: object.y,
        w,
        h,
        length: sequence.split(/[\s,]+/).filter((part) => part.length > 0).length,
      };
    });

  const sequenceGateAt = (x: number, y: number): SequenceGateSpot | undefined =>
    sequenceGates.find(
      (gate) => x >= gate.x && x < gate.x + gate.w && y >= gate.y && y < gate.y + gate.h,
    );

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
    prisms,
    twins,
    nullWallAt,
    twinAt,
    nullWalls,
    echoCaches,
    lagDrones,
    flickerBlocks,
    flickerBlockAt,
    spools,
    trackers,
    bridges,
    bridgeAt,
    flares,
    umbras,
    sequenceGates,
    sequenceGateAt,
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
 * Dead Channel Wall is a wall until it has burned open. A Null Wall is a wall
 * in every band. A Twin Drone is a wall in its armour band: the shell is shut
 * there, and in the other band the shell is open and the drone is a target.
 */
export function isWallInBand(grid: LevelGrid, x: number, y: number, band: Band): boolean {
  if (grid.isSolid(x, y)) return true;
  const dead = grid.deadBlockAt(x, y);
  if (dead !== undefined && !grid.openDeadWalls.has(dead.index)) return true;
  if (grid.nullWallAt(x, y)) return true;
  const twin = grid.twinAt(x, y);
  if (twin !== undefined && twin.band === band) return true;
  // A Data Block is NOT a wall here: it opens on a beat, so a path through it
  // is a real path. Treating it as a wall would make the check accuse levels
  // that a player can finish.
  const block = grid.bandBlockAt(x, y);
  if (block !== undefined && block.band === band) return true;
  // A Signal Bridge is a wall in the lane it is NOT tuned to, and floor in
  // the lane it is. The courier can flip lanes at will, so the search tries
  // both bands and finds the lane where the bridge is solid.
  const bridge = grid.bridgeAt(x, y);
  return bridge !== undefined && bridge.band !== band;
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
  // A Null Wall is a solid slab in every band: it is ground and a wall.
  if (grid.nullWallAt(x, y)) return true;
  // A Data Block is ground: the courier stands on it while it is solid, and
  // walks through where it has opened. It is never a wall.
  if (grid.flickerBlockAt(x, y)) return true;
  // A Signal Bridge is ground in the lane it is tuned to, and a hole in the
  // other. The courier can flip to the lane where it is solid.
  const bridge = grid.bridgeAt(x, y);
  if (bridge !== undefined) return bridge.band === band;
  if (behaviourOf(grid.kindAt(x, y))?.stands === true) return true;
  // A Twin Drone is never ground: its shell is armour, not a ledge, and the
  // player has to flip past it rather than stand on it.
  return isBandSolidIn(grid, x, y, band);
}

/**
 * True when the player can flip the channel while standing at `(x, y)`.
 *
 * A flip is refused while a static jammer jams the channel, refused while a
 * Null Wall jams the channel around it, and refused when a block of the
 * *other* band would appear inside the player. The third case is handled by
 * the reachability search itself: the player simply has to stand somewhere
 * else before they flip.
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
  // A Null Wall jams the flip in the same way a jammer does.
  for (const wall of grid.nullWalls) {
    const nearest = distanceToNullWall(wall, x, y);
    if (nearest < wall.radius) return false;
  }
  return true;
}

/**
 * The distance from a tile to the nearest edge of a Null Wall, in tiles.
 *
 * The jam radius reaches out from the wall's edges, so the distance to the
 * closest point on the wall's outline is what matters.
 */
export function distanceToNullWall(wall: NullWallSpot, x: number, y: number): number {
  const nearestX = Math.max(wall.x, Math.min(x, wall.x + wall.w));
  const nearestY = Math.max(wall.y, Math.min(y, wall.y + wall.h));
  return Math.hypot(x - nearestX, y - nearestY);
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
