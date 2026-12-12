import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import {
  AdvisorQueue,
  DEFAULT_QUEUE_OPTIONS,
  type AdvisorLine,
  type AdvisorMood,
  type AdvisorQueueOptions,
} from '@/ai/advisorQueue';
import { PUKU_MOODS, PUKU_PORTRAIT_SIZE, TEX } from '@/core/textures';
import {
  BOTTOM,
  BUBBLE_GAP,
  BUBBLE_H,
  BUBBLE_W,
  LEFT,
  PORTRAIT_PX,
  bottomFor,
  bubbleRect,
  hitArea,
} from '@/ui/advisorLayout';

/**
 * Puku's advisor popup: a big mascot portrait that bounces in from the
 * bottom-left with a speech bubble, a "PUKU" name tag and typewriter text.
 *
 * Rules this class keeps:
 *  - it never pauses the game and never grabs the keyboard;
 *  - only one popup exists at a time (the queue decides what shows);
 *  - the bubble leaves by itself once the line had its read time, or when
 *    the player clicks it;
 *  - it stays clear of the touch buttons, the HUD counters, the par timer
 *    and the level hint toast;
 *  - it stays on the left of the screen and sits above the floor, so it never
 *    covers the courier, the doors or the enemies;
 *  - it lifts out of the way when an NPC caption is showing.
 *
 * The queue, priority and timing maths live in `src/ai/advisorQueue.ts`
 * (Phaser-free, unit tested). This class only draws what it is told.
 */

/** Milliseconds per typed character. */
const TYPE_MS = 22;
/** Extra delay after typing before the bubble may be dismissed by the timer. */
const READ_PAD_MS = 900;

export interface AdvisorPopupOptions {
  /** Called when a line is shown, so the scene can play a sound. */
  onShow?: (line: AdvisorLine) => void;
  /**
   * Overrides the queue timings.
   *
   * The popup leaves by itself once a line had its read time. A test that
   * wants to check what a *click* does has to keep the self-dismissal out of
   * the way, so it can pass a long `minReadMs`.
   */
  queue?: Partial<AdvisorQueueOptions>;
}

export class AdvisorPopup {
  /** The queue that decides which line is on screen. */
  readonly queue: AdvisorQueue;

  private scene: Phaser.Scene;
  private root: Phaser.GameObjects.Container;
  private portrait: Phaser.GameObjects.Image;
  private bubble: Phaser.GameObjects.Graphics;
  private nameTag: Phaser.GameObjects.Text;
  private body: Phaser.GameObjects.Text;
  private badge: Phaser.GameObjects.Text;

  /** The line currently drawn, if any. */
  private shown: AdvisorLine | undefined;
  /** Full text of the line being typed. */
  private fullText = '';
  /** How many characters are visible. */
  private typedChars = 0;
  /** Accumulated typing time, in ms. */
  private typeAcc = 0;
  /** True once the typewriter reached the end of the line. */
  private typed = false;
  /** True while the popup is frozen (the game is paused). */
  private frozen = false;
  /** True while the popup is on its way in or out. */
  private animating = false;
  /** Optional hook the scene uses to play a sound when a line goes up. */
  private onShow?: (line: AdvisorLine) => void;
  /**
   * The bottom of the popup on screen.
   *
   * The popup is always on the left. It is lifted clear of the floor, so it
   * never covers the courier, the doors or the enemies, and it is lifted
   * further when an NPC caption is showing.
   */
  private bottom: number = BOTTOM;
  /** The screen area an NPC caption is using, if one is showing. */
  private avoid: { x: number; y: number; w: number; h: number } | null = null;

  constructor(scene: Phaser.Scene, options: AdvisorPopupOptions = {}) {
    this.scene = scene;
    this.queue = new AdvisorQueue(() => Date.now(), {
      ...DEFAULT_QUEUE_OPTIONS,
      ...options.queue,
    });

    this.bubble = scene.add.graphics();
    this.portrait = scene.add.image(LEFT, this.bottom, TEX.pukuPortrait, 0).setOrigin(0, 1);
    this.portrait.setDisplaySize(PORTRAIT_PX, PORTRAIT_PX);
    // A soft rim so the portrait reads against any channel backdrop.
    this.portrait.setTint(0xffffff);

    this.nameTag = scene.add
      .text(0, 0, 'PUKU', {
        fontFamily: GAME.PIXEL,
        fontSize: '11px',
        color: '#0b0716',
        backgroundColor: '#ffc857',
        padding: { x: 7, y: 4 },
      })
      .setOrigin(0, 1);

    this.badge = scene.add
      .text(0, 0, 'TAPE', {
        fontFamily: GAME.PIXEL,
        fontSize: '8px',
        color: '#0b0716',
        backgroundColor: '#9a8fb8',
        padding: { x: 5, y: 3 },
      })
      .setOrigin(1, 1);

    this.body = scene.add
      .text(0, 0, '', {
        fontFamily: GAME.TERM,
        fontSize: '19px',
        color: '#f4ecff',
        wordWrap: { width: BUBBLE_W - 34 },
        lineSpacing: 4,
      })
      .setOrigin(0, 0);

    this.root = scene.add
      .container(0, 0, [this.bubble, this.portrait, this.nameTag, this.badge, this.body])
      .setDepth(DEPTH.hud + 4)
      .setScrollFactor(0)
      .setAlpha(0)
      .setVisible(false);

    this.layout();

    // Clicking or tapping the popup sends Puku on his way. The hit area is
    // the popup's own box, so a click anywhere else on screen is ignored.
    this.applyHitArea();
    this.root.on('pointerdown', () => this.dismiss());

    this.onShow = options.onShow;
  }

