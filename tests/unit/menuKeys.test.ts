import { describe, expect, it } from 'vitest';
import {
  CONFIRM_KEY_EVENTS,
  DOWN_KEY_EVENTS,
  LEFT_KEY_EVENTS,
  RIGHT_KEY_EVENTS,
  UP_KEY_EVENTS,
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
