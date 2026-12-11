import type Phaser from 'phaser';
import { bus } from '@/core/EventBus';
import { ALL_AUDIO_KEYS, MUTE_STORAGE_KEY, audioFormats, musicForTheme, type MusicKey, type SfxKey } from '@/core/audioMap';
import { getLevel } from '@/levels/worlds';

/**
 * Sound for the whole game, driven by the event bus so scenes stay quiet.
 *
 * - Every call is guarded: a missing file or a locked audio context never
 *   throws, so deleting `public/audio/` leaves a silent but working game.
 * - `M` toggles mute anywhere; the choice is saved in localStorage.
 */

const MUSIC_VOLUME = 0.32;

let game: Phaser.Game | null = null;
let music: Phaser.Sound.BaseSound | null = null;
let musicKey: MusicKey | '' = '';
let pendingMusic: MusicKey | '' = '';
/** Source of truth for mute (see toggleMute). */
let muted = false;

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    /* private mode: the toggle still works for this session */
  }
}

/**
 * Queue every audio file. Call from a scene's `preload()`.
 *
 * Phaser picks the first URL the device can actually play, so the list is a
 * fallback chain: Ogg first, then MP3 for Safari. The sounds that were
 * synthesised locally are WAV only and are asked for by that name alone (see
 * `audioFormats` in `src/core/audioMap.ts`).
 */
export function preloadAudio(scene: Phaser.Scene): void {
  for (const key of ALL_AUDIO_KEYS) {
    const urls = audioFormats(key).map((format) => `audio/${key}.${format}`);
    scene.load.audio(key, urls);
  }
}

/** Play a one-shot sound effect. Safe to call at any time. */
export function playSfx(key: SfxKey, volume = 0.5): void {
  if (!game || !game.cache.audio.exists(key)) return;
  try {
    game.sound.play(key, { volume });
  } catch {
    /* audio is decoration; never let it break the game */
  }
}

/** Switch the looping music track. Re-requesting the current track is a no-op. */
export function playMusic(key: MusicKey): void {
  if (!game) return;
  if (game.sound.locked) {
    pendingMusic = key;
    return;
  }
  if (musicKey === key && music?.isPlaying) return;
  stopMusic();
  if (!game.cache.audio.exists(key)) return;
  try {
    music = game.sound.add(key, { loop: true, volume: MUSIC_VOLUME });
    music.play();
    musicKey = key;
  } catch {
    music = null;
    musicKey = '';
  }
}

export function stopMusic(): void {
  music?.stop();
  music?.destroy();
  music = null;
  musicKey = '';
}

export function isMuted(): boolean {
  return muted;
}

export function toggleMute(): boolean {
  if (!game) return false;
  // Phaser's WebAudio `mute` getter reads the gain node, which only updates on
  // the next audio tick, so compute the new state instead of reading it back.
  muted = !muted;
  game.sound.mute = muted;
  writeMuted(muted);
  bus.emit('audio:muted', { muted });
  bus.emit('toast', { text: muted ? 'Sound off (M)' : 'Sound on (M)' });
  return muted;
}

/** Wire sounds to game events. Call once, after audio has loaded. */
export function initAudio(target: Phaser.Game): void {
  if (game) return;
  game = target;
  muted = readMuted();
  game.sound.mute = muted;

  // Browsers keep audio locked until the first click or key press.
  game.sound.once('unlocked', () => {
    if (pendingMusic) playMusic(pendingMusic);
    pendingMusic = '';
  });

  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyM' && !event.repeat) toggleMute();
  });

  bus.on('player:jumped', () => playSfx('sfx_jump', 0.3));
  bus.on('coins:changed', () => playSfx('sfx_coin', 0.35));
  bus.on('glyphs:changed', ({ glyphs }) => {
    if (glyphs.length > 0) playSfx('sfx_glyph', 0.55);
  });
  bus.on('enemy:stomped', () => playSfx('sfx_stomp', 0.55));
  bus.on('player:died', () => playSfx('sfx_hurt', 0.55));
  bus.on('gate:opened', () => playSfx('sfx_gate', 0.6));
  bus.on('channel:changed', ({ initial }) => {
    if (!initial) playSfx('sfx_flip', 0.5);
  });
  bus.on('channel:denied', () => playSfx('sfx_denied', 0.6));
  bus.on('level:started', ({ levelId }) => playMusic(musicForTheme(getLevel(levelId)?.theme)));
  bus.on('level:complete', () => {
    stopMusic();
    playSfx('jingle_clear', 0.6);
  });
  bus.on('game:over', () => {
    stopMusic();
    playSfx('jingle_over', 0.6);
  });

  playMusic('music_menu');
}
