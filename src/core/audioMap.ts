/**
 * Which audio file plays when. Pure data (no Phaser) so it can be unit tested.
 * Files live in `public/audio/<key>.ogg`, with a `<key>.mp3` fallback copy next
 * to each one for Safari (which cannot play Ogg); sources are listed in CREDITS.md.
 */

export const SFX_KEYS = [
  'sfx_jump',
  'sfx_coin',
  'sfx_glyph',
  'sfx_stomp',
  'sfx_hurt',
  'sfx_gate',
  'sfx_flip',
  'sfx_denied',
  'sfx_blink',
  'sfx_static',
  'sfx_click',
  'sfx_confirm',
  'sfx_back',
  'sfx_spring',
  'sfx_checkpoint',
  // Green Glass: the Signal Cell, the Charger and the Dead Channel Wall.
  'sfx_cell',
  'sfx_charge',
  'sfx_dash',
  'sfx_burn',
  'jingle_clear',
  'jingle_over',
] as const;

export const MUSIC_KEYS = [
  'music_menu',
  'music_meadow',
  'music_dusk',
  'music_lcd',
  'music_neon',
  'music_glitch',
] as const;

export type SfxKey = (typeof SFX_KEYS)[number];
export type MusicKey = (typeof MUSIC_KEYS)[number];

/** Every audio key the preloader should fetch. */
export const ALL_AUDIO_KEYS: readonly string[] = [...SFX_KEYS, ...MUSIC_KEYS];

const MUSIC_BY_THEME: Record<string, MusicKey> = {
  meadow: 'music_meadow',
  dusk: 'music_dusk',
  lcd: 'music_lcd',
  neon: 'music_neon',
  glitch: 'music_glitch',
  // No dedicated loop yet: VHS reuses the neon track.
  vhs: 'music_neon',
};

/** Level music for a theme: every playable level has its own loop; menus use music_menu. */
export function musicForTheme(theme: string | undefined): MusicKey {
  return (theme && MUSIC_BY_THEME[theme]) || 'music_menu';
}

/** localStorage key for the mute toggle (M). */
export const MUTE_STORAGE_KEY = 'decodify.muted.v1';
