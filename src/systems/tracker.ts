/**
 * The VHS Rewind: the Tracker.
 *
 * A Tracker is the head of a tape that follows the picture. It has one clear
 * rule, and it is the opposite of the Lag Drone:
 *
 *  - while the courier **moves**, the Tracker **dives** at them: it flies,
 *    fast, straight at wherever they are going
 *  - while the courier **stands still**, the Tracker **crawls**: it drops to
 *    the floor and trundles along it, slow, looking for the last place they
 *    stood
 *
 * So the way past it is to keep moving — and the danger is exactly the
 * moment you stop to line up a jump.
 *
 * The rules live here, away from Phaser, so they can be unit tested in plain
 * Node and so the solvability check can reason about them.
 */

/** How fast the Tracker dives, in pixels per second. */
export const TRACKER_DIVE_SPEED = 132;

/** How fast the Tracker crawls along the floor, in pixels per second. */
export const TRACKER_CRAWL_SPEED = 34;

/**
 * How still the courier has to be before the Tracker gives up and crawls.
 *
 * Below this speed the courier counts as standing still. It is a small number
 * because a courier who is barely drifting is already an easy target.
 */
export const TRACKER_STILL_SPEED = 14;

/**
 * How far the Tracker stays from the courier while it dives, in pixels.
 *
 * The Tracker hovers a short distance away instead of sitting exactly on the
 * courier, so it reads as a drone on a hunt rather than a collision.
 */
export const TRACKER_DIVE_RADIUS = 26;

/**
 * How close the Tracker has to be to the courier before it is "on top" of
 * them, in pixels. Used to play the catch sound and to warn Puku.
 */
export const TRACKER_CATCH_RADIUS = 30;

/**
 * Is the courier standing still?
 *
 * `vx` and `vy` are the courier's velocity in pixels per second.
 */
export function courierIsStill(vx: number, vy: number): boolean {
  if (!Number.isFinite(vx) || !Number.isFinite(vy)) return true;
  return Math.hypot(vx, vy) < TRACKER_STILL_SPEED;
}

/** What the Tracker is doing right now. */
export type TrackerMode = 'dive' | 'crawl';

/**
 * The Tracker's brain: which mode it is in, and where it wants to go.
 *
 * The brain is pure: the scene tells it what the courier is doing and where
 * the courier is, and it answers with a mode and a velocity.
 */
export class TrackerBrain {
  /** The mode the Tracker was in last frame, so the sound plays once. */
  private mode: TrackerMode = 'crawl';

  /** The mode the Tracker is in right now. */
  get current(): TrackerMode {
    return this.mode;
  }

  /**
   * Work out the mode and the velocity.
   *
   * `courier` is the courier's position and velocity, `self` is the Tracker's
   * own position. `groundY` is the row of the floor the Tracker crawls on, in
   * pixels.
   *
   * A diving Tracker flies at the courier. A crawling Tracker walks along
   * the floor towards the courier's column, slowly.
   */
  update(
    courier: { x: number; y: number; vx: number; vy: number },
    self: { x: number; y: number },
    groundY: number,
  ): { mode: TrackerMode; vx: number; vy: number } {
    const still = courierIsStill(courier.vx, courier.vy);
    const mode: TrackerMode = still ? 'crawl' : 'dive';
    this.mode = mode;

    if (mode === 'dive') {
      const dx = courier.x - self.x;
      const dy = courier.y - self.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 1) return { mode, vx: 0, vy: 0 };
      // The Tracker closes in but does not sit exactly on the courier: it
      // hovers a short distance away, so it reads as a drone on a hunt.
      const scale = Math.min(1, distance / TRACKER_DIVE_RADIUS) * TRACKER_DIVE_SPEED;
      return { mode, vx: (dx / distance) * scale, vy: (dy / distance) * scale };
    }

    // Crawling: walk along the floor towards the courier's column.
    const dx = courier.x - self.x;
    if (Math.abs(dx) < 2) return { mode, vx: 0, vy: 0 };
    const vx = Math.sign(dx) * TRACKER_CRAWL_SPEED;
    // Keep hugging the floor: drop onto it, but never sink through it.
    const vy = Math.max(-TRACKER_CRAWL_SPEED, Math.min(TRACKER_CRAWL_SPEED, groundY - self.y));
    return { mode, vx, vy };
  }
}
