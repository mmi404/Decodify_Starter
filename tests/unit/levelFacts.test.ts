import { describe, expect, it } from 'vitest';
import level11 from '../../src/levels/channel1/1-1.json';
import level12 from '../../src/levels/channel1/1-2.json';
import level13 from '../../src/levels/channel1/1-3.json';
import level21 from '../../src/levels/channel2/2-1.json';
import level31 from '../../src/levels/channel3/3-1.json';
import level41 from '../../src/levels/channel4/4-1.json';
import {
  factsForPrompt,
  hasMechanic,
  levelFacts,
  matchesFacts,
  unsupportedMechanics,
} from '../../src/ai/levelFacts';
import type { LevelDef } from '../../src/types';

const asLevel = (raw: unknown) => raw as unknown as LevelDef;

describe('levelFacts', () => {
  it('describes 1-1: no lanes, no letters, no gates', () => {
    const facts = levelFacts(asLevel(level11));
    expect(facts.id).toBe('1-1');
    expect(facts.name).toBe('Warm Up');
    expect(facts.channel).toBe('TEST PATTERN');
    expect(hasMechanic(facts, 'lane switching')).toBe(false);
    expect(hasMechanic(facts, 'cipher letters')).toBe(false);
    expect(hasMechanic(facts, 'cipher gates')).toBe(false);
    expect(hasMechanic(facts, 'spikes')).toBe(true);
    expect(hasMechanic(facts, 'springs')).toBe(true);
    expect(hasMechanic(facts, 'enemies')).toBe(true);
  });

  it('describes 1-3: letters and a gate, but no lanes', () => {
    const facts = levelFacts(asLevel(level13));
    expect(facts.channel).toBe('GREEN GLASS');
    expect(hasMechanic(facts, 'cipher letters')).toBe(true);
    expect(hasMechanic(facts, 'cipher gates')).toBe(true);
    expect(hasMechanic(facts, 'lane switching')).toBe(false);
    expect(hasMechanic(facts, 'static jammer')).toBe(false);
  });

  it('describes 2-1: lanes, letters, a gate and a jammer', () => {
    const facts = levelFacts(asLevel(level21));
    expect(facts.channel).toBe('NEON DUSK STRIP');
    expect(hasMechanic(facts, 'lane switching')).toBe(true);
    expect(hasMechanic(facts, 'cipher letters')).toBe(true);
    expect(hasMechanic(facts, 'cipher gates')).toBe(true);
    expect(hasMechanic(facts, 'static jammer')).toBe(true);
  });

  it('reads the mechanics off the map tiles', () => {
    const facts = levelFacts(asLevel(level12));
    expect(hasMechanic(facts, 'springs')).toBe(true);
    expect(hasMechanic(facts, 'one-way platforms')).toBe(true);
    expect(hasMechanic(facts, 'moving platforms')).toBe(true);
  });

  it('survives a missing level', () => {
    const facts = levelFacts(undefined);
    expect(facts.mechanics).toEqual([]);
    expect(facts.name).toBe('this channel');
  });

  it('puts the name, the channel and the mechanics in the prompt', () => {
    const facts = levelFacts(asLevel(level11));
    const prompt = factsForPrompt(facts);
    expect(prompt.level).toBe('Warm Up');
    expect(prompt.channel).toBe('TEST PATTERN');
    expect(prompt.channelNumber).toBe('CH 00');
    expect(prompt.mechanics).toContain('enemies');
    expect(prompt.mechanics).not.toContain('lane switching');
  });
});

describe('matchesFacts', () => {
  const facts11 = levelFacts(asLevel(level11));
  const facts21 = levelFacts(asLevel(level21));

  it('rejects a line about lanes on a level without lanes', () => {
    expect(matchesFacts('Get a feel for the lanes, courier.', facts11)).toBe(false);
    expect(unsupportedMechanics('Get a feel for the lanes, courier.', facts11)).toContain(
      'lane switching',
    );
  });

  it('rejects a line about flipping the channels without lane blocks', () => {
    expect(matchesFacts('Flip with C, courier!', facts11)).toBe(false);
    expect(matchesFacts('Swap the pink and teal lanes!', facts11)).toBe(false);
  });

  it('rejects a line about letters or gates on a level without them', () => {
    expect(matchesFacts('Hunt the floating letters.', facts11)).toBe(false);
    expect(matchesFacts('Spell the gate word to get through.', facts11)).toBe(false);
  });

  it('rejects a line about a jammer where there is none', () => {
    expect(matchesFacts('A jammer is close. Keep clear!', facts11)).toBe(false);
  });

  it('accepts a line about lanes on a level that has lanes', () => {
    expect(matchesFacts('Get a feel for the lanes, courier.', facts21)).toBe(true);
    expect(matchesFacts('Flip with C when the pink lane is blocked.', facts21)).toBe(true);
  });

  it('accepts a line about letters and gates where they exist', () => {
    expect(matchesFacts('Collect the floating letters.', facts21)).toBe(true);
    expect(matchesFacts('Spell the gate word to get through.', facts21)).toBe(true);
  });

  it('accepts a line that mentions nothing in particular', () => {
    expect(matchesFacts('Nice air out there, courier!', facts11)).toBe(true);
    expect(matchesFacts('Jump before the edge, courier.', facts11)).toBe(true);
  });

  it('does not mistake the radio word "static" for a jammer', () => {
    expect(matchesFacts('Signal FM, comin\' at you through the static!', facts11)).toBe(true);
  });

  it('does not mistake "flip through the static" for lane switching', () => {
    expect(matchesFacts('Flip through the static, courier.', facts11)).toBe(true);
  });

  it('reports every mechanic a line gets wrong', () => {
    const wrong = unsupportedMechanics('Flip the lanes and spell the gate word.', facts11);
    expect(wrong).toContain('lane switching');
    expect(wrong).toContain('cipher gates');
  });
});
