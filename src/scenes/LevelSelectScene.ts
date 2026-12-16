import Phaser from 'phaser';
import { CHANNEL_LIST, type Channel } from '@/channels/channels';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { playMusic, playSfx } from '@/core/sfx';
import { TEX } from '@/core/textures';
import { beatsPar } from '@/data/parTimes';
import { tipForLevel } from '@/data/guideTips';
import { channelGuide, type ChannelSlot } from '@/levels/worlds';
import { MAX_STARS, starsForLevel } from '@/milestones/progress';
import { formatTime } from '@/utils/time';
import { save } from '@/systems/SaveManager';
import { gameState } from '@/systems/GameState';
import {
  rememberGuidePosition,
  rememberedGuidePosition,
  resolveGuidePosition,
  type GuideEntry,
} from '@/systems/guideMemory';
import { session } from '@/systems/session';
import { addCrtOverlay } from '@/ui/crt';
import { MENU_SETTLE_MS, isSettling, onKeyPress } from '@/ui/keyPress';
import {
  CONFIRM_KEY_EVENTS,
  DOWN_KEY_EVENTS,
  LEFT_KEY_EVENTS,
  RIGHT_KEY_EVENTS,
  UP_KEY_EVENTS,
  onKeys,
} from '@/ui/menuKeys';
import {
  BOOTH_H,
  BOOTH_PORTRAIT_PX,
  BOOTH_W,
  BOOTH_X,
  BOOTH_Y,
  bodyY,
  headlineY,
  headerRect as boothHeaderRect,
  nameplateY,
  portraitRect,
  stationY,
  statusY,
} from '@/ui/boothLayout';
import {
  FOOTER_HINT,
  GRID_LEFT,
  GRID_WIDTH,
  cardRect,
  footerRect,
  headerNameX,
  headerRect,
  pagerRect,
} from '@/ui/levelSelectLayout';
import type { LevelDef } from '@/types';

interface Card {
  slot: ChannelSlot;
  level?: LevelDef;
  container: Phaser.GameObjects.Container;
  frame: Phaser.GameObjects.Rectangle;
  glow: Phaser.GameObjects.Rectangle;
  accent: number;
  col: number;
  row: number;
  locked: boolean;
  /** The slot is empty: "coming soon". */
  empty: boolean;
}

/**
 * Level select, styled as a TV channel guide with Puku coaching
 * from the Signal FM booth.
 *
 * One page per channel: 8 slots, the first 4 on the top row, the next 4 on
 * the bottom row. Left and right walk the slots, up and down change channel.
 */
export class LevelSelectScene extends Phaser.Scene {
  private cards: Card[] = [];
  private selected = 0;
  private channelIndex = 0;
  private starting = false;
  /** The backdrop objects, so they can be replaced when the channel changes. */
  private backdrop: Phaser.GameObjects.GameObject[] = [];
  /** Stops the animations of the backdrop that is being replaced. */
  private disposeBackdropFn?: () => void;
  private tipHeadline!: Phaser.GameObjects.Text;
  private tipStatus!: Phaser.GameObjects.Text;
  private tipBody!: Phaser.GameObjects.Text;
  private tipPanel!: Phaser.GameObjects.Container;
  private channelNumberText!: Phaser.GameObjects.Text;
  private channelNameText!: Phaser.GameObjects.Text;
  private channelBlurbText!: Phaser.GameObjects.Text;
  private pageDots!: Phaser.GameObjects.Text;

  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(data?: GuideEntry): void {
    this.cards = [];
    this.selected = 0;
    this.starting = false;
    playMusic('music_menu');

    // Where to open is the caller's business, not the save's: a migrated
    // save can unlock a level on any channel, and the guide would then open
    // somewhere the player never asked for.
    const position = resolveGuidePosition(data, rememberedGuidePosition());
    rememberGuidePosition(position);
    this.channelIndex = position.channelIndex;
    this.selected = position.slotIndex;

    this.buildBackdrop();
    addCrtOverlay(this);

    // Soft left glass for the card grid.
    const head = headerRect();
    const foot = footerRect();
    this.add
      .rectangle(
        GRID_LEFT + GRID_WIDTH / 2,
        head.y + head.h + (foot.y - head.y - head.h) / 2,
        GRID_WIDTH,
        foot.y - head.y - head.h,
        0x08051a,
        0.72,
      )
      .setStrokeStyle(1, 0xff3d8b, 0.35)
      .setScrollFactor(0)
      .setDepth(DEPTH.background + 1);

    this.buildHeader();
    this.buildPage();
    this.buildDjBooth();
    this.buildFooter();

    // The slot is clamped: `select` wraps around, and an empty channel has
    // no card to select at all.
    this.select(Math.max(0, Math.min(this.selected, this.cards.length - 1)));

    // A direction key held from the game is not a choice made here: `onKeys`
    // ignores its repeats until it has been released (see `menuKeys.ts`).
    onKeys(this, LEFT_KEY_EVENTS, () => this.move(-1));
    onKeys(this, RIGHT_KEY_EVENTS, () => this.move(1));
    onKeys(this, UP_KEY_EVENTS, () => this.changeChannel(-1));
    onKeys(this, DOWN_KEY_EVENTS, () => this.changeChannel(1));
    // The guide has only just opened. A second tap on the title (or a click
    // that came with it) must not start a level before the player has seen it.
    onKeyPress(this, CONFIRM_KEY_EVENTS, () => this.startSelected(), MENU_SETTLE_MS);
    onKeyPress(this, 'keydown-G', () => this.openMilestones(), MENU_SETTLE_MS);
    onKeyPress(this, 'keydown-U', () => {
      if (this.starting) return;
      const ids = channelGuide().flatMap((entry) =>
        entry.slots.flatMap((slot) => (slot.level ? [slot.level.id] : [])),
      );
      save.unlockAll(ids);
      // Restart where the player is: the guide is still on the same channel.
      this.scene.restart({ restore: true });
    }, MENU_SETTLE_MS);
    onKeyPress(this, 'keydown-ESC', () => {
      if (this.starting) return;
      playSfx('sfx_back', 0.4);
      this.scene.start(SCENES.TITLE);
    }, MENU_SETTLE_MS);
    onKeyPress(this, 'keydown', (event) => {
      if (this.starting) return;
      const match = /^Digit([1-8])$/.exec(event.code);
      if (!match) return;
      const index = Number(match[1]) - 1;
      if (index < this.cards.length) {
        this.select(index);
        this.startSelected();
      }
    }, MENU_SETTLE_MS);
    this.cameras.main.fadeIn(220, 0, 0, 0);
  }

