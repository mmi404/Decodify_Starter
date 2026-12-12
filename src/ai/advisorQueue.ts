/**
 * Queue, priority and timing rules for the Puku advisor popup.
 *
 * Pure logic: no Phaser, no `@/` imports, so it runs in plain Node and is
 * unit tested. The HUD popup (`src/ui/AdvisorPopup.ts`) only *renders* what
 * this module decides.
 *
 * The rules in one paragraph: Puku talks to the courier in a bubble, one
 * bubble at a time. A new line waits in a queue; a line that is more
 * important than the one on screen may cut in and replace it; a line that is
 * less important waits its turn. A bubble needs a minimum time on screen
 * before it may be dismissed, so no line flashes past unread.
 */

/** How important a line is. Higher wins. */
export enum LinePriority {
  /** Background chatter: intros, sign-offs, small talk. */
  Minor = 0,
  /** Reactions to the run: a death, a gate opening. */
  Normal = 1,
  /** Things the player needs right now: a warning, a tip, a hint. */
  Important = 2,
  /** The player is about to fail something: a Cipher Whisper. */
  Critical = 3,
}

export interface AdvisorLine {
  /** The line to show. */
  text: string;
  /** How important it is. */
  priority: LinePriority;
  /** Where the line came from. */
  source: 'live' | 'tape';
  /** Which face Puku pulls. */
  mood: AdvisorMood;
}

/** The three faces Puku can pull. */
export type AdvisorMood = 'happy' | 'worried' | 'excited';

export interface AdvisorQueueOptions {
  /**
   * Minimum time a line stays on screen once it is fully typed, in ms.
   * A line is never dismissed before this, whatever arrives.
   */
  minReadMs: number;
  /** Maximum time a line stays on screen, in ms. */
  maxReadMs: number;
  /** Minimum gap between two lines, in ms, measured from show to show. */
  gapMs: number;
  /**
   * How long a queued line waits before it may still be shown, in ms.
   * Older than that it is dropped: stale advice is worse than no advice.
   */
  maxQueueAgeMs: number;
}

export const DEFAULT_QUEUE_OPTIONS: AdvisorQueueOptions = {
  minReadMs: 2600,
  maxReadMs: 9000,
  gapMs: 700,
  maxQueueAgeMs: 12000,
};

/**
 * Decides *what* the popup should show right now.
 *
 * The queue never holds more than one visible bubble; a second one waits.
 * `push` returns the line that should be on screen after the call, or null
 * when the line only joins the queue.
 */
export class AdvisorQueue {
  private options: AdvisorQueueOptions;
  /** Lines waiting for their turn, oldest first. */
  private waiting: { line: AdvisorLine; queuedAt: number }[] = [];
  /** The line on screen, if any. */
  private current: AdvisorLine | undefined;
  /** When the current line became visible. */
  private shownAt = 0;
  /** When the current line finished typing (set by the view). */
  private typedAt = 0;
  /** When the next line may be shown (gap after the previous one). */
  private nextAllowedAt = 0;
  private clock: () => number;

  constructor(
    now: () => number = () => Date.now(),
    options: AdvisorQueueOptions = DEFAULT_QUEUE_OPTIONS,
  ) {
    this.clock = now;
    this.options = options;
  }

  /**
   * The timings this queue runs on.
   *
   * A copy, so a caller cannot change the queue by holding on to it.
   */
  get timings(): AdvisorQueueOptions {
    return { ...this.options };
  }

  /**
   * Changes the timings.
   *
   * A test that wants to tell a *click* apart from the popup's own
   * self-dismissal needs to keep the self-dismissal out of the way, so it can
   * stretch `minReadMs` for the length of the test.
   */
  setTimings(timings: Partial<AdvisorQueueOptions>): void {
    this.options = { ...this.options, ...timings };
  }

  /** The line on screen right now, if any. */
  get active(): AdvisorLine | undefined {
    return this.current;
  }

  /** How many lines are waiting. */
  get pending(): number {
    return this.waiting.length;
  }

  /**
   * Offers a line to the popup.
   *
   * Returns the line that should be shown now. That is either the new line
   * (it preempts or starts) or `undefined` when the line is queued behind the
   * current one, or the current line when the newcomer is less important.
   */
  push(line: AdvisorLine, now = this.clock()): AdvisorLine | undefined {
    if (!line.text.trim()) return this.current;

    // Nothing on screen: the line starts now.
    if (!this.current) {
      this.start(line, now);
      return line;
    }

    // On screen but still typing: a more important line may cut in, a less
    // important one waits for its turn.
    if (line.priority > this.current.priority) {
      this.start(line, now);
      return line;
    }

    // Same importance, but the current line has already been read: swap so a
    // fresh line is never stuck behind a stale one.
    if (line.priority === this.current.priority && this.isRead(now) && line.text !== this.current.text) {
      this.start(line, now);
      return line;
    }

    this.enqueue(line, now);
    return undefined;
  }

