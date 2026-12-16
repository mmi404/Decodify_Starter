/**
 * Shared, framework-free types.
 *
 * Everything here is data only. Nothing in this file imports Phaser, which is
 * why the level validator and the unit tests can use it in plain Node.
 */

/** The kinds of tile the level loader understands. */
export type TileKind = 'solid' | 'oneway' | 'spike' | 'spring';

/** A point in **tile** units (fractional values are allowed). */
export interface TilePoint {
  x: number;
  y: number;
}

/**
 * One thing to place in a level. `type` is looked up in the entity registry,
 * so participants add new object types without touching the loader.
 */
export interface SpawnSpec {
  type: string;
  x: number;
  y: number;
  [key: string]: unknown;
}

/**
 * A level is plain JSON: a rectangular ASCII map plus a list of objects.
 * See docs/LEVEL_FORMAT.md for a guided tour.
 */
export interface LevelDef {
  id: string;
  world: number;
  name: string;
  /** Visual theme. Defaults to `meadow`. */
  theme?: ThemeName;
  /** Optional override; defaults to GAME.TILE_SIZE (32). */
  tileSize?: number;
  /** Where the player appears, in tile units. */
  playerStart: TilePoint;
  /** Maps single characters in `map` to a tile kind. Unlisted chars are empty. */
  legend: Record<string, TileKind>;
  /** Equal-length rows of characters. */
  map: string[];
  /** Enemies, coins, NPCs, the goal, platforms… */
  objects?: SpawnSpec[];
  /** Short line shown when the level starts. */
  hint?: string;
}

export type ThemeName =
  | 'meadow'
  | 'cave'
  | 'dusk'
  | 'lcd'
  | 'neon'
  | 'glitch'
  | 'vhs'
  | 'blackout';

/** How the parallax backdrop is drawn. `hills` is the starter look. */
export type BackdropStyle = 'hills' | 'lcd' | 'neon' | 'glitch' | 'vhs' | 'blackout';

/** Colours for generated solid tiles in themed channels. */
export interface TilePalette {
  /** Top face of an exposed solid tile. */
  top: number;
  /** Body of a solid tile. */
  fill: number;
  /** Edge / detail lines. */
  edge: number;
}

/** Theme colours + which tile textures to draw. */
export interface Theme {
  sky: number;
  hillFar: number;
  hillNear: number;
  cloud: number;
  accent: number;
  /** Backdrop layout. Defaults to `hills`. */
  style?: BackdropStyle;
  /** Themed tile colours. Starter themes omit this and keep the grass/dirt art. */
  tile?: TilePalette;
}

/** Which colour band of channel blocks is currently solid. */
export type Band = 'A' | 'B';

/** What killed the player, for HUD, audio and the Signal FM DJ. */
export type DeathCause = 'spike' | 'enemy' | 'fall';

/** Payloads for the global event bus. Add your own events here. */
export interface GameEvents {
  'coins:changed': { coins: number };
  'lives:changed': { lives: number };
  'score:changed': { score: number };
  'level:started': {
    levelId: string;
    name: string;
    hint?: string;
    lives: number;
    coins: number;
    score: number;
  };
  'level:complete': {
    levelId: string;
    coins: number;
    score: number;
    lives: number;
    /** The clear time in ms, so listeners can record the best run. */
    timeMs?: number;
  };
  'game:over': { levelId: string; coins: number; score: number };
  toast: { text: string };
  'tuning:changed': { key: string; value: number };

