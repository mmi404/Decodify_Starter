import { channelOfLevelId } from '@/channels/channels';

/**
 * Milestones: achievements in the spirit of Clash of Clans.
 *
 * A milestone is a data-driven goal with tiers. The player earns it by
 * doing something in the game (clearing levels, finishing a channel,
 * collecting coins, stomping enemies, clearing a level without dying).
 *
 * This module holds the *definition* of every milestone and the pure logic
 * that turns the player's stats into progress. It has no Phaser and no `@/`
 * imports, so the whole thing is unit tested in plain Node.
 *
 * Adding a milestone: add one entry to `MILESTONES`. Nothing else changes.
 */

/** The kind of thing a milestone counts. */
export type MilestoneMetric =
  /** Levels cleared (any level, each level counted once). */
  | 'levelsCleared'
  /** Channels fully completed (all authored slots of a channel cleared). */
  | 'channelsCompleted'
  /** Total stars earned (see `starsFor`). */
  | 'stars'
  /** Total coins collected across all clears. */
  | 'coins'
  /** Enemies stomped. */
  | 'stomps'
  /** Levels cleared without dying. */
  | 'noDeathClears'
  /** Cipher gates opened. */
  | 'gatesOpened'
  /** Levels cleared under par time. */
  | 'parClears'
  /** Longest streak of levels cleared without dying. */
  | 'deathlessStreak'
  /** Signal Cells picked up. */
  | 'cellsCollected'
  /** Dead Channel Walls burned open. */
  | 'wallsBurned'
  /** Charger drones stomped. */
  | 'chargersStomped'
  /** Prism Shards picked up. */
  | 'prismsCollected'
  /** Twin Drones stomped after their shell was opened. */
  | 'twinsStomped'
  /** Null Walls passed (the courier got through their jam radius). */
  | 'nullsPassed'
  /** Echo Caches picked up. */
  | 'echoesCollected'
  /** Lag Drones stomped. */
  | 'lagDronesStomped'
  /** Data Blocks the courier got through while they were open. */
  | 'flickersPassed'
  /** Rewind Spools picked up. */
  | 'spoolsCollected'
  /** Rewinds spent to snap back to an antenna. */
  | 'rewindsUsed'
  /** Trackers stomped. */
  | 'trackersStomped'
  /** Signal Bridges crossed and retuned. */
  | 'bridgesCrossed'
  /** Flares picked up. */
  | 'flaresCollected'
  /** Umbras stomped while they were lit. */
  | 'umbrasStomped'
  /** Sequence Gates opened. */
  | 'sequencesOpened'
  /** Every level in the game cleared, without dying on any of them. */
  | 'perfectRun';

/** One tier of a milestone. */
export interface MilestoneTier {
  /** The value of the metric needed for this tier. */
  at: number;
  /** Name of the tier, e.g. `Bronze`. */
  name: string;
  /** The line Puku says when the tier is reached. */
  blurb: string;
}

/** A milestone: a metric, a name and one or more tiers. */
export interface Milestone {
  /** Stable key, used in the save file. */
  id: string;
  /** Display name. */
  name: string;
  /** What the player has to do, in one line. */
  description: string;
  /** Which number counts. */
  metric: MilestoneMetric;
  /** The tiers, in ascending order. */
  tiers: MilestoneTier[];
  /** Icon glyph shown on the milestones screen. */
  icon: string;
}

/**
 * Every milestone in the game.
 *
 * Tiers are ascending; the highest tier is the goal. A milestone with one
 * tier is a simple boolean goal.
 */
