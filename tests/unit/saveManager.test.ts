import { describe, expect, it } from 'vitest';
import { SaveManager, migrateLevelId, type StorageLike } from '@/systems/SaveManager';

function memoryStorage(): StorageLike & { dump: () => Map<string, string> } {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
    dump: () => data,
  };
}

describe('SaveManager', () => {
  it('starts with only the first level unlocked', () => {
    const save = new SaveManager(memoryStorage());
    expect(save.isUnlocked('1-1')).toBe(true);
    expect(save.isUnlocked('1-2')).toBe(false);
  });

  it('persists unlocks across instances', () => {
    const storage = memoryStorage();
    const first = new SaveManager(storage);
    first.unlock('1-2');

    const second = new SaveManager(storage);
    expect(second.isUnlocked('1-2')).toBe(true);
  });

  it('keeps the best values, never the worst', () => {
    const save = new SaveManager(memoryStorage());
    save.recordBest('1-1', { coins: 10, score: 500 });
    save.recordBest('1-1', { coins: 4, score: 900 });

    expect(save.bestFor('1-1')).toEqual({ coins: 10, score: 900 });
  });

  it('resets to defaults', () => {
    const save = new SaveManager(memoryStorage());
    save.unlock('1-2');
    save.recordBest('1-1', { coins: 5, score: 50 });
    save.reset();

    expect(save.isUnlocked('1-2')).toBe(false);
    expect(save.bestFor('1-1')).toBeUndefined();
  });

  it('survives corrupt JSON', () => {
    const storage = memoryStorage();
    storage.setItem('decodify.save.v1', '{not json');
    const save = new SaveManager(storage);
    expect(save.isUnlocked('1-1')).toBe(true);
  });

  it('discards saves from an unknown version', () => {
    const storage = memoryStorage();
    storage.setItem('decodify.save.v1', JSON.stringify({ version: 99, unlocked: ['1-9'] }));
    const save = new SaveManager(storage);
    expect(save.isUnlocked('1-9')).toBe(false);
  });

  it('works with no storage at all (SSR / tests)', () => {
    const save = new SaveManager(null);
    expect(save.isUnlocked('1-1')).toBe(true);
    save.unlock('1-2');
    expect(save.isUnlocked('1-2')).toBe(true);
  });

  it('unlockAll unlocks every provided level id and persists', () => {
    const storage = memoryStorage();
    const first = new SaveManager(storage);
    first.unlockAll(['1-1', '1-2', '1-3']);

    const second = new SaveManager(storage);
    expect(second.isUnlocked('1-1')).toBe(true);
    expect(second.isUnlocked('1-2')).toBe(true);
    expect(second.isUnlocked('1-3')).toBe(true);
  });

  it('keeps the lowest timeMs across recordings', () => {
    const save = new SaveManager(memoryStorage());
    save.recordBest('1-1', { coins: 1, score: 10, timeMs: 9000 });
    save.recordBest('1-1', { coins: 1, score: 10, timeMs: 7000 });
    save.recordBest('1-1', { coins: 1, score: 10, timeMs: 8000 });

    expect(save.bestFor('1-1')?.timeMs).toBe(7000);
  });

  it('loads an old v1 save that has no timeMs on best entries', () => {
    const storage = memoryStorage();
    storage.setItem(
      'decodify.save.v1',
      JSON.stringify({
        version: 1,
        unlocked: ['1-1', '1-2'],
        best: { '1-1': { coins: 8, score: 120 } },
      }),
    );

    const save = new SaveManager(storage);
    expect(save.bestFor('1-1')).toEqual({ coins: 8, score: 120 });
    expect(save.bestFor('1-1')?.timeMs).toBeUndefined();
  });

  it('keeps an existing timeMs when a later record omits it', () => {
    const save = new SaveManager(memoryStorage());
    save.recordBest('1-1', { coins: 2, score: 40, timeMs: 5500 });
    save.recordBest('1-1', { coins: 5, score: 80 });

    expect(save.bestFor('1-1')).toEqual({ coins: 5, score: 80, timeMs: 5500 });
  });

  it('keeps the counters of the run that set them, for every counter', () => {
    const save = new SaveManager(memoryStorage());
    save.recordBest('3-2', {
      coins: 1,
      score: 10,
      stomps: 1,
      gates: 2,
      cells: 3,
      walls: 4,
      chargers: 5,
      prisms: 6,
      twins: 7,
      nulls: 8,
      echoes: 9,
      lags: 10,
      flickers: 11,
      spools: 12,
      rewinds: 13,
      trackers: 14,
      bridges: 15,
      flares: 16,
      umbras: 17,
      sequences: 18,
    });

    expect(save.bestFor('3-2')).toEqual({
      coins: 1,
      score: 10,
      stomps: 1,
      gates: 2,
      cells: 3,
      walls: 4,
      chargers: 5,
      prisms: 6,
      twins: 7,
      nulls: 8,
      echoes: 9,
      lags: 10,
      flickers: 11,
      spools: 12,
      rewinds: 13,
      trackers: 14,
      bridges: 15,
      flares: 16,
      umbras: 17,
      sequences: 18,
    });
  });

  it('keeps Echo Caches and Lag Drones from the best run', () => {
    const save = new SaveManager(memoryStorage());
    save.recordBest('3-2', { coins: 1, score: 10, echoes: 2, lags: 3 });
    save.recordBest('3-2', { coins: 0, score: 10 });

    expect(save.bestFor('3-2')?.echoes).toBe(2);
    expect(save.bestFor('3-2')?.lags).toBe(3);
  });
});