  /* ---- Signal Lost additions (contract shared by every feature) ---- */
  /** Letters collected in the current attempt, in pickup order. */
  'glyphs:changed': { glyphs: string[] };
  /** A cipher gate opened. */
  'gate:opened': { word: string };
  /** The active channel band changed, or its jam state changed. */
  'channel:changed': { band: Band; jammed: boolean; initial?: boolean };
  /** A flip was refused: jammed by a Static Jammer, or a block would close on the player. */
  'channel:denied': { reason: 'jammed' | 'blocked' };
  /** Strongest nearby jammer, 0 (none) to 1 (on top of you). */
  'jammer:near': { strength: number };
  /** The player died. `deaths` counts deaths in this level since it was entered from outside. */
  'player:died': { levelId: string; cause: DeathCause; deaths: number };
  /** The player left the ground with a jump. */
  'player:jumped': { x: number; y: number };
  /** An enemy was stomped. */
  'enemy:stomped': { x: number; y: number; points: number; kind: string };
  /** A Signal FM line for Puku's advisor popup. */
  'radio:line': {
    text: string;
    source: 'live' | 'tape';
    /** How important the line is: a more important line may cut in. */
    priority: number;
    /** Which face Puku pulls while saying it. */
    mood: string;
  };
  /** Whether the last AI request succeeded (LIVE) or the game is on authored lines (TAPE). */
  'ai:status': { live: boolean };
  /** The sound was muted: stop any speech and send the advisor away. */
  'audio:muted': { muted: boolean };
  /** Touch button asked for a channel flip (same as pressing C). */
  'input:flip': Record<string, never>;
  /** The HUD's pause button was pressed (same as pressing ESC or P). */
  'input:pause': Record<string, never>;
  /**
   * An NPC caption appeared and wants the screen to itself.
   *
   * The rect is in screen pixels. The advisor popup moves to the other side
   * of the screen while it is set, so the caption stays readable.
   */
  'advisor:avoid': { rect: { x: number; y: number; w: number; h: number } | null };

  /* ---- Green Glass additions (the three new mechanics) ---- */
  /** The courier picked up a Signal Cell and the overdrive started. */
  'cell:collected': { x: number; y: number };
  /** The courier came close enough to a Charger to see its wind-up tell. */
  'charger:near': { x: number; y: number };
  /** The courier touched a Dead Channel Wall. */
  'deadwall:near': { x: number; y: number };
  /** A Dead Channel Wall finished burning open. */
  'deadwall:opened': { x: number; y: number };

  /* ---- Neon Dusk additions (the three new mechanics) ---- */
  /** The courier picked up a Prism Shard and the lane swapped. */
  'prism:collected': { x: number; y: number };
  /** A Twin Drone's shell popped open, so the drone can be stomped. */
  'twin:opened': { x: number; y: number };
  /** The courier ran into a Twin Drone whose shell was still shut. */
  'twin:near': { x: number; y: number };
  /** The courier came within a Null Wall's jam radius. */
  'nullwall:near': { x: number; y: number };

  /* ---- Chromatic Lag additions (the three new mechanics) ---- */
  /** The courier picked up an Echo Cache and dropped a decoy behind them. */
  'echo:collected': { x: number; y: number };
  /** The Lag Drone is close to where the courier was. */
  'lag:near': { x: number; y: number };
  /** The Lag Drone changed its mind and went after the echo instead. */
  'lag:echoed': { x: number; y: number };
  /** A Data Block opened on the beat. */
  'flicker:opened': { x: number; y: number };
  /** The courier got through a Data Block while it was open. */
  'flicker:passed': { x: number; y: number };

  /* ---- VHS Rewind additions (the three new mechanics) ---- */
  /** The courier picked up a Rewind Spool and banked a rewind. */
  'spool:collected': { x: number; y: number };
  /** The courier spent a rewind and snapped back to the antenna. */
  'rewind:used': { x: number; y: number };
  /** The courier pressed the rewind key with no spool to spend. */
  'rewind:empty': { x: number; y: number };
  /** The Tracker is close to the courier. */
  'tracker:near': { x: number; y: number };
  /** A Signal Bridge retuned to the courier's lane. */
  'bridge:retuned': { x: number; y: number; band: Band };
  /** How many rewinds the courier has banked. */
  'rewinds:changed': { count: number };

  /* ---- Signal Blackout additions (the three new mechanics) ---- */
  /** The courier picked up a Flare and the tower lit up. */
  'flare:collected': { x: number; y: number };
  /** An Umbra came out of the dark into the courier's light. */
  'umbra:near': { x: number; y: number };
  /** A Sequence Gate was opened by repeating its arrows. */
  'sequence:opened': { x: number; y: number };
}

/** Result handed to the ResultScene. */
export interface RunResult {
  outcome: 'complete' | 'gameover';
  levelId: string;
  coins: number;
  score: number;
  lives: number;
}
