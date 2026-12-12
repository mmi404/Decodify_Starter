import { describe, expect, it } from 'vitest';
import {
  MILESTONES,
  MILESTONE_COUNT,
  completedMilestoneCount,
  emptyStats,
  isComplete,
  metricValue,
  pointsToNextTier,
  reachedTierIndex,
  tierCount,
  tierProgress,
  type Milestone,
  type MilestoneStats,
} from '@/milestones/milestones';
import {
  MAX_STARS,
  announcementFor,
  earnedMap,
  earnedTierCount,
  milestoneById,
  newlyEarned,
  progressLine,
  statsFor,
  starsForLevel,
  type RunHistory,
} from '@/milestones/progress';

const history = (over: Partial<RunHistory> = {}): RunHistory => ({
  best: {},
  clearedOrder: [],
  ...over,
});

/** Every level of channel 1: clearing them all completes the channel. */
const CHANNEL_ONE_IDS = ['1-1', '1-2', '1-3', '1-4', '1-5', '1-6', '1-7', '1-8'];

describe('the milestone list', () => {
  it('has about fifteen data-driven milestones', () => {
    expect(MILESTONE_COUNT).toBeGreaterThanOrEqual(15);
  });

  it('gives every milestone a unique id, a name and a description', () => {
    const ids = MILESTONES.map((milestone) => milestone.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const milestone of MILESTONES) {
      expect(milestone.name.length, milestone.id).toBeGreaterThan(0);
      expect(milestone.description.length, milestone.id).toBeGreaterThan(0);
      expect(milestone.tiers.length, milestone.id).toBeGreaterThan(0);
    }
  });

  it('gives every milestone ascending tiers', () => {
    for (const milestone of MILESTONES) {
      for (let i = 1; i < milestone.tiers.length; i++) {
        expect(
          milestone.tiers[i]!.at,
          `${milestone.id} tier ${i}`,
        ).toBeGreaterThan(milestone.tiers[i - 1]!.at);
      }
    }
  });

  it('covers the metrics the brief asks for', () => {
    const metrics = new Set(MILESTONES.map((milestone) => milestone.metric));
    for (const metric of [
      'levelsCleared',
      'channelsCompleted',
      'stars',
      'coins',
      'stomps',
      'noDeathClears',
    ]) {
      expect(metrics.has(metric as Milestone['metric']), metric).toBe(true);
    }
  });

  it('counts a milestone with one tier as done when the target is hit', () => {
    const milestone = MILESTONES[0]!;
    expect(tierCount(milestone)).toBe(1);
    const stats = { ...emptyStats(), levelsCleared: 1 };
    expect(isComplete(milestone, stats)).toBe(true);
    expect(isComplete(milestone, emptyStats())).toBe(false);
  });

  it('has a milestone for each of the three Green Glass mechanics', () => {
    const metrics = new Set(MILESTONES.map((milestone) => milestone.metric));
    for (const metric of ['cellsCollected', 'chargersStomped', 'wallsBurned']) {
      expect(metrics.has(metric as Milestone['metric']), metric).toBe(true);
    }
  });
});

