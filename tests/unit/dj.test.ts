import { describe, expect, it } from 'vitest';
import { TAPE, WORD_TOKEN, type TapeKind } from '../../src/data/djLines';
import {
  Cooldown,
  OncePerLevel,
  RateLimiter,
  cleanWord,
  completeTapeKind,
  deathKind,
  gateWordTape,
  hintTape,
  introKind,
  isJammedDenial,
  moodForKind,
  nearestMissingHint,
  pickTape,
  pickTapeForLevel,
  priorityForKind,
  validateDjReply,
} from '../../src/ai/djCore';
import { levelFacts, matchesFacts } from '../../src/ai/levelFacts';
import { LinePriority } from '../../src/ai/advisorQueue';
import level11 from '../../src/levels/channel1/1-1.json';
import level14 from '../../src/levels/channel1/1-4.json';
import level15 from '../../src/levels/channel1/1-5.json';
import level16 from '../../src/levels/channel1/1-6.json';
import level21 from '../../src/levels/channel2/2-1.json';
import type { LevelDef } from '../../src/types';

const asLevel = (raw: unknown) => raw as unknown as LevelDef;

const KINDS = Object.keys(TAPE) as TapeKind[];

describe('validateDjReply', () => {
  it('accepts {lines}', () => {
    expect(validateDjReply({ lines: ['  Hello there!  ', 'Second one'] })).toEqual(['Hello there!', 'Second one']);
  });
  it('accepts a bare array and {line}', () => {
    expect(validateDjReply(['One', 'Two'])).toEqual(['One', 'Two']);
    expect(validateDjReply({ line: 'Just one' })).toEqual(['Just one']);
  });
  it('strips surrounding quotes and folds curly quotes', () => {
    expect(validateDjReply({ lines: ['"Quoted line"', '“Curly”', 'It’s fine'] })).toEqual([
      'Quoted line',
      'Curly',
      "It's fine",
    ]);
  });
  it('drops lines that are too long, links, tags or odd characters', () => {
    const long = 'x'.repeat(61);
    const bad = [long, '', '   ', 'see http://x.io', 'go to www.x.io', 'mail @me', '#hash', '<b>hi</b>', 'tab\there', 'party \u{1F389}'];
    expect(validateDjReply({ lines: [...bad, 'Keep me'] })).toEqual(['Keep me']);
    expect(validateDjReply({ lines: bad })).toBeNull();
  });
  it('keeps at most 3 lines', () => {
    expect(validateDjReply({ lines: ['a1', 'b2', 'c3', 'd4', 'e5'] })).toEqual(['a1', 'b2', 'c3']);
  });
  it('rejects garbage', () => {
    for (const raw of [null, undefined, 42, 'text', {}, { lines: 'no' }, { lines: [1, 2] }, []]) {
      expect(validateDjReply(raw)).toBeNull();
    }
  });
});

