import { GAME } from '@/config/game';

/**
 * Layout of the Signal FM booth in the level select screen.
 *
 * Pure geometry, no Phaser: the booth draws these numbers and the unit tests
 * check that the "ON AIR" sign and Puku's portrait never overlap.
 *
 * All coordinates are **booth-local**: the booth container sits at
 * (`BOOTH_X`, `BOOTH_Y`) on screen and every child is placed relative to it.
 */

/** Booth panel width, in pixels. */
export const BOOTH_W = 210;
/** Booth panel height, in pixels. */
export const BOOTH_H = 430;
/** Centre of the booth on screen. */
export const BOOTH_X = 820;
/** Centre of the booth on screen. */
export const BOOTH_Y = GAME.HEIGHT / 2 + 4;

/** Size of Puku's portrait in the booth, in pixels. */
export const BOOTH_PORTRAIT_PX = 140;
/** Gap between the "ON AIR" sign and the top of the portrait, in pixels. */
export const HEADER_GAP = 10;

/** A rectangle in booth-local pixels, top-left origin. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The "ON AIR" sign at the top of the booth.
 *
 * The sign is a fixed 14px band: enough room for the 10px pixel font.
 */
export function headerRect(): Rect {
  const top = -BOOTH_H / 2 + 10;
  return { x: -BOOTH_W / 2, y: top, w: BOOTH_W, h: 14 };
}

/**
 * Puku's portrait, below the sign.
 *
 * The portrait is bottom-anchored, so its top edge is what has to clear the
 * sign. Deriving the position from the sign keeps the two apart even if the
 * portrait grows.
 */
export function portraitRect(): Rect {
  const header = headerRect();
  const top = header.y + header.h + HEADER_GAP;
  return {
    x: -BOOTH_PORTRAIT_PX / 2,
    y: top,
    w: BOOTH_PORTRAIT_PX,
    h: BOOTH_PORTRAIT_PX,
  };
}

/** The "PUKU" nameplate under the portrait. */
export function nameplateY(): number {
  return portraitRect().y + portraitRect().h + 14;
}

/** The "SIGNAL FM" station line under the nameplate. */
export function stationY(): number {
  return nameplateY() + 22;
}

/** Where the tip headline starts. */
export function headlineY(): number {
  return stationY() + 20;
}

/** Where the tip status line starts. */
export function statusY(): number {
  return headlineY() + 22;
}

/** Where the tip body starts, with or without a status line. */
export function bodyY(hasStatus: boolean): number {
  return hasStatus ? statusY() + 22 : headlineY() + 20;
}

/** True when two rectangles overlap. */
export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}
