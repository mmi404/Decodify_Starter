import { describe, expect, it } from 'vitest';
import level11 from '../../src/levels/channel1/1-1.json';
import level12 from '../../src/levels/channel1/1-2.json';
import level13 from '../../src/levels/channel1/1-3.json';
import level14 from '../../src/levels/channel1/1-4.json';
import level15 from '../../src/levels/channel1/1-5.json';
import level16 from '../../src/levels/channel1/1-6.json';
import level18 from '../../src/levels/channel1/1-8.json';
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

  it('describes 1-4: a signal cell, but no charger and no dead wall', () => {
    const facts = levelFacts(asLevel(level14));
    expect(hasMechanic(facts, 'signal cell')).toBe(true);
    expect(hasMechanic(facts, 'charger')).toBe(false);
    expect(hasMechanic(facts, 'dead wall')).toBe(false);
  });

  it('describes 1-5: a charger, but no signal cell and no dead wall', () => {
    const facts = levelFacts(asLevel(level15));
    expect(hasMechanic(facts, 'charger')).toBe(true);
    expect(hasMechanic(facts, 'enemies')).toBe(true);
    expect(hasMechanic(facts, 'signal cell')).toBe(false);
    expect(hasMechanic(facts, 'dead wall')).toBe(false);
  });

  it('describes 1-6: a signal cell and a dead wall', () => {
    const facts = levelFacts(asLevel(level16));
    expect(hasMechanic(facts, 'signal cell')).toBe(true);
    expect(hasMechanic(facts, 'dead wall')).toBe(true);
    expect(hasMechanic(facts, 'charger')).toBe(true);
  });

  it('describes 1-8: all three Green Glass mechanics', () => {
    const facts = levelFacts(asLevel(level18));
    expect(hasMechanic(facts, 'signal cell')).toBe(true);
    expect(hasMechanic(facts, 'charger')).toBe(true);
    expect(hasMechanic(facts, 'dead wall')).toBe(true);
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

  it('does not mistake the radio word "antenna" for a checkpoint', () => {
    // Puku signs off with "hold on to your antenna" on every channel, so the
    // word alone is not the relay mast mechanic.
    expect(matchesFacts('Next stop on the dial. Hold on to your antenna!', facts11)).toBe(true);
    expect(matchesFacts('The relay antenna is lit.', facts11)).toBe(false);
    expect(unsupportedMechanics('The relay antenna is lit.', facts11)).toContain('checkpoints');
  });

  it('reports every mechanic a line gets wrong', () => {
    const wrong = unsupportedMechanics('Flip the lanes and spell the gate word.', facts11);
    expect(wrong).toContain('lane switching');
    expect(wrong).toContain('cipher gates');
  });
});

describe('the Green Glass mechanics', () => {
  const facts11 = levelFacts(asLevel(level11));
  const facts14 = levelFacts(asLevel(level14));
  const facts15 = levelFacts(asLevel(level15));
  const facts16 = levelFacts(asLevel(level16));

  it('rejects a line about a signal cell where there is none', () => {
    expect(matchesFacts('Grab the green signal cell!', facts11)).toBe(false);
    expect(matchesFacts('That overdrive will get you across.', facts11)).toBe(false);
    expect(unsupportedMechanics('Grab the green signal cell!', facts11)).toContain('signal cell');
  });

  it('rejects a line about a charger where there is none', () => {
    expect(matchesFacts('That pink drone is about to dash.', facts11)).toBe(false);
    expect(unsupportedMechanics('Watch the charger drone.', facts11)).toContain('charger');
  });

  it('rejects a line about a dead wall where there is none', () => {
    expect(matchesFacts('The dead wall burns open.', facts11)).toBe(false);
    expect(unsupportedMechanics('The dead wall burns open.', facts11)).toContain('dead wall');
  });

  it('accepts a signal cell line on a level that has one', () => {
    expect(matchesFacts('Grab the green signal cell!', facts14)).toBe(true);
    expect(matchesFacts('The overdrive gets you across.', facts14)).toBe(true);
  });

  it('accepts a charger line on a level that has one', () => {
    expect(matchesFacts('That pink drone is about to dash.', facts15)).toBe(true);
  });

  it('accepts a dead wall line on a level that has one', () => {
    expect(matchesFacts('The dead wall burns open.', facts16)).toBe(true);
  });

  it('keeps the three Green Glass mechanics apart', () => {
    // 1-4 has a cell but no wall and no drone.
    expect(matchesFacts('The dead wall burns open.', facts14)).toBe(false);
    expect(matchesFacts('That pink drone is about to dash.', facts14)).toBe(false);
    // 1-5 has a drone but no cell and no wall.
    expect(matchesFacts('Grab the green signal cell!', facts15)).toBe(false);
    expect(matchesFacts('The dead wall burns open.', facts15)).toBe(false);
  });

  it('sees a plural "drones" as the charger, not just the singular', () => {
    // A tape line that says "Charge drones do not walk" has to be caught on a
    // level without a charger, or Puku talks about a drone that is not there.
    expect(matchesFacts('Charge drones do not walk. They lunge.', facts14)).toBe(false);
    expect(unsupportedMechanics('Charge drones do not walk.', facts14)).toContain('charger');
    expect(matchesFacts('The drones are everywhere.', facts14)).toBe(false);
    // ...but on a level that has one, it is fine.
    expect(matchesFacts('Charge drones do not walk.', facts15)).toBe(true);
  });

  it('does not mistake the cell for the charger', () => {
    // "Charge up with the signal cell" is about the cell, not about a drone,
    // so on a level that has a cell it must not be read as a charger line.
    expect(matchesFacts('Charge up with the signal cell, courier.', facts14)).toBe(true);
    expect(unsupportedMechanics('Charge up with the signal cell, courier.', facts14)).toEqual([]);
  });
});
