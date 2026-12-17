import { GAME } from '@/config/game';

/**
 * Where the HUD's readouts sit on screen.
 *
 * Pure geometry, no Phaser: the scene draws these numbers and the unit tests
 * check that no two readouts can ever overlap, whatever the text says.
 *
 * The top bar used to place the rewinds badge at a fixed x that the timer ran
 * into, and the overdrive label ran under its own bar. Both are fixed here by
 * giving every readout its own lane, sized for the widest text it can show.
 *
 * The widest texts the HUD can draw, measured in the browser:
 *
 *   channel title   "CH 05 · SIGNAL BLACKOUT"  179px  (Share Tech Mono 18px)
 *   level name      "STUTTERED DOOR"             153px  (Orbitron 12px)
 *   score           "SCORE 99999"               105px  (Share Tech Mono 22px)
 *   timer           "TIME 59:59.9/59:59"        156px  (Share Tech Mono 20px)
 *   rewinds badge   "X REWIND x12"               111px  (Orbitron 10px + padding)
 *   mute text       "MUTED [M]"                  70px  (Share Tech Mono 18px)
 *   band readout    "C  LANE PINK"                90px  (Orbitron 10px + padding)
 *   overdrive label "OVERDRIVE"                   83px  (Orbitron 10px)
 */

/** A rectangle in screen pixels, top-left origin. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Height of the dark top bar band. */
export const TOP_BAR_H = 54;
/** Vertical centre of the top bar readouts. */
export const TOP_BAR_MID = 28;
/** Vertical centre of the second row of readouts. */
export const ROW2_MID = 74;

/** Left edge of the coin icon in the top bar. */
export const COIN_ICON_X = 30;
/** Left edge of the coin count. */
export const COINS_X = 48;
/**
 * Left edge of the score readout.
 *
 * The score sits between the coin count and the timer. A five digit score is
 * 105px wide ("SCORE 99999"), which is the widest it can get, so the lane it
 * needs runs from here to 209.
 */
export const SCORE_X = 104;
/**
 * Left edge of the timer.
 *
 * The timer sits right after the score so the longest time it can show still
 * clears the centred channel title, which starts at 390.
 */
export const TIMER_X = 221;

/**
 * Width of the widest score readout: "SCORE 99999".
 *
 * Measured in the browser at Share Tech Mono 22px.
 */
export const SCORE_W = 105;
/**
 * Width of the widest timer readout: "TIME 59:59.9/59:59".
 *
 * Measured in the browser at Share Tech Mono 20px.
 */
export const TIMER_W = 156;
/**
 * The clear gap two readouts in the top bar have to keep.
 *
 * A score of 99999 is 105px wide and ends at 209, so the timer has to start
 * at 221 to leave the full 12px between them.
 */
export const HUD_GAP = 12;

/** Left edge of the "DECODE" label on the second row. */
export const DECODE_LABEL_X = 16;
/** Left edge of the first cipher letter slot. */
export const SLOT_X = 86;
/**
 * Distance between two cipher letter slots.
 *
 * A single wide letter ("W") is 30px wide with its padding, so slots less
 * than that apart overlap.
 */
export const SLOT_STEP = 30;
/** Width of one cipher letter slot, including its padding. */
export const SLOT_W = 30;
/** Most letters any gate word in the game has. */
export const MAX_SLOTS = 6;

/** Left edge of the overdrive label on the second row. */
export const OVERDRIVE_LABEL_X = 300;
/** Width of the overdrive label. */
export const OVERDRIVE_LABEL_W = 83;
/** Left edge of the overdrive bar. */
export const OVERDRIVE_BAR_X = 392;
/** Width of the overdrive bar. */
export const OVERDRIVE_BAR_W = 110;
/** Height of the overdrive bar. */
export const OVERDRIVE_BAR_H = 10;
/** Top edge of the overdrive bar. */
export const OVERDRIVE_BAR_Y = 69;

/**
 * The centred channel title and level name.
 *
 * The widest title is 179px ("CH 05 · SIGNAL BLACKOUT") and the widest level
 * name 153px ("STUTTERED DOOR"). Both are centred on 480, so the block they
 * need runs from 390 to 570.
 */
