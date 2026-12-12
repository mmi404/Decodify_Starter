/**
 * The Signal Blackout: the Umbra.
 *
 * An Umbra is a thing that only exists in the dark. While the courier's light
 * is off it is *invisible* — and harmless, because a thing you cannot see
 * cannot hit you. While the light is on it is *visible* — and dangerous.
 *
 * One rule: **the light decides.** A lit Umbra can be seen and can hurt the
 * courier. An unlit one can be neither seen nor touched.
 *
 * That rule is fair because the courier chooses when the light is on. A flare
 * is a resource: light the room, see what is in it, deal with it, and let the
 * flare die again. The Umbra never hunts the courier while they are in the
 * dark — it waits, because it *is* the dark.
 *
 * The rules live here, away from Phaser, so they can be unit tested in plain
 * Node and so the solvability check can reason about them.
 */

import { COURIER_GLOW_RADIUS_PX, lightRadius, type FlareReading } from './flare';

/**
 * How an Umbra is doing right now.
 *
 * - `hidden`  it is in the dark: invisible and harmless
 * - `lit`     the courier's light is on it: visible and dangerous
 */
export type UmbraVisibility = 'hidden' | 'lit';

/**
 * The Umbra's brain.
 *
 * The brain is pure: the scene tells it where the courier and the light are,
 * and it answers with a visibility and a movement.
 */
export class UmbraBrain {
  /** The visibility the Umbra had last frame. */
  private visibility: UmbraVisibility = 'hidden';

  /** How the Umbra is doing right now. */
  get current(): UmbraVisibility {
    return this.visibility;
  }

  /**
   * True when the Umbra can be seen and can hurt the courier.
   *
   * The scene reads this to decide whether to draw the Umbra and whether to
   * let it kill.
   */
  get isDangerous(): boolean {
    return this.visibility === 'lit';
  }

  /**
   * Work out whether the Umbra is lit, and where it wants to go.
   *
   * `courier` is the courier's position. `flare` is the reading of the
   * courier's Flare, or null when they are carrying none.
   *
   * The Umbra is lit when it is inside the courier's light. The courier's own
   * small glow counts: an Umbra right beside them is always visible, which
   * means it can never be an unfair hit — it was on screen when it hit them.
   *
   * A lit Umbra crawls towards the courier, slowly. It does not teleport and
   * it does not charge: the courier can outrun it, and when the flare dies it
   * stops dead.
   */
  update(
    courier: { x: number; y: number },
    self: { x: number; y: number },
    flare: FlareReading | null,
  ): { visibility: UmbraVisibility; vx: number } {
    const radius = lightRadius(flare);
    const distance = Math.abs(courier.x - self.x);
    // Only the courier's own glow is narrow enough to matter here; a lit
    // courier's light is wide, so an Umbra near them is lit.
    const litRange = flare && flare.state !== 'spent' ? radius : COURIER_GLOW_RADIUS_PX;
    const lit = distance <= litRange;

    this.visibility = lit ? 'lit' : 'hidden';

    if (!lit) {
      // In the dark the Umbra does not move at all. It waits. This is what
      // makes it fair: the courier decides when the meeting happens.
      return { visibility: this.visibility, vx: 0 };
    }

    // Lit: crawl towards the courier. It is slow, so the courier can always
    // step away from it or stomp it.
    const dx = courier.x - self.x;
    const vx = Math.abs(dx) < 1 ? 0 : Math.sign(dx) * UMBRA_CRAWL_SPEED;
    return { visibility: this.visibility, vx };
  }
}

/** How fast a lit Umbra crawls towards the courier, in pixels per second. */
export const UMBRA_CRAWL_SPEED = 26;

/**
 * True when the Umbra can be stomped.
 *
 * A lit Umbra can be stomped like any other enemy: the courier jumps and comes
 * down on it. An unlit Umbra cannot be stomped either — it is not there, as
 * far as the courier is concerned.
 */
export function umbraCanBeStomped(visibility: UmbraVisibility): boolean {
  return visibility === 'lit';
}

/**
 * How visible the Umbra should be drawn.
 *
 * The scene fades an Umbra in as the light reaches it, so the player can see
 * it *arrive* rather than pop into existence. It never fades in past full
 * opacity: a lit Umbra is always fully drawn.
 */
export function umbraAlpha(visibility: UmbraVisibility): number {
  return visibility === 'lit' ? 1 : 0;
}