describe('tape', () => {
  it('has enough lines of the right length for every kind', () => {
    expect(KINDS).toHaveLength(30);
    expect(KINDS).toContain('level_complete_par');
    // The Green Glass mechanics each get their own intro tape.
    expect(KINDS).toContain('cell_intro');
    expect(KINDS).toContain('charger_intro');
    expect(KINDS).toContain('deadwall_intro');
    // So do the Neon Dusk ones.
    expect(KINDS).toContain('prism_intro');
    expect(KINDS).toContain('twin_intro');
    expect(KINDS).toContain('nullwall_intro');
    // And the Signal Blackout ones.
    expect(KINDS).toContain('flare_intro');
    expect(KINDS).toContain('umbra_intro');
    expect(KINDS).toContain('sequence_intro');
    for (const kind of KINDS) {
      expect(TAPE[kind].length, kind).toBeGreaterThanOrEqual(10);
      for (const line of TAPE[kind]) {
        expect(line.length).toBeGreaterThan(0);
        // `{WORD}` is replaced by up to 12 letters.
        expect(line.split(WORD_TOKEN).join('ABCDEFGHIJKL').length, line).toBeLessThanOrEqual(60);
        expect(line).not.toMatch(/[^\x20-\x7E]/);
      }
    }
  });
  it('picks deterministically and never returns empty', () => {
    for (const kind of KINDS) {
      for (const seed of [0, 1, 7, 99, -3, 2.7, NaN]) {
        const line = pickTape(kind, seed);
        expect(line.length).toBeGreaterThan(0);
        expect(pickTape(kind, seed)).toBe(line);
      }
    }
  });
  it('maps themes and deaths to kinds', () => {
    expect(introKind('lcd')).toBe('intro_lcd');
    expect(introKind('neon')).toBe('intro_neon');
    expect(introKind('glitch')).toBe('intro_glitch');
    expect(introKind('meadow')).toBe('intro_default');
    expect(introKind(undefined)).toBe('intro_default');
    expect(deathKind('spike', 1)).toBe('death_spike');
    expect(deathKind('enemy', 2)).toBe('death_enemy');
    expect(deathKind('fall', 1)).toBe('death_fall');
    expect(deathKind('spike', 3)).toBe('death_many');
    expect(deathKind('fall', 9)).toBe('death_many');
  });
});

describe('tape lines only mention mechanics the level has', () => {
  const facts11 = levelFacts(asLevel(level11));
  const facts22 = levelFacts(asLevel(level21));

  it('never tapes a lane line on 1-1, which has no lanes', () => {
    for (let seed = 0; seed < 40; seed++) {
      const line = pickTapeForLevel('intro_neon', seed, facts11);
      expect(matchesFacts(line, facts11), line).toBe(true);
    }
  });

  it('keeps the lane lines on 2-2, which has lanes', () => {
    let sawLaneLine = false;
    for (let seed = 0; seed < 40; seed++) {
      const line = pickTapeForLevel('intro_neon', seed, facts22);
      expect(matchesFacts(line, facts22), line).toBe(true);
      if (/lane|flip|pink|teal/i.test(line)) sawLaneLine = true;
    }
    expect(sawLaneLine).toBe(true);
  });

  it('never tapes a letter or gate line on 1-1, which has none', () => {
    for (let seed = 0; seed < 40; seed++) {
      const line = pickTapeForLevel('intro_lcd', seed, facts11);
      expect(matchesFacts(line, facts11), line).toBe(true);
    }
  });

  it('never tapes a jammer line on a level without a jammer', () => {
    for (let seed = 0; seed < 40; seed++) {
      const line = pickTapeForLevel('jammer_warn', seed, facts11);
      expect(matchesFacts(line, facts11), line).toBe(true);
    }
  });

  it('always returns a non-empty line, even when nothing fits', () => {
    const empty = levelFacts(asLevel({ id: 'x', world: 1, name: 'x', playerStart: { x: 0, y: 0 }, legend: {}, map: [] }));
    for (const kind of KINDS) {
      const line = pickTapeForLevel(kind, 3, empty);
      expect(line.length).toBeGreaterThan(0);
      expect(line.length).toBeLessThanOrEqual(60);
    }
  });

  it('keeps the taped intros of every shipped level honest', () => {
    const levels = [level11, level21];
    for (const raw of levels) {
      const facts = levelFacts(asLevel(raw));
      const kind = introKind(facts.id === '1-1' ? 'meadow' : 'neon');
      for (let seed = 0; seed < 40; seed++) {
        const line = pickTapeForLevel(kind, seed, facts);
        expect(matchesFacts(line, facts), line).toBe(true);
      }
    }
  });
});

