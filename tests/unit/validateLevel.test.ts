import { describe, expect, it } from 'vitest';
import { validateLevel } from '@/utils/validateLevel';

function level(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: '1-1',
    world: 1,
    name: 'Test Level',
    playerStart: { x: 1, y: 1 },
    legend: { '#': 'solid', '^': 'spike' },
    map: ['#####', '#...#', '#...#', '#####'],
    objects: [{ type: 'goal', x: 3, y: 2 }],
    ...overrides,
  };
}

describe('validateLevel', () => {
  it('accepts a well-formed level', () => {
    const { errors, warnings } = validateLevel(level(), 'ok.json');
    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);
  });

  it('rejects ragged rows', () => {
    const { errors } = validateLevel(level({ map: ['#####', '#...'] }));
    expect(errors.join('\n')).toContain('all rows must match');
  });

  it('rejects characters missing from the legend', () => {
    const { errors } = validateLevel(level({ map: ['#####', '#..X#', '#####', '#####'] }));
    expect(errors.join('\n')).toContain('"X"');
  });

  it('rejects a spawn inside a solid tile', () => {
    const { errors } = validateLevel(level({ playerStart: { x: 0, y: 0 } }));
    expect(errors.join('\n')).toContain('inside a solid tile');
  });

  it('rejects a level with no goal', () => {
    const { errors } = validateLevel(level({ objects: [] }));
    expect(errors.join('\n')).toContain('no `goal`');
  });

  it('rejects an unknown tile kind', () => {
    const { errors } = validateLevel(level({ legend: { '#': 'lava' } }));
    expect(errors.join('\n')).toContain('unknown tile kind');
  });

  it('warns about objects outside the map', () => {
    const { errors, warnings } = validateLevel(
      level({
        objects: [
          { type: 'goal', x: 3, y: 2 },
          { type: 'coin', x: 99, y: 2 },
        ],
      }),
    );
    expect(errors).toEqual([]);
    expect(warnings.join('\n')).toContain('outside the map');
  });

  it('rejects non-object input without throwing', () => {
    const { errors } = validateLevel(null);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects an empty map', () => {
    const { errors } = validateLevel(level({ map: [] }));
    expect(errors.join('\n')).toContain('non-empty');
  });
});

describe('validateLevel: Signal Lost objects', () => {
  const goal = { type: 'goal', x: 3, y: 2 };
  const glyphs = ['P', 'I', 'N', 'G'].map((letter, i) => ({ type: 'glyph', x: i, y: 2, letter }));

  it('accepts glyphs, a spellable gate and band blocks', () => {
    const { errors } = validateLevel(
      level({
        objects: [
          goal,
          ...glyphs,
          { type: 'gate.cipher', x: 3, y: 2, word: 'ping', h: 3 },
          { type: 'block.band', x: 2, y: 2, band: 'A', w: 2, h: 1 },
          { type: 'block.band', x: 1, y: 1, band: 'B' },
        ],
      }),
    );
    expect(errors).toEqual([]);
  });

  it('rejects a gate word that the level glyphs cannot spell', () => {
    const { errors } = validateLevel(
      level({ objects: [goal, glyphs[0], { type: 'gate.cipher', x: 3, y: 2, word: 'PING' }] }),
    );
    expect(errors.join('\n')).toContain('gate word "PING" cannot be spelled: missing I, N, G');
  });

  it('rejects a bad glyph letter', () => {
    const { errors } = validateLevel(
      level({ objects: [goal, { type: 'glyph', x: 1, y: 1, letter: '7' }] }),
    );
    expect(errors.join('\n')).toContain('letter');
  });

  it('rejects a bad gate word and bad gate height', () => {
    const { errors } = validateLevel(
      level({
        objects: [goal, { type: 'gate.cipher', x: 1, y: 1, word: 'no way' }],
      }),
    );
    expect(errors.join('\n')).toContain('word');
    const tall = validateLevel(
      level({ objects: [goal, ...glyphs, { type: 'gate.cipher', x: 1, y: 1, word: 'PING', h: 9 }] }),
    );
    expect(tall.errors.join('\n')).toContain('from 1 to 8');
  });

  it('rejects a bad band and bad block size', () => {
    const { errors } = validateLevel(
      level({
        objects: [goal, { type: 'block.band', x: 1, y: 1, band: 'C', w: 0 }],
      }),
    );
    const text = errors.join('\n');
    expect(text).toContain('"A" or "B"');
    expect(text).toContain('from 1 to 20');
  });

  it('rejects playerStart inside an A block but allows a B block', () => {
    const inside = validateLevel(
      level({ objects: [goal, { type: 'block.band', x: 1, y: 1, band: 'A', w: 2, h: 1 }] }),
    );
    expect(inside.errors.join('\n')).toContain('playerStart');
    const ok = validateLevel(
      level({ objects: [goal, { type: 'block.band', x: 1, y: 1, band: 'B', w: 2, h: 1 }] }),
    );
    expect(ok.errors).toEqual([]);
  });

  it('checks checkpoint placement', () => {
    const ok = validateLevel(level({ objects: [{ type: 'goal', x: 3, y: 2 }, { type: 'checkpoint', x: 2, y: 2 }] }));
    expect(ok.errors).toEqual([]);
    expect(ok.warnings).toEqual([]);

    const inside = validateLevel(level({ objects: [{ type: 'goal', x: 3, y: 2 }, { type: 'checkpoint', x: 0, y: 1 }] }));
    expect(inside.errors.join(' ')).toContain('inside a solid tile');

    const floating = validateLevel(level({ objects: [{ type: 'goal', x: 3, y: 2 }, { type: 'checkpoint', x: 2, y: 1 }] }));
    expect(floating.errors).toEqual([]);
    expect(floating.warnings.join(' ')).toContain('no solid ground');

    const onSpikes = validateLevel(
      level({
        map: ['#####', '#.^.#', '#####', '#####'],
        objects: [{ type: 'goal', x: 1, y: 1 }, { type: 'checkpoint', x: 2, y: 1 }],
      }),
    );
    expect(onSpikes.errors.join(' ')).toContain('spike tile');
  });

  it('rejects an enemy inside a solid tile', () => {
    const inside = validateLevel(
      level({ objects: [{ type: 'goal', x: 3, y: 2 }, { type: 'enemy.tracker', x: 0, y: 1 }] }),
    );
    expect(inside.errors.join(' ')).toContain('inside a solid tile');

    const ok = validateLevel(
      level({ objects: [{ type: 'goal', x: 3, y: 2 }, { type: 'enemy.tracker', x: 2, y: 2 }] }),
    );
    expect(ok.errors).toEqual([]);
  });
});
