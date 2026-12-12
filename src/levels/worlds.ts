import level11 from './channel1/1-1.json';
import level12 from './channel1/1-2.json';
import level13 from './channel1/1-3.json';
import level14 from './channel1/1-4.json';
import level15 from './channel1/1-5.json';
import level16 from './channel1/1-6.json';
import level17 from './channel1/1-7.json';
import level18 from './channel1/1-8.json';
import level21 from './channel2/2-1.json';
import level22 from './channel2/2-2.json';
import level23 from './channel2/2-3.json';
import level24 from './channel2/2-4.json';
import level25 from './channel2/2-5.json';
import level26 from './channel2/2-6.json';
import level27 from './channel2/2-7.json';
import level28 from './channel2/2-8.json';
import level31 from './channel3/3-1.json';
import level32 from './channel3/3-2.json';
import level33 from './channel3/3-3.json';
import level34 from './channel3/3-4.json';
import level35 from './channel3/3-5.json';
import level36 from './channel3/3-6.json';
import level37 from './channel3/3-7.json';
import level38 from './channel3/3-8.json';
import level41 from './channel4/4-1.json';
import level42 from './channel4/4-2.json';
import level43 from './channel4/4-3.json';
import level44 from './channel4/4-4.json';
import level45 from './channel4/4-5.json';
import level46 from './channel4/4-6.json';
import level47 from './channel4/4-7.json';
import level48 from './channel4/4-8.json';
import level51 from './channel5/5-1.json';
import level52 from './channel5/5-2.json';
import level53 from './channel5/5-3.json';
import level54 from './channel5/5-4.json';
import level55 from './channel5/5-5.json';
import level56 from './channel5/5-6.json';
import level57 from './channel5/5-7.json';
import level58 from './channel5/5-8.json';
import { CHANNEL_LIST, SLOTS_PER_CHANNEL, type Channel } from '@/channels/channels';
import type { LevelDef } from '@/types';

/**
 * The level registry.
 *
 * To add a level:
 *   1. copy a channel's `_template.json` to that channel's folder
 *   2. import it below
 *   3. add it to the channel's `levels` array
 *
 * That is the whole process. Level select, progression, saving, milestones
 * and the solvability check pick it up.
 */

/** One slot of a channel: either a level or an empty "coming soon" slot. */
export interface ChannelSlot {
  /** 1-based slot number within the channel. */
  slot: number;
  /** The level in this slot, when one exists. */
  level?: LevelDef;
}

/** A channel with its level slots filled in. */
export interface ChannelWithSlots {
  channel: Channel;
  slots: ChannelSlot[];
}

/**
 * The levels of each channel, in slot order.
 *
 * The key is the channel number. A channel may list fewer levels than it has
 * slots: the missing slots show as "coming soon".
 */
const CHANNEL_LEVELS: Record<number, LevelDef[]> = {
  // CH 01 Green Glass: the two test-pattern levels and the first real level,
  // then the five Green Glass levels that introduce the Signal Cell, the
  // Charger and the Dead Channel Wall.
  1: [
    level11 as unknown as LevelDef,
    level12 as unknown as LevelDef,
    level13 as unknown as LevelDef,
    level14 as unknown as LevelDef,
    level15 as unknown as LevelDef,
    level16 as unknown as LevelDef,
    level17 as unknown as LevelDef,
    level18 as unknown as LevelDef,
  ],
  // CH 02 Neon Dusk Strip: the lane tutorial, then the seven levels that
  // introduce the Prism Shard, the Twin Drone and the Null Wall.
  2: [
    level21 as unknown as LevelDef,
    level22 as unknown as LevelDef,
    level23 as unknown as LevelDef,
    level24 as unknown as LevelDef,
    level25 as unknown as LevelDef,
    level26 as unknown as LevelDef,
    level27 as unknown as LevelDef,
    level28 as unknown as LevelDef,
  ],
  // CH 03 Chromatic Lag: the lag tutorial, then the levels that introduce the
  // Echo Cache, the Lag Drone and the Data Block.
  3: [
    level31 as unknown as LevelDef,
    level32 as unknown as LevelDef,
    level33 as unknown as LevelDef,
    level34 as unknown as LevelDef,
    level35 as unknown as LevelDef,
    level36 as unknown as LevelDef,
    level37 as unknown as LevelDef,
    level38 as unknown as LevelDef,
  ],
  // CH 04 VHS Rewind: the rewind tutorial, then the levels that introduce the
  // Rewind Spool, the Tracker and the Signal Bridge.
  4: [
    level41 as unknown as LevelDef,
    level42 as unknown as LevelDef,
    level43 as unknown as LevelDef,
    level44 as unknown as LevelDef,
    level45 as unknown as LevelDef,
    level46 as unknown as LevelDef,
    level47 as unknown as LevelDef,
    level48 as unknown as LevelDef,
  ],
  // CH 05 Signal Blackout: the blackout tutorial, then the levels that
  // introduce the Flare, the Umbra and the Sequence Gate, and the finale.
  5: [
    level51 as unknown as LevelDef,
    level52 as unknown as LevelDef,
    level53 as unknown as LevelDef,
    level54 as unknown as LevelDef,
    level55 as unknown as LevelDef,
    level56 as unknown as LevelDef,
    level57 as unknown as LevelDef,
    level58 as unknown as LevelDef,
  ],
};

