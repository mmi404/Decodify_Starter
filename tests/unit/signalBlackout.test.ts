import { describe, expect, it } from 'vitest';
import {
  COURIER_GLOW_RADIUS_PX,
  FLARE_FADE_MS,
  FLARE_MS,
  FLARE_RADIUS_PX,
  Flare,
  isLit,
  lightAt,
  lightRadius,
} from '../../src/systems/flare';
import { UmbraBrain, UMBRA_CRAWL_SPEED, umbraCanBeStomped } from '../../src/systems/umbra';
import {
  GATE_KEYS,
  GATE_KEY_CODES,
  GATE_STEP_MS,
  MAX_SEQUENCE_LENGTH,
  SequenceGate,
  gateInputFromKey,
  parseSequence,
} from '../../src/systems/sequenceGate';
import { buildGrid, isWallInBand } from '../../src/solve/grid';
import { computeReachability } from '../../src/solve/reach';
import { modelFor } from '../../src/solve/movement';
import { levelFacts } from '../../src/ai/levelFacts';
import { TAPE } from '../../src/data/djLines';
import { MILESTONES } from '../../src/milestones/milestones';

/**
 * The three Signal Blackout mechanics.
 *
 * The rules of each mechanic live in `src/systems`, away from Phaser, so
 * they can be tested here in plain Node. These tests are the promise that
 * each mechanic behaves the way the levels and Puku's lines say it does.
 */

/* ----------------------------------------------------------------- the flare */

describe('the flare', () => {
  it('is spent until it is lit', () => {
    const flare = new Flare();
    expect(flare.isLit).toBe(false);
    expect(flare.isBurning).toBe(false);
    expect(flare.reading()).toEqual({ state: 'spent', brightness: 0, remaining: 0 });
  });

  it('lights when it is lit', () => {
    const flare = new Flare();
    flare.ignite();
    expect(flare.isLit).toBe(true);
    expect(flare.isBurning).toBe(true);
    const reading = flare.reading();
    expect(reading.state).toBe('burning');
    expect(reading.brightness).toBe(1);
  });

  it('lights again when a second flare is taken after the first burned out', () => {
    const flare = new Flare();
    flare.ignite();
    flare.update(FLARE_MS);
    expect(flare.reading().state).toBe('spent');

    flare.ignite();
    const reading = flare.reading();
    expect(reading.state).toBe('burning');
    expect(reading.brightness).toBe(1);
    expect(reading.remaining).toBe(FLARE_MS);
    expect(lightRadius(reading)).toBe(FLARE_RADIUS_PX);
  });

  it('tops the timer up when a flare is taken while another burns', () => {
    const flare = new Flare();
    flare.ignite();
    flare.update(3000);
    expect(flare.reading().remaining).toBe(FLARE_MS - 3000);

    flare.ignite();
    expect(flare.reading()).toEqual({ state: 'burning', brightness: 1, remaining: FLARE_MS });
    // The second flare then burns for its own full time.
    flare.update(FLARE_MS - FLARE_FADE_MS - 10);
    expect(flare.reading().state).toBe('burning');
  });

  it('never shortens the light when a flare is taken while another fades', () => {
    const flare = new Flare();
    flare.ignite();
    flare.update(FLARE_MS - 600);
    expect(flare.reading().state).toBe('fading');

    flare.ignite();
    const reading = flare.reading();
    expect(reading.state).toBe('burning');
    expect(reading.brightness).toBe(1);
    expect(reading.remaining).toBe(FLARE_MS);
  });

  it('burns for the full time', () => {
    const flare = new Flare();
    flare.ignite();
    flare.update(FLARE_MS - FLARE_FADE_MS - 10);
    expect(flare.isBurning).toBe(true);
    expect(flare.reading().state).toBe('burning');
  });

  it('fades over its last stretch', () => {
    const flare = new Flare();
    flare.ignite();
    flare.update(FLARE_MS - FLARE_FADE_MS);
    const reading = flare.reading();
    expect(reading.state).toBe('fading');
    expect(reading.brightness).toBeGreaterThan(0);
    expect(reading.brightness).toBeLessThan(1);
  });

  it('goes out at the end', () => {
    const flare = new Flare();
    flare.ignite();
    flare.update(FLARE_MS);
    expect(flare.isBurning).toBe(false);
    expect(flare.reading().state).toBe('spent');
    expect(flare.reading().brightness).toBe(0);
  });

  it('goes out on reset', () => {
    const flare = new Flare();
    flare.ignite();
    flare.update(1000);
    flare.reset();
    expect(flare.isLit).toBe(false);
    expect(flare.isBurning).toBe(false);
    expect(flare.reading()).toEqual({ state: 'spent', brightness: 0, remaining: 0 });
    expect(lightRadius(flare.reading())).toBe(COURIER_GLOW_RADIUS_PX);
    // A new attempt starts dark, and the next flare burns its full time.
    flare.ignite();
    expect(flare.reading().remaining).toBe(FLARE_MS);
  });

  it('ignores a negative or broken frame time', () => {
    const flare = new Flare();
    flare.ignite();
    flare.update(-100);
    expect(flare.reading().remaining).toBe(FLARE_MS);
    flare.update(Number.NaN);
    expect(flare.reading().remaining).toBe(FLARE_MS);
  });

  it('keeps a readable light even with no flare', () => {
    // The courier always carries a small glow, so the level is never so dark
    // that the floor cannot be read.
    expect(COURIER_GLOW_RADIUS_PX).toBeGreaterThan(0);
    expect(lightRadius(null)).toBe(COURIER_GLOW_RADIUS_PX);
  });

  it('widens the light while it burns', () => {
    const flare = new Flare();
    flare.ignite();
    const reading = flare.reading();
    expect(lightRadius(reading)).toBe(FLARE_RADIUS_PX);
    expect(FLARE_RADIUS_PX).toBeGreaterThan(COURIER_GLOW_RADIUS_PX);
  });

  it('never lets the light shrink while the flare fades', () => {
    // A fading flare dims, but it does not pull the light in: the courier
    // always sees exactly as far as they did a moment ago.
    const flare = new Flare();
    flare.ignite();
    flare.update(FLARE_MS - FLARE_FADE_MS);
    expect(lightRadius(flare.reading())).toBe(FLARE_RADIUS_PX);
  });

  it('goes back to the small glow when the flare is out', () => {
    const flare = new Flare();
    flare.ignite();
    flare.update(FLARE_MS);
    expect(lightRadius(flare.reading())).toBe(COURIER_GLOW_RADIUS_PX);
  });

  it('lights the ground the courier is standing on', () => {
    const flare = new Flare();
    flare.ignite();
    const light = lightAt(100, 100, flare.reading());
    expect(light.radius).toBe(FLARE_RADIUS_PX);
    expect(isLit(light.x, light.y, 100, 100, light.radius)).toBe(true);
    expect(isLit(light.x, light.y, 100 + FLARE_RADIUS_PX + 10, 100, light.radius)).toBe(false);
  });

  it('always keeps a dim glow of its own', () => {
    const light = lightAt(100, 100, null);
    expect(light.brightness).toBeGreaterThan(0);
    expect(light.radius).toBe(COURIER_GLOW_RADIUS_PX);
  });
});

