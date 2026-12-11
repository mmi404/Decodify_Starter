import { describe, expect, it } from 'vitest';
import { GAME } from '../../src/config/game';
import {
  BOOTH_H,
  BOOTH_PORTRAIT_PX,
  BOOTH_W,
  BOOTH_X,
  BOOTH_Y,
  bodyY,
  headlineY,
  headerRect,
  nameplateY,
  overlaps,
  portraitRect,
  stationY,
  statusY,
} from '../../src/ui/boothLayout';

describe('Signal FM booth layout', () => {
  it('keeps the "ON AIR" sign clear of Puku portrait', () => {
    expect(overlaps(headerRect(), portraitRect())).toBe(false);
  });

  it('puts the sign above the portrait', () => {
    const header = headerRect();
    const portrait = portraitRect();
    expect(portrait.y).toBeGreaterThan(header.y + header.h);
  });

  it('keeps the portrait inside the booth panel', () => {
    const portrait = portraitRect();
    const panelTop = -BOOTH_H / 2;
    const panelBottom = BOOTH_H / 2;
    expect(portrait.y).toBeGreaterThan(panelTop);
    expect(portrait.y + portrait.h).toBeLessThan(panelBottom);
  });

  it('keeps the whole booth on screen', () => {
    expect(BOOTH_X - BOOTH_W / 2).toBeGreaterThanOrEqual(0);
    expect(BOOTH_X + BOOTH_W / 2).toBeLessThanOrEqual(GAME.WIDTH);
    expect(BOOTH_Y - BOOTH_H / 2).toBeGreaterThanOrEqual(0);
    expect(BOOTH_Y + BOOTH_H / 2).toBeLessThanOrEqual(GAME.HEIGHT);
  });

  it('stacks the nameplate, station and tips below the portrait', () => {
    const portrait = portraitRect();
    expect(nameplateY()).toBeGreaterThan(portrait.y + portrait.h);
    expect(stationY()).toBeGreaterThan(nameplateY());
    expect(headlineY()).toBeGreaterThan(stationY());
    expect(statusY()).toBeGreaterThan(headlineY());
    expect(bodyY(true)).toBeGreaterThan(statusY());
    expect(bodyY(false)).toBeGreaterThan(headlineY());
  });

  it('leaves room for the tip body inside the panel', () => {
    const panelBottom = BOOTH_H / 2;
    // Three lines of 13px text with 8px line spacing.
    const bodyHeight = 3 * 21;
    expect(bodyY(true) + bodyHeight).toBeLessThan(panelBottom);
  });

  it('sizes the portrait from the sign downwards', () => {
    const portrait = portraitRect();
    expect(portrait.h).toBe(BOOTH_PORTRAIT_PX);
    expect(portrait.w).toBe(BOOTH_PORTRAIT_PX);
  });
});
