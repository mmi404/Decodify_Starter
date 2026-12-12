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
 * A dive is a lunge, not a chase. The Tracker throws itself at the spot the
 * courier was standing in, and then gives up and drops back to the floor. It
 * does not follow the courier, so a courier who reads the tell and steps
 * aside is never hit, and a courier who keeps running is never hunted down.
 * There is always a way out.
 *
 * A crawling Tracker keeps its distance: it stops a short way short of the
 * courier and waits there, so stopping to deal with one is safe. It crawls to
 * the spot the courier stopped at, not after the courier, so it never trundles
 * down the level in front of them.
 *
 * The Tracker only reacts to a courier that is in shot, and it only *wakes
 * up* on a courier that stops. Far away it sits on the floor, and a moving
 * courier does not rouse it, so the courier always gets a chance to stop and
 * see what is coming before anything dives.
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

/**
 * How long a dive lasts, in milliseconds.
 *
 * A dive is a lunge, not a chase: the Tracker throws itself at the courier
 * once and then gives up. If it kept diving for as long as the courier kept
 * running there would be no way out — the courier would have to stop, which
 * is exactly what the Tracker wants them to do. With a lunge the courier can
 * simply run on, and the Tracker drops back to the floor.
 *
 * It is long enough to be a real threat and short enough to be dodged.
 */
export const TRACKER_DIVE_TIME = 900;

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
 * unavoidable. It is wide enough that a courier who stops a handful of tiles
 * short still wakes it, so the rule does not depend on stopping in the exact
 * right spot.
 */
export const TRACKER_SENSE_RADIUS = 160;

/**
 * How long the courier has to stand still before the Tracker wakes up.
 *
 * The courier does not stop instantly: when a key is released the courier
 * slides to a halt, and part way through that slide they are briefly moving
 * almost not at all. If a single frame of that counted as "stopped", the
 * Tracker would wake up on a courier who was only slowing down, and then
 * dive the moment they set off again — a hit the courier had no way to see
 * coming.
 *
 * So the courier has to be still for a moment. Half a second is long enough
 * to read the screen and long enough to be sure they meant to stop.
 */