/* ----------------------------------------------------------------- the umbra */

describe('the umbra', () => {
  /** A Flare that is burning bright. */
  const lit = (): ReturnType<Flare['reading']> => {
    const flare = new Flare();
    flare.ignite();
    return flare.reading();
  };

  it('is hidden in the dark', () => {
    const brain = new UmbraBrain();
    const result = brain.update({ x: 0, y: 100 }, { x: 400, y: 100 }, null);
    expect(result.visibility).toBe('hidden');
    expect(brain.isDangerous).toBe(false);
  });

  it('does not move in the dark', () => {
    // The light decides when the meeting happens. An Umbra in the dark waits,
    // so the courier is never ambushed.
    const brain = new UmbraBrain();
    const result = brain.update({ x: 0, y: 100 }, { x: 400, y: 100 }, null);
    expect(result.vx).toBe(0);
  });

  it('is lit when the courier is standing next to it', () => {
    // Even without a flare, the courier's own glow lights an Umbra right
    // beside them, so a hit is never a surprise.
    const brain = new UmbraBrain();
    const result = brain.update({ x: 100, y: 100 }, { x: 100, y: 100 }, null);
    expect(result.visibility).toBe('lit');
    expect(brain.isDangerous).toBe(true);
  });

  it('is lit when the flare reaches it', () => {
    const brain = new UmbraBrain();
    const result = brain.update({ x: 0, y: 100 }, { x: 120, y: 100 }, lit());
    expect(result.visibility).toBe('lit');
  });

  it('stays hidden when the flare does not reach it', () => {
    const brain = new UmbraBrain();
    const result = brain.update(
      { x: 0, y: 100 },
      { x: FLARE_RADIUS_PX + 60, y: 100 },
      lit(),
    );
    expect(result.visibility).toBe('hidden');
  });

  it('crawls towards the courier when it is lit', () => {
    const brain = new UmbraBrain();
    const result = brain.update({ x: 200, y: 100 }, { x: 100, y: 100 }, lit());
    expect(result.vx).toBe(UMBRA_CRAWL_SPEED);
  });

  it('crawls the other way when the courier is on the other side', () => {
    const brain = new UmbraBrain();
    const result = brain.update({ x: 0, y: 100 }, { x: 100, y: 100 }, lit());
    expect(result.vx).toBe(-UMBRA_CRAWL_SPEED);
  });

  it('is slow enough to outrun', () => {
    // The Umbra crawls. It never charges, so the courier can always step
    // away from it or stomp it.
    expect(UMBRA_CRAWL_SPEED).toBeLessThan(60);
  });

  it('can only be stomped while it is lit', () => {
    expect(umbraCanBeStomped('lit')).toBe(true);
    expect(umbraCanBeStomped('hidden')).toBe(false);
  });
});

