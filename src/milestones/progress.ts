import { CHANNEL_LIST } from '@/channels/channels';
import { allLevels } from '@/levels/worlds';
import {
  MILESTONES,
  emptyStats,
  isComplete,
  reachedTierIndex,
  tierCount,
  type Milestone,
  type MilestoneStats,
} from './milestones';

/**
 * Turns a player's saved progress into milestone stats, and works out which
 * milestones were newly earned.
 *
 * Pure logic: no Phaser, no `@/` imports, so it is unit tested in plain Node.
 */

/** The bits of run history a milestone needs. */
export interface RunHistory {
  /** Per level id: the best run recorded for it. */
  best: Record<
    string,
    {
      coins: number;
      score: number;
      timeMs?: number;
      /** True when the run that set this best had no deaths. */
      noDeath?: boolean;
      /** How many enemies were stomped in that run. */
      stomps?: number;
      /** How many cipher gates were opened in that run. */
      gates?: number;
      /** How many Signal Cells were picked up in that run. */
      cells?: number;
      /** How many Dead Channel Walls were burned open in that run. */
      walls?: number;
      /** How many Charger drones were stomped in that run. */
      chargers?: number;
      /** How many Prism Shards were picked up in that run. */
      prisms?: number;
      /** How many Twin Drones were stomped in that run. */
      twins?: number;
      /** How many Null Walls were passed in that run. */
      nulls?: number;
      /** How many Echo Caches were picked up in that run. */
      echoes?: number;
      /** How many Lag Drones were stomped in that run. */
      lags?: number;
      /** How many Data Blocks the courier got through in that run. */
      flickers?: number;
      /** How many Rewind Spools were picked up in that run. */
      spools?: number;
      /** How many rewinds were spent in that run. */
      rewinds?: number;
      /** How many Trackers were stomped in that run. */
      trackers?: number;
      /** How many Signal Bridges were crossed in that run. */
      bridges?: number;
      /** How many Flares were picked up in that run. */
      flares?: number;
      /** How many Umbras were stomped in that run. */
      umbras?: number;
      /** How many Sequence Gates were opened in that run. */
      sequences?: number;
      /** True when the run beat the par time. */
      beatPar?: boolean;
    }
  >;
  /** Level ids cleared, in the order they were cleared. */
  clearedOrder: string[];
}

/**
 * The stats a player has earned, derived from the run history.
 *
 * Everything is derived, never stored twice: the save keeps the raw runs and
 * this recomputes the totals. That way a change to the milestone list
 * immediately applies to old saves.
 */
export function statsFor(history: RunHistory): MilestoneStats {
  const stats = emptyStats();

  const cleared = new Set(history.clearedOrder);
  stats.levelsCleared = cleared.size;

  // Coins, stomps and gates come from the best run of each level.
  for (const id of cleared) {
    const entry = history.best[id];
    if (!entry) continue;
    stats.coins += entry.coins;
    stats.stomps += entry.stomps ?? 0;
    stats.gatesOpened += entry.gates ?? 0;
    stats.cellsCollected += entry.cells ?? 0;
    stats.wallsBurned += entry.walls ?? 0;
    stats.chargersStomped += entry.chargers ?? 0;
    stats.prismsCollected += entry.prisms ?? 0;
    stats.twinsStomped += entry.twins ?? 0;
    stats.nullsPassed += entry.nulls ?? 0;
    stats.echoesCollected += entry.echoes ?? 0;
    stats.lagDronesStomped += entry.lags ?? 0;
    stats.flickersPassed += entry.flickers ?? 0;
    stats.spoolsCollected += entry.spools ?? 0;
    stats.rewindsUsed += entry.rewinds ?? 0;
    stats.trackersStomped += entry.trackers ?? 0;
    stats.bridgesCrossed += entry.bridges ?? 0;
    stats.flaresCollected += entry.flares ?? 0;
    stats.umbrasStomped += entry.umbras ?? 0;
    stats.sequencesOpened += entry.sequences ?? 0;
    if (entry.noDeath) stats.noDeathClears += 1;
    if (entry.beatPar) stats.parClears += 1;
  }

  // Stars: one per clear, one more for beating par, one more for a flawless
  // run. See `starsForLevel`.
  for (const id of cleared) {
    stats.stars += starsForLevel(history.best[id]);
  }

  // Channels completed: a channel counts when every authored level on it is
  // cleared. Channels with no authored levels never count.
  for (const channel of CHANNEL_LIST) {
    const levels = allLevels().filter((level) => level.id.startsWith(`${channel.number}-`));
    if (levels.length === 0) continue;
    if (levels.every((level) => cleared.has(level.id))) stats.channelsCompleted += 1;
  }

  // Longest run of clears with no death in between. The clear order is the
  // order the player finished them, so a streak is a run of consecutive
  // entries whose best run was deathless.
  let streak = 0;
  for (const id of history.clearedOrder) {
    if (history.best[id]?.noDeath) {
      streak += 1;
      stats.deathlessStreak = Math.max(stats.deathlessStreak, streak);
    } else {
      streak = 0;
    }
  }

  // The perfectionist run: the same deathless streak, but counted over the
  // whole game. A streak of forty is "every level cleared, not one death".
  stats.perfectRun = stats.deathlessStreak;

  return stats;
}

