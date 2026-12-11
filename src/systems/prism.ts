import type { Band } from '../types';

/**
 * The Prism Shard: the Neon Dusk Strip pickup.
 *
 * A shard is a **jam-proof lane flip**. Picking one up swaps the active
 * colour band immediately, and it works even inside a Null Wall's jam radius,
 * where the `C` key is dead.
 *
 * The rules live here, away from Phaser, so they can be unit tested in plain
 * Node and so the solvability check can reason about them.
 */

/** The result of using a Prism Shard. */
export type PrismResult =
  | { ok: true; band: Band }
  | { ok: false; reason: 'blocked' };

/**
 * Use a shard to flip the lane.
 *
 * The shard is *jam-proof*: a jammer or a Null Wall cannot stop it. The one
 * thing that can stop it is the courier's own body: if a block of the other
 * band would appear inside the player, the shard refuses rather than crushing
 * them, and it is not spent.
 */
export function prismFlip(
  current: Band,
  player: { x: number; y: number; w: number; h: number },
  blocks: readonly { band: Band; rect: { x: number; y: number; w: number; h: number } }[],
): PrismResult {
  const next: Band = current === 'A' ? 'B' : 'A';
  for (const block of blocks) {
    if (block.band !== next) continue;
    if (rectsOverlap(player, block.rect)) return { ok: false, reason: 'blocked' };
  }
  return { ok: true, band: next };
}

/** Strict overlap: rectangles that only touch along an edge do not overlap. */
function rectsOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}
