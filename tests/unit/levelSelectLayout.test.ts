import { describe, expect, it } from 'vitest';
import { GAME } from '@/config/game';
import { SLOTS_PER_CHANNEL } from '@/channels/channels';
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  COLUMNS,
  FOOTER_HINT,
  GRID_LEFT,
  GRID_WIDTH,
  HEADER_NAME_GAP,
  cardRect,
  footerRect,
  gridRect,
  headerNameX,
  headerRect,
  insideCanvas,
  overlaps,
  pagerRect,
} from '@/ui/levelSelectLayout';
import {
  FOOTER_HINT as MILESTONES_FOOTER_HINT,
  LIST_WIDTH,
  ROW_HEIGHT,
  footerRect as milestonesFooterRect,
  headerRect as milestonesHeaderRect,
  insideCanvas as insideMilestonesCanvas,
  maxScroll,
  maxVisibleRows,
  overlaps as milestonesOverlaps,
  rowRect,
  summaryRect,
} from '@/ui/milestonesLayout';
import { BOOTH_H, BOOTH_W, BOOTH_X, BOOTH_Y } from '@/ui/boothLayout';

describe('the level select layout', () => {
  it('fits every card inside the 960x540 canvas', () => {
    for (let slot = 1; slot <= SLOTS_PER_CHANNEL; slot++) {
      expect(insideCanvas(cardRect(slot)), `slot ${slot}`).toBe(true);
    }
    expect(insideCanvas(gridRect())).toBe(true);
    expect(insideCanvas(headerRect())).toBe(true);
    expect(insideCanvas(footerRect())).toBe(true);
    expect(insideCanvas(pagerRect())).toBe(true);
  });

  it('never overlaps two slot cards', () => {
    for (let a = 1; a <= SLOTS_PER_CHANNEL; a++) {
      for (let b = a + 1; b <= SLOTS_PER_CHANNEL; b++) {
        expect(overlaps(cardRect(a), cardRect(b)), `slots ${a} and ${b}`).toBe(false);
      }
    }
  });

  it('does not overlap the header, the footer or the pager', () => {
    for (let slot = 1; slot <= SLOTS_PER_CHANNEL; slot++) {
      const card = cardRect(slot);
      expect(overlaps(card, headerRect()), `slot ${slot} vs header`).toBe(false);
      expect(overlaps(card, footerRect()), `slot ${slot} vs footer`).toBe(false);
      expect(overlaps(card, pagerRect()), `slot ${slot} vs pager`).toBe(false);
    }
    expect(overlaps(headerRect(), footerRect())).toBe(false);
    expect(overlaps(headerRect(), pagerRect())).toBe(false);
  });

  it('does not overlap the Puku booth on the right', () => {
    // The booth container is centred on BOOTH_X / BOOTH_Y, so its screen
    // rectangle is the booth-local box moved to that centre.
    const booth = {
      x: BOOTH_X - BOOTH_W / 2,
      y: BOOTH_Y - BOOTH_H / 2,
      w: BOOTH_W,
      h: BOOTH_H,
    };
    expect(insideCanvas(booth)).toBe(true);
    for (let slot = 1; slot <= SLOTS_PER_CHANNEL; slot++) {
      expect(overlaps(cardRect(slot), booth), `slot ${slot} vs booth`).toBe(false);
    }
    expect(overlaps(headerRect(), booth)).toBe(false);
  });

  it('lays the cards out left to right, top to bottom', () => {
    const first = cardRect(1);
    const second = cardRect(2);
    const last = cardRect(SLOTS_PER_CHANNEL);
    expect(second.x).toBeGreaterThan(first.x);
    expect(last.y).toBeGreaterThan(first.y);
    expect(last.x).toBeGreaterThan(first.x);
    // Eight slots in four columns means two rows.
    expect(last.y).toBeGreaterThan(first.y);
    expect(COLUMNS).toBe(4);
  });

  it('keeps the cards a sensible size', () => {
    expect(CARD_WIDTH).toBeGreaterThan(100);
    expect(CARD_HEIGHT).toBeGreaterThan(80);
    expect(cardRect(1).w).toBe(CARD_WIDTH);
  });

  it('keeps the whole grid inside the left band', () => {
    const grid = gridRect();
    expect(grid.x).toBe(GRID_LEFT);
    expect(grid.w).toBe(GRID_WIDTH);
    expect(grid.x + grid.w).toBeLessThanOrEqual(GAME.WIDTH);
  });

  it('shows the key hints in a line that fits the canvas', () => {
    expect(FOOTER_HINT.length).toBeGreaterThan(0);
    // The footer text is 13px monospace; it must not run past the right edge.
    expect(FOOTER_HINT.length * 8).toBeLessThanOrEqual(GAME.WIDTH);
  });

  it('leaves a space between the channel number and the channel name', () => {
    // The header draws "CH 01" and the channel name as two text objects, so
    // the name has to be placed clear of the number. The gap must be the same
    // on every channel, and the name must never sit on top of the number.
    for (const numberWidth of [0, 105, 118]) {
      const nameX = headerNameX(numberWidth);
      expect(nameX - (GRID_LEFT + numberWidth), `width ${numberWidth}`).toBe(HEADER_NAME_GAP);
      expect(nameX).toBeGreaterThanOrEqual(GRID_LEFT + numberWidth);
    }
    // The gap is wide enough to read as a space, not as a run-together word.
    expect(HEADER_NAME_GAP).toBeGreaterThanOrEqual(10);
    // The name still fits inside the header band.
    expect(headerNameX(118)).toBeLessThan(headerRect().x + headerRect().w);
  });
});

