import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import {
  COVER_RADIUS_PX,
  DARKNESS_ALPHA,
  LIGHT_CORE,
  darknessReading,
  holeDimming,
  type DarknessReading,
} from '@/systems/darkness';
import type { FlareReading } from '@/systems/flare';

/**
 * The darkness the Signal Blackout is played in.
 *
 * This is a thin drawing layer: the rules live in `src/systems/darkness.ts`,
 * and this class only turns them into pixels.
 *
 * How it is drawn, and why:
 *
 * The world is covered by one big square sprite centred on the courier. The
 * middle of that sprite is transparent — that is the hole of light — and the
 * outside of it is black. The sprite is always wide enough to cover the whole
 * screen, wherever the courier stands, so the far corners of the screen are
 * dark too.
 *
 * A second sprite sits on top of the first one. It is black in the middle and
 * fades out towards the rim of the light, and its alpha is how dim the light
 * is. That is how a Flare fades: the hole of light keeps its size, and the
 * light inside it gets dimmer and dimmer until it goes out.
 *
 * Everything here is plain NORMAL blending, so it behaves the same in the
 * Canvas renderer and in WebGL.
 */

/** The size of the darkness texture, in pixels. */
const TEX_SIZE = 1024;

/** The texture key for the dark surround. */
const DARK_KEY = 'darkness-surround';
/** The texture key for the dimming layer inside the hole. */
const DIM_KEY = 'darkness-dim';

export class DarknessOverlay {
  private scene: Phaser.Scene;
  /** The black surround with the transparent hole of light in the middle. */
  private surround: Phaser.GameObjects.Image;
  /** The layer that dims the light inside the hole. */
  private dim: Phaser.GameObjects.Image;
  /** The radius the current textures were drawn for. */
  private bakedRadius = 0;

  constructor(scene: Phaser.Scene, depth: number = DEPTH.darkness) {
    this.scene = scene;

    // The textures have to exist before the images that use them are made,
    // or Phaser binds them to a `__MISSING` placeholder.
    this.ensureTexture(DARK_KEY);
    this.ensureTexture(DIM_KEY);

    this.surround = scene.add
      .image(0, 0, DARK_KEY)
      .setOrigin(0.5, 0.5)
      .setDepth(depth);
    this.dim = scene.add
      .image(0, 0, DIM_KEY)
      .setOrigin(0.5, 0.5)
      .setDepth(depth + 1);

    // The two sprites are the same size: the dark surround and the dimming
    // layer share one hole of light.
    this.surround.setDisplaySize(COVER_RADIUS_PX * 2, COVER_RADIUS_PX * 2);
    this.dim.setDisplaySize(COVER_RADIUS_PX * 2, COVER_RADIUS_PX * 2);

    // The surround starts at the standard darkness, so the very first frame
    // is not a flash of pure black.
    this.surround.setAlpha(DARKNESS_ALPHA);

    this.bake(0);
  }

  /** Creates a canvas texture, if it is not there yet. */
  private ensureTexture(key: string): void {
    if (this.scene.textures.exists(key)) return;
    const texture = this.scene.textures.createCanvas(key, TEX_SIZE, TEX_SIZE);
    // The texture is scaled up to cover the screen, so it has to be filtered
    // smoothly or the edge of the light turns into stair steps.
    texture?.setFilter(Phaser.Textures.FilterMode.LINEAR);
  }

  /**
   * Draws the two textures for a light radius.
   *
   * The textures are only redrawn when the radius changes, which happens when
   * a Flare is lit or runs out — not every frame.
   */
  private bake(radius: number): void {
    if (radius === this.bakedRadius) return;
    this.bakedRadius = radius;

    const half = TEX_SIZE / 2;
    // The hole of light is this many pixels wide inside the texture.
    const hole = radius > 0 ? (radius / COVER_RADIUS_PX) * half : 0;
    const core = hole * LIGHT_CORE;

    this.drawTexture(DARK_KEY, (ctx) => {
      // The hole of light: transparent in the middle, black from the rim out.
      const grad = ctx.createRadialGradient(half, half, core, half, half, hole);
      grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 1)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
    });

    this.drawTexture(DIM_KEY, (ctx) => {
      // The dimming layer: black in the middle, fading out at the rim.
      const grad = ctx.createRadialGradient(half, half, core, half, half, hole);
      grad.addColorStop(0, 'rgba(0, 0, 0, 1)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
    });
  }

  /** Redraws one of the two canvas textures. */
  private drawTexture(key: string, draw: (ctx: CanvasRenderingContext2D) => void): void {
    // `textures.get` returns the plain Texture, which has no canvas context,
    // so the canvas texture is fetched by its own key instead.
    const texture = this.scene.textures.get(key) as Phaser.Textures.CanvasTexture | undefined;
    if (!texture || typeof texture.getContext !== 'function') return;
    const ctx = texture.getContext();
    ctx.clearRect(0, 0, TEX_SIZE, TEX_SIZE);
    draw(ctx);
    texture.refresh();
  }

  /**
   * Moves the darkness and redraws the light.
   *
   * The sprites follow the courier, and the courier is in the middle of the
   * screen, so the light stays on the courier as the camera scrolls.
   */
  update(courierX: number, courierY: number, flare: FlareReading | null): DarknessReading {
    const reading = darknessReading(flare);
    this.bake(reading.radius);

    this.surround.setPosition(courierX, courierY);
    this.dim.setPosition(courierX, courierY);

    // How dark the world is outside the light. The surround texture is fully
    // black outside the hole of light, so this alpha is what keeps the floor
    // edges and pit rims faintly readable instead of pitch black.
    this.surround.setAlpha(reading.darkness);

    // The dimming layer is only needed when the light is not full strength.
    const dim = holeDimming(reading);
    this.dim.setAlpha(dim);
    this.dim.setVisible(dim > 0.001);

    return reading;
  }

  /** Shows or hides the whole overlay. */
  setVisible(visible: boolean): void {
    this.surround.setVisible(visible);
    this.dim.setVisible(visible && this.dim.alpha > 0.001);
  }

  /** Removes the overlay from the scene. */
  destroy(): void {
    this.surround.destroy();
    this.dim.destroy();
  }
}
