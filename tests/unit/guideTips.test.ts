import { describe, expect, it } from 'vitest';
import { tipForLevel } from '@/data/guideTips';
import { allLevels } from '@/levels/worlds';
import { levelFacts, matchesFacts } from '@/ai/levelFacts';

/**
 * The level guide tips are Puku's coaching lines for a level card.
 *
 * The rule they have to obey: a tip may only talk about a mechanic the level
 * really holds. A tip that mentions a wall on a level without walls sends the
 * player looking for something that is not there.
 */
describe('the level guide tips', () => {
  it('gives every shipped level its own tip', () => {
    for (const level of allLevels()) {
      const tip = tipForLevel(level.id, false);
      expect(tip, level.id).toBeDefined();
      expect(tip.headline.length, level.id).toBeGreaterThan(0);
      expect(tip.lines.length, level.id).toBeGreaterThan(0);
      // A card is narrow: a headline that wraps breaks the booth layout.
      expect(tip.headline.length, level.id).toBeLessThanOrEqual(24);
    }
  });

  it('never mentions a mechanic the level does not have', () => {
    for (const level of allLevels()) {
      const facts = levelFacts(level);
      const tip = tipForLevel(level.id, false);
      for (const line of tip.lines) {
        expect(matchesFacts(line, facts), `${level.id}: "${line}"`).toBe(true);
      }
    }
  });

  it('never mentions a mechanic the level does not have, locked or not', () => {
    for (const level of allLevels()) {
      const facts = levelFacts(level);
      const tip = tipForLevel(level.id, true);
      for (const line of tip.lines) {
        expect(matchesFacts(line, facts), `${level.id}: "${line}"`).toBe(true);
      }
    }
  });

  it('teaches the Signal Cell on 1-4', () => {
    const tip = tipForLevel('1-4', false);
    expect(tip.lines.join(' ')).toMatch(/cell/i);
  });

  it('teaches the Charger on 1-5', () => {
    const tip = tipForLevel('1-5', false);
    expect(tip.lines.join(' ')).toMatch(/drone|dash/i);
  });

  it('teaches the Dead Channel Wall on 1-6', () => {
    const tip = tipForLevel('1-6', false);
    expect(tip.lines.join(' ')).toMatch(/wall/i);
  });

  it('does not teach the charger on 1-4, which has none', () => {
    const tip = tipForLevel('1-4', false);
    expect(tip.lines.join(' ')).not.toMatch(/drone|dash/i);
  });

  it('does not teach the dead wall on 1-5, which has none', () => {
    const tip = tipForLevel('1-5', false);
    expect(tip.lines.join(' ')).not.toMatch(/wall/i);
  });
});