describe('the milestones screen layout', () => {
  it('fits every visible row inside the canvas', () => {
    const rows = maxVisibleRows();
    expect(rows).toBeGreaterThan(3);
    for (let index = 0; index < rows; index++) {
      expect(insideMilestonesCanvas(rowRect(index)), `row ${index}`).toBe(true);
    }
  });

  it('never overlaps two rows', () => {
    const rows = maxVisibleRows();
    for (let a = 0; a < rows; a++) {
      for (let b = a + 1; b < rows; b++) {
        expect(milestonesOverlaps(rowRect(a), rowRect(b)), `rows ${a} and ${b}`).toBe(false);
      }
    }
  });

  it('keeps the list clear of the summary panel and the footer', () => {
    const rows = maxVisibleRows();
    for (let index = 0; index < rows; index++) {
      expect(milestonesOverlaps(rowRect(index), summaryRect()), `row ${index}`).toBe(false);
      expect(milestonesOverlaps(rowRect(index), milestonesFooterRect()), `row ${index}`).toBe(false);
      expect(milestonesOverlaps(rowRect(index), milestonesHeaderRect()), `row ${index}`).toBe(false);
    }
  });

  it('keeps the summary panel and the header inside the canvas', () => {
    expect(insideMilestonesCanvas(summaryRect())).toBe(true);
    expect(insideMilestonesCanvas(milestonesHeaderRect())).toBe(true);
    expect(insideMilestonesCanvas(milestonesFooterRect())).toBe(true);
  });

  it('leaves room for the rows it says it has', () => {
    const rows = maxVisibleRows();
    const last = rowRect(rows - 1);
    expect(last.y + last.h).toBeLessThanOrEqual(GAME.HEIGHT);
    expect(last.h).toBe(ROW_HEIGHT);
  });

  it('shows the key hints in a line that fits the canvas', () => {
    expect(MILESTONES_FOOTER_HINT.length * 8).toBeLessThanOrEqual(GAME.WIDTH);
  });

  it('keeps the list away from the right edge of the canvas', () => {
    expect(rowRect(0).x + LIST_WIDTH).toBeLessThanOrEqual(GAME.WIDTH);
  });

  /**
   * Regression: the last milestone used to be pushed under the footer strip,
   * where it could never be read.
   */
  it('scrolls far enough for the last row to clear the footer', () => {
    const totalRows = 15;
    const step = ROW_HEIGHT + 4;
    const scroll = maxScroll(totalRows);

    // At the highest scroll offset the last row must end above the footer.
    const lastRow = rowRect(totalRows - 1);
    const lastBottom = lastRow.y - scroll * step + lastRow.h;
    expect(lastBottom).toBeLessThanOrEqual(milestonesFooterRect().y);

    // The first row must still be reachable at scroll 0.
    expect(rowRect(0).y).toBeGreaterThanOrEqual(milestonesHeaderRect().y + milestonesHeaderRect().h);
  });

  it('never scrolls past the last row', () => {
    const totalRows = 15;
    const step = ROW_HEIGHT + 4;
    const scroll = maxScroll(totalRows);
    const lastRow = rowRect(totalRows - 1);
    // The row may be pulled up past the top of the panel, but it must not be
    // pulled up so far that the list runs out of rows at the bottom.
    expect(lastRow.y - scroll * step + lastRow.h).toBeLessThanOrEqual(
      milestonesFooterRect().y,
    );
    expect(scroll).toBeLessThan(totalRows);
  });

  it('keeps at least one row on screen', () => {
    expect(maxVisibleRows()).toBeGreaterThan(0);
    expect(maxScroll(15)).toBeGreaterThan(0);
  });
});
