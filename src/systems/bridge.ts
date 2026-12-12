import type { Band } from '@/types';

/**
 * The VHS Rewind: the Signal Bridge.
 *
 * A bridge of tape that is only there on one colour. In one lane it is solid
 * floor; in the other lane it is a strip of nothing. The bridge **retunes**
 * to the courier's lane the moment they stand on it, so it stays solid under
 * their feet: a bridge you set by crossing it.
 *
 * Two rules make it fair:
 *
 *  1. it only ever retunes to the lane the courier is *already* in, so it
 *     never appears inside them
 *  2. the retune is instant and audible, so the courier can see the bridge
 *     they just set
 *
 * The rules live here, away from Phaser, so they can be unit tested in plain
 * Node and so the solvability check can reason about them.
 */

/** The lane a bridge starts on. */
export type BridgeBand = Band;

/**
 * One bridge.
 *
 * A bridge knows its own lane: the lane it is solid in. It retunes to the
 * courier's lane when they cross it.
 */
export class SignalBridge {
  /** The lane the bridge is currently solid in. */
  private band: BridgeBand;

  /** How many times the bridge has retuned. Used by the scene for the sound. */
  private retunes = 0;

  constructor(band: BridgeBand = 'A') {
    this.band = band === 'B' ? 'B' : 'A';
  }

  /** The lane the bridge is solid in right now. */
  get current(): BridgeBand {
    return this.band;
  }

  /** How many times the bridge has retuned. */
  get retuneCount(): number {
    return this.retunes;
  }

  /**
   * Retune the bridge to the courier's lane.
   *
   * Returns true when the bridge actually changed, so the scene plays the
   * sound once per change.
   */
  retuneTo(band: BridgeBand): boolean {
    const next: BridgeBand = band === 'B' ? 'B' : 'A';
    if (next === this.band) return false;
    this.band = next;
    this.retunes += 1;
    return true;
  }

  /** True when the bridge is solid in the given lane. */
  solidIn(band: Band): boolean {
    return this.band === band;
  }

  /** Forget the retunes. Used when a level starts. */
  reset(band: BridgeBand = 'A'): void {
    this.band = band === 'B' ? 'B' : 'A';
    this.retunes = 0;
  }
}

/**
 * The pixel rect of a bridge that covers `w` by `h` tiles.
 *
 * The bridge's `w` and `h` are TILES, the way every other block in the game
 * counts its own tiles. This helper is the one place that turns them into
 * pixels, so the loader, the entity and the tests cannot disagree.
 */
export function bridgeRect(
  left: number,
  top: number,
  w: number,
  h: number,
  tileSize: number,
): { x: number; y: number; w: number; h: number } {
  return { x: left, y: top, w: w * tileSize, h: h * tileSize };
}

/**
 * True when the courier is really standing on the bridge.
 *
 * The courier's feet have to be on the bridge's top edge *and* the bridge has
 * to be solid in the courier's lane. The second half matters: a bridge in the
 * wrong lane is a hole, and a courier falling through it passes the edge on
 * the way down. Without the lane test, that falling courier would retune the
 * hole into a floor and be saved by the very thing that was meant to drop
 * them.
 */
export function courierStandsOnSolidBridge(
  bridge: { x: number; y: number; w: number; h: number },
  body: { x: number; y: number; w: number; h: number },
  band: Band,
  solidIn: (band: Band) => boolean,
): boolean {
  if (!solidIn(band)) return false;
  return courierStandsOn(bridge, body);
}

/**
 * True when the courier's body overlaps the bridge.
 *
 * The bridge is a slab in pixels, and the courier's body is a rectangle. The
 * check is a plain rectangle overlap.
 */
export function bridgeOverlaps(
  bridge: { x: number; y: number; w: number; h: number },
  body: { x: number; y: number; w: number; h: number },
): boolean {
  return (
    body.x < bridge.x + bridge.w &&
    body.x + body.w > bridge.x &&
    body.y < bridge.y + bridge.h &&
    body.y + body.h > bridge.y
  );
}

/**
 * True when the courier is *on top of* the bridge rather than beside it.
 *
 * A bridge that retunes when the courier brushes past its side would be
 * surprising, so the retune only happens when the courier is standing on it:
 * their feet are at the top of the slab.
 */
export function courierStandsOn(
  bridge: { x: number; y: number; w: number; h: number },
  body: { x: number; y: number; w: number; h: number },
): boolean {
  const feet = body.y + body.h;
  // The feet are on the bridge's top edge.
  if (feet < bridge.y - 4 || feet > bridge.y + 8) return false;
  return body.x < bridge.x + bridge.w && body.x + body.w > bridge.x;
}
