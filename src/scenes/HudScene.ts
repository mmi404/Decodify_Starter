import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { CHANNELS, resolveTheme } from '@/config/theme';
import { bus } from '@/core/EventBus';
import { isMuted } from '@/core/sfx';
import { TEX } from '@/core/textures';
import { getLevel } from '@/levels/worlds';
import { channel } from '@/systems/channel';
import { canSpell, normalizeWord, slotStates } from '@/systems/cipher';
import { gameState } from '@/systems/GameState';
import { session } from '@/systems/session';
import { TouchControls } from '@/ui/TouchControls';
import { parFor } from '@/data/parTimes';
import { formatTime } from '@/utils/time';
import type { Band, ThemeName } from '@/types';

const BAND_CSS: Record<Band, string> = { A: '#ff3d8b', B: '#19e3d0' };

/**
 * Heads-up display, running as a parallel scene above the game.
 *
 * It listens to the event bus rather than reaching into GameScene. That keeps
 * the HUD replaceable: delete this file and the game still runs.
 *
 * Signal Lost layout:
 *   top bar   coins · score | channel + level name | mute · hearts · pause
 *   row 2     next gate word with collected letters lit | active band
 *   bottom    Signal FM radio ticker (AI or tape lines) and hint toasts
 */
export class HudScene extends Phaser.Scene {
  private coinsText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private timeText!: Phaser.GameObjects.Text;
  private lastTenths = -1;
  private livesText!: Phaser.GameObjects.Text;
  private muteText!: Phaser.GameObjects.Text;
  private toast!: Phaser.GameObjects.Text;
  private wordLabel?: Phaser.GameObjects.Text;
  private wordSlots: Phaser.GameObjects.Text[] = [];
  private bandText?: Phaser.GameObjects.Text;
  private radio!: Phaser.GameObjects.Container;
  private radioText!: Phaser.GameObjects.Text;
  private radioBadge!: Phaser.GameObjects.Text;
  private radioHide?: Phaser.Time.TimerEvent;
  private touch?: TouchControls;
  private unsubscribers: Array<() => void> = [];
  private levelId = '';
  private parMs: number | undefined;
  private parLabel = '';
  private lastOverPar: boolean | undefined;
  /** Gate words in this level, in map order, and how many are open. */
  private words: string[] = [];
  private wordIndex = 0;
  private lastMuted = false;

  constructor() {
    super(SCENES.HUD);
  }