export const MILESTONES: Milestone[] = [
  {
    id: 'first-signal',
    name: 'First Signal',
    description: 'Clear your first level.',
    metric: 'levelsCleared',
    icon: '📡',
    tiers: [
      { at: 1, name: 'On Air', blurb: 'One channel back on the air. That is a start.' },
    ],
  },
  {
    id: 'courier',
    name: 'Courier',
    description: 'Clear 5 levels.',
    metric: 'levelsCleared',
    icon: '📦',
    tiers: [
      { at: 3, name: 'Runner', blurb: 'Three broadcasts delivered. The tower is talking.' },
      { at: 5, name: 'Courier', blurb: 'Five delivered. You are the one they wait for.' },
      { at: 10, name: 'Lead Courier', blurb: 'Ten broadcasts. The queue is yours now.' },
    ],
  },
  {
    id: 'signal-restore',
    name: 'Signal Restore',
    description: 'Clear 25 levels.',
    metric: 'levelsCleared',
    icon: '🗼',
    tiers: [
      { at: 15, name: 'Technician', blurb: 'Fifteen. The lights are coming back on.' },
      { at: 25, name: 'Engineer', blurb: 'Twenty-five broadcasts. Half the tower is yours.' },
      { at: 40, name: 'Chief Engineer', blurb: 'Forty. The whole tower answers to you now.' },
    ],
  },
  {
    id: 'green-glass',
    name: 'Green Glass',
    description: 'Complete a whole channel.',
    metric: 'channelsCompleted',
    icon: '🟩',
    tiers: [
      { at: 1, name: 'One Full Channel', blurb: 'A complete channel, top to bottom. That is the job.' },
      { at: 3, name: 'Three Channels', blurb: 'Three channels fully restored.' },
      { at: 5, name: 'Every Channel', blurb: 'All five channels. The tower is back on air.' },
    ],
  },
  {
    id: 'star-collector',
    name: 'Star Collector',
    description: 'Earn stars on your levels.',
    metric: 'stars',
    icon: '⭐',
    tiers: [
      { at: 5, name: 'Five Stars', blurb: 'Five stars. Puku is taking notes.' },
      { at: 15, name: 'Fifteen Stars', blurb: 'Fifteen stars and counting.' },
      { at: 40, name: 'Star Collector', blurb: 'Forty stars. The guide is covered in them.' },
    ],
  },
  {
    id: 'coin-counter',
    name: 'Coin Counter',
    description: 'Collect coins.',
    metric: 'coins',
    icon: '🪙',
    tiers: [
      { at: 25, name: 'Pocket Change', blurb: 'Twenty-five coins. The jukebox is fed.' },
      { at: 100, name: 'Coin Counter', blurb: 'A hundred coins. Puku counts them twice.' },
      { at: 250, name: 'Treasurer', blurb: 'Two hundred and fifty. Put it in the vault.' },
    ],
  },
  {
    id: 'stomp-master',
    name: 'Stomp Master',
    description: 'Stomp enemies.',
    metric: 'stomps',
    icon: '👢',
    tiers: [
      { at: 10, name: 'Trample', blurb: 'Ten stomps. They will remember your boots.' },
      { at: 40, name: 'Stomp Master', blurb: 'Forty. Static does not stand a chance.' },
      { at: 100, name: 'Crusher', blurb: 'A hundred. Nothing walks upright near you.' },
    ],
  },
  {
    id: 'flawless',
    name: 'Flawless',
    description: 'Clear levels without dying.',
    metric: 'noDeathClears',
    icon: '🛡️',
    tiers: [
      { at: 1, name: 'Untouched', blurb: 'One level, not a scratch. Clean work.' },
      { at: 5, name: 'Flawless', blurb: 'Five clean clears. The tower never saw you.' },
      { at: 15, name: 'Ghost', blurb: 'Fifteen. You are not even on the footage.' },
    ],
  },
  {
    id: 'unbroken',
    name: 'Unbroken',
    description: 'Clear levels in a row without dying.',
    metric: 'deathlessStreak',
    icon: '🔥',
    tiers: [
      { at: 3, name: 'On a Roll', blurb: 'Three in a row, no deaths. Do not stop now.' },
      { at: 8, name: 'Unbroken', blurb: 'Eight in a row. The streak is the run.' },
    ],
  },
  {
    id: 'codebreaker',
    name: 'Codebreaker',
    description: 'Open cipher gates.',
    metric: 'gatesOpened',
    icon: '🔓',
    tiers: [
      { at: 3, name: 'Cypher', blurb: 'Three gates open. The words are yours.' },
      { at: 10, name: 'Codebreaker', blurb: 'Ten gates. Nothing encrypted stops you.' },
    ],
  },
  {
    id: 'speed-demon',
    name: 'Speed Demon',
    description: 'Clear levels under the par time.',
    metric: 'parClears',
    icon: '⚡',
    tiers: [
      { at: 1, name: 'On Time', blurb: 'Under par once. The clock is on your side.' },
      { at: 5, name: 'Speed Demon', blurb: 'Five par clears. Puku can barely keep up.' },
      { at: 15, name: 'Blink', blurb: 'Fifteen. That was too fast to watch.' },
    ],
  },
  {
    id: 'green-glass-channel',
    name: 'Home Channel',
    description: 'Clear the first three levels of Green Glass.',
    metric: 'levelsCleared',
    icon: '🟢',
    tiers: [
      { at: 3, name: 'Test Pattern Cleared', blurb: 'The test pattern is gone. That is the whole job.' },
    ],
  },
  {
    id: 'regular',
    name: 'Regular',
    description: 'Clear levels often.',
    metric: 'levelsCleared',
    icon: '📅',
    tiers: [
      { at: 2, name: 'Two Down', blurb: 'Two levels done. Keep the streak going.' },
      { at: 8, name: 'Eight Down', blurb: 'Eight broadcasts. The tower knows your voice.' },
      { at: 20, name: 'Twenty Down', blurb: 'Twenty. There is no off switch on you.' },
    ],
  },
  {
    id: 'channel-two',
    name: 'Dusk Runner',
    description: 'Clear the Neon Dusk Strip channel.',
    metric: 'channelsCompleted',
    icon: '🌆',
    tiers: [
      { at: 2, name: 'Past Dusk', blurb: 'Two channels restored. The city is talking again.' },
    ],
  },
  {
    id: 'deep-freeze',
    name: 'Deep Freeze',
    description: 'Clear levels without dying, in a row.',
    metric: 'deathlessStreak',
    icon: '🧊',
    tiers: [
      { at: 1, name: 'Cold Start', blurb: 'One clean run. That is how it starts.' },
      { at: 5, name: 'Deep Freeze', blurb: 'Five in a row, not a scratch. The static freezes too.' },
    ],
  },
  {
    id: 'overdrive',
    name: 'Overdrive',
    description: 'Pick up Signal Cells.',
    metric: 'cellsCollected',
    icon: '🔋',
    tiers: [
      { at: 1, name: 'Powered Up', blurb: 'One signal cell. Everything is a little faster now.' },
      { at: 5, name: 'Overdrive', blurb: 'Five cells. The overdrive is becoming a habit.' },
      { at: 12, name: 'Full Charge', blurb: 'Twelve cells. You never run on empty any more.' },
    ],
  },
  {
    id: 'breaker',
    name: 'Signal Breaker',
    description: 'Burn open Dead Channel Walls.',
    metric: 'wallsBurned',
    icon: '🧱',
    tiers: [
      { at: 1, name: 'First Breach', blurb: 'One wall burned open. Dead pixels are just pixels now.' },
      { at: 4, name: 'Breaker', blurb: 'Four walls open. The dead channel is a shortcut now.' },
      { at: 10, name: 'Demolition', blurb: 'Ten walls. Puku did not hear half of them.' },
    ],
  },
  {
    id: 'dodger',
    name: 'Dodger',
    description: 'Stomp Charger drones.',
    metric: 'chargersStomped',
    icon: '🛩️',
    tiers: [
      { at: 1, name: 'First Dodge', blurb: 'One drone down. You read the wind-up.' },
      { at: 5, name: 'Dodger', blurb: 'Five drones. They never reach you.' },
      { at: 15, name: 'Untouchable', blurb: 'Fifteen. The dash is always too slow for you.' },
    ],
  },
  {
    id: 'refraction',
    name: 'Refraction',
    description: 'Pick up Prism Shards.',
    metric: 'prismsCollected',
    icon: '💎',
    tiers: [
      { at: 1, name: 'First Refraction', blurb: 'One shard. The lane bends for you now.' },
      { at: 5, name: 'Refraction', blurb: 'Five shards. You flip where nothing else can.' },
      { at: 12, name: 'Full Spectrum', blurb: 'Twelve shards. The strip is made of glass.' },
    ],
  },
  {
    id: 'shell-game',
    name: 'Shell Game',
    description: 'Stomp Twin Drones with their shell open.',
    metric: 'twinsStomped',
    icon: '🪐',
    tiers: [
      { at: 1, name: 'Shell Cracked', blurb: 'One twin down. You opened it first.' },
      { at: 5, name: 'Shell Game', blurb: 'Five twins. The armour never fooled you twice.' },
      { at: 15, name: 'Unarmoured', blurb: 'Fifteen. You read every shell before it closed.' },
    ],
  },
  {
    id: 'dead-zone',
    name: 'Dead Zone',
    description: 'Get through Null Walls.',
    metric: 'nullsPassed',
    icon: '🕳️',
    tiers: [
      { at: 1, name: 'Into the Null', blurb: 'One null wall behind you. You kept the lane.' },
      { at: 4, name: 'Dead Zone', blurb: 'Four null walls. The flip was never lost.' },
      { at: 10, name: 'Null Runner', blurb: 'Ten. The jam never got the better of you.' },
    ],
  },
  {
    id: 'echo-chamber',
    name: 'Echo Chamber',
    description: 'Pick up Echo Caches.',
    metric: 'echoesCollected',
    icon: '🪞',
    tiers: [
      { at: 1, name: 'Double Take', blurb: 'One echo cache. There are two of you now.' },
      { at: 5, name: 'Echo Chamber', blurb: 'Five decoys. The drone never caught the real one.' },
      { at: 12, name: 'Afterimage', blurb: 'Twelve. Your trail is longer than the drone.' },
    ],
  },
  {
    id: 'delayed-reaction',
    name: 'Delayed Reaction',
    description: 'Stomp Lag Drones.',
    metric: 'lagDronesStomped',
    icon: '🛸',
    tiers: [
      { at: 1, name: 'Now', blurb: 'One drone down. It never saw you coming.' },
      { at: 5, name: 'Delayed Reaction', blurb: 'Five. You are always ahead of the picture.' },
      { at: 15, name: 'Future Tense', blurb: 'Fifteen. The drone only ever arrives late.' },
    ],
  },
  {
    id: 'broken-frame',
    name: 'Broken Frame',
    description: 'Get through Data Blocks.',
    metric: 'flickersPassed',
    icon: '🧊',
    tiers: [
      { at: 1, name: 'One Frame', blurb: 'One block behind you. You beat the beat.' },
      { at: 4, name: 'Broken Frame', blurb: 'Four blocks. You read every flicker.' },
      { at: 10, name: 'Full Frame', blurb: 'Ten. The picture arrives exactly when you want it.' },
    ],
  },
  {
    id: 'spool-tower',
    name: 'Spool Tower',
    description: 'Pick up Rewind Spools.',
    metric: 'spoolsCollected',
    icon: '📼',
    tiers: [
      { at: 1, name: 'First Rewind', blurb: 'One spool. The tape is yours to run backwards.' },
      { at: 5, name: 'Spool Tower', blurb: 'Five spools. You always have a way back.' },
      { at: 12, name: 'Full Reel', blurb: 'Twelve. The whole channel is on tape.' },
    ],
  },
  {
    id: 'rewind-runner',
    name: 'Rewind Runner',
    description: 'Spend rewinds to snap back to an antenna.',
    metric: 'rewindsUsed',
    icon: '⏪',
    tiers: [
      { at: 1, name: 'Second Take', blurb: 'One rewind. You went back and did it better.' },
      { at: 5, name: 'Rewind Runner', blurb: 'Five rewinds. The picture never stays wrong.' },
      { at: 15, name: 'Back and Forth', blurb: 'Fifteen. You and the antenna know each other well.' },
    ],
  },
  {
    id: 'tracking-lost',
    name: 'Tracking Lost',
    description: 'Stomp Trackers.',
    metric: 'trackersStomped',
    icon: '🛼',
    tiers: [
      { at: 1, name: 'Off Track', blurb: 'One Tracker down. It never saw you stop.' },
      { at: 5, name: 'Tracking Lost', blurb: 'Five. They always find an empty room.' },
      { at: 15, name: 'Static Free', blurb: 'Fifteen. The tape never catches you.' },
    ],
  },
  {
    id: 'retuned',
    name: 'Retuned',
    description: 'Cross Signal Bridges.',
    metric: 'bridgesCrossed',
    icon: '🌉',
    tiers: [
      { at: 1, name: 'First Retune', blurb: 'One bridge. You set the lane by crossing it.' },
      { at: 4, name: 'Retuned', blurb: 'Four bridges. Every one of them in your colour.' },
      { at: 10, name: 'Tracking Lock', blurb: 'Ten. The signal never drifts here.' },
    ],
  },
  {
    id: 'lightkeeper',
    name: 'Lightkeeper',
    description: 'Pick up Flares.',
    metric: 'flaresCollected',
    icon: '🔦',
    tiers: [
      { at: 1, name: 'First Light', blurb: 'One flare. The tower has a shape again.' },
      { at: 5, name: 'Lightkeeper', blurb: 'Five flares. You carry your own daylight.' },
      { at: 12, name: 'Beacon Keeper', blurb: 'Twelve. The dark is just another channel.' },
    ],
  },
  {
    id: 'into-the-dark',
    name: 'Into the Dark',
    description: 'Stomp Umbras while they are lit.',
    metric: 'umbrasStomped',
    icon: '🌑',
    tiers: [
      { at: 1, name: 'What Was That', blurb: 'One umbra, in the light, gone again.' },
      { at: 5, name: 'Into the Dark', blurb: 'Five. You turn the light on and they scatter.' },
      { at: 15, name: 'Nothing Left', blurb: 'Fifteen. The dark is empty where you walk.' },
    ],
  },
  {
    id: 'sequence-breaker',
    name: 'Sequence Breaker',
    description: 'Open Sequence Gates.',
    metric: 'sequencesOpened',
    icon: '🔢',
    tiers: [
      { at: 1, name: 'First Sequence', blurb: 'One door answered. The tower talks back.' },
      { at: 4, name: 'Sequence Breaker', blurb: 'Four doors. You remember every code.' },
      { at: 10, name: 'On the Beat', blurb: 'Ten. The codes never slow you down.' },
    ],
  },
  {
    id: 'perfectionist',
    name: 'Perfectionist',
    description: 'Clear every level in the game without dying on any of them.',
    metric: 'perfectRun',
    icon: '💎',
    tiers: [
      {
        at: 40,
        name: 'Perfectionist',
        blurb: 'Forty levels, not one death. The tower never touched you.',
      },
    ],
  },
];

