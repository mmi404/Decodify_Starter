import type { ThemeName } from '@/types';

/**
 * The channel guide: 5 channels, 8 level slots each.
 *
 * This module is the single source of truth for what a channel is. It holds
 * no level data (that lives in `src/levels/`), only the frame the levels
 * hang in: number, name, theme and palette.
 *
 * Pure data, no Phaser and no `@/` imports, so the level validator, the
 * solvability check and the unit tests can all use it in plain Node.
 */

/** How many level slots every channel has. */
export const SLOTS_PER_CHANNEL = 8;

/** A channel: one page of the level guide. */
export interface Channel {
  /** 1-based channel number. The channel guide shows it as `CH 01`. */
  number: number;
  /** Stable key, used in save data and in level ids. */
  key: string;
  /** Display name, e.g. `Green Glass`. */
  name: string;
  /** The theme every level on this channel uses by default. */
  theme: ThemeName;
  /** Accent colour, as a number for Phaser and a CSS string for text. */
  accent: number;
  accentCss: string;
  /** One line about the channel, shown on the level select header. */
  blurb: string;
}

/**
 * The five channels, in guide order.
 *
 * Channel 1 is the tutorial channel (Green Glass): it holds the two
 * test-pattern levels and the first real level. The channels after that are
 * Neon Dusk Strip, Chromatic Lag, VHS Rewind and the new Signal Blackout.
 */
export const CHANNEL_LIST: Channel[] = [
  {
    number: 1,
    key: 'lcd',
    name: 'Green Glass',
    theme: 'lcd',
    accent: 0x9bbc0f,
    accentCss: '#9bbc0f',
    blurb: 'A monochrome handset screen. Simple, steady, where every courier starts.',
  },
  {
    number: 2,
    key: 'neon',
    name: 'Neon Dusk Strip',
    theme: 'neon',
    accent: 0xff3d8b,
    accentCss: '#ff3d8b',
    blurb: 'An 80s coastal city after dark. Two lanes, one of them solid.',
  },
  {
    number: 3,
    key: 'glitch',
    name: 'Chromatic Lag',
    theme: 'glitch',
    accent: 0x00f0ff,
    accentCss: '#00f0ff',
    blurb: 'The picture arrives late and in pieces. Two words, one key.',
  },
  {
    number: 4,
    key: 'vhs',
    name: 'VHS Rewind',
    theme: 'vhs',
    accent: 0xff4fd8,
    accentCss: '#ff4fd8',
    blurb: 'Tape, tracking noise and a bridge that is only there on one colour.',
  },
  {
    number: 5,
    key: 'blackout',
    name: 'Signal Blackout',
    theme: 'blackout',
    accent: 0xffb347,
    accentCss: '#ffb347',
    blurb: 'The tower itself. No signal, no light, only what you remember.',
  },
];

/** The channel with this number, if it exists. */
export function channelByNumber(number: number): Channel | undefined {
  return CHANNEL_LIST.find((channel) => channel.number === number);
}

/** The channel with this key, if it exists. */
export function channelByKey(key: string): Channel | undefined {
  return CHANNEL_LIST.find((channel) => channel.key === key);
}

/**
 * The channel a level belongs to, taken from the level id.
 *
 * Level ids look like `3-4`: channel 3, slot 4. Ids that do not follow that
 * shape are not part of the channel guide (runtime levels, for example).
 */
export function channelOfLevelId(levelId: string): Channel | undefined {
  const match = /^(\d+)-(\d+)$/.exec(levelId);
  if (!match) return undefined;
  return channelByNumber(Number(match[1]));
}

/** The slot number a level id refers to (1-based), or undefined. */
export function slotOfLevelId(levelId: string): number | undefined {
  const match = /^(\d+)-(\d+)$/.exec(levelId);
  if (!match) return undefined;
  return Number(match[2]);
}

/**
 * The level id for a channel and slot, e.g. `channelSlotId(3, 4)` -> `3-4`.
 * Returns undefined when the slot is outside the channel.
 */
export function channelSlotId(channel: number, slot: number): string | undefined {
  if (!Number.isInteger(channel) || !Number.isInteger(slot)) return undefined;
  if (channel < 1 || slot < 1 || slot > SLOTS_PER_CHANNEL) return undefined;
  return `${channel}-${slot}`;
}

/** The `CH 03` style label used on cards and headers. */
export function channelLabel(channel: Channel): string {
  return `CH ${String(channel.number).padStart(2, '0')}`;
}
