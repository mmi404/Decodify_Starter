import { SAVE_KEY } from '@/config/game';
import { LEGACY_LEVEL_IDS } from '@/data/parTimes';

/** Minimal storage interface so the save system is testable in Node. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface BestEntry {
  coins: number;
  score: number;
  /** Best (lowest) clear time in ms, when recorded. */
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

export interface SaveData {
  version: 2;
  /** Level ids the player may enter. */
  unlocked: string[];
  /** Personal bests per level id. */
  best: Record<string, BestEntry>;
  /** Level ids cleared, in the order the player cleared them. */
  cleared: string[];
  /** Milestone state: milestone id -> highest tier index reached. */
  milestones: Record<string, number>;
}

/** The save format version this build writes. */
export const SAVE_VERSION = 2;

const DEFAULT_UNLOCKED = ['1-1'];

function defaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    unlocked: [...DEFAULT_UNLOCKED],
    best: {},
    cleared: [],
    milestones: {},
  };
}

function detectStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined') return null;
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

/**
 * The current id of a level that may have been renamed.
 *
 * When the channel guide was introduced the levels moved channel, and their
 * ids changed with them (`2-1` became `1-3`, and so on). This maps an old id
 * onto its new one so a save from before the move keeps every unlock, best
 * time and star the player earned.
 *
 * Only ever apply this to a save written *before* the move: the old and the
 * new schemes share ids (`2-1` was a level of the old world 2 and is the
 * first level of the new channel 2), so renaming a current save would move
 * the player's progress to the wrong level. See `migrate()`.
 */
export function migrateLevelId(levelId: string): string {
  return LEGACY_LEVEL_IDS[levelId] ?? levelId;
}

/**
 * Progress persistence. Deliberately boring: one JSON blob, one version field.
 *
 * If you add fields later, bump `version` and extend `migrate()` so old saves
 * keep working instead of silently resetting a participant's progress.
 */
export class SaveManager {
  private data: SaveData;

  constructor(private storage: StorageLike | null = detectStorage()) {
    this.data = this.load();
  }

  private load(): SaveData {
    if (!this.storage) return defaultSave();
    try {
      const raw = this.storage.getItem(SAVE_KEY);
      if (!raw) return defaultSave();
      return this.migrate(JSON.parse(raw) as Partial<SaveData>);
    } catch {
      return defaultSave();
    }
  }

  private migrate(raw: Partial<SaveData>): SaveData {
    const version: number = typeof raw.version === 'number' ? raw.version : 0;

    // A save from a version we do not know is discarded rather than guessed at.
    if (version > SAVE_VERSION || version < 1) return defaultSave();

    const unlocked = Array.isArray(raw.unlocked) ? raw.unlocked : [];
    const best = raw.best && typeof raw.best === 'object' ? raw.best : {};
    const cleared = Array.isArray(raw.cleared) ? raw.cleared : [];
    const milestones = raw.milestones && typeof raw.milestones === 'object' ? raw.milestones : {};

    // A v1 save has no `cleared` list and no milestone state. Its best entries
    // still say which levels were cleared, so the cleared list is rebuilt from
    // them: a level with a recorded best was cleared.
    const clearedList = version < 2 ? Object.keys(best) : cleared;

    // Only a save written *before* the channel move uses the old level ids.
    //
    // The old and the new schemes share ids: `2-1` was the first level of the
    // old world 2 (now `1-3`), and it is also the first level of the new
    // channel 2. Renaming a current save would therefore move the player's
    // unlocks, best times and clears onto the wrong level — and because the
    // rename is not idempotent (`2-2` -> `2-1` -> `1-3`), it would keep
    // corrupting the save on every reload.
    //
    // Version 1 is the pre-move format, version 2 the current one.
    const rename = version < 2 ? migrateLevelId : (id: string): string => id;

    const migratedUnlocked = new Set<string>(DEFAULT_UNLOCKED);
    for (const id of unlocked) migratedUnlocked.add(rename(id));

    const migratedBest: Record<string, BestEntry> = {};
    for (const [id, entry] of Object.entries(best)) {
      if (!entry || typeof entry !== 'object') continue;
      migratedBest[rename(id)] = entry as BestEntry;
    }

    const migratedCleared: string[] = [];
    for (const id of clearedList) {
      if (typeof id !== 'string') continue;
      const next = rename(id);
      if (!migratedCleared.includes(next)) migratedCleared.push(next);
    }

    const migratedMilestones: Record<string, number> = {};
    for (const [id, tier] of Object.entries(milestones)) {
      if (typeof tier === 'number' && Number.isFinite(tier)) migratedMilestones[id] = tier;
    }

    return {
      version: SAVE_VERSION,
      unlocked: [...migratedUnlocked],
      best: migratedBest,
      cleared: migratedCleared,
      milestones: migratedMilestones,
    };
  }

  private persist(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch {
      // Private mode / quota — progress simply will not persist.
    }
  }

  get snapshot(): SaveData {
    return {
      version: this.data.version,
      unlocked: [...this.data.unlocked],
      best: { ...this.data.best },
      cleared: [...this.data.cleared],
      milestones: { ...this.data.milestones },
    };
  }

  isUnlocked(levelId: string): boolean {
    return this.data.unlocked.includes(levelId);
  }

