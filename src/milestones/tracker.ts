import { bus } from '@/core/EventBus';
import { beatsPar } from '@/data/parTimes';
import { save } from '@/systems/SaveManager';
import { session } from '@/systems/session';
import { LinePriority } from '@/ai/advisorQueue';
import { earnedMap, newlyEarned, statsFor, type EarnedMilestone } from './progress';
import type { MilestoneStats } from './milestones';

/**
 * Watches the run and keeps the milestone state up to date.
 *
 * The tracker listens to the game's own events, so no scene has to remember
 * to report anything: the moment a level is cleared, the moment a gate opens,
 * the moment an enemy is stomped, the milestone stats are recomputed and any
 * newly earned tier is announced through Puku's advisor popup.
 *
 * The rules themselves live in `src/milestones/milestones.ts` (data) and
 * `src/milestones/progress.ts` (pure maths). This file is the wiring.
 */

let started = false;

/** Counters for the current level attempt. */
const levelRun = {
  stomps: 0,
  gates: 0,
  cells: 0,
  walls: 0,
  chargers: 0,
  prisms: 0,
  twins: 0,
  nulls: 0,
  echoes: 0,
  lags: 0,
  flickers: 0,
  spools: 0,
  rewinds: 0,
  trackers: 0,
  bridges: 0,
  flares: 0,
  umbras: 0,
  sequences: 0,
};

/**
 * Recompute the stats, work out what is newly earned, save it and announce it.
 *
 * Returns the milestones that were earned by this call.
 */
export function refreshMilestones(): EarnedMilestone[] {
  const before = save.milestoneState;
  const stats = currentStats();
  const earned = newlyEarned(before, stats);
  if (earned.length === 0) return [];

  save.setMilestoneTiers(earnedMap(stats));
  for (const item of earned) announce(item);
  return earned;
}

/** The player's milestone stats right now. */
export function currentStats(): MilestoneStats {
  const snapshot = save.snapshot;
  return statsFor({
    best: snapshot.best,
    clearedOrder: snapshot.cleared,
  });
}

/** Say the milestone out loud through Puku's advisor popup. */
function announce(earned: EarnedMilestone): void {
  const tier = earned.milestone.tiers[earned.tierIndex];
  if (!tier) return;
  bus.emit('radio:line', {
    text: `Milestone! ${earned.milestone.name} - ${tier.name}`,
    source: 'tape',
    priority: LinePriority.Important,
    mood: 'excited',
  });
}

/** The level the counters belong to. */
let countedLevelId = '';

/**
 * Start counting for a level.
 *
 * A death restarts the scene and sends `level:started` again. What the
 * courier did before the fall still happened in this level — the clock and
 * the letters are kept across the respawn too — so the counters are kept. A
 * new level has a new id, and a restart from the beginning clears the
 * deaths: both start from zero.
 */
function onLevelStarted(payload: { levelId: string }): void {
  if (payload.levelId === countedLevelId && session.deaths > 0) return;
  countedLevelId = payload.levelId;

  levelRun.stomps = 0;
  levelRun.gates = 0;
  levelRun.cells = 0;
  levelRun.walls = 0;
  levelRun.chargers = 0;
  levelRun.prisms = 0;
  levelRun.twins = 0;
  levelRun.nulls = 0;
  levelRun.echoes = 0;
  levelRun.lags = 0;
  levelRun.flickers = 0;
  levelRun.spools = 0;
  levelRun.rewinds = 0;
  levelRun.trackers = 0;
  levelRun.bridges = 0;
  levelRun.flares = 0;
  levelRun.umbras = 0;
  levelRun.sequences = 0;
}

function onStomp(payload: { kind?: string }): void {
  levelRun.stomps += 1;
  // The Charger has a milestone of its own, so it is counted apart.
  if (payload?.kind === 'charger') levelRun.chargers += 1;
  // So does the Twin Drone.
  if (payload?.kind === 'twin') levelRun.twins += 1;
  // And so does the Lag Drone.
  if (payload?.kind === 'lag') levelRun.lags += 1;
  // And so does the Tracker.
  if (payload?.kind === 'tracker') levelRun.trackers += 1;
  // And so does the Umbra.
  if (payload?.kind === 'umbra') levelRun.umbras += 1;
}

function onGateOpened(): void {
  levelRun.gates += 1;
}

function onCellCollected(): void {
  levelRun.cells += 1;
}