describe('the Green Glass intro tape', () => {
  const facts11 = levelFacts(asLevel(level11));
  const facts14 = levelFacts(asLevel(level14));
  const facts15 = levelFacts(asLevel(level15));
  const facts16 = levelFacts(asLevel(level16));

  it('only tapes a signal cell line where there is a signal cell', () => {
    for (let seed = 0; seed < 40; seed++) {
      const line = pickTapeForLevel('cell_intro', seed, facts14);
      expect(matchesFacts(line, facts14), line).toBe(true);
    }
    // On a level without a cell the picker falls back to a neutral line.
    for (let seed = 0; seed < 40; seed++) {
      const line = pickTapeForLevel('cell_intro', seed, facts11);
      expect(matchesFacts(line, facts11), line).toBe(true);
    }
  });

  it('only tapes a charger line where there is a charger', () => {
    for (let seed = 0; seed < 40; seed++) {
      const line = pickTapeForLevel('charger_intro', seed, facts15);
      expect(matchesFacts(line, facts15), line).toBe(true);
    }
    for (let seed = 0; seed < 40; seed++) {
      const line = pickTapeForLevel('charger_intro', seed, facts11);
      expect(matchesFacts(line, facts11), line).toBe(true);
    }
  });

  it('only tapes a dead wall line where there is a dead wall', () => {
    for (let seed = 0; seed < 40; seed++) {
      const line = pickTapeForLevel('deadwall_intro', seed, facts16);
      expect(matchesFacts(line, facts16), line).toBe(true);
    }
    for (let seed = 0; seed < 40; seed++) {
      const line = pickTapeForLevel('deadwall_intro', seed, facts11);
      expect(matchesFacts(line, facts11), line).toBe(true);
    }
  });

  it('keeps every Green Glass tape line at 60 characters or fewer', () => {
    for (const kind of ['cell_intro', 'charger_intro', 'deadwall_intro'] as const) {
      for (const line of TAPE[kind]) {
        expect(line.length, line).toBeLessThanOrEqual(60);
      }
    }
  });

  it('marks the Green Glass intros important, so they cut in', () => {
    expect(priorityForKind('cell_intro')).toBe(LinePriority.Important);
    expect(priorityForKind('charger_intro')).toBe(LinePriority.Important);
    expect(priorityForKind('deadwall_intro')).toBe(LinePriority.Important);
  });

  it('marks every mechanic intro important and excited', () => {
    // Each of the fifteen mechanics Puku introduces gets its own line, and it
    // has to cut in on a channel intro and show Puku's excited face.
    for (const kind of [
      'cell_intro',
      'charger_intro',
      'deadwall_intro',
      'prism_intro',
      'twin_intro',
      'nullwall_intro',
      'echo_intro',
      'lag_intro',
      'flicker_intro',
      'spool_intro',
      'tracker_intro',
      'bridge_intro',
      'flare_intro',
      'umbra_intro',
      'sequence_intro',
    ] as const) {
      expect(priorityForKind(kind), kind).toBe(LinePriority.Important);
      expect(moodForKind(kind), kind).toBe('excited');
    }
  });
});

