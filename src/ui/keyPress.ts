import type Phaser from 'phaser';

/**
 * Bind an action that must happen once per key press.
 *
 * A keyboard repeats a key that stays down, and Phaser forwards every repeat
 * as another `keydown-<KEY>` for any key it does not track as a `Key` object
 * — which is every key in this game. Without this guard one press of ENTER
 * opens the guide and its repeats start a level from it, one press of R on
 * the title arms the erase and its repeats wipe the save, and C or ESC held
 * for a moment flip the channel or the pause menu dozens of times.
 *
 * Only the press itself counts here. Holding an arrow to scroll a menu is a
 * different thing on purpose: that is `onKeys` in `menuKeys.ts`.
 */
export function onKeyPress(
  scene: Phaser.Scene,
  events: string | readonly string[],
  handler: (event: KeyboardEvent) => void,
): void {
  const keyboard = scene.input.keyboard;
  if (!keyboard) return;
  for (const event of typeof events === 'string' ? [events] : events) {
    keyboard.on(event, (native: KeyboardEvent) => {
      if (native.repeat) return;
      handler(native);
    });
  }
}
