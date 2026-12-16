import { describe, expect, it, vi } from 'vitest';
import type Phaser from 'phaser';
import { MENU_SETTLE_MS, isSettling, oncePerKeyEvent, onKeyPress } from '@/ui/keyPress';

/**
 * Regression: a key that stayed down repeated its action.
 *
 * Phaser forwards every auto-repeat of a key as another `keydown-<KEY>`, so
 * holding ENTER on the title opened the guide and then started a level from
 * it, and holding R on the title armed the erase and then wiped the save.
 * Only the press itself may run an action; repeats must be dropped.
 *
 * Second regression: a screen took a key press meant for the screen before
 * it. A second tap on the title started a level from the guide at once, and
 * SPACE still mashed for a jump spent a continue credit on the game-over
 * card. A screen that has just appeared ignores keys for `MENU_SETTLE_MS`.
 *
 * Third regression: one press ran its action twice when three key events
 * shared a frame (two keys rolled over). Phaser reads its whole queue again
 * for each new event and skips only the one it read last, so the first
 * press comes round a second time. The same event object is only acted on
 * once.
 */

/** A scene whose keyboard plugin records what it was asked to listen for. */
function fakeScene(): {
  scene: Phaser.Scene;
  fire: (event: string, native: { repeat: boolean; code?: string }) => void;
  bindings: string[];
} {
  const handlers = new Map<string, (native: unknown) => void>();
  const bindings: string[] = [];
  const scene = {
    input: {
      keyboard: {
        on: (event: string, handler: (native: unknown) => void) => {
          bindings.push(event);
          handlers.set(event, handler);
        },
      },
    },
    // The scene's clock, as the settle guard reads it: the scene "starts"
    // at 0 and every test moves `now` forward.
    time: { now: 0, startTime: 0 },
  } as unknown as Phaser.Scene;
  return {
    scene,
    bindings,
    fire: (event, native) => handlers.get(event)?.(native),
  };
}

describe('onKeyPress', () => {
  it('runs the action for the press itself', () => {
    const { scene, fire } = fakeScene();
    const handler = vi.fn();
    onKeyPress(scene, 'keydown-ENTER', handler);

    fire('keydown-ENTER', { repeat: false });

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('drops every auto-repeat of a key that stays down', () => {
    const { scene, fire } = fakeScene();
    const handler = vi.fn();
    onKeyPress(scene, 'keydown-R', handler);

    fire('keydown-R', { repeat: false });
    for (let i = 0; i < 25; i++) fire('keydown-R', { repeat: true });

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('binds every event of a group', () => {
    const { scene, fire, bindings } = fakeScene();
    const handler = vi.fn();
    onKeyPress(scene, ['keydown-ENTER', 'keydown-SPACE'], handler);

    expect(bindings).toEqual(['keydown-ENTER', 'keydown-SPACE']);
    fire('keydown-SPACE', { repeat: false });
    fire('keydown-SPACE', { repeat: true });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('hands the native event to the action', () => {
    const { scene, fire } = fakeScene();
    const seen: unknown[] = [];
    onKeyPress(scene, 'keydown', (native) => seen.push(native));

    fire('keydown', { repeat: false, code: 'Digit3' });
    fire('keydown', { repeat: true, code: 'Digit3' });

    expect(seen).toEqual([{ repeat: false, code: 'Digit3' }]);
  });

  it('does nothing when the scene has no keyboard', () => {
    const scene = { input: { keyboard: undefined } } as unknown as Phaser.Scene;
    expect(() => onKeyPress(scene, 'keydown-ENTER', () => undefined)).not.toThrow();
  });

  it('drops a press that arrives while the screen is still settling', () => {
    const { scene, fire } = fakeScene();
    const handler = vi.fn();
    onKeyPress(scene, 'keydown-SPACE', handler, MENU_SETTLE_MS);

    scene.time.now = MENU_SETTLE_MS - 1;
    fire('keydown-SPACE', { repeat: false });

    expect(handler).not.toHaveBeenCalled();
  });

  it('takes the first press once the screen has settled', () => {
    const { scene, fire } = fakeScene();
    const handler = vi.fn();
    onKeyPress(scene, 'keydown-SPACE', handler, MENU_SETTLE_MS);

    scene.time.now = MENU_SETTLE_MS;
    fire('keydown-SPACE', { repeat: false });

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('takes every press when no settle time was asked for', () => {
    const { scene, fire } = fakeScene();
    const handler = vi.fn();
    onKeyPress(scene, 'keydown-SPACE', handler);

    // The screen has only just appeared and still takes the press: that is
    // what the default is for (the game scene's own keys).
    fire('keydown-SPACE', { repeat: false });

    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('oncePerKeyEvent', () => {
  it('runs the action once for a key event that comes round twice', () => {
    const handler = vi.fn();
    const guarded = oncePerKeyEvent(handler);
    const native = { repeat: false, code: 'KeyC' } as KeyboardEvent;

    guarded(native);
    guarded(native);

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('runs the action for every new key event', () => {
    const handler = vi.fn();
    const guarded = oncePerKeyEvent(handler);

    guarded({ repeat: false, code: 'KeyC' } as KeyboardEvent);
    guarded({ repeat: false, code: 'KeyC' } as KeyboardEvent);

    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('keeps the two events that arrive together apart', () => {
    const seen: string[] = [];
    const guarded = oncePerKeyEvent((native: KeyboardEvent) => seen.push(native.code));
    const first = { repeat: false, code: 'Digit1' } as KeyboardEvent;
    const second = { repeat: false, code: 'Digit2' } as KeyboardEvent;

    guarded(first);
    guarded(second);
    guarded(first);
    guarded(second);

    expect(seen).toEqual(['Digit1', 'Digit2']);
  });
});

describe('onKeyPress with an event that comes round twice', () => {
  it('runs the action once', () => {
    const { scene, fire } = fakeScene();
    const handler = vi.fn();
    onKeyPress(scene, 'keydown-C', handler);
    const native = { repeat: false, code: 'KeyC' };

    fire('keydown-C', native);
    fire('keydown-C', native);

    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('isSettling', () => {
  it('is true from the moment the scene starts until the settle time has passed', () => {
    const { scene } = fakeScene();
    scene.time.startTime = 10_000;

    scene.time.now = 10_000;
    expect(isSettling(scene)).toBe(true);
    scene.time.now = 10_000 + MENU_SETTLE_MS - 1;
    expect(isSettling(scene)).toBe(true);
    scene.time.now = 10_000 + MENU_SETTLE_MS;
    expect(isSettling(scene)).toBe(false);
  });

  it('takes the settle time it is given', () => {
    const { scene } = fakeScene();
    scene.time.now = 120;

    expect(isSettling(scene, 100)).toBe(false);
    expect(isSettling(scene, 200)).toBe(true);
  });
});