/**
 * The stars a level is worth: one for clearing it, one more for beating the
 * par time, one more for clearing it without dying. Maximum three.
 */
export function starsForLevel(
  entry: RunHistory['best'][string] | undefined,
): number {
  if (!entry) return 0;
  let stars = 1;
  if (entry.beatPar) stars += 1;
  if (entry.noDeath) stars += 1;
  return stars;
}

/** How many stars a level shows on its card (0 to 3). */
export const MAX_STARS = 3;

/** A milestone tier the player just reached. */
export interface EarnedMilestone {
  milestone: Milestone;
  /** Which tier was reached (0-based). */
  tierIndex: number;
}

/**
 * The milestone tiers that are earned now but were not before.
 *
 * `previous` may be undefined, meaning the player had no milestone progress
 * at all (first launch). Everything earned shows up as new.
 */
export function newlyEarned(
  previous: Record<string, number> | undefined,
  stats: MilestoneStats,
): EarnedMilestone[] {
  const earned: EarnedMilestone[] = [];
  for (const milestone of MILESTONES) {
    const reached = reachedTierIndex(milestone, stats);
    if (reached < 0) continue;
    const before = previous?.[milestone.id];
    const beforeIndex = typeof before === 'number' ? before : -1;
    // Only the tiers that were not reached before count as new.
    for (let index = beforeIndex + 1; index <= reached; index++) {
      earned.push({ milestone, tierIndex: index });
    }
  }
  return earned;
}

/**
 * The earned state of every milestone, as `milestoneId -> highest tier index`.
 * This is what the save file keeps.
 */
export function earnedMap(stats: MilestoneStats): Record<string, number> {
  const map: Record<string, number> = {};
  for (const milestone of MILESTONES) {
    const reached = reachedTierIndex(milestone, stats);
    if (reached >= 0) map[milestone.id] = reached;
  }
  return map;
}

/** How many milestone tiers are earned in total. */
export function earnedTierCount(earned: Record<string, number>): number {
  let total = 0;
  for (const milestone of MILESTONES) {
    const index = earned[milestone.id];
    if (typeof index !== 'number') continue;
    total += Math.min(index + 1, tierCount(milestone));
  }
  return total;
}

/** How many milestone tiers exist in total. */
export function totalTierCount(): number {
  return MILESTONES.reduce((sum, milestone) => sum + tierCount(milestone), 0);
}

/** The milestone with this id, if it exists. */
export function milestoneById(id: string): Milestone | undefined {
  return MILESTONES.find((milestone) => milestone.id === id);
}

/**
 * A short line for Puku to say when a milestone tier is reached.
 *
 * The line is short enough for the advisor bubble and always names the
 * milestone, so the player knows what just happened.
 */
export function announcementFor(earned: EarnedMilestone): string {
  const tier = earned.milestone.tiers[earned.tierIndex];
  if (!tier) return earned.milestone.name;
  return `${earned.milestone.name}: ${tier.name}!`;
}

/**
 * A short progress line for Puku, used on the milestones screen and when the
 * player asks where they stand.
 */
export function progressLine(milestone: Milestone, stats: MilestoneStats): string {
  const reached = reachedTierIndex(milestone, stats);
  if (isComplete(milestone, stats)) {
    const tier = milestone.tiers[milestone.tiers.length - 1];
    return `${milestone.name} — ${tier?.name ?? 'complete'}`;
  }
  const next = milestone.tiers[reached + 1];
  if (!next) return milestone.name;
  const value = stats[milestone.metric] ?? 0;
  return `${milestone.name} — ${value}/${next.at} (${next.name})`;
}
