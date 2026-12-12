import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import {
  GATE_ARROWS,
  GATE_KEYS,
  GATE_STEP_MS,
  SequenceGate as GateRule,
  type GateInput,
} from '@/systems/sequenceGate';
import type { GameScene } from '@/scenes/GameScene';

/**
 * The Sequence Gate: the Signal Blackout blocker.
 *
 * A dead broadcast door. It shows a short sequence of arrows, and the courier
 * has to **repeat it** — the same arrows, in the same order — to open it.
 *
 * The arrows are drawn on the gate itself, one at a time, and each arrow the
 * courier presses lights up in turn. Get it right and the door slides open;
 * get it wrong and the sequence starts again from the beginning.
 *
 * The rule lives in `src/systems/sequenceGate.ts`; this class is the body.
 *
 * JSON:
 * `{ "type": "block.sequence", "x": 20, "y": 14, "w": 1, "h": 3, "sequence": "up,down,up" }`
 * (x, y) is the TOP-LEFT tile; the gate covers `w` × `h` tiles.
 */
export class SequenceGate extends Phaser.GameObjects.Container {
  /** The gate's pixel rect, for the overlap and the body. */
  readonly rect: { x: number; y: number; w: number; h: number };

  /** The solid body that lives in the scene's sequence group. */
  readonly solid: Phaser.GameObjects.Rectangle;

  /** The rule: the sequence and how far the courier has got through it. */
  readonly rule: GateRule;

  /** The arrow text drawn on the gate. */
  private label: Phaser.GameObjects.Text;

  /** The panel behind the label, so the arrows are readable in the dark. */
  private panel: Phaser.GameObjects.Graphics;

  /**
   * A copy of the arrows that sits above the blackout.
   *
   * The gate itself is drawn under the dark, so a gate that is far away is
   * only a shape in the gloom. When the courier walks up to a gate to answer
   * it, this copy is drawn above the dark instead, so the arrows are always
   * readable exactly when the courier has to read them.
   */
  private readout?: { panel: Phaser.GameObjects.Graphics; label: Phaser.GameObjects.Text };

  /** True when the readable copy is on screen. */
  private readable = false;

  /** Which arrow is lit right now, or -1 when none is. */
  private litIndex = -1;

  /** How long the lit arrow stays lit, in milliseconds. */
  private litFor = 0;

  constructor(scene: GameScene, left: number, top: number, w: number, h: number, sequence: readonly GateInput[]) {
    const size = GAME.TILE_SIZE;
    // w and h are TILES, not pixels: the gate covers a w × h block of tiles.
    const width = w * size;
    const height = h * size;
    super(scene, left + width / 2, top + height / 2);
    this.rect = { x: left, y: top, w: width, h: height };
    this.rule = new GateRule(sequence);

    scene.add.existing(this);
    this.setDepth(DEPTH.platforms);

    // The door itself: a run of tiles.
    this.add(scene.add.tileSprite(0, 0, width, height, TEX.sequenceGate));

    // The panel the arrows are drawn on, in the middle of the door.
    this.panel = scene.add.graphics();
    this.add(this.panel);

    // The arrows. The container is at the middle of the gate, so the label is
    // centred on the container's own origin.
    this.label = scene.add
      .text(0, 0, '', {
        fontFamily: GAME.PIXEL,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#ffb347',
      })
      .setOrigin(0.5);
    this.add(this.label);

    // The solid body. It is present until the gate opens.
    this.solid = scene.add.rectangle(left + width / 2, top + height / 2, width, height, 0, 0);
    this.solid.setData('owner', this);
    scene.physics.add.existing(this.solid, true);
    scene.groups.sequenceGates.add(this.solid);

    this.draw();
  }

  /** The centre of the gate, in pixels. */
  get center(): { x: number; y: number } {
    return { x: this.rect.x + this.rect.w / 2, y: this.rect.y + this.rect.h / 2 };
  }

  /**
   * Feed an arrow press to the gate.
   *
   * Returns what the gate did: `open`, `step`, `reset` or `done`.
   */
  press(input: GateInput): 'open' | 'step' | 'reset' | 'done' {
    const result = this.rule.press(input);
    if (result === 'open') {
      this.openUp();
    } else if (result === 'reset') {
      // A wrong arrow: the sequence starts again, so nothing is lit.
      this.litIndex = -1;
      this.litFor = 0;
      this.draw();
    } else if (result === 'step') {
      this.litIndex = this.rule.matched - 1;
      this.litFor = GATE_STEP_MS;
      this.draw();
    }
    return result;
  }

