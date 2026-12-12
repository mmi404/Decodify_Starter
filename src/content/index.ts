import { registerEntity } from '@/core/Registry';
import { GAME } from '@/config/game';
import { BandBlock } from '@/entities/BandBlock';
import { Checkpoint } from '@/entities/Checkpoint';
import { CipherGate } from '@/entities/CipherGate';
import { Coin } from '@/entities/Coin';
import { DeadWall } from '@/entities/DeadWall';
import { DataBlock } from '@/entities/DataBlock';
import { EchoCache } from '@/entities/EchoCache';
import { Flare } from '@/entities/Flare';
import { Glyph } from '@/entities/Glyph';
import { Goal } from '@/entities/Goal';
import { MovingPlatform } from '@/entities/MovingPlatform';
import { Npc } from '@/entities/Npc';
import { NullWall } from '@/entities/NullWall';
import { PrismShard } from '@/entities/PrismShard';
import { RewindSpool } from '@/entities/RewindSpool';
import { SequenceGate } from '@/entities/SequenceGate';
import { SignalBridge } from '@/entities/SignalBridge';
import { SignalCell } from '@/entities/SignalCell';
import { Charger } from '@/entities/enemies/Charger';
import { GlitchWalker } from '@/entities/enemies/GlitchWalker';
import { LagDrone } from '@/entities/enemies/LagDrone';
import { StaticJammer } from '@/entities/enemies/StaticJammer';
import { Tracker } from '@/entities/enemies/Tracker';
import { TwinDrone } from '@/entities/enemies/TwinDrone';
import { Umbra } from '@/entities/enemies/Umbra';
import { Walker } from '@/entities/enemies/Walker';
import { normalizeLetter, normalizeWord } from '@/systems/cipher';
import { parseSequence } from '@/systems/sequenceGate';
import { session } from '@/systems/session';

/**
 * ┌──────────────────────────────────────────────────────────────────┐
 * │  YOUR GAME LIVES HERE                                            │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * Every object in a level JSON is created by a factory registered below.
 * `"type": "coin"` in JSON -> the coin factory -> `new Coin(...)`.
 *
 * The built-ins are registered first. Add your own in the PARTICIPANT ZONE.
 *
 * The factory receives pixel coordinates (the level loader has already
 * converted the tile position for you).
 */

/* ------------------------------------------------------------ built-ins */

registerEntity('coin', (scene, spec) => new Coin(scene, spec.x, spec.y));

registerEntity('enemy.walker', (scene, spec) => new Walker(scene, spec.x, spec.y));

registerEntity('goal', (scene, spec) => new Goal(scene, spec.x, spec.y));

registerEntity('platform.moving', (scene, spec) => {
  return new MovingPlatform(scene, spec.x, spec.y, {
    dx: Number(spec.dx ?? 0),
    dy: Number(spec.dy ?? 0),
    speed: Number(spec.speed ?? 80),
  });
});

registerEntity('npc.keeper', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    name: String(spec.name ?? 'Keeper'),
    lines: Array.isArray(spec.lines) ? spec.lines.map(String) : [],
    // Optional: `"texture": "npc-smith"` in level JSON after preloading
    // `assets/npc-smith.png`. See docs/CHARACTERS.md.
    texture: typeof spec.texture === 'string' ? spec.texture : undefined,
  });
});

/* ---- Signal Lost: cipher gates and channel blocks ---- */

const clampInt = (value: unknown, fallback: number, min: number, max: number): number => {
  const n = Math.round(Number(value ?? fallback));
  return Math.min(max, Math.max(min, Number.isFinite(n) ? n : fallback));
};

registerEntity('glyph', (scene, spec) => {
  const letter = normalizeLetter(spec.letter);
  if (!letter) {
    console.warn(`[glyph] invalid letter ${JSON.stringify(spec.letter)}; not spawned.`);
    return null;
  }
  return new Glyph(scene, spec.x, spec.y, letter);
});

registerEntity('gate.cipher', (scene, spec) => {
  const word = normalizeWord(spec.word);
  if (!word) {
    console.warn(`[gate.cipher] invalid word ${JSON.stringify(spec.word)}; not spawned.`);
    return null;
  }
  return new CipherGate(scene, spec.x, spec.y, word, clampInt(spec.h, 3, 1, 8));
});

registerEntity('checkpoint', (scene, spec) => {
  const size = GAME.TILE_SIZE;
  const cp = session.checkpoint;
  // Starts lit when this is the antenna the player last saved at.
  const lit =
    cp !== null &&
    cp.levelId === scene.levelDef.id &&
    cp.x === Math.floor(spec.x / size) &&
    cp.y === Math.floor(spec.y / size);
  return new Checkpoint(scene, spec.x, spec.y, lit);
});

registerEntity('block.band', (scene, spec) => {
  const size = GAME.TILE_SIZE;
  const w = clampInt(spec.w, 1, 1, 20);
  const h = clampInt(spec.h, 1, 1, 20);
  const band = spec.band === 'B' ? 'B' : 'A';
  // The loader passes the pixel centre of the (x, y) tile; we want its top-left.
  return new BandBlock(scene, spec.x - size / 2, spec.y - size / 2, w * size, h * size, band);
});

/* ---- Green Glass: the Signal Cell, the Charger and the Dead Channel Wall */

registerEntity('item.cell', (scene, spec) => new SignalCell(scene, spec.x, spec.y));

registerEntity('enemy.charger', (scene, spec) => new Charger(scene, spec.x, spec.y));