  /**
   * Called by the view once the typewriter finished the current line.
   * Until then the line may not be swapped away for an equal-priority one.
   */
  markTyped(now = this.clock()): void {
    if (!this.current) return;
    this.typedAt = now;
  }

  /**
   * Called when the player clicked the bubble away. The line is dropped and
   * the next queued line may start.
   */
  dismiss(now = this.clock()): void {
    if (!this.current) return;
    this.current = undefined;
    this.nextAllowedAt = now + this.options.gapMs;
  }

  /**
   * Advances the queue. Call every frame.
   *
   * Returns the line that should be shown now, or undefined when nothing
   * changed. The view dismisses its bubble when this returns undefined while
   * it was showing something — but only once `canDismiss` says the line had
   * its minimum read time.
   */
  update(now = this.clock()): AdvisorLine | undefined {
    if (!this.current) return this.startNext(now);
    return undefined;
  }

  /** True when the current line may be taken off the screen. */
  canDismiss(now = this.clock()): boolean {
    if (!this.current) return false;
    if (!this.isTyped(now)) return false;
    return now - this.typedAt >= this.options.minReadMs;
  }

  /** True when the current line has been on screen long enough to be stale. */
  isStale(now = this.clock()): boolean {
    if (!this.current) return false;
    return now - this.shownAt >= this.options.maxReadMs;
  }

  /** True when the current line finished typing. */
  isTyped(now = this.clock()): boolean {
    return this.typedAt > 0 && now >= this.typedAt;
  }

  /** True when the current line was typed *and* has had its minimum read time. */
  isRead(now = this.clock()): boolean {
    return this.isTyped(now) && now - this.typedAt >= this.options.minReadMs;
  }

  /** Drops the current line and the queue. Used on level change. */
  clear(): void {
    this.current = undefined;
    this.waiting = [];
    this.typedAt = 0;
    this.shownAt = 0;
    this.nextAllowedAt = 0;
  }

  /** Removes the current line without starting the next one. */
  private start(line: AdvisorLine, now: number): AdvisorLine {
    this.current = line;
    this.shownAt = now;
    this.typedAt = 0;
    this.nextAllowedAt = now + this.options.gapMs;
    // A preempting line replaces the old one; it does not wait in line.
    this.waiting = this.waiting.filter((entry) => entry.line.priority > line.priority);
    return line;
  }

  private enqueue(line: AdvisorLine, now: number): void {
    // The same line twice in a row is noise; drop it.
    if (this.current?.text === line.text) return;
    if (this.waiting.some((entry) => entry.line.text === line.text)) return;
    this.waiting.push({ line, queuedAt: now });
  }

  /** Starts the next queued line, if it is still fresh and its turn has come. */
  private startNext(now: number): AdvisorLine | undefined {
    this.dropStale(now);
    if (this.waiting.length === 0) return undefined;
    if (now < this.nextAllowedAt) return undefined;
    const entry = this.waiting.shift();
    if (!entry) return undefined;
    this.start(entry.line, now);
    return entry.line;
  }

  /** Drops queued lines that have waited too long to still be useful. */
  private dropStale(now: number): void {
    this.waiting = this.waiting.filter((entry) => now - entry.queuedAt <= this.options.maxQueueAgeMs);
  }
}

/**
 * Picks the face for a line from its text.
 *
 * The rules are deliberately simple and readable: exclamation marks and
 * "par" mean excitement, worry words mean a worried face, everything else is
 * a happy face.
 */
export function moodFor(text: string, priority: LinePriority = LinePriority.Normal): AdvisorMood {
  const lower = text.toLowerCase();
  const worried = /\b(spike|jam|jammed|careful|watch|danger|fall|miss|hurt|ouch|stuck|wait|block)/.test(
    lower,
  );
  const excited = /[!]|\b(beat|par|fast|great|clean|cracked|decoded|clear|won|yes|go!)\b/.test(lower);

  if (priority >= LinePriority.Important && worried) return 'worried';
  if (priority >= LinePriority.Critical) return 'worried';
  if (excited) return 'excited';
  if (worried) return 'worried';
  return 'happy';
}
