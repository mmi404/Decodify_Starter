import { expect, test, type Page } from '@playwright/test';
import { MENU_SETTLE_MS } from '../../src/ui/keyPress';

/**
 * Browser checks for the Puku advisor popup.
 *
 * These prove the things a unit test cannot: that the portrait is really on
 * screen, that a click on the bubble really dismisses the popup, and that a
 * click elsewhere really does not.
 *
 * The canvas is 960x540 and scaled to fit the window, so game coordinates are
 * converted to page coordinates through the canvas' bounding box.
 *
 * Nothing here waits for a fixed number of milliseconds: every wait is for
 * the scene, or the popup state, that the test actually expects. On a slow
 * machine the game may run at a fraction of 60fps, and a fixed wait would
 * either be too short (flaky) or needlessly slow.
 */

/** Waits until the game has booted and the title screen is up. */
async function bootToTitle(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => {
    const game = (window as { __DECODIFY__?: { isBooted?: boolean } }).__DECODIFY__;
    return Boolean(game?.isBooted);
  });
  await expect
    .poll(() => activeScenes(page), { timeout: 30_000 })
    .toContain('Title');
}

/** Waits until the level select screen is up. */
async function bootToLevelSelect(page: Page): Promise<void> {
  await bootToTitle(page);
  await page.keyboard.press('Enter');
  await expect
    .poll(() => activeScenes(page), { timeout: 30_000 })
    .toContain('LevelSelect');
}

/**
 * Waits until a screen that has just appeared is ready to take a key press.
 *
 * A new screen ignores keys for its first half second (`MENU_SETTLE_MS`): a
 * second tap on the title must not start a level from the guide. The test
 * waits for the scene's own clock to pass that moment, so one press is still
 * one press.
 */
async function waitForKeys(page: Page, key: string): Promise<void> {
  await page.waitForFunction(
    ([sceneKey, settleMs]) => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const scene = game?.scene.getScene(sceneKey);
      return Boolean(scene) && game.scene.isActive(sceneKey) && scene.time.now - scene.time.startTime >= settleMs;
    },
    [key, MENU_SETTLE_MS] as const,
    { timeout: 30_000, polling: 'raf' },
  );
}

/** Waits until the game and its HUD are running. */
async function bootToLevel(page: Page): Promise<void> {
  await bootToLevelSelect(page);
  await waitForKeys(page, 'LevelSelect');
  await page.keyboard.press('Enter');
  await expect
    .poll(() => activeScenes(page), { timeout: 30_000 })
    .toContain('Game');
  await expect
    .poll(() => activeScenes(page), { timeout: 30_000 })
    .toContain('Hud');
}

/** The scenes that are running right now. */
function activeScenes(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    return (game?.scene.getScenes(true) ?? []).map((scene: any) => scene.scene.key as string);
  });
}

/**
 * Push a line into the advisor popup and wait for it to settle.
 *
 * The line is only on screen once the popup has typed it out and finished its
 * entrance animation, so the test waits for that instead of a fixed delay.
 *
 * The line is pushed at the highest priority. The game talks to the courier
 * on its own, and a more important line would cut in and take the bubble's
 * place, which would make the test's own assertions about the bubble
 * meaningless.
 */
async function showLine(page: Page, text: string): Promise<void> {
  await page.evaluate((line) => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const hud = game.scene.getScene('Hud');
    hud.advisor.push({ text: line, source: 'tape', priority: 3, mood: 'happy' });
  }, text);

  await page.waitForFunction(
    (line) => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const advisor = game.scene.getScene('Hud').advisor;
      return (
        advisor.isShowing &&
        advisor.isTyped &&
        advisor.root.alpha > 0.9 &&
        advisor.queue.active?.text === line
      );
    },
    text,
    { timeout: 60_000, polling: 'raf' },
  );
}

/**
 * Holds the popup's self-dismissal off for a while.
 *
 * On a slow machine the whole test takes longer than the popup's normal read
 * time, so the popup would leave by itself before the test's own click landed
 * and the two could not be told apart. Stretching the read time keeps the
 * self-dismissal out of the way; the test puts the timings back afterwards.
 */
function holdSelfDismiss(page: Page, ms: number): Promise<void> {
  return page.evaluate((hold) => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    game.scene.getScene('Hud').advisor.queue.setTimings({ minReadMs: hold });
  }, ms);
}

/** Puts the popup's normal read time back. */
function releaseSelfDismiss(page: Page): Promise<void> {
  return page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    game.scene.getScene('Hud').advisor.queue.setTimings({ minReadMs: 2600 });
  });
}

/** Click a point given in game (960x540) coordinates. */
async function clickGame(page: Page, x: number, y: number): Promise<void> {
  const box = await page.locator('#game canvas').boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;
  await page.mouse.click(box.x + (x / 960) * box.width, box.y + (y / 540) * box.height);
}

/**
 * The text of the line on screen right now, or '' when nothing is up.
 *
 * The game keeps talking to the courier on its own, so a line can be
 * replaced by another one the moment it leaves. A test that wants to know
 * whether *its* line was dismissed has to look at the text, not just at
 * whether a popup is up.
 */
function currentLine(page: Page): Promise<string> {
  return page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const hud = game.scene.getScene('Hud');
    // The HUD is gone when the level ends underneath the test. There is then
    // no line to read, and the test says so rather than falling over.
    return hud?.advisor?.queue.active?.text ?? '';
  });
}

/**
 * Waits for the game to draw a few more frames.
 *
 * This is how the test lets the game process a click. It is a count of
 * frames, not a count of milliseconds, so it works the same on a slow
 * machine as on a fast one.
 */
async function waitForFrames(page: Page, count: number): Promise<void> {
  await page.evaluate(async (n) => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const start = game.loop.frame;
    await new Promise<void>((resolve) => {
      const check = (): void => {
        if (game.loop.frame - start >= n) resolve();
        else requestAnimationFrame(check);
      };
      check();
    });
  }, count);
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

  // Keep the popup's own self-dismissal out of the way for the whole test, so
  // that any dismissal that happens can only be the click's doing.
  await holdSelfDismiss(page, 600_000);

  const line = 'Click me, courier.';
  await showLine(page, line);

  expect(await currentLine(page)).toBe(line);

  // A click far away from the popup must not dismiss it. The test watches the
  // text of the line, not just whether a popup is up: the game keeps talking
  // to the courier on its own, so a new line can take the bubble's place.
  await clickGame(page, 900, 100);
  await waitForFrames(page, 2);
  expect(await currentLine(page)).toBe(line);

  // A click in the middle of the bubble must dismiss it. The bubble is a
  // Graphics object and has no bounds of its own, so the popup works out
  // where it is.
  const bubble = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const hud = game.scene.getScene('Hud');
    const rect = hud.advisor.getBubbleRect();
    return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
  });
  await clickGame(page, bubble.x, bubble.y);

  // The line goes away. Another line may well take its place straight after —
  // the game has plenty to say — but it must not be this one.
  await expect.poll(() => currentLine(page), { timeout: 60_000 }).not.toBe(line);

  await releaseSelfDismiss(page);
});

test('the level select booth keeps "ON AIR" clear of the portrait', async ({ page }) => {
  await bootToLevelSelect(page);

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
