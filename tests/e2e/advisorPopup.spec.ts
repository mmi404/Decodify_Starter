import { expect, test, type Page } from '@playwright/test';

/**
 * Browser checks for the Puku advisor popup.
 *
 * These prove the things a unit test cannot: that the portrait is really on
 * screen, that a click on the bubble really dismisses the popup, and that a
 * click elsewhere really does not.
 *
 * The canvas is 960x540 and scaled to fit the window, so game coordinates are
 * converted to page coordinates through the canvas' bounding box.
 */

async function bootToLevel(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => {
    const game = (window as { __DECODIFY__?: { isBooted?: boolean } }).__DECODIFY__;
    return Boolean(game?.isBooted);
  });
  await page.waitForTimeout(700);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1200);
}

/** Push a line into the advisor popup and wait for it to settle. */
async function showLine(page: Page, text: string): Promise<void> {
  await page.evaluate((line) => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const hud = game.scene.getScene('Hud');
    hud.advisor.push({ text: line, source: 'tape', priority: 1, mood: 'happy' });
  }, text);
  await page.waitForTimeout(1400);
}

/** Click a point given in game (960x540) coordinates. */
async function clickGame(page: Page, x: number, y: number): Promise<void> {
  const box = await page.locator('#game canvas').boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;
  await page.mouse.click(box.x + (x / 960) * box.width, box.y + (y / 540) * box.height);
}

function isShowing(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    return game.scene.getScene('Hud').advisor.isShowing;
  });
}

test.use({ viewport: { width: 960, height: 540 } });

test('the advisor portrait is visible while a line is on screen', async ({ page }) => {
  await bootToLevel(page);
  await showLine(page, 'Testing, one two.');

  const state = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const hud = game.scene.getScene('Hud');
    const portrait = hud.advisor.portrait;
    const bounds = portrait.getBounds();
    return {
      bounds: { top: bounds.top, bottom: bounds.bottom, height: bounds.height },
      visible: portrait.visible,
      rootVisible: hud.advisor.root.visible,
      rootAlpha: hud.advisor.root.alpha,
    };
  });

  expect(state.rootVisible).toBe(true);
  expect(state.rootAlpha).toBeGreaterThan(0.9);
  expect(state.visible).toBe(true);
  // The portrait used to sit off screen (top = -128, bottom = 0).
  expect(state.bounds.top).toBeGreaterThan(0);
  expect(state.bounds.bottom).toBeLessThan(540);
  expect(state.bounds.height).toBeGreaterThan(50);
});

test('clicking the bubble dismisses the popup, clicking elsewhere does not', async ({ page }) => {
  await bootToLevel(page);
  await showLine(page, 'Click me, courier.');

  expect(await isShowing(page)).toBe(true);

  // A click far away from the popup must not dismiss it.
  await clickGame(page, 900, 100);
  await page.waitForTimeout(400);
  expect(await isShowing(page)).toBe(true);

  // A click in the middle of the bubble must dismiss it.
  const bubble = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const hud = game.scene.getScene('Hud');
    const bounds = hud.advisor.bubble.getBounds();
    return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  });
  await clickGame(page, bubble.x, bubble.y);
  await page.waitForTimeout(400);
  expect(await isShowing(page)).toBe(false);
});

test('the level select booth keeps "ON AIR" clear of the portrait', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => {
    const game = (window as { __DECODIFY__?: { isBooted?: boolean } }).__DECODIFY__;
    return Boolean(game?.isBooted);
  });
  await page.waitForTimeout(700);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(800);

  const boxes = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('LevelSelect');
    const list = scene.tipPanel.list;
    const header = list.find((child: any) => child.text === 'ON AIR');
    const portrait = list.find((child: any) => child.texture?.key === 'puku-portrait');
    const headerBox = header.getBounds();
    const portraitBox = portrait.getBounds();
    return {
      header: { x: headerBox.x, y: headerBox.y, w: headerBox.width, h: headerBox.height },
      portrait: { x: portraitBox.x, y: portraitBox.y, w: portraitBox.width, h: portraitBox.height },
    };
  });

  const overlaps =
    boxes.header.x < boxes.portrait.x + boxes.portrait.w &&
    boxes.portrait.x < boxes.header.x + boxes.header.w &&
    boxes.header.y < boxes.portrait.y + boxes.portrait.h &&
    boxes.portrait.y < boxes.header.y + boxes.header.h;
  expect(overlaps).toBe(false);
});
