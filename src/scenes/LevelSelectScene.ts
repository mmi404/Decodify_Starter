import Phaser from 'phaser';
import { GAME, SCENES } from '@/config/game';
import { CHANNELS, resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { playMusic, playSfx } from '@/core/sfx';
import { beatsPar } from '@/data/parTimes';
import { WORLDS } from '@/levels/worlds';
import { formatTime } from '@/utils/time';
import { save } from '@/systems/SaveManager';
import { gameState } from '@/systems/GameState';
import { session } from '@/systems/session';
import type { LevelDef } from '@/types';

interface Card {
  level: LevelDef;
  container: Phaser.GameObjects.Container;
  frame: Phaser.GameObjects.Rectangle;
  accent: number;
  row: number;
  col: number;
  locked: boolean;
}

const ROWS_TOP = 120;
const ROWS_HEIGHT = 360;
const CARD_GAP = 20;

/**
 * Level select, styled as a TV channel guide. Every world is a row of cards,
 * locked levels are dimmed, and progression is read from the save file.
 */
export class LevelSelectScene extends Phaser.Scene {
  private cards: Card[] = [];
  private selected = 0;

  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(): void {
    // The scene restarts on "U", so reset per-run state here, not in field initialisers.
    this.cards = [];
    this.selected = 0;
    playMusic('music_menu');

    createBackground(this, resolveTheme('neon'), GAME.WIDTH);

    this.add
      .rectangle(
        GAME.WIDTH / 2,
        ROWS_TOP + ROWS_HEIGHT / 2 - 4,
        920,
        ROWS_HEIGHT + 24,
        0x0b0716,
        0.55,
      )
      .setScrollFactor(0);

    this.add
      .text(GAME.WIDTH / 2, 48, 'CHANNEL GUIDE', {
        fontFamily: GAME.PIXEL,
        fontSize: '28px',
        color: '#ffffff',
        stroke: '#ff3d8b',
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    this.add
      .text(GAME.WIDTH / 2, 84, 'Clear a channel to tune the next one', {
        fontFamily: GAME.TERM,
        fontSize: '22px',
        color: '#19e3d0',
      })
      .setOrigin(0.5);

    const rowHeight = Math.min(190, ROWS_HEIGHT / Math.max(1, WORLDS.length));
    WORLDS.forEach((world, worldIndex) => {
      const rowTop = ROWS_TOP + worldIndex * rowHeight;
      this.add
        .text(GAME.WIDTH / 2, rowTop + 8, world.name.toUpperCase(), {
          fontFamily: GAME.PIXEL,
          fontSize: '12px',
          color: '#ffc857',
        })
        .setOrigin(0.5, 0);

      const count = world.levels.length;
      const width = Math.min(200, (900 - CARD_GAP * (count - 1)) / count);
      const height = Math.min(130, rowHeight - 38);
      const total = count * width + (count - 1) * CARD_GAP;
      const cardY = rowTop + 32 + height / 2;
      world.levels.forEach((level, col) => {
        const x = GAME.WIDTH / 2 - total / 2 + width / 2 + col * (width + CARD_GAP);
        this.createCard(level, worldIndex, col, x, cardY, width, height);
      });
    });

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 26,
        '← → ↑ ↓ select   ENTER play   1-9 quick play   U unlock all   ESC back',
        { fontFamily: GAME.TERM, fontSize: '18px', color: '#dbe7ff' },
      )
      .setOrigin(0.5);

    this.select(0);

    this.input.keyboard?.on('keydown-LEFT', () => this.move(-1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.move(1));
    this.input.keyboard?.on('keydown-UP', () => this.moveRow(-1));
    this.input.keyboard?.on('keydown-DOWN', () => this.moveRow(1));
    this.input.keyboard?.on('keydown-ENTER', () => this.startSelected());
    this.input.keyboard?.on('keydown-SPACE', () => this.startSelected());
    this.input.keyboard?.on('keydown-U', () => {
      save.unlockAll(WORLDS.flatMap((w) => w.levels.map((l) => l.id)));
      this.scene.restart();
    });
    this.input.keyboard?.on('keydown-ESC', () => {
      playSfx('sfx_back', 0.4);
      this.scene.start(SCENES.TITLE);
    });
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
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
    const dim = unlocked ? 1 : 0.5;

    const frame = this.add.rectangle(0, 0, width, height, 0x16102b, 0.94).setOrigin(0.5);
    frame.setStrokeStyle(2, 0xffffff, 0.2);

    const strip = this.add
      .rectangle(0, -height / 2 + 2, width, 4, channel.accent, unlocked ? 1 : 0.35)
      .setOrigin(0.5);

    const label = this.add
      .text(-width / 2 + 8, -height / 2 + 9, `${channel.number} · ${level.id}`, {
        fontFamily: GAME.TERM,
        fontSize: '18px',
        color: channel.accentCss,
      })
      .setOrigin(0, 0)
      .setAlpha(dim);

    const name = this.add
      .text(0, -height * 0.16, level.name, {
        fontFamily: GAME.PIXEL,
        fontSize: '12px',
        color: unlocked ? '#ffffff' : '#7d8ea6',
        align: 'center',
        lineSpacing: 4,
        wordWrap: { width: width - 24 },
      })
      .setOrigin(0.5);

    const channelName = this.add
      .text(0, height * 0.1, channel.name, {
        fontFamily: GAME.TERM,
        fontSize: '16px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5);

    const best = save.bestFor(level.id);
    const stats = this.add
      .text(
        0,
        height * 0.26,
        best
          ? `best ${best.coins} coins · ${best.score} pts` +
              (best.timeMs !== undefined
                ? ` · ${formatTime(best.timeMs)}${beatsPar(level.id, best.timeMs) ? ' ★' : ''}`
                : '')
          : 'not played yet',
        {
          fontFamily: GAME.TERM,
          fontSize: '16px',
          color: '#b9c9dd',
          align: 'center',
        },
      )
      .setOrigin(0.5);
    // Long best lines (coins, points, time, par star) shrink to fit the card.
    if (stats.width > width - 12) stats.setScale((width - 12) / stats.width);

    const badge = this.add
      .text(0, height / 2 - 16, unlocked ? 'PLAY' : 'LOCKED', {
        fontFamily: GAME.PIXEL,
        fontSize: '10px',
        color: unlocked ? '#7ef2d0' : '#c98a8a',
      })
      .setOrigin(0.5);

    const container = this.add.container(x, y, [
      frame,
      strip,
      label,
      name,
      channelName,
      stats,
      badge,
    ]);
    container.setSize(width, height);
    container.setInteractive({ useHandCursor: true });

    const cardIndex = this.cards.length;
    container.on('pointerover', () => this.select(cardIndex));
    container.on('pointerdown', () => {
      this.select(cardIndex);
      this.startSelected();
    });

    this.cards.push({
      level,
      container,
      frame,
      accent: channel.accent,
      row,
      col,
      locked: !unlocked,
    });
  }

  private select(index: number): void {
    if (this.cards.length === 0) return;
    this.selected = (index + this.cards.length) % this.cards.length;
    this.cards.forEach((card, i) => {
      const active = i === this.selected;
      card.frame.setStrokeStyle(active ? 3 : 2, active ? card.accent : 0xffffff, active ? 1 : 0.2);
      card.frame.setFillStyle(active ? 0x241a45 : 0x16102b, 0.94);
      this.tweens.killTweensOf(card.container);
      this.tweens.add({
        targets: card.container,
        scale: active ? 1.04 : 1,
        duration: 120,
        ease: 'Sine.easeOut',
      });
    });
  }

  private move(delta: number): void {
    playSfx('sfx_click', 0.3);
    this.select(this.selected + delta);
  }

  /** Jump to the card in the previous/next row with the nearest column. */
  private moveRow(delta: number): void {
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
    const card = this.cards[this.selected];
    if (!card) return;

    if (card.locked) {
      playSfx('sfx_denied', 0.5);
      this.cameras.main.shake(120, 0.004);
      return;
    }

    playSfx('sfx_confirm', 0.5);
    session.reset();
    gameState.startRun(card.level.id);
    this.scene.start(SCENES.GAME, { levelId: card.level.id });
  }
}
