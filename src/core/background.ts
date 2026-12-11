import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { seededRandom } from '@/utils/math';
import type { Theme } from '@/types';

/** A backdrop that has nothing to clean up. */
function noop(): void {
  /* nothing to dispose */
}

/**
 * Cheap parallax backdrop: three layers of shapes at different scroll factors.
 * No textures, no assets. Swap in tile sprites if you want a richer look.
 *
 * Returns a function that removes the backdrop again. The backdrops animate
 * themselves with timers and tweens, so a scene that swaps its backdrop (the
 * level guide does, when the player changes channel) has to stop those too.
 */
export function createBackground(
  scene: Phaser.Scene,
  theme: Theme,
  widthPx: number,
): () => void {
  scene.cameras.main.setBackgroundColor(theme.sky);

  switch (theme.style) {
    case 'lcd':
      return createLcdBackdrop(scene, theme, widthPx);
    case 'neon':
      return createNeonBackdrop(scene, theme, widthPx);
    case 'glitch':
      return createGlitchBackdrop(scene, theme, widthPx);
    case 'vhs':
      return createVhsBackdrop(scene, theme, widthPx);
    case 'blackout':
      return createBlackoutBackdrop(scene, theme, widthPx);
    default:
      break;
  }

  // Sun / moon, pinned to the camera.
  const sun = scene.add
    .graphics()
    .setScrollFactor(0)
    .setDepth(DEPTH.hills - 1);
  sun.fillStyle(0xffffff, 0.18);
  sun.fillCircle(GAME.WIDTH - 150, 110, 80);
  sun.fillStyle(0xffffff, 0.3);
  sun.fillCircle(GAME.WIDTH - 150, 110, 52);

  const farWidth = widthPx * 0.25 + GAME.WIDTH;
  const far = scene.add.graphics().setScrollFactor(0.25).setDepth(DEPTH.hills);
  far.fillStyle(theme.hillFar, 1);
  for (let x = -80; x < farWidth + 200; x += 180) {
    far.fillEllipse(x, GAME.HEIGHT - 6, 340, 220);
  }

  const nearWidth = widthPx * 0.45 + GAME.WIDTH;
  const near = scene.add
    .graphics()
    .setScrollFactor(0.45)
    .setDepth(DEPTH.hills + 1);
  near.fillStyle(theme.hillNear, 1);
  for (let x = 40; x < nearWidth + 200; x += 240) {
    near.fillEllipse(x, GAME.HEIGHT + 18, 420, 210);
  }

  const cloudWidth = widthPx * 0.1 + GAME.WIDTH;
  const clouds = scene.add.graphics().setScrollFactor(0.1).setDepth(DEPTH.clouds);
  clouds.fillStyle(theme.cloud, 0.75);
  let seed = 3;
  for (let x = 0; x < cloudWidth + 300; x += 260) {
    const y = 70 + ((seed = (seed * 7 + 5) % 11) / 11) * 110;
    clouds.fillEllipse(x, y, 150, 34);
    clouds.fillEllipse(x + 50, y - 12, 100, 30);
  }

  return noop;
}

/** Blend two 0xRRGGBB colours. t=0 gives a, t=1 gives b. */
function mix(a: number, b: number, t: number): number {
  const r = Math.round(((a >> 16) & 0xff) * (1 - t) + ((b >> 16) & 0xff) * t);
  const g = Math.round(((a >> 8) & 0xff) * (1 - t) + ((b >> 8) & 0xff) * t);
  const bl = Math.round((a & 0xff) * (1 - t) + (b & 0xff) * t);
  return (r << 16) | (g << 8) | bl;
}

