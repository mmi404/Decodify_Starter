import { describe, expect, it } from 'vitest';
import { pickVoice, readVoiceEnabled } from '../../src/ai/voice';

describe('dj voice helpers', () => {
  it('prefers an English voice', () => {
    const voices = [{ lang: 'fr-FR' }, { lang: 'en-GB' }, { lang: 'en-US' }];
    expect(pickVoice(voices)).toBe(voices[1]);
  });

  it('falls back to the first voice, or undefined when there are none', () => {
    const voices = [{ lang: 'fr-FR' }, { lang: 'de-DE' }];
    expect(pickVoice(voices)).toBe(voices[0]);
    expect(pickVoice([])).toBeUndefined();
    expect(pickVoice(undefined)).toBeUndefined();
  });

  it('is off by default and never throws without storage', () => {
    expect(readVoiceEnabled()).toBe(false);
  });
});