  /**
   * Draw the backdrop of the current channel.
   *
   * Every channel has its own scenery, and the guide page shows one channel
   * at a time, so the backdrop is rebuilt when the player changes channel.
   */
  private buildBackdrop(): void {
    this.disposeBackdrop();

    const channel = channelGuide()[this.channelIndex]?.channel;
    const before = this.children.list.length;
    this.disposeBackdropFn = createBackground(this, resolveTheme(channel?.theme), GAME.WIDTH);
    this.backdrop = this.children.list.slice(before);
  }

  /** Remove the backdrop of the previous channel. */
  private disposeBackdrop(): void {
    this.disposeBackdropFn?.();
    this.disposeBackdropFn = undefined;
    for (const object of this.backdrop) object.destroy();
    this.backdrop = [];
  }

  /* ------------------------------------------------------------ header */

  private buildHeader(): void {
    const channel = channelGuide()[this.channelIndex]?.channel ?? CHANNEL_LIST[0]!;

    this.channelNumberText = this.add
      .text(GRID_LEFT, headerRect().y + 6, '', {
        fontFamily: GAME.PIXEL,
        fontSize: '26px',
        color: channel.accentCss,
        stroke: '#05020e',
        strokeThickness: 6,
      })
      .setOrigin(0, 0)
      .setDepth(DEPTH.overlay);

    this.channelNameText = this.add
      .text(GRID_LEFT, headerRect().y + 12, '', {
        fontFamily: GAME.PIXEL,
        fontSize: '22px',
        color: '#f8f4ff',
        stroke: '#05020e',
        strokeThickness: 5,
      })
      .setOrigin(0, 0)
      .setDepth(DEPTH.overlay);

    // The channel blurb sits straight on the backdrop, which is a bright
    // green on CH 01 and near black on CH 05. A dark stroke and a light fill
    // keep it readable on every channel.
    this.channelBlurbText = this.add
      .text(GRID_LEFT, headerRect().y + 52, '', {
        fontFamily: GAME.TERM,
        fontSize: '15px',
        color: '#eaf3ff',
        stroke: '#05020e',
        strokeThickness: 5,
        wordWrap: { width: headerRect().w },
      })
      .setOrigin(0, 0)
      .setDepth(DEPTH.overlay);

    // Channel pager dots: one per channel, the current one filled.
    const pager = pagerRect();
    this.pageDots = this.add
      .text(pager.x + pager.w, pager.y, '', {
        fontFamily: GAME.PIXEL,
        fontSize: '14px',
        color: '#ffc857',
        align: 'right',
      })
      .setOrigin(1, 0)
      .setDepth(DEPTH.overlay);

    this.updateHeader();
  }