registerEntity('block.dead', (scene, spec) => {
  const size = GAME.TILE_SIZE;
  const w = clampInt(spec.w, 1, 1, 20);
  const h = clampInt(spec.h, 1, 1, 20);
  // The loader passes the pixel centre of the (x, y) tile; we want its top-left.
  // The Dead Wall counts its own tiles, so it takes tiles, not pixels.
  return new DeadWall(scene, spec.x - size / 2, spec.y - size / 2, w, h);
});

/* ---- Neon Dusk: the Prism Shard, the Twin Drone and the Null Wall */

registerEntity('item.prism', (scene, spec) => new PrismShard(scene, spec.x, spec.y));

registerEntity('enemy.twin', (scene, spec) => {
  return new TwinDrone(scene, spec.x, spec.y, spec.band === 'B' ? 'B' : 'A');
});

registerEntity('block.null', (scene, spec) => {
  const size = GAME.TILE_SIZE;
  const w = clampInt(spec.w, 1, 1, 20);
  const h = clampInt(spec.h, 1, 1, 20);
  // The loader passes the pixel centre of the (x, y) tile; we want its top-left.
  // The Null Wall counts its own tiles, so it takes tiles, not pixels.
  return new NullWall(scene, spec.x - size / 2, spec.y - size / 2, w, h);
});

/* ---- Chromatic Lag: the Echo Cache, the Lag Drone and the Data Block */

registerEntity('item.echo', (scene, spec) => new EchoCache(scene, spec.x, spec.y));

registerEntity('enemy.lag', (scene, spec) => new LagDrone(scene, spec.x, spec.y));

registerEntity('block.flicker', (scene, spec) => {
  const size = GAME.TILE_SIZE;
  const w = clampInt(spec.w, 1, 1, 20);
  const h = clampInt(spec.h, 1, 1, 20);
  // The loader passes the pixel centre of the (x, y) tile; we want its top-left.
  // The Data Block counts its own tiles, so it takes tiles, not pixels.
  return new DataBlock(scene, spec.x - size / 2, spec.y - size / 2, w, h);
});

/* ---- VHS Rewind: the Rewind Spool, the Tracker and the Signal Bridge */

registerEntity('item.spool', (scene, spec) => new RewindSpool(scene, spec.x, spec.y));

registerEntity('enemy.tracker', (scene, spec) => new Tracker(scene, spec.x, spec.y));

registerEntity('block.bridge', (scene, spec) => {
  const size = GAME.TILE_SIZE;
  const w = clampInt(spec.w, 1, 1, 20);
  const h = clampInt(spec.h, 1, 1, 20);
  const band = spec.band === 'B' ? 'B' : 'A';
  // The loader passes the pixel centre of the (x, y) tile; we want its top-left.
  // The Signal Bridge counts its own tiles, so it takes tiles, not pixels.
  return new SignalBridge(scene, spec.x - size / 2, spec.y - size / 2, w, h, band);
});

/* ---- Signal Blackout: the Flare, the Umbra and the Sequence Gate */

registerEntity('item.flare', (scene, spec) => new Flare(scene, spec.x, spec.y));

registerEntity('enemy.umbra', (scene, spec) => new Umbra(scene, spec.x, spec.y));

registerEntity('block.sequence', (scene, spec) => {
  const size = GAME.TILE_SIZE;
  const w = clampInt(spec.w, 1, 1, 20);
  const h = clampInt(spec.h, 1, 1, 20);
  // The loader passes the pixel centre of the (x, y) tile; we want its top-left.
  // The Sequence Gate counts its own tiles, so it takes tiles, not pixels.
  const sequence = parseSequence(typeof spec.sequence === 'string' ? spec.sequence : undefined);
  return new SequenceGate(scene, spec.x - size / 2, spec.y - size / 2, w, h, sequence);
});

/* ------------------------------------------------- PARTICIPANT ZONE ___ */

registerEntity('enemy.glitch', (scene, spec) => new GlitchWalker(scene, spec.x, spec.y));
registerEntity('enemy.jammer', (scene, spec) => new StaticJammer(scene, spec.x, spec.y));

// TODO(workshop): register your NPC here (challenge 1).
// TODO(workshop): register your enemy here (challenge 2).
// TODO(workshop): register your collectible here (challenge 6).
//
// One line each. The walkthroughs are in docs/CHALLENGES.md.
//
// Pattern:
//   import { MyThing } from '@/entities/MyThing';
//   registerEntity('my.thing', (scene, spec) => new MyThing(scene, spec.x, spec.y));

/**
 * A second NPC type. Copy this pattern for your own characters.
 *
 *   import { Npc } from '@/entities/Npc';
 *
 *   registerEntity('npc.smith', (scene, spec) =>
 *     new Npc(scene, spec.x, spec.y, {
 *       name: 'Smith',
 *       lines: ['I fix things.', 'Mostly things I broke.'],
 *     }),
 *   );
 *
 * Then in any level JSON:
 *
 *   { "type": "npc.smith", "x": 12, "y": 13 }
 */

/**
 * Your first enemy. Copy `Walker` (src/entities/enemies/Walker.ts) to a new
 * file, change how it moves, then register it here.
 *
 *   import { MySlime } from '@/entities/enemies/MySlime';
 *   registerEntity('enemy.slime', (scene, spec) => new MySlime(scene, spec.x, spec.y));
 */

// Nothing else needed: importing this file runs the registrations.