describe('migrating an old save to the channel layout', () => {
  /** The ids the levels had before the channel move. */
  const LEGACY_IDS = ['2-1', '2-2', '2-3', '2-4'];
  /** The ids they have now. */
  const NEW_IDS = ['1-3', '2-1', '3-1', '4-1'];

  it('maps every old level id onto its new one', () => {
    expect(migrateLevelId('2-1')).toBe('1-3');
    expect(migrateLevelId('2-2')).toBe('2-1');
    expect(migrateLevelId('2-3')).toBe('3-1');
    expect(migrateLevelId('2-4')).toBe('4-1');
  });

  it('leaves an id that is already current alone', () => {
    expect(migrateLevelId('1-1')).toBe('1-1');
    expect(migrateLevelId('1-2')).toBe('1-2');
    expect(migrateLevelId('1-3')).toBe('1-3');
    expect(migrateLevelId('2-1')).not.toBe('2-1');
  });

  it('moves the unlocks, the bests and the cleared list', () => {
    const storage = memoryStorage();
    storage.setItem(
      'decodify.save.v1',
      JSON.stringify({
        version: 1,
        unlocked: ['1-1', '2-1', '2-2', '2-3', '2-4'],
        best: {
          '2-1': { coins: 7, score: 300, timeMs: 9000 },
          '2-2': { coins: 3, score: 200 },
        },
      }),
    );

    const save = new SaveManager(storage);
    expect(save.isUnlocked('1-3')).toBe(true);
    expect(save.isUnlocked('2-1')).toBe(true);
    expect(save.isUnlocked('3-1')).toBe(true);
    expect(save.isUnlocked('4-1')).toBe(true);
    expect(save.bestFor('1-3')?.coins).toBe(7);
    expect(save.bestFor('1-3')?.timeMs).toBe(9000);
    expect(save.bestFor('2-1')?.coins).toBe(3);
    expect(save.bestFor('2-2')).toBeUndefined();
  });

  it('rebuilds the cleared list of a v1 save from its best entries', () => {
    const storage = memoryStorage();
    storage.setItem(
      'decodify.save.v1',
      JSON.stringify({
        version: 1,
        unlocked: ['1-1'],
        best: { '2-1': { coins: 1, score: 10 }, '2-2': { coins: 1, score: 10 } },
      }),
    );

    const save = new SaveManager(storage);
    expect(save.isCleared('1-3')).toBe(true);
    expect(save.isCleared('2-1')).toBe(true);
    expect(save.clearedLevels).toEqual(['1-3', '2-1']);
  });

  it('keeps a v2 save as it is', () => {
    const storage = memoryStorage();
    storage.setItem(
      'decodify.save.v1',
      JSON.stringify({
        version: 2,
        unlocked: ['1-1', '1-2'],
        best: { '1-2': { coins: 2, score: 20 } },
        cleared: ['1-1', '1-2'],
        milestones: { 'first-signal': 0 },
      }),
    );

    const save = new SaveManager(storage);
    expect(save.isCleared('1-2')).toBe(true);
    expect(save.bestFor('1-2')?.coins).toBe(2);
    expect(save.milestoneState['first-signal']).toBe(0);
  });

  /**
   * Regression: the old and the new id schemes share ids, so renaming a save
   * that is already in the current format moved the player's progress onto
   * the wrong level — and did it again on every reload, because the rename
   * is not idempotent (`2-2` -> `2-1` -> `1-3`).
   */
  it('does not rename the ids of a save that is already in the current format', () => {
    const storage = memoryStorage();
    storage.setItem(
      'decodify.save.v1',
      JSON.stringify({
        version: 2,
        unlocked: ['1-1', '2-1', '3-1'],
        best: { '2-1': { coins: 7, score: 300, timeMs: 9000 } },
        cleared: ['1-1', '2-1'],
        milestones: { 'first-signal': 0 },
      }),
    );

    const save = new SaveManager(storage);
    expect(save.isUnlocked('2-1')).toBe(true);
    expect(save.isUnlocked('3-1')).toBe(true);
    // `2-1` must not have been renamed to `1-3`.
    expect(save.isUnlocked('1-3')).toBe(false);
    expect(save.bestFor('2-1')?.coins).toBe(7);
    expect(save.bestFor('2-1')?.timeMs).toBe(9000);
    expect(save.bestFor('1-3')).toBeUndefined();
    expect(save.clearedLevels).toEqual(['1-1', '2-1']);
  });

  it('keeps the progress of a current save across any number of reloads', () => {
    const storage = memoryStorage();
    const first = new SaveManager(storage);
    first.unlock('2-1');
    first.unlock('3-1');
    first.recordBest('2-1', { coins: 7, score: 300, timeMs: 9000 });
    first.markCleared('2-1');

    // Reload the same storage five times over.
    for (let reload = 0; reload < 5; reload++) {
      const save = new SaveManager(storage);
      expect(save.isUnlocked('2-1')).toBe(true);
      expect(save.isUnlocked('3-1')).toBe(true);
      expect(save.isUnlocked('1-3')).toBe(false);
      expect(save.bestFor('2-1')?.coins).toBe(7);
      expect(save.bestFor('2-1')?.timeMs).toBe(9000);
      expect(save.isCleared('2-1')).toBe(true);
      expect(save.clearedLevels).toEqual(['2-1']);
    }
  });

  it('never lets a rename chain move a current id onto a different level', () => {
    const storage = memoryStorage();
    storage.setItem(
      'decodify.save.v1',
      JSON.stringify({
        version: 2,
        unlocked: ['2-2', '2-3', '2-4'],
        best: { '2-2': { coins: 1, score: 10 } },
        cleared: ['2-2'],
      }),
    );

    const save = new SaveManager(storage);
    // `2-2` would have become `2-1` and then `1-3` if the rename ran twice.
    expect(save.isUnlocked('2-2')).toBe(true);
    expect(save.isUnlocked('2-1')).toBe(false);
    expect(save.isUnlocked('1-3')).toBe(false);
    expect(save.bestFor('2-2')?.coins).toBe(1);
    expect(save.clearedLevels).toEqual(['2-2']);
  });
});