export const TRACKER_WAKE_DELAY = 500;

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

  /**
   * True once the Tracker has seen the courier.
   *
   * The Tracker only wakes up when the courier is in shot *and* has stood
   * still for a moment. It cannot wake up on a moving courier, or on one who
   * is merely slowing down to a halt: the courier has to stop first, so a
   * dive is never something the courier cannot avoid. Once it has woken up it
   * stays awake, and then the run-and-dive rule applies.
   */
  private awake = false;

  /**
   * How long the courier has been standing still, in milliseconds.
   *
   * The Tracker only wakes up once this has reached
   * `TRACKER_WAKE_DELAY`. While the courier is moving it is reset to zero.
   */
  private stillFor = 0;

  /**
   * The column the courier was standing in when the Tracker woke up.
   *
   * A crawler looks for the place the courier stopped, not for the courier.
   * If it chased a moving courier it would trundle after them forever, unable
   * to catch up and dragging itself down the level in front of them. So it
   * crawls to the spot where it woke up, waits there, and the courier has to
   * come back to it.
   */
  private markedX = 0;

  /**
   * How long the current dive has been going, in milliseconds.
   *
   * A dive is a lunge: after `TRACKER_DIVE_TIME` the Tracker gives up and
   * drops back to the floor, so a courier who keeps running is never hunted
   * down. It resets whenever the Tracker is not diving.
   */
  private diveFor = 0;

  /**
   * The point the current dive is aimed at, in pixels.
   *
   * A dive is thrown at a *fixed* spot: where the courier was when the dive
   * started. If the Tracker chased the courier's live position it would fly
   * into them however they moved, and there would be nothing to do about it.
   * Aimed at a fixed spot it can be sidestepped, and the courier who reads
   * the tell and moves gets away with it.
   */
  private diveX = 0;

  /**
   * The height the current dive is aimed at, in pixels.
   *
   * The dive is aimed at a fixed point in both directions, so the whole
   * lunge can be dodged by stepping aside.
   */
  private diveY = 0;

  /** The mode the Tracker is in right now. */
  get current(): TrackerMode {
    return this.mode;
  }

  /** True once the Tracker has seen the courier. */
  get isAwake(): boolean {
    return this.awake;
  }

  /**
   * Work out the mode and the velocity.
   *
   * `courier` is the courier's position and velocity, `self` is the Tracker's
   * own position. `groundY` is the row of the floor the Tracker crawls on, in
   * pixels. `delta` is how long the frame lasted, in milliseconds.
   *
   * A diving Tracker flies at the courier. A crawling Tracker walks along
   * the floor towards the courier's column, slowly.
   */
  update(
    courier: { x: number; y: number; vx: number; vy: number },
    self: { x: number; y: number },
    groundY: number,
    delta = 16,
  ): { mode: TrackerMode; vx: number; vy: number } {
    // The Tracker follows the picture, so it only reacts to a courier that is
    // in shot. Far away it sits on the floor and waits, so the courier always
    // gets a chance to stop and see what is coming.
    const inShot = Math.abs(courier.x - self.x) <= TRACKER_SENSE_RADIUS;
    const still = courierIsStill(courier.vx, courier.vy);

    // It wakes up on a courier that has stood still for a moment in shot,
    // never on a moving one and never on one who is only slowing down.
    if (inShot && still) {
      this.stillFor += delta;
      if (this.stillFor >= TRACKER_WAKE_DELAY && !this.awake) {
        this.awake = true;
        // Remember where the courier stood, so the crawler has a spot to
        // crawl to rather than a moving target to chase.
        this.markedX = courier.x;
      }
    } else {
      this.stillFor = 0;
    }

    // A dive is a lunge: it lasts a short while and then gives up, so a
    // courier who keeps running is never hunted down. Once the lunge is over
    // the Tracker has to see the courier stop again before it dives.
    if (!this.awake || still) {
      this.diveFor = 0;
    } else {
      if (this.diveFor === 0) {
        // The dive starts here: it is aimed at the spot the courier is in
        // right now, and stays aimed at it.
        this.diveX = courier.x;
        this.diveY = courier.y;
      }
      if (this.diveFor < TRACKER_DIVE_TIME) this.diveFor += delta;
    }

    const diving = this.awake && !still && this.diveFor < TRACKER_DIVE_TIME;
    const mode: TrackerMode = diving ? 'dive' : 'crawl';
    this.mode = mode;

    if (!this.awake) {
      // Still asleep: hold position on the floor.
      const vy = Math.max(
        -TRACKER_DESCEND_SPEED,
        Math.min(TRACKER_DESCEND_SPEED, groundY - self.y),
      );
      return { mode, vx: 0, vy };
    }

    if (mode === 'dive') {
      // The dive is aimed at the spot the courier was in when it started, so
      // it can be sidestepped rather than flown into.
      const dx = this.diveX - self.x;
      // The Tracker aims a little above the courier, so a diving Tracker is
      // up at head height where the courier cannot land on it. Only a
      // crawling Tracker can be stomped.
      const dy = this.diveY - TRACKER_DIVE_HEIGHT - self.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 1) return { mode, vx: 0, vy: 0 };
      // The Tracker closes in but does not sit exactly on the courier: it
      // hovers a short distance away, so it reads as a drone on a hunt.
      const scale = Math.min(1, distance / TRACKER_DIVE_RADIUS) * TRACKER_DIVE_SPEED;
      return { mode, vx: (dx / distance) * scale, vy: (dy / distance) * scale };
    }

    // Crawling: walk along the floor towards the column where the courier
    // was standing still, but stop on the leash. A crawler that reaches the
    // courier's feet hurts them, so it halts just short and waits there,
    // low on the floor, to be stomped.
    //
    // It crawls to the *marked* column, the spot where it woke up, and not
    // to the courier's live column: a crawler that chased a moving courier
    // would never catch up, and would trundle down the level in front of
    // them like a rolling obstacle.
    const dx = this.markedX - self.x;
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
