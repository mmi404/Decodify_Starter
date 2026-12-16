import { describe, expect, it } from 'vitest';
import { maxVerticalSpeed, TUNING } from '@/config/physics';

/**
 * Regression: a spring did not throw the courier as high as the tuning says.
 *
 * Phaser clamps a body's vertical speed in *both* directions, so using the
 * terminal fall speed as the limit also clipped every launch that was faster
 * than it: the spring's push of 1000 px/s was cut to 900 on the next frame.
 * A rising body must never be held below the spring's push; a falling one
 * still stops at the terminal speed.
 */
describe('the vertical speed limit', () => {
  it('lets a spring launch rise at its full push', () => {
    expect(maxVerticalSpeed(-TUNING.springVelocity)).toBe(TUNING.springVelocity);
    expect(maxVerticalSpeed(-TUNING.springVelocity)).toBeGreaterThan(TUNING.maxFall);
  });

  it('lets an ordinary jump rise', () => {
    expect(maxVerticalSpeed(-TUNING.jumpVelocity)).toBeGreaterThanOrEqual(TUNING.jumpVelocity);
  });

  it('still stops a fall at the terminal speed', () => {
    expect(maxVerticalSpeed(0)).toBe(TUNING.maxFall);
    expect(maxVerticalSpeed(TUNING.maxFall + 200)).toBe(TUNING.maxFall);
  });
});