/* --------------------------------------------------------- the sequence gate */

describe('the sequence gate', () => {
  it('starts shut', () => {
    const gate = new SequenceGate(['up', 'down']);
    expect(gate.isOpen).toBe(false);
    expect(gate.matched).toBe(0);
    expect(gate.pattern).toEqual(['up', 'down']);
  });

  it('opens when the sequence is repeated in order', () => {
    const gate = new SequenceGate(['up', 'down', 'up']);
    expect(gate.press('up')).toBe('step');
    expect(gate.press('down')).toBe('step');
    expect(gate.press('up')).toBe('open');
    expect(gate.isOpen).toBe(true);
  });

  it('starts again when an arrow is wrong', () => {
    const gate = new SequenceGate(['up', 'down', 'up']);
    expect(gate.press('up')).toBe('step');
    expect(gate.press('right')).toBe('reset');
    expect(gate.matched).toBe(0);
    expect(gate.isOpen).toBe(false);
  });

  it('takes the whole sequence again after a wrong arrow', () => {
    const gate = new SequenceGate(['up', 'down', 'up']);
    gate.press('up');
    gate.press('right');
    // The courier has to start from the beginning again.
    expect(gate.press('down')).toBe('reset');
    expect(gate.press('up')).toBe('step');
    expect(gate.press('down')).toBe('step');
    expect(gate.press('up')).toBe('open');
  });

  it('ignores presses once it is open', () => {
    const gate = new SequenceGate(['up']);
    expect(gate.press('up')).toBe('open');
    expect(gate.press('up')).toBe('done');
  });

  it('opens on the first press when it has no sequence', () => {
    // A gate that forgot its sequence is never a dead end.
    const gate = new SequenceGate([]);
    expect(gate.press('up')).toBe('open');
    expect(gate.isOpen).toBe(true);
  });

  it('shuts again on reset', () => {
    const gate = new SequenceGate(['up']);
    gate.press('up');
    gate.reset();
    expect(gate.isOpen).toBe(false);
    expect(gate.matched).toBe(0);
  });

  it('takes its arrows from the number keys, not the arrow keys', () => {
    // The arrow keys are how the courier moves, so the gate cannot have them.
    // The codes are the ones Phaser emits: ONE..FOUR on the digit row and
    // NUMPAD_ONE..NUMPAD_FOUR on the number pad.
    expect(gateInputFromKey(49)).toBe('up');
    expect(gateInputFromKey(50)).toBe('down');
    expect(gateInputFromKey(51)).toBe('left');
    expect(gateInputFromKey(52)).toBe('right');
    expect(gateInputFromKey(97)).toBe('up');
    expect(gateInputFromKey(98)).toBe('down');
    expect(gateInputFromKey(99)).toBe('left');
    expect(gateInputFromKey(100)).toBe('right');
    expect(gateInputFromKey(38)).toBeNull();
    expect(gateInputFromKey(37)).toBeNull();
    expect(gateInputFromKey(87)).toBeNull();
    expect(gateInputFromKey(32)).toBeNull();
  });

  it('lists the key codes it listens for, so the scene cannot miss one', () => {
    expect(GATE_KEY_CODES.up).toEqual([49, 97]);
    expect(GATE_KEY_CODES.down).toEqual([50, 98]);
    expect(GATE_KEY_CODES.left).toEqual([51, 99]);
    expect(GATE_KEY_CODES.right).toEqual([52, 100]);
  });

  it('shows every arrow with the key that presses it', () => {
    expect(Object.values(GATE_KEYS)).toEqual(['1', '2', '3', '4']);
  });

  it('reads a sequence written in the level file', () => {
    expect(parseSequence('up,down,up')).toEqual(['up', 'down', 'up']);
    expect(parseSequence('up down up')).toEqual(['up', 'down', 'up']);
    expect(parseSequence('UP,DOWN')).toEqual(['up', 'down']);
  });

  it('drops arrows it does not know', () => {
    expect(parseSequence('up,sideways,down')).toEqual(['up', 'down']);
  });

  it('keeps the sequence short enough to read at a glance', () => {
    const long = Array.from({ length: 8 }, () => 'up').join(',');
    expect(parseSequence(long)).toHaveLength(MAX_SEQUENCE_LENGTH);
  });

  it('has no sequence when the level gives none', () => {
    expect(parseSequence(undefined)).toEqual([]);
    expect(parseSequence('')).toEqual([]);
  });

  it('lights each arrow for long enough to read', () => {
    expect(GATE_STEP_MS).toBeGreaterThanOrEqual(300);
  });
});