/** CH 01: stepped pixel mountains, dot-matrix overlay and a signal-bars icon. */
function createLcdBackdrop(scene: Phaser.Scene, theme: Theme, widthPx: number): () => void {
  const rand = seededRandom(11);
  const STEP = 8;

  // Stepped silhouette: each 8px column gets a height from a slow random walk.
  const drawRange = (
    g: Phaser.GameObjects.Graphics,
    color: number,
    width: number,
    minH: number,
    maxH: number,
    maxStepCols: number,
  ): void => {
    g.fillStyle(color, 1);
    let h = minH + Math.floor((maxH - minH) / 2 / STEP) * STEP;
    let hold = 0;
    for (let x = -STEP * 4; x < width; x += STEP) {
      if (hold <= 0) {
        const delta = (Math.floor(rand() * 5) - 2) * STEP;
        h = Math.min(maxH, Math.max(minH, h + delta));
        hold = 1 + Math.floor(rand() * maxStepCols);
      }
      hold -= 1;
      g.fillRect(x, GAME.HEIGHT - h, STEP, h);
    }
  };

  const far = scene.add.graphics().setScrollFactor(0.2).setDepth(DEPTH.hills);
  drawRange(far, theme.hillFar, widthPx * 0.2 + GAME.WIDTH + 64, 96, 248, 4);

  const near = scene.add
    .graphics()
    .setScrollFactor(0.4)
    .setDepth(DEPTH.hills + 1);
  drawRange(near, theme.hillNear, widthPx * 0.4 + GAME.WIDTH + 64, 40, 128, 3);

  // Screen-fixed dot-matrix grid.
  const dots = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH.clouds);
  dots.fillStyle(theme.accent, 0.06);
  for (let y = 0; y < GAME.HEIGHT; y += 4) {
    for (let x = 0; x < GAME.WIDTH; x += 4) {
      dots.fillRect(x, y, 1, 1);
    }
  }

  // Signal bars, top right, below the HUD bar.
  const bars = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH.clouds);
  bars.fillStyle(theme.accent, 1);
  const bx = GAME.WIDTH - 60;
  for (let i = 0; i < 4; i++) {
    const h = 4 + i * 4;
    bars.fillRect(bx + i * 7, 70 + 16 - h, 4, h);
  }

  return noop;
}

/** CH 02: synthwave dusk, striped sun, city skyline and palm trees. */
function createNeonBackdrop(scene: Phaser.Scene, theme: Theme, widthPx: number): () => void {
  const rand = seededRandom(23);
  const PINK = 0xff3d8b;
  const GOLD = 0xffc857;
  const TEAL = 0x19e3d0;

  // Sky bands, pinned to the camera.
  const sky = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH.background);
  const bands = 8;
  const bandH = Math.ceil(GAME.HEIGHT / bands);
  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1);
    const color =
      t < 0.6
        ? mix(theme.sky, PINK, (t / 0.6) * 0.8)
        : mix(mix(theme.sky, PINK, 0.8), GOLD, (t - 0.6) / 0.4);
    sky.fillStyle(color, 1);
    sky.fillRect(0, i * bandH, GAME.WIDTH, bandH + 1);
  }

  // Sun with stripe gaps cut into its lower half.
  const sunX = GAME.WIDTH * 0.7;
  const sunY = GAME.HEIGHT * 0.55;
  const radius = 110;
  const sun = scene.add
    .graphics()
    .setScrollFactor(0.05)
    .setDepth(DEPTH.hills - 1);
  sun.fillStyle(GOLD, 1);
  sun.fillCircle(sunX, sunY, radius);
  for (let i = 0; i < 6; i++) {
    const gapTop = sunY + 12 + i * 17;
    const gapH = 2 + i;
    // Draw the gap with the sky band colour at that height.
    const band = Math.min(bands - 1, Math.floor(gapTop / bandH));
    const t = band / (bands - 1);
    const color =
      t < 0.6
        ? mix(theme.sky, PINK, (t / 0.6) * 0.8)
        : mix(mix(theme.sky, PINK, 0.8), GOLD, (t - 0.6) / 0.4);
    sun.fillStyle(color, 1);
    sun.fillRect(sunX - radius - 2, gapTop, radius * 2 + 4, gapH);
  }

  // Faint horizon line.
  const horizon = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH.hills);
  horizon.fillStyle(theme.cloud, 0.5);
  horizon.fillRect(0, GAME.HEIGHT - 150, GAME.WIDTH, 1);

  // City skyline.
  const farWidth = widthPx * 0.25 + GAME.WIDTH;
  const far = scene.add.graphics().setScrollFactor(0.25).setDepth(DEPTH.hills);
  let x = -20;
  while (x < farWidth + 40) {
    const w = 28 + Math.floor(rand() * 5) * 8;
    const h = 70 + Math.floor(rand() * 9) * 14;
    far.fillStyle(theme.hillFar, 1);
    far.fillRect(x, GAME.HEIGHT - h, w, h);
    for (let wy = GAME.HEIGHT - h + 8; wy < GAME.HEIGHT - 8; wy += 12) {
      for (let wx = x + 5; wx < x + w - 5; wx += 8) {
        if (rand() < 0.16) {
          far.fillStyle(rand() < 0.6 ? GOLD : TEAL, 0.7);
          far.fillRect(wx, wy, 3, 4);
        }
      }
    }
    x += w + 2 + Math.floor(rand() * 3) * 4;
  }

  // Palm trees.
  const nearWidth = widthPx * 0.45 + GAME.WIDTH;
  const near = scene.add
    .graphics()
    .setScrollFactor(0.45)
    .setDepth(DEPTH.hills + 1);
  near.fillStyle(theme.hillNear, 1);
  near.lineStyle(5, theme.hillNear, 1);
  for (let px = 60; px < nearWidth + 200; px += 300) {
    const height = 150 + Math.floor(rand() * 5) * 14;
    const lean = (rand() - 0.5) * 30;
    const baseY = GAME.HEIGHT + 4;
    const topX = px + lean;
    const topY = baseY - height;
    // Slightly curved trunk as stacked quads.
    const segs = 6;
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs;
      const t1 = (i + 1) / segs;
      const curve = (t: number): number => px + lean * t + Math.sin(t * Math.PI) * 10;
      const w0 = 8 - t0 * 4;
      const w1 = 8 - t1 * 4;
      const y0 = baseY - height * t0;
      const y1 = baseY - height * t1;
      near.fillPoints(
        [
          new Phaser.Math.Vector2(curve(t0) - w0 / 2, y0),
          new Phaser.Math.Vector2(curve(t0) + w0 / 2, y0),
          new Phaser.Math.Vector2(curve(t1) + w1 / 2, y1),
          new Phaser.Math.Vector2(curve(t1) - w1 / 2, y1),
        ],
        true,
      );
    }
    // Fronds: drooping thick lines radiating from the crown.
    const fronds = 5 + Math.floor(rand() * 3);
    for (let f = 0; f < fronds; f++) {
      const angle = Math.PI * (1.05 + (f / (fronds - 1)) * 0.9 - 0.025);
      const len = 46 + rand() * 18;
      const mx = topX + Math.cos(angle) * len * 0.6;
      const my = topY + Math.sin(angle) * len * 0.6 - 8;
      const ex = topX + Math.cos(angle) * len;
      const ey = topY + Math.sin(angle) * len * 0.5 + 18;
      near.beginPath();
      near.moveTo(topX, topY);
      near.lineTo(mx, my);
      near.lineTo(ex, ey);
      near.strokePath();
    }
  }

  return noop;
}

