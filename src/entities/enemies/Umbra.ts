import { TEX } from '@/core/textures';
import { playSfx } from '@/core/sfx';
import { bus } from '@/core/EventBus';
import { Enemy } from '@/entities/Enemy';
import { UmbraBrain, type UmbraVisibility } from '@/systems/umbra';
import type { GameScene } from '@/scenes/GameScene';

/**
 * The Umbra: the Signal Blackout enemy.
 *
 * A thing that only exists in the dark. One rule, in two halves:
 *
 *  - in the **dark** it is invisible and harmless
 *  - in the **light** it is visible and dangerous
 *
 * The courier chooses when the light is on, so an Umbra is never an unfair
 * hit: it was on screen when it touched them. A flare is the resource — light
 * the room, see what is in it, deal with it, let the flare die.
 *
 * It is an ordinary enemy otherwise: it hurts when you touch it from the
 * side, and it can be stomped from above — but only while it is lit.
 *
 * The decisions live in `src/systems/umbra.ts`; this class is the body.
 */
export class Umbra extends Enemy {
  /** The brain that decides whether the Umbra is lit. */
  readonly brain = new UmbraBrain();

  /** The visibility the Umbra had last frame, so the sound plays once. */
  private lastVisibility: UmbraVisibility = 'hidden';

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.umbra, 0);
    this.kind = 'umbra';
    this.points = 300;

    // The game scene collides and overlaps the enemies group, so the Umbra
    // has to be in it: otherwise the courier cannot reach it.
    scene.groups.enemies.add(this);
    // Group defaults are applied on add, so configure the body afterwards.
    this.body.setSize(22, 24);
    this.body.setOffset(5, 6);
    this.body.setAllowGravity(false);
    this.body.setImmovable(false);
    this.body.setVelocity(0, 0);
    this.speed = 0;

    // It starts hidden: nothing in the level is visible until the light is on.
    this.setVisible(false);
    this.setAlpha(0);
  }

  /**
   * True when the Umbra is hidden in the dark.
   *
   * A hidden Umbra cannot hurt the courier: it is not there as far as the
   * courier is concerned. Only a *lit* one is a threat.
   */
  get harmless(): boolean {
    return this.brain.current === 'hidden';
  }

  protected tick(_time: number, _delta: number): void {
    const scene = this.scene as GameScene;
    const player = scene.player;
    if (!player) return;

    const result = this.brain.update(
      { x: player.x, y: player.y },
      { x: this.x, y: this.y },
      scene.flareReading(),
    );

    if (result.visibility !== this.lastVisibility) {
      this.onVisibilityChange(result.visibility);
      this.lastVisibility = result.visibility;
    }

    // A hidden Umbra is not drawn at all. A lit one is drawn at full
    // strength, so it is never a smudge the courier has to squint at.
    this.setVisible(result.visibility === 'lit');
    this.setAlpha(result.visibility === 'lit' ? 1 : 0);
    this.setFrame(result.visibility === 'lit' ? 1 : 0);

    this.body.setVelocity(result.vx, 0);
    if (result.vx !== 0) this.setFlipX(result.vx < 0);
  }

  /** React to a new visibility: the sound and the tell. */
  private onVisibilityChange(visibility: UmbraVisibility): void {
    if (visibility === 'lit') {
      playSfx('sfx_umbra', 0.35);
      // The Umbra has come out of the dark: this is the moment to warn the
      // player about the new enemy.
      bus.emit('umbra:near', { x: this.x, y: this.y });
    }
  }
}
