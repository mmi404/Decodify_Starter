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
 * `(px + W / 2, py + W / 2)`. `hitArea()` below turns the rectangle we want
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

/**
 * The lowest the popup may sit.
 *
 * The HUD's second row of readouts ends at about 86px, and the popup's
 * portrait is 128px tall, so the popup can come down to 226 before it would
 * touch the HUD.
 */
export const MIN_BOTTOM = 226;

/**
 * Where the popup sits when nothing is in the way.
 *
 * The popup is lifted well clear of the floor. In the Signal Blackout the
 * courier, the doors and the enemies all live on the ground, and a popup that
 * sat on the floor would hide the very thing the courier has to react to.
 * 336px is above the top of a sequence gate and above the head of the
 * courier.
 */
export const BOTTOM = 336;

/**
 * The gap between the popup and the NPC caption it has to clear.
 *
 * The popup is always on the left: it is a corner portrait with a bubble
 * beside it, and it never moves to the other side of the screen, because the
 * right-hand side of the screen is where the level happens.
 */
export const AVOID_GAP = 10;

/** A rectangle in screen pixels, top-left origin. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The lowest the popup may sit, given an NPC caption it has to clear.
 *
 * The caption is given in screen pixels. The popup lifts until its bottom is
 * above the top of the caption, but never above the HUD: if the caption is
 * that high, the popup stays at its highest allowed place and the two
 * overlap, which is better than putting the popup in the HUD.
 *
 * A caption that is already below the popup does not lift it at all.
 */
export function bottomFor(avoid?: { y: number; h: number } | null): number {
  if (!avoid) return BOTTOM;
  const wanted = avoid.y - AVOID_GAP;
  if (wanted >= BOTTOM) return BOTTOM;
  return Math.max(MIN_BOTTOM, wanted);
}

/** The portrait: Puku's head, anchored at the bottom of the popup. */
export function portraitRect(bottom: number = BOTTOM): Rect {
  return { x: LEFT, y: bottom - PORTRAIT_PX, w: PORTRAIT_PX, h: PORTRAIT_PX };
}

/** The speech bubble, next to the portrait. */
export function bubbleRect(bottom: number = BOTTOM): Rect {
  const portrait = portraitRect(bottom);
  return {
    x: portrait.x + PORTRAIT_PX + BUBBLE_GAP,
    y: bottom - BUBBLE_H,
    w: BUBBLE_W,
    h: BUBBLE_H,
  };
}

/**
 * The whole popup: portrait and bubble together.
 *
 * This is the box the player can click to send Puku away.
 */
export function popupRect(bottom: number = BOTTOM): Rect {
  const portrait = portraitRect(bottom);
  const bubble = bubbleRect(bottom);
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
export function hitArea(bottom: number = BOTTOM): Rect {
  const box = popupRect(bottom);
  return {
    x: box.x + box.w / 2,
    y: box.y + box.h / 2,
    w: box.w,
    h: box.h,
  };
}

/** True when a screen point lands on the popup. */
export function hitsPopup(px: number, py: number, bottom: number = BOTTOM): boolean {
  const box = popupRect(bottom);
  return px >= box.x && px <= box.x + box.w && py >= box.y && py <= box.y + box.h;
}