export const CENTER_X = GAME.WIDTH / 2;
/** Half-width of the widest centred text, rounded up. */
export const CENTER_HALF_W = 90;

/**
 * Right edge of the rewinds badge.
 *
 * The badge lives on the second row, with the other channel readouts, not in
 * the top bar: the centred channel title can be 179px wide, which leaves the
 * top bar no room for a 111px badge between the title and the mute text.
 *
 * On the second row it sits between the overdrive bar (which ends at 502) and
 * the band readout (which starts at 838).
 */
export const REWIND_RIGHT = 823;
/** Width of the widest rewinds badge, including its padding. */
export const REWIND_W = 111;

/** Right edge of the mute readout. */
export const MUTE_RIGHT = 820;
/** Right edge of the hearts. */
export const LIVES_RIGHT = 898;
/** Centre of the pause button. */
export const PAUSE_X = GAME.WIDTH - 24;
/** Right edge of the band readout on the second row. */
export const BAND_RIGHT = GAME.WIDTH - 16;

/** The rectangle of the top bar band. */
export function topBarRect(): Rect {
  return { x: 0, y: 0, w: GAME.WIDTH, h: TOP_BAR_H };
}

/**
 * The rectangle the centred channel title and level name need.
 *
 * Both are centred on `CENTER_X`, so this is the box that has to stay clear
 * of the left and right readouts.
 */
export function centerRect(): Rect {
  return { x: CENTER_X - CENTER_HALF_W, y: 0, w: CENTER_HALF_W * 2, h: TOP_BAR_H };
}

/** The rectangle the rewinds badge needs on the second row. */
export function rewindRect(): Rect {
  return { x: REWIND_RIGHT - REWIND_W, y: ROW2_MID - 12, w: REWIND_W, h: 24 };
}

/** The rectangle the timer needs in the top bar. */
export function timerRect(): Rect {
  return { x: TIMER_X, y: TOP_BAR_MID - 10, w: TIMER_W, h: 20 };
}

/** The rectangle the score readout needs in the top bar. */
export function scoreRect(): Rect {
  return { x: SCORE_X, y: TOP_BAR_MID - 10, w: SCORE_W, h: 20 };
}

/** The rectangle the overdrive label needs on the second row. */
export function overdriveLabelRect(): Rect {
  return { x: OVERDRIVE_LABEL_X, y: ROW2_MID - 10, w: OVERDRIVE_LABEL_W, h: 20 };
}

/** The rectangle the overdrive bar needs on the second row. */
export function overdriveBarRect(): Rect {
  return { x: OVERDRIVE_BAR_X, y: OVERDRIVE_BAR_Y, w: OVERDRIVE_BAR_W, h: OVERDRIVE_BAR_H };
}

/**
 * The left edge of the cipher letter slot at `index`.
 *
 * Slots are 30px apart, which is the width of the widest letter plus its
 * padding, so two slots can never overlap.
 */
export function slotX(index: number): number {
  return SLOT_X + Math.max(0, index) * SLOT_STEP;
}

/**
 * The right edge of the last cipher letter slot.
 *
 * The longest gate word in the game has six letters; this is where that run
 * of slots ends, so the readouts after it can be placed with room to spare.
 */
export function slotsRight(count: number): number {
  const n = Math.max(0, Math.min(MAX_SLOTS, count));
  if (n === 0) return SLOT_X;
  return slotX(n - 1) + SLOT_W;
}

/** True when two rectangles overlap. */
export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/**
 * True when a level's objects ask for the lane readout on the second row.
 *
 * Band blocks are solid in one lane, and so is a Signal Bridge, so a level
 * with either one tells the player which lane they are in. The readout used
 * to be drawn for band blocks only, which left the bridge levels without it
 * although their hint says to press C to match the bridge to the lane.
 */
export function showsLane(objects: readonly { type: string }[]): boolean {
  return objects.some((o) => o.type === 'block.band' || o.type === 'block.bridge');
}