  /* ------------------------------------------------------------- layout */

  private layout(): void {
    const bottom = this.bottom;
    const bubbleX = LEFT + PORTRAIT_PX + BUBBLE_GAP;
    const bubbleY = bottom - BUBBLE_H;
    const bubbleW = BUBBLE_W;
    const x = bubbleX;

    this.bubble.clear();
    // Bubble body.
    this.bubble.fillStyle(0x0b0716, 0.9);
    this.bubble.fillRoundedRect(x, bubbleY, bubbleW, BUBBLE_H, 16);
    this.bubble.lineStyle(2, 0xffc857, 0.85);
    this.bubble.strokeRoundedRect(x, bubbleY, bubbleW, BUBBLE_H, 16);
    // Tail pointing at Puku: on the near edge of the bubble, next to him.
    this.bubble.fillStyle(0x0b0716, 0.9);
    this.bubble.fillTriangle(x + 2, bubbleY + 18, x + 2, bubbleY + 52, x - 14, bubbleY + 40);
    this.bubble.lineStyle(2, 0xffc857, 0.85);
    this.bubble.strokeTriangle(x + 2, bubbleY + 18, x + 2, bubbleY + 52, x - 14, bubbleY + 40);

    this.portrait.setPosition(LEFT, bottom);
    this.portrait.setOrigin(0, 1);

    this.nameTag.setPosition(x + 14, bubbleY + 2);
    this.badge.setPosition(x + bubbleW - 12, bubbleY + 2);
    this.body.setPosition(x + 17, bubbleY + 16);

    this.applyHitArea();
  }

  /** Rebuilds the click area so it always matches the drawn popup. */
  private applyHitArea(): void {
    const area = hitArea(this.bottom);
    this.root.setSize(area.w, area.h);
    const rect = new Phaser.Geom.Rectangle(area.x, area.y, area.w, area.h);
    if (this.root.input) {
      // `setInteractive` keeps the first hit area on an object that already
      // has input, so the area is moved by hand when the popup lifts.
      this.root.input.hitArea = rect;
      this.root.input.cursor = 'pointer';
      return;
    }
    this.root.setInteractive(rect, Phaser.Geom.Rectangle.Contains);
  }

  /**
   * Remembers the screen area an NPC caption is using.
   *
   * The popup lifts out of the way of the caption: it stays on the left, but
   * it moves up until it is clear of the caption. The popup is redrawn
   * straight away, so there is never a frame where the two overlap.
   */
  setAvoid(rect: { x: number; y: number; w: number; h: number } | null): void {
    this.avoid = rect;
    this.setBottom(bottomFor(rect));
  }

  /** The bottom of the popup on screen right now. */
  getBottom(): number {
    return this.bottom;
  }

  /**
   * Where the speech bubble is on screen, in game pixels.
   *
   * The bubble is a Graphics object, which has no bounds of its own, so the
   * box is worked out from the layout instead.
   */
  getBubbleRect(): { x: number; y: number; w: number; h: number } {
    return bubbleRect(this.bottom);
  }

  /** Lifts or lowers the popup and redraws it. */
  private setBottom(bottom: number): void {
    if (this.bottom === bottom) return;
    this.bottom = bottom;
    this.layout();
    // The portrait hops back to the new baseline, so it never drifts.
    this.scene.tweens.killTweensOf(this.portrait);
    this.portrait.y = bottom;
  }

  /* -------------------------------------------------------------- show */

  /** Offers a line to the popup. Returns true when it goes on screen now. */
  push(line: AdvisorLine): boolean {
    const shown = this.queue.push(line);
    if (shown && shown !== this.shown) this.begin(shown);
    return shown !== undefined;
  }

