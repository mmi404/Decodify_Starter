import { TAPE, WORD_TOKEN, type TapeKind } from '../data/djLines';
import { missingLetters } from '../systems/cipher';
import { LinePriority, type AdvisorMood } from './advisorQueue';
import { matchesFacts, type LevelFacts } from './levelFacts';

/**
 * Pure logic behind the Signal FM DJ: reply validation, tape picking, rate
 * limiting and the "Cipher Whisper" hint maths. No Phaser, no `@/` imports,
 * so it runs in plain Node and is unit tested.
 */

export type { TapeKind };

/** Longest line the advisor popup shows, in characters. */
const MAX_LINE = 60;
const MAX_LINES = 3;

/** Typographic characters models like to emit, mapped to plain ASCII. */
function asciiFold(s: string): string {
  return s
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”‟]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...');
}

function stripQuotes(s: string): string {
  let out = s.trim();
  for (let i = 0; i < 2; i++) {
    const first = out[0];
    const last = out[out.length - 1];
    if (out.length >= 2 && (first === '"' || first === "'") && last === first) {
      out = out.slice(1, -1).trim();
    }
  }
  return out;
}

function cleanLine(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const line = stripQuotes(asciiFold(raw).trim());
  if (line === '' || line.length > MAX_LINE) return null;
  if (/[^\x20-\x7E]/.test(line)) return null; // control characters, emoji, anything non-ASCII
  const lower = line.toLowerCase();
  if (lower.includes('http') || lower.includes('www.')) return null;
  if (/[@#<>]/.test(line)) return null;
  return line;
}

/** Accepts `{lines: string[]}`, `{line: string}` or a bare `string[]`. Returns 1-3 clean lines or null. */
export function validateDjReply(raw: unknown): string[] | null {
  let candidates: unknown[] | null = null;
  if (Array.isArray(raw)) {
    candidates = raw;
  } else if (typeof raw === 'object' && raw !== null) {
    const obj = raw as { lines?: unknown; line?: unknown };
    if (Array.isArray(obj.lines)) candidates = obj.lines;
    else if (typeof obj.line === 'string') candidates = [obj.line];
  }
  if (!candidates) return null;

  const lines: string[] = [];
  for (const candidate of candidates) {
    const line = cleanLine(candidate);
    if (line) lines.push(line);
    if (lines.length >= MAX_LINES) break;
  }
  return lines.length > 0 ? lines : null;
}

/** Deterministic tape line for a kind. Never empty. */
export function pickTape(kind: TapeKind, seed: number): string {
  const pool = TAPE[kind] ?? TAPE.intro_default;
  const n = Number.isFinite(seed) ? Math.abs(Math.floor(seed)) : 0;
  return pool[n % pool.length] ?? 'Signal FM, comin\' at you through the static!';
}

/**
 * A tape line that only talks about mechanics the level really has.
 *
 * The taped intros are written per channel, so a line can mention something
 * the level does not contain ("flip with C" on a level without lane blocks).
 * Such lines are skipped; the picker falls back to a line that fits.
 */
export function pickTapeForLevel(kind: TapeKind, seed: number, facts: LevelFacts): string {
  const pool = (TAPE[kind] ?? TAPE.intro_default).filter((line) => matchesFacts(line, facts));
  if (pool.length === 0) return pickTape('intro_default', seed);
  const n = Number.isFinite(seed) ? Math.abs(Math.floor(seed)) : 0;
  return pool[n % pool.length] ?? pickTape('intro_default', seed);
}

export function introKind(theme: string | undefined): TapeKind {
  if (theme === 'lcd') return 'intro_lcd';
  if (theme === 'neon') return 'intro_neon';
  if (theme === 'glitch') return 'intro_glitch';
  return 'intro_default';
}

export function deathKind(cause: 'spike' | 'enemy' | 'fall' | string, deaths: number): TapeKind {
  if (deaths >= 3) return 'death_many';
  if (cause === 'spike') return 'death_spike';
  if (cause === 'enemy') return 'death_enemy';
  if (cause === 'fall') return 'death_fall';
  return 'death_many';
}

/** Sign-off tape: the par-time brag when the par was beaten, the plain one otherwise. */
export function completeTapeKind(beatPar: boolean): TapeKind {
  return beatPar ? 'level_complete_par' : 'level_complete';
}

/* ------------------------------------------------- advisor line metadata */

/**
 * How important a line is for the advisor popup.
 *
 * `important` lines may cut in on a minor one; a `critical` Cipher Whisper
 * cuts in on anything.
 */
export function priorityForKind(kind: TapeKind): LinePriority {
  switch (kind) {
    case 'jammer_warn':
    case 'channel_jammed':
      return LinePriority.Important;
    case 'hint_generic':
      return LinePriority.Critical;
    case 'cell_intro':
    case 'charger_intro':
    case 'deadwall_intro':
    case 'prism_intro':
    case 'twin_intro':
    case 'nullwall_intro':
    case 'echo_intro':
    case 'lag_intro':
    case 'flicker_intro':
    case 'spool_intro':
    case 'tracker_intro':
    case 'bridge_intro':
    case 'flare_intro':
    case 'umbra_intro':
    case 'sequence_intro':
      // A new mechanic has to be explained before it can hurt the courier.
      return LinePriority.Important;
    case 'intro_lcd':
    case 'intro_neon':
    case 'intro_glitch':
    case 'intro_default':
      return LinePriority.Minor;
    default:
      return LinePriority.Normal;
  }
}

/** Which face Puku pulls for a line. */
export function moodForKind(kind: TapeKind): AdvisorMood {
  switch (kind) {
    case 'jammer_warn':
    case 'channel_jammed':
    case 'death_spike':
    case 'death_fall':
      return 'worried';
    case 'cell_intro':
    case 'charger_intro':
    case 'deadwall_intro':
    case 'prism_intro':
    case 'twin_intro':
    case 'nullwall_intro':
    case 'echo_intro':
    case 'lag_intro':
    case 'flicker_intro':
    case 'spool_intro':
    case 'tracker_intro':
    case 'bridge_intro':
    case 'flare_intro':
    case 'umbra_intro':
    case 'sequence_intro':
    case 'gate':
    case 'gate_word':
    case 'level_complete':
    case 'level_complete_par':
    case 'hint_generic':
      return 'excited';
    default:
      return 'happy';
  }
}

/* ------------------------------------------------------- event helpers */

const MAX_WORD = 12;

/** Letters only, upper case, at most 12 characters. Empty if nothing usable. */
export function cleanWord(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z]/g, '').slice(0, MAX_WORD);
}