describe('new event triggers', () => {
  it('cleans the gate word', () => {
    expect(cleanWord('tape')).toBe('TAPE');
    expect(cleanWord('a-b c1!')).toBe('ABC');
    expect(cleanWord('x'.repeat(30))).toHaveLength(12);
    expect(cleanWord(undefined)).toBe('');
    expect(cleanWord(42)).toBe('');
  });

  it('puts the word into gate tape, or falls back to the generic gate line', () => {
    for (let seed = 0; seed < 10; seed++) {
      const line = gateWordTape('tape', seed);
      expect(line).toContain('TAPE');
      expect(line).not.toContain(WORD_TOKEN);
      expect(line.length).toBeLessThanOrEqual(60);
    }
    expect(gateWordTape('', 0)).toBe(pickTape('gate', 0));
    expect(gateWordTape('123', 3)).toBe(pickTape('gate', 3));
    expect(gateWordTape('ABCDEFGHIJKLMNOP', 1).length).toBeLessThanOrEqual(60);
  });

  it('only jammed denials get a tip', () => {
    expect(isJammedDenial('jammed')).toBe(true);
    expect(isJammedDenial('blocked')).toBe(false);
    expect(isJammedDenial(undefined)).toBe(false);
  });

  it('warns about the jammer once per level', () => {
    const guard = new OncePerLevel();
    expect(guard.take()).toBe(true);
    expect(guard.take()).toBe(false);
    expect(guard.take()).toBe(false);
    guard.reset();
    expect(guard.take()).toBe(true);
  });

  it('limits the channel tip to once per gap', () => {
    const clock = { t: 0 };
    const cd = new Cooldown(() => clock.t, 8000);
    expect(cd.take()).toBe(true);
    clock.t = 7999;
    expect(cd.take()).toBe(false);
    clock.t = 8000;
    expect(cd.take()).toBe(true);
    cd.reset();
    expect(cd.take()).toBe(true);
  });

  it('picks the par tape only when the par was beaten', () => {
    expect(completeTapeKind(true)).toBe('level_complete_par');
    expect(completeTapeKind(false)).toBe('level_complete');
  });

  it('has tape for every new kind', () => {
    for (const kind of ['gate_word', 'jammer_warn', 'channel_jammed', 'level_complete', 'level_complete_par'] as const) {
      expect(TAPE[kind].length).toBeGreaterThanOrEqual(4);
      for (let seed = 0; seed < 8; seed++) expect(pickTape(kind, seed).length).toBeGreaterThan(0);
    }
  });
});

describe('RateLimiter', () => {
  const make = () => {
    const clock = { t: 0 };
    const limiter = new RateLimiter(() => clock.t, { minGapMs: 1000, maxPerLevel: 3, backoffMs: 5000 });
    return { clock, limiter };
  };

  it('allows the first request, then enforces one in flight and a gap', () => {
    const { clock, limiter } = make();
    expect(limiter.canRequest()).toBe(true);
    limiter.markRequest();
    clock.t = 5000;
    expect(limiter.canRequest()).toBe(false); // still in flight
    limiter.markSuccess();
    expect(limiter.canRequest()).toBe(true);
    limiter.markRequest();
    limiter.markSuccess();
    clock.t = 5500;
    expect(limiter.canRequest()).toBe(false); // gap
    clock.t = 6000;
    expect(limiter.canRequest()).toBe(true);
  });

  it('caps requests per level and resets', () => {
    const { clock, limiter } = make();
    for (let i = 0; i < 3; i++) {
      expect(limiter.canRequest()).toBe(true);
      limiter.markRequest();
      limiter.markSuccess();
      clock.t += 1000;
    }
    expect(limiter.canRequest()).toBe(false);
    limiter.resetLevel();
    expect(limiter.canRequest()).toBe(true);
  });

  it('backs off after a failure', () => {
    const { clock, limiter } = make();
    limiter.markRequest();
    clock.t = 100;
    limiter.markFailure();
    clock.t = 2000;
    expect(limiter.canRequest()).toBe(false);
    clock.t = 5100;
    expect(limiter.canRequest()).toBe(true);
  });

  it('uses the documented defaults', () => {
    const clock = { t: 0 };
    const limiter = new RateLimiter(() => clock.t);
    limiter.markRequest();
    limiter.markSuccess();
    clock.t = 5999;
    expect(limiter.canRequest()).toBe(false);
    clock.t = 6000;
    expect(limiter.canRequest()).toBe(true);
    limiter.markRequest();
    limiter.markFailure();
    clock.t = 6000 + 29_999;
    expect(limiter.canRequest()).toBe(false);
    clock.t = 6000 + 30_000;
    expect(limiter.canRequest()).toBe(true);
  });
});

