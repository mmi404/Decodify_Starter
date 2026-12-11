import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { playMusic, playSfx } from '@/core/sfx';
import { MILESTONES } from '@/milestones/milestones';
import { earnedMap, earnedTierCount, statsFor, totalTierCount } from '@/milestones/progress';
import { save } from '@/systems/SaveManager';
import { addCrtOverlay } from '@/ui/crt';
import {
  FOOTER_HINT,
  FOOTER_TOP,
  LIST_LEFT,
  LIST_WIDTH,
  LIST_TOP,
  SUMMARY_LEFT,
  SUMMARY_TOP,
  SUMMARY_WIDTH,
  footerRect,
  headerRect,
  rowRect,
} from '@/ui/milestonesLayout';

/**
 * The milestones screen: every milestone with its progress bar, what is
 * already earned and what is still missing.
 *
 * Reachable from the level select with `M`.
 */
export class MilestonesScene extends Phaser.Scene {
  private scroll = 0;
  private rows: {
    milestone: (typeof MILESTONES)[number];
    reached: number;
    progress: number;
    value: number;
    name: Phaser.GameObjects.Text;
    detail: Phaser.GameObjects.Text;
    bar: Phaser.GameObjects.Graphics;
    icon: Phaser.GameObjects.Text;
    rowY: number;
  }[] = [];

  constructor() {
    super(SCENES.MILESTONES);
  }

  create(): void {
    this.scroll = 0;
    this.rows = [];
    playMusic('music_menu');

    const stats = statsFor({
      best: save.snapshot.best,
      clearedOrder: save.snapshot.cleared,
    });

    createBackground(this, resolveTheme('neon'), GAME.WIDTH);
    addCrtOverlay(this);

    this.add
      .rectangle(GAME.WIDTH / 2, GAME.HEIGHT / 2, GAME.WIDTH, GAME.HEIGHT, 0x05020e, 0.55)
      .setDepth(DEPTH.background + 1);

    const header = headerRect();
    this.add
      .text(LIST_LEFT, header.y + 2, 'MILESTONES', {
        fontFamily: GAME.PIXEL,
        fontSize: '28px',
        color: '#f8f4ff',
        stroke: '#ff3d8b',
        strokeThickness: 6,
      })
      .setOrigin(0, 0)
      .setDepth(DEPTH.overlay);

    this.add
      .text(
        LIST_LEFT,
        header.y + 36,
        'Everything the tower keeps track of, in the spirit of Clash of Clans.',
        {
          fontFamily: GAME.TERM,
          fontSize: '15px',
          color: '#9fb4cc',
        },
      )
      .setOrigin(0, 0)
      .setDepth(DEPTH.overlay);

    this.buildRows(stats);
    this.buildSummary(stats);
    this.buildFooter();

    this.input.keyboard?.on('keydown-UP', () => this.scrollBy(-1));
    this.input.keyboard?.on('keydown-DOWN', () => this.scrollBy(1));
    this.input.keyboard?.on('keydown-ESC', () => {
      playSfx('sfx_back', 0.4);
      this.scene.start(SCENES.LEVEL_SELECT);
    });
    this.input.keyboard?.on('keydown-ENTER', () => {
      playSfx('sfx_back', 0.4);
      this.scene.start(SCENES.LEVEL_SELECT);
    });

    this.cameras.main.fadeIn(200, 0, 0, 0);
  }

  private buildRows(stats: ReturnType<typeof statsFor>): void {
    MILESTONES.forEach((milestone, index) => {
      const rect = rowRect(index);
      const value = stats[milestone.metric] ?? 0;
      const reached = milestone.tiers.filter((tier) => value >= tier.at).length;
      const next = milestone.tiers[reached];
      const progress = next ? Math.min(1, value / Math.max(1, next.at)) : 1;

      const icon = this.add
        .text(rect.x + 12, rect.y + rect.h / 2, milestone.icon, {
          fontFamily: GAME.TERM,
          fontSize: '20px',
        })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay);

      const name = this.add
        .text(
          rect.x + 36,
          rect.y + 6,
          milestone.name,
          {
            fontFamily: GAME.PIXEL,
            fontSize: '12px',
            color: reached > 0 ? '#ffffff' : '#9fb4cc',
          },
        )
        .setOrigin(0, 0)
        .setDepth(DEPTH.overlay);

      const detail = this.add
        .text(
          rect.x + 36,
          rect.y + 24,
          next
            ? `${value} / ${next.at} · ${next.name}`
            : `${value} · all tiers earned`,
          {
            fontFamily: GAME.TERM,
            fontSize: '13px',
            color: reached > 0 ? '#ffd166' : '#7f93ab',
          },
        )
        .setOrigin(0, 0)
        .setDepth(DEPTH.overlay);

      const bar = this.add.graphics().setDepth(DEPTH.overlay);

      this.rows.push({ milestone, reached, progress, value, bar, icon, name, detail, rowY: rect.y });
    });

