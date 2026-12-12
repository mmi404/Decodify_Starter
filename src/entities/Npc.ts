import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

export interface NpcOptions {
  name: string;
  lines: string[];
  /** Optional texture key. Defaults to the built-in robot. */
  texture?: string;
}

/**
 * A friendly NPC with a speech bubble.
 *
 * This is the smallest possible "my own content" example: give it a name and
 * some lines in level JSON and it is alive. See docs/CHALLENGES.md.
 */
export class Npc extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.StaticBody;

  readonly npcName: string;
  private lines: string[];
  private lineIndex = 0;
  private nextTalkAt = 0;
  private bubble?: Phaser.GameObjects.Text;
  private label: Phaser.GameObjects.Text;

  constructor(scene: GameScene, x: number, y: number, options: NpcOptions) {
    super(scene, x, y, options.texture ?? TEX.npc);
    this.npcName = options.name;
    this.lines = options.lines.length > 0 ? options.lines : ['...'];

    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.setDepth(DEPTH.npcs);
    this.body.setSize(26, 28);
    this.body.setOffset(3, 4);
    scene.groups.npcs.add(this);

    this.label = scene.add
      .text(x, y + 19, this.npcName, {
        fontFamily: GAME.FONT,
        fontSize: '11px',
        color: '#dbe7ff',
      })
      .setOrigin(0.5, 0)
      .setDepth(DEPTH.npcs);

    this.once('destroy', () => {
      this.label.destroy();
      this.bubble?.destroy();
    });
  }

  /**
   * Replace the dialogue and restart at the first line.
   *
   * Use this for dynamic dialogue: give the NPC fallback lines in level JSON,
   * then swap in generated lines when (and if) they arrive. See docs/AI.md.
   */
  setLines(lines: string[]): void {
    if (lines.length === 0) return;
    this.lines = lines;
    this.lineIndex = 0;
  }

  /** Show the next line. Ignored if the player is still reading. */
  talk(time: number): void {
    if (time < this.nextTalkAt) return;
    this.nextTalkAt = time + 1200;

    const line = this.lines[this.lineIndex % this.lines.length];
    this.lineIndex += 1;
    this.showBubble(line);
  }

  private showBubble(line: string): void {
    this.bubble?.destroy();

    const bubble = this.scene.add
      .text(this.x, this.y - 24, line, {
        fontFamily: GAME.TERM,
        fontSize: '20px',
        color: '#0d1117',
        backgroundColor: '#f4f8ff',
        padding: { x: 8, y: 6 },
        align: 'center',
        wordWrap: { width: 200 },
      })
      .setOrigin(0.5, 1)
      // Above the blackout: a caption has to stay readable in the dark.
      .setDepth(DEPTH.caption)
      .setAlpha(0);

    this.bubble = bubble;

    this.scene.tweens.add({
      targets: bubble,
      alpha: 1,
      y: bubble.y - 6,
      duration: 140,
      ease: 'Back.easeOut',
    });

    // Ask the advisor popup to keep clear of this caption. The popup sits on
    // top of the game, so without this a caption near the left edge of the
    // screen would be hidden behind Puku's speech bubble.
    this.publishAvoid(bubble);

    this.scene.time.delayedCall(3600, () => {
      if (this.bubble !== bubble) return;
      this.scene.tweens.add({
        targets: bubble,
        alpha: 0,
        duration: 200,
        onComplete: () => {
          if (this.bubble === bubble) this.bubble = undefined;
          bubble.destroy();
          this.publishAvoid(null);
        },
      });
    });
  }

  /**
   * Tells the advisor popup which part of the screen the caption is on.
   *
   * The rect is in screen pixels, so the world position has to be run
   * through the camera first.
   */
  private publishAvoid(bubble: Phaser.GameObjects.Text | null): void {
    if (!bubble) {
      bus.emit('advisor:avoid', { rect: null });
      return;
    }
    const cam = this.scene.cameras.main;
    const bounds = bubble.getBounds();
    const worldView = cam.worldView;
    bus.emit('advisor:avoid', {
      rect: {
        x: bounds.x - worldView.x,
        y: bounds.y - worldView.y,
        w: bounds.width,
        h: bounds.height,
      },
    });
  }
}
