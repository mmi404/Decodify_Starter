import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bus } from '@/core/EventBus';
import { session } from '@/systems/session';

afterEach(() => {
  session.reset();
  bus.clear();
});

describe('session', () => {
  it('enterLevel with the same id keeps deaths but clears glyphs', () => {
    session.enterLevel('2-1');
    session.addGlyph('P');
    session.recordDeath();
    session.enterLevel('2-1');
    expect(session.deaths).toBe(1);
    expect(session.glyphs).toEqual([]);
  });

  it('a new level id resets deaths', () => {
    session.enterLevel('2-1');
    session.recordDeath();
    session.recordDeath();
    session.enterLevel('2-2');
    expect(session.levelId).toBe('2-2');
    expect(session.deaths).toBe(0);
  });

  it('recordDeath increments and returns the count', () => {
    expect(session.recordDeath()).toBe(1);
    expect(session.recordDeath()).toBe(2);
  });

  it('addGlyph appends and emits glyphs:changed with a copy', () => {
    const seen: string[][] = [];
    bus.on('glyphs:changed', ({ glyphs }) => seen.push(glyphs));
    session.addGlyph('P');
    session.addGlyph('I');
    expect(session.glyphs).toEqual(['P', 'I']);
    expect(seen).toEqual([['P'], ['P', 'I']]);
    seen[0].push('X');
    expect(session.glyphs).toEqual(['P', 'I']);
  });

  it('reset clears everything', () => {
    session.enterLevel('2-1');
    session.addGlyph('P');
    session.recordDeath();
    session.reset();
    expect(session.levelId).toBe('');
    expect(session.glyphs).toEqual([]);
    expect(session.deaths).toBe(0);
  });
});

describe('session checkpoint', () => {
  const cp = { levelId: '2-3', x: 74, y: 14, glyphs: ['C', 'O', 'D', 'E'], band: 'B' as const };

  it('setCheckpoint stores a copy; restoreGlyphs replaces letters and emits', () => {
    const seen: string[][] = [];
    bus.on('glyphs:changed', ({ glyphs }) => seen.push(glyphs));
    session.enterLevel('2-3');
    session.setCheckpoint(cp);
    cp.glyphs.push('X');
    expect(session.checkpoint?.glyphs).toEqual(['C', 'O', 'D', 'E']);
    cp.glyphs.pop();

    session.enterLevel('2-3');
    expect(session.glyphs).toEqual([]);
    session.restoreGlyphs(session.checkpoint!.glyphs);
    expect(session.glyphs).toEqual(['C', 'O', 'D', 'E']);
    expect(seen).toEqual([['C', 'O', 'D', 'E']]);
    expect(session.checkpoint?.band).toBe('B');
  });

  it('reset clears the checkpoint', () => {
    session.enterLevel('2-3');
    session.setCheckpoint(cp);
    session.reset();
    expect(session.checkpoint).toBeNull();
  });

  it('enterLevel keeps it for the same id and clears it for a new id', () => {
    session.enterLevel('2-3');
    session.setCheckpoint(cp);
    session.enterLevel('2-3');
    expect(session.checkpoint?.x).toBe(74);
    session.enterLevel('2-2');
    expect(session.checkpoint).toBeNull();
  });

  it('restartLevel drops the antenna, deaths, and letters but keeps the level id', () => {
    session.enterLevel('2-3');
    session.setCheckpoint(cp);
    session.addGlyph('C');
    session.recordDeath();
    session.recordDeath();

    session.restartLevel();

    expect(session.levelId).toBe('2-3');
    expect(session.checkpoint).toBeNull();
    expect(session.deaths).toBe(0);
    expect(session.glyphs).toEqual([]);
  });

  it('enterLevel after restartLevel still keeps a fresh checkpoint for death/CONTINUE', () => {
    session.enterLevel('2-3');
    session.restartLevel();
    session.setCheckpoint(cp);
    session.enterLevel('2-3');
    expect(session.checkpoint?.x).toBe(74);
  });
});

describe('session needsSave (a lit antenna saves again when something is new)', () => {
  const cp = { levelId: '2-3', x: 74, y: 14, glyphs: ['C', 'O', 'D', 'E'], band: 'B' as const };

  beforeEach(() => {
    session.enterLevel('2-3');
  });

  it('saves when nothing is saved yet', () => {
    expect(session.needsSave(cp)).toBe(true);
  });

  it('stays silent on the saved antenna with the same letters and lane', () => {
    session.setCheckpoint(cp);
    expect(session.needsSave({ ...cp, timeMs: 9000 })).toBe(false);
  });

  it('saves again when a letter was picked up since', () => {
    session.setCheckpoint(cp);
    expect(session.needsSave({ ...cp, glyphs: ['C', 'O', 'D', 'E', 'R'] })).toBe(true);
  });

  it('saves again when a letter is missing or different', () => {
    session.setCheckpoint(cp);
    expect(session.needsSave({ ...cp, glyphs: ['C', 'O', 'D'] })).toBe(true);
    expect(session.needsSave({ ...cp, glyphs: ['C', 'O', 'D', 'X'] })).toBe(true);
  });

  it('saves again when the courier is in the other lane', () => {
    session.setCheckpoint(cp);
    expect(session.needsSave({ ...cp, band: 'A' })).toBe(true);
  });

  it('saves again at another antenna or in another level', () => {
    session.setCheckpoint(cp);
    expect(session.needsSave({ ...cp, x: 20 })).toBe(true);
    expect(session.needsSave({ ...cp, levelId: '2-4' })).toBe(true);
  });

  it('only compares: checking never changes what is saved', () => {
    session.setCheckpoint(cp);
    const held = ['C', 'O', 'D', 'E'];
    expect(session.needsSave({ ...cp, glyphs: held })).toBe(false);
    held.push('R');
    expect(session.needsSave({ ...cp, glyphs: held })).toBe(true);
    expect(session.checkpoint?.glyphs).toEqual(['C', 'O', 'D', 'E']);
  });
});
