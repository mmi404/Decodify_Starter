import type Phaser from 'phaser';
import { GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import { playSfx } from '@/core/sfx';
import { Walker } from '@/entities/enemies/Walker';
import { blinkTarget } from '@/systems/blink';
import type { GameScene } from '@/scenes/GameScene';

const CYCLE_MS = 2400;
const TELEGRAPH_MS = 450;
const AFTERIMAGE_MS = 300;

/**
 * A walker that glitches forward: it patrols, then every ~2.4 s it flickers
 * for 450 ms and blinks up to two tiles ahead, leaving a fading after-image.
 */
export class GlitchWalker extends Walker {
  /** Scene-clock time the current patrol cycle began (-1 = not started). */
  private cycleStart = -1;
  private telegraphing = false;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y);
    this.kind = 'glitch';
    this.setTexture(TEX.glitchWalker, 0);
    this.points = 200;
    this.speed = 70;
    if (!scene.anims.exists('glitch-walk')) {
      scene.anims.create({
        key: 'glitch-walk',
        frames: [
          { key: TEX.glitchWalker, frame: 0 },
          { key: TEX.glitchWalker, frame: 1 },
        ],
        frameRate: 6,
        repeat: -1,
      });
    }
    this.play('glitch-walk');
  }

  protected override tick(time: number, delta: number): void {
    if (this.cycleStart < 0) this.cycleStart = time;
    const elapsed = time - this.cycleStart;

    if (elapsed >= CYCLE_MS + TELEGRAPH_MS) {
      this.blink();
      this.telegraphing = false;
      this.clearTint();
      this.setAlpha(1);
      this.cycleStart = time;
      return;
    }

    if (elapsed >= CYCLE_MS) {
      this.telegraphing = true;
      this.setVelocityX(0);
      this.setAlpha(0.45 + Math.random() * 0.55);
      this.setTint(Math.floor(time / 60) % 2 === 0 ? 0x00f0ff : 0xff2e93);
      return;
    }

    super.tick(time, delta);
  }

  private blink(): void {
    if (!this.alive) return;
    const scene = this.scene as GameScene;
    const dir: 1 | -1 = this.dir > 0 ? 1 : -1;
    // Closed cipher gates are not in the tile grid, so treat their bodies as
    // walls too: a glitch walker must never blink through a locked gate.
    const closedGateAt = (px: number, py: number): boolean =>
      scene.groups.gates.getChildren().some((child) => {
        const body = (child as Phaser.GameObjects.Rectangle).body as Phaser.Physics.Arcade.StaticBody | null;
        return !!body && body.enable && px >= body.left && px <= body.right && py >= body.top && py <= body.bottom;
      });
    const target = scene.level
      ? blinkTarget(
          this.x,
          this.body.bottom,
          dir,
          GAME.TILE_SIZE,
          (px, py) => scene.level.isSolidAt(px, py) || closedGateAt(px, py),
          2,
          // A plank is something to land on, not a wall.
          (px, py) => scene.level.hasFloorAt(px, py),
        )
      : null;

    if (target === null) {
      this.dir = -dir;
      this.setFlipX(this.dir > 0);
      return;
    }

    const ghost = scene.add
      .sprite(this.x, this.y, this.texture.key, this.frame.name)
      .setFlipX(this.flipX)
      .setTint(0x00f0ff)
      .setAlpha(0.5)
      .setDepth(this.depth - 1);
    scene.tweens.add({
      targets: ghost,
      alpha: 0,
      duration: AFTERIMAGE_MS,
      onComplete: () => ghost.destroy(),
    });

    this.body.reset(target, this.y);
    playSfx('sfx_blink', 0.35);
  }

  /** True while the flicker warning is showing (handy for tests/debug). */
  get isTelegraphing(): boolean {
    return this.telegraphing;
  }
}
