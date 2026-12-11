import { GAME } from '@/config/game';

/**
 * Layout of the milestones screen.
 *
 * Pure geometry, no Phaser: the scene draws these numbers and the unit tests
 * check that no two rows overlap and that everything stays inside the canvas.
 */

/** A rectangle in screen pixels, top-left origin. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Left margin of the list. */
export const LIST_LEFT = 40;
/** Width of the milestone list. */
export const LIST_WIDTH = 620;
/** Top of the list. */
export const LIST_TOP = 92;
/** Height of one milestone row. */
export const ROW_HEIGHT = 46;
/** Gap between two rows. */
export const ROW_GAP = 4;

/** The panel on the right that shows the summary. */
export const SUMMARY_LEFT = 700;
export const SUMMARY_WIDTH = 220;
export const SUMMARY_TOP = 92;
export const SUMMARY_HEIGHT = 250;

/** The footer strip. */
export const FOOTER_TOP = GAME.HEIGHT - 34;

/** The rectangle of one milestone row. */
export function rowRect(index: number): Rect {
  return {
    x: LIST_LEFT,
    y: LIST_TOP + index * (ROW_HEIGHT + ROW_GAP),
    w: LIST_WIDTH,
    h: ROW_HEIGHT,
  };
}

/** How many rows fit on screen. */
export function maxVisibleRows(): number {
  return Math.floor((FOOTER_TOP - LIST_TOP - 8) / (ROW_HEIGHT + ROW_GAP));
}

/** The rectangle of the summary panel. */
export function summaryRect(): Rect {
  return { x: SUMMARY_LEFT, y: SUMMARY_TOP, w: SUMMARY_WIDTH, h: SUMMARY_HEIGHT };
}

/** The rectangle of the header block. */
export function headerRect(): Rect {
  return { x: LIST_LEFT, y: 24, w: LIST_WIDTH, h: 56 };
}

/** The rectangle of the footer strip. */
export function footerRect(): Rect {
  return { x: 0, y: FOOTER_TOP, w: GAME.WIDTH, h: GAME.HEIGHT - FOOTER_TOP };
}

/** True when two rectangles overlap. */
export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** True when a rectangle fits entirely inside the canvas. */
export function insideCanvas(rect: Rect): boolean {
  return (
    rect.x >= 0 &&
    rect.y >= 0 &&
    rect.x + rect.w <= GAME.WIDTH &&
    rect.y + rect.h <= GAME.HEIGHT
  );
}

/** The key hint line shown in the footer. */
export const FOOTER_HINT = '↑ ↓ scroll    ESC back to the guide';
