import { GAME } from '@/config/game';
import { SLOTS_PER_CHANNEL } from '@/channels/channels';

/**
 * Layout of the channel guide (level select).
 *
 * Pure geometry, no Phaser: the scene draws these numbers and the unit tests
 * check that nothing overlaps and that everything stays inside the 960x540
 * canvas.
 *
 * The screen is split in two: the channel grid on the left, the Puku booth on
 * the right (see `src/ui/boothLayout.ts`).
 */

/** A rectangle in screen pixels, top-left origin. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Left margin of the grid. */
export const GRID_LEFT = 24;
/**
 * Width of the grid band.
 *
 * The grid has to clear the Puku booth on the right (see `boothLayout.ts`),
 * which starts at 715px, so the grid may not run past that.
 */
export const GRID_WIDTH = 668;
/** Top of the channel header. */
export const HEADER_TOP = 26;
/** Height of the channel header block (number, name and blurb). */
export const HEADER_HEIGHT = 82;
/** Top of the slot grid. */
export const SLOTS_TOP = HEADER_TOP + HEADER_HEIGHT + 8;
/** Height of the slot grid band. */
export const SLOTS_HEIGHT = 316;
/** Gap between two slot cards. */
export const CARD_GAP = 12;
/** Number of slot cards per row. */
export const COLUMNS = 4;
/** Number of rows of slot cards. */
export const ROWS = SLOTS_PER_CHANNEL / COLUMNS;

/** The width of one slot card. */
export const CARD_WIDTH = (GRID_WIDTH - CARD_GAP * (COLUMNS - 1)) / COLUMNS;
/** The height of one slot card. */
export const CARD_HEIGHT = (SLOTS_HEIGHT - CARD_GAP * (ROWS - 1)) / ROWS;

/**
 * The rectangle of one slot card on the page.
 *
 * Cards are laid out left to right, top to bottom: slot 1 is top left,
 * slot 8 is bottom right.
 */
export function cardRect(slot: number): Rect {
  const index = Math.max(1, Math.min(SLOTS_PER_CHANNEL, Math.floor(slot))) - 1;
  const col = index % COLUMNS;
  const row = Math.floor(index / COLUMNS);
  return {
    x: GRID_LEFT + col * (CARD_WIDTH + CARD_GAP),
    y: SLOTS_TOP + row * (CARD_HEIGHT + CARD_GAP),
    w: CARD_WIDTH,
    h: CARD_HEIGHT,
  };
}

/** The rectangle of the whole slot grid. */
export function gridRect(): Rect {
  return {
    x: GRID_LEFT,
    y: SLOTS_TOP,
    w: GRID_WIDTH,
    h: ROWS * CARD_HEIGHT + (ROWS - 1) * CARD_GAP,
  };
}

/**
 * The rectangle of the channel header block.
 *
 * It stops short of the pager strip on the right, so the channel name and
 * blurb never run under the dots.
 */
export function headerRect(): Rect {
  return { x: GRID_LEFT, y: HEADER_TOP, w: GRID_WIDTH - 78, h: HEADER_HEIGHT };
}

/**
 * The gap between the channel number and the channel name.
 *
 * The two are separate text objects side by side, so the name has to be
 * placed after the number rather than at a fixed offset: `CH 01` and `CH 05`
 * are not the same width, and a name pinned to a constant x either overlaps
 * the number or leaves a hole.
 */
export const HEADER_NAME_GAP = 14;

/**
 * Where the channel name starts, given how wide the channel number is.
 *
 * The name is always clear of the number by `HEADER_NAME_GAP` pixels, so
 * "CH 01 GREEN GLASS" never reads as "CH 01GREEN GLASS".
 */
export function headerNameX(numberWidth: number): number {
  return GRID_LEFT + Math.max(0, numberWidth) + HEADER_NAME_GAP;
}

/** The rectangle of the footer strip with the key hints. */
export function footerRect(): Rect {
  return { x: 0, y: GAME.HEIGHT - 34, w: GAME.WIDTH, h: 34 };
}

/**
 * The rectangle of the channel pager dots.
 *
 * The dots sit on the right of the channel header, so this is a strip inside
 * the header band. It is a strip of its own so the tests can check that
 * nothing is drawn under it.
 */
export function pagerRect(): Rect {
  return { x: GRID_LEFT + GRID_WIDTH - 70, y: HEADER_TOP + 14, w: 70, h: 22 };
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

/**
 * The key hint line shown in the footer.
 *
 * Kept here so the unit tests can check that it fits the 960px width.
 */
export const FOOTER_HINT =
  '← → slot    ↑ ↓ channel    ENTER play    G goals    U unlock all    ESC back';
