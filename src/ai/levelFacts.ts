import { CHANNELS } from '@/config/theme';
import { TILE_KINDS } from '@/data/legend';
import type { LevelDef, ThemeName } from '@/types';

/**
 * What a level actually contains.
 *
 * Puku the advisor must not talk about mechanics the player cannot meet. On
 * 1-1 (no lane blocks) a line about "getting a feel for the lanes" is simply
 * wrong, so the AI is told the facts of the level it is coaching and every
 * line it writes is checked against them.
 *
 * Pure logic: no Phaser, no `@/` imports, so it runs in plain Node and is
 * unit tested.
 */

/** A mechanic the level can contain. */
export type Mechanic =
  | 'lane switching'
  | 'cipher letters'
  | 'cipher gates'
  | 'static jammer'
  | 'spikes'
  | 'springs'
  | 'one-way platforms'
  | 'moving platforms'
  | 'checkpoints'
  | 'enemies'
  | 'coins'
  | 'npcs';

export interface LevelFacts {
  /** The level id, e.g. `1-1`. */
  id: string;
  /** The level name, e.g. `Warm Up`. */
  name: string;
  /** The channel number, e.g. `CH 02`. */
  channelNumber: string;
  /** The channel name, e.g. `NEON DUSK STRIP`. */
  channel: string;
  /** The mechanics the level contains, in a stable order. */
  mechanics: Mechanic[];
}

/** Object types that mean "this level has lane blocks". */
const BAND_OBJECT = 'block.band';

/**
 * Words in a line that point at a mechanic. A line that mentions a mechanic
 * the level does not have is wrong, and gets rejected.
 *
 * The patterns are deliberately narrow: "flip" alone also means "flip through
 * the radio", so the lane pattern wants a lane word next to it.
 */
const MECHANIC_PATTERNS: Array<{ mechanic: Mechanic; pattern: RegExp }> = [
  {
    mechanic: 'lane switching',
    pattern:
      /\blanes?\b|\bswaps?\b|\bswitch(?:ing)?\s+(?:the\s+)?(?:lane|channel|band)\b|\bflip(?:s|ping)?\s+(?:the\s+)?(?:lane|band|channel)\b|\bpink\b|\bteal\b|\b(?:press|hit|tap|use)\s+c\b|\b(?:with|using)\s+c\b|\bthe\s+c\s+key\b|\bc\s+to\s+(?:flip|swap|switch)\b/i,
  },
  { mechanic: 'cipher letters', pattern: /\bletters?\b|\bspell(?:ing)?\b|\bglyphs?\b/i },
  { mechanic: 'cipher gates', pattern: /\bgates?\b|\bpassword\b|\bcodeword\b/i },
  { mechanic: 'static jammer', pattern: /\bjammers?\b/i },
  { mechanic: 'spikes', pattern: /\bspikes?\b/i },
  { mechanic: 'springs', pattern: /\bsprings?\b|\bbounce\b/i },
  { mechanic: 'one-way platforms', pattern: /\bone[- ]ways?\b/i },
  { mechanic: 'moving platforms', pattern: /\bmoving\s+platforms?\b/i },
  { mechanic: 'checkpoints', pattern: /\bcheckpoints?\b|\brelay\s+antennas?\b|\bantennas?\b/i },
  { mechanic: 'enemies', pattern: /\benemies\b|\bcritters?\b|\bstomp\b|\bblobs?\b/i },
];

/** Tile kinds that put a mechanic in the level. */
const TILE_MECHANICS: Record<string, Mechanic> = {
  spike: 'spikes',
  spring: 'springs',
  oneway: 'one-way platforms',
};

function countTiles(level: LevelDef | undefined): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const row of level?.map ?? []) {
    for (const char of row) {
      const kind = level?.legend[char];
      if (!kind) continue;
      counts[kind] = (counts[kind] ?? 0) + 1;
    }
  }
  return counts;
}

/**
 * The facts of a level: its name, its channel, and the mechanics it holds.
 *
 * The mechanics are read from the map (tiles) and the object list, so they
 * always describe the level the player is actually in.
 */
export function levelFacts(level: LevelDef | undefined): LevelFacts {
  const theme = (level?.theme ?? 'meadow') as ThemeName;
  const channel = CHANNELS[theme] ?? CHANNELS.meadow;
  const mechanics = new Set<Mechanic>();

  const objects = level?.objects ?? [];
  for (const object of objects) {
    if (object.type === BAND_OBJECT) mechanics.add('lane switching');
    if (object.type === 'glyph') mechanics.add('cipher letters');
    if (object.type === 'gate.cipher') mechanics.add('cipher gates');
    if (object.type === 'enemy.jammer') mechanics.add('static jammer');
    if (object.type === 'platform.moving') mechanics.add('moving platforms');
    if (object.type === 'checkpoint') mechanics.add('checkpoints');
    if (object.type === 'coin') mechanics.add('coins');
    if (object.type.startsWith('enemy.')) mechanics.add('enemies');
    if (object.type.startsWith('npc.')) mechanics.add('npcs');
  }

  const tiles = countTiles(level);
  for (const kind of TILE_KINDS) {
    if (!tiles[kind]) continue;
    const mechanic = TILE_MECHANICS[kind];
    if (mechanic) mechanics.add(mechanic);
  }

  return {
    id: level?.id ?? '',
    name: level?.name ?? 'this channel',
    channelNumber: channel.number,
    channel: channel.name,
    mechanics: [...mechanics],
  };
}

/** True when the level has the given mechanic. */
export function hasMechanic(facts: LevelFacts, mechanic: Mechanic): boolean {
  return facts.mechanics.includes(mechanic);
}

/**
 * The mechanics a line talks about.
 *
 * Only mechanics the line mentions *and* the level does not have are
 * reported: those are the lines that are wrong.
 */
export function unsupportedMechanics(line: string, facts: LevelFacts): Mechanic[] {
  const wrong: Mechanic[] = [];
  for (const { mechanic, pattern } of MECHANIC_PATTERNS) {
    if (!pattern.test(line)) continue;
    if (hasMechanic(facts, mechanic)) continue;
    if (wrong.includes(mechanic)) continue;
    wrong.push(mechanic);
  }
  return wrong;
}

/**
 * True when the line only talks about mechanics the level actually has.
 *
 * The AI may still say something vague ("nice air out there"), that is fine:
 * it just may not invent a mechanic.
 */
export function matchesFacts(line: string, facts: LevelFacts): boolean {
  return unsupportedMechanics(line, facts).length === 0;
}

/**
 * The facts as they go into the AI prompt: plain strings, no jargon.
 *
 * The prompt tells the model what is in the level, so it can talk about it,
 * and what is not in it, so it keeps quiet about it.
 */
export function factsForPrompt(facts: LevelFacts): {
  level: string;
  channel: string;
  channelNumber: string;
  mechanics: string[];
} {
  return {
    level: facts.name,
    channel: facts.channel,
    channelNumber: facts.channelNumber,
    mechanics: facts.mechanics,
  };
}
