import { bus } from '@/core/EventBus';
import type { Band } from '@/types';

/** A saved respawn point: where, which letters were held, and which band. */
export interface Checkpoint {
  levelId: string;
  x: number;
  y: number;
  glyphs: string[];
  band: Band;
  /** Level timer when the antenna was touched, so a respawn keeps the clock honest. */
  timeMs?: number;
}

/**
 * Per-attempt state that must survive a scene restart but not a new run:
 * the letters collected and the deaths in the current level.
 *
 * No Phaser here, so it is unit-testable in Node.
 */
class Session {
  levelId = '';
  glyphs: string[] = [];
  deaths = 0;
  checkpoint: Checkpoint | null = null;

  /** Call at the start of every attempt. Deaths only reset on a new level. */
  enterLevel(id: string): void {
    if (id !== this.levelId) {
      this.levelId = id;
      this.deaths = 0;
      this.checkpoint = null;
    }
    this.glyphs = [];
  }

  reset(): void {
    this.levelId = '';
    this.glyphs = [];
    this.deaths = 0;
    this.checkpoint = null;
  }

  /**
   * Hard restart from the level start (R / Pause Restart).
   * Drops the antenna, death count, and letters. Death respawn and arcade
   * CONTINUE still keep the checkpoint — they never call this.
   */
  restartLevel(): void {
    this.checkpoint = null;
    this.deaths = 0;
    this.glyphs = [];
  }

  setCheckpoint(cp: Checkpoint): void {
    this.checkpoint = { ...cp, glyphs: [...cp.glyphs] };
  }

  /**
   * Would saving `cp` now record anything the saved antenna does not have?
   *
   * Position, letters and lane are compared; the clock is not, so standing on
   * a lit antenna stays silent and only a real change is worth saving again.
   */
  needsSave(cp: Checkpoint): boolean {
    const saved = this.checkpoint;
    if (!saved) return true;
    if (saved.levelId !== cp.levelId || saved.x !== cp.x || saved.y !== cp.y) return true;
    if (saved.band !== cp.band) return true;
    if (saved.glyphs.length !== cp.glyphs.length) return true;
    return saved.glyphs.some((letter, i) => letter !== cp.glyphs[i]);
  }

  /** Replace the held letters (respawn from a checkpoint). */
  restoreGlyphs(list: readonly string[]): void {
    this.glyphs = [...list];
    bus.emit('glyphs:changed', { glyphs: [...this.glyphs] });
  }

  addGlyph(letter: string): void {
    this.glyphs.push(letter);
    bus.emit('glyphs:changed', { glyphs: [...this.glyphs] });
  }

  recordDeath(): number {
    this.deaths += 1;
    return this.deaths;
  }
}

export const session = new Session();
