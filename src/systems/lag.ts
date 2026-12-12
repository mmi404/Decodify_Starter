/**
 * The Chromatic Lag: the trail, the echo and the drone that follows it.
 *
 * The theme of channel 3 is "the picture arrives late". These are the rules
 * behind that idea, with no Phaser in sight, so they can be unit tested in
 * plain Node and so the solvability check can reason about them.
 *
 * Three pieces:
 *
 *  - a **trail**: a short history of where the courier has been
 *  - the **Echo Cache**: a pickup that drops a decoy of the courier into the
 *    world, so the drone has something else to chase
 *  - the **Lag Drone**: an enemy that flies to where the courier *was*, not
 *    where the courier is
 *
 * The three read as one sentence: *the drone always goes to where you were a
 * moment ago — drop an echo and it goes to the echo instead.*
 */

/**
 * How far back the drone looks, in ms.
 *
 * The lag is the whole point, so it has to be long enough that the drone is
 * visibly behind the player and short enough that it still arrives.
 */
export const LAG_MS = 600;

/** How long an echo lives, in ms. */
export const ECHO_LIFE_MS = 5_000;

/** How long the echo takes to fade in, in ms. */
export const ECHO_FADE_MS = 180;

/** A point in pixels. */
export interface LagPoint {
  x: number;
  y: number;
}

/** One moment of the courier's history. */
interface TrailEntry extends LagPoint {
  /** The clock, in ms. */
  at: number;
}

/**
 * The courier's recent history.
 *
 * The trail keeps at most `LAG_MS` of history, so asking "where were you a
 * moment ago" always has an answer, even at the very start of a level (then
 * the answer is the spawn point itself).
 */
export class LagTrail {
  private entries: TrailEntry[] = [];

  /** The point the trail falls back to when it has no history yet. */
  private origin: LagPoint = { x: 0, y: 0 };

  /**
   * Remember a point on the trail.
   *
   * The trail keeps a little more than `LAG_MS` of history, so there is
   * always a point that is *at least* `LAG_MS` old to answer with. Only the
   * points older than the lag are dropped, and one of them is kept as the
   * fallback.
   */
  push(x: number, y: number, now: number): void {
    const last = this.entries[this.entries.length - 1];
    // Only keep distinct points: a courier standing still does not fill the
    // trail with copies of the same spot.
    if (last && last.x === x && last.y === y) {
      // The courier has not moved, but the clock has: the point ages.
      last.at = now;
      return;
    }
    this.entries.push({ x, y, at: now });
    const cutoff = now - LAG_MS;
    // Keep one point older than the lag, so `lagged` always has an answer.
    while (this.entries.length > 2 && this.entries[1]!.at <= cutoff) {
      this.entries.shift();
    }
  }

  /** Forget everything. Used when a level starts. */
  reset(x = 0, y = 0): void {
    this.entries = [];
    this.origin = { x, y };
  }

  /**
   * Where the courier was `LAG_MS` ago.
   *
   * When the trail is shorter than the lag — at the start of a level, or
   * after a respawn — the oldest known point is the answer. That is always
   * the spawn point, so the drone has somewhere sensible to start from.
   */
  lagged(now: number): LagPoint {
    const cutoff = now - LAG_MS;
    // Scan from the newest end: the answer is the *most recent* point that is
    // already at least `LAG_MS` old. Scanning forwards would answer with the
    // oldest point instead, which is further behind than the lag.
    for (let i = this.entries.length - 1; i >= 0; i--) {
      const entry = this.entries[i]!;
      if (entry.at <= cutoff) return { x: entry.x, y: entry.y };
    }
    // Nothing is old enough yet: use the oldest point we have.
    const oldest = this.entries[0];
    if (!oldest) return { x: this.origin.x, y: this.origin.y };
    return { x: oldest.x, y: oldest.y };
  }

  /** The newest point on the trail. */
  latest(): LagPoint {
    const last = this.entries[this.entries.length - 1];
    if (!last) return { x: this.origin.x, y: this.origin.y };
    return { x: last.x, y: last.y };
  }
}

/** An echo: a decoy of the courier that the drone can chase. */
export interface Echo extends LagPoint {
  /** The clock the echo was dropped at, in ms. */
  bornAt: number;
}

/**
 * The echoes of one level.
 *
 * The Echo Cache drops one of these; the drone prefers it over the courier.
 * The echo fades out on its own, so a stale echo cannot lure the drone away
 * forever.
 */
export class EchoField {
  private echoes: Echo[] = [];

  /** Drop an echo at a point. */
  drop(x: number, y: number, now: number): Echo {
    const echo: Echo = { x, y, bornAt: now };
    this.echoes.push(echo);
    return echo;
  }

  /** Forget every echo. Used when a level starts. */
  reset(): void {
    this.echoes = [];
  }

  /**
   * The echo the drone should chase, if there is a live one.
   *
   * The oldest live echo wins: the courier dropped it first, so it is the
   * decoy they have been building. When it expires the next one takes over.
   */
  target(now: number): Echo | null {
    this.echoes = this.echoes.filter((echo) => now - echo.bornAt < ECHO_LIFE_MS);
    return this.echoes[0] ?? null;
  }

  /** Every echo still alive, in the order they were dropped. */
  live(now: number): Echo[] {
    this.echoes = this.echoes.filter((echo) => now - echo.bornAt < ECHO_LIFE_MS);
    return [...this.echoes];
  }

  /** How many echoes are alive. */
  count(now: number): number {
    return this.live(now).length;
  }
}

/**
 * The Lag Drone's brain: where it is going, and how fast.
 *
 * The drone flies towards a target and never quite catches up, because the
 * target keeps being in the past. It is a plain enemy otherwise: it is
 * stompable, it hurts when you touch it from the side.
 */
export class LagBrain {
  /** How fast the drone flies, in pixels per second. */
  readonly speed: number;

  /** The point the drone was heading for last time. */
  private target: LagPoint | null = null;

  constructor(speed = 78) {
    this.speed = speed;
  }

  /**
   * The point the drone should head for right now.
   *
   * A live echo wins over the lagged courier position: that is the whole
   * point of the Echo Cache.
   */
  choose(lagged: LagPoint, echo: Echo | null): LagPoint {
    return echo ? { x: echo.x, y: echo.y } : { x: lagged.x, y: lagged.y };
  }

  /**
   * The velocity the drone should have, towards its target.
   *
   * The drone keeps a little distance: it hovers near the target instead of
   * sitting exactly on it, so it reads as a drone rather than a dot.
   */
  velocity(target: LagPoint, current: LagPoint): { x: number; y: number } {
    const dx = target.x - current.x;
    const dy = target.y - current.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 1) return { x: 0, y: 0 };
    const scale = Math.min(1, distance / 40) * this.speed;
    return { x: (dx / distance) * scale, y: (dy / distance) * scale };
  }

  /** The last chosen target, for tests and for the HUD. */
  get currentTarget(): LagPoint | null {
    return this.target ? { ...this.target } : null;
  }

  /** Remember the chosen target. */
  setTarget(point: LagPoint | null): void {
    this.target = point ? { ...point } : null;
  }
}

/**
 * How far the drone is from its target, in pixels.
 *
 * The drone has "arrived" when it is this close. Used to decide whether the
 * drone is hunting the echo or the courier.
 */
export const LAG_CATCH_RADIUS = 26;
