/**
 * Synthesise the Green Glass sound effects.
 *
 *   npx tsx scripts/make-sfx.ts
 *
 * The three new mechanics each get their own sound. Rather than ship a binary
 * blob nobody can edit, the sounds are *generated* here: plain maths into a
 * WAV file. Every player can read what the sound is and change it.
 *
 * WAV is used because it is trivial to write by hand and every browser plays
 * it. The loader falls back to WAV when no Ogg or MP3 exists for a key
 * (see `preloadAudio` in `src/core/sfx.ts`).
 *
 * The sounds are chiptune-flavoured to match the rest of the game: square
 * waves, hard envelopes, a bit of pitch bend.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const SAMPLE_RATE = 22050;

type Wave = 'square' | 'saw' | 'noise' | 'sine' | 'triangle';

/** One voice: a pitch, a wave, a length and an envelope. */
interface Tone {
  /** Starting frequency in Hz. */
  from: number;
  /** Ending frequency in Hz. The pitch slides from `from` to `to`. */
  to: number;
  /** Length in milliseconds. */
  ms: number;
  wave: Wave;
  /** Peak amplitude, 0 to 1. */
  gain: number;
  /** When the voice starts, in milliseconds from the start of the sound. */
  delay?: number;
  /** Fade in time in milliseconds. */
  attack?: number;
  /** Fade out time in milliseconds. */
  release?: number;
  /** Deterministic noise seed, for the noise wave. */
  seed?: number;
}

/** A sound effect: a list of voices. */
interface Sound {
  tones: Tone[];
}

function envelope(t: number, total: number, tone: Tone): number {
  const attack = tone.attack ?? 4;
  const release = tone.release ?? Math.min(total * 0.8, 40);
  if (t < attack) return t / attack;
  const tail = total - t;
  if (tail < release) return Math.max(0, tail / release);
  return 1;
}

function sampleValue(wave: Wave, phase: number, seed: number): number {
  switch (wave) {
    case 'square':
      return phase % 1 < 0.5 ? 1 : -1;
    case 'saw':
      return (phase % 1) * 2 - 1;
    case 'sine':
      return Math.sin(phase * Math.PI * 2);
    case 'triangle':
      return 1 - 4 * Math.abs((phase % 1) - 0.5);
    case 'noise': {
      // A cheap deterministic noise: a hash of the sample index.
      let h = (seed + Math.floor(phase * 1000)) | 0;
      h = (h ^ 61) ^ (h >>> 16);
      h = h + (h << 3);
      h = h ^ (h >>> 4);
      h = Math.imul(h, 0x27d4eb2d);
      h = h ^ (h >>> 15);
      return (h >>> 0) / 4294967295 * 2 - 1;
    }
  }
}

/** Render a sound into mono 16-bit PCM samples. */
function render(sound: Sound): Int16Array {
  const totalMs = Math.max(
    ...sound.tones.map((tone) => (tone.delay ?? 0) + tone.ms),
  );
  const totalSamples = Math.ceil((totalMs / 1000) * SAMPLE_RATE);
  const out = new Float32Array(totalSamples);

  for (const tone of sound.tones) {
    const delaySamples = Math.floor(((tone.delay ?? 0) / 1000) * SAMPLE_RATE);
    const toneSamples = Math.floor((tone.ms / 1000) * SAMPLE_RATE);
    let phase = 0;
    for (let i = 0; i < toneSamples; i++) {
      const index = delaySamples + i;
      if (index >= totalSamples) break;
      const t = i / toneSamples;
      const freq = tone.from + (tone.to - tone.from) * t;
      phase += freq / SAMPLE_RATE;
      const env = envelope((i / SAMPLE_RATE) * 1000, tone.ms, tone);
      out[index] += sampleValue(tone.wave, phase, tone.seed ?? 1) * env * tone.gain;
    }
  }

  // Soft clip, then normalise to the loudest peak.
  let peak = 0;
  for (const value of out) peak = Math.max(peak, Math.abs(value));
  const scale = peak > 0 ? 0.85 / peak : 1;

  const pcm = new Int16Array(totalSamples);
  for (let i = 0; i < totalSamples; i++) {
    const clipped = Math.tanh(out[i]! * scale * 1.2);
    pcm[i] = Math.max(-32768, Math.min(32767, Math.round(clipped * 32767)));
  }
  return pcm;
}

/** Wrap PCM samples in a RIFF/WAVE container. */
function toWav(pcm: Int16Array): Buffer {
  const dataBytes = pcm.length * 2;
  const buffer = Buffer.alloc(44 + dataBytes);
  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + dataBytes, 4);
  buffer.write('WAVE', 8, 'ascii');
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16); // fmt chunk size
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28); // byte rate
  buffer.writeUInt16LE(2, 32); // block align
  buffer.writeUInt16LE(16, 34); // bits per sample
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < pcm.length; i++) buffer.writeInt16LE(pcm[i]!, 44 + i * 2);
  return buffer;
}

/**
 * The sounds.
 *
 * `sfx_cell`   — picking up the Signal Cell: a bright two-note ping.
 * `sfx_charge` — the Charger winding up: a rising buzz that says "move".
 * `sfx_dash`   — the Charger dashing: a fast falling sweep.
 * `sfx_burn`   — the Dead Channel Wall burning open: a noise burst.
 */
const SOUNDS: Record<string, Sound> = {
  sfx_cell: {
    tones: [
      { from: 660, to: 990, ms: 90, wave: 'square', gain: 0.5 },
      { from: 990, to: 1320, ms: 130, wave: 'square', gain: 0.45, delay: 80 },
      { from: 1320, to: 1320, ms: 90, wave: 'triangle', gain: 0.25, delay: 200 },
    ],
  },
  sfx_charge: {
    tones: [
      { from: 180, to: 520, ms: 560, wave: 'saw', gain: 0.42, attack: 30 },
      { from: 360, to: 1040, ms: 560, wave: 'square', gain: 0.16, attack: 40 },
    ],
  },
  sfx_dash: {
    tones: [
      { from: 900, to: 220, ms: 260, wave: 'saw', gain: 0.42 },
      { from: 400, to: 140, ms: 220, wave: 'noise', gain: 0.22, seed: 7 },
    ],
  },
  sfx_burn: {
    tones: [
      { from: 900, to: 120, ms: 420, wave: 'noise', gain: 0.55, seed: 21, release: 200 },
      { from: 240, to: 60, ms: 420, wave: 'saw', gain: 0.28, release: 180 },
    ],
  },
};

const OUT_DIR = resolve(process.cwd(), 'public/audio');
mkdirSync(OUT_DIR, { recursive: true });

for (const [key, sound] of Object.entries(SOUNDS)) {
  const wav = toWav(render(sound));
  const file = join(OUT_DIR, `${key}.wav`);
  writeFileSync(file, wav);
  console.log(`wrote ${file} (${wav.length} bytes)`);
}