/** The stats a milestone is measured against. */
export interface MilestoneStats {
  /** Level ids cleared, each once. */
  levelsCleared: number;
  /** How many channels are fully cleared. */
  channelsCompleted: number;
  /** Total stars earned. */
  stars: number;
  /** Total coins collected. */
  coins: number;
  /** Enemies stomped. */
  stomps: number;
  /** Levels cleared without a single death. */
  noDeathClears: number;
  /** Cipher gates opened. */
  gatesOpened: number;
  /** Levels cleared under their par time. */
  parClears: number;
  /** Longest run of levels cleared back to back without dying. */
  deathlessStreak: number;
  /** Signal Cells picked up across all clears. */
  cellsCollected: number;
  /** Dead Channel Walls burned open across all clears. */
  wallsBurned: number;
  /** Charger drones stomped across all clears. */
  chargersStomped: number;
  /** Prism Shards picked up across all clears. */
  prismsCollected: number;
  /** Twin Drones stomped after their shell was opened. */
  twinsStomped: number;
  /** Null Walls the courier got through. */
  nullsPassed: number;
  /** Echo Caches picked up across all clears. */
  echoesCollected: number;
  /** Lag Drones stomped across all clears. */
  lagDronesStomped: number;
  /** Data Blocks the courier got through across all clears. */
  flickersPassed: number;
  /** Rewind Spools picked up across all clears. */
  spoolsCollected: number;
  /** Rewinds spent across all clears. */
  rewindsUsed: number;
  /** Trackers stomped across all clears. */
  trackersStomped: number;
  /** Signal Bridges crossed across all clears. */
  bridgesCrossed: number;
  /** Flares picked up across all clears. */
  flaresCollected: number;
  /** Umbras stomped while lit, across all clears. */
  umbrasStomped: number;
  /** Sequence Gates opened across all clears. */
  sequencesOpened: number;
  /** The longest run of levels cleared without dying on any of them. */
  perfectRun: number;
}