    this.applyScroll();
  }

  /** Redraw one row's bar at the given y. */
  private drawBar(
    row: {
      milestone: (typeof MILESTONES)[number];
      reached: number;
      progress: number;
      bar: Phaser.GameObjects.Graphics;
    },
    y: number,
  ): void {
    const rect = rowRect(0);
    const barWidth = 210;
    const barX = rect.x + rect.w - barWidth - 14;
    const barY = y + rect.h / 2 - 5;
    const bar = row.bar;
    bar.clear();
    bar.fillStyle(0x1c1436, 1);
    bar.fillRect(barX, barY, barWidth, 10);
    bar.fillStyle(row.reached > 0 ? 0xffd166 : 0x19e3d0, 1);
    bar.fillRect(barX, barY, Math.round(barWidth * row.progress), 10);
    bar.lineStyle(1, 0xffffff, 0.2);
    bar.strokeRect(barX, barY, barWidth, 10);

    // Tier pips: one dot per tier, filled when earned.
    row.milestone.tiers.forEach((_tier, tierIndex) => {
      const dotX = barX + barWidth - 8 - (row.milestone.tiers.length - 1 - tierIndex) * 14;
      const filled = tierIndex < row.reached;
      bar.fillStyle(filled ? 0xffd166 : 0x3a2d5c, 1);
      bar.fillCircle(dotX, barY + 5, 4);
    });
  }

  private buildSummary(stats: ReturnType<typeof statsFor>): void {
    const earned = earnedMap(stats);
    const tiers = earnedTierCount(earned);
    const total = totalTierCount();

    this.add
      .rectangle(
        SUMMARY_LEFT + SUMMARY_WIDTH / 2,
        SUMMARY_TOP + 125,
        SUMMARY_WIDTH,
        250,
        0x100828,
        0.92,
      )
      .setStrokeStyle(2, 0x19e3d0, 0.45)
      .setDepth(DEPTH.overlay);

    this.add
      .text(SUMMARY_LEFT + SUMMARY_WIDTH / 2, SUMMARY_TOP + 12, 'YOUR RECORD', {
        fontFamily: GAME.PIXEL,
        fontSize: '12px',
        color: '#ffc857',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.overlay);

    const lines = [
      `Levels cleared   ${stats.levelsCleared}`,
      `Channels done    ${stats.channelsCompleted}`,
      `Stars            ${stats.stars}`,
      `Coins            ${stats.coins}`,
      `Stomps           ${stats.stomps}`,
      `Gates opened     ${stats.gatesOpened}`,
      `No-death clears  ${stats.noDeathClears}`,
      `Par clears       ${stats.parClears}`,
    ];

    this.add
      .text(SUMMARY_LEFT + 16, SUMMARY_TOP + 40, lines.join('\n'), {
        fontFamily: GAME.TERM,
        fontSize: '14px',
        color: '#dbe7ff',
        lineSpacing: 4,
      })
      .setOrigin(0, 0)
      .setDepth(DEPTH.overlay);

    this.add
      .text(SUMMARY_LEFT + SUMMARY_WIDTH / 2, SUMMARY_TOP + 196, `${tiers} / ${total} tiers`, {
        fontFamily: GAME.PIXEL,
        fontSize: '13px',
        color: '#19e3d0',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.overlay);
  }

  private buildFooter(): void {
    const footer = footerRect();
    this.add
      .rectangle(GAME.WIDTH / 2, footer.y + footer.h / 2, footer.w, footer.h, 0x05020e, 0.9)
      .setDepth(DEPTH.overlay);
    this.add
      .text(GAME.WIDTH / 2, footer.y + footer.h / 2, FOOTER_HINT, {
        fontFamily: GAME.TERM,
        fontSize: '15px',
        color: '#eaf3ff',
        stroke: '#05020e',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);
  }

  private scrollBy(delta: number): void {
    playSfx('sfx_click', 0.25);
    this.scroll = Math.max(0, this.scroll + delta);
    this.applyScroll();
  }

  /** Move the rows up by the scroll offset. */
  private applyScroll(): void {
    const step = 52;
    this.rows.forEach((row) => {
      const y = row.rowY - this.scroll * step;
      row.name.y = y + 6;
      row.detail.y = y + 24;
      row.icon.y = y + 23;
      this.drawBar(row, y);
    });
  }
}
