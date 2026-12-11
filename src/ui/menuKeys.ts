import type Phaser from 'phaser';

/**
 * The key bindings every menu shares.
 *
 * The arrow keys are the primary way to move around, but WASD is what most
 * players reach for first, so the menus take both. Space confirms, like it
 * does in the game.
 */

/** Phaser key events for "move left": the arrow key and `A`. */
export const LEFT_KEY_EVENTS = ['keydown-LEFT', 'keydown-A'] as const;
/** Phaser key events for "move right": the arrow key and `D`. */
export const RIGHT_KEY_EVENTS = ['keydown-RIGHT', 'keydown-D'] as const;
/** Phaser key events for "move up": the arrow key and `W`. */
export const UP_KEY_EVENTS = ['keydown-UP', 'keydown-W'] as const;
/** Phaser key events for "move down": the arrow key and `S`. */
export const DOWN_KEY_EVENTS = ['keydown-DOWN', 'keydown-S'] as const;
/** Phaser key events for "confirm": Enter and Space. */
export const CONFIRM_KEY_EVENTS = ['keydown-ENTER', 'keydown-SPACE'] as const;

/**
 * Bind one handler to every key of a group.
 *
 * Phaser only ever fires `keydown-LEFT` for the arrow key, so a menu that
 * wants `A` to move left has to ask for it separately.
 */
export function onKeys(
  scene: Phaser.Scene,
  events: readonly string[],
  handler: () => void,
): void {
  const keyboard = scene.input.keyboard;
  if (!keyboard) return;
  for (const event of events) keyboard.on(event, handler);
}
