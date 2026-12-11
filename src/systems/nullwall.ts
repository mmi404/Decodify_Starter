/**
 * The Null Wall: the Neon Dusk Strip blocker.
 *
 * A Null Wall is a slab of dead signal that is solid in **both** bands, and it
 * **jams the lane flip** around it. While the courier is inside the jam
 * radius, the `C` key does nothing at all.
 *
 * That is what makes the Prism Shard valuable: the shard's flip is jam-proof,
 * so it is the only way to change lanes once you are inside a Null Wall's
 * radius.
 *
 * The rules live here, away from Phaser, so they can be unit tested in plain
 * Node and so the solvability check can reason about them.
 */

/** The radius of a Null Wall's jam, in pixels. Four tiles. */
export const NULL_JAM_RADIUS_PX = 128;

/** How far a Null Wall jams, in tiles. */
export const NULL_JAM_RADIUS_TILES = NULL_JAM_RADIUS_PX / 32;

/**
 * How strongly a Null Wall jams the lane flip: 1 right next to it, falling
 * linearly to 0 at the edge of the radius. Clamped to 0..1.
 */
export function nullJamStrength(distPx: number, radiusPx = NULL_JAM_RADIUS_PX): number {
  if (!(radiusPx > 0)) return 0;
  return Math.min(1, Math.max(0, 1 - Math.max(0, distPx) / radiusPx));
}

/**
 * True when a Null Wall at `(wallX, wallY)` jams the lane at `(x, y)`.
 *
 * The distance is measured from the *nearest edge* of the wall, so a courier
 * standing right beside the wall is jammed, and one far away is not.
 */
export function nullWallJams(
  wall: { x: number; y: number; w: number; h: number },
  x: number,
  y: number,
  radiusPx = NULL_JAM_RADIUS_PX,
): boolean {
  const nearestX = Math.max(wall.x, Math.min(x, wall.x + wall.w));
  const nearestY = Math.max(wall.y, Math.min(y, wall.y + wall.h));
  const dist = Math.hypot(x - nearestX, y - nearestY);
  return dist < radiusPx;
}