  create(data: { levelId?: string }): void {
    this.levelId = data.levelId ?? gameState.currentLevelId;
    const level = getLevel(this.levelId);
    const themeName = (level?.theme ?? 'meadow') as ThemeName;
    const ch = CHANNELS[themeName] ?? CHANNELS.meadow;
    const theme = resolveTheme(themeName);

    // Collect gate words (left to right) and whether the level uses bands.
    const objects = level?.objects ?? [];
    this.words = objects
      .filter((o) => o.type === 'gate.cipher')
      .sort((a, b) => a.x - b.x)
      .map((o) => normalizeWord(o.word))
      .filter((w): w is string => w !== null);
    this.wordIndex = 0;
    // Respawning from a checkpoint: gates already spellable start open.
    while (this.words[this.wordIndex] && canSpell(session.glyphs, this.words[this.wordIndex])) {
      this.wordIndex += 1;
    }
    this.wordSlots = [];
    this.wordLabel = undefined;
    this.bandText = undefined;
    const usesBands = objects.some((o) => o.type === 'block.band');

    /* ---------------------------------------------------------- top bar */
    this.add
      .rectangle(0, 0, GAME.WIDTH, 54, 0x0b0716, 0.62)
      .setOrigin(0)
      .setDepth(DEPTH.hud - 1);
    this.add
      .rectangle(0, 54, GAME.WIDTH, 2, theme.tile ? ch.accent : 0xffffff, theme.tile ? 0.8 : 0.15)
      .setOrigin(0)
      .setDepth(DEPTH.hud - 1);

    this.add.image(30, 27, TEX.coin).setDepth(DEPTH.hud);
    this.coinsText = this.add
      .text(48, 28, '', { fontFamily: GAME.PIXEL, fontSize: '14px', color: '#ffe9a8' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);
    this.scoreText = this.add
      .text(112, 28, '', { fontFamily: GAME.TERM, fontSize: '22px', color: '#dbe7ff' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);
    this.parMs = parFor(this.levelId);
    this.parLabel = this.parMs === undefined ? '' : formatTime(this.parMs).replace(/\.\d$/, '');
    this.timeText = this.add
      .text(250, 28, '', {
        fontFamily: GAME.TERM,
        fontSize: this.parMs === undefined ? '22px' : '20px',
        color: '#9fe8ff',
      })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);
    this.lastTenths = -1;
    this.lastOverPar = undefined;

    this.add
      .text(GAME.WIDTH / 2, 8, `${ch.number} · ${ch.name}`, {
        fontFamily: GAME.TERM,
        fontSize: '18px',
        color: ch.accentCss,
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud);
    this.add
      .text(GAME.WIDTH / 2, 30, (level?.name ?? '').toUpperCase(), {
        fontFamily: GAME.PIXEL,
        fontSize: '12px',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.hud)
      .setShadow(0, 2, '#00000088', 3);

    this.muteText = this.add
      .text(GAME.WIDTH - 150, 28, '', { fontFamily: GAME.TERM, fontSize: '18px', color: '#9a8fb8' })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);
    this.livesText = this.add
      .text(GAME.WIDTH - 62, 27, '', { fontFamily: GAME.FONT, fontSize: '20px', color: '#ff8ba5' })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);
    this.add
      .text(GAME.WIDTH - 24, 27, '❚❚', { fontFamily: GAME.MONO, fontSize: '16px', color: '#ffffff' })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.pauseGame());

    /* ------------------------------------------------------------ row 2 */
    if (this.words.length > 0) {
      this.wordLabel = this.add
        .text(16, 74, 'DECODE', { fontFamily: GAME.TERM, fontSize: '18px', color: '#9a8fb8' })
        .setOrigin(0, 0.5)
        .setDepth(DEPTH.hud);
      this.buildWordSlots();
    }
    if (usesBands) {
      this.bandText = this.add
        .text(GAME.WIDTH - 16, 74, '', {
          fontFamily: GAME.PIXEL,
          fontSize: '10px',
          color: '#ffffff',
          backgroundColor: '#0b0716cc',
          padding: { x: 8, y: 5 },
        })
        .setOrigin(1, 0.5)
        .setDepth(DEPTH.hud);
      this.refreshBand(channel.band, channel.jammed);
    }

    /* ----------------------------------------------------- radio ticker */
    const radioBg = this.add.rectangle(0, 0, GAME.WIDTH - 32, 34, 0x0b0716, 0.82).setOrigin(0, 0.5);
    radioBg.setStrokeStyle(1, 0xffc857, 0.5);
    const radioTag = this.add
      .text(10, 0, 'SIGNAL FM', { fontFamily: GAME.PIXEL, fontSize: '9px', color: '#ffc857' })
      .setOrigin(0, 0.5);
    this.radioBadge = this.add
      .text(102, 0, 'TAPE', { fontFamily: GAME.PIXEL, fontSize: '8px', color: '#0b0716', backgroundColor: '#9a8fb8', padding: { x: 4, y: 3 } })
      .setOrigin(0, 0.5);
    this.radioText = this.add
      .text(152, 0, '', { fontFamily: GAME.TERM, fontSize: '20px', color: '#f4ecff' })
      .setOrigin(0, 0.5);
    this.radio = this.add
      .container(16, GAME.HEIGHT - 26, [radioBg, radioTag, this.radioBadge, this.radioText])
      .setDepth(DEPTH.hud)
      .setAlpha(0);

    /* ------------------------------------------------------------ toast */
    // Sit just above the Signal FM bar so level hints do not cover the stage.
    this.toast = this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT - 52, '', {
        fontFamily: GAME.TERM,
        fontSize: '18px',
        color: '#ffffff',
        backgroundColor: '#0b0716ee',
        padding: { x: 14, y: 6 },
        align: 'center',
        wordWrap: { width: 720 },
      })
      .setOrigin(0.5, 1)
      .setScrollFactor(0)
      .setDepth(DEPTH.hud + 2)
      .setAlpha(0);

    this.refreshStats();
    this.lastMuted = isMuted();
    this.refreshMute();

    this.unsubscribers.push(
      bus.on('coins:changed', () => this.refreshStats()),
      bus.on('score:changed', () => this.refreshStats()),
      bus.on('lives:changed', () => this.refreshStats()),
      bus.on('toast', ({ text }) => this.showToast(text)),
      bus.on('glyphs:changed', () => this.refreshWord()),
      bus.on('gate:opened', ({ word }) => this.advanceWord(word)),
      bus.on('channel:changed', ({ band, jammed }) => this.refreshBand(band, jammed)),
      bus.on('radio:line', ({ text, source }) => this.showRadio(text, source)),
    );