/** A Dead Channel Wall burned open. */
function onDeadWallOpened(): void {
  levelRun.walls += 1;
}

/** A Prism Shard picked up. */
function onPrismCollected(): void {
  levelRun.prisms += 1;
}

/** The courier came through a Null Wall's jam radius. */
function onNullWallNear(): void {
  levelRun.nulls += 1;
}

/** An Echo Cache was picked up. */
function onEchoCollected(): void {
  levelRun.echoes += 1;
}

/** The courier got through a Data Block while it was open. */
function onFlickerPassed(): void {
  levelRun.flickers += 1;
}

/** A Rewind Spool was picked up. */
function onSpoolCollected(): void {
  levelRun.spools += 1;
}

/** A rewind was spent. */
function onRewindUsed(): void {
  levelRun.rewinds += 1;
}

/** A Signal Bridge was crossed and retuned. */
function onBridgeRetuned(): void {
  levelRun.bridges += 1;
}

/** A Flare was picked up. */
function onFlareCollected(): void {
  levelRun.flares += 1;
}

/** A Sequence Gate was opened by repeating its arrows. */
function onSequenceOpened(): void {
  levelRun.sequences += 1;
}

/**
 * A level was cleared.
 *
 * Records the clear, the best run and then works out whether any milestone
 * tier was reached.
 */
function onLevelComplete(payload: {
  levelId: string;
  coins: number;
  score: number;
  /** The clear time in ms, recorded by the scene before the event was sent. */
  timeMs?: number;
}): void {
  const timeMs = payload.timeMs ?? 0;
  const noDeath = session.deaths === 0;
  const beatPar = beatsPar(payload.levelId, timeMs);

  save.markCleared(payload.levelId);
  save.recordBest(payload.levelId, {
    coins: payload.coins,
    score: payload.score,
    timeMs,
    noDeath,
    stomps: levelRun.stomps,
    gates: levelRun.gates,
    cells: levelRun.cells,
    walls: levelRun.walls,
    chargers: levelRun.chargers,
    prisms: levelRun.prisms,
    twins: levelRun.twins,
    nulls: levelRun.nulls,
    echoes: levelRun.echoes,
    lags: levelRun.lags,
    flickers: levelRun.flickers,
    spools: levelRun.spools,
    rewinds: levelRun.rewinds,
    trackers: levelRun.trackers,
    bridges: levelRun.bridges,
    flares: levelRun.flares,
    umbras: levelRun.umbras,
    sequences: levelRun.sequences,
    beatPar,
  });

  refreshMilestones();
}

/** Wire the tracker to the game events. Call once, after the game has booted. */
export function initMilestones(): void {
  if (started) return;
  started = true;

  bus.on('level:started', (payload) => onLevelStarted(payload));
  bus.on('enemy:stomped', (payload) => onStomp(payload));
  bus.on('gate:opened', () => onGateOpened());
  bus.on('cell:collected', () => onCellCollected());
  bus.on('deadwall:opened', () => onDeadWallOpened());
  bus.on('prism:collected', () => onPrismCollected());
  bus.on('nullwall:near', () => onNullWallNear());
  bus.on('echo:collected', () => onEchoCollected());
  bus.on('flicker:passed', () => onFlickerPassed());
  bus.on('spool:collected', () => onSpoolCollected());
  bus.on('rewind:used', () => onRewindUsed());
  bus.on('bridge:retuned', () => onBridgeRetuned());
  bus.on('flare:collected', () => onFlareCollected());
  bus.on('sequence:opened', () => onSequenceOpened());
  bus.on('level:complete', (payload) => {
    try {
      onLevelComplete(payload);
    } catch (error) {
      console.debug(
        '[milestones] handler failed',
        error instanceof Error ? error.name : 'unknown',
      );
    }
  });
}

/** Test hook: forget that the tracker was started. */
export function resetMilestoneTracker(): void {
  started = false;
  countedLevelId = '';
  levelRun.stomps = 0;
  levelRun.gates = 0;
  levelRun.prisms = 0;
  levelRun.twins = 0;
  levelRun.nulls = 0;
  levelRun.echoes = 0;
  levelRun.lags = 0;
  levelRun.flickers = 0;
  levelRun.spools = 0;
  levelRun.rewinds = 0;
  levelRun.trackers = 0;
  levelRun.bridges = 0;
  levelRun.flares = 0;
  levelRun.umbras = 0;
  levelRun.sequences = 0;
}