  private begin(line: AdvisorLine): void {
    this.shown = line;
    this.fullText = line.text;
    this.typedChars = 0;
    this.typeAcc = 0;
    this.typed = false;

    // Settle the height before the popup comes up, so Puku never hops about
    // while he is speaking.
    this.setBottom(bottomFor(this.avoid));

    this.portrait.setFrame(PUKU_MOODS.indexOf(line.mood as AdvisorMood));
    this.body.setText('');
    this.badge.setText(line.source === 'live' ? 'LIVE' : 'TAPE');
    this.badge.setBackgroundColor(line.source === 'live' ? '#ff3d8b' : '#9a8fb8');
    this.badge.setColor(line.source === 'live' ? '#ffffff' : '#0b0716');

    this.root.setVisible(true);
    this.animating = true;

    // Slide in from the bottom-left, then bounce.
    this.scene.tweens.killTweensOf(this.root);
    this.root.setAlpha(0);
    this.root.y = 26;
    this.scene.tweens.add({
      targets: this.root,
      alpha: 1,
      duration: 180,
      ease: 'Sine.easeOut',
    });
    this.scene.tweens.add({
      targets: this.root,
      y: { from: 26, to: 0 },
      duration: 520,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.animating = false;
      },
    });
    // A little hop on the portrait itself. The portrait keeps its own
    // bottom-anchored position; only the hop is relative to it.
    this.scene.tweens.killTweensOf(this.portrait);
    this.portrait.y = this.bottom;
    this.scene.tweens.add({
      targets: this.portrait,
      y: { from: this.bottom + 10, to: this.bottom },
      duration: 420,
      ease: 'Back.easeOut',
    });

    this.onShow?.(line);
  }

  /** Takes the popup off the screen right now. */
  dismiss(): void {
    if (!this.shown) return;
    this.queue.dismiss();
    this.hide();
  }

  private hide(): void {
    this.shown = undefined;
    this.fullText = '';
    this.typedChars = 0;
    this.typed = false;
    this.animating = true;
    this.scene.tweens.killTweensOf(this.root);
    this.scene.tweens.add({
      targets: this.root,
      alpha: 0,
      y: 18,
      duration: 220,
      ease: 'Sine.easeIn',
      onComplete: () => {
        this.root.setVisible(false);
        this.animating = false;
      },
    });
  }

  /* ------------------------------------------------------------ update */

  /**
   * Advances the typewriter and lets the queue move on.
   *
   * The popup never pauses the game and never reads the keyboard: it only
   * listens to its own timer and to taps on the bubble.
   */
  update(delta: number): void {
    if (this.frozen) return;

    // The queue may hand us the next line.
    const next = this.queue.update();
    if (next && next !== this.shown) {
      this.begin(next);
      return;
    }

    if (!this.shown || this.animating) return;

    // Typewriter.
    if (!this.typed) {
      this.typeAcc += delta;
      const steps = Math.floor(this.typeAcc / TYPE_MS);
      if (steps > 0) {
        this.typeAcc -= steps * TYPE_MS;
        this.typedChars = Math.min(this.fullText.length, this.typedChars + steps);
        this.body.setText(this.fullText.slice(0, this.typedChars));
        if (this.typedChars >= this.fullText.length) {
          this.typed = true;
          this.queue.markTyped();
          this.body.setText(this.fullText);
        }
      }
      return;
    }

    // The line had its read time and nobody interrupted: Puku leaves.
    if (this.queue.canDismiss() && this.queue.isTyped()) {
      this.queue.dismiss();
      this.hide();
    }
  }

  /** Freezes the popup (game paused) or brings it back. */
  setFrozen(frozen: boolean): void {
    if (this.frozen === frozen) return;
    this.frozen = frozen;
    if (frozen) {
      this.root.setVisible(false);
      this.scene.tweens.killTweensOf(this.root);
      this.scene.tweens.killTweensOf(this.portrait);
    } else {
      this.root.setVisible(Boolean(this.shown));
      this.root.setAlpha(1);
      this.root.y = 0;
      this.portrait.y = this.bottom;
      this.animating = false;
    }
  }

  /** True when a line is on screen. */
  get isShowing(): boolean {
    return this.shown !== undefined;
  }

  /** True once the typewriter has typed the whole line out. */
  get isTyped(): boolean {
    return this.typed;
  }

  /** Removes the popup from the scene. */
  destroy(): void {
    this.scene.tweens.killTweensOf(this.root);
    this.scene.tweens.killTweensOf(this.portrait);
    this.root.destroy();
  }
}

/** Portrait size in the source texture, re-exported for convenience. */
export { PUKU_PORTRAIT_SIZE };
