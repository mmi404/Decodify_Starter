import { bus } from '@/core/EventBus';
import { getLevel } from '@/levels/worlds';
import { session } from '@/systems/session';
import { gameState } from '@/systems/GameState';
import { beatsPar, parFor } from '@/data/parTimes';
import { missingLetters, normalizeWord } from '@/systems/cipher';
import type { DeathCause, LevelDef } from '@/types';
import { askJson } from './client';
import {
  Cooldown,
  OncePerLevel,
  RateLimiter,
  cleanWord,
  completeTapeKind,
  deathKind,
  gateWordTape,
  hintTape,
  introKind,
  isJammedDenial,
  moodForKind,
  nearestMissingHint,
  pickTape,
  pickTapeForLevel,
  priorityForKind,
  validateDjReply,
  type HintLevel,
  type MissingHint,
  type TapeKind,
} from './djCore';
import { LinePriority, type AdvisorMood } from './advisorQueue';
import { factsForPrompt, hasMechanic, levelFacts, matchesFacts, type Mechanic } from './levelFacts';

/**
 * Signal FM: Puku, the pirate-radio host.
 *
 * Reacts to game events with one short line for the advisor popup. Lines come
 * from the AI when it is on and answering, otherwise from the authored tape
 * (`src/data/djLines.ts`). The game never waits for a reply: every request is
 * fire-and-forget, replies for an older level entry are dropped, and every
 * failure falls back to tape. `F` toggles the AI and the choice is saved.
 */

export const AI_STORAGE_KEY = 'decodify.ai.v1';

export const DJ_SYSTEM = [
  'You are Puku, the Signal FM host of Decodify, talking to the player, whom you call "courier".',
  'You are a game advisor, not a announcer: you talk to one courier, warmly and directly, like a friend coaching them through a level.',
  'Voice: short, warm and playful. One idea per line. A concrete tip is better than a vague cheer.',
  'Rules: each line is at most 60 characters. No emojis, hashtags, links, @mentions, real people, brands, songs or lyrics.',
  'Never mention controls other than: arrows or A and D to move, Space to jump, R restarts.',
  'The event JSON lists "mechanics": the things the courier can actually meet in this level. Only talk about those. Never suggest a mechanic that is not on that list.',
  'Mention flipping between the pink and teal lanes (the C key) only when "lane switching" is listed. Mention collecting letters, spelling or cipher gates only when "cipher letters" or "cipher gates" are listed. Mention a jammer only when "static jammer" is listed.',
  'If a "hint" is present, your line must keep the hint letter and its direction, only rephrase it.',
  'For a "level_complete" event: if "beatPar" is true, celebrate beating the par time (you may mention timeSec); otherwise just sign off the level.',
  'Reply ONLY with JSON: {"lines":["...","...","..."]} with 1 to 3 alternative lines.',
].join('\n');

const INTRO_DELAY_MS = 1200;
const DEATH_LINE_GAP_MS = 3000;
const AI_TIMEOUT_MS = 8000;
const CHANNEL_TIP_GAP_MS = 8000;
/** How long after a level starts a "first sighting" line may still fire. */
const MECHANIC_INTRO_WINDOW_MS = 60_000;

let started = false;
let aiOn = true;
let runToken = 0;
let levelId = '';
let tapeCounter = Math.floor(Math.random() * 1000);
let lastDeathLineAt = -Infinity;
let playerTile: { x: number; y: number } | null = null;
/** When the current level started, so a late sighting still gets a line. */
let levelStartedAt = 0;
const limiter = new RateLimiter(() => Date.now());
const jammerWarn = new OncePerLevel();
const channelTip = new Cooldown(() => Date.now(), CHANNEL_TIP_GAP_MS);
/**
 * The mechanics Puku has already introduced in this level.
 *
 * Each new mechanic gets one line, the first time the courier meets it. Once
 * it has been said the mechanic is not explained again, so the radio stays
 * useful instead of nagging.
 */
const introducedMechanics = new Set<string>();
/** Spare AI lines per event kind, used before asking again. */
const spare = new Map<string, string[]>();

