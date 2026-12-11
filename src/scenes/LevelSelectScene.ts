import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { CHANNELS, resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { playMusic, playSfx } from '@/core/sfx';
import { beatsPar } from '@/data/parTimes';
import { TEX } from '@/core/textures';
import { tipForLevel } from '@/data/guideTips';
import { WORLDS } from '@/levels/worlds';
import { formatTime } from '@/utils/time';
import { save } from '@/systems/SaveManager';
import { gameState } from '@/systems/GameState';
import { session } from '@/systems/session';
import { addCrtOverlay } from '@/ui/crt';
import {
  BOOTH_H,
  BOOTH_PORTRAIT_PX,
  BOOTH_W,
  BOOTH_X,
  BOOTH_Y,
  bodyY,
  headlineY,
  headerRect,
  nameplateY,
  portraitRect,
  stationY,
  statusY,
} from '@/ui/boothLayout';
import type { LevelDef } from '@/types';

interface Card {
  level: LevelDef;
  container: Phaser.GameObjects.Container;
  frame: Phaser.GameObjects.Rectangle;
  glow: Phaser.GameObjects.Rectangle;
  accent: number;
  row: number;
  col: number;
  locked: boolean;
}

/** Cards sit in the left band; DJ booth owns the right ~220px. */
const GUIDE_LEFT = 24;
const GUIDE_WIDTH = 700;
const ROWS_TOP = 108;
const ROWS_HEIGHT = 360;
const CARD_GAP = 14;

/**
 * Level select, styled as a TV channel guide with Puku coaching
 * from the Signal FM booth.
 */
export class LevelSelectScene extends Phaser.Scene {
  private cards: Card[] = [];
  private selected = 0;
  private starting = false;
  private tipHeadline!: Phaser.GameObjects.Text;
  private tipStatus!: Phaser.GameObjects.Text;
  private tipBody!: Phaser.GameObjects.Text;
  private tipPanel!: Phaser.GameObjects.Container;

  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(): void {
    this.cards = [];
    this.selected = 0;
    this.starting = false;
    playMusic('music_menu');

    createBackground(this, resolveTheme('neon'), GAME.WIDTH);
    addCrtOverlay(this);

    // Soft left glass for the card grid
    this.add
      .rectangle(
        GUIDE_LEFT + GUIDE_WIDTH / 2,
        ROWS_TOP + ROWS_HEIGHT / 2 - 4,
        GUIDE_WIDTH + 16,
        ROWS_HEIGHT + 28,
        0x08051a,
        0.72,
      )
      .setStrokeStyle(1, 0xff3d8b, 0.35)
      .setScrollFactor(0)
      .setDepth(DEPTH.background + 1);

    this.add
      .text(GUIDE_LEFT + GUIDE_WIDTH / 2, 36, 'CHANNEL GUIDE', {
        fontFamily: GAME.PIXEL,
        fontSize: '30px',
        color: '#f8f4ff',
        stroke: '#ff3d8b',
        strokeThickness: 7,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.add
      .text(GUIDE_LEFT + GUIDE_WIDTH / 2, 72, 'Tune a dead broadcast', {
        fontFamily: GAME.TERM,
        fontSize: '18px',
        color: '#19e3d0',
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    const rowHeight = Math.min(190, ROWS_HEIGHT / Math.max(1, WORLDS.length));
    WORLDS.forEach((world, worldIndex) => {
      const rowTop = ROWS_TOP + worldIndex * rowHeight;
      this.add
        .text(GUIDE_LEFT + GUIDE_WIDTH / 2, rowTop + 4, world.name.toUpperCase(), {
          fontFamily: GAME.PIXEL,
          fontSize: '11px',
          color: '#ffc857',
        })
        .setOrigin(0.5, 0)
        .setDepth(DEPTH.overlay);

      const count = world.levels.length;
      const width = Math.min(168, (GUIDE_WIDTH - 24 - CARD_GAP * (count - 1)) / count);
      const height = Math.min(124, rowHeight - 36);
      const total = count * width + (count - 1) * CARD_GAP;
      const cardY = rowTop + 28 + height / 2;
      world.levels.forEach((level, col) => {
        const x = GUIDE_LEFT + GUIDE_WIDTH / 2 - total / 2 + width / 2 + col * (width + CARD_GAP);
        this.createCard(level, worldIndex, col, x, cardY, width, height);
      });
    });

    this.buildDjBooth();

    this.add
      .rectangle(GAME.WIDTH / 2, GAME.HEIGHT - 22, GAME.WIDTH, 36, 0x05020e, 0.88)
      .setDepth(DEPTH.overlay);

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 22,
        '← → ↑ ↓ select    ENTER play    1-9 quick play    U unlock all    ESC back',
        {
          fontFamily: GAME.TERM,
          fontSize: '15px',
          color: '#eaf3ff',
          stroke: '#05020e',
          strokeThickness: 4,
        },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.select(0);

    this.input.keyboard?.on('keydown-LEFT', () => this.move(-1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.move(1));
    this.input.keyboard?.on('keydown-UP', () => this.moveRow(-1));
    this.input.keyboard?.on('keydown-DOWN', () => this.moveRow(1));
    this.input.keyboard?.on('keydown-ENTER', () => this.startSelected());
    this.input.keyboard?.on('keydown-SPACE', () => this.startSelected());
    this.input.keyboard?.on('keydown-U', () => {
      if (this.starting) return;
      save.unlockAll(WORLDS.flatMap((w) => w.levels.map((l) => l.id)));
      this.scene.restart();
    });
    this.input.keyboard?.on('keydown-ESC', () => {
      if (this.starting) return;
      playSfx('sfx_back', 0.4);
      this.scene.start(SCENES.TITLE);
    });
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      if (this.starting) return;
      const match = /^Digit([1-9])$/.exec(event.code);
      if (!match) return;
      const index = Number(match[1]) - 1;
      if (index < this.cards.length) {
        this.select(index);
        this.startSelected();
      }
    });
    this.cameras.main.fadeIn(220, 0, 0, 0);
  }

  private buildDjBooth(): void {
    const panel = this.add
      .rectangle(0, 0, BOOTH_W, BOOTH_H, 0x100828, 0.92)
      .setStrokeStyle(2, 0x19e3d0, 0.55);

    // The "ON AIR" sign sits in its own band at the top of the booth, clear
    // of Puku's portrait below it.
    const header = this.add
      .text(0, headerRect().y + headerRect().h / 2, 'ON AIR', {
        fontFamily: GAME.PIXEL,
        fontSize: '10px',
        color: '#ff3d8b',
      })
      .setOrigin(0.5);

    const liveDot = this.add.circle(-34, headerRect().y + headerRect().h / 2, 4, 0xff3d8b, 1);
    this.tweens.add({
      targets: liveDot,
      alpha: 0.25,
      duration: 550,
      yoyo: true,
      repeat: -1,
    });

    // The big advisor portrait: Puku as the courier meets him in the booth.
    // It sits under the sign and gently bobs.
    const portrait = portraitRect();
    const dj = this.add
      .image(0, portrait.y + portrait.h, TEX.pukuPortrait, 0)
      .setOrigin(0.5, 1);
    dj.setDisplaySize(BOOTH_PORTRAIT_PX, BOOTH_PORTRAIT_PX);
    this.tweens.add({
      targets: dj,
      y: portrait.y + portrait.h - 6,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    const nameplate = this.add
      .text(0, nameplateY(), 'PUKU', {
        fontFamily: GAME.PIXEL,
        fontSize: '13px',
        color: '#ffffff',
        stroke: '#2b1b4f',
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    const station = this.add
      .text(0, stationY(), 'SIGNAL FM', {
        fontFamily: GAME.TERM,
        fontSize: '14px',
        color: '#19e3d0',
      })
      .setOrigin(0.5);

    this.tipHeadline = this.add
      .text(0, headlineY(), '', {
        fontFamily: GAME.PIXEL,
        fontSize: '10px',
        color: '#ffc857',
        align: 'center',
        wordWrap: { width: BOOTH_W - 28 },
      })
      .setOrigin(0.5, 0);

    this.tipStatus = this.add
      .text(0, statusY(), '', {
        fontFamily: GAME.PIXEL,
        fontSize: '11px',
        color: '#ff8fa3',
        align: 'center',
      })
      .setOrigin(0.5, 0);

    this.tipBody = this.add
      .text(0, bodyY(false), '', {
        fontFamily: GAME.TERM,
        fontSize: '13px',
        color: '#eaf3ff',
        align: 'center',
        lineSpacing: 8,
        wordWrap: { width: BOOTH_W - 28 },
      })
      .setOrigin(0.5, 0);

    this.tipPanel = this.add
      .container(BOOTH_X, BOOTH_Y, [
        panel,
        liveDot,
        header,
        dj,
        nameplate,
        station,
        this.tipHeadline,
        this.tipStatus,
        this.tipBody,
      ])
      .setDepth(DEPTH.overlay);

    this.tipPanel.setAlpha(0);
    this.tweens.add({
      targets: this.tipPanel,
      alpha: 1,
      duration: 420,
      ease: 'Sine.easeOut',
    });
  }

  private createCard(
    level: LevelDef,
    row: number,
    col: number,
    x: number,
    y: number,
    width: number,
    height: number,
  ): void {
    const unlocked = save.isUnlocked(level.id);
    const channel = CHANNELS[level.theme ?? 'meadow'];
    const dim = unlocked ? 1 : 0.42;

    const glow = this.add
      .rectangle(0, 0, width + 8, height + 8, channel.accent, 0)
      .setOrigin(0.5);

    const frame = this.add.rectangle(0, 0, width, height, 0x140c2c, 0.96).setOrigin(0.5);
    frame.setStrokeStyle(2, 0xffffff, 0.18);

    const strip = this.add
      .rectangle(0, -height / 2 + 2, width, 5, channel.accent, unlocked ? 1 : 0.3)
      .setOrigin(0.5);

    const label = this.add
      .text(-width / 2 + 8, -height / 2 + 10, `${channel.number} · ${level.id}`, {
        fontFamily: GAME.TERM,
        fontSize: '15px',
        color: channel.accentCss,
      })
      .setOrigin(0, 0)
      .setAlpha(dim);

    const name = this.add
      .text(0, -height * 0.14, level.name, {
        fontFamily: GAME.PIXEL,
        fontSize: '11px',
        color: unlocked ? '#ffffff' : '#6a7a90',
        align: 'center',
        lineSpacing: 3,
        wordWrap: { width: width - 20 },
      })
      .setOrigin(0.5);

    const channelName = this.add
      .text(0, height * 0.12, channel.name, {
        fontFamily: GAME.TERM,
        fontSize: '13px',
        color: unlocked ? '#a8bdd4' : '#5a6a80',
      })
      .setOrigin(0.5)
      .setAlpha(dim);

    const best = save.bestFor(level.id);
    const stats = this.add
      .text(
        0,
        height * 0.3,
        best
          ? `best ${best.coins}c · ${best.score}` +
              (best.timeMs !== undefined
                ? ` · ${formatTime(best.timeMs)}${beatsPar(level.id, best.timeMs) ? ' ★' : ''}`
                : '')
          : 'not played yet',
        {
          fontFamily: GAME.TERM,
          fontSize: '12px',
          color: unlocked ? '#b9c9dd' : '#556274',
          align: 'center',
        },
      )
      .setOrigin(0.5);
    // Long best lines (coins, points, time, par star) shrink to fit the card.
    if (stats.width > width - 12) stats.setScale((width - 12) / stats.width);

    const badge = this.add
      .text(0, height / 2 - 14, unlocked ? 'PLAY' : 'LOCKED', {
        fontFamily: GAME.PIXEL,
        fontSize: '10px',
        color: unlocked ? '#7ef2d0' : '#c98a8a',
      })
      .setOrigin(0.5);

    const container = this.add.container(x, y, [
      glow,
      frame,
      strip,
      label,
      name,
      channelName,
      stats,
      badge,
    ]);
    container.setSize(width, height);
    container.setDepth(DEPTH.overlay);
    container.setInteractive({ useHandCursor: true });

    const cardIndex = this.cards.length;
    container.on('pointerover', () => {
      if (!this.starting) this.select(cardIndex);
    });
    container.on('pointerdown', () => {
      if (this.starting) return;
      this.select(cardIndex);
      this.startSelected();
    });

    this.cards.push({
      level,
      container,
      frame,
      glow,
      accent: channel.accent,
      row,
      col,
      locked: !unlocked,
    });
  }

  private select(index: number): void {
    if (this.cards.length === 0 || this.starting) return;
    this.selected = (index + this.cards.length) % this.cards.length;
    this.cards.forEach((card, i) => {
      const active = i === this.selected;
      card.frame.setStrokeStyle(active ? 3 : 2, active ? card.accent : 0xffffff, active ? 1 : 0.16);
      card.frame.setFillStyle(active ? 0x241a45 : 0x140c2c, 0.96);
      card.glow.setFillStyle(card.accent, active ? 0.18 : 0);
      this.tweens.killTweensOf(card.container);
      this.tweens.add({
        targets: card.container,
        scale: active ? 1.06 : 1,
        duration: 140,
        ease: 'Sine.easeOut',
      });
    });
    this.refreshTip();
  }

  private refreshTip(): void {
    const card = this.cards[this.selected];
    if (!card || !this.tipHeadline || !this.tipBody || !this.tipStatus) return;
    const tip = tipForLevel(card.level.id, card.locked);
    this.tweens.killTweensOf([this.tipHeadline, this.tipStatus, this.tipBody]);
    this.tipHeadline.setAlpha(0);
    this.tipStatus.setAlpha(0);
    this.tipBody.setAlpha(0);
    this.tipHeadline.setText(tip.headline.toUpperCase());
    this.tipStatus.setText(tip.status ?? '');
    this.tipStatus.setVisible(Boolean(tip.status));
    // Keep the coaching block clear of a 1- or 2-line headline.
    this.tipBody.setY(bodyY(Boolean(tip.status)));
    this.tipBody.setText(tip.lines.join('\n'));
    this.tweens.add({
      targets: [this.tipHeadline, this.tipStatus, this.tipBody],
      alpha: 1,
      duration: 180,
      ease: 'Sine.easeOut',
    });
  }

  private move(delta: number): void {
    if (this.starting) return;
    playSfx('sfx_click', 0.3);
    this.select(this.selected + delta);
  }

  /** Jump to the card in the previous/next row with the nearest column. */
  private moveRow(delta: number): void {
    if (this.starting) return;
    const current = this.cards[this.selected];
    if (!current) return;
    const targetRow = current.row + delta;
    let best = -1;
    this.cards.forEach((card, i) => {
      if (card.row !== targetRow) return;
      if (
        best < 0 ||
        Math.abs(card.col - current.col) < Math.abs(this.cards[best]!.col - current.col)
      ) {
        best = i;
      }
    });
    if (best >= 0) {
      playSfx('sfx_click', 0.3);
      this.select(best);
    }
  }

  private startSelected(): void {
    if (this.starting) return;
    const card = this.cards[this.selected];
    if (!card) return;

    if (card.locked) {
      playSfx('sfx_denied', 0.5);
      this.cameras.main.shake(120, 0.004);
      return;
    }

    this.starting = true;
    playSfx('sfx_confirm', 0.5);
    playSfx('sfx_static', 0.35);

    const channel = CHANNELS[card.level.theme ?? 'meadow'];
    const overlay = this.add
      .rectangle(0, 0, GAME.WIDTH, GAME.HEIGHT, 0x05020e, 1)
      .setOrigin(0)
      .setAlpha(0)
      .setDepth(DEPTH.overlay + 20)
      .setScrollFactor(0);

    const tuneLabel = this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT / 2 - 28, 'TUNING…', {
        fontFamily: GAME.PIXEL,
        fontSize: '28px',
        color: '#ffffff',
        stroke: '#ff3d8b',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setAlpha(0)
      .setDepth(DEPTH.overlay + 21);

    const chLabel = this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT / 2 + 16,
        `${channel.number}  ·  ${card.level.name.toUpperCase()}`,
        {
          fontFamily: GAME.TERM,
          fontSize: '20px',
          color: channel.accentCss,
        },
      )
      .setOrigin(0.5)
      .setAlpha(0)
      .setDepth(DEPTH.overlay + 21);

    const scan = this.add
      .rectangle(0, -40, GAME.WIDTH, 48, 0xffffff, 0.08)
      .setOrigin(0, 0)
      .setDepth(DEPTH.overlay + 22)
      .setScrollFactor(0);

    this.tweens.add({
      targets: overlay,
      alpha: 0.82,
      duration: 280,
      ease: 'Sine.easeOut',
    });
    this.tweens.add({
      targets: [tuneLabel, chLabel],
      alpha: 1,
      duration: 240,
      delay: 80,
    });
    this.tweens.add({
      targets: scan,
      y: GAME.HEIGHT + 20,
      duration: 520,
      ease: 'Linear',
    });
    this.tweens.add({
      targets: tuneLabel,
      scale: 1.08,
      duration: 160,
      yoyo: true,
      repeat: 2,
    });

    this.cameras.main.fadeOut(420, 8, 4, 20);
    this.time.delayedCall(620, () => {
      session.reset();
      gameState.startRun(card.level.id);
      this.scene.start(SCENES.GAME, { levelId: card.level.id });
    });
  }
}
