import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { bus } from '@/core/EventBus';
import { playMusic } from '@/core/sfx';
import { beatsPar, parFor } from '@/data/parTimes';
import { allLevels, finalLevelId, getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { save } from '@/systems/SaveManager';
import { session } from '@/systems/session';
import { Button } from '@/ui/Button';
import { addCrtOverlay } from '@/ui/crt';
import { MENU_SETTLE_MS, onKeyPress } from '@/ui/keyPress';
import { CONFIRM_KEY_EVENTS } from '@/ui/menuKeys';
import { formatTime } from '@/utils/time';
import type { RunResult } from '@/types';

/** End-of-level / game-over screen. */
export class ResultScene extends Phaser.Scene {
  private result!: RunResult;
  private countdownEvent?: Phaser.Time.TimerEvent;
  private exitEvent?: Phaser.Time.TimerEvent;
  private musicEvent?: Phaser.Time.TimerEvent;
  private leaving = false;
  private countdownValue = 9;
  private headingText?: Phaser.GameObjects.Text;
  private countdownText?: Phaser.GameObjects.Text;
  private creditsText?: Phaser.GameObjects.Text;
  private hintText?: Phaser.GameObjects.Text;

  constructor() {
    super(SCENES.RESULT);
  }

  create(data: RunResult): void {
    this.result = data;
    this.leaving = false;
    this.countdownValue = 9;
    this.resetTextRefs();
    const complete = data.outcome === 'complete';
    const level = getLevel(data.levelId);
    const next = nextLevel(data.levelId);
    const best = save.bestFor(data.levelId);

    const tint: Record<string, number> = { lcd: 0x0f380f, neon: 0x1b1033, glitch: 0x12061f };
    const bgColor = tint[level?.theme ?? ''] ?? 0x101826;
    this.cameras.main.setBackgroundColor(bgColor);
    this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, bgColor, 1)
      .setOrigin(0)
      .setDepth(DEPTH.background);
    addCrtOverlay(this);

    this.events.once('shutdown', () => this.clearTimers());

    if (complete) {
      this.createComplete(data, level?.name ?? data.levelId, next?.id, next?.name, best);
      this.musicEvent = this.time.delayedCall(1800, () => playMusic('music_menu'));
    } else {
      this.createGameOver(data);
    }
    this.cameras.main.fadeIn(220, 0, 0, 0);
  }

  private createComplete(
    data: RunResult,
    levelName: string,
    nextId: string | undefined,
    nextName: string | undefined,
    best: ReturnType<typeof save.bestFor>,
  ): void {
    // The ending belongs to the true last level of the guide, whatever it
    // happens to be called. No hard-coded id.
    const isFinale = data.levelId === finalLevelId() && !nextId;
    const headline = this.add
      .text(GAME.WIDTH / 2, 98, isFinale ? 'ALL CHANNELS RESTORED' : 'LEVEL COMPLETE', {
        fontFamily: GAME.PIXEL,
        fontSize: isFinale ? '28px' : '32px',
        color: isFinale ? '#ffd166' : '#19e3d0',
        stroke: '#0b1220',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    if (isFinale) {
      this.tweens.add({
        targets: headline,
        alpha: 0.7,
        scale: 1.04,
        duration: 900,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });

      this.add
        .text(
          GAME.WIDTH / 2,
          126,
          'The tower is back on air. Puku owes you a song.',
          { fontFamily: GAME.TERM, fontSize: '20px', color: '#9fb4cc' },
        )
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);

      let totalMs = 0;
      let counted = 0;
      for (const lv of allLevels()) {
        const t = save.bestFor(lv.id)?.timeMs;
        if (t !== undefined) {
          totalMs += t;
          counted += 1;
        }
      }
      if (counted > 0) {
        this.add
          .text(GAME.WIDTH / 2, 48, `Total of best times: ${formatTime(totalMs)}`, {
            fontFamily: GAME.TERM,
            fontSize: '22px',
            color: '#19e3d0',
          })
          .setOrigin(0.5)
          .setDepth(DEPTH.overlay);
      }
    }

    this.add
      .text(GAME.WIDTH / 2, 152, levelName, {
        fontFamily: GAME.TERM,
        fontSize: '26px',
        color: '#eaf3ff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const lines = [
      `Coins collected   ${data.coins}`,
      `Score             ${data.score}`,
      `Lives remaining   ${data.lives}`,
    ];

    this.add
      .text(GAME.WIDTH / 2, 184, lines.join('\n'), {
        fontFamily: GAME.TERM,
        fontSize: '22px',
        color: '#dbe7ff',
        align: 'center',
        lineSpacing: 2,
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.overlay);

    const par = parFor(data.levelId);
    const parBeaten = beatsPar(data.levelId, gameState.levelTimeMs);
    const parSuffix =
      par !== undefined ? `  ·  par ${formatTime(par).replace(/\.0$/, '')}${parBeaten ? ' ★' : ''}` : '';
    this.add
      .text(GAME.WIDTH / 2, 282, `Time   ${formatTime(gameState.levelTimeMs)}${parSuffix}`, {
        fontFamily: GAME.TERM,
        fontSize: '24px',
        color: parBeaten ? '#ffd166' : '#dbe7ff',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    if (best?.timeMs !== undefined) {
      this.add
        .text(GAME.WIDTH / 2, 308, `Best   ${formatTime(best.timeMs)}`, {
          fontFamily: GAME.TERM,
          fontSize: '24px',
          color: '#dbe7ff',
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);
    }

    if (best?.timeMs !== undefined && best.timeMs === gameState.levelTimeMs) {
      const newBest = this.add
        .text(GAME.WIDTH / 2, 340, 'NEW BEST!', {
          fontFamily: GAME.PIXEL,
          fontSize: '14px',
          color: '#ffd166',
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);
      this.tweens.add({
        targets: newBest,
        scale: 1.12,
        duration: 420,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    if (best) {
      this.add
        .text(
          GAME.WIDTH / 2,
          366,
          `best on this level   ${best.coins} coins  ·  ${best.score} pts`,
          {
            fontFamily: GAME.TERM,
            fontSize: '22px',
            color: '#9fb4cc',
          },
        )
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);
    }

    if (nextId && nextName) {
      new Button(this, GAME.WIDTH / 2, 408, `Next: ${nextName}`, {
        primary: true,
        onClick: () => this.startNext(nextId),
      });
      new Button(this, GAME.WIDTH / 2, 466, 'Retry this level', { onClick: () => this.retry() });
    } else {
      new Button(this, GAME.WIDTH / 2, 408, 'Back to level select', {
        primary: true,
        onClick: () => this.toSelect(),
      });
      new Button(this, GAME.WIDTH / 2, 466, 'Retry this level', { onClick: () => this.retry() });
    }

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 24,
        nextId
          ? 'ENTER / SPACE  next      R  retry      ESC  level select'
          : 'ENTER / SPACE / ESC  level select      R  retry',
        { fontFamily: GAME.TERM, fontSize: '20px', color: '#c9d6e8' },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    // The player is still pressing keys for the level they just finished:
    // the card has to be on screen for a moment before a press can act on it.
    onKeyPress(this, CONFIRM_KEY_EVENTS, () => {
      if (nextId) this.startNext(nextId);
      else this.toSelect();
    }, MENU_SETTLE_MS);
    onKeyPress(this, 'keydown-ESC', () => this.toSelect(), MENU_SETTLE_MS);
    onKeyPress(this, 'keydown-R', () => this.retry(), MENU_SETTLE_MS);
  }

  private createGameOver(data: RunResult): void {
    if (gameState.credits <= 0) {
      this.showFinalGameOver();
      return;
    }

    this.headingText = this.add
      .text(GAME.WIDTH / 2, 110, 'CONTINUE?', {
        fontFamily: GAME.PIXEL,
        fontSize: '32px',
        color: '#ff6b8b',
        stroke: '#0b1220',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.countdownText = this.add
      .text(GAME.WIDTH / 2, 240, String(this.countdownValue), {
        fontFamily: GAME.PIXEL,
        fontSize: '64px',
        color: '#ffffff',
        stroke: '#0b1220',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.creditsText = this.add
      .text(GAME.WIDTH / 2, 360, `CREDITS  ${gameState.credits}`, {
        fontFamily: GAME.TERM,
        fontSize: '24px',
        color: '#ffd166',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.hintText = this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT - 24, 'ENTER continue    ESC give up', {
        fontFamily: GAME.TERM,
        fontSize: '20px',
        color: '#c9d6e8',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.countdownEvent = this.time.addEvent({
      delay: 1000,
      repeat: 9,
      callback: () => this.onCountdownTick(),
    });

    // A continue credit must be a choice: SPACE still being mashed to jump
    // when the last life went must not spend one.
    onKeyPress(this, CONFIRM_KEY_EVENTS, () => this.tryContinue(data.levelId), MENU_SETTLE_MS);
    onKeyPress(this, 'keydown-R', () => this.tryContinue(data.levelId), MENU_SETTLE_MS);
    onKeyPress(this, 'keydown-ESC', () => this.giveUp(), MENU_SETTLE_MS);
  }

  private onCountdownTick(): void {
    if (this.leaving) return;

    this.countdownValue -= 1;
    if (this.countdownText) {
      this.countdownText.setText(String(Math.max(0, this.countdownValue)));
      this.countdownText.setScale(1.25);
      this.tweens.add({
        targets: this.countdownText,
        scale: 1,
        duration: 220,
        ease: 'Back.easeOut',
      });
    }

    if (this.countdownValue <= 0) {
      this.giveUp();
    }
  }

  private tryContinue(levelId: string): void {
    if (this.leaving) return;

    if (!gameState.useCredit()) {
      this.giveUp();
      return;
    }

    this.clearTimers();
    this.leaving = true;
    gameState.continueRun();
    gameState.startLevel(levelId);
    this.scene.start(SCENES.GAME, { levelId });
  }

  private giveUp(): void {
    if (this.leaving) return;
    this.clearCountdownOnly();
    this.showFinalGameOver();
  }

  private showFinalGameOver(): void {
    if (this.leaving) return;
    this.leaving = true;

    if (this.headingText) {
      this.headingText.setText('GAME OVER').setColor('#ff6b8b');
    } else {
      this.headingText = this.add
        .text(GAME.WIDTH / 2, 110, 'GAME OVER', {
          fontFamily: GAME.PIXEL,
          fontSize: '32px',
          color: '#ff6b8b',
          stroke: '#0b1220',
          strokeThickness: 4,
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);
    }

    this.countdownText?.setVisible(false);
    this.creditsText?.setVisible(false);
    this.hintText?.setVisible(false);

    this.exitEvent = this.time.delayedCall(1200, () => this.toSelect());
  }

  private resetTextRefs(): void {
    this.headingText = undefined;
    this.countdownText = undefined;
    this.creditsText = undefined;
    this.hintText = undefined;
  }

  private clearCountdownOnly(): void {
    this.countdownEvent?.remove(false);
    this.countdownEvent = undefined;
  }

  private clearTimers(): void {
    this.clearCountdownOnly();
    this.exitEvent?.remove(false);
    this.exitEvent = undefined;
    this.musicEvent?.remove(false);
    this.musicEvent = undefined;
    this.resetTextRefs();
  }

  private startNext(levelId: string): void {
    this.clearTimers();
    gameState.startLevel(levelId);
    this.scene.start(SCENES.GAME, { levelId });
  }

  private retry(): void {
    this.clearTimers();
    session.restartLevel();
    gameState.startRun(this.result.levelId);
    this.scene.start(SCENES.GAME, { levelId: this.result.levelId });
  }

  private toSelect(): void {
    this.clearTimers();
    bus.emit('toast', { text: '' });
    gameState.reset();
    // The guide reopens on the level that was just played. The id comes from
    // the result, not from `gameState`: the reset above wiped that one.
    this.scene.start(SCENES.LEVEL_SELECT, { levelId: this.result.levelId });
  }
}
