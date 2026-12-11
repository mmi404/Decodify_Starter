import { GAME } from '@/config/game';

/**
 * Where Puku's advisor popup sits on screen, and how big it is.
 *
 * Pure geometry: no Phaser, no canvas. The popup (`src/ui/AdvisorPopup.ts`)
 * draws these rectangles, and the unit tests check them, so a change to the
 * layout cannot silently move the hit area away from the bubble again.
 *
 * One subtlety worth knowing: Phaser tests a Container's hit area against
 * its *centre*, not its top-left. A container at (0, 0) with size (W, H)
 * receives a pointer at (px, py) as the local point
 * `(px + W / 2, py + H / 2)`. `hitArea()` below turns the rectangle we want
 * to cover into the rectangle Phaser actually tests.
 */

/** Portrait size on screen, in pixels. */
export const PORTRAIT_PX = 128;
/** Bubble width, in pixels. */
export const BUBBLE_W = 340;
/** Bubble height, in pixels. */
export const BUBBLE_H = 92;
/** Gap between the portrait and the bubble. */
export const BUBBLE_GAP = 10;
/** Left margin of the whole popup. */
export const LEFT = 22;
/** Bottom of the popup, above the on-screen touch buttons. */
export const BOTTOM = GAME.HEIGHT - 132;

/** A rectangle in screen pixels, top-left origin. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The portrait: Puku's head, anchored at the bottom-left of the popup. */
export function portraitRect(): Rect {
  return { x: LEFT, y: BOTTOM - PORTRAIT_PX, w: PORTRAIT_PX, h: PORTRAIT_PX };
}

/** The speech bubble, to the right of the portrait. */
export function bubbleRect(): Rect {
  return {
    x: LEFT + PORTRAIT_PX + BUBBLE_GAP,
    y: BOTTOM - BUBBLE_H,
    w: BUBBLE_W,
    h: BUBBLE_H,
  };
}

/**
 * The whole popup: portrait and bubble together.
 *
 * This is the box the player can click to send Puku away.
 */
export function popupRect(): Rect {
  const portrait = portraitRect();
  const bubble = bubbleRect();
  const x = Math.min(portrait.x, bubble.x);
  const y = Math.min(portrait.y, bubble.y);
  return {
    x,
    y,
    w: Math.max(portrait.x + portrait.w, bubble.x + bubble.w) - x,
    h: Math.max(portrait.y + portrait.h, bubble.y + bubble.h) - y,
  };
}

/**
 * The hit-area rectangle Phaser should test for the popup container.
 *
 * Phaser hands the pointer to a container as `(px - x + width / 2,
 * py - y + height / 2)`, so the rectangle has to be shifted by half the
 * container size to cover the pixels we actually want.
 */
export function hitArea(): Rect {
  const box = popupRect();
  return {
    x: box.x + box.w / 2,
    y: box.y + box.h / 2,
    w: box.w,
    h: box.h,
  };
}

/** True when a screen point lands on the popup. */
export function hitsPopup(px: number, py: number): boolean {
  const box = popupRect();
  return px >= box.x && px <= box.x + box.w && py >= box.y && py <= box.y + box.h;
}
