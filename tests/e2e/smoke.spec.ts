import { expect, test, type Page } from '@playwright/test';
import { MENU_SETTLE_MS } from '../../src/ui/keyPress';

/**
 * End-to-end smoke tests.
 *
 * They prove the built game boots, reaches a level, survives input, completes
 * a level, unlocks the next one, and starts it — all without a runtime error.
 *
 *   npx playwright install chromium
 *   npm run test:e2e
 */

/**
 * The optional AI track asks a local gateway for radio lines. When no
 * gateway is running the request fails, the browser logs the failed resource
 * load, and the game falls back to its authored tape lines — which is the
 * shipped, supported behaviour. That one failure is not a game error, so it
 * is not counted here; every other console error still fails the test.
 */
function isOptionalAiFailure(message: { text(): string; location(): { url: string } }): boolean {
  return message.location().url.includes('/llm/');
}

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    if (isOptionalAiFailure(message)) return;
    errors.push(`console: ${message.text()}`);
  });
  return errors;
}

async function activeScenes(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    return (game?.scene.getScenes(true) ?? []).map((scene: any) => scene.scene.key as string);
  });
}

async function bootToTitle(page: Page): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => {
    const game = (window as { __DECODIFY__?: { isBooted?: boolean } }).__DECODIFY__;
    return Boolean(game?.isBooted);
  });
  await expect.poll(() => activeScenes(page), { timeout: 30_000 }).toContain('Title');
}

/**
 * Waits until a screen that has just appeared is ready to take a key press.
 *
 * A new screen ignores keys for its first half second (`MENU_SETTLE_MS`): a
 * second tap on the title must not start a level from the guide, and SPACE
 * still mashed for a jump must not skip the result card. The test waits for
 * the scene's own clock to pass that moment, so one press is still one press.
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

async function bootToLevel(page: Page): Promise<void> {
  await bootToTitle(page);

  await page.keyboard.press('Enter');
  await expect.poll(() => activeScenes(page), { timeout: 30_000 }).toContain('LevelSelect');
  await waitForKeys(page, 'LevelSelect');

  await page.keyboard.press('Enter');
  await expect.poll(() => activeScenes(page), { timeout: 30_000 }).toContain('Game');
  expect(await activeScenes(page)).toContain('Hud');
}

test('boots, starts 1-1, and survives movement input', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToLevel(page);

  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(350);
  await page.keyboard.press('Space');
  await page.waitForTimeout(350);
  await page.keyboard.up('ArrowRight');

  expect(errors, errors.join('\n')).toEqual([]);
});

test('completing 1-1 unlocks 1-2 and Enter starts the next level', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToLevel(page);

  // Move the player onto the goal instead of playing the whole level. This
  // tests the completion -> save -> next-level path without a long input
  // sequence that would be brittle.
  await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Game');
    scene.player.body.reset(scene.level.goal.x, scene.level.goal.y - 30);
  });

  await page.waitForFunction(
    () => (window as { __DECODIFY__?: any }).__DECODIFY__.scene.isActive('Result'),
    null,
    { timeout: 8000 },
  );

  const result = await page.evaluate(() => {
    const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
    const scene = game.scene.getScene('Result');
    const save = JSON.parse(localStorage.getItem('decodify.save.v1') ?? 'null');
    return {
      outcome: scene?.result?.outcome ?? null,
      unlocked: save?.unlocked ?? [],
      best: save?.best ?? {},
    };
  });

  expect(result.outcome).toBe('complete');
  expect(result.unlocked).toContain('1-2');
  expect(result.best['1-1']).toBeTruthy();

  await waitForKeys(page, 'Result');
  await page.keyboard.press('Enter');
  await page.waitForFunction(
    () => {
      const game = (window as { __DECODIFY__?: any }).__DECODIFY__;
      const scene = game.scene.getScene('Game');
      return game.scene.isActive('Game') && scene?.levelDef?.id === '1-2';
    },
    null,
    { timeout: 8000 },
  );

  expect(await activeScenes(page)).toContain('Hud');
  expect(errors, errors.join('\n')).toEqual([]);
});