/* -------------------------------------------------- the solver knows them */

describe('the solvability check knows the Signal Blackout mechanics', () => {
  /** A small flat level with a floor and a goal, used as a blank canvas. */
  function blankLevel(): {
    id: string;
    world: number;
    name: string;
    playerStart: { x: number; y: number };
    legend: Record<string, 'solid' | 'oneway' | 'spike' | 'spring'>;
    map: string[];
    objects?: Array<Record<string, unknown> & { type: string; x: number; y: number }>;
  } {
    return {
      id: 'test-5',
      world: 5,
      name: 'Test',
      playerStart: { x: 1, y: 8 },
      legend: { '#': 'solid', '=': 'oneway' },
      map: [
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '..........',
        '##########',
      ],
      objects: [{ type: 'goal', x: 8, y: 8 }],
    };
  }

  it('reads a flare, an umbra and a sequence gate out of the level', () => {
    const level = blankLevel();
    level.objects = [
      { type: 'goal', x: 8, y: 8 },
      { type: 'item.flare', x: 3, y: 7 },
      { type: 'enemy.umbra', x: 5, y: 8 },
      { type: 'block.sequence', x: 6, y: 8, w: 1, h: 1, sequence: 'up,down' },
    ];
    const grid = buildGrid(level);
    expect(grid.flares).toHaveLength(1);
    expect(grid.umbras).toHaveLength(1);
    expect(grid.sequenceGates).toHaveLength(1);
    expect(grid.sequenceGates[0]!.length).toBe(2);
  });

  it('does not treat an umbra as a wall', () => {
    // An Umbra is stompable, so it never blocks the path.
    const level = blankLevel();
    level.objects = [
      { type: 'goal', x: 8, y: 8 },
      { type: 'enemy.umbra', x: 5, y: 8 },
    ];
    const grid = buildGrid(level);
    expect(isWallInBand(grid, 5, 8, 'A')).toBe(false);
  });

  it('does not treat a flare as a wall', () => {
    const level = blankLevel();
    level.objects = [
      { type: 'goal', x: 8, y: 8 },
      { type: 'item.flare', x: 5, y: 7 },
    ];
    const grid = buildGrid(level);
    expect(isWallInBand(grid, 5, 7, 'A')).toBe(false);
  });

  it('lets the courier walk over a flare', () => {
    const level = blankLevel();
    level.objects = [
      { type: 'goal', x: 8, y: 8 },
      { type: 'item.flare', x: 5, y: 7 },
    ];
    const grid = buildGrid(level);
    const model = modelFor(grid.tileSize);
    const reach = computeReachability(grid, level.playerStart, model);
    expect(reach.tiles.has('8,8')).toBe(true);
  });

  it('knows the three mechanics from the level facts', () => {
    const level = blankLevel();
    level.objects = [
      { type: 'goal', x: 8, y: 8 },
      { type: 'item.flare', x: 3, y: 7 },
      { type: 'enemy.umbra', x: 5, y: 8 },
      { type: 'block.sequence', x: 6, y: 8, w: 1, h: 1, sequence: 'up' },
    ];
    const facts = levelFacts(level);
    expect(facts.mechanics).toContain('flare');
    expect(facts.mechanics).toContain('umbra');
    expect(facts.mechanics).toContain('sequence gate');
  });
});

/* ------------------------------------------------------- Puku and milestones */

describe('the Signal Blackout lines and milestones', () => {
  it('has a tape for each new mechanic, all within 60 characters', () => {
    for (const kind of ['flare_intro', 'umbra_intro', 'sequence_intro'] as const) {
      const lines = TAPE[kind];
      expect(lines.length).toBeGreaterThanOrEqual(12);
      for (const line of lines) {
        expect(line.length).toBeLessThanOrEqual(60);
      }
    }
  });

  it('has a milestone for each new mechanic', () => {
    const metrics = MILESTONES.map((milestone) => milestone.metric);
    expect(metrics).toContain('flaresCollected');
    expect(metrics).toContain('umbrasStomped');
    expect(metrics).toContain('sequencesOpened');
  });
});