/** Offline gate line that names the word; falls back to the generic gate tape. */
export function gateWordTape(word: unknown, seed: number): string {
  const clean = cleanWord(word);
  if (!clean) return pickTape('gate', seed);
  return pickTape('gate_word', seed).split(WORD_TOKEN).join(clean);
}

/** Only a jammed channel swap earns a tip; `blocked` is ignored. */
export function isJammedDenial(reason: unknown): boolean {
  return reason === 'jammed';
}

/** True once per `reset()`: the jammer warning fires only on the first `jammer:near` of a level. */
export class OncePerLevel {
  private done = false;
  take(): boolean {
    if (this.done) return false;
    this.done = true;
    return true;
  }
  reset(): void {
    this.done = false;
  }
}

/** Allows one action per `gapMs`. */
export class Cooldown {
  private last = -Infinity;
  constructor(
    private readonly now: () => number,
    private readonly gapMs: number,
  ) {}
  take(): boolean {
    const t = this.now();
    if (t - this.last < this.gapMs) return false;
    this.last = t;
    return true;
  }
  reset(): void {
    this.last = -Infinity;
  }
}

/* ------------------------------------------------------------ rate limit */

export interface RateLimitOptions {
  /** Minimum time between two requests. */
  minGapMs: number;
  /** Requests allowed per level entry. */
  maxPerLevel: number;
  /** Quiet period after a failed request. */
  backoffMs: number;
}

const DEFAULT_LIMITS: RateLimitOptions = { minGapMs: 6000, maxPerLevel: 12, backoffMs: 30000 };

/** One request at a time, spaced out, capped per level, and backed off after a failure. */
export class RateLimiter {
  private inFlight = false;
  private lastRequestAt = -Infinity;
  private backoffUntil = -Infinity;
  private count = 0;

  constructor(
    private readonly now: () => number,
    private readonly opts: RateLimitOptions = DEFAULT_LIMITS,
  ) {}

  canRequest(): boolean {
    if (this.inFlight) return false;
    const t = this.now();
    if (t < this.backoffUntil) return false;
    if (t - this.lastRequestAt < this.opts.minGapMs) return false;
    return this.count < this.opts.maxPerLevel;
  }

  markRequest(): void {
    this.inFlight = true;
    this.lastRequestAt = this.now();
    this.count += 1;
  }

  /** The request finished with a usable reply. */
  markSuccess(): void {
    this.inFlight = false;
  }

  markFailure(): void {
    this.inFlight = false;
    this.backoffUntil = this.now() + this.opts.backoffMs;
  }

  /** A new level was entered: the per-level budget starts over. */
  resetLevel(): void {
    this.count = 0;
  }
}

/* ----------------------------------------------------------------- hints */

export interface HintLevel {
  glyphs: { x: number; y: number; letter: string }[];
  gates: { x: number; word: string }[];
}

export interface MissingHint {
  letter: string;
  dir: string;
  dist: number;
}

function describeDirection(dx: number, dy: number): string {
  let horizontal = '';
  if (dx > 3) horizontal = 'ahead';
  else if (dx < -3) horizontal = 'behind you';

  let vertical = '';
  if (dy <= -5) vertical = 'up high';
  else if (dy <= -2) vertical = 'up';
  else if (dy >= 5) vertical = 'way down low';
  else if (dy >= 2) vertical = 'down low';

  if (horizontal && vertical) return `${horizontal} and ${vertical}`;
  if (horizontal) return horizontal;
  if (vertical === 'up') return 'above you';
  if (vertical === 'up high') return 'high above you';
  if (vertical) return 'below you';
  return 'right near you';
}

/**
 * The first gate (lowest x) that cannot be spelled yet, and the nearest glyph
 * carrying one of the letters it still needs. Positions are in tiles.
 */
export function nearestMissingHint(
  level: HintLevel,
  collected: readonly string[],
  player: { x: number; y: number },
): MissingHint | null {
  const gates = [...level.gates].sort((a, b) => a.x - b.x);
  for (const gate of gates) {
    const missing = new Set(missingLetters(collected, gate.word));
    if (missing.size === 0) continue;

    let best: { glyph: HintLevel['glyphs'][number]; d: number } | null = null;
    for (const glyph of level.glyphs) {
      const letter = glyph.letter.toUpperCase();
      if (!missing.has(letter)) continue;
      const d = Math.hypot(glyph.x - player.x, glyph.y - player.y);
      if (!best || d < best.d) best = { glyph: { ...glyph, letter }, d };
    }
    if (best) {
      return {
        letter: best.glyph.letter,
        dir: describeDirection(best.glyph.x - player.x, best.glyph.y - player.y),
        dist: Math.round(best.d),
      };
    }
  }
  return null;
}

/** Offline hint line, e.g. `The N is ahead and up high, about 12 tiles.` */
export function hintTape(h: MissingHint): string {
  return `The ${h.letter} is ${h.dir}, about ${h.dist} tiles.`;
}