  private updateHeader(): void {
    const channel = channelGuide()[this.channelIndex]?.channel ?? CHANNEL_LIST[0]!;
    this.channelNumberText.setText(`CH ${String(channel.number).padStart(2, '0')}`);
    this.channelNumberText.setColor(channel.accentCss);
    this.channelNameText.setText(channel.name.toUpperCase());
    // The name sits clear of the number, whatever the number's width is.
    this.channelNameText.setX(headerNameX(this.channelNumberText.width));
    this.channelBlurbText.setText(channel.blurb);
    this.pageDots.setText(
      CHANNEL_LIST.map((entry, index) =>
        index === this.channelIndex ? '■' : entry.number < channel.number ? '·' : '□',
      ).join(' '),
    );
  }

  /* -------------------------------------------------------------- page */

  /** Rebuild the slot grid for the current channel. */
  private buildPage(): void {
    for (const card of this.cards) card.container.destroy();
    this.cards = [];

    const entry = channelGuide()[this.channelIndex];
    if (!entry) return;

    entry.slots.forEach((slot, index) => {
      this.createCard(slot, index);
    });
  }

  private createCard(slot: ChannelSlot, index: number): void {
    const channel = channelGuide()[this.channelIndex]!.channel;
    const rect = cardRect(slot.slot);
    const level = slot.level;
    const cx = rect.x + rect.w / 2;
    const cy = rect.y + rect.h / 2;

    const unlocked = level ? save.isUnlocked(level.id) : false;
    const dim = unlocked ? 1 : 0.42;

    const glow = this.add.rectangle(0, 0, rect.w + 8, rect.h + 8, channel.accent, 0).setOrigin(0.5);
    const frame = this.add.rectangle(0, 0, rect.w, rect.h, 0x140c2c, 0.96).setOrigin(0.5);
    frame.setStrokeStyle(2, 0xffffff, 0.18);

    const strip = this.add
      .rectangle(0, -rect.h / 2 + 2, rect.w, 5, channel.accent, unlocked ? 1 : 0.3)
      .setOrigin(0.5);

    const label = this.add
      .text(-rect.w / 2 + 8, -rect.h / 2 + 10, `${channel.number}-${slot.slot}`, {
        fontFamily: GAME.TERM,
        fontSize: '15px',
        color: channel.accentCss,
      })
      .setOrigin(0, 0)
      .setAlpha(dim);

    const name = this.add
      .text(0, -rect.h * 0.16, level ? level.name : 'COMING SOON', {
        fontFamily: GAME.PIXEL,
        fontSize: '11px',
        color: level ? (unlocked ? '#ffffff' : '#6a7a90') : '#4a5a70',
        align: 'center',
        lineSpacing: 3,
        wordWrap: { width: rect.w - 20 },
      })
      .setOrigin(0.5);

    const best = level ? save.bestFor(level.id) : undefined;
    const stars = starsForLevel(best);
    const bestLine = best
      ? `best ${best.coins}c · ${best.score}` +
        (best.timeMs !== undefined
          ? ` · ${formatTime(best.timeMs)}${level && beatsPar(level.id, best.timeMs) ? ' ★' : ''}`
          : '')
      : level
        ? 'not played yet'
        : '';
    const stats = this.add
      .text(
        0,
        rect.h * 0.12,
        bestLine,
        {
          fontFamily: GAME.TERM,
          fontSize: '12px',
          color: unlocked ? '#b9c9dd' : '#556274',
          align: 'center',
        },
      )
      .setOrigin(0.5);
    // Long best lines (coins, points, time, par star) shrink to fit the card.
    if (stats.width > rect.w - 12) stats.setScale((rect.w - 12) / stats.width);

    // The star row: three stars, filled by what the player earned.
    const starRow = this.add
      .text(0, rect.h * 0.3, '★'.repeat(stars) + '☆'.repeat(MAX_STARS - stars), {
        fontFamily: GAME.TERM,
        fontSize: '15px',
        color: stars > 0 ? '#ffd166' : '#4a5a70',
      })
      .setOrigin(0.5);

    const badge = this.add
      .text(0, rect.h / 2 - 14, level ? (unlocked ? 'PLAY' : 'LOCKED') : 'SOON', {
        fontFamily: GAME.PIXEL,
        fontSize: '10px',
        color: !level ? '#4a5a70' : unlocked ? '#7ef2d0' : '#c98a8a',
      })
      .setOrigin(0.5);

    const container = this.add.container(cx, cy, [
      glow,
      frame,
      strip,
      label,
      name,
      stats,
      starRow,
      badge,
    ]);
    container.setSize(rect.w, rect.h);
    container.setDepth(DEPTH.overlay);
    container.setInteractive({ useHandCursor: true });

    const cardIndex = this.cards.length;
    container.on('pointerover', () => {
      if (!this.starting) this.select(cardIndex);
    });
    container.on('pointerdown', () => {
      // Same as the keys: the click that opened the guide (and a second click
      // of a double click on the title) is not a choice yet.
      if (this.starting || isSettling(this)) return;
      this.select(cardIndex);
      this.startSelected();
    });

    this.cards.push({
      slot,
      level,
      container,
      frame,
      glow,
      accent: channel.accent,
      col: index % 4,
      row: Math.floor(index / 4),
      locked: level ? !unlocked : false,
      empty: !level,
    });
  }

