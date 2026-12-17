/**
 * Authored Channel Guide tips for Puku.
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
  '1-3': {
    headline: 'Green Glass',
    lines: [
      'Collect floating letters to spell PING.',
      'The cipher gate opens when you can spell it.',
      'Watch for Glitch Walkers — they blink after a pink flash.',
    ],
  },
  '1-4': {
    headline: 'Charge Up',
    lines: [
      'The green cell is a signal cell. Grab it.',
      'Overdrive: you run faster and jump higher.',
      'A wide gap needs that speed. Cell first, then jump.',
    ],
  },
  '1-5': {
    headline: 'The Charger',
    lines: [
      'The pink drone flashes before it dashes.',
      'That flash is your cue: step aside or jump it.',
      'Never run at it head on. Wait, then move.',
    ],
  },
  '1-6': {
    headline: 'Dead Wall',
    lines: [
      'The grey wall is dead pixels. It is solid.',
      'Overdrive burns it open. Get the cell first.',
      'An open wall stays open. Do not waste the cell.',
    ],
  },
  '1-7': {
    headline: 'Relay Race',
    lines: [
      'Cell first, drone second, dead wall last.',
      'The shield takes one hit from an enemy, not spikes or pits. Scout before you dash.',
      'Three antennas. Use them all.',
    ],
  },
  '1-8': {
    headline: 'Blackout',
    lines: [
      'Everything at once: cell, drones, dead walls.',
      'Two walls to burn. One cell to burn them.',
      'The longest run on this channel. Take your time.',
    ],
  },
  '2-1': {
    headline: 'Neon Dusk Strip',
    lines: [
      'Press C to flip pink and teal lanes.',
      'A Static Jammer near you blocks the flip — stomp it.',
      'Touch a relay antenna to save your letters and time.',
    ],
  },
  '2-2': {
    headline: 'Refraction',
    lines: [
      'The prism shard swaps your lane when you touch it.',
      'A shard works even where the flip is jammed.',
      'One shard on this run. Do not walk past it.',
    ],
  },
  '2-3': {
    headline: 'Shell Game',
    lines: [
      'The twin drone is armour in this lane.',
      'Swap lanes and the shell pops open. Then stomp it.',
      'The other drone is armoured the other way round.',
    ],
  },
  '2-4': {
    headline: 'Dead Signal',
    lines: [
      'The null wall is solid in both lanes.',
      'Close to it, the flip does nothing at all.',
      'The shard still flips there. Set your lane early.',
    ],
  },
  '2-5': {
    headline: 'Crossfade',
    lines: [
      'Two shards and three twin drones on this run.',
      'The shard opens a shell. The shell guards a shard.',
      'Set your lane before the static.',
    ],
  },
  '2-6': {
    headline: 'Static Split',
    lines: [
      'Open the shells before the null wall. After it, C is dead.',
      'The shard flips inside the jam. Keep one spare.',
      'Two null walls. Two antennae. Pick your moments.',
    ],
  },
  '2-7': {
    headline: 'Hard Mix',
    lines: [
      'Everything at once: shards, twin drones, static.',
      'Open the shells before the null walls. Always.',
      'Three shards. Use every one of them.',
    ],
  },
  '2-8': {
    headline: 'The Strip',
    lines: [
      'The finale: four null walls, five twin drones.',
      'Shells before walls. Shards before jammers.',
      'The longest run on the channel. Take your time.',
    ],
  },
  '3-1': {
    headline: 'Chromatic Lag',
    lines: [
      'Spell CODE, then DECODE — letters are shared.',
      'Flip mid-climb; drop glitch walkers off band blocks.',
      'Two antennas. Rage lane is optional coins only.',
    ],
  },
  '3-2': {
    headline: 'Echo Cache',
    lines: [
      'The echo cache drops a copy of you.',
      'It stands where you stood, then fades away.',
      'Nothing hunts you yet. Just watch the copy.',
    ],
  },
  '3-3': {
    headline: 'Delayed Reaction',
    lines: [
      'The lag drone goes where you were a moment ago.',
      'Keep moving and it never catches up.',
      'Three of them. Do not stand still.',
    ],
  },
  '3-4': {
    headline: 'Broken Frame',
    lines: [
      'The data block opens on the beat.',
      'Watch the glow, then walk through it.',
      'It never closes while you are standing on it.',
    ],
  },
  '3-5': {
    headline: 'Bait',
    lines: [
      'Drop an echo and the lag drone chases the copy.',
      'The decoy pulls it away from you.',
      'Two caches, two lag drones.',
    ],
  },
  '3-6': {
    headline: 'Stuttered Door',
    lines: [
      'The data block opens on the beat.',
      'The lag drone does not wait for the beat.',
      'Three relays. Pick your moment.',
    ],
  },
  '3-7': {
    headline: 'Worse Mix',
    lines: [
      'Echo, lag drone and data block, all at once.',
      'Set the order: copy, then door, then run.',
      'The beat does not wait for you.',
    ],
  },
  '3-8': {
    headline: 'The Long Lag',
    lines: [
      'The finale: the longest run on the channel.',
      'Echo, lag drone and data block, all together.',
      'Five relays. Take your time.',
    ],
  },
  '4-1': {
    headline: 'VHS Rewind',
    lines: [
      'Finale: spell TAPE, then REWIND.',
      'Lane blocks hang over a gap — flip with care.',
      'Jammer over spikes. Two relays. Bring the signal home.',
    ],
  },
  '4-2': {
    headline: 'Take Two',
    lines: [
      'A tape spool banks a rewind. Pick it up.',
      'Press X to snap back to the last antenna.',
      'The letter is on the ledge. Go back for it.',
    ],
  },
  '4-3': {
    headline: 'Tracking Noise',
    lines: [
      'The tracker dives while you run.',
      'Stop moving and it crawls along the floor.',
      'A crawling one cannot hurt you. Jump on it.',
    ],
  },
  '4-4': {
    headline: 'One Colour',
    lines: [
      'That tape is only there on one colour.',
      'Press C until the bridge matches your lane.',
      'Stand on it and it retunes to follow you.',
    ],
  },
  '4-5': {
    headline: 'Second Run',
    lines: [
      'Run to the spool, then stop for the tracker.',
      'It crawls low. Jump on it, then press X.',
      'Two spools on this run. Use them both.',
    ],
  },
  '4-6': {
    headline: 'Dropout',
    lines: [
      'Three bridges, each on a different lane.',
      'Flip for the bridge, stop for the tracker.',
      'Bank the spool before the last stretch.',
    ],
  },
  '4-7': {
    headline: 'Head Switch',
    lines: [
      'Four bridges, four lanes, and trackers.',
      'SWITCH is the word. The last letter is behind you.',
      'Press X and snap back for it.',
    ],
  },
  '4-8': {
    headline: 'Take It Back',
    lines: [
      'The finale: five bridges, five lanes.',
      'REWIND is the word. Take it back to the start.',
      'The longest run on the channel. Take your time.',
    ],
  },
  '5-1': {
    headline: 'Dark',
    lines: [
      'The tower has no light. Pick up a flare.',
      'A flare burns for a few seconds, then it is gone.',
      'You always keep a small glow. You are never blind.',
    ],
  },
  '5-2': {
    headline: 'Something In It',
    lines: [
      'The umbra hides in the dark. Light it and it appears.',
      'Only a lit umbra can be stomped.',
      'It crawls slowly. You choose when you meet it.',
    ],
  },
  '5-3': {
    headline: 'The Door',
    lines: [
      'The door shows arrows, with a number under each.',
      'Press the numbers in the same order.',
      'A wrong arrow starts it over. No harm done.',
    ],
  },
  '5-4': {
    headline: 'Low Signal',
    lines: [
      'A dead wall and a sequence gate on one floor.',
      'The overdrive burns the wall. The arrows open the door.',
      'Take the signal cell before the dead wall.',
    ],
  },
  '5-5': {
    headline: 'Both Ways',
    lines: [
      'Two kinds of wall, two kinds of answer.',
      'Burn what burns. Count what counts.',
      'Keep a flare in your pocket for the dark.',
    ],
  },
  '5-6': {
    headline: 'Dropout',
    lines: [
      'Every kind of wall on one floor.',
      'The dead wall burns, the sequence gate counts.',
      'Light first. The dark is not your enemy.',
    ],
  },
  '5-7': {
    headline: 'Long Blackout',
    lines: [
      'The long run. You will need every flare.',
      'Keep the light ahead of you, never behind.',
      'Five dead walls, six doors, seven umbras.',
    ],
  },
  '5-8': {
    headline: 'Last Light',
    lines: [
      'The finale: the longest run in the game.',
      'Everything the tower has, all on one floor.',
      'Bring the signal home, courier.',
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
