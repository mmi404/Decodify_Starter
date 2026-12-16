import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { Button } from '@/ui/Button';
import { MENU_SETTLE_MS, onKeyPress } from '@/ui/keyPress';
import { input } from '@/systems/InputManager';
import { session } from '@/systems/session';

/** Pause overlay. Runs above the frozen game scene. */
export class PauseScene extends Phaser.Scene {
  private levelId = '1-1';

  constructor() {
    super(SCENES.PAUSE);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? '1-1';
    input.clearTransient();

    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x05080d, 0.72)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay - 1);

    this.add
      .text(GAME.WIDTH / 2, 132, 'PAUSED', {
        fontFamily: GAME.PIXEL,
        fontSize: '34px',
        color: '#ffffff',
        stroke: '#0b1220',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    // Buttons sit above the dimming overlay (they were drawn under it).
    new Button(this, GAME.WIDTH / 2, 232, 'Resume', {
      primary: true,
      onClick: () => this.resume(),
    }).setDepth(DEPTH.overlay);
    new Button(this, GAME.WIDTH / 2, 292, 'Restart level', { onClick: () => this.restart() }).setDepth(DEPTH.overlay);
    new Button(this, GAME.WIDTH / 2, 352, 'Quit to level select', { onClick: () => this.quit() }).setDepth(
      DEPTH.overlay,
    );

    this.add
      .text(GAME.WIDTH / 2, 424, 'ESC / P / SPACE  resume      R  restart      Q  quit', {
        fontFamily: GAME.TERM,
        fontSize: '20px',
        color: '#c9d6e8',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    // Full controls reference, between the title and the first button (the level hint banner covers the bottom).
    const controls = this.add
      .text(
        GAME.WIDTH / 2,
        182,
        'A/D move   SPACE jump   C flip lane   M mute   F Signal FM   V voice   ESC/P resume',
        {
          fontFamily: GAME.TERM,
          fontSize: '17px',
          color: '#b9c9dd',
        },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);
    if (controls.width > GAME.WIDTH - 40) controls.setScale((GAME.WIDTH - 40) / controls.width);

    // The menu has only just opened: the ESC that paused the game (pressed
    // twice) or a SPACE still mashed for a jump must not close it again.
    onKeyPress(this, ['keydown-ESC', 'keydown-P', 'keydown-SPACE'], () => this.resume(), MENU_SETTLE_MS);
    onKeyPress(this, 'keydown-R', () => this.restart(), MENU_SETTLE_MS);
    onKeyPress(this, 'keydown-Q', () => this.quit(), MENU_SETTLE_MS);
  }

  private resume(): void {
    this.scene.resume(SCENES.GAME);
    this.scene.stop();
    // A jump key pressed while the game was paused (SPACE resumes, and the
    // touch jump button is still live under the overlay) must not fire the
    // moment play starts again.
    input.clearTransient();
  }

  private restart(): void {
    session.restartLevel();
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    manager.start(SCENES.GAME, { levelId: this.levelId });
  }

  private quit(): void {
    const manager = this.scene.manager;
    manager.stop(SCENES.PAUSE);
    manager.stop(SCENES.HUD);
    manager.stop(SCENES.GAME);
    // The guide reopens on the level that was being played.
    manager.start(SCENES.LEVEL_SELECT, { levelId: this.levelId });
  }
}
