import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALL_AUDIO_KEYS, MUSIC_KEYS, musicForTheme } from '../../src/core/audioMap';

describe('audio map', () => {
  it('gives every level theme its own music, separate from the menu loop', () => {
    expect(musicForTheme('lcd')).toBe('music_lcd');
    expect(musicForTheme('neon')).toBe('music_neon');
    expect(musicForTheme('glitch')).toBe('music_glitch');
    expect(musicForTheme('meadow')).toBe('music_meadow');
    expect(musicForTheme('dusk')).toBe('music_dusk');
    // Themes allowed to reuse another theme's loop (no dedicated file yet).
    const SHARED_OK = new Set(['vhs']);
    expect(musicForTheme('vhs')).toBe('music_neon');
    const levelThemes = ['meadow', 'dusk', 'lcd', 'neon', 'glitch', 'vhs'];
    const unique = levelThemes.filter((t) => !SHARED_OK.has(t));
    const tracks = unique.map((t) => musicForTheme(t));
    expect(new Set(tracks).size).toBe(unique.length);
    expect(levelThemes.map((t) => musicForTheme(t))).not.toContain('music_menu');
    expect(musicForTheme(undefined)).toBe('music_menu');
    expect(MUSIC_KEYS).toContain(musicForTheme('anything'));
  });

  it('has a file in public/audio for every key', () => {
    // The loader tries Ogg, then MP3 for Safari, then WAV. A key needs at
    // least one of them; the sounds synthesised in `scripts/make-sfx.ts` are
    // WAV only.
    const formats = ['ogg', 'mp3', 'wav'];
    const missing = ALL_AUDIO_KEYS.filter(
      (key) =>
        !formats.some((format) =>
          existsSync(resolve(__dirname, '../../public/audio', `${key}.${format}`)),
        ),
    );
    expect(missing).toEqual([]);
  });
});
