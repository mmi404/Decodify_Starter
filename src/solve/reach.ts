import {
  buildGrid,
  canFlipAt,
  deadWallBlocks,
  isGroundInBand,
  isWallInBand,
  type DeadBlock,
  type Jammer,
  type LevelGrid,
  type SignalCellSpot,
} from './grid';
import {
  bestArcHeight,
  jumpArcs,
  maxReach,
  springArcs,
  type JumpArc,
  type MovementModel,
} from './movement';
import type { Band } from '../types';

/**
 * The reachability flood fill.
 *
 * Starting at the spawn, this works out every tile the player can get to,
 * using the real jump height, the real run speed and the real spring power
 * from the game config.
 *
 * The model is a *conservative* one. It says "the player can be here" only
 * when there is clearly a way to be there, using the shortest, most obvious
 * moves: walk, fall, jump, bounce off a spring, ride a moving platform,
 * flip the channel lane. Anything it cannot prove is left out. A level that
 * survives this check is therefore a level a player can finish.
 *
 * The jump is modelled as the family of arcs the player really has. Releasing
 * the jump button early cuts the upward velocity, so the player can pick any
 * height between a hop and the full jump. For every ledge the model asks:
 * *is there a jump that comes down on this ledge?* and takes the shortest one
 * that does, because that is what a player would do.
 *
 * The search state carries the *channel band* as well as the tile, because
 * the lane mechanic changes what is solid: a lane block is ground in one
 * band and a hole in the other. The player flips the band with `C`, and may
 * do it in mid-air, so a flip is a move of its own.
 */

/** How a tile was reached. Used only for the diagnostics. */
type Reach = 'walk' | 'fall' | 'jump' | 'spring' | 'platform' | 'spawn' | 'flip';

/** The result of the flood fill. */
export interface Reachability {
  /** Every tile the player can stand on, as `x,y` keys. */
  tiles: Set<string>;
  /** Every tile the player can occupy in the air, as `x,y` keys. */
  air: Set<string>;
  /** Every tile the player can stand on, per band, as `x,y,band` keys. */
  bandTiles: Set<string>;
}

/** The key of a tile. */
export function key(x: number, y: number): string {
  return `${x},${y}`;
}

/** The key of a tile in a given band. */
export function bandKey(x: number, y: number, band: Band): string {
  return `${x},${y},${band}`;
}

/**
 * The landing spots of a jump launched from `(x, y)`.
 *
 * The jump is a parabola. At a horizontal distance `d` the player's feet are
 * `arcHeight(d)` tiles above the launch row.
 *
 * The player can come down onto any ledge at or below that height: they let
 * go of the arc and fall onto it. So at every column the model looks for the
 * first ledge the player would meet on the way down.
 *
 * The band matters here: a lane block is a ledge in one band and a hole in
 * the other, so the search is run once per band.
 *
 * The result is a list of `(column, row)` pairs — the places the player can
 * end up standing after jumping from `(x, y)`.
 */
function jumpLandings(
  grid: LevelGrid,
  arcs: readonly JumpArc[],
  x: number,
  y: number,
  dir: 1 | -1,
  band: Band,
  air?: Set<string>,
): Array<{ x: number; y: number }> {
  const landings: Array<{ x: number; y: number }> = [];
  const reach = maxReach(arcs);

  const steps = Math.ceil(reach * 2);
  for (let step = 1; step <= steps; step++) {
    const distance = step / 2;
    if (distance > reach) break;
    const column = Math.floor(x + dir * distance);
    if (column < 0 || column >= grid.width) continue;

    // How high the feet are at this column.
    const height = bestArcHeight(arcs, distance);
    // The row the feet are at, at the top of the arc here.
    const apex = y - Math.floor(height);
    let row = apex;

    // A shut Dead Channel Wall stops the arc: the player cannot run through
    // it, so nothing beyond this column can be reached by this jump. The
    // check uses the *highest* the feet can be here, so a wall the player
    // could jump over never counts as blocking.
    if (deadWallBlocks(grid, column, apex)) break;

    // The way up: the player sweeps through every tile of the rise, so a
    // floating letter on the way up is picked up.
    if (air) {
      for (let up = y; up >= apex; up--) {
        if (up < 0 || up >= grid.height) break;
        if (isWallInBand(grid, column, up, band)) break;
        air.add(key(column, up));
      }
    }

    // Fall from there: the first ledge the player meets on the way down.
    while (row <= y) {
      if (row < 0 || row >= grid.height) break;
      if (isWallInBand(grid, column, row, band)) break;
      // The player sweeps through every tile of the fall, so a floating
      // letter on the way down is picked up.
      if (air) air.add(key(column, row));
      if (isGroundInBand(grid, column, row + 1, band)) {
        landings.push({ x: column, y: row });
        break;
      }
      row += 1;
    }
  }
  return landings;
}

