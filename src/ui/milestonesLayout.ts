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
export const LIST_TOP = 118;
/** Height of one milestone row. */
export const ROW_HEIGHT = 42;
/** Gap between two rows. */
export const ROW_GAP = 4;

/** The panel on the right that shows the summary. */
export const SUMMARY_LEFT = 700;
export const SUMMARY_WIDTH = 220;
export const SUMMARY_TOP = 118;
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

/**
 * How many rows fit on screen at once.
 *
 * The list scrolls, so this is the number of rows visible before the first
 * one is pushed under the footer.
 */
export function maxVisibleRows(): number {
  return Math.floor((FOOTER_TOP - LIST_TOP - 8) / (ROW_HEIGHT + ROW_GAP));
}

/**
 * The highest scroll offset the list can reach, counted in rows.
 *
 * The last row always ends exactly above the footer: without this the last
 * milestone would be pushed under the footer strip and never be seen.
 *
 * Derived from the last row's own position rather than from the row count, so
 * the two can never disagree about where the list stops.
 */
export function maxScroll(totalRows: number): number {
  if (totalRows <= 0) return 0;
  const step = ROW_HEIGHT + ROW_GAP;
  const lastRowBottom = rowRect(totalRows - 1).y + ROW_HEIGHT;
  return Math.max(0, Math.ceil((lastRowBottom - FOOTER_TOP) / step));
}

/** The rectangle of the summary panel. */
export function summaryRect(): Rect {
  return { x: SUMMARY_LEFT, y: SUMMARY_TOP, w: SUMMARY_WIDTH, h: SUMMARY_HEIGHT };
}

/** The rectangle of the header block. */
export function headerRect(): Rect {
  return { x: LIST_LEFT, y: 24, w: LIST_WIDTH, h: 84 };
}

/**
 * The rectangle of the opaque panel the milestone rows sit on.
 *
 * The backdrop is a busy neon skyline; without a solid panel behind the rows
 * the text disappears into it.
 */
export function listPanelRect(): Rect {
  return {
    x: LIST_LEFT - 10,
    y: LIST_TOP - 8,
    w: LIST_WIDTH + 20,
    h: FOOTER_TOP - LIST_TOP + 2,
  };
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