describe('milestone state', () => {
  it('starts empty', () => {
    const save = new SaveManager(memoryStorage());
    expect(save.milestoneState).toEqual({});
  });

  it('only ever moves a tier forward', () => {
    const save = new SaveManager(memoryStorage());
    save.setMilestoneTiers({ 'first-signal': 0 });
    save.setMilestoneTiers({ 'first-signal': 2 });
    expect(save.milestoneState['first-signal']).toBe(2);
    save.setMilestoneTiers({ 'first-signal': 1 });
    expect(save.milestoneState['first-signal']).toBe(2);
  });

  it('ignores rubbish tier values', () => {
    const save = new SaveManager(memoryStorage());
    save.setMilestoneTiers({ 'first-signal': Number.NaN, other: 1 });
    expect(save.milestoneState['first-signal']).toBeUndefined();
    expect(save.milestoneState['other']).toBe(1);
  });

  it('persists the milestone state across instances', () => {
    const storage = memoryStorage();
    const first = new SaveManager(storage);
    first.setMilestoneTiers({ 'first-signal': 0, courier: 1 });

    const second = new SaveManager(storage);
    expect(second.milestoneState['first-signal']).toBe(0);
    expect(second.milestoneState['courier']).toBe(1);
  });
});

describe('the cleared list', () => {
  it('remembers the order the levels were cleared in', () => {
    const save = new SaveManager(memoryStorage());
    expect(save.markCleared('1-2')).toBe(true);
    expect(save.markCleared('1-3')).toBe(true);
    expect(save.markCleared('1-2')).toBe(false);
    expect(save.clearedLevels).toEqual(['1-2', '1-3']);
  });
});
