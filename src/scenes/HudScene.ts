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
import { overdrive } from '@/systems/overdrive';
import { session } from '@/systems/session';
import { AdvisorPopup } from '@/ui/AdvisorPopup';
import type { AdvisorMood } from '@/ai/advisorQueue';
import { TouchControls } from '@/ui/TouchControls';
import {
  BAND_RIGHT,
  COIN_ICON_X,
  COINS_X,
  DECODE_LABEL_X,
  LIVES_RIGHT,
  MUTE_RIGHT,
  OVERDRIVE_BAR_H,
  OVERDRIVE_BAR_W,
  OVERDRIVE_BAR_X,
  OVERDRIVE_BAR_Y,
  OVERDRIVE_LABEL_X,
  PAUSE_X,
  REWIND_RIGHT,
  ROW2_MID,
  SCORE_X,
  TIMER_X,
  TOP_BAR_MID,
  slotX,
} from '@/ui/hudLayout';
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
 *   bottom    Puku's advisor popup (AI or tape lines) and hint toasts
 */
export class HudScene extends Phaser.Scene {
  private coinsText!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private timeText!: Phaser.GameObjects.Text;
  private lastTenths = -1;
  private livesText!: Phaser.GameObjects.Text;
  private muteText!: Phaser.GameObjects.Text;
  private toast!: Phaser.GameObjects.Text;
  /** The timer that fades the current toast out, once its time is up. */
  private toastFade?: Phaser.Time.TimerEvent;
  private wordLabel?: Phaser.GameObjects.Text;
  private wordSlots: Phaser.GameObjects.Text[] = [];
  private bandText?: Phaser.GameObjects.Text;
  /** The rewinds the courier has banked. Shown only when there is one. */
  private rewindText?: Phaser.GameObjects.Text;
  /** The overdrive meter: a bar that drains while the cell's charge lasts. */
  private chargeBar?: Phaser.GameObjects.Graphics;
  private chargeLabel?: Phaser.GameObjects.Text;
  private advisor?: AdvisorPopup;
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
  /** True while the game scene is paused, so the popup can freeze. */
  private gamePaused = false;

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

