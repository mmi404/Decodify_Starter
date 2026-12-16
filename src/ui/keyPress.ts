import type Phaser from 'phaser';

/**
 * How long a screen that has just appeared ignores keys.
 *
 * The player is still pressing keys for the screen they came from: a second
 * tap on the title, SPACE still mashed for a jump when the game-over card
 * comes up, a second ESC after pausing. Without this pause the new screen
 * takes those presses at once — the guide starts a level before the player
 * has seen it, the game-over card spends a continue credit, the result card
 * is skipped and the pause menu closes again.
 */
export const MENU_SETTLE_MS = 500;

/** True while the scene has been up for less than `settleMs`. */
export function isSettling(scene: Phaser.Scene, settleMs = MENU_SETTLE_MS): boolean {
  return scene.time.now - scene.time.startTime < settleMs;
}

/**
 * Wrap a key handler so that one key event runs it once.
 *
 * Phaser keeps every key event until the end of the frame and reads the whole
 * queue again each time a new one arrives, skipping only the event it read
 * last. Once three or more events share a frame — two keys rolled over, a tap
 * while another key is repeating, a slow frame — the earlier ones are fired
 * a second time: one press of C flips the lane twice, one press of X spends
 * two rewinds, one press of ESC opens the pause menu twice. The event that
 * comes round again is the very same object, which is what tells them apart.
 */
export function oncePerKeyEvent(
  handler: (native: KeyboardEvent) => void,
): (native: KeyboardEvent) => void {
  const seen = new WeakSet<KeyboardEvent>();
  return (native) => {
    if (seen.has(native)) return;
    seen.add(native);
    handler(native);
  };
}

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
 *
 * Pass `settleMs` on a screen that must not take a press meant for the screen
 * before it (see `MENU_SETTLE_MS`).
 */
export function onKeyPress(
  scene: Phaser.Scene,
  events: string | readonly string[],
  handler: (event: KeyboardEvent) => void,
  settleMs = 0,
): void {
  const keyboard = scene.input.keyboard;
  if (!keyboard) return;
  for (const event of typeof events === 'string' ? [events] : events) {
    keyboard.on(
      event,
      oncePerKeyEvent((native) => {
        if (native.repeat) return;
        if (settleMs > 0 && isSettling(scene, settleMs)) return;
        handler(native);
      }),
    );
  }
}