/** CH 03: scattered data blocks, jagged mountains with RGB-split outlines, glitch bars. */
function createGlitchBackdrop(scene: Phaser.Scene, theme: Theme, widthPx: number): () => void {
  const rand = seededRandom(37);
  const CYAN = 0x00f0ff;
  const PINK = 0xff2e93;
  const LIME = 0xc6ff00;

  const farWidth = widthPx * 0.2 + GAME.WIDTH;
  const far = scene.add.graphics().setScrollFactor(0.2).setDepth(DEPTH.hills);
  const blockCount = Math.min(220, Math.ceil(farWidth / 14));
  const palette = [PINK, CYAN, LIME];
  for (let i = 0; i < blockCount; i++) {
    const w = 8 + Math.floor(rand() * 14) * 6;
    const h = 4 + Math.floor(rand() * 8) * 6;
    far.fillStyle(palette[Math.floor(rand() * palette.length)]!, 0.08 + rand() * 0.1);
    far.fillRect(Math.floor(rand() * farWidth), Math.floor(rand() * GAME.HEIGHT), w, h);
  }

  // Jagged mountain ridge, drawn three times: pink/cyan offsets then the fill.
  const nearWidth = widthPx * 0.4 + GAME.WIDTH;
  const near = scene.add
    .graphics()
    .setScrollFactor(0.4)
    .setDepth(DEPTH.hills + 1);
  const ridge: { x: number; y: number }[] = [];
  for (let x = -40; x < nearWidth + 80; x += 28 + Math.floor(rand() * 3) * 10) {
    ridge.push({ x, y: GAME.HEIGHT - 70 - Math.floor(rand() * 9) * 16 });
  }
  const trace = (dx: number): void => {
    near.beginPath();
    near.moveTo(ridge[0]!.x + dx, GAME.HEIGHT + 10);
    for (const p of ridge) near.lineTo(p.x + dx, p.y);
    near.lineTo(ridge[ridge.length - 1]!.x + dx, GAME.HEIGHT + 10);
  };
  near.lineStyle(2, CYAN, 0.6);
  trace(2);
  near.strokePath();
  near.lineStyle(2, PINK, 0.6);
  trace(-2);
  near.strokePath();
  near.fillStyle(theme.hillNear, 1);
  trace(0);
  near.fillPath();

  // Screen-fixed glitch bars that jump around.
  const colors = [CYAN, PINK, 0xffffff];
  const bars = colors.map((color) => {
    const bar = scene.add
      .rectangle(0, 0, GAME.WIDTH, 4, color, 0.12)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setDepth(DEPTH.clouds);
    return bar;
  });
  const shuffle = (): void => {
    for (const bar of bars) {
      bar.y = Math.floor(Math.random() * GAME.HEIGHT);
      bar.setSize(GAME.WIDTH, 2 + Math.floor(Math.random() * 5));
      bar.setVisible(Math.random() > 0.15);
    }
  };
  shuffle();
  const shuffleTimer = scene.time.addEvent({ delay: 180, loop: true, callback: shuffle });

  return () => shuffleTimer.remove(false);
}