describe('milestone progress', () => {
  const milestone: Milestone = {
    id: 'test',
    name: 'Test',
    description: 'Test',
    metric: 'coins',
    icon: 'x',
    tiers: [
      { at: 10, name: 'Ten', blurb: 'Ten.' },
      { at: 20, name: 'Twenty', blurb: 'Twenty.' },
    ],
  };

  it('reports no tier reached when nothing was earned', () => {
    expect(reachedTierIndex(milestone, emptyStats())).toBe(-1);
    expect(pointsToNextTier(milestone, emptyStats())).toBe(10);
  });

  it('reports the highest tier reached', () => {
    expect(reachedTierIndex(milestone, { ...emptyStats(), coins: 9 })).toBe(-1);
    expect(reachedTierIndex(milestone, { ...emptyStats(), coins: 10 })).toBe(0);
    expect(reachedTierIndex(milestone, { ...emptyStats(), coins: 19 })).toBe(0);
    expect(reachedTierIndex(milestone, { ...emptyStats(), coins: 20 })).toBe(1);
    expect(reachedTierIndex(milestone, { ...emptyStats(), coins: 999 })).toBe(1);
  });

  it('measures the bar between the previous tier and the next one', () => {
    expect(tierProgress(milestone, emptyStats())).toBe(0);
    expect(tierProgress(milestone, { ...emptyStats(), coins: 5 })).toBe(0.5);
    expect(tierProgress(milestone, { ...emptyStats(), coins: 10 })).toBe(0);
    expect(tierProgress(milestone, { ...emptyStats(), coins: 15 })).toBe(0.5);
    expect(tierProgress(milestone, { ...emptyStats(), coins: 20 })).toBe(1);
  });

  it('keeps the bar between 0 and 1', () => {
    const wild: MilestoneStats = { ...emptyStats(), coins: -50 };
    expect(tierProgress(milestone, wild)).toBe(0);
    expect(tierProgress(milestone, { ...emptyStats(), coins: 1e9 })).toBe(1);
  });

  it('reads the metric off the stats', () => {
    expect(metricValue({ ...emptyStats(), coins: 7 }, 'coins')).toBe(7);
    expect(metricValue(emptyStats(), 'stars')).toBe(0);
  });

  it('counts the milestones that are fully earned', () => {
    const stats: MilestoneStats = {
      ...emptyStats(),
      levelsCleared: 40,
      channelsCompleted: 5,
      stars: 40,
      coins: 250,
      stomps: 100,
      noDeathClears: 15,
      gatesOpened: 10,
      parClears: 15,
      deathlessStreak: 8,
      cellsCollected: 12,
      wallsBurned: 10,
      chargersStomped: 15,
      prismsCollected: 12,
      twinsStomped: 15,
      nullsPassed: 10,
      echoesCollected: 12,
      lagDronesStomped: 15,
      flickersPassed: 10,
      spoolsCollected: 12,
      rewindsUsed: 15,
      trackersStomped: 15,
      bridgesCrossed: 10,
      flaresCollected: 12,
      umbrasStomped: 15,
      sequencesOpened: 10,
      deathlessStreak: 40,
      perfectRun: 40,
    };
    expect(completedMilestoneCount(stats)).toBe(MILESTONE_COUNT);
  });
});

describe('stars', () => {
  it('gives one star for a clear, more for par and for no deaths', () => {
    expect(starsForLevel(undefined)).toBe(0);
    expect(starsForLevel({ coins: 0, score: 0 })).toBe(1);
    expect(starsForLevel({ coins: 0, score: 0, beatPar: true })).toBe(2);
    expect(starsForLevel({ coins: 0, score: 0, noDeath: true })).toBe(2);
    expect(starsForLevel({ coins: 0, score: 0, beatPar: true, noDeath: true })).toBe(3);
  });

  it('never gives more than three stars', () => {
    expect(MAX_STARS).toBe(3);
    expect(starsForLevel({ coins: 0, score: 0, beatPar: true, noDeath: true })).toBeLessThanOrEqual(
      MAX_STARS,
    );
  });
});

