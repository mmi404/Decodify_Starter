import { bus } from '@/core/EventBus';
import { isMuted } from '@/core/sfx';

/**
 * Optional DJ voice: reads each Signal FM line aloud with the browser's
 * built-in Web Speech API (works offline). OFF by default; `V` toggles it and
 * the choice is saved in localStorage. Every call is guarded, so a browser
 * without speechSynthesis just stays silent and nothing throws.
 */

export const VOICE_STORAGE_KEY = 'decodify.voice.v1';

export function readVoiceEnabled(): boolean {
  try {
    return localStorage.getItem(VOICE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeVoiceEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(VOICE_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    /* private mode: the toggle still works for this session */
  }
}

/** Prefer an English voice, else the first one, else nothing. */
export function pickVoice<T extends { lang: string }>(voices: readonly T[] | null | undefined): T | undefined {
  if (!voices || voices.length === 0) return undefined;
  return voices.find((v) => /^en([-_]|$)/i.test(v.lang)) ?? voices[0];
}

let started = false;
let enabled = false;

function synth(): SpeechSynthesis | null {
  try {
    return typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
  } catch {
    return null;
  }
}

function cancelSpeech(): void {
  try {
    synth()?.cancel();
  } catch {
    /* speech is decoration */
  }
}

function speak(text: string): void {
  try {
    const s = synth();
    if (!s || typeof SpeechSynthesisUtterance === 'undefined' || !text) return;
    s.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.08;
    utterance.pitch = 1.25;
    utterance.volume = 0.9;
    const voice = pickVoice(s.getVoices());
    if (voice) utterance.voice = voice;
    s.speak(utterance);
  } catch {
    /* speech is decoration; never let it break the game */
  }
}

/** Wire the DJ voice to the radio and the `V` key. Safe to call more than once. */
export function initDjVoice(): void {
  if (started) return;
  started = true;
  enabled = readVoiceEnabled();

  try {
    window.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      // M mutes in sfx.ts; after that handler runs, stop a line that is mid-speech.
      if (event.code === 'KeyM') {
        setTimeout(() => {
          if (isMuted()) cancelSpeech();
        }, 0);
        return;
      }
      if (event.code !== 'KeyV') return;
      enabled = !enabled;
      writeVoiceEnabled(enabled);
      if (!enabled) cancelSpeech();
      bus.emit('toast', { text: enabled ? 'DJ voice on (V)' : 'DJ voice off (V)' });
    });
  } catch {
    /* no window (tests): nothing to listen to */
  }

  bus.on('radio:line', ({ text }) => {
    if (enabled && !isMuted()) speak(text);
  });
}