/** CH 04: perspective grid floor, tracking-noise bands and a PLAY OSD. */
function createVhsBackdrop(scene: Phaser.Scene, theme: Theme, widthPx: number): () => void {
  const rand = seededRandom(53);
  const TEAL = theme.cloud;
  const MAGENTA = theme.accent;

  // Sky gradient bands, pinned to the camera.
  const sky = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH.background);
  const bands = 8;
  const bandH = Math.ceil(GAME.HEIGHT / bands);
  for (let i = 0; i < bands; i++) {
    sky.fillStyle(mix(theme.sky, 0x2a0b3a, (i / (bands - 1)) * 0.8), 1);
    sky.fillRect(0, i * bandH, GAME.WIDTH, bandH + 1);
  }

  // Perspective grid floor: converging lines plus horizontal rows that bunch up near the horizon.
  const horizonY = GAME.HEIGHT - 170;
  const grid = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH.hills);
  grid.fillStyle(theme.hillFar, 1);
  grid.fillRect(0, horizonY, GAME.WIDTH, GAME.HEIGHT - horizonY);
  grid.lineStyle(1, MAGENTA, 0.35);
  const cx = GAME.WIDTH / 2;
  for (let i = -12; i <= 12; i++) {
    grid.beginPath();
    grid.moveTo(cx + i * 14, horizonY);
    grid.lineTo(cx + i * 150, GAME.HEIGHT);
    grid.strokePath();
  }
  for (let i = 1; i <= 8; i++) {
    const t = (i / 8) ** 2;
    const y = horizonY + t * (GAME.HEIGHT - horizonY);
    grid.beginPath();
    grid.moveTo(0, y);
    grid.lineTo(GAME.WIDTH, y);
    grid.strokePath();
  }
  grid.lineStyle(2, TEAL, 0.6);
  grid.beginPath();
  grid.moveTo(0, horizonY);
  grid.lineTo(GAME.WIDTH, horizonY);
  grid.strokePath();

  // Slow-scrolling far blocks, like tape dropout speckle.
  const farWidth = widthPx * 0.2 + GAME.WIDTH;
  const far = scene.add.graphics().setScrollFactor(0.2).setDepth(DEPTH.hills);
  const count = Math.min(120, Math.ceil(farWidth / 24));
  for (let i = 0; i < count; i++) {
    far.fillStyle(rand() < 0.5 ? TEAL : MAGENTA, 0.05 + rand() * 0.08);
    far.fillRect(
      Math.floor(rand() * farWidth),
      Math.floor(rand() * horizonY),
      12 + Math.floor(rand() * 10) * 8,
      3,
    );
  }

  // Tracking-noise bands drift down the screen.
  const noise = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH.clouds);
  for (let i = 0; i < 4; i++) {
    noise.fillStyle(i % 2 === 0 ? TEAL : 0xffffff, 0.07);
    noise.fillRect(0, i * 130, GAME.WIDTH, 3 + Math.floor(rand() * 6));
  }
  const noiseTween = scene.tweens.add({
    targets: noise,
    y: { from: -40, to: 60 },
    duration: 2600,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });

  // PLAY OSD, top right under the lane badge (the decode row owns the top left).
  scene.add
    .text(GAME.WIDTH - 24, 104, 'PLAY \u25B6', {
      fontFamily: GAME.PIXEL,
      fontSize: '18px',
      fontStyle: 'bold',
      color: '#2ee6d6',
    })
    .setOrigin(1, 0)
    .setScrollFactor(0)
    .setDepth(DEPTH.clouds)
    .setAlpha(0.8);

  return () => noiseTween.remove();
}