/** An empty stats object: nothing earned yet. */
export function emptyStats(): MilestoneStats {
  return {
    levelsCleared: 0,
    channelsCompleted: 0,
    stars: 0,
    coins: 0,
    stomps: 0,
    noDeathClears: 0,
    gatesOpened: 0,
    parClears: 0,
    deathlessStreak: 0,
    cellsCollected: 0,
    wallsBurned: 0,
    chargersStomped: 0,
    prismsCollected: 0,
    twinsStomped: 0,
    nullsPassed: 0,
    echoesCollected: 0,
    lagDronesStomped: 0,
    flickersPassed: 0,
    spoolsCollected: 0,
    rewindsUsed: 0,
    trackersStomped: 0,
    bridgesCrossed: 0,
    flaresCollected: 0,
    umbrasStomped: 0,
    sequencesOpened: 0,
    perfectRun: 0,
  };
}

/** The metric value a milestone is measured by. */
export function metricValue(stats: MilestoneStats, metric: MilestoneMetric): number {
  return stats[metric] ?? 0;
}

/** The highest tier index a player has reached, or -1 when none. */
export function reachedTierIndex(milestone: Milestone, stats: MilestoneStats): number {
  const value = metricValue(stats, milestone.metric);
  let reached = -1;
  milestone.tiers.forEach((tier, index) => {
    if (value >= tier.at) reached = index;
  });
  return reached;
}