  /** Let the lit arrow fade out. */
  tick(delta: number): void {
    if (this.litIndex < 0) return;
    this.litFor -= delta;
    if (this.litFor > 0) return;
    this.litIndex = -1;
    this.draw();
  }

  /** True when the gate is open and the courier can walk through. */
  get isOpen(): boolean {
    return this.rule.isOpen;
  }

  /** The arrows the gate is showing. */
  get sequence(): readonly GateInput[] {
    return this.rule.pattern;
  }

  /** The door slides open: the solid body goes away and the panel fades. */
  private openUp(): void {
    this.litIndex = -1;
    this.label.setText('');
    this.panel.clear();
    this.readout?.panel.clear();
    this.readout?.label.setText('');
    const body = this.solid.body as Phaser.Physics.Arcade.StaticBody;
    body.checkCollision.none = true;
    this.solid.setVisible(false);
    // The door itself fades out, so the courier can see they got it right.
    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      duration: 320,
      onComplete: () => this.setVisible(false),
    });
  }

  /**
   * Draw the arrows.
   *
   * The whole sequence is shown at once, so the courier can read it, and the
   * arrow they are on right now is bright while the rest are dim.
   */
  private draw(): void {
    const pattern = this.rule.pattern;
    const g = this.panel;
    g.clear();

    if (pattern.length === 0) return;

    // The panel behind the arrows.
    const panelW = pattern.length * 22 + 8;
    const panelH = 30;
    g.fillStyle(0x0d0b10, 0.88);
    g.fillRect(-panelW / 2, -panelH / 2, panelW, panelH);
    g.lineStyle(1, 0xffb347, 0.55);
    g.strokeRect(-panelW / 2, -panelH / 2, panelW, panelH);

    // The arrows, with the current one bright. Each arrow carries its number
    // underneath, so the mapping from arrow to key is on the screen.
    const text = pattern
      .map((input, index) => {
        const arrow = index === this.litIndex ? GATE_ARROWS[input] : '·';
        return `${arrow}${GATE_KEYS[input]}`;
      })
      .join(' ');
    this.label.setText(text);
    this.label.setColor(this.litIndex >= 0 ? '#fff3c4' : '#ffb347');
    this.drawReadout(text, panelW, panelH);
  }

  /**
   * Draws the readable copy of the arrows, above the blackout.
   *
   * It is drawn in world space at the middle of the gate, so it sits exactly
   * where the dim copy underneath it is.
   */
  private drawReadout(text: string, panelW: number, panelH: number): void {
    if (!this.readable) return;
    const readout = this.readout;
    if (!readout) return;

    const x = this.center.x;
    const y = this.center.y;

    readout.panel.clear();
    readout.panel.fillStyle(0x0d0b10, 0.92);
    readout.panel.fillRect(x - panelW / 2, y - panelH / 2, panelW, panelH);
    readout.panel.lineStyle(1, 0xffb347, 0.7);
    readout.panel.strokeRect(x - panelW / 2, y - panelH / 2, panelW, panelH);

    readout.label.setText(text);
    readout.label.setColor(this.litIndex >= 0 ? '#fff3c4' : '#ffb347');
    readout.label.setPosition(x, y);
  }

  /**
   * Shows or hides the readable copy of the arrows.
   *
   * The scene calls this when the courier is close enough to answer the gate.
   */
  setReadable(readable: boolean): void {
    if (this.readable === readable) return;
    this.readable = readable;

    if (readable) {
      if (!this.readout) {
        const scene = this.scene as GameScene;
        const panel = scene.add.graphics().setDepth(DEPTH.caption);
        const label = scene.add
          .text(this.center.x, this.center.y, '', {
            fontFamily: GAME.PIXEL,
            fontSize: '18px',
            fontStyle: 'bold',
            color: '#ffb347',
          })
          .setOrigin(0.5)
          .setDepth(DEPTH.caption);
        this.readout = { panel, label };
      }
      this.readout.panel.setVisible(true);
      this.readout.label.setVisible(true);
      this.draw();
      return;
    }

    this.readout?.panel.setVisible(false);
    this.readout?.label.setVisible(false);
  }

  override destroy(fromScene?: boolean): void {
    this.solid?.destroy();
    this.readout?.panel.destroy();
    this.readout?.label.destroy();
    this.readout = undefined;
    super.destroy(fromScene);
  }
}
