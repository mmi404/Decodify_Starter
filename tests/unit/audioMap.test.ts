import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ALL_AUDIO_KEYS,
  MUSIC_KEYS,
  WAV_ONLY_KEYS,
  audioFormats,
  musicForTheme,
} from '../../src/core/audioMap';
import { allLevels } from '../../src/levels/worlds';

describe('audio map', () => {
  it('gives every level theme its own music, separate from the menu loop', () => {
    expect(musicForTheme('lcd')).toBe('music_lcd');
    expect(musicForTheme('neon')).toBe('music_neon');
    expect(musicForTheme('glitch')).toBe('music_glitch');
    expect(musicForTheme('meadow')).toBe('music_meadow');
    expect(musicForTheme('dusk')).toBe('music_dusk');
    // Themes allowed to reuse another theme's loop (no dedicated file yet).
    const SHARED_OK = new Set(['vhs', 'blackout']);
    expect(musicForTheme('vhs')).toBe('music_neon');
    expect(musicForTheme('blackout')).toBe('music_dusk');
    const levelThemes = ['meadow', 'dusk', 'lcd', 'neon', 'glitch', 'vhs', 'blackout'];
    const unique = levelThemes.filter((t) => !SHARED_OK.has(t));
    const tracks = unique.map((t) => musicForTheme(t));
    expect(new Set(tracks).size).toBe(unique.length);
    expect(levelThemes.map((t) => musicForTheme(t))).not.toContain('music_menu');
    expect(musicForTheme(undefined)).toBe('music_menu');
    expect(MUSIC_KEYS).toContain(musicForTheme('anything'));
  });

  it('never plays the menu loop in a level', () => {
    // A theme without an entry falls back to the menu tune, so every theme
    // the authored levels use has to have one.
    for (const level of allLevels()) {
      expect(musicForTheme(level.theme), level.id).not.toBe('music_menu');
    }
  });

  it('has a file in public/audio for every key', () => {
    // The loader tries Ogg, then MP3 for Safari, then WAV. A key needs at
    // least one of them; the Green Glass sounds are WAV only.
    const formats = ['ogg', 'mp3', 'wav'];
    const missing = ALL_AUDIO_KEYS.filter(
      (key) =>
        !formats.some((format) =>
          existsSync(resolve(__dirname, '../../public/audio', `${key}.${format}`)),
        ),
    );
    expect(missing).toEqual([]);
  });

  it('only asks for a format a key really has', () => {
    // A dev server answers a request for a missing file with its HTML
    // fallback and a 200 status, so the browser tries to decode that page as
    // audio and the fallback chain for the key is lost. Every format the
    // loader asks for therefore has to exist on disk.
    for (const key of ALL_AUDIO_KEYS) {
      for (const format of audioFormats(key)) {
        expect(
          existsSync(resolve(__dirname, '../../public/audio', `${key}.${format}`)),
          `${key}.${format} is requested but does not exist`,
        ).toBe(true);
      }
    }
  });

  it('loads the synthesised Green Glass sounds as WAV', () => {
    for (const key of WAV_ONLY_KEYS) {
      expect(audioFormats(key)).toEqual(['wav']);
    }
  });
});