    this.add.image(COIN_ICON_X, 27, TEX.coin).setDepth(DEPTH.hud);
    this.coinsText = this.add
      .text(COINS_X, TOP_BAR_MID, '', { fontFamily: GAME.PIXEL, fontSize: '14px', color: '#ffe9a8' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);
    this.scoreText = this.add
      .text(SCORE_X, TOP_BAR_MID, '', { fontFamily: GAME.TERM, fontSize: '22px', color: '#dbe7ff' })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);
    this.parMs = parFor(this.levelId);
    this.parLabel = this.parMs === undefined ? '' : formatTime(this.parMs).replace(/\.\d$/, '');
    this.timeText = this.add
      .text(TIMER_X, TOP_BAR_MID, '', {
        fontFamily: GAME.TERM,
        fontSize: this.parMs === undefined ? '22px' : '20px',
        color: '#9fe8ff',
      })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud);
    this.lastTenths = -1;
    this.lastOverPar = undefined;

    // The rewind counter. It only appears once the courier has banked a
    // rewind, so the HUD stays clean on the levels without a spool. It sits
    // on the second row, with the other channel readouts, so a long time in
    // the top bar never runs into it.
    this.rewindText = this.add
      .text(REWIND_RIGHT, ROW2_MID, '', {
        fontFamily: GAME.PIXEL,
        fontSize: '10px',
        color: '#e8e2d0',
        backgroundColor: '#0b0716cc',
        padding: { x: 8, y: 5 },
      })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud)
      .setVisible(false);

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
      .text(MUTE_RIGHT, TOP_BAR_MID, '', { fontFamily: GAME.TERM, fontSize: '18px', color: '#9a8fb8' })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);
    this.livesText = this.add
      .text(LIVES_RIGHT, 27, '', { fontFamily: GAME.FONT, fontSize: '20px', color: '#ff8ba5' })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH.hud);
    this.add
      .text(PAUSE_X, 27, '❚❚', { fontFamily: GAME.MONO, fontSize: '16px', color: '#ffffff' })
      .setOrigin(0.5)
      .setDepth(DEPTH.hud)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.pauseGame());

    // The overdrive meter. It only appears while the Signal Cell's charge is
    // running, so the player can see the power draining and plan the run.
    // It sits in row 2, to the right of the cipher slots and its own label.
    this.chargeBar = this.add.graphics().setDepth(DEPTH.hud);
    this.chargeLabel = this.add
      .text(OVERDRIVE_LABEL_X, ROW2_MID, 'OVERDRIVE', {
        fontFamily: GAME.PIXEL,
        fontSize: '10px',
        color: '#9dff5c',
      })
      .setOrigin(0, 0.5)
      .setDepth(DEPTH.hud)
      .setVisible(false);

    /* ------------------------------------------------------------ row 2 */
    if (this.words.length > 0) {
      this.wordLabel = this.add
        .text(DECODE_LABEL_X, ROW2_MID, 'DECODE', { fontFamily: GAME.TERM, fontSize: '18px', color: '#9a8fb8' })
        .setOrigin(0, 0.5)
        .setDepth(DEPTH.hud);
      this.buildWordSlots();
    }
    if (usesBands) {
      this.bandText = this.add
        .text(BAND_RIGHT, ROW2_MID, '', {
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

    /* ------------------------------------------------- advisor popup */
    // Puku pops in from the bottom-left with a speech bubble. He never
    // pauses the game and never takes a keypress: only a tap on the bubble
    // dismisses him early.
    this.advisor = new AdvisorPopup(this);

    /* ------------------------------------------------------------ toast */
    // Level hints sit at the bottom centre, clear of the advisor popup on
    // the left and of the on-screen touch buttons.
    this.toast = this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT - 24, '', {
        fontFamily: GAME.TERM,
        fontSize: '18px',
        color: '#ffffff',
        backgroundColor: '#0b0716ee',
        padding: { x: 14, y: 6 },
        align: 'center',
        wordWrap: { width: 560 },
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
      bus.on('rewinds:changed', ({ count }) => this.refreshRewinds(count)),
      bus.on('radio:line', (line) => this.showAdvisor(line)),
      // An NPC caption wants the screen to itself: Puku hops to the other
      // side so the caption is never hidden behind his speech bubble.
      bus.on('advisor:avoid', ({ rect }) => this.avoidRect(rect)),
      // M stops the speech and sends Puku on his way.
      bus.on('audio:muted', ({ muted }) => {
        if (muted) this.advisor?.dismiss();
      }),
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
      this.advisor?.destroy();
      this.advisor = undefined;
      this.touch?.destroy();
      this.touch = undefined;
    });
  }

  override update(time: number, delta: number): void {
    // The popup freezes while the game is paused and wakes up afterwards.
    const paused = this.scene.isPaused(SCENES.GAME);
    if (paused !== this.gamePaused) {
      this.gamePaused = paused;
      this.advisor?.setFrozen(paused);
    }
    this.advisor?.update(delta);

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
    this.refreshCharge();
  }

  /**
   * Draw the overdrive meter.
   *
   * The bar is hidden unless a Signal Cell is currently charged, so the HUD
   * stays clean on levels without one. It reads the level clock, the same one
   * the charge is counted on, so it holds still while the game is paused.
   */
  private refreshCharge(): void {
    const bar = this.chargeBar;
    if (!bar) return;
    const charge = overdrive.charge(gameState.levelTimeMs);
    const on = overdrive.active && charge > 0;
    bar.clear();
    if (!on) {
      this.chargeLabel?.setVisible(false);
      return;
    }
    this.chargeLabel?.setVisible(true);

    const x = OVERDRIVE_BAR_X;
    const y = OVERDRIVE_BAR_Y;
    const w = OVERDRIVE_BAR_W;
    const h = OVERDRIVE_BAR_H;
    bar.fillStyle(0x0b0716, 0.72);
    bar.fillRect(x - 2, y - 2, w + 4, h + 4);
    bar.fillStyle(0x2a2038, 1);
    bar.fillRect(x, y, w, h);
    // The charge drains from the right, so the bright part is what is left.
    bar.fillStyle(0x9dff5c, 1);
    bar.fillRect(x, y, w * charge, h);
    // The shield wears off before the charge does: mark the shield window.
    if (overdrive.hasShield) {
      bar.fillStyle(0xffffff, 0.85);
      bar.fillRect(x - 4, y, 3, h);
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
        .text(slotX(i), ROW2_MID, letter, {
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

  /* ------------------------------------------------------------ rewinds */

  /**
   * Show how many rewinds the courier has banked.
   *
   * The counter is hidden when the count is zero, so the HUD stays clean on
   * the levels that have no spool.
   */
  private refreshRewinds(count: number): void {
    const label = this.rewindText;
    if (!label) return;
    if (count <= 0) {
      label.setVisible(false);
      return;
    }
    label.setVisible(true);
    label.setText(count > 1 ? `X REWIND x${count}` : 'X REWIND');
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

  /* ----------------------------------------------------------- advisor */

  private showAdvisor(line: { text: string; source: 'live' | 'tape'; priority: number; mood: string }): void {
    this.advisor?.push({
      text: line.text,
      source: line.source,
      priority: line.priority,
      mood: line.mood as AdvisorMood,
    });
  }

  /**
   * Keeps the advisor popup off the screen area an NPC caption is using.
   *
   * The popup keeps its Clash of Clans look either way: Puku's portrait in
   * the corner with the speech bubble next to him. He only swaps sides, and
   * only while a caption would otherwise be hidden behind him.
   */
  private avoidRect(rect: { x: number; y: number; w: number; h: number } | null): void {
    this.advisor?.setAvoid(rect);
  }

  /* ------------------------------------------------------------- toast */

  private showToast(text: string): void {
    this.tweens.killTweensOf(this.toast);
    // The fade of the message this one replaces is still due. Drop it, or it
    // takes the new message down when the old one would have gone.
    this.toastFade?.remove(false);
    this.toastFade = undefined;
    this.toast.setText(text).setAlpha(0);

    this.tweens.add({
      targets: this.toast,
      alpha: 1,
      duration: 180,
      onComplete: () => {
        this.toastFade = this.time.delayedCall(4200, () => {
          this.toastFade = undefined;
          this.tweens.add({ targets: this.toast, alpha: 0, duration: 400 });
        });
      },
    });
  }

  private pauseGame(): void {
    // The game scene decides whether it can be paused (it cannot while the
    // courier is dying or the run is over), so the button only asks. Pausing
    // from here would let "Restart level" cancel a game over that is on its
    // way.
    bus.emit('input:pause', {});
  }
}
