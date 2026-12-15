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
  // Neon Dusk: the Prism Shard, the Twin Drone and the Null Wall.
  'sfx_prism',
  'sfx_twin',
  'sfx_null',
  // Chromatic Lag: the Echo Cache, the Lag Drone and the Data Block.
  'sfx_echo',
  'sfx_lag',
  'sfx_flicker',
  // VHS Rewind: the Rewind Spool, the Tracker and the Signal Bridge.
  'sfx_spool',
  'sfx_tracker',
  'sfx_bridge',
  // Signal Blackout: the Flare, the Umbra and the Sequence Gate.
  'sfx_flare',
  'sfx_umbra',
  'sfx_sequence',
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

/**
 * The keys that only have a WAV file.
 *
 * The Green Glass and Neon Dusk sounds are plain WAV because a WAV is trivial
 * to write by hand. There is no Ogg or MP3 copy of them.
 *
 * This matters because a dev server answers a request for a missing file with
 * its HTML fallback page and a `200` status. The browser then tries to decode
 * that page as audio, fails, and the whole fallback chain for the key is
 * abandoned — the sound is never loaded, even though the WAV is right there.
 *
 * So the loader asks for exactly the format a key has. See `audioSources`.
 */
export const WAV_ONLY_KEYS: readonly string[] = [
  'sfx_cell',
  'sfx_charge',
  'sfx_dash',
  'sfx_burn',
  'sfx_prism',
  'sfx_twin',
  'sfx_null',
  'sfx_echo',
  'sfx_lag',
  'sfx_flicker',
  'sfx_spool',
  'sfx_tracker',
  'sfx_bridge',
  'sfx_flare',
  'sfx_umbra',
  'sfx_sequence',
];

/**
 * The file formats a key is loaded from, most preferred first.
 *
 * Ogg first, then MP3 for Safari, then WAV for the sounds that were
 * synthesised locally.
 */
export function audioFormats(key: string): string[] {
  if (WAV_ONLY_KEYS.includes(key)) return ['wav'];
  return ['ogg', 'mp3'];
}

const MUSIC_BY_THEME: Record<string, MusicKey> = {
  meadow: 'music_meadow',
  dusk: 'music_dusk',
  lcd: 'music_lcd',
  neon: 'music_neon',
  glitch: 'music_glitch',
  // No dedicated loop yet: VHS reuses the neon track and the blackout, the
  // darkest loop there is, the dusk one. Without an entry a theme falls back
  // to the menu tune, which is what every 5-x level used to play.
  vhs: 'music_neon',
  blackout: 'music_dusk',
};

/** Level music for a theme: every playable level has its own loop; menus use music_menu. */
export function musicForTheme(theme: string | undefined): MusicKey {
  return (theme && MUSIC_BY_THEME[theme]) || 'music_menu';
}

/** localStorage key for the mute toggle (M). */
export const MUTE_STORAGE_KEY = 'decodify.muted.v1';