describe('line priority and mood', () => {
  it('marks the jammer lines important and the hint critical', () => {
    expect(priorityForKind('jammer_warn')).toBe(LinePriority.Important);
    expect(priorityForKind('channel_jammed')).toBe(LinePriority.Important);
    expect(priorityForKind('hint_generic')).toBe(LinePriority.Critical);
  });

  it('marks the intros minor and everything else normal', () => {
    for (const kind of ['intro_lcd', 'intro_neon', 'intro_glitch', 'intro_default'] as const) {
      expect(priorityForKind(kind)).toBe(LinePriority.Minor);
    }
    for (const kind of ['death_spike', 'death_enemy', 'death_fall', 'death_many', 'gate', 'gate_word', 'level_complete', 'level_complete_par'] as const) {
      expect(priorityForKind(kind)).toBe(LinePriority.Normal);
    }
  });

  it('picks a face for every kind', () => {
    for (const kind of KINDS) {
      expect(['happy', 'worried', 'excited']).toContain(moodForKind(kind));
    }
    expect(moodForKind('jammer_warn')).toBe('worried');
    expect(moodForKind('death_spike')).toBe('worried');
    expect(moodForKind('gate_word')).toBe('excited');
    expect(moodForKind('hint_generic')).toBe('excited');
    expect(moodForKind('death_enemy')).toBe('happy');
  });
});

describe('nearestMissingHint', () => {
  const level = {
    glyphs: [
      { x: 12, y: 14, letter: 'P' },
      { x: 24, y: 8, letter: 'I' },
      { x: 50, y: 11, letter: 'N' },
      { x: 70, y: 14, letter: 'G' },
      { x: 90, y: 14, letter: 'Z' },
      { x: 5, y: 14, letter: 'Q' },
    ],
    gates: [
      { x: 100, word: 'ZZ' },
      { x: 76, word: 'PING' },
    ],
  };

  it('targets the first unspellable gate (lowest x) and the nearest missing glyph', () => {
    const h = nearestMissingHint(level, ['P', 'I'], { x: 40, y: 14 });
    expect(h).toEqual({ letter: 'N', dir: 'ahead and up', dist: 10 });
  });

  it('describes direction words', () => {
    const behind = nearestMissingHint(level, ['I', 'N', 'G'], { x: 40, y: 14 });
    expect(behind?.letter).toBe('P');
    expect(behind?.dir).toBe('behind you');
    const high = nearestMissingHint(level, ['P', 'I', 'G'], { x: 38, y: 17 });
    expect(high?.dir).toBe('ahead and up high');
    const back = nearestMissingHint(level, ['P', 'N', 'G'], { x: 40, y: 15 });
    expect(back?.letter).toBe('I');
    expect(back?.dir).toBe('behind you and up high');
    const below = nearestMissingHint(level, ['P', 'I', 'N'], { x: 70, y: 8 });
    expect(below?.dir).toBe('below you');
  });

  it('moves on to the next gate when the first is spellable', () => {
    const h = nearestMissingHint(level, ['P', 'I', 'N', 'G'], { x: 80, y: 14 });
    expect(h?.letter).toBe('Z');
  });

  it('returns null when nothing is missing', () => {
    expect(nearestMissingHint(level, ['P', 'I', 'N', 'G', 'Z', 'Z'], { x: 0, y: 0 })).toBeNull();
    expect(nearestMissingHint({ glyphs: [], gates: [] }, [], { x: 0, y: 0 })).toBeNull();
  });

  it('returns null when a missing letter has no glyph in the level', () => {
    expect(nearestMissingHint({ glyphs: [], gates: [{ x: 5, word: 'AB' }] }, [], { x: 0, y: 0 })).toBeNull();
  });
});

describe('hintTape', () => {
  it('keeps the letter, the direction and fits 60 characters', () => {
    const h = { letter: 'N', dir: 'behind you and up high', dist: 123 };
    const line = hintTape(h);
    expect(line).toContain('N');
    expect(line).toContain('behind you and up high');
    expect(line.length).toBeLessThanOrEqual(60);
    expect(hintTape({ letter: 'N', dir: 'ahead and up high', dist: 12 })).toBe('The N is ahead and up high, about 12 tiles.');
  });
});
