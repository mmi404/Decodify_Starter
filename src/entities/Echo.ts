import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import { ECHO_FADE_MS, ECHO_LIFE_MS } from '@/systems/lag';
import type { GameScene } from '@/scenes/GameScene';

/**
 * An Echo: the decoy of the courier that an Echo Cache leaves behind.
 *
 * It is a picture of the courier, drawn in the three lagging colours and
 * made translucent, so it reads as "you, a moment ago". It does not move and
 * it cannot be touched: it is bait for the Lag Drone, nothing more.
 *
 * It fades in, holds, then fades away. The life is short enough that a stale
 * echo cannot lure the drone away forever.
 */
export class Echo extends Phaser.GameObjects.Container {
  /** The clock the echo was dropped at, in ms. */
  readonly bornAt: number;

  private readonly halves: Phaser.GameObjects.Image[] = [];

  constructor(scene: GameScene, x: number, y: number, bornAt: number) {
    super(scene);
    this.bornAt = bornAt;
    scene.add.existing(this);
    this.setDepth(DEPTH.effects);
    this.setPosition(x, y);

    // Two copies of the hero, one per colour, slightly offset: the classic
    // split-colour lag look.
    const red = scene.add.image(-3, 0, TEX.hero, 0).setTint(0xff3d8b);
    const cyan = scene.add.image(3, 0, TEX.hero, 0).setTint(0x19e3d0);
    const white = scene.add.image(0, 0, TEX.hero, 0).setAlpha(0.5);
    this.halves.push(red, cyan, white);
    this.add(red);
    this.add(cyan);
    this.add(white);

    this.setAlpha(0);
    // Fade in quickly, hold, then fade out and die.
    scene.tweens.add({
      targets: this,
      alpha: 0.75,
      duration: ECHO_FADE_MS,
      ease: 'Sine.easeOut',
    });
    scene.tweens.add({
      targets: this,
      alpha: 0,
      delay: ECHO_LIFE_MS - ECHO_FADE_MS * 2,
      duration: ECHO_FADE_MS,
      ease: 'Sine.easeIn',
      onComplete: () => this.destroy(),
    });

    // The echo jitters a little, so it reads as a bad copy of the picture.
    scene.tweens.add({
      targets: this,
      x: x + 3,
      duration: 90,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  /** True while the echo is still alive. */
  isAlive(now: number): boolean {
    return now - this.bornAt < ECHO_LIFE_MS && this.active;
  }
}
