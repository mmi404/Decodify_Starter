import { describe, expect, it } from 'vitest';
import { beatsPar, parFor, PAR_MS } from '@/data/parTimes';
import { allLevels } from '@/levels/worlds';

describe('par times', () => {
  it('every level has a positive par in whole seconds', () => {
    for (const level of allLevels()) {
      const par = parFor(level.id);
      expect(par, level.id).toBeDefined();
      expect(par! > 0 && par! % 1000 === 0, level.id).toBe(true);
    }
  });

  it('has no pars for unknown levels', () => {
    for (const id of Object.keys(PAR_MS)) {
      expect(allLevels().some((l) => l.id === id), id).toBe(true);
    }
    expect(parFor('nope')).toBeUndefined();
    expect(parFor('toString')).toBeUndefined();
  });

  it('beatsPar is inclusive of the par and false above it', () => {
    const par = parFor('1-1')!;
    expect(beatsPar('1-1', par - 1)).toBe(true);
    expect(beatsPar('1-1', par)).toBe(true);
    expect(beatsPar('1-1', par + 1)).toBe(false);
  });

  it('beatsPar is false for unknown ids and non-finite times', () => {
    expect(beatsPar('nope', 0)).toBe(false);
    expect(beatsPar('1-1', Number.NaN)).toBe(false);
  });
});
