import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bus } from '@/core/EventBus';
import { initMilestones, resetMilestoneTracker } from '@/milestones/tracker';
import { save } from '@/systems/SaveManager';
import { session } from '@/systems/session';

function start(levelId: string): void {
  bus.emit('level:started', { levelId, name: levelId, lives: 3, coins: 0, score: 0 });
}

function clear(levelId: string): void {
  bus.emit('level:complete', { levelId, coins: 0, score: 0, lives: 2, timeMs: 12_000 });
}

beforeEach(() => {
  session.reset();
  save.reset();
  bus.clear();
  resetMilestoneTracker();
  initMilestones();
});

afterEach(() => {
  bus.clear();
  session.reset();
});

describe('the per-level counters', () => {
  it('keep what the courier did before a death', () => {
    session.enterLevel('3-2');
    start('3-2');
    bus.emit('echo:collected', { x: 0, y: 0 });
    bus.emit('enemy:stomped', { x: 0, y: 0, points: 10, kind: 'walker' });

    // The courier falls, and the scene restarts at the antenna.
    session.recordDeath();
    start('3-2');
    clear('3-2');

    expect(save.bestFor('3-2')?.echoes).toBe(1);
    expect(save.bestFor('3-2')?.stomps).toBe(1);
    // The run had a death, so it is not a flawless one.
    expect(save.bestFor('3-2')?.noDeath).toBeUndefined();
    expect(save.milestoneState['echo-chamber']).toBe(0);
  });

  it('keep counting after a respawn', () => {
    session.enterLevel('3-3');
    start('3-3');
    bus.emit('enemy:stomped', { x: 0, y: 0, points: 10, kind: 'lag' });
    session.recordDeath();
    start('3-3');
    bus.emit('enemy:stomped', { x: 0, y: 0, points: 10, kind: 'lag' });
    clear('3-3');

    expect(save.bestFor('3-3')?.lags).toBe(2);
  });

  it('start from zero when the level is restarted from the beginning', () => {
    session.enterLevel('3-2');
    start('3-2');
    bus.emit('echo:collected', { x: 0, y: 0 });

    // R, or Pause -> Restart: a new attempt, so nothing is kept.
    session.restartLevel();
    start('3-2');
    clear('3-2');

    expect(save.bestFor('3-2')?.echoes).toBeUndefined();
  });

  it('start from zero on the next level', () => {
    session.enterLevel('3-2');
    start('3-2');
    bus.emit('echo:collected', { x: 0, y: 0 });

    session.enterLevel('3-3');
    start('3-3');
    clear('3-3');

    expect(save.bestFor('3-3')?.echoes).toBeUndefined();
  });
});
