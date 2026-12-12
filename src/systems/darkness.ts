import { COURIER_GLOW_RADIUS_PX, FLARE_RADIUS_PX, type FlareReading } from '@/systems/flare';

/**
 * The Signal Blackout: the darkness.
 *
 * The tower has no power, so the world outside the courier's light is dark.
 * The rules live here, away from Phaser, so they can be unit tested in plain
 * Node and so the scene can stay a thin drawing layer.
 *
 * The darkness is drawn as one big sprite centred on the courier: the middle
 * of the sprite is transparent (the hole of light) and the outside of it is
 * black. A second sprite sits on top of that one and dims the light as the
 * Flare fades, so the light can fade without the hole of light shrinking.
 *
 * Two numbers matter:
 *
 *  - `DARKNESS_ALPHA` how dark the world is outside the light. It is not
 *    pitch black: platforms and pit edges have to stay faintly readable, or
 *    the courier is walking blind and the level is not fair.
 *  - `OWN_GLOW_LIGHT` how bright the courier's own little glow is. The
 *    courier always carries a light, so the ground they stand on is never
 *    lost.
 */

/** How dark the world is outside the courier's light, 0 (clear) to 1 (black). */
export const DARKNESS_ALPHA = 0.78;

/**
 * How much of the light's radius is a clear core.
 *
 * The hole of light is not a hard circle: it is clear out to this fraction of
 * the radius and then feathers away to full darkness at the radius itself.
 */
export const LIGHT_CORE = 0.8;

/**
 * How bright the courier's own glow is.
 *
 * Without a Flare the courier only carries a small, dim light of their own,
 * so the world around them is readable but not bright.
 */
export const OWN_GLOW_LIGHT = 0.72;

/**
 * How far the darkness reaches from the courier, in pixels.
 *
 * The sprite has to cover the whole screen wherever the courier stands, and
 * the sprite is centred on the courier. At the start and the end of a level
 * the camera is clamped to the edge of the world, so the courier can be about
 * 420px away from the middle of the screen; the furthest corner of the screen
 * is another `sqrt(480^2 + 270^2)`, about 551px, away from there. A thousand
 * pixels is comfortably more than the 970 the worst case needs.
 */
export const COVER_RADIUS_PX = 1000;

/** How the light is doing right now. */
export interface DarknessReading {
  /** The radius of the hole of light, in pixels. */
  radius: number;
  /** How bright the light inside the hole is, 0 to 1. */
  light: number;
  /** How dark the world is outside the hole, 0 to 1. */
  darkness: number;
}

/**
 * How the darkness reads, given the Flare.
 *
 * The radius is the Flare's own light radius, so the hole of light is exactly
 * as wide as the light the courier is carrying: their small glow, or the wide
 * pool of a burning Flare.
 *
 * The brightness is separate from the radius. A fading Flare dims but does not
 * shrink, so the courier always sees exactly as far as they did a moment ago.
 */
export function darknessReading(flare: FlareReading | null): DarknessReading {
  const radius = flare && flare.state !== 'spent' ? FLARE_RADIUS_PX : COURIER_GLOW_RADIUS_PX;
  if (!flare || flare.state === 'spent') {
    // The courier's own glow: dim, but always there.
    return { radius, light: OWN_GLOW_LIGHT, darkness: DARKNESS_ALPHA };
  }
  if (flare.state === 'fading') {
    // A dying Flare dims the light without pulling it in.
    return { radius, light: flare.brightness, darkness: DARKNESS_ALPHA };
  }
  return { radius, light: 1, darkness: DARKNESS_ALPHA };
}

/**
 * How dark the hole of light itself is.
 *
 * The light dims the darkness inside the hole, so the hole is not a hole cut
 * in a black sheet but a lit pool: the courier can see the ground they are
 * standing on, and the Flare lights it properly.
 */
export function holeDimming(reading: DarknessReading): number {
  return (1 - reading.light) * reading.darkness;
}
