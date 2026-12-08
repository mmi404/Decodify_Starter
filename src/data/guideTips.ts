/**
 * Authored Channel Guide tips for DJ Nibble.
 * Offline-safe coaching lines that update when the player selects a card.
 */

export interface GuideTip {
  /** Short booth headline under the DJ nameplate (keep short — booth is narrow). */
  headline: string;
  /** Optional status on its own line (e.g. LOCKED) so it never wraps into the tip body. */
  status?: string;
  /** 1–3 coaching lines shown in the tip panel. */
  lines: string[];
}

const DEFAULT_TIP: GuideTip = {
  headline: 'Pick a channel',
  lines: [
    'Arrows pick a broadcast. Enter tunes in.',
    'Clear a channel to unlock the next.',
    'Press U if the judges need every door open.',
  ],
};

const TIPS: Record<string, GuideTip> = {
  '1-1': {
    headline: 'Test Pattern A',
    lines: [
      'Warm Up teaches move, jump, and stomp.',
      'Stomp the purple static blobs for points.',
      'Reach the uplink flag to clear the channel.',
    ],
  },
  '1-2': {
    headline: 'Test Pattern B',
    lines: [
      'Color Bars adds springs and moving platforms.',
      'Drop through one-ways with Down when you need to.',
      'Still a tutorial — breathe, then tune deeper.',
    ],
  },
  '2-1': {
    headline: 'Green Glass',
    lines: [
      'Collect floating letters to spell PING.',
      'The cipher gate opens when you can spell it.',
      'Watch for Glitch Walkers — they blink after a pink flash.',
    ],
  },
  '2-2': {
    headline: 'Neon Dusk Strip',
    lines: [
      'Press C to flip pink and teal lanes.',
      'A Static Jammer near you blocks the flip — stomp it.',
      'Touch a relay antenna to save your letters and time.',
    ],
  },
  '2-3': {
    headline: 'Chromatic Lag',
    lines: [
      'Spell CODE, then DECODE — letters are shared.',
      'Flip mid-climb; drop glitch walkers off band blocks.',
      'Two antennas. Rage lane is optional coins only.',
    ],
  },
  '2-4': {
    headline: 'VHS Rewind',
    lines: [
      'Finale: spell TAPE, then REWIND.',
      'Lane blocks hang over a gap — flip with care.',
      'Jammer over spikes. Two relays. Bring the signal home.',
    ],
  },
};

const LOCKED_LINES = [
  'That channel is still scrambled.',
  'Clear the previous broadcast first.',
  'Or press U to unlock every channel.',
];

/** Tip for a selected level card. Locked cards get scramble coaching. */
export function tipForLevel(levelId: string, locked: boolean): GuideTip {
  const base = TIPS[levelId] ?? DEFAULT_TIP;
  if (locked) {
    return {
      headline: base.headline,
      status: 'LOCKED',
      lines: LOCKED_LINES,
    };
  }
  return base;
}
