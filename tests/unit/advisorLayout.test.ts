import { describe, expect, it } from 'vitest';
import { GAME } from '../../src/config/game';
import {
  BOTTOM,
  BUBBLE_H,
  BUBBLE_W,
  LEFT,
  PORTRAIT_PX,
  bubbleRect,
  hitArea,
  hitsPopup,
  portraitRect,
  popupRect,
} from '../../src/ui/advisorLayout';

/**
 * How Phaser tests a Container's hit area, so the expectations below are not
 * guesses. A container at (0, 0) with size (W, H) hands the pointer at
 * (px, py) to the hit area as `(px + W / 2, py + H / 2)`, because a
 * container's display origin is its centre.
 */
function phaserHitTest(area: { x: number; y: number; w: number; h: number }, px: number, py: number): boolean {
  const localX = px + area.w / 2;
  const localY = py + area.h / 2;
  return (
    area.x <= localX &&
    area.x + area.w >= localX &&
    area.y <= localY &&
    area.y + area.h >= localY
  );
}

describe('advisor popup layout', () => {
  it('keeps the portrait above the bottom edge of the screen', () => {
    const portrait = portraitRect();
    expect(portrait.x).toBe(LEFT);
    expect(portrait.y + portrait.h).toBe(BOTTOM);
    expect(portrait.h).toBe(PORTRAIT_PX);
    expect(BOTTOM).toBeLessThan(GAME.HEIGHT);
  });

  it('puts the bubble next to the portrait, not on top of it', () => {
    const portrait = portraitRect();
    const bubble = bubbleRect();
    expect(bubble.x).toBeGreaterThanOrEqual(portrait.x + portrait.w);
    expect(bubble.w).toBe(BUBBLE_W);
    expect(bubble.h).toBe(BUBBLE_H);
    // Both sit on the same baseline.
    expect(bubble.y + bubble.h).toBe(BOTTOM);
  });

  it('covers both the portrait and the bubble', () => {
    const box = popupRect();
    const portrait = portraitRect();
    const bubble = bubbleRect();
    expect(box.x).toBeLessThanOrEqual(portrait.x);
    expect(box.y).toBeLessThanOrEqual(portrait.y);
    expect(box.x + box.w).toBeGreaterThanOrEqual(bubble.x + bubble.w);
    expect(box.y + box.h).toBeGreaterThanOrEqual(bubble.y + bubble.h);
  });

  it('catches a click in the middle of the bubble', () => {
    const bubble = bubbleRect();
    const middle = { x: bubble.x + bubble.w / 2, y: bubble.y + bubble.h / 2 };
    expect(middle.x).toBe(330);
    expect(middle.y).toBe(362);
    expect(hitsPopup(middle.x, middle.y)).toBe(true);
    expect(phaserHitTest(hitArea(), middle.x, middle.y)).toBe(true);
  });

  it('catches a click on the portrait', () => {
    const portrait = portraitRect();
    const middle = { x: portrait.x + portrait.w / 2, y: portrait.y + portrait.h / 2 };
    expect(phaserHitTest(hitArea(), middle.x, middle.y)).toBe(true);
  });

  it('ignores clicks elsewhere on the screen', () => {
    const area = hitArea();
    const elsewhere = [
      { x: 900, y: 100 }, // top right, the HUD
      { x: 10, y: 10 }, // the very corner
      { x: 480, y: 516 }, // the hint toast at the bottom centre
      { x: 76, y: 464 }, // the touch left button
      { x: 168, y: 464 }, // the touch right button
      { x: 876, y: 448 }, // the touch jump button
      { x: 770, y: 448 }, // the touch flip button
      { x: 520, y: 300 }, // empty ground to the right of the popup
    ];
    for (const point of elsewhere) {
      expect(hitsPopup(point.x, point.y), `${point.x},${point.y}`).toBe(false);
      expect(phaserHitTest(area, point.x, point.y), `${point.x},${point.y}`).toBe(false);
    }
  });

  it('keeps the hit area the same size as the popup box', () => {
    const box = popupRect();
    const area = hitArea();
    expect(area.w).toBe(box.w);
    expect(area.h).toBe(box.h);
  });

  it('shifts the hit area by half its size, because a container is centred', () => {
    const box = popupRect();
    const area = hitArea();
    expect(area.x).toBe(box.x + box.w / 2);
    expect(area.y).toBe(box.y + box.h / 2);
  });
});