/** The number of tiers a milestone has. */
export function tierCount(milestone: Milestone): number {
  return milestone.tiers.length;
}

/**
 * Progress towards the *next* tier, as 0..1.
 *
 * A milestone that is fully earned returns 1. The first tier is measured
 * from 0, so the bar starts at the beginning rather than at the first
 * target's halfway point.
 */
export function tierProgress(milestone: Milestone, stats: MilestoneStats): number {
  const reached = reachedTierIndex(milestone, stats);
  if (reached >= milestone.tiers.length - 1) return 1;

  const value = metricValue(stats, milestone.metric);
  const next = milestone.tiers[reached + 1]!;
  const previous = reached >= 0 ? milestone.tiers[reached]!.at : 0;
  const span = next.at - previous;
  if (span <= 0) return 1;
  return clamp01((value - previous) / span);
}

/** How many points towards the next tier are still missing. */
export function pointsToNextTier(milestone: Milestone, stats: MilestoneStats): number {
  const reached = reachedTierIndex(milestone, stats);
  if (reached >= milestone.tiers.length - 1) return 0;
  const value = metricValue(stats, milestone.metric);
  return Math.max(0, milestone.tiers[reached + 1]!.at - value);
}

/** True when every tier of the milestone has been earned. */
export function isComplete(milestone: Milestone, stats: MilestoneStats): boolean {
  return reachedTierIndex(milestone, stats) >= milestone.tiers.length - 1;
}

/** How many milestones are fully earned. */
export function completedMilestoneCount(stats: MilestoneStats): number {
  return MILESTONES.filter((milestone) => isComplete(milestone, stats)).length;
}

/** How many milestones there are in total. */
export const MILESTONE_COUNT = MILESTONES.length;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/**
 * The milestone a level belongs to, by its channel.
 *
 * Used by the "complete a channel" milestone: a channel counts as complete
 * when every authored level on it has been cleared.
 */
export function channelOf(levelId: string): number | undefined {
  return channelOfLevelId(levelId)?.number;
}