  unlock(levelId: string): void {
    if (this.isUnlocked(levelId)) return;
    this.data.unlocked.push(levelId);
    this.persist();
  }

  /** Unlock every provided level id (used by the Level Select judge shortcut). */
  unlockAll(levelIds: string[]): void {
    let changed = false;
    for (const id of levelIds) {
      if (!this.isUnlocked(id)) {
        this.data.unlocked.push(id);
        changed = true;
      }
    }
    if (changed) this.persist();
  }

  bestFor(levelId: string): BestEntry | undefined {
    return this.data.best[levelId];
  }

  recordBest(levelId: string, entry: BestEntry): void {
    const previous = this.data.best[levelId];
    const next: BestEntry = {
      coins: Math.max(previous?.coins ?? 0, entry.coins),
      score: Math.max(previous?.score ?? 0, entry.score),
    };
    const times = [previous?.timeMs, entry.timeMs].filter(
      (value): value is number => typeof value === 'number' && Number.isFinite(value),
    );
    if (times.length > 0) next.timeMs = Math.min(...times);

    // The run flags are kept when the *new* run says so, and never lost when
    // it does not: an old flawless run still counts.
    if (entry.noDeath ?? previous?.noDeath) next.noDeath = true;
    if (entry.beatPar ?? previous?.beatPar) next.beatPar = true;
    // Counters are only stored when they have something to report, so an
    // entry never grows empty fields the player did not earn.
    const stomps = Math.max(previous?.stomps ?? 0, entry.stomps ?? 0);
    if (stomps > 0) next.stomps = stomps;
    const gates = Math.max(previous?.gates ?? 0, entry.gates ?? 0);
    if (gates > 0) next.gates = gates;
    const cells = Math.max(previous?.cells ?? 0, entry.cells ?? 0);
    if (cells > 0) next.cells = cells;
    const walls = Math.max(previous?.walls ?? 0, entry.walls ?? 0);
    if (walls > 0) next.walls = walls;
    const chargers = Math.max(previous?.chargers ?? 0, entry.chargers ?? 0);
    if (chargers > 0) next.chargers = chargers;
    const prisms = Math.max(previous?.prisms ?? 0, entry.prisms ?? 0);
    if (prisms > 0) next.prisms = prisms;
    const twins = Math.max(previous?.twins ?? 0, entry.twins ?? 0);
    if (twins > 0) next.twins = twins;
    const nulls = Math.max(previous?.nulls ?? 0, entry.nulls ?? 0);
    if (nulls > 0) next.nulls = nulls;
    const echoes = Math.max(previous?.echoes ?? 0, entry.echoes ?? 0);
    if (echoes > 0) next.echoes = echoes;
    const lags = Math.max(previous?.lags ?? 0, entry.lags ?? 0);
    if (lags > 0) next.lags = lags;
    const flickers = Math.max(previous?.flickers ?? 0, entry.flickers ?? 0);
    if (flickers > 0) next.flickers = flickers;
    const spools = Math.max(previous?.spools ?? 0, entry.spools ?? 0);
    if (spools > 0) next.spools = spools;
    const rewinds = Math.max(previous?.rewinds ?? 0, entry.rewinds ?? 0);
    if (rewinds > 0) next.rewinds = rewinds;
    const trackers = Math.max(previous?.trackers ?? 0, entry.trackers ?? 0);
    if (trackers > 0) next.trackers = trackers;
    const bridges = Math.max(previous?.bridges ?? 0, entry.bridges ?? 0);
    if (bridges > 0) next.bridges = bridges;
    const flares = Math.max(previous?.flares ?? 0, entry.flares ?? 0);
    if (flares > 0) next.flares = flares;
    const umbras = Math.max(previous?.umbras ?? 0, entry.umbras ?? 0);
    if (umbras > 0) next.umbras = umbras;
    const sequences = Math.max(previous?.sequences ?? 0, entry.sequences ?? 0);
    if (sequences > 0) next.sequences = sequences;

    this.data.best[levelId] = next;
    this.persist();
  }

  /** Mark a level as cleared. The first clear is the one that counts. */
  markCleared(levelId: string): boolean {
    if (this.data.cleared.includes(levelId)) return false;
    this.data.cleared.push(levelId);
    this.persist();
    return true;
  }

  /** True when the level has been cleared. */
  isCleared(levelId: string): boolean {
    return this.data.cleared.includes(levelId);
  }

  /** The level ids cleared, in the order they were cleared. */
  get clearedLevels(): string[] {
    return [...this.data.cleared];
  }

  /** The milestone state: milestone id -> highest tier index reached. */
  get milestoneState(): Record<string, number> {
    return { ...this.data.milestones };
  }

  /** Record milestone progress. Only ever moves a tier forward. */
  setMilestoneTiers(state: Record<string, number>): void {
    let changed = false;
    for (const [id, tier] of Object.entries(state)) {
      if (!Number.isFinite(tier)) continue;
      const current = this.data.milestones[id];
      if (typeof current === 'number' && current >= tier) continue;
      this.data.milestones[id] = tier;
      changed = true;
    }
    if (changed) this.persist();
  }

  reset(): void {
    this.data = defaultSave();
    this.persist();
  }
}

export const save = new SaveManager();