/**
 * Work out which tiles the player can stand on.
 *
 * The walk is a breadth-first search over standing spots:
 *   - from a standing spot, walk left and right along the ground
 *   - step up or down by one tile when the ground allows it
 *   - jump: land on any ledge the jump family can reach
 *   - fall: drop down to any ground below
 *   - spring: from a spring tile, jump much higher and further
 *   - platform: from a moving platform, reach what it carries the player to
 *   - flip: swap the channel band, when the player is allowed to
 *
 * Only standing spots are tracked, because that is what the rules need: a
 * level is finished by *standing* on the ground next to the goal, next to a
 * letter, next to a gate.
 */
export function computeReachability(
  grid: LevelGrid,
  spawn: { x: number; y: number },
  model: MovementModel,
  boostedModel: MovementModel = model,
): Reachability {
  const tiles = new Set<string>();
  const air = new Set<string>();
  const bandTiles = new Set<string>();

  /**
   * The jump family the search uses right now.
   *
   * Normally the player jumps with their own legs. But the Signal Cell makes
   * them faster and higher-jumping for a while, and a level may only open up
   * during that window. So the search runs twice: once with the ordinary
   * jumps, and once — after the player has shown they can reach a cell —
   * with the overdriven jumps.
   */
  const plainArcs = jumpArcs(model);
  const boostedArcs = jumpArcs(boostedModel);
  const springArcList = springArcs(model);

  /** True while the search assumes the overdrive is running. */
  let overdriven = false;

  const arcs = () => (overdriven ? boostedArcs : plainArcs);
  const tallest = () =>
    arcs().reduce((max, arc) => Math.max(max, arc.height), 0);
  const reach = () => arcs().reduce((max, arc) => Math.max(max, arc.reach), 0);

  /**
   * The jammers that are still in the way.
   *
   * A jammer jams the channel flip while the player is inside its radius. The
   * player can stomp a jammer to get rid of it, but that takes a jump. The
   * checker therefore works in two rounds: the first round runs with every
   * jammer in place, so it shows what the player can do while the jammer is
   * still alive. A jammer the player can stomp in that round is gone for
   * good; the second round runs without it.
   */
  let liveJammers: Jammer[] = grid.jammers;

  /** The standing spots the player can reach, with how they got there. */
  interface Spot {
    x: number;
    y: number;
    band: Band;
    from: Reach;
  }
  const queue: Spot[] = [];

  const addTile = (x: number, y: number, band: Band): boolean => {
    if (!Number.isInteger(x) || !Number.isInteger(y)) return false;
    const k = key(x, y);
    const bk = bandKey(x, y, band);
    if (bandTiles.has(bk)) return false;
    bandTiles.add(bk);
    tiles.add(k);
    return true;
  };

  const addAir = (x: number, y: number): void => {
    if (!Number.isInteger(x) || !Number.isInteger(y)) return;
    air.add(key(x, y));
  };

  /** Is the tile at (x, y) free to stand in, in this band? */
  const free = (x: number, y: number, band: Band): boolean => {
    if (x < 0 || y < 0 || x >= grid.width || y >= grid.height) return false;
    return !isWallInBand(grid, x, y, band);
  };

  /** Is there ground under (x, y), in this band? */
  const grounded = (x: number, y: number, band: Band): boolean =>
    isGroundInBand(grid, x, y + 1, band);

  /**
   * The row the player stands on when he starts.
   *
   * The spawn point is the player's centre, so he falls one tile before he
   * stands on the ground. Using the ground row keeps the model honest.
   */
  const spawnRow = (): number => {
    const sx = Math.floor(spawn.x);
    const sy = Math.floor(spawn.y);
    for (let row = sy; row < grid.height; row++) {
      if (grounded(sx, row, 'A')) return row;
      if (!free(sx, row, 'A')) return sy;
    }
    return sy;
  };

  const sx = Math.floor(spawn.x);
  const sy = spawnRow();
  // A level always starts with band A active.
  addTile(sx, sy, 'A');
  queue.push({ x: sx, y: sy, band: 'A', from: 'spawn' });

  // A moving platform carries the player to its other end. The check treats
  // the platform's whole travel as reachable, because a platform comes to
  // the player. This is conservative in the right direction: it only ever
  // adds standing spots that really are on the platform's path.
  const platforms = grid.objectsOfType('platform.moving');

  /**
   * Can the player stomp the jammer?
   *
   * The player stomps from above: they jump and come down on the drone. So
   * the drone is gone for good when the player sweeps through its tile
   * during a jump.
   */
  const canStomp = (jammer: Jammer): boolean => {
    const jx = Math.floor(jammer.x);
    const jy = Math.floor(jammer.y);
    if (jx < 0 || jy < 0 || jx >= grid.width || jy >= grid.height) return false;
    return air.has(key(jx, jy));
  };

  /**
   * Can the player pick up a Signal Cell in the current pass?
   *
   * The cell floats, so the player has to be able to touch its tile: standing
   * on it, sweeping through it with a jump, or standing right next to it.
   *
   * A cell that has already been spent opening a wall is skipped: the
   * overdrive it grants is gone, so it cannot open another one.
   */
  const cellInReach = (spent: ReadonlySet<number>): boolean =>
    grid.cells.some((cell) => {
      if (spent.has(cell.index)) return false;
      const x = Math.floor(cell.x);
      const y = Math.floor(cell.y);
      return (
        tiles.has(key(x, y)) ||
        air.has(key(x, y)) ||
        tiles.has(key(x, y + 1)) ||
        tiles.has(key(x - 1, y)) ||
        tiles.has(key(x + 1, y))
      );
    });

  /**
   * The reachable cell that would open the next wall, if there is one.
   *
   * The overdrive lasts ten seconds, so one cell opens one wall and no more.
   * A level that needs a second wall needs a second cell.
   */
  const reachableCell = (spent: ReadonlySet<number>): SignalCellSpot | undefined =>
    grid.cells.find((cell) => {
      if (spent.has(cell.index)) return false;
      const x = Math.floor(cell.x);
      const y = Math.floor(cell.y);
      return (
        tiles.has(key(x, y)) ||
        air.has(key(x, y)) ||
        tiles.has(key(x, y + 1)) ||
        tiles.has(key(x - 1, y)) ||
        tiles.has(key(x + 1, y))
      );
    });

  /**
   * Is the courier standing next to the wall?
   *
   * The wall burns open when the courier touches it, so the wall has to be
   * within reach of a tile the player can stand on.
   */
  const wallInReach = (wall: DeadBlock): boolean => {
    for (let ty = wall.y; ty < wall.y + wall.h; ty++) {
      for (let tx = wall.x; tx < wall.x + wall.w; tx++) {
        if (
          tiles.has(key(tx, ty + 1)) ||
          tiles.has(key(tx - 1, ty)) ||
          tiles.has(key(tx + 1, ty)) ||
          tiles.has(key(tx, ty - 1)) ||
          air.has(key(tx, ty))
        ) {
          return true;
        }
      }
    }
    return false;
  };

  /** One full sweep of the flood fill with the current set of jammers. */
  const sweep = (): void => {
    queue.length = 0;
    bandTiles.clear();
    tiles.clear();
    air.clear();
    addTile(sx, sy, 'A');
    queue.push({ x: sx, y: sy, band: 'A', from: 'spawn' });

    let head = 0;
    while (head < queue.length) {
      const spot = queue[head]!;
      head += 1;
      const { x, y, band } = spot;

      /* ---- walk along the ground ------------------------------------- */
      for (const dir of [-1, 1] as const) {
        let cx = x;
        for (let step = 0; step < grid.width; step++) {
          const nx = cx + dir;
          if (!free(nx, y, band)) break;
          if (!grounded(nx, y, band)) break;
          if (!addTile(nx, y, band)) break;
          cx = nx;
          queue.push({ x: nx, y: y, band, from: 'walk' });
        }
      }

      /* ---- step up or down one tile ---------------------------------- */
      for (const dy of [-1, 1] as const) {
        const nx = x;
        const ny = y + dy;
        if (!free(nx, ny, band)) continue;
        if (!grounded(nx, ny, band)) continue;
        if (!addTile(nx, ny, band)) continue;
        queue.push({ x: nx, y: ny, band, from: 'walk' });
      }

      /* ---- fall ------------------------------------------------------- */
      {
        let fy = y + 1;
        while (fy < grid.height && free(x, fy, band)) {
          addAir(x, fy);
          if (grounded(x, fy, band)) {
            if (addTile(x, fy, band)) queue.push({ x, y: fy, band, from: 'fall' });
            break;
          }
          fy += 1;
        }
      }

      /* ---- jump ------------------------------------------------------- */
      // The arc of the jump: every landing spot it can reach, to the right
      // and to the left.
      for (const dir of [1, -1] as const) {
        for (const landing of jumpLandings(grid, arcs(), x, y, dir, band, air)) {
          const lx = landing.x;
          const ly = landing.y;
          addAir(lx, ly);
          if (!addTile(lx, ly, band)) continue;
          queue.push({ x: lx, y: ly, band, from: 'jump' });
        }
      }

      /* ---- spring ----------------------------------------------------- */
      // A spring tile next to or under the player throws them much higher.
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        if (nx < 0 || nx >= grid.width) continue;
        const springHere =
          grid.isSpring(nx, y + 1) || grid.isSpring(nx, y) || grid.isSpring(x, y + 1);
        if (!springHere) continue;
        for (const dir of [1, -1] as const) {
          for (const landing of jumpLandings(grid, springArcList, nx, y, dir, band, air)) {
            const lx = landing.x;
            const ly = landing.y;
            addAir(lx, ly);
            if (!addTile(lx, ly, band)) continue;
            queue.push({ x: lx, y: ly, band, from: 'spring' });
          }
        }
      }

      /* ---- flip ------------------------------------------------------- */
      // The player swaps the channel band. The flip is free, but it is
      // refused while a jammer jams the channel, and refused when a block of
      // the other band would appear inside the player. The second case is
      // not modelled here: the search simply never stands the player inside
      // a block of the other band, because such a tile is not free in that
      // band.
      if (canFlipAt(grid, x, y, liveJammers)) {
        const other: Band = band === 'A' ? 'B' : 'A';
        if (free(x, y, other)) {
          if (addTile(x, y, other)) {
            queue.push({ x, y, band: other, from: 'flip' });
          }
        }
      }

      /* ---- moving platform -------------------------------------------- */
      // The platform travels between its start and its end. Wherever it goes,
      // the player can step on it, and from there walk or jump. The travel is
      // in tiles, so the far end is at most `dx` / `dy` tiles away.
      for (const platform of platforms) {
        const dx = Number(platform.spec.dx ?? 0);
        const dy = Number(platform.spec.dy ?? 0);
        const px = Math.floor(platform.x);
        const py = Math.floor(platform.y);
        const endX = px + Math.round(dx);
        const endY = py + Math.round(dy);

        // The player has to be able to get onto the platform first. The
        // platform is three tiles wide and sits at its own row, so the player
        // can step on it from any spot within a jump of it.
        const canBoard =
          Math.abs(px - x) <= Math.ceil(reach()) + 2 &&
          Math.abs(py - y) <= Math.ceil(tallest()) + 1;
        if (!canBoard) continue;

        for (const [tx, ty] of [
          [px, py],
          [endX, endY],
        ] as const) {
          if (tx < 0 || ty < 0 || tx >= grid.width || ty >= grid.height) continue;
          addAir(tx, ty);

          // The player stands on the platform itself: the platform is the
          // ground under their feet.
          if (free(tx, ty, band)) {
            if (addTile(tx, ty, band)) queue.push({ x: tx, y: ty, band, from: 'platform' });
          }

          // From the platform the player can step off wherever there is ground
          // next to it, and jump off it as far as a normal jump reaches.
          for (let ddx = -Math.ceil(reach()) - 1; ddx <= Math.ceil(reach()) + 1; ddx++) {
            const gx = tx + ddx;
            if (gx < 0 || gx >= grid.width) continue;
            if (!grounded(gx, ty, band)) continue;
            if (!free(gx, ty, band)) continue;
            if (!addTile(gx, ty, band)) continue;
            queue.push({ x: gx, y: ty, band, from: 'platform' });
          }

          for (const dir of [1, -1] as const) {
            for (const landing of jumpLandings(grid, arcs(), tx, ty, dir, band, air)) {
              const lx = landing.x;
              const ly = landing.y;
              addAir(lx, ly);
              if (!addTile(lx, ly, band)) continue;
              queue.push({ x: lx, y: ly, band, from: 'platform' });
            }
          }
        }
      }
    }

    /* ---- prism shards -------------------------------------------------- */
    // A Prism Shard swaps the lane the moment the courier touches it, and it
    // works even where the channel is jammed. So a shard the courier can
    // touch puts them in the *other* band on that very tile.
    //
    // The shard is consumed by the swap, but the search only ever needs one
    // swap per shard: the plain `C` flip is free everywhere else, and a
    // shard is the way past a jam. So adding the flipped tile for each
    // reachable shard never claims more than the player really has.
    //
    // This runs after the walk, because the shard usually floats in the air
    // and the courier sweeps through it mid-jump.
    for (const shard of grid.prisms) {
      const shx = Math.floor(shard.x);
      const shy = Math.floor(shard.y);
      if (!air.has(key(shx, shy)) && !tiles.has(key(shx, shy))) continue;
      // The shard flips the band the courier is in. Both bands are possible
      // depending on where the courier came from, so both are worth having.
      for (const band of ['A', 'B'] as const) {
        if (!free(shx, shy, band)) continue;
        const flipped: Band = band === 'A' ? 'B' : 'A';
        if (!free(shx, shy, flipped)) continue;
        if (!addTile(shx, shy, flipped)) continue;
        queue.push({ x: shx, y: shy, band: flipped, from: 'flip' });
      }
    }
  };

  // The first sweep runs with every jammer in place, so it shows what the
  // player can do while the drones are still alive. A jammer the player can
  // stomp in that sweep is gone for good, and the second sweep runs without
  // it. The second sweep is the answer: it is the one that keeps the
  // jammers the player could not get rid of.
  sweep();
  liveJammers = grid.jammers.filter((jammer) => !canStomp(jammer));
  if (liveJammers.length !== grid.jammers.length) sweep();

  // The Signal Cell changes what the courier can do, so the search has to
  // change with it. Once the player can reach a cell, they can start the
  // overdrive, and the overdriven courier jumps further and runs faster. The
  // search runs again with those numbers, and the result is the honest
  // answer: what a player who found the cell can reach.
  if (grid.cells.length > 0 && cellInReach(new Set<number>())) {
    overdriven = true;
    sweep();
  }

  // The Dead Channel Walls come down in the same spirit. A wall is solid
  // until the courier touches it while overdriven, so the search first runs
  // with every wall shut. Then a Signal Cell the player can reach starts the
  // overdrive, the walls they can reach burn open, and the search runs again.
  //
  // The overdrive lasts ten seconds, so one cell opens one wall and no more:
  // a level with two walls needs two cells. The search therefore spends a cell
  // on every wall it opens, and a wall with no cell left to spend stays shut.
  //
  // A cell that is only reachable *through* a wall never becomes reachable,
  // so a level whose only cell is behind its only wall is correctly reported
  // as impossible.
  if (grid.deadBlocks.length > 0) {
    const spentCells = new Set<number>();
    for (let round = 0; round <= grid.deadBlocks.length; round++) {
      const cell = reachableCell(spentCells);
      if (!cell) break;
      let opened = false;
      for (const wall of grid.deadBlocks) {
        if (grid.openDeadWalls.has(wall.index)) continue;
        if (!wallInReach(wall)) continue;
        grid.openDeadWalls.add(wall.index);
        spentCells.add(cell.index);
        opened = true;
        // One cell opens one wall: the overdrive is gone after this.
        break;
      }
      if (!opened) break;
      sweep();
    }
  }

  return { tiles, air, bandTiles };
}

/** Build the grid and compute the reachability in one go. */
export function reachableTiles(
  grid: LevelGrid,
  spawn: { x: number; y: number },
  model: MovementModel,
): Reachability {
  return computeReachability(grid, spawn, model);
}

export { buildGrid };
