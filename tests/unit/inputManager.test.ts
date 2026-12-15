import { describe, expect, it, vi } from 'vitest';

/**
 * A stand-in for `window` that records the listeners the InputManager adds.
 *
 * The module registers its listeners when it is first imported, so the fake
 * window has to be in place before that happens.
 */
interface FakeWindow {
  listeners: Map<string, Set<(event: unknown) => void>>;
  addEventListener: (type: string, handler: (event: unknown) => void) => void;
  removeEventListener: (type: string, handler: (event: unknown) => void) => void;
}

function installFakeWindow(): FakeWindow {
  const listeners = new Map<string, Set<(event: unknown) => void>>();
  const fake: FakeWindow = {
    listeners,
    addEventListener: (type, handler) => {
      const set = listeners.get(type) ?? new Set();
      set.add(handler);
      listeners.set(type, set);
    },
    removeEventListener: (type, handler) => {
      listeners.get(type)?.delete(handler);
    },
  };
  vi.stubGlobal('window', fake);
  return fake;
}

/** A KeyboardEvent-like object that records whether the default was blocked. */
function fakeKeyEvent(code: string): KeyboardEvent & { defaultPrevented: boolean } {
  return {
    code,
    repeat: false,
    defaultPrevented: false,
    preventDefault(this: { defaultPrevented: boolean }) {
      this.defaultPrevented = true;
    },
  } as unknown as KeyboardEvent & { defaultPrevented: boolean };
}

/** Fire every listener the InputManager registered for `type`. */
function dispatch(fakeWindow: FakeWindow, type: string, event: unknown): void {
  for (const handler of fakeWindow.listeners.get(type) ?? []) handler(event);
}

describe('the InputManager key listener', () => {
  it('never calls preventDefault on a key press', async () => {
    const fakeWindow = installFakeWindow();
    vi.resetModules();
    await import('@/systems/InputManager');

    // Every key that moves or jumps the player, plus a key we do not care
    // about at all.
    for (const code of [
      'ArrowLeft',
      'ArrowRight',
      'ArrowUp',
      'ArrowDown',
      'KeyA',
      'KeyD',
      'KeyW',
      'KeyS',
      'Space',
      'KeyZ',
      'Escape',
      'Enter',
    ]) {
      const event = fakeKeyEvent(code);
      dispatch(fakeWindow, 'keydown', event);
      expect(event.defaultPrevented, `${code} must not be default-prevented`).toBe(false);
    }

    vi.unstubAllGlobals();
  });

  it('does not block the key press before Phaser can see it', async () => {
    const fakeWindow = installFakeWindow();
    vi.resetModules();
    await import('@/systems/InputManager');

    // Phaser drops any key event whose default was already prevented, so the
    // menus would never hear a key press. The event must reach Phaser
    // untouched.
    const event = fakeKeyEvent('ArrowDown');
    dispatch(fakeWindow, 'keydown', event);

    expect(event.defaultPrevented).toBe(false);
    expect(event.defaultPrevented).toBe(false);

    vi.unstubAllGlobals();
  });

  it('still records the movement intents', async () => {
    const fakeWindow = installFakeWindow();
    vi.resetModules();
    const { input } = await import('@/systems/InputManager');

    expect(input.left).toBe(false);
    expect(input.right).toBe(false);
    expect(input.down).toBe(false);

    dispatch(fakeWindow, 'keydown', fakeKeyEvent('ArrowRight'));
    expect(input.right).toBe(true);

    dispatch(fakeWindow, 'keydown', fakeKeyEvent('KeyA'));
    expect(input.left).toBe(true);

    dispatch(fakeWindow, 'keydown', fakeKeyEvent('KeyS'));
    expect(input.down).toBe(true);

    dispatch(fakeWindow, 'keyup', fakeKeyEvent('ArrowRight'));
    dispatch(fakeWindow, 'keyup', fakeKeyEvent('KeyA'));
    dispatch(fakeWindow, 'keyup', fakeKeyEvent('KeyS'));
    expect(input.right).toBe(false);
    expect(input.left).toBe(false);
    expect(input.down).toBe(false);

    vi.unstubAllGlobals();
  });

  it('queues exactly one jump per press', async () => {
    const fakeWindow = installFakeWindow();
    vi.resetModules();
    const { input } = await import('@/systems/InputManager');

    dispatch(fakeWindow, 'keydown', fakeKeyEvent('Space'));
    expect(input.consumeJump()).toBe(true);
    expect(input.consumeJump()).toBe(false);

    vi.unstubAllGlobals();
  });

  it('drops a queued jump when the game comes back from pause', async () => {
    // The key listener is on the window, so a jump key pressed while the game
    // is paused (SPACE resumes) is still queued. Resuming clears it, or the
    // courier jumps on the first frame of play.
    const fakeWindow = installFakeWindow();
    vi.resetModules();
    const { input } = await import('@/systems/InputManager');

    dispatch(fakeWindow, 'keydown', fakeKeyEvent('Space'));
    input.clearTransient();
    expect(input.consumeJump()).toBe(false);

    vi.unstubAllGlobals();
  });
});
