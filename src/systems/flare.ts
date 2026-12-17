/**
 * The Signal Blackout: the Flare.
 *
 * The tower has no light. A Flare is a cartridge of emergency light: the
 * courier picks it up and it **burns** for a few seconds, throwing a warm
 * circle of light around them. While it burns the courier can see the level —
 * the tiles, the letters, the things that live in the dark.
 *
 * One rule: one Flare burns for a fixed while, and then it is gone. That is
 * the whole mechanic, and it is the same shape as every other "you can only
 * use it for a bit" power in the game (the Signal Cell's overdrive, the Echo
 * Cache's decoy).
 *
 * The rules live here, away from Phaser, so they can be unit tested in plain
 * Node and so the solvability check can reason about them.
 */

/** How long one Flare burns, in milliseconds. */
export const FLARE_MS = 6000;

/**
 * How far the Flare's light reaches, in pixels.
 *
 * The light has to be wide enough to read the level in: the courier can see
 * the ground they are standing on, the tile in front of them, and anything
 * standing right beside them. Six tiles is 192 pixels, which is a bit more
 * than half the screen width — the courier never has to guess what is next to
 * them.
 */
export const FLARE_RADIUS_PX = 192;

/**
 * The light fades out instead of snapping off.
 *
 * The last stretch is dim, but it is never *unreadable*: the light keeps its
 * full radius until it is over, only the brightness falls. That way a courier
 * who is counting the seconds never loses the level by accident.
 */
export const FLARE_FADE_MS = 1200;

/**
 * How much of its brightness a Flare keeps at the very start of its fade.
 *
 * The fade runs from this fraction down to zero, so the light is visibly dim
 * the moment the fade begins instead of one frame later.
 */
export const FADE_DIM = 0.9;

/**
 * How a Flare burns down.
 *
 * The Flare is a small state machine with exactly three states, and the
 * player can see which one it is in:
 *
 *  - `spent`  the Flare has been used up
 *  - `burning` the Flare is throwing light
 *  - `fading` the Flare is nearly out, the light is dimming
 *
 * The scene draws the light from this state, and the Umbra reads it to know
 * whether it can be seen.
 */
export type FlareState = 'spent' | 'burning' | 'fading';

/** How a Flare is doing right now. */
export interface FlareReading {
  /** Which state the Flare is in. */
  state: FlareState;
  /** How much light it is throwing, 0 (none) to 1 (full). */
  brightness: number;
  /** How long until it goes out, in milliseconds. */
  remaining: number;
}

/**
 * One burning Flare.
 *
 * The Flare is a countdown with two visible stages. It is deliberately dull:
 * it does not stack and it does not recharge. Every Flare the courier picks up
 * burns for its full time, and one picked up while another is still burning
 * tops the timer up to a full burn.
 */
export class Flare {
  /** How long the Flare has been burning, in milliseconds. */
  private elapsed = 0;

  /** True once the Flare has been lit. */
  private lit = false;

  /**
   * Light the Flare.
   *
   * Every Flare the courier picks up burns for its full time. One picked up
   * while another is still burning tops the timer up to a full burn, so a
   * pickup can only ever make the light last longer, never shorter.
   */
  ignite(): void {
    this.lit = true;
    this.elapsed = 0;
  }

  /** True once the Flare has been lit at all. */
  get isLit(): boolean {
    return this.lit;
  }

  /** True while the Flare is still throwing light. */
  get isBurning(): boolean {
    return this.lit && this.elapsed < FLARE_MS;
  }

  /** Put the Flare out. Used when a level starts. */
  reset(): void {
    this.elapsed = 0;
    this.lit = false;
  }

  /**
   * Let the Flare burn for a while.
   *
   * Returns the reading, so the scene can draw the light and the Umbra can
   * ask whether it is visible.
   */
  update(delta: number): FlareReading {
    const step = Number.isFinite(delta) ? Math.max(0, delta) : 0;
    if (this.lit) this.elapsed += step;
    return this.reading();
  }

  /** How the Flare is doing right now. */
  reading(): FlareReading {
    if (!this.lit) return { state: 'spent', brightness: 0, remaining: 0 };
    if (this.elapsed >= FLARE_MS) {
      return { state: 'spent', brightness: 0, remaining: 0 };
    }
    const remaining = FLARE_MS - this.elapsed;
    if (remaining <= FLARE_FADE_MS) {
      // The light dims over the last stretch, but it never shrinks: the
      // courier always sees exactly as far as they did a moment ago.
      //
      // The brightness is scaled down a touch so the fade is visible from the
      // very first frame of the fade: a Flare that is fading is never drawn
      // at full brightness, so the player can see it running out.
      const fade = remaining / FLARE_FADE_MS;
      return {
        state: 'fading',
        brightness: fade * FADE_DIM,
        remaining,
      };
    }
    return { state: 'burning', brightness: 1, remaining };
  }
}

/**
 * The courier's own light.
 *
 * The courier always carries a weak glow of their own — just enough to see
 * the ground they are standing on and the tile beside them. That is the
 * *readable light radius* the blackout promises: the level is never so dark
 * that the courier cannot tell where the floor is.
 *
 * The Flare is what widens it. Without a Flare the courier sees a short way
 * around; with one they see a long way.
 */
export const COURIER_GLOW_RADIUS_PX = 96;

/**
 * The courier's light, given the Flare.
 *
 * With a burning Flare the light is the Flare's radius. Without one it is the
 * courier's own small glow. The two never fight: the light is always at least
 * the courier's glow.
 */
export function lightRadius(flare: FlareReading | null): number {
  if (flare && flare.state !== 'spent') return FLARE_RADIUS_PX;
  return COURIER_GLOW_RADIUS_PX;
}

/**
 * Is a point lit by the courier's light?
 *
 * The Flare's brightness scales the *intensity*, not the radius: a fading
 * Flare still lights the whole radius, it just lights it dimly. That keeps
 * the level readable right to the last moment.
 */
export function isLit(
  lightX: number,
  lightY: number,
  x: number,
  y: number,
  radius: number,
): boolean {
  return Math.hypot(x - lightX, y - lightY) <= radius;
}

/**
 * The Flare's light radius, given the courier's position and the Flare.
 *
 * A convenience for the scene: the light always sits on the courier.
 */
export function lightAt(
  courierX: number,
  courierY: number,
  flare: FlareReading | null,
): { x: number; y: number; radius: number; brightness: number } {
  return {
    x: courierX,
    y: courierY,
    radius: lightRadius(flare),
    brightness: flare && flare.state !== 'spent' ? flare.brightness : 0.55,
  };
}
