import { describe, expect, it } from 'vitest';
import { GAME } from '../../src/config/game';
import { allLevels } from '../../src/levels/worlds';
import {
  BAND_RIGHT,
  COINS_X,
  HUD_GAP,
  LIVES_RIGHT,
  MAX_SLOTS,
  MUTE_RIGHT,
  OVERDRIVE_BAR_X,
  OVERDRIVE_BAR_W,
  OVERDRIVE_LABEL_X,
  OVERDRIVE_LABEL_W,
  PAUSE_X,
  REWIND_RIGHT,
  REWIND_W,
  SCORE_W,
  SLOT_STEP,
  SLOT_W,
  TIMER_W,
  TOP_BAR_H,
  centerRect,
  overdriveBarRect,
  overdriveLabelRect,
  rewindRect,
  scoreRect,
  showsLane,
  slotX,
  slotsRight,
  timerRect,
  topBarRect,
} from '../../src/ui/hudLayout';

/**
 * The HUD readouts must never overlap, whatever the text says.
 *
 * The widths below are the widest strings the HUD can draw, measured in the
 * browser (see `src/ui/hudLayout.ts`). If a font or a string gets longer, the
 * numbers here have to grow with it.
 */
describe('the HUD top bar', () => {
  it('keeps the timer clear of the score', () => {
    // "SCORE 99999" is 105px and "TIME 59:59.9/59:59" is 156px, both
    // measured in the browser. The timer used to start at 190, which put it
    // right on top of the score: "SCORE 950" ended at 198.
    const score = scoreRect();
    const timer = timerRect();
    expect(score.w).toBe(SCORE_W);
    expect(timer.w).toBe(TIMER_W);
    expect(score.x + score.w).toBeLessThanOrEqual(timer.x - HUD_GAP);
  });

  it('keeps the score clear of the coin count', () => {
    const score = scoreRect();
    // A three digit coin count ends at 90, with the score starting at 104.
    expect(COINS_X + 42).toBeLessThanOrEqual(score.x - HUD_GAP);
  });

  it('leaves a clear gap between the widest score and the longest timer', () => {
    // The bug this fixes: "SCORE 950" ended at 198 and the timer started at
    // 190, so the two ran into each other. A score of 99999 is 105px wide.
    const score = scoreRect();
    const timer = timerRect();
    const scoreRight = score.x + SCORE_W;
    const timerLeft = timer.x;
    expect(timerLeft - scoreRight).toBeGreaterThanOrEqual(12);
    expect(timerLeft).toBeGreaterThan(scoreRight);
  });

  it('keeps the timer clear of the centred channel title', () => {
    const timer = timerRect();
    const center = centerRect();
    expect(timer.x + timer.w).toBeLessThanOrEqual(center.x);
  });

  it('keeps the timer clear of the mute readout', () => {
    const timer = timerRect();
    expect(timer.x + timer.w).toBeLessThanOrEqual(MUTE_RIGHT - 70);
  });

  it('keeps the rewinds badge clear of the mute readout', () => {
    // The badge moved to the second row, so the top bar has no badge at all.
    const badge = rewindRect();
    expect(badge.y).toBeGreaterThan(TOP_BAR_H);
  });

  it('keeps the mute readout, the hearts and the pause button apart', () => {
    expect(MUTE_RIGHT).toBeLessThanOrEqual(LIVES_RIGHT - 42);
    expect(LIVES_RIGHT).toBeLessThanOrEqual(PAUSE_X - 16);
  });

  it('keeps every readout inside the canvas', () => {
    const rects = [topBarRect(), centerRect(), rewindRect(), timerRect(), scoreRect()];
    for (const rect of rects) {
      expect(rect.x, 'left edge').toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.w, 'right edge').toBeLessThanOrEqual(GAME.WIDTH);
    }
  });

  it('parks the rewinds badge where the old timer used to run over it', () => {
    // The badge used to sit at x = 340 in the top bar, right on top of the
    // timer. It now lives on the second row, where nothing else goes.
    const badge = rewindRect();
    expect(badge.x + badge.w).toBe(REWIND_RIGHT);
    expect(badge.y).toBeGreaterThan(TOP_BAR_H);
  });
});

describe('the HUD second row', () => {
  it('keeps two cipher letter slots from overlapping', () => {
    // "W" is the widest letter: 30px with its padding.
    expect(SLOT_STEP).toBeGreaterThanOrEqual(SLOT_W);
    for (let i = 0; i < MAX_SLOTS - 1; i += 1) {
      expect(slotX(i) + SLOT_W, `slot ${i}`).toBeLessThanOrEqual(slotX(i + 1));
    }
  });

  it('keeps the longest gate word clear of the overdrive label', () => {
    expect(slotsRight(MAX_SLOTS)).toBeLessThanOrEqual(OVERDRIVE_LABEL_X);
  });

  it('keeps the overdrive label clear of its own bar', () => {
    const label = overdriveLabelRect();
    const bar = overdriveBarRect();
    expect(label.x + label.w).toBeLessThanOrEqual(bar.x);
  });

  it('keeps the overdrive bar clear of the band readout', () => {
    const bar = overdriveBarRect();
    expect(bar.x + bar.w).toBeLessThanOrEqual(BAND_RIGHT - 90);
  });

  it('keeps the rewinds badge clear of the overdrive bar', () => {
    const bar = overdriveBarRect();
    const badge = rewindRect();
    expect(bar.x + bar.w).toBeLessThanOrEqual(badge.x);
  });

  it('keeps the rewinds badge clear of the band readout', () => {
    const badge = rewindRect();
    expect(badge.x + badge.w).toBeLessThanOrEqual(BAND_RIGHT - 90);
  });

  it('starts the overdrive bar where the layout says it does', () => {
    expect(OVERDRIVE_BAR_X).toBe(OVERDRIVE_LABEL_X + OVERDRIVE_LABEL_W + 9);
    expect(OVERDRIVE_BAR_W).toBe(110);
  });

  it('puts no slots at all when there is no word', () => {
    expect(slotsRight(0)).toBe(86);
  });
});

describe('the lane readout', () => {
  it('is drawn for band blocks', () => {
    expect(showsLane([{ type: 'block.band' }])).toBe(true);
  });

  it('is drawn for a Signal Bridge', () => {
    // A bridge is solid in one lane, and the bridge levels tell the player to
    // press C to match the bridge to their lane. Without the readout they
    // cannot see which lane they are in.
    expect(showsLane([{ type: 'block.bridge' }])).toBe(true);
  });

  it('is not drawn for a level without lanes', () => {
    expect(showsLane([{ type: 'coin' }, { type: 'enemy.walker' }])).toBe(false);
    expect(showsLane([])).toBe(false);
  });

  it('is drawn on every shipped level that has something solid in one lane', () => {
    const withLanes = allLevels().filter((level) =>
      (level.objects ?? []).some((o) => o.type === 'block.band' || o.type === 'block.bridge'),
    );
    expect(withLanes.length).toBeGreaterThan(0);
    for (const level of withLanes) {
      expect(showsLane(level.objects ?? []), level.id).toBe(true);
    }
  });
});