  /* ------------------------------------------------------------- booth */

  private buildDjBooth(): void {
    const panel = this.add
      .rectangle(0, 0, BOOTH_W, BOOTH_H, 0x100828, 0.92)
      .setStrokeStyle(2, 0x19e3d0, 0.55);

    // The "ON AIR" sign sits in its own band at the top of the booth, clear
    // of Puku's portrait below it.
    const header = this.add
      .text(0, boothHeaderRect().y + boothHeaderRect().h / 2, 'ON AIR', {
        fontFamily: GAME.PIXEL,
        fontSize: '10px',
        color: '#ff3d8b',
      })
      .setOrigin(0.5);

    const liveDot = this.add.circle(
      -34,
      boothHeaderRect().y + boothHeaderRect().h / 2,
      4,
      0xff3d8b,
      1,
    );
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

  /* ------------------------------------------------------------ footer */

  private buildFooter(): void {
    const footer = footerRect();
    this.add
      .rectangle(GAME.WIDTH / 2, footer.y + footer.h / 2, footer.w, footer.h, 0x05020e, 0.88)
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

  /* ---------------------------------------------------------- selection */

  private select(index: number): void {
    if (this.cards.length === 0 || this.starting) return;
    this.selected = (index + this.cards.length) % this.cards.length;
    // Browsing the guide is being somewhere: remember it, so coming back
    // from the milestones page lands on the same channel.
    rememberGuidePosition({ channelIndex: this.channelIndex, slotIndex: this.selected });
    this.cards.forEach((card, i) => {
      const active = i === this.selected;
      card.frame.setStrokeStyle(active ? 3 : 2, active ? card.accent : 0xffffff, active ? 1 : 0.16);
      card.frame.setFillStyle(active ? 0x241a45 : 0x140c2c, 0.96);
      card.glow.setFillStyle(card.accent, active ? 0.18 : 0);
      this.tweens.killTweensOf(card.container);
      this.tweens.add({
        targets: card.container,
        scale: active ? 1.05 : 1,
        duration: 140,
        ease: 'Sine.easeOut',
      });
    });
    this.refreshTip();
  }

  private refreshTip(): void {
    const card = this.cards[this.selected];
    if (!card || !this.tipHeadline || !this.tipBody || !this.tipStatus) return;

    if (!card.level) {
      // An empty slot: say so instead of showing a stale tip.
      this.tweens.killTweensOf([this.tipHeadline, this.tipStatus, this.tipBody]);
      this.tipHeadline.setText('COMING SOON');
      this.tipStatus.setText('');
      this.tipStatus.setVisible(false);
      this.tipBody.setY(bodyY(false));
      this.tipBody.setText(
        'This slot is empty.\nThe crew is still filming it.\nPick another broadcast.',
      );
      this.tweens.add({
        targets: [this.tipHeadline, this.tipStatus, this.tipBody],
        alpha: 1,
        duration: 180,
        ease: 'Sine.easeOut',
      });
      return;
    }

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

  /** Jump to the channel above or below, keeping the same slot when possible. */
  private changeChannel(delta: number): void {
    if (this.starting) return;
    const count = CHANNEL_LIST.length;
    const next = (this.channelIndex + delta + count) % count;
    if (next === this.channelIndex) return;
    playSfx('sfx_click', 0.3);
    this.channelIndex = next;
    this.buildBackdrop();
    this.updateHeader();
    this.buildPage();
    this.select(Math.min(this.selected, this.cards.length - 1));
  }

  /** Open the milestones screen. */
  private openMilestones(): void {
    if (this.starting) return;
    playSfx('sfx_confirm', 0.5);
    this.scene.start(SCENES.MILESTONES);
  }

  /* -------------------------------------------------------------- start */

  private startSelected(): void {
    if (this.starting) return;
    const card = this.cards[this.selected];
    if (!card) return;

    if (card.empty || card.locked) {
      playSfx('sfx_denied', 0.5);
      this.cameras.main.shake(120, 0.004);
      return;
    }

    this.starting = true;
    playSfx('sfx_confirm', 0.5);
    playSfx('sfx_static', 0.35);

    const channel = channelGuide()[this.channelIndex]!.channel;
    // The player is going into this level: this is the channel the guide
    // should reopen on when they come back.
    rememberGuidePosition({ channelIndex: this.channelIndex, slotIndex: this.selected });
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
        `CH ${String(channel.number).padStart(2, '0')}  ·  ${card.level!.name.toUpperCase()}`,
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
      gameState.startRun(card.level!.id);
      this.scene.start(SCENES.GAME, { levelId: card.level!.id });
    });
  }
}