/**
 * The channel guide: every channel, every slot, in guide order.
 *
 * Slot N of a channel is the Nth entry of that channel's level list. Empty
 * slots come after the authored levels, so adding a level at the end of the
 * list fills the next empty slot.
 */
export function channelGuide(): ChannelWithSlots[] {
  return CHANNEL_LIST.map((channel) => {
    const levels = CHANNEL_LEVELS[channel.number] ?? [];
    const slots: ChannelSlot[] = [];
    for (let slot = 1; slot <= SLOTS_PER_CHANNEL; slot++) {
      slots.push({ slot, level: levels[slot - 1] });
    }
    return { channel, slots };
  });
}

/** The guide entry for one channel number, if it exists. */
export function channelGuideEntry(channelNumber: number): ChannelWithSlots | undefined {
  return channelGuide().find((entry) => entry.channel.number === channelNumber);
}

/**
 * Every authored level, in guide order (channel by channel, slot by slot).
 * Empty slots are not included.
 */
export function allLevels(): LevelDef[] {
  return channelGuide().flatMap((entry) =>
    entry.slots.flatMap((slot) => (slot.level ? [slot.level] : [])),
  );
}

/** The id of the last authored level, or undefined when there is none. */
export function finalLevelId(): string | undefined {
  const levels = allLevels();
  return levels[levels.length - 1]?.id;
}

/** The level in a given channel and slot, if it exists. */
export function levelAt(channelNumber: number, slot: number): LevelDef | undefined {
  return channelGuideEntry(channelNumber)?.slots[slot - 1]?.level;
}

/**
 * Levels built at runtime (for example, generated by an AI or a level editor).
 * They are looked up by `getLevel`, so you can start one with
 * `scene.start('Game', { levelId })`, but they do not appear in level select
 * unless you also add them to `CHANNEL_LEVELS` above.
 */
const runtimeLevels = new Map<string, LevelDef>();

/** Register a level that was built at runtime. Replaces any level with the same id. */
export function registerLevel(level: LevelDef): void {
  runtimeLevels.set(level.id, level);
}

export function getLevel(id: string): LevelDef | undefined {
  return allLevels().find((level) => level.id === id) ?? runtimeLevels.get(id);
}

/**
 * The next level in guide order.
 *
 * Only an *authored* level counts. An empty slot is skipped, so "next level"
 * never points at a "coming soon" slot. After the last authored level there
 * is no next level, and that is where the ending screen belongs.
 */
export function nextLevel(id: string): LevelDef | undefined {
  const levels = allLevels();
  const index = levels.findIndex((level) => level.id === id);
  if (index < 0) return undefined;
  return levels[index + 1];
}

/**
 * The level before this one in guide order, if any.
 */
export function previousLevel(id: string): LevelDef | undefined {
  const levels = allLevels();
  const index = levels.findIndex((level) => level.id === id);
  if (index <= 0) return undefined;
  return levels[index - 1];
}

/** The 1-based position of a level in guide order, or 0 when it is unknown. */
export function levelNumber(id: string): number {
  return allLevels().findIndex((level) => level.id === id) + 1;
}

/** How many levels exist in total (not counting empty slots). */
export function levelCount(): number {
  return allLevels().length;
}
