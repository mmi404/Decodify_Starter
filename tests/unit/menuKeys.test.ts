import { describe, expect, it, vi } from 'vitest';
import type Phaser from 'phaser';
import {
  CONFIRM_KEY_EVENTS,
  DOWN_KEY_EVENTS,
  LEFT_KEY_EVENTS,
  RIGHT_KEY_EVENTS,
  UP_KEY_EVENTS,
  onKeys,
} from '@/ui/menuKeys';

/**
 * Regression: the arrow keys, WASD and Space never reached the menus.
 *
 * A window-level listener swallowed the key press with `preventDefault()`
 * before Phaser saw it, and Phaser drops any key event whose default was
 * already prevented. The menus therefore listened for events that never
 * arrived.
 *
 * Two things have to hold for a menu to receive a key press:
 *
 *  1. The key must not be default-prevented before Phaser sees it. That is
 *     covered by `tests/unit/inputManager.test.ts`.
 *  2. The menu must listen for the Phaser event name of that key.
 *
 * These tests cover the second half.
 */

describe('the shared menu key bindings', () => {
  it('binds both the arrow keys and WASD to every direction', () => {
    expect([...LEFT_KEY_EVENTS]).toEqual(['keydown-LEFT', 'keydown-A']);
    expect([...RIGHT_KEY_EVENTS]).toEqual(['keydown-RIGHT', 'keydown-D']);
    expect([...UP_KEY_EVENTS]).toEqual(['keydown-UP', 'keydown-W']);
    expect([...DOWN_KEY_EVENTS]).toEqual(['keydown-DOWN', 'keydown-S']);
  });

  it('lets Enter and Space confirm', () => {
    expect([...CONFIRM_KEY_EVENTS]).toEqual(['keydown-ENTER', 'keydown-SPACE']);
  });

  it('never binds a key that Phaser does not fire for', () => {
    // Phaser fires `keydown-LEFT` for the arrow key, not `keydown-ARROWLEFT`.
    for (const group of [
      LEFT_KEY_EVENTS,
      RIGHT_KEY_EVENTS,
      UP_KEY_EVENTS,
      DOWN_KEY_EVENTS,
      CONFIRM_KEY_EVENTS,
    ]) {
      for (const event of group) {
        expect(event, event).toMatch(/^keydown-[A-Z0-9]+$/);
        expect(event, event).not.toMatch(/ARROW/);
      }
    }
  });

  it('does not double-bind the same key in one group', () => {
    for (const group of [
      LEFT_KEY_EVENTS,
      RIGHT_KEY_EVENTS,
      UP_KEY_EVENTS,
      DOWN_KEY_EVENTS,
      CONFIRM_KEY_EVENTS,
    ]) {
      expect(new Set(group).size, group.join(' ')).toBe(group.length);
    }
  });

  it('does not bind one key to two different intents', () => {
    const all = [
      ...LEFT_KEY_EVENTS,
      ...RIGHT_KEY_EVENTS,
      ...UP_KEY_EVENTS,
      ...DOWN_KEY_EVENTS,
      ...CONFIRM_KEY_EVENTS,
    ];
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('onKeys', () => {
  /** The DOM code of each Phaser key event, as the browser sends it. */
  const CODES: Record<string, string> = {
    'keydown-LEFT': 'ArrowLeft',
    'keydown-RIGHT': 'ArrowRight',
    'keydown-UP': 'ArrowUp',
    'keydown-DOWN': 'ArrowDown',
    'keydown-A': 'KeyA',
    'keydown-D': 'KeyD',
    'keydown-W': 'KeyW',
    'keydown-S': 'KeyS',
  };

  /** A scene whose keyboard plugin records what it was asked to listen for. */
  function fakeScene(): {
    scene: Phaser.Scene;
    /** Call a bound handler with a key event; `asIs` passes the event itself. */
    fire: (event: string, native?: Partial<KeyboardEvent>, asIs?: boolean) => void;
    bindings: string[];
  } {
    const handlers = new Map<string, (native: KeyboardEvent) => void>();
    const bindings: string[] = [];
    const scene = {
      input: {
        keyboard: {
          on: (event: string, handler: (native: KeyboardEvent) => void) => {
            bindings.push(event);
            handlers.set(event, handler);
          },
        },
      },
      time: { now: 0, startTime: 0 },
    } as unknown as Phaser.Scene;
    return {
      scene,
      bindings,
      fire: (event, native = {}, asIs = false) =>
        handlers.get(event)?.(
          asIs ? (native as KeyboardEvent) : ({ code: CODES[event] ?? event, repeat: false, ...native } as KeyboardEvent),
        ),
    };
  }

  it('binds every key of the group to the action', () => {
    const { scene, fire, bindings } = fakeScene();
    const handler = vi.fn();
    onKeys(scene, RIGHT_KEY_EVENTS, handler);

    expect(bindings).toEqual(['keydown-RIGHT', 'keydown-D']);
    fire('keydown-RIGHT');
    fire('keydown-D');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('keeps taking a held key, repeats included', () => {
    // Holding an arrow keeps walking through a menu: the guide must not stop
    // moving after the first press.
    const { scene, fire } = fakeScene();
    const handler = vi.fn();
    onKeys(scene, DOWN_KEY_EVENTS, handler);

    fire('keydown-DOWN');
    for (let i = 0; i < 20; i++) fire('keydown-DOWN', { repeat: true });

    expect(handler).toHaveBeenCalledTimes(21);
  });

  it('ignores a key that is still held from the screen before', () => {
    const { scene, fire } = fakeScene();
    const handler = vi.fn();
    onKeys(scene, RIGHT_KEY_EVENTS, handler);

    // The courier was running right when the guide opened: the key is still
    // down and the keyboard keeps repeating it.
    for (let i = 0; i < 40; i++) fire('keydown-RIGHT', { repeat: true });
    expect(handler).not.toHaveBeenCalled();

    // Let go and press it again: that is a choice made on this screen.
    fire('keydown-RIGHT');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('keeps the two keys of a group apart', () => {
    // Holding D must not make the repeats of the arrow key count.
    const { scene, fire } = fakeScene();
    const handler = vi.fn();
    onKeys(scene, RIGHT_KEY_EVENTS, handler);

    fire('keydown-D');
    fire('keydown-RIGHT', { repeat: true });
    fire('keydown-D', { repeat: true });

    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('counts a key event that comes round twice once', () => {
    // Three key events in one frame: Phaser reads the first one again. The
    // event that comes round is the very same object, so it is passed as is.
    const { scene, fire } = fakeScene();
    const handler = vi.fn();
    onKeys(scene, RIGHT_KEY_EVENTS, handler);
    const native = { repeat: false, code: 'ArrowRight' } as KeyboardEvent;

    fire('keydown-RIGHT', native, true);
    fire('keydown-RIGHT', native, true);

    expect(handler).toHaveBeenCalledTimes(1);
  });
});
