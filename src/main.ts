import Phaser from 'phaser';
// Side-effect import: registers every entity type used by level JSON.
import '@/content';

import { GAME } from '@/config/game';
import { TUNING } from '@/config/physics';
import { BootScene, PreloadScene, TitleScene } from '@/scenes/BootScene';
import { GameScene } from '@/scenes/GameScene';
import { HudScene } from '@/scenes/HudScene';
import { LevelSelectScene } from '@/scenes/LevelSelectScene';
import { MilestonesScene } from '@/scenes/MilestonesScene';
import { PauseScene } from '@/scenes/PauseScene';
import { ResultScene } from '@/scenes/ResultScene';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME.WIDTH,
  height: GAME.HEIGHT,
  backgroundColor: '#0d1117',
  // Smooth scaling: the 960x540 canvas is stretched to the window, and nearest-
  // neighbour scaling made text and shapes look jagged at non-integer sizes.
  pixelArt: false,
  antialias: true,
  roundPixels: true,
  // Phaser prevents the browser default for these keys, so the page does not
  // scroll while playing. It has to happen here and not in a listener of our
  // own: Phaser ignores key events that were already default-prevented, so
  // swallowing them first would leave the menus without any key input.
  input: {
    keyboard: {
      capture: [
        Phaser.Input.Keyboard.KeyCodes.LEFT,
        Phaser.Input.Keyboard.KeyCodes.RIGHT,
        Phaser.Input.Keyboard.KeyCodes.UP,
        Phaser.Input.Keyboard.KeyCodes.DOWN,
        Phaser.Input.Keyboard.KeyCodes.SPACE,
        Phaser.Input.Keyboard.KeyCodes.A,
        Phaser.Input.Keyboard.KeyCodes.D,
        Phaser.Input.Keyboard.KeyCodes.S,
        Phaser.Input.Keyboard.KeyCodes.W,
        Phaser.Input.Keyboard.KeyCodes.Z,
      ],
    },
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: TUNING.gravity },
      // Flip this to true to see every collision body. Very useful.
      debug: false,
    },
  },
  scene: [
    BootScene,
    PreloadScene,
    TitleScene,
    LevelSelectScene,
    MilestonesScene,
    GameScene,
    HudScene,
    PauseScene,
    ResultScene,
  ],
};

const game = new Phaser.Game(config);

declare global {
  interface Window {
    /** Exposed for Playwright and for poking at the game in devtools. */
    __DECODIFY__?: Phaser.Game;
  }
}

window.__DECODIFY__ = game;

/**
 * The canvas is 960x540 and the browser stretches it to fit the window.
 * Smooth stretching blurs it, so when the stretch is a whole number of device
 * pixels (2x at 1920x1080 full screen, 3x at 4K) draw sharp pixels instead.
 * Other sizes keep smooth scaling so uneven pixel sizes never show.
 */
function applyCrispScaling(): void {
  const canvas = game.canvas;
  if (!canvas) return;
  const factor = (canvas.getBoundingClientRect().width * (window.devicePixelRatio || 1)) / GAME.WIDTH;
  const whole = Math.round(factor);
  canvas.style.imageRendering = whole >= 2 && Math.abs(factor - whole) < 0.04 ? 'pixelated' : 'auto';
}
game.events.once('ready', applyCrispScaling);
game.scale.on('resize', applyCrispScaling);
window.addEventListener('resize', () => window.setTimeout(applyCrispScaling, 60));

export default game;