describe('statsFor', () => {
  it('counts nothing for an empty history', () => {
    const stats = statsFor(history());
    expect(stats.levelsCleared).toBe(0);
    expect(stats.stars).toBe(0);
    expect(stats.coins).toBe(0);
  });

  it('counts each cleared level once', () => {
    const stats = statsFor(
      history({
        clearedOrder: ['1-1', '1-2', '1-3'],
        best: {
          '1-1': { coins: 5, score: 10 },
          '1-2': { coins: 5, score: 10 },
          '1-3': { coins: 5, score: 10 },
        },
      }),
    );
    expect(stats.levelsCleared).toBe(3);
    expect(stats.coins).toBe(15);
    expect(stats.stars).toBe(3);
  });

  it('adds up coins, stomps and gates from the best runs', () => {
    const stats = statsFor(
      history({
        clearedOrder: ['1-1', '1-2'],
        best: {
          '1-1': { coins: 10, score: 1, stomps: 3, gates: 2, noDeath: true, beatPar: true },
          '1-2': { coins: 4, score: 1, stomps: 1, gates: 0 },
        },
      }),
    );
    expect(stats.coins).toBe(14);
    expect(stats.stomps).toBe(4);
    expect(stats.gatesOpened).toBe(2);
    expect(stats.noDeathClears).toBe(1);
    expect(stats.parClears).toBe(1);
    expect(stats.stars).toBe(3 + 1);
  });

  it('adds up the Green Glass counters from the best runs', () => {
    const stats = statsFor(
      history({
        clearedOrder: ['1-5', '1-6'],
        best: {
          '1-5': { coins: 0, score: 1, chargers: 4 },
          '1-6': { coins: 0, score: 1, cells: 1, walls: 2, chargers: 3 },
        },
      }),
    );
    expect(stats.chargersStomped).toBe(7);
    expect(stats.cellsCollected).toBe(1);
    expect(stats.wallsBurned).toBe(2);
  });

  it('counts a channel only when every authored level on it is cleared', () => {
    const partial = statsFor(
      history({
        clearedOrder: ['1-1', '1-2'],
        best: { '1-1': { coins: 0, score: 0 }, '1-2': { coins: 0, score: 0 } },
      }),
    );
    expect(partial.channelsCompleted).toBe(0);

    // Channel 1 holds eight levels, so all eight have to be cleared.
    const whole = statsFor(
      history({
        clearedOrder: CHANNEL_ONE_IDS,
        best: Object.fromEntries(CHANNEL_ONE_IDS.map((id) => [id, { coins: 0, score: 0 }])),
      }),
    );
    expect(whole.channelsCompleted).toBe(1);
  });

  it('never counts an empty channel as complete', () => {
    // Channel 5 has no authored levels yet, so it must not count.
    const stats = statsFor(
      history({
        clearedOrder: CHANNEL_ONE_IDS,
        best: Object.fromEntries(CHANNEL_ONE_IDS.map((id) => [id, { coins: 0, score: 0 }])),
      }),
    );
    expect(stats.channelsCompleted).toBe(1);
  });

  it('measures the longest run of deathless clears', () => {
    const stats = statsFor(
      history({
        clearedOrder: ['1-1', '1-2', '1-3', '2-1'],
        best: {
          '1-1': { coins: 0, score: 0, noDeath: true },
          '1-2': { coins: 0, score: 0, noDeath: true },
          '1-3': { coins: 0, score: 0 },
          '2-1': { coins: 0, score: 0, noDeath: true },
        },
      }),
    );
    expect(stats.deathlessStreak).toBe(2);
  });
});

describe('newly earned milestones', () => {
  it('reports everything earned when there was no progress before', () => {
    const stats = statsFor(
      history({
        clearedOrder: ['1-1'],
        best: { '1-1': { coins: 0, score: 0 } },
      }),
    );
    const earned = newlyEarned(undefined, stats);
    expect(earned.length).toBeGreaterThan(0);
    expect(earned.some((entry) => entry.milestone.id === 'first-signal')).toBe(true);
  });

  it('reports only the tiers that are new', () => {
    const stats = statsFor(
      history({
        clearedOrder: ['1-1'],
        best: { '1-1': { coins: 0, score: 0 } },
      }),
    );
    const first = newlyEarned(undefined, stats);
    const map = earnedMap(stats);
    expect(newlyEarned(map, stats)).toHaveLength(0);
    expect(first.length).toBeGreaterThan(0);
  });

  it('counts the earned tiers', () => {
    const stats = statsFor(
      history({
        clearedOrder: ['1-1'],
        best: { '1-1': { coins: 0, score: 0 } },
      }),
    );
    const map = earnedMap(stats);
    expect(earnedTierCount(map)).toBeGreaterThan(0);
    expect(earnedTierCount({})).toBe(0);
  });

  it('finds a milestone by id', () => {
    expect(milestoneById('first-signal')?.name).toBe('First Signal');
    expect(milestoneById('nope')).toBeUndefined();
  });

  it('announces a milestone in one short line', () => {
    const stats = statsFor(
      history({
        clearedOrder: ['1-1'],
        best: { '1-1': { coins: 0, score: 0 } },
      }),
    );
    const earned = newlyEarned(undefined, stats);
    const line = announcementFor(earned[0]!);
    expect(line).toContain(earned[0]!.milestone.name);
    expect(line.length).toBeLessThanOrEqual(60);
  });

  it('reports progress towards the next tier', () => {
    const stats = statsFor(
      history({
        clearedOrder: ['1-1'],
        best: { '1-1': { coins: 0, score: 0 } },
      }),
    );
    const line = progressLine(milestoneById('courier')!, stats);
    expect(line).toContain('Courier');
    expect(line).toContain('/');
  });
});