    if (level?.hint) {
      this.time.delayedCall(400, () => this.showToast(level.hint ?? ''));
    }

    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      this.touch = new TouchControls(this);
    }

    this.events.once('shutdown', () => {
      this.unsubscribers.forEach((off) => off());
      this.unsubscribers = [];
      this.touch?.destroy();
      this.touch = undefined;
    });
  }

  override update(): void {
    const tenths = Math.floor(gameState.levelTimeMs / 100);
    if (tenths !== this.lastTenths) {
      this.lastTenths = tenths;
      if (this.parMs === undefined) {
        this.timeText.setText(`TIME ${formatTime(gameState.levelTimeMs)}`);
      } else {
        this.timeText.setText(`TIME ${formatTime(gameState.levelTimeMs)}/${this.parLabel}`);
        const over = gameState.levelTimeMs > this.parMs;
        if (over !== this.lastOverPar) {
          this.lastOverPar = over;
          this.timeText.setColor(over ? '#8a94a6' : '#19e3d0');
        }
      }
    }
    const muted = isMuted();
    if (muted !== this.lastMuted) {
      this.lastMuted = muted;
      this.refreshMute();
    }
  }

  /* ------------------------------------------------------------- stats */

  private refreshStats(): void {
    this.coinsText.setText(`${gameState.coins}`);
    this.scoreText.setText(`SCORE ${gameState.score}`);
    const filled = '♥'.repeat(gameState.lives);
    const empty = '♡'.repeat(Math.max(0, 3 - gameState.lives));
    this.livesText.setText(filled + empty);
  }

  private refreshMute(): void {
    this.muteText.setText(this.lastMuted ? 'MUTED [M]' : '');
  }

  /* ------------------------------------------------------- cipher word */

  private buildWordSlots(): void {
    this.wordSlots.forEach((slot) => slot.destroy());
    this.wordSlots = [];
    const word = this.words[this.wordIndex];
    if (!word) {
      this.wordLabel?.setText('SIGNAL CLEAR').setColor('#7ef2d0');
      return;
    }
    this.wordLabel?.setText('DECODE').setColor('#9a8fb8');
    [...word].forEach((letter, i) => {
      const slot = this.add
        .text(86 + i * 26, 74, letter, {
          fontFamily: GAME.PIXEL,
          fontSize: '14px',
          color: '#4a3a6a',
          backgroundColor: '#0b0716cc',
          padding: { x: 5, y: 4 },
        })
        .setOrigin(0, 0.5)
        .setDepth(DEPTH.hud);
      this.wordSlots.push(slot);
    });
    this.refreshWord();
  }

  private refreshWord(): void {
    const word = this.words[this.wordIndex];
    if (!word) return;
    const lit = slotStates(session.glyphs, word);
    this.wordSlots.forEach((slot, i) => {
      const on = lit[i] ?? false;
      const wasOn = slot.getData('on') === true;
      slot.setColor(on ? '#19e3d0' : '#4a3a6a');
      slot.setData('on', on);
      if (on && !wasOn) {
        this.tweens.add({ targets: slot, scale: { from: 1.5, to: 1 }, duration: 220, ease: 'Back.easeOut' });
      }
    });
  }

  private advanceWord(word: string): void {
    const index = this.words.indexOf(word.toUpperCase(), this.wordIndex);
    this.wordIndex = index >= 0 ? index + 1 : this.wordIndex + 1;
    this.buildWordSlots();
  }

  /* -------------------------------------------------------------- band */

  private refreshBand(band: Band, jammed: boolean): void {
    if (!this.bandText) return;
    this.tweens.killTweensOf(this.bandText);
    this.bandText.setAlpha(1);
    if (jammed) {
      this.bandText.setText('C  JAMMED').setColor('#ff6b6b');
      this.tweens.add({ targets: this.bandText, alpha: 0.35, duration: 120, yoyo: true, repeat: -1 });
      return;
    }
    this.bandText.setText(`C  LANE ${band === 'A' ? 'PINK' : 'TEAL'}`).setColor(BAND_CSS[band]);
  }

  /* ------------------------------------------------------------- radio */

  private showRadio(text: string, source: 'live' | 'tape'): void {
    this.radioHide?.remove();
    this.tweens.killTweensOf(this.radio);
    this.radioText.setText(text.length > 64 ? `${text.slice(0, 63)}…` : text);
    if (source === 'live') {
      this.radioBadge.setText('LIVE').setBackgroundColor('#ff3d8b').setColor('#ffffff');
    } else {
      this.radioBadge.setText('TAPE').setBackgroundColor('#9a8fb8').setColor('#0b0716');
    }
    this.radio.setAlpha(0).setY(GAME.HEIGHT - 14);
    this.tweens.add({ targets: this.radio, alpha: 1, y: GAME.HEIGHT - 26, duration: 200 });
    this.radioHide = this.time.delayedCall(5200, () => {
      this.tweens.add({ targets: this.radio, alpha: 0, duration: 350 });
    });
  }

  /* ------------------------------------------------------------- toast */

  private showToast(text: string): void {
    this.tweens.killTweensOf(this.toast);
    this.toast.setText(text).setAlpha(0);

    this.tweens.add({
      targets: this.toast,
      alpha: 1,
      duration: 180,
      onComplete: () => {
        this.time.delayedCall(4200, () => {
          this.tweens.add({ targets: this.toast, alpha: 0, duration: 400 });
        });
      },
    });
  }

  private pauseGame(): void {
    if (this.scene.isPaused(SCENES.GAME)) return;
    this.scene.pause(SCENES.GAME);
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelId });
  }
}
