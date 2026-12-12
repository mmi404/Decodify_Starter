/**
 * The VHS Rewind: the Tracker.
 *
 * A Tracker is the head of a tape that follows the picture. It has one clear
 * rule:
 *
 *  - while the courier **runs**, the Tracker **dives** at them: it flies,
 *    fast, straight at wherever they are going
 *  - while the courier **stops**, the Tracker **crawls**: it drops to the
 *    floor and trundles along it, slow, looking for the last place they
 *    stood
 *
 * So the way to deal with one is to **stop and stomp it**: a crawling Tracker
 * is low and slow, and only a crawling Tracker can be stomped. A diving one
 * is up at head height, where the courier cannot land on it.
 *
 * A crawling Tracker keeps its distance: it stops a short way short of the
 * courier and waits there, so stopping to deal with one is safe.
 *
 * The Tracker only reacts to a courier that is in shot. Far away it sits on
 * the floor, so the courier always gets a chance to stop and see it coming.
 *
 * Only the courier's *horizontal* speed matters. Jumping straight up is not
 * running, so the Tracker keeps crawling while the courier is in the air —
 * which is exactly the window the courier needs to land on it.
 *
 * The rules live here, away from Phaser, so they can be unit tested in plain
 * Node and so the solvability check can reason about them.
 */

/** How fast the Tracker dives, in pixels per second. */
export const TRACKER_DIVE_SPEED = 132;

/** How fast the Tracker crawls along the floor, in pixels per second. */
export const TRACKER_CRAWL_SPEED = 34;

/**
 * How fast the Tracker drops onto the floor when it starts crawling.
 *
 * It comes down quickly so that stopping really does bring it low, and the
 * courier can read the change at once.
 */
export const TRACKER_DESCEND_SPEED = 120;

/**
 * How still the courier has to be before the Tracker gives up and crawls.
 *
 * Below this horizontal speed the courier counts as standing still. It is a
 * small number because a courier who is barely drifting is already an easy
 * target.
 */
export const TRACKER_STILL_SPEED = 14;

/**
 * How far the Tracker stays from the courier while it dives, in pixels.
 *
 * The Tracker hovers a short distance away instead of sitting exactly on the
 * courier, so it reads as a drone on a hunt rather than a collision.
 *
 * It is also the Tracker's safety margin: the Tracker's body is wide and
 * hangs to one side of its sprite, so the Tracker has to keep well clear or
 * its body would touch the courier and hurt them.
 */
export const TRACKER_DIVE_RADIUS = 56;

/**
 * How close the Tracker has to be to the courier before it is "on top" of
 * them, in pixels. Used to play the catch sound and to warn Puku.
 */
export const TRACKER_CATCH_RADIUS = 30;

/**
 * How far above the courier a diving Tracker aims, in pixels.
 *
 * It puts the Tracker at head height, where the courier cannot land on it.
 * A crawling Tracker is on the floor instead, and can be stomped.
 */
export const TRACKER_DIVE_HEIGHT = 18;

/**
 * How close a crawling Tracker stops to the courier, in pixels.
 *
 * The crawler has a leash, but a short one: it comes right up to the
 * courier's feet and waits there, low on the floor, ready to be jumped on.
 *
 * A crawling Tracker cannot hurt the courier, so walking into it costs
 * nothing. That is what makes the leash safe, and what makes the stomp
 * possible: the courier stands still, the crawler arrives, and a straight
 * jump puts them on top of it.
 */
export const TRACKER_CRAWL_LEASH = 8;

/**
 * How far away the Tracker can see the courier, in pixels.
 *
 * The Tracker is the head of a tape: it follows the picture, so it only
 * reacts to a courier that is in shot. Beyond this distance it sits still on
 * the floor.
 *
 * The radius is short on purpose — a few tiles. The courier has to see the
 * Tracker coming and stop before it wakes up, otherwise a dive would be
 * unavoidable.
 */
export const TRACKER_SENSE_RADIUS = 110;

/**
 * Is the courier standing still?
 *
 * `vx` and `vy` are the courier's velocity in pixels per second. Only the
 * horizontal speed counts: jumping straight up is not running, so the Tracker
 * keeps crawling while the courier is in the air.
 */
export function courierIsStill(vx: number, vy: number): boolean {
  if (!Number.isFinite(vx) || !Number.isFinite(vy)) return true;
  return Math.abs(vx) < TRACKER_STILL_SPEED;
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
    // The Tracker follows the picture, so it only reacts to a courier that is
    // in shot. Far away it sits on the floor and waits, so the courier always
    // gets a chance to stop and see what is coming.
    const inShot = Math.abs(courier.x - self.x) <= TRACKER_SENSE_RADIUS;
    const still = courierIsStill(courier.vx, courier.vy);
    const mode: TrackerMode = still || !inShot ? 'crawl' : 'dive';
    this.mode = mode;

    if (!inShot) {
      // Out of shot: hold position on the floor.
      const vy = Math.max(
        -TRACKER_DESCEND_SPEED,
        Math.min(TRACKER_DESCEND_SPEED, groundY - self.y),
      );
      return { mode, vx: 0, vy };
    }

    if (mode === 'dive') {
      const dx = courier.x - self.x;
      // The Tracker aims a little above the courier, so a diving Tracker is
      // up at head height where the courier cannot land on it. Only a
      // crawling Tracker can be stomped.
      const dy = courier.y - TRACKER_DIVE_HEIGHT - self.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 1) return { mode, vx: 0, vy: 0 };
      // The Tracker closes in but does not sit exactly on the courier: it
      // hovers a short distance away, so it reads as a drone on a hunt.
      const scale = Math.min(1, distance / TRACKER_DIVE_RADIUS) * TRACKER_DIVE_SPEED;
      return { mode, vx: (dx / distance) * scale, vy: (dy / distance) * scale };
    }

    // Crawling: walk along the floor towards the courier's column, but stop
    // on the leash. A crawler that reaches the courier's feet hurts them, so
    // it halts just short and waits there, low on the floor, to be stomped.
    const dx = courier.x - self.x;
    const vx =
      Math.abs(dx) <= TRACKER_CRAWL_LEASH
        ? 0
        : Math.sign(dx) * TRACKER_CRAWL_SPEED;
    // Keep hugging the floor: drop onto it quickly, but never sink through it.
    const vy = Math.max(
      -TRACKER_DESCEND_SPEED,
      Math.min(TRACKER_DESCEND_SPEED, groundY - self.y),
    );
    return { mode, vx, vy };
  }
}
