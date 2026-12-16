import { describe, expect, it, vi } from 'vitest';
import type Phaser from 'phaser';
import { onKeyPress } from '@/ui/keyPress';

/**
 * Regression: a key that stayed down repeated its action.
 *
 * Phaser forwards every auto-repeat of a key as another `keydown-<KEY>`, so
 * holding ENTER on the title opened the guide and then started a level from
 * it, and holding R on the title armed the erase and then wiped the save.
 * Only the press itself may run an action; repeats must be dropped.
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
});
