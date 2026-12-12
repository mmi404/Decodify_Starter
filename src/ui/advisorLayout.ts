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

/** Which corner of the screen the popup sits in. */
export type PopupSide = 'left' | 'right';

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
/** Right margin of the whole popup, when it sits on the right. */
export const RIGHT = 22;
/** Bottom of the popup, above the on-screen touch buttons. */
export const BOTTOM = GAME.HEIGHT - 132;

/** A rectangle in screen pixels, top-left origin. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The portrait: Puku's head, anchored at the bottom of the popup. */
export function portraitRect(side: PopupSide = 'left'): Rect {
  const x = side === 'left' ? LEFT : GAME.WIDTH - RIGHT - PORTRAIT_PX;
  return { x, y: BOTTOM - PORTRAIT_PX, w: PORTRAIT_PX, h: PORTRAIT_PX };
}

/** The speech bubble, next to the portrait. */
export function bubbleRect(side: PopupSide = 'left'): Rect {
  const portrait = portraitRect(side);
  const x =
    side === 'left' ? portrait.x + PORTRAIT_PX + BUBBLE_GAP : portrait.x - BUBBLE_GAP - BUBBLE_W;
  return { x, y: BOTTOM - BUBBLE_H, w: BUBBLE_W, h: BUBBLE_H };
}

/**
 * The whole popup: portrait and bubble together.
 *
 * This is the box the player can click to send Puku away.
 */
export function popupRect(side: PopupSide = 'left'): Rect {
  const portrait = portraitRect(side);
  const bubble = bubbleRect(side);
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
export function hitArea(side: PopupSide = 'left'): Rect {
  const box = popupRect(side);
  return {
    x: box.x + box.w / 2,
    y: box.y + box.h / 2,
    w: box.w,
    h: box.h,
  };
}

/** True when a screen point lands on the popup. */
export function hitsPopup(px: number, py: number, side: PopupSide = 'left'): boolean {
  const box = popupRect(side);
  return px >= box.x && px <= box.x + box.w && py >= box.y && py <= box.y + box.h;
}
