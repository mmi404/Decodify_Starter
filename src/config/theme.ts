import type { Theme, ThemeName } from '@/types';

/**
 * Visual themes. A level picks one with `"theme": "cave"`.
 *
 * Colours are plain numbers so you can pass them straight to Phaser.
 * Add a theme here and it is instantly usable in any level JSON.
 */
export const THEMES: Record<ThemeName, Theme> = {
  // TODO(workshop): add your own theme here (challenge 7).
  meadow: {
    sky: 0x7dc4e8,
    hillFar: 0x9fd39a,
    hillNear: 0x6fb56a,
    cloud: 0xf6fbff,
    accent: 0x3f8f4a,
  },
  cave: {
    sky: 0x191a2b,
    hillFar: 0x2b2d46,
    hillNear: 0x3a3d5c,
    cloud: 0x4b4e73,
    accent: 0x8f7bd8,
  },
  dusk: {
    sky: 0x3b2b57,
    hillFar: 0x5b3f74,
    hillNear: 0x7c4f7e,
    cloud: 0xf0b8a8,
    accent: 0xe38f5c,
  },

  /* ---- Signal Lost channels ---- */

  /** CH 01 Green Glass: an early-2000s monochrome handset screen. */
  lcd: {
    sky: 0x9bbc0f,
    hillFar: 0x8bac0f,
    hillNear: 0x6f9a2a,
    cloud: 0x8bac0f,
    accent: 0x0f380f,
    style: 'lcd',
    tile: { top: 0x306230, fill: 0x0f380f, edge: 0x8bac0f },
  },
  /** CH 02 Neon Dusk Strip: an 80s neon coastal city at dusk. */
  neon: {
    sky: 0x2b1b4f,
    hillFar: 0x4a2a6e,
    hillNear: 0x1d1238,
    cloud: 0xff3d8b,
    accent: 0xffc857,
    style: 'neon',
    tile: { top: 0x19e3d0, fill: 0x241640, edge: 0xff3d8b },
  },
  /** CH 03 Chromatic Lag: Gen Z glitchcore / Y2K. */
  glitch: {
    sky: 0x1a0b2e,
    hillFar: 0x2d1550,
    hillNear: 0x120722,
    cloud: 0x00f0ff,
    accent: 0xc6ff00,
    style: 'glitch',
    tile: { top: 0xff2e93, fill: 0x1f0f38, edge: 0x00f0ff },
  },
  /** CH 04 VHS Rewind: dark teal and magenta vaporwave tape. */
  vhs: {
    sky: 0x07141c,
    hillFar: 0x0d2b36,
    hillNear: 0x0a1f29,
    cloud: 0x2ee6d6,
    accent: 0xff4fd8,
    style: 'vhs',
    tile: { top: 0xff4fd8, fill: 0x0f2a34, edge: 0x2ee6d6 },
  },
  /** CH 05 Signal Blackout: the tower in the dark, lit only by emergency amber. */
  blackout: {
    sky: 0x0a0a12,
    hillFar: 0x1a1526,
    hillNear: 0x0d0b16,
    cloud: 0xffb347,
    accent: 0xffb347,
    style: 'blackout',
    tile: { top: 0xffb347, fill: 0x16121f, edge: 0xff7043 },
  },
};

export function resolveTheme(name?: string): Theme {
  if (name && name in THEMES) return THEMES[name as ThemeName];
  return THEMES.meadow;
}

/**
 * Channel-guide metadata: the TV-channel framing used by Level Select.
 *
 * The real source of truth is `src/channels/channels.ts`; this map only
 * exists so a theme can be looked up by name. The three starter themes are
 * not channels of the guide: they are the "test pattern" look.
 */
const TEST_PATTERN = { number: 'CH 00', name: 'TEST PATTERN', accent: 0xffd166, accentCss: '#ffd166' };

export const CHANNELS: Record<
  ThemeName,
  { number: string; name: string; accent: number; accentCss: string }
> = {
  meadow: TEST_PATTERN,
  cave: TEST_PATTERN,
  dusk: TEST_PATTERN,
  lcd: { number: 'CH 01', name: 'GREEN GLASS', accent: 0x9bbc0f, accentCss: '#9bbc0f' },
  neon: { number: 'CH 02', name: 'NEON DUSK STRIP', accent: 0xff3d8b, accentCss: '#ff3d8b' },
  glitch: { number: 'CH 03', name: 'CHROMATIC LAG', accent: 0x00f0ff, accentCss: '#00f0ff' },
  vhs: { number: 'CH 04', name: 'VHS REWIND', accent: 0xff4fd8, accentCss: '#ff4fd8' },
  blackout: { number: 'CH 05', name: 'SIGNAL BLACKOUT', accent: 0xffb347, accentCss: '#ffb347' },
};