function readAiPref(): boolean {
  try {
    return localStorage.getItem(AI_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

function writeAiPref(on: boolean): void {
  try {
    localStorage.setItem(AI_STORAGE_KEY, on ? '1' : '0');
  } catch {
    /* private mode: the toggle still works for this session */
  }
}

/** Call from GameScene a few times a second with the player's tile position. */
export function setPlayerTile(x: number, y: number): void {
  if (Number.isFinite(x) && Number.isFinite(y)) playerTile = { x, y };
}

export function isAiOn(): boolean {
  return aiOn;
}

function emitLine(
  text: string,
  source: 'live' | 'tape',
  priority: LinePriority,
  mood: AdvisorMood,
): void {
  bus.emit('radio:line', { text, source, priority, mood });
}

function nextSeed(): number {
  tapeCounter += 1;
  return tapeCounter;
}

function hintLevel(def: LevelDef | undefined): HintLevel {
  const glyphs: HintLevel['glyphs'] = [];
  const gates: HintLevel['gates'] = [];
  for (const o of def?.objects ?? []) {
    if (o.type === 'glyph' && typeof o.letter === 'string') {
      glyphs.push({ x: o.x, y: o.y, letter: o.letter });
    } else if (o.type === 'gate.cipher') {
      const word = normalizeWord(o.word);
      if (word) gates.push({ x: o.x, word });
    }
  }
  return { glyphs, gates };
}

function currentHint(def: LevelDef | undefined): MissingHint | null {
  if (!def) return null;
  const cp = session.checkpoint;
  const home = cp && cp.levelId === def.id ? { x: cp.x, y: cp.y } : def.playerStart;
  const at = playerTile ?? home;
  return nearestMissingHint(hintLevel(def), session.glyphs, at);
}

function nextGateWord(def: LevelDef | undefined): { word?: string; missing?: string[] } {
  const gates = hintLevel(def).gates.sort((a, b) => a.x - b.x);
  for (const gate of gates) {
    const missing = missingLetters(session.glyphs, gate.word);
    if (missing.length > 0) return { word: gate.word, missing };
  }
  const first = gates[0];
  return first ? { word: first.word, missing: [] } : {};
}

interface Trigger {
  /** Key for spare-line caching. Empty means never cache. */
  cacheKey: string;
  event: string;
  tape: string;
  /** The tape kind this line belongs to: it sets priority and face. */
  kind: TapeKind;
  extra?: Record<string, unknown>;
  /** Must the chosen line satisfy this? Falls back to `tape` if none do. */
  accept?: (line: string) => boolean;
  /** Show the line no earlier than this many ms after the trigger. */
  delayMs?: number;
}

function buildContext(t: Trigger): Record<string, unknown> {
  const def = getLevel(levelId);
  const facts = levelFacts(def);
  const gate = nextGateWord(def);
  const ctx: Record<string, unknown> = {
    event: t.event,
    ...factsForPrompt(facts),
    letters: [...session.glyphs],
  };
  if (gate.word) ctx.nextWord = gate.word;
  if (gate.missing && gate.missing.length > 0) ctx.missing = gate.missing;
  Object.assign(ctx, t.extra);
  return ctx;
}

/** Death restarts the scene (and the HUD) after ~0.8 s; land lines after that. */
const DEATH_LINE_DELAY_MS = 950;

function fire(t: Trigger): void {
  const token = runToken;
  const due = Date.now() + (t.delayMs ?? 0);
  // The line's importance and Puku's face come from the tape kind, so a
  // live AI line and its tape fallback always read the same way.
  const priority = priorityForKind(t.kind);
  const mood = moodForKind(t.kind);
  // A line may only talk about mechanics the current level really has.
  const facts = levelFacts(getLevel(levelId));
  // Every line goes through here: wait until `due`, drop it if the level changed.
  const say = (text: string, source: 'live' | 'tape'): void => {
    const wait = Math.max(0, due - Date.now());
    setTimeout(() => {
      if (token === runToken) emitLine(text, source, priority, mood);
    }, wait);
  };
  try {

    if (!aiOn) {
      say(t.tape, 'tape');
      return;
    }

    const cached = t.cacheKey ? spare.get(t.cacheKey) : undefined;
    const reuse = cached?.shift();
    if (reuse) {
      say(reuse, 'live');
      return;
    }

    if (!limiter.canRequest()) {
      say(t.tape, 'tape');
      return;
    }

    limiter.markRequest();
    const prompt = `Event JSON: ${JSON.stringify(buildContext(t))}`;
    void askJson<unknown>(prompt, (v): v is unknown => true, {
      system: DJ_SYSTEM,
      timeoutMs: AI_TIMEOUT_MS,
      json: true,
    })
      .then((reply) => {
        const lines = reply === null ? null : validateDjReply(reply);
        const usable = lines
          ? lines.filter((line) => matchesFacts(line, facts)).filter(t.accept ?? (() => true))
          : null;
        if (!usable || usable.length === 0) {
          limiter.markFailure();
          if (token !== runToken) return;
          say(t.tape, 'tape');
          bus.emit('ai:status', { live: false });
          return;
        }
        limiter.markSuccess();
        if (token !== runToken || !aiOn) return;
        const [first, ...rest] = usable;
        if (t.cacheKey && rest.length > 0) spare.set(t.cacheKey, rest);
        say(first as string, 'live');
        bus.emit('ai:status', { live: true });
      })
      .catch(() => {
        limiter.markFailure();
        if (token !== runToken) return;
        say(t.tape, 'tape');
        bus.emit('ai:status', { live: false });
      });
  } catch (error) {
    console.debug('[dj] trigger failed', error instanceof Error ? error.name : 'unknown');
    try {
      say(t.tape, 'tape');
    } catch {
      /* the radio is decoration */
    }
  }
}

function onLevelStarted(payload: { levelId: string }): void {
  // A death restarts the scene and re-emits level:started. Keep the same run
  // token (so a pending reply still lands), the same request budget, no intro.
  if (payload.levelId === levelId && session.deaths > 0) {
    playerTile = null;
    return;
  }
  runToken += 1;
  const token = runToken;
  levelId = payload.levelId;
  playerTile = null;
  limiter.resetLevel();
  spare.clear();
  lastDeathLineAt = -Infinity;
  jammerWarn.reset();
  channelTip.reset();
  introducedMechanics.clear();
  levelStartedAt = Date.now();

  setTimeout(() => {
    if (token !== runToken) return;
    const def = getLevel(levelId);
    const kind = introKind(def?.theme);
    fire({
      cacheKey: '',
      event: 'level_intro',
      // The taped intro must only mention mechanics this level has.
      tape: pickTapeForLevel(kind, nextSeed(), levelFacts(def)),
      kind,
    });
  }, INTRO_DELAY_MS);
}

function letterPattern(letter: string): RegExp {
  return new RegExp(`(^|[^A-Za-z])${letter}([^A-Za-z]|$)`);
}

function onPlayerDied(p: { levelId: string; cause: DeathCause; deaths: number }): void {
  const now = Date.now();
  const def = getLevel(levelId);
  // Spikes and falls respawn the player at the level start, so give
  // directions from there; an enemy hit leaves the player where they are.
  if (p.cause !== 'enemy') playerTile = null;
  // Hint on the 2nd death (the player's last life with 3 lives), then every 2nd.
  if (p.deaths >= 2 && p.deaths % 2 === 0) {
    const hint = currentHint(def);
    if (hint) {
      lastDeathLineAt = now;
      const pattern = letterPattern(hint.letter);
      fire({
        cacheKey: '',
        event: 'cipher_hint',
        tape: hintTape(hint),
        kind: 'hint_generic',
        extra: { cause: p.cause, deaths: p.deaths, hint },
        accept: (line) => pattern.test(line),
        delayMs: DEATH_LINE_DELAY_MS,
      });
      return;
    }
  }

  // Plain death quips are rate-limited; hints (above) never are.
  if (now - lastDeathLineAt < DEATH_LINE_GAP_MS) return;
  lastDeathLineAt = now;
  const kind: TapeKind = deathKind(p.cause, p.deaths);
  fire({
    cacheKey: kind,
    event: 'player_died',
    tape: pickTape(kind, nextSeed()),
    kind,
    extra: { cause: p.cause, deaths: p.deaths },
    delayMs: DEATH_LINE_DELAY_MS,
  });
}

function onGateOpened(p: { word: string }): void {
  const word = cleanWord(p.word);
  fire({
    // The line names the word, so spare lines from an earlier gate must not be reused.
    cacheKey: '',
    event: 'gate_opened',
    tape: gateWordTape(word, nextSeed()),
    kind: 'gate_word',
    extra: { word },
    accept: word ? (line) => line.toUpperCase().includes(word) : undefined,
  });
}

function onJammerNear(p: { strength: number }): void {
  // Fires repeatedly while the player is in range: warn once per level only.
  if (!jammerWarn.take()) return;
  const strength = Number.isFinite(p.strength) ? Math.round(p.strength * 100) / 100 : 0;
  fire({
    cacheKey: '',
    event: 'jammer_near',
    tape: pickTapeForLevel('jammer_warn', nextSeed(), levelFacts(getLevel(levelId))),
    kind: 'jammer_warn',
    extra: { strength },
  });
}

function onChannelDenied(p: { reason: string }): void {
  if (!isJammedDenial(p.reason)) return;
  if (!channelTip.take()) return;
  fire({
    cacheKey: '',
    event: 'channel_denied_jammed',
    tape: pickTapeForLevel('channel_jammed', nextSeed(), levelFacts(getLevel(levelId))),
    kind: 'channel_jammed',
    extra: { reason: 'jammed', hint: 'move away from the jammer, then press C again' },
  });
}

/**
 * Introduce a mechanic the courier has just met.
 *
 * Each new mechanic gets exactly one explanation per level, the first time
 * the courier runs into it. The line is only ever about a mechanic the level
 * really has, so Puku cannot talk about a wall that is not there.
 */
function introduceMechanic(mechanic: Mechanic, kind: TapeKind, event: string): void {
  if (introducedMechanics.has(mechanic)) return;
  // A level that takes a long to get going should not suddenly explain an
  // old mechanic halfway through.
  if (Date.now() - levelStartedAt > MECHANIC_INTRO_WINDOW_MS) return;
  const def = getLevel(levelId);
  const facts = levelFacts(def);
  // The level must really hold the mechanic, or there is nothing to say.
  if (!hasMechanic(facts, mechanic)) return;
  introducedMechanics.add(mechanic);
  fire({
    cacheKey: '',
    event,
    tape: pickTapeForLevel(kind, nextSeed(), facts),
    kind,
  });
}

function onCellCollected(): void {
  introduceMechanic('signal cell', 'cell_intro', 'mechanic_signal_cell');
}

function onChargerNear(): void {
  introduceMechanic('charger', 'charger_intro', 'mechanic_charger');
}

function onDeadWallNear(): void {
  introduceMechanic('dead wall', 'deadwall_intro', 'mechanic_dead_wall');
}

function onPrismCollected(): void {
  introduceMechanic('prism shard', 'prism_intro', 'mechanic_prism_shard');
}

function onTwinSeen(): void {
  introduceMechanic('twin drone', 'twin_intro', 'mechanic_twin_drone');
}

function onNullWallNear(): void {
  introduceMechanic('null wall', 'nullwall_intro', 'mechanic_null_wall');
}

function onEchoCollected(): void {
  introduceMechanic('echo cache', 'echo_intro', 'mechanic_echo_cache');
}

function onLagSeen(): void {
  introduceMechanic('lag drone', 'lag_intro', 'mechanic_lag_drone');
}

function onFlickerOpened(): void {
  introduceMechanic('data block', 'flicker_intro', 'mechanic_data_block');
}

function onSpoolCollected(): void {
  introduceMechanic('rewind spool', 'spool_intro', 'mechanic_rewind_spool');
}

function onTrackerNear(): void {
  introduceMechanic('tracker', 'tracker_intro', 'mechanic_tracker');
}

function onBridgeRetuned(): void {
  introduceMechanic('signal bridge', 'bridge_intro', 'mechanic_signal_bridge');
}

function onFlareCollected(): void {
  introduceMechanic('flare', 'flare_intro', 'mechanic_flare');
}

function onUmbraNear(): void {
  introduceMechanic('umbra', 'umbra_intro', 'mechanic_umbra');
}

function onSequenceOpened(): void {
  introduceMechanic('sequence gate', 'sequence_intro', 'mechanic_sequence_gate');
}

function onLevelComplete(p: { levelId: string; coins: number; score: number; lives: number }): void {
  // Sign-off: no spare-line cache and no delay. If the limiter refuses, `fire` plays tape.
  // Same time the result screen shows (GameScene emits this before the result scene reads it).
  const timeMs = gameState.levelTimeMs;
  const parMs = parFor(p.levelId);
  const beatPar = parMs !== undefined && beatsPar(p.levelId, timeMs);
  const extra: Record<string, unknown> = {
    coins: p.coins,
    score: p.score,
    lives: p.lives,
    timeSec: Math.round(timeMs / 100) / 10,
    beatPar,
  };
  if (parMs !== undefined) extra.parSec = parMs / 1000;
  fire({
    cacheKey: '',
    event: 'level_complete',
    tape: pickTape(completeTapeKind(beatPar), nextSeed()),
    kind: completeTapeKind(beatPar),
    extra,
  });
}

function toggleAi(): void {
  aiOn = !aiOn;
  writeAiPref(aiOn);
  if (!aiOn) bus.emit('ai:status', { live: false });
  bus.emit('toast', { text: `Signal FM AI: ${aiOn ? 'ON' : 'OFF'} (F)` });
}

/** Wire the DJ to game events. Call once, after the game has booted. */
export function initSignalFm(): void {
  if (started) return;
  started = true;
  aiOn = readAiPref();

  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyF' && !event.repeat) toggleAi();
  });

  bus.on('level:started', (p) => guarded(() => onLevelStarted(p)));
  bus.on('player:died', (p) => guarded(() => onPlayerDied(p)));
  bus.on('gate:opened', (p) => guarded(() => onGateOpened(p)));
  bus.on('jammer:near', (p) => guarded(() => onJammerNear(p)));
  bus.on('channel:denied', (p) => guarded(() => onChannelDenied(p)));
  bus.on('level:complete', (p) => guarded(() => onLevelComplete(p)));
  bus.on('cell:collected', () => guarded(() => onCellCollected()));
  bus.on('charger:near', () => guarded(() => onChargerNear()));
  bus.on('deadwall:near', () => guarded(() => onDeadWallNear()));
  bus.on('prism:collected', () => guarded(() => onPrismCollected()));
  bus.on('twin:near', () => guarded(() => onTwinSeen()));
  bus.on('twin:opened', () => guarded(() => onTwinSeen()));
  bus.on('nullwall:near', () => guarded(() => onNullWallNear()));
  bus.on('echo:collected', () => guarded(() => onEchoCollected()));
  bus.on('lag:near', () => guarded(() => onLagSeen()));
  bus.on('lag:echoed', () => guarded(() => onLagSeen()));
  bus.on('flicker:opened', () => guarded(() => onFlickerOpened()));
  bus.on('spool:collected', () => guarded(() => onSpoolCollected()));
  bus.on('tracker:near', () => guarded(() => onTrackerNear()));
  bus.on('bridge:retuned', () => guarded(() => onBridgeRetuned()));
  bus.on('flare:collected', () => guarded(() => onFlareCollected()));
  bus.on('umbra:near', () => guarded(() => onUmbraNear()));
  bus.on('sequence:opened', () => guarded(() => onSequenceOpened()));
}

function guarded(fn: () => void): void {
  try {
    fn();
  } catch (error) {
    console.debug('[dj] handler failed', error instanceof Error ? error.name : 'unknown');
  }
}
