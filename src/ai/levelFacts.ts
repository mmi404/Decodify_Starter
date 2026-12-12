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
  | 'npcs'
  /** The Green Glass pickup that starts the overdrive. */
  | 'signal cell'
  /** The Green Glass dash-drone. */
  | 'charger'
  /** The Green Glass wall that only the overdrive opens. */
  | 'dead wall'
  /** The Neon Dusk pickup that flips the lane, jam-proof. */
  | 'prism shard'
  /** The Neon Dusk armoured drone. */
  | 'twin drone'
  /** The Neon Dusk wall that jams the lane flip. */
  | 'null wall'
  /** The Chromatic Lag pickup that leaves a decoy of the courier behind. */
  | 'echo cache'
  /** The Chromatic Lag drone that flies to where the courier was. */
  | 'lag drone'
  /** The Chromatic Lag blocker that flickers between solid and open. */
  | 'data block'
  /** The VHS Rewind pickup that banks a rewind. */
  | 'rewind spool'
  /** The VHS Rewind enemy that dives while the courier moves. */
  | 'tracker'
  /** The VHS Rewind blocker that is solid in one lane only. */
  | 'signal bridge'
  /** The Signal Blackout pickup that lights the dark. */
  | 'flare'
  /** The Signal Blackout enemy you only see when it is lit. */
  | 'umbra'
  /** The Signal Blackout blocker that opens on a repeated sequence. */
  | 'sequence gate';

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
    // "pink" and "teal" are the lane colours, but they also describe the
    // glitch walker's tell ("a pink flash"), so they only count next to a
    // lane word.
    pattern:
      /\blanes?\b|\bswaps?\b|\bswitch(?:ing)?\s+(?:the\s+)?(?:lane|channel|band)\b|\bflip(?:s|ping)?\s+(?:the\s+)?(?:lane|band|channel)\b|\b(?:pink|teal)\s+(?:and\s+(?:pink|teal)\s+)?lanes?\b|\blanes?\s+(?:and\s+)?(?:pink|teal)\b|\b(?:press|hit|tap|use)\s+c\b|\b(?:with|using)\s+c\b|\bthe\s+c\s+key\b|\bc\s+to\s+(?:flip|swap|switch)\b/i,
  },
  { mechanic: 'cipher letters', pattern: /\bletters?\b|\bspell(?:ing)?\b|\bglyphs?\b/i },
  { mechanic: 'cipher gates', pattern: /\bgates?\b|\bpassword\b|\bcodeword\b/i },
  { mechanic: 'static jammer', pattern: /\bjammers?\b/i },
  { mechanic: 'spikes', pattern: /\bspikes?\b/i },
  { mechanic: 'springs', pattern: /\bsprings?\b|\bbounce\b/i },
  { mechanic: 'one-way platforms', pattern: /\bone[- ]ways?\b/i },
  { mechanic: 'moving platforms', pattern: /\bmoving\s+platforms?\b/i },
  // "antenna" alone is Puku's nickname for the mast and appears in generic
  // sign-off lines, so it only counts as the mechanic next to "relay".
  { mechanic: 'checkpoints', pattern: /\bcheckpoints?\b|\brelay\s+antennas?\b/i },
  { mechanic: 'enemies', pattern: /\benemies\b|\bcritters?\b|\bstomp\b|\bblobs?\b/i },
  {
    mechanic: 'signal cell',
    pattern:
      /\bsignal\s+cell\b|\bgreen\s+cell\b|\bpower\s+cell\b|\boverdrive\b|\boverdriven\b|\bspeed\s+boost\b/i,
  },
  {
    mechanic: 'charger',
    // The Charger is the Green Glass *dash* drone. "drone" on its own is
    // ambiguous: Neon Dusk has a twin drone too, so a line about armoured
    // drones is not about the Charger.
    //
    // The dash wording is unambiguous and always counts. The bare "drone"
    // only counts when the words right next to it say nothing about shells,
    // armour or twins: those words mark a line as being about the Twin
    // Drone. "twin drones" is rejected by the lookbehind, and "drones are
    // armoured" by the lookahead. "lag drone" is the Chromatic Lag enemy,
    // so it is rejected too.
    pattern:
      /\bchargers?\b|\bcharge[-\s]drones?\b|\bdash[-\s]drones?\b|\bdash(?:es|ing)?\s+at\s+you\b|\b(?<!twin )(?<!lag )(?<!armoured )(?<!armored )\bdrones?\b(?!\s+(?:is|are|was|were)\s+(?:armou?red|shelled))/i,
  },
  {
    mechanic: 'dead wall',
    pattern: /\bdead\s+(?:channel\s+)?walls?\b|\bdead\s+pixels?\b|\bburn(?:s|ed|ing)?\s+(?:the\s+)?wall\b/i,
  },
  {
    mechanic: 'prism shard',
    // "shard" and "prism" are the shard's names. "crystal" is close enough to
    // be worth catching, but only next to a lane or flip word so a line about
    // a crystal in the scenery does not trip it.
    pattern:
      /\bprism\s+shards?\b|\bshards?\b|\bprisms?\b|\bcrystal(?:s)?\s+(?:shard|pickup)?\b(?=.*\b(?:lane|flip|swap|band)\b)|\bprism\s+pickup\b/i,
  },
  {
    mechanic: 'twin drone',
    // The drone is armoured in one colour, so the flip opens it. "twin" alone
    // is too generic (a twin tower, a twin road), so it wants "drone" nearby.
    pattern:
      /\btwin\s+drones?\b|\btwin\s+shell\b|\barmou?red\s+(?:drone|shell|drones?)\b|\bshell(?:ed)?\s+drone\b/i,
  },
  {
    mechanic: 'null wall',
    pattern: /\bnull\s+walls?\b|\bnull\s+slabs?\b|\bjam(?:s|med|ming)?\s+(?:the\s+)?wall\b|\bflipped?\s+jammed\b/i,
  },
  {
    mechanic: 'echo cache',
    // "echo" alone is a word about sound, so it wants a cache or a decoy next
    // to it. "copy" is what the echo does, so it counts on its own.
    pattern: /\becho\s+caches?\b|\beco\s+(?:of\s+you|a\s+copy|a\s+decoy|the\s+copy)\b|\bdecoy\b|\bcopy\s+of\s+you\b/i,
  },
  {
    mechanic: 'lag drone',
    // "lag" on its own is the channel's name, so it wants a drone next to it.
    // "chases where you were" is the tell and always counts.
    pattern:
      /\blag\s+drones?\b|\bdrone\s+that\s+(?:chases|follows)\b|\bchases?\s+where\s+you\s+were\b|\bgoes?\s+where\s+you\s+were\b|\bfollows?\s+your\s+trail\b/i,
  },
  {
    mechanic: 'data block',
    pattern: /\bdata\s+blocks?\b|\bflicker(?:s|ing)?\s+(?:blocks?|walls?|slabs?)\b|\bscrambled\s+(?:picture|data)\b/i,
  },
  {
    mechanic: 'rewind spool',
    // "spool" is the pickup's name. "rewind" on its own is also the name of
    // the act, so it wants "spool" or "tape" next to it.
    pattern:
      /\brewind\s+spools?\b|\bspools?\b|\bbank(?:s|ed|ing)?\s+a\s+rewind\b|\btape\s+spools?\b/i,
  },
  {
    mechanic: 'tracker',
    // "tracker" is the enemy's name. "tracking" on its own is a VHS word for
    // the picture wobble, so it wants "drone" or "enemy" nearby.
    pattern:
      /\btrackers?\b|\btracking\s+(?:drone|enemy|head)\b|\bdives?\s+at\s+you\b|\bcrawls?\s+(?:along|on)\s+the\s+floor\b/i,
  },
  {
    mechanic: 'signal bridge',
    pattern:
      /\bsignal\s+bridges?\b|\bbridges?\b(?=.*\b(?:lane|colour|color|tape)\b)|\bonly\s+there\s+in\s+one\s+(?:lane|colour)\b/i,
  },
  {
    mechanic: 'flare',
    // "flare" is the pickup's name. "light" on its own is too generic, so it
    // wants a flare or a dark word next to it.
    pattern:
      /\bflares?\b|\blight(?:s|ing|ed)?\s+(?:the\s+)?(?:tower|room|dark|way)\b|\bburns?\s+for\s+a\s+(?:few\s+)?seconds\b/i,
  },
  {
    mechanic: 'umbra',
    // "umbra" is the enemy's name. "shadow" is close enough to be worth
    // catching, but only next to a dark or light word so a line about the
    // scenery does not trip it.
    pattern:
      /\bumbras?\b|\bshadows?\b(?=.*\b(?:dark|light|invisible|lit)\b)|\bonly\s+(?:visible|seen)\s+in\s+the\s+light\b|\bhidden\s+in\s+the\s+dark\b/i,
  },
  {
    mechanic: 'sequence gate',
    // The gate is a door that opens on a repeated sequence of arrows.
    pattern:
      /\bsequence\s+gates?\b|\bsequence\s+doors?\b|\brepeat\s+the\s+(?:arrows?|sequence)\b|\bsame\s+arrows?\s+in\s+the\s+same\s+order\b|\barrow\s+sequence\b/i,
  },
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
    // A Signal Bridge is solid in one lane only, so a level with one asks
    // the courier to flip lanes to match it.
    if (object.type === 'block.bridge') mechanics.add('lane switching');
    if (object.type === 'glyph') mechanics.add('cipher letters');
    if (object.type === 'gate.cipher') mechanics.add('cipher gates');
    if (object.type === 'enemy.jammer') mechanics.add('static jammer');
    if (object.type === 'platform.moving') mechanics.add('moving platforms');
    if (object.type === 'checkpoint') mechanics.add('checkpoints');
    if (object.type === 'coin') mechanics.add('coins');
    if (object.type === 'item.cell') mechanics.add('signal cell');
    if (object.type === 'enemy.charger') mechanics.add('charger');
    if (object.type === 'block.dead') mechanics.add('dead wall');
    if (object.type === 'item.prism') mechanics.add('prism shard');
    if (object.type === 'enemy.twin') mechanics.add('twin drone');
    if (object.type === 'block.null') mechanics.add('null wall');
    if (object.type === 'item.echo') mechanics.add('echo cache');
    if (object.type === 'enemy.lag') mechanics.add('lag drone');
    if (object.type === 'block.flicker') mechanics.add('data block');
    if (object.type === 'item.spool') mechanics.add('rewind spool');
    if (object.type === 'enemy.tracker') mechanics.add('tracker');
    if (object.type === 'block.bridge') mechanics.add('signal bridge');
    if (object.type === 'item.flare') mechanics.add('flare');
    if (object.type === 'enemy.umbra') mechanics.add('umbra');
    if (object.type === 'block.sequence') mechanics.add('sequence gate');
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