/** CH 05: the dead tower. Emergency amber beacons in the dark, no signal. */
function createBlackoutBackdrop(scene: Phaser.Scene, theme: Theme, widthPx: number): () => void {
  const rand = seededRandom(71);
  const AMBER = theme.accent;
  const EMBER = theme.cloud;

  // A cold, almost-black sky with a faint amber glow at the horizon.
  const sky = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH.background);
  const bands = 10;
  const bandH = Math.ceil(GAME.HEIGHT / bands);
  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1);
    sky.fillStyle(mix(theme.sky, 0x241608, t * 0.9), 1);
    sky.fillRect(0, i * bandH, GAME.WIDTH, bandH + 1);
  }

  // The tower silhouette, far away and barely lit.
  const farWidth = widthPx * 0.25 + GAME.WIDTH;
  const far = scene.add.graphics().setScrollFactor(0.25).setDepth(DEPTH.hills);
  let x = -40;
  while (x < farWidth + 40) {
    const w = 40 + Math.floor(rand() * 4) * 26;
    const h = 90 + Math.floor(rand() * 8) * 26;
    far.fillStyle(theme.hillFar, 1);
    far.fillRect(x, GAME.HEIGHT - h, w, h);
    // A few lit windows.
    for (let wy = GAME.HEIGHT - h + 12; wy < GAME.HEIGHT - 12; wy += 18) {
      for (let wx = x + 8; wx < x + w - 8; wx += 14) {
        if (rand() < 0.08) {
          far.fillStyle(rand() < 0.7 ? AMBER : EMBER, 0.5);
          far.fillRect(wx, wy, 4, 5);
        }
      }
    }
    x += w + 8 + Math.floor(rand() * 3) * 10;
  }

  // Emergency beacons: slow amber pulses on tall masts.
  const nearWidth = widthPx * 0.45 + GAME.WIDTH;
  const near = scene.add.graphics().setScrollFactor(0.45).setDepth(DEPTH.hills + 1);
  const beacons: { x: number; y: number }[] = [];
  for (let bx = 60; bx < nearWidth + 200; bx += 260) {
    const height = 170 + Math.floor(rand() * 4) * 30;
    const baseY = GAME.HEIGHT + 4;
    near.fillStyle(theme.hillNear, 1);
    near.fillRect(bx - 3, baseY - height, 6, height);
    beacons.push({ x: bx, y: baseY - height });
  }
  const beaconTweens: Phaser.Tweens.Tween[] = [];
  for (const beacon of beacons) {
    const glow = scene.add
      .circle(beacon.x, beacon.y, 7, AMBER, 0.85)
      .setScrollFactor(0.45)
      .setDepth(DEPTH.hills + 2);
    beaconTweens.push(
      scene.tweens.add({
        targets: glow,
        alpha: 0.15,
        duration: 900 + Math.floor(rand() * 500),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      }),
    );
  }

  // Ash drifting across the screen, screen-fixed.
  const ash = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH.clouds);
  ash.fillStyle(EMBER, 0.16);
  for (let i = 0; i < 90; i++) {
    ash.fillRect(Math.floor(rand() * GAME.WIDTH), Math.floor(rand() * GAME.HEIGHT), 2, 2);
  }
  const ashTween = scene.tweens.add({
    targets: ash,
    y: { from: -20, to: 20 },
    duration: 4200,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });

  // "NO SIGNAL" OSD, the counterpart to the VHS PLAY badge.
  scene.add
    .text(GAME.WIDTH - 24, 104, 'NO SIGNAL', {
      fontFamily: GAME.PIXEL,
      fontSize: '14px',
      fontStyle: 'bold',
      color: '#ffb347',
    })
    .setOrigin(1, 0)
    .setScrollFactor(0)
    .setDepth(DEPTH.clouds)
    .setAlpha(0.7);

  return () => {
    for (const tween of beaconTweens) tween.remove();
    ashTween.remove();
  };
}
