import Phaser from 'phaser';
import { seededRandom } from '@/utils/math';
import type { TilePalette } from '@/types';

/**
 * All art in the starter is **generated at runtime** with the canvas API.
 *
 * That is a deliberate choice:
 *  - no external asset downloads, no licensing questions
 *  - every pixel is replaceable — see docs/ASSETS.md
 *  - participants can read exactly how a sprite is made
 *
 * To use your own art, drop a PNG in `public/assets/` and either load it in
 * PreloadScene or replace a generator here.
 */

export const TEX = {
  hero: 'hero',
  walker: 'walker',
  glitchWalker: 'glitch-walker',
  jammer: 'jammer',
  npc: 'npc',
  /** Large Puku advisor portrait, one canvas per mood. */
  pukuPortrait: 'puku-portrait',
  coin: 'coin',
  goal: 'goal',
  spring: 'spring',
  spike: 'spike',
  platform: 'platform',
  particle: 'particle',
  tileGrass: 'tile-grass',
  tileDirt: 'tile-dirt',
  tileOneway: 'tile-oneway',
  /** The Signal Cell: the Green Glass pickup that grants the overdrive. */
  cell: 'cell',
  /** The Charger: the Green Glass dash-drone, four frames of wind-up. */
  charger: 'charger',
  /** The Dead Channel Wall: the Green Glass blocker, a closed panel. */
  deadWall: 'dead-wall',
  /** The Prism Shard: the Neon Dusk pickup that flips the lane, jam-proof. */
  prism: 'prism',
  /** The Twin Drone: the Neon Dusk armoured drone. */
  twin: 'twin',
  /** The Null Wall: the Neon Dusk blocker that jams the lane flip. */
  nullWall: 'null-wall',
  /** The Echo Cache: the Chromatic Lag pickup that leaves a decoy behind. */
  echo: 'echo',
  /** The Lag Drone: the Chromatic Lag drone that chases where you were. */
  lagDrone: 'lag-drone',
  /** The Data Block: the Chromatic Lag blocker that flickers on a beat. */
  dataBlock: 'data-block',
  /** The Rewind Spool: the VHS Rewind pickup that banks a rewind. */
  spool: 'spool',
  /** The Tracker: the VHS Rewind enemy that dives while you move. */
  tracker: 'tracker',
  /** The Signal Bridge: the VHS Rewind blocker that retunes to your lane. */
  bridge: 'bridge',
  /** The Flare: the Signal Blackout pickup that lights the dark. */
  flare: 'flare',
  /** The Umbra: the Signal Blackout enemy you only see in the light. */
  umbra: 'umbra',
  /** The Sequence Gate: the Signal Blackout blocker that opens on a sequence. */
  sequenceGate: 'sequence-gate',
} as const;

/** The advisor portrait is a strip of three moods, side by side. */
export const PUKU_PORTRAIT_SIZE = 192;
/** Mood order inside the portrait strip. */
export const PUKU_MOODS = ['happy', 'worried', 'excited'] as const;
export type PukuMood = (typeof PUKU_MOODS)[number];

/** The hero sheet is 8 frames of 32×32, laid out left to right. */
export const HERO_FRAME_SIZE = 32;
export const HERO_FRAME_COUNT = 8;

type Ctx = CanvasRenderingContext2D;

function makeCanvas(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (ctx: Ctx) => void,
): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, width, height);
  if (!texture) return;
  const ctx = texture.getContext();
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  texture.refresh();
}

function rounded(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function circle(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.closePath();
}

/* ------------------------------------------------------------------ tiles */

function drawDirt(ctx: Ctx): void {
  ctx.fillStyle = '#7a5230';
  ctx.fillRect(0, 0, 32, 32);

  // subtle banding so large ground masses do not look flat
  ctx.fillStyle = 'rgba(0, 0, 0, 0.10)';
  ctx.fillRect(0, 22, 32, 10);

  const rand = seededRandom(7);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  for (let i = 0; i < 9; i++) {
    ctx.fillRect(Math.floor(rand() * 28), 10 + Math.floor(rand() * 20), 3, 2);
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(Math.floor(rand() * 28), 4 + Math.floor(rand() * 16), 2, 2);
  }

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 31, 31);
}

function drawGrassTop(ctx: Ctx): void {
  drawDirt(ctx);

  ctx.fillStyle = '#4fae56';
  ctx.fillRect(0, 0, 32, 9);
  ctx.fillStyle = '#6fd272';
  ctx.fillRect(0, 0, 32, 4);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
  ctx.fillRect(0, 9, 32, 2);

  // little blades poking down into the dirt
  ctx.fillStyle = '#4fae56';
  for (let i = 0; i < 4; i++) {
    const x = 3 + i * 8;
    ctx.fillRect(x, 9, 3, 3);
    ctx.fillRect(x + 1, 12, 1, 2);
  }
}

function drawOneway(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  // The plank starts at the top edge of its tile, because that edge is where
  // the courier's feet are when they stand on it.
  ctx.fillStyle = '#c98a4b';
  ctx.fillRect(0, 0, 32, 8);
  ctx.fillStyle = '#e8ab63';
  ctx.fillRect(0, 0, 32, 3);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.fillRect(0, 6, 32, 2);
  // a hint of support so the platform reads as solid
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.fillRect(6, 8, 3, 4);
  ctx.fillRect(23, 8, 3, 4);
}

function drawSpike(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#3d4450';
  ctx.fillRect(2, 26, 28, 5);
  ctx.fillStyle = '#c9d1d9';
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    const x = 2 + i * 7;
    ctx.beginPath();
    ctx.moveTo(x, 26);
    ctx.lineTo(x + 3.5, 12);
    ctx.lineTo(x + 7, 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  for (let i = 0; i < 4; i++) {
    const x = 2 + i * 7;
    ctx.fillRect(x + 3, 16, 1, 8);
  }
}

function drawSpring(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  // base
  ctx.fillStyle = '#4b5563';
  ctx.fillRect(3, 27, 26, 5);
  // coil
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(9, 26);
  ctx.lineTo(23, 23);
  ctx.lineTo(9, 20);
  ctx.lineTo(23, 17);
  ctx.stroke();
  // top plate
  ctx.fillStyle = '#ef476f';
  rounded(ctx, 4, 11, 24, 7, 3);
  ctx.fill();
  ctx.fillStyle = '#ff7a99';
  ctx.fillRect(6, 11, 20, 3);
}

function drawPlatform(ctx: Ctx): void {
  ctx.clearRect(0, 0, 96, 24);
  ctx.fillStyle = '#b07a3c';
  rounded(ctx, 0, 2, 96, 18, 5);
  ctx.fill();
  ctx.fillStyle = '#d79a55';
  ctx.fillRect(2, 3, 92, 5);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.fillRect(2, 17, 92, 3);
  ctx.fillStyle = '#5d3d1c';
  [10, 48, 86].forEach((x) => {
    circle(ctx, x, 11, 2);
    ctx.fill();
  });
}

/* ------------------------------------------------------------------- items */

function drawCoin(ctx: Ctx): void {
  ctx.clearRect(0, 0, 24, 24);
  circle(ctx, 12, 12, 10);
  ctx.fillStyle = '#c98a12';
  ctx.fill();
  circle(ctx, 12, 12, 8);
  ctx.fillStyle = '#ffd166';
  ctx.fill();
  circle(ctx, 12, 12, 5);
  ctx.fillStyle = '#f2b632';
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(9, 8, 3, Math.PI * 0.9, Math.PI * 1.7);
  ctx.strokeStyle = '#fff3c4';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#b8790a';
  ctx.fillRect(11, 7, 2, 10);
}

function drawGoal(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 96);
  // pole
  ctx.fillStyle = '#b9c2cc';
  ctx.fillRect(13, 6, 6, 90);
  ctx.fillStyle = '#e8eef4';
  ctx.fillRect(13, 6, 2, 90);
  // ball on top
  circle(ctx, 16, 6, 4);
  ctx.fillStyle = '#ffd166';
  ctx.fill();
  // flag
  ctx.fillStyle = '#ef476f';
  ctx.beginPath();
  ctx.moveTo(19, 10);
  ctx.lineTo(31, 18);
  ctx.lineTo(19, 26);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ff8ba5';
  ctx.beginPath();
  ctx.moveTo(19, 10);
  ctx.lineTo(26, 14);
  ctx.lineTo(19, 18);
  ctx.closePath();
  ctx.fill();
}

function drawNpc(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  // antenna
  ctx.strokeStyle = '#9fb4cc';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 7);
  ctx.lineTo(16, 3);
  ctx.stroke();
  circle(ctx, 16, 3, 2);
  ctx.fillStyle = '#ffd166';
  ctx.fill();
  // body
  ctx.fillStyle = '#5aa9f2';
  rounded(ctx, 7, 7, 18, 20, 7);
  ctx.fill();
  ctx.fillStyle = '#8ac6ff';
  rounded(ctx, 9, 8, 14, 8, 5);
  ctx.fill();
  // visor
  ctx.fillStyle = '#122030';
  rounded(ctx, 9, 14, 14, 7, 3);
  ctx.fill();
  ctx.fillStyle = '#7ef2d0';
  circle(ctx, 13, 17, 1.6);
  ctx.fill();
  circle(ctx, 19, 17, 1.6);
  ctx.fill();
  // feet
  ctx.fillStyle = '#2f5f8f';
  rounded(ctx, 8, 26, 6, 4, 2);
  ctx.fill();
  rounded(ctx, 18, 26, 6, 4, 2);
  ctx.fill();
}

/* --------------------------------------------------------- puku portrait */

const PUKU_INK = '#241a12';
const PUKU_SKIN = '#f7a83c';
const PUKU_SKIN_DARK = '#d9842a';
const PUKU_JACKET = '#2b1b4f';
const PUKU_TEAL = '#19e3d0';
const PUKU_PINK = '#ff3d8b';
const PUKU_GOLD = '#ffc857';

/**
 * Puku's face options. The advisor popup picks one per line, so the mascot
 * visibly reacts to what it says.
 */
interface PukuFace {
  /** Eye shape: 'open' (round), 'wide' (excited, big), 'worry' (droopy), 'happy' (closed arcs). */
  eyes: 'open' | 'wide' | 'worry' | 'happy';
  /** Mouth: 'smile' | 'open' (talking) | 'grin' | 'frown' | 'oh' | 'wavy'. */
  mouth: 'smile' | 'open' | 'grin' | 'frown' | 'oh' | 'wavy';
  /** Extra brow marks for a worried face. */
  brows: 'none' | 'worry' | 'raised';
  /** Blush cheeks. */
  blush: boolean;
}

const PUKU_FACES: Record<PukuMood, PukuFace> = {
  happy: { eyes: 'happy', mouth: 'smile', brows: 'none', blush: true },
  worried: { eyes: 'worry', mouth: 'wavy', brows: 'worry', blush: false },
  excited: { eyes: 'wide', mouth: 'grin', brows: 'raised', blush: true },
};

/**
 * Draws Puku's large advisor portrait: head and shoulders, headphones, a
 * boom mic and the teal cap with its pink antenna tip.
 *
 * The bust is centred in a 192×192 cell so the popup can scale it freely.
 */
function drawPukuPortrait(ctx: Ctx, ox: number, face: PukuFace): void {
  ctx.clearRect(ox, 0, PUKU_PORTRAIT_SIZE, PUKU_PORTRAIT_SIZE);

  const cx = ox + PUKU_PORTRAIT_SIZE / 2;

  /* --------------------------------------------------------- shoulders */
  // Jacket / torso, cropped by the bottom edge. Narrower than the head so
  // the bust reads as a bust and not a blob.
  ctx.fillStyle = PUKU_JACKET;
  ctx.beginPath();
  ctx.moveTo(cx - 60, PUKU_PORTRAIT_SIZE);
  ctx.quadraticCurveTo(cx - 58, 142, cx - 32, 132);
  ctx.lineTo(cx + 32, 132);
  ctx.quadraticCurveTo(cx + 58, 142, cx + 60, PUKU_PORTRAIT_SIZE);
  ctx.closePath();
  ctx.fill();

  // Collar highlight.
  ctx.fillStyle = '#3d2a6b';
  ctx.beginPath();
  ctx.moveTo(cx - 32, 132);
  ctx.quadraticCurveTo(cx, 152, cx + 32, 132);
  ctx.quadraticCurveTo(cx, 142, cx - 32, 132);
  ctx.closePath();
  ctx.fill();

  // Pink scarf across the chest.
  ctx.fillStyle = PUKU_PINK;
  ctx.beginPath();
  ctx.moveTo(cx - 28, 136);
  ctx.quadraticCurveTo(cx, 150, cx + 28, 136);
  ctx.quadraticCurveTo(cx, 160, cx - 28, 136);
  ctx.closePath();
  ctx.fill();

  // Gold signal badge on the chest.
  ctx.fillStyle = PUKU_GOLD;
  rounded(ctx, cx - 11, 160, 22, 16, 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(36, 26, 18, 0.5)';
  ctx.lineWidth = 1.5;
  rounded(ctx, cx - 11, 160, 22, 16, 4);
  ctx.stroke();
  ctx.fillStyle = PUKU_JACKET;
  ctx.fillRect(cx - 6, 164, 12, 3);
  ctx.fillRect(cx - 6, 169, 8, 3);

  /* ----------------------------------------------------------- head */
  const headCx = cx;
  const headCy = 82;
  const headRx = 46;
  const headRy = 44;

  // Ears.
  ctx.fillStyle = PUKU_SKIN_DARK;
  circle(ctx, headCx - headRx + 3, headCy + 6, 10);
  ctx.fill();
  circle(ctx, headCx + headRx - 3, headCy + 6, 10);
  ctx.fill();

  // Face.
  ctx.fillStyle = PUKU_SKIN;
  ctx.beginPath();
  ctx.ellipse(headCx, headCy, headRx, headRy, 0, 0, Math.PI * 2);
  ctx.fill();

  // Soft shading on the right cheek so the head reads as a round volume.
  ctx.fillStyle = 'rgba(217, 132, 42, 0.35)';
  ctx.beginPath();
  ctx.ellipse(headCx + 24, headCy + 6, 20, 30, 0, 0, Math.PI * 2);
  ctx.fill();

  // Forehead band of the cap, drawn over the top of the head.
  ctx.fillStyle = PUKU_TEAL;
  ctx.beginPath();
  ctx.ellipse(headCx, headCy - 22, headRx + 3, 26, 0, Math.PI, Math.PI * 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#4ff0dd';
  ctx.beginPath();
  ctx.ellipse(headCx, headCy - 30, headRx - 4, 16, 0, Math.PI, Math.PI * 2);
  ctx.closePath();
  ctx.fill();

  // Cap brim, pointing to the courier's right. It pokes out past the
  // headphone cup so the cap reads as a cap.
  ctx.fillStyle = '#12b8a8';
  ctx.beginPath();
  ctx.moveTo(headCx - 40, headCy - 20);
  ctx.quadraticCurveTo(headCx + 74, headCy - 30, headCx + 64, headCy - 6);
  ctx.quadraticCurveTo(headCx + 26, headCy - 12, headCx - 40, headCy - 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#0d8f83';
  ctx.beginPath();
  ctx.moveTo(headCx - 40, headCy - 12);
  ctx.quadraticCurveTo(headCx + 26, headCy - 14, headCx + 64, headCy - 6);
  ctx.quadraticCurveTo(headCx + 26, headCy - 8, headCx - 40, headCy - 10);
  ctx.closePath();
  ctx.fill();

  // Antenna: a stem with a glowing pink tip.
  const antX = headCx + 30;
  ctx.strokeStyle = PUKU_INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(antX, headCy - 44);
  ctx.lineTo(antX + 3, headCy - 62);
  ctx.stroke();
  ctx.fillStyle = PUKU_PINK;
  circle(ctx, antX + 3, headCy - 66, 6);
  ctx.fill();
  ctx.fillStyle = '#ff9dc4';
  circle(ctx, antX + 1, headCy - 68, 2.4);
  ctx.fill();

  /* ------------------------------------------------------- headphones */
  const cupY = headCy + 2;
  // Headphone band over the cap.
  ctx.strokeStyle = '#2b1b4f';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(headCx, headCy - 4, 52, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();
  ctx.strokeStyle = PUKU_TEAL;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(headCx, headCy - 4, 52, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();

  // Ear cups.
  const cups: Array<[number, number]> = [
    [headCx - 50, cupY],
    [headCx + 50, cupY],
  ];
  for (const [x, y] of cups) {
    ctx.fillStyle = '#2b1b4f';
    rounded(ctx, x - 13, y - 19, 26, 38, 11);
    ctx.fill();
    ctx.fillStyle = PUKU_TEAL;
    rounded(ctx, x - 8, y - 14, 16, 28, 8);
    ctx.fill();
    ctx.fillStyle = '#4ff0dd';
    rounded(ctx, x - 6, y - 12, 5, 24, 3);
    ctx.fill();
  }

  /* ---------------------------------------------------------- eyes */
  const eyeY = headCy - 4;
  const eyeDx = 19;
  const eyeLx = headCx - eyeDx;
  const eyeRx = headCx + eyeDx;

  if (face.eyes === 'happy' || face.eyes === 'worry') {
    // Closed arcs: happy ones curve up, worried ones curve down.
    ctx.strokeStyle = PUKU_INK;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const x of [eyeLx, eyeRx]) {
      ctx.beginPath();
      if (face.eyes === 'happy') {
        ctx.arc(x, eyeY + 5, 10, Math.PI * 1.15, Math.PI * 1.85);
      } else {
        ctx.arc(x, eyeY - 5, 10, Math.PI * 0.15, Math.PI * 0.85);
      }
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
  } else {
    const r = face.eyes === 'wide' ? 13 : 11;
    for (const x of [eyeLx, eyeRx]) {
      ctx.fillStyle = '#ffffff';
      circle(ctx, x, eyeY, r);
      ctx.fill();
      ctx.fillStyle = PUKU_INK;
      circle(ctx, x + (face.eyes === 'wide' ? 1 : 1.5), eyeY + 1, r * 0.5);
      ctx.fill();
      // Catchlight.
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      circle(ctx, x - r * 0.3, eyeY - r * 0.35, r * 0.18);
      ctx.fill();
    }
  }

  /* --------------------------------------------------------- brows */
  if (face.brows !== 'none') {
    ctx.strokeStyle = PUKU_INK;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (const [x, dir] of [
      [eyeLx, -1],
      [eyeRx, 1],
    ] as Array<[number, number]>) {
      ctx.beginPath();
      if (face.brows === 'worry') {
        // Inner ends up: the classic worried brow.
        ctx.moveTo(x - dir * 12, eyeY - 15);
        ctx.lineTo(x + dir * 12, eyeY - 22);
      } else {
        ctx.moveTo(x - 11, eyeY - 20);
        ctx.lineTo(x + 11, eyeY - 24);
      }
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
  }

  /* ---------------------------------------------------------- nose */
  ctx.fillStyle = PUKU_SKIN_DARK;
  ctx.beginPath();
  ctx.ellipse(headCx, headCy + 10, 6, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  /* ---------------------------------------------------------- mouth */
  const mouthY = headCy + 22;
  ctx.strokeStyle = PUKU_INK;
  ctx.fillStyle = PUKU_INK;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';

  if (face.mouth === 'smile') {
    ctx.beginPath();
    ctx.arc(headCx, mouthY - 5, 13, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  } else if (face.mouth === 'grin') {
    // Open, wide smile with a tongue.
    ctx.beginPath();
    ctx.moveTo(headCx - 16, mouthY - 6);
    ctx.quadraticCurveTo(headCx, mouthY + 20, headCx + 16, mouthY - 6);
    ctx.quadraticCurveTo(headCx, mouthY + 2, headCx - 16, mouthY - 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff7a99';
    ctx.beginPath();
    ctx.moveTo(headCx - 7, mouthY + 6);
    ctx.quadraticCurveTo(headCx, mouthY + 16, headCx + 7, mouthY + 6);
    ctx.closePath();
    ctx.fill();
  } else if (face.mouth === 'open') {
    ctx.beginPath();
    ctx.ellipse(headCx, mouthY, 10, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (face.mouth === 'oh') {
    ctx.beginPath();
    ctx.ellipse(headCx, mouthY - 1, 9, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (face.mouth === 'frown') {
    ctx.beginPath();
    ctx.arc(headCx, mouthY + 10, 12, Math.PI * 1.2, Math.PI * 1.8);
    ctx.stroke();
  } else {
    // Wavy, unsure mouth.
    ctx.beginPath();
    ctx.moveTo(headCx - 15, mouthY);
    ctx.quadraticCurveTo(headCx - 7, mouthY - 7, headCx, mouthY);
    ctx.quadraticCurveTo(headCx + 7, mouthY + 7, headCx + 15, mouthY);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';

  /* --------------------------------------------------------- blush */
  if (face.blush) {
    ctx.fillStyle = 'rgba(255, 61, 139, 0.28)';
    ctx.beginPath();
    ctx.ellipse(headCx - 32, headCy + 8, 11, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(headCx + 32, headCy + 8, 11, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  /* ------------------------------------------------------------ mic */
  // A boom mic on the right side of the face, angled towards the mouth but
  // stopping short of it so it never covers an eye.
  ctx.strokeStyle = '#8a94a6';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(headCx + 62, 140);
  ctx.quadraticCurveTo(headCx + 74, headCy + 44, headCx + 50, headCy + 38);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.fillStyle = '#2b1b4f';
  rounded(ctx, headCx + 38, headCy + 30, 22, 18, 9);
  ctx.fill();
  ctx.fillStyle = PUKU_PINK;
  rounded(ctx, headCx + 41, headCy + 33, 16, 12, 6);
  ctx.fill();
  ctx.fillStyle = '#ff9dc4';
  rounded(ctx, headCx + 43, headCy + 35, 6, 4, 2);
  ctx.fill();

  /* -------------------------------------------------------- outline */
  ctx.strokeStyle = 'rgba(36, 26, 18, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(headCx, headCy, headRx, headRy, 0, 0, Math.PI * 2);
  ctx.stroke();
}

/** Three 192×192 portraits side by side: happy, worried, excited. */
function drawPukuPortraitSheet(ctx: Ctx): void {
  ctx.clearRect(0, 0, PUKU_PORTRAIT_SIZE * 3, PUKU_PORTRAIT_SIZE);
  PUKU_MOODS.forEach((mood, index) => {
    drawPukuPortrait(ctx, index * PUKU_PORTRAIT_SIZE, PUKU_FACES[mood]);
  });
}

function drawWalker(ctx: Ctx): void {  // two 32×32 frames side by side
  ctx.clearRect(0, 0, 64, 32);
  const frame = (ox: number, squash: number, footShift: number) => {
    const h = 18 + squash;
    const top = 30 - h;
    ctx.fillStyle = '#8f5cf7';
    rounded(ctx, ox + 6, top, 20, h, 8);
    ctx.fill();
    ctx.fillStyle = '#b58bff';
    rounded(ctx, ox + 8, top + 2, 16, 7, 5);
    ctx.fill();

    // eyes
    ctx.fillStyle = '#ffffff';
    circle(ctx, ox + 12, top + 8, 3);
    ctx.fill();
    circle(ctx, ox + 20, top + 8, 3);
    ctx.fill();
    ctx.fillStyle = '#241a12';
    circle(ctx, ox + 12.8, top + 8.4, 1.4);
    ctx.fill();
    circle(ctx, ox + 20.8, top + 8.4, 1.4);
    ctx.fill();

    // feet
    ctx.fillStyle = '#4a2f99';
    rounded(ctx, ox + 7 + footShift, 27, 7, 4, 2);
    ctx.fill();
    rounded(ctx, ox + 18 - footShift, 27, 7, 4, 2);
    ctx.fill();
  };
  frame(0, 0, 1);
  frame(32, 2, -1);
}

function drawGlitchWalker(ctx: Ctx): void {
  ctx.clearRect(0, 0, 64, 32);
  const frame = (ox: number, squash: number, footShift: number) => {
    const h = 18 + squash;
    const top = 30 - h;
    // split outline: cyan to the right, pink to the left
    ctx.fillStyle = '#00f0ff';
    rounded(ctx, ox + 7, top, 20, h, 8);
    ctx.fill();
    ctx.fillStyle = '#ff2e93';
    rounded(ctx, ox + 5, top, 20, h, 8);
    ctx.fill();
    ctx.fillStyle = '#1a0b2e';
    rounded(ctx, ox + 6, top, 20, h, 8);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    circle(ctx, ox + 12, top + 8, 3);
    ctx.fill();
    circle(ctx, ox + 20, top + 8, 3);
    ctx.fill();

    ctx.fillStyle = '#1a0b2e';
    rounded(ctx, ox + 7 + footShift, 27, 7, 4, 2);
    ctx.fill();
    rounded(ctx, ox + 18 - footShift, 27, 7, 4, 2);
    ctx.fill();
    ctx.fillStyle = '#00f0ff';
    ctx.fillRect(ox + 8 + footShift, 30, 6, 1);
    ctx.fillStyle = '#ff2e93';
    ctx.fillRect(ox + 18 - footShift, 30, 6, 1);
  };
  frame(0, 0, 1);
  frame(32, 2, -1);
}

function drawJammer(ctx: Ctx): void {
  ctx.clearRect(0, 0, 96, 32);
  for (let i = 0; i < 3; i++) {
    const ox = i * 32;
    const rand = seededRandom(7001 + i * 131);
    // antenna
    ctx.fillStyle = '#8a7fb0';
    ctx.fillRect(ox + 16, 5, 1, 6);
    ctx.fillStyle = '#ff2e93';
    ctx.fillRect(ox + 15, 3, 3, 3);
    // CRT box
    ctx.fillStyle = '#2b1b4f';
    rounded(ctx, ox + 4, 10, 24, 20, 4);
    ctx.fill();
    // screen with per-frame noise
    ctx.fillStyle = '#111111';
    ctx.fillRect(ox + 7, 13, 18, 14);
    for (let y = 13; y < 27; y += 2) {
      for (let x = 7; x < 25; x += 2) {
        const v = Math.floor(80 + rand() * 175);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(ox + x, y, 2, 2);
      }
    }
    // feet
    ctx.fillStyle = '#ff2e93';
    ctx.fillRect(ox + 8, 30, 3, 1);
    ctx.fillRect(ox + 21, 30, 3, 1);
  }
}

/**
 * The Signal Cell: a chunky battery with a segmented charge bar.
 *
 * It is drawn in the monochrome of the Green Glass channel — dark ink on a
 * bright green body — so it reads on the lime backdrop.
 */
function drawCell(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  // The little terminal on top.
  ctx.fillStyle = '#0f380f';
  ctx.fillRect(12, 3, 8, 4);
  // The body.
  ctx.fillStyle = '#306230';
  rounded(ctx, 5, 7, 22, 20, 3);
  ctx.fill();
  ctx.strokeStyle = '#0f380f';
  ctx.lineWidth = 2;
  rounded(ctx, 5, 7, 22, 20, 3);
  ctx.stroke();
  // The charge bar: three segments, the top one full.
  ctx.fillStyle = '#9bbc0f';
  ctx.fillRect(8, 11, 16, 4);
  ctx.fillRect(8, 17, 16, 4);
  ctx.fillRect(8, 23, 9, 4);
  // A little bolt in the middle.
  ctx.fillStyle = '#0f380f';
  ctx.beginPath();
  ctx.moveTo(17, 10);
  ctx.lineTo(13, 17);
  ctx.lineTo(16, 17);
  ctx.lineTo(14, 24);
  ctx.lineTo(19, 16);
  ctx.lineTo(16, 16);
  ctx.closePath();
  ctx.fill();
}

/**
 * The Charger: a squat dash-drone.
 *
 * Four frames of 32×32: idle, wind-up (the tell), dashing (a blur trail) and
 * recovering (squashed). The wind-up frame is the important one: it is how
 * the player knows a dash is coming.
 */
function drawCharger(ctx: Ctx): void {
  ctx.clearRect(0, 0, 128, 32);

  /** The drone body, drawn at `ox`. */
  const body = (ox: number, squash: number): void => {
    const h = 18 - squash;
    const top = 30 - h;
    // Treads.
    ctx.fillStyle = '#0f380f';
    ctx.fillRect(ox + 6, 27, 20, 4);
    // Hull.
    ctx.fillStyle = '#306230';
    rounded(ctx, ox + 7, top, 18, h, 5);
    ctx.fill();
    ctx.strokeStyle = '#0f380f';
    ctx.lineWidth = 1.5;
    rounded(ctx, ox + 7, top, 18, h, 5);
    ctx.stroke();
    // The eye.
    ctx.fillStyle = '#9bbc0f';
    circle(ctx, ox + 16, top + 6, 3.4);
    ctx.fill();
    ctx.fillStyle = '#0f380f';
    circle(ctx, ox + 16, top + 6, 1.6);
    ctx.fill();
  };

  // Frame 0: idle.
  body(0, 0);
  // Frame 1: winding up. The eye flares and the treads compress.
  body(32, 3);
  ctx.fillStyle = '#9bbc0f';
  circle(ctx, 32 + 16, 30 - 15 + 6, 5);
  ctx.fill();
  ctx.fillStyle = '#0f380f';
  circle(ctx, 32 + 16, 30 - 15 + 6, 2.2);
  ctx.fill();
  // Frame 2: dashing. A speed trail behind the hull.
  body(64, 1);
  ctx.fillStyle = '#9bbc0f';
  ctx.fillRect(64 + 1, 16, 5, 2);
  ctx.fillRect(64 + 1, 20, 4, 2);
  ctx.fillRect(64 + 1, 24, 3, 2);
  // Frame 3: recovering. Flattened and dark.
  body(96, 6);
  ctx.fillStyle = '#8bac0f';
  ctx.fillRect(96 + 9, 12, 14, 2);
}

/**
 * The Dead Channel Wall: a shutter of dead pixels.
 *
 * It is a 32×32 tile that repeats: a dark slab with a broken scan line and a
 * lightning mark, so a row of them reads as one long wall.
 */
function drawDeadWall(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#1b2a12';
  ctx.fillRect(0, 0, 32, 32);
  // Dead scan lines.
  ctx.fillStyle = '#223318';
  for (let y = 2; y < 32; y += 6) ctx.fillRect(0, y, 32, 2);
  // The edge of the wall.
  ctx.fillStyle = '#0f380f';
  ctx.fillRect(0, 0, 2, 32);
  ctx.fillRect(30, 0, 2, 32);
  // A lightning mark in the middle.
  ctx.fillStyle = '#8bac0f';
  ctx.beginPath();
  ctx.moveTo(18, 6);
  ctx.lineTo(12, 16);
  ctx.lineTo(16, 16);
  ctx.lineTo(13, 26);
  ctx.lineTo(20, 15);
  ctx.lineTo(16, 15);
  ctx.closePath();
  ctx.fill();
}

/**
 * The Prism Shard: a cut crystal that splits the neon light.
 *
 * It is drawn in the Neon Dusk Strip palette — a pink half and a teal half,
 * because the shard is the thing that swaps between the two lanes.
 */
function drawPrism(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);

  // The two halves of the crystal: pink on the left, teal on the right.
  ctx.beginPath();
  ctx.moveTo(16, 3);
  ctx.lineTo(29, 16);
  ctx.lineTo(16, 29);
  ctx.lineTo(3, 16);
  ctx.closePath();
  ctx.fillStyle = '#ff3d8b';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(16, 3);
  ctx.lineTo(29, 16);
  ctx.lineTo(16, 29);
  ctx.closePath();
  ctx.fillStyle = '#19e3d0';
  ctx.fill();

  // The bright seam down the middle, where the two colours meet.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(16, 3);
  ctx.lineTo(16, 29);
  ctx.stroke();

  // The outline and a little sparkle.
  ctx.strokeStyle = 'rgba(11, 7, 22, 0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(16, 3);
  ctx.lineTo(29, 16);
  ctx.lineTo(16, 29);
  ctx.lineTo(3, 16);
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.beginPath();
  ctx.moveTo(12, 9);
  ctx.lineTo(14, 12);
  ctx.lineTo(11, 13);
  ctx.closePath();
  ctx.fill();
}

/**
 * The Twin Drone: a round drone with a split armour shell.
 *
 * Two frames of 32×32: the shell shut over it, and the shell open with the
 * two halves folded back. The drone itself is drawn in both frames; the shell
 * is what changes.
 */
function drawTwin(ctx: Ctx): void {
  ctx.clearRect(0, 0, 64, 32);

  /** The drone body, drawn at `ox`. */
  const body = (ox: number): void => {
    // The hover fan underneath.
    ctx.fillStyle = '#2b1b4f';
    ctx.fillRect(ox + 9, 27, 14, 3);
    // The hull: a round body split down the middle.
    ctx.fillStyle = '#3b2a63';
    rounded(ctx, ox + 5, 6, 22, 22, 10);
    ctx.fill();
    ctx.fillStyle = '#ff3d8b';
    rounded(ctx, ox + 6, 7, 10, 20, 9);
    ctx.fill();
    ctx.fillStyle = '#19e3d0';
    rounded(ctx, ox + 16, 7, 10, 20, 9);
    ctx.fill();
    // The eye.
    ctx.fillStyle = '#ffffff';
    circle(ctx, ox + 16, 15, 5);
    ctx.fill();
    ctx.fillStyle = '#241a12';
    circle(ctx, ox + 16, 15, 2.6);
    ctx.fill();
  };

  // Frame 0: the shell is shut.
  body(0);
  ctx.fillStyle = '#7a5cd6';
  rounded(ctx, 3, 4, 26, 24, 8);
  ctx.fill();
  ctx.strokeStyle = '#c9b6ff';
  ctx.lineWidth = 1.5;
  rounded(ctx, 3, 4, 26, 24, 8);
  ctx.stroke();
  ctx.fillStyle = '#ff3d8b';
  ctx.fillRect(4, 14, 24, 2);
  ctx.fillStyle = '#19e3d0';
  ctx.fillRect(4, 18, 24, 2);

  // Frame 1: the shell is open, the two halves folded back.
  body(32);
  ctx.strokeStyle = '#c9b6ff';
  ctx.lineWidth = 2;
  ctx.strokeRect(32 + 1, 6, 10, 22);
  ctx.strokeRect(32 + 21, 6, 10, 22);
  ctx.fillStyle = 'rgba(201, 182, 255, 0.35)';
  ctx.fillRect(32 + 2, 7, 8, 20);
  ctx.fillRect(32 + 22, 7, 8, 20);
}

/**
 * The Null Wall: a slab of dead signal.
 *
 * It is a 32×32 tile that repeats: a dark violet slab with a dead scan line
 * and a crossed-out antenna, so a column of them reads as one long wall.
 */
function drawNullWall(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#1a1030';
  ctx.fillRect(0, 0, 32, 32);
  // Dead scan lines.
  ctx.fillStyle = '#241a45';
  for (let y = 2; y < 32; y += 6) ctx.fillRect(0, y, 32, 2);
  // The edge of the wall.
  ctx.fillStyle = '#9a6cff';
  ctx.fillRect(0, 0, 2, 32);
  ctx.fillRect(30, 0, 2, 32);
  // A crossed-out antenna in the middle: no signal gets through.
  ctx.strokeStyle = '#c9b6ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(16, 8);
  ctx.lineTo(16, 24);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(9, 9);
  ctx.lineTo(23, 23);
  ctx.moveTo(23, 9);
  ctx.lineTo(9, 23);
  ctx.stroke();
}

/**
 * The Echo Cache: the Chromatic Lag pickup.
 *
 * It is a small mirrored pair of frames — like a face that has been split
 * into red and blue halves by the lag. Two frames of 32×32: the closed cache,
 * and the open one with the echo spilling out of it.
 */
function drawEcho(ctx: Ctx): void {
  ctx.clearRect(0, 0, 64, 32);

  /** The cache body, drawn at `ox`, split into two lagging halves. */
  const body = (ox: number, open: boolean): void => {
    // The red half lags behind the blue one.
    ctx.fillStyle = 'rgba(255, 61, 139, 0.85)';
    rounded(ctx, ox + 6, 9, 20, 18, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(25, 227, 208, 0.85)';
    rounded(ctx, ox + 8, 8, 18, 19, 5);
    ctx.fill();
    // The bright seam where the two halves meet.
    ctx.fillStyle = 'rgba(11, 7, 22, 0.55)';
    ctx.fillRect(ox + 15, 9, 2, 18);
    // The lid.
    ctx.fillStyle = '#f4f1ff';
    rounded(ctx, ox + 10, open ? 4 : 7, 12, 5, 2);
    ctx.fill();
    // The echo marks inside: little "copy" bars.
    ctx.fillStyle = 'rgba(11, 7, 22, 0.65)';
    ctx.fillRect(ox + 11, 18, 10, 2);
    ctx.fillRect(ox + 11, 22, 6, 2);
  };

  // Frame 0: the cache is closed.
  body(0, false);
  // Frame 1: the cache is open and the echo is spilling out.
  body(32, true);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.fillRect(32 + 12, 0, 8, 5);
  ctx.fillRect(32 + 14, 28, 4, 4);
}

/**
 * The Lag Drone: the Chromatic Lag enemy.
 *
 * Two frames of 32×32: the drone with its "eye" trailing behind it (the lag
 * tell) and the drone with a bright, wide eye (it has arrived).
 */
function drawLagDrone(ctx: Ctx): void {
  ctx.clearRect(0, 0, 64, 32);

  /** The drone body, drawn at `ox`. */
  const body = (ox: number, arrived: boolean): void => {
    // The trail of where it was a moment ago.
    ctx.fillStyle = 'rgba(255, 61, 139, 0.35)';
    rounded(ctx, ox + 2, 12, 12, 14, 6);
    ctx.fill();
    // The drone itself.
    ctx.fillStyle = '#241a4a';
    rounded(ctx, ox + 8, 7, 20, 20, 9);
    ctx.fill();
    ctx.strokeStyle = '#9a6cff';
    ctx.lineWidth = 1.5;
    rounded(ctx, ox + 8, 7, 20, 20, 9);
    ctx.stroke();
    // The eye.
    ctx.fillStyle = arrived ? '#ffd166' : '#19e3d0';
    circle(ctx, ox + 18, 16, arrived ? 6 : 4);
    ctx.fill();
    ctx.fillStyle = '#241a12';
    circle(ctx, ox + 18, 16, arrived ? 3 : 2);
    ctx.fill();
    // The little antenna that trails behind it.
    ctx.strokeStyle = '#9a6cff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(ox + 8, 13);
    ctx.lineTo(ox + 1, 11);
    ctx.stroke();
  };

  // Frame 0: chasing. The eye is small and the trail is visible.
  body(0, false);
  // Frame 1: arrived. The eye flares.
  body(32, true);
  ctx.fillStyle = 'rgba(255, 209, 102, 0.4)';
  circle(ctx, 32 + 18, 16, 10);
  ctx.fill();
}

/**
 * The Data Block: the Chromatic Lag blocker.
 *
 * A 32×32 tile that repeats: a slab of scrambled picture, drawn as bands of
 * colour that have come apart. So a row of them reads as one long band of
 * broken signal.
 */
function drawDataBlock(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  ctx.fillStyle = '#150f2e';
  ctx.fillRect(0, 0, 32, 32);
  // The scrambled picture: colour bands that do not line up.
  const rand = seededRandom(3301);
  for (let y = 0; y < 32; y += 4) {
    const shift = Math.floor(rand() * 5) - 2;
    ctx.fillStyle = y % 8 === 0 ? '#ff3d8b' : '#19e3d0';
    ctx.globalAlpha = 0.55;
    ctx.fillRect(shift, y, 32, 2);
    ctx.globalAlpha = 1;
  }
  // Dead scan lines.
  ctx.fillStyle = 'rgba(11, 7, 22, 0.55)';
  for (let y = 3; y < 32; y += 8) ctx.fillRect(0, y, 32, 2);
  // The edges, so a row of blocks reads as one slab.
  ctx.fillStyle = '#9a6cff';
  ctx.fillRect(0, 0, 1, 32);
  ctx.fillRect(31, 0, 1, 32);
  ctx.fillRect(0, 0, 32, 1);
  ctx.fillRect(0, 31, 32, 1);
}

/**
 * The Rewind Spool: the VHS Rewind pickup.
 *
 * Two frames of 32×32: the full spool, and the spool with a loose end of
 * tape trailing off it — the visual promise that you can go back.
 */
function drawSpool(ctx: Ctx): void {
  ctx.clearRect(0, 0, 64, 32);

  /** The spool body, drawn at `ox`. */
  const body = (ox: number, loose: boolean): void => {
    // The tape wound on the spool.
    ctx.fillStyle = '#241a12';
    circle(ctx, ox + 16, 16, 11);
    ctx.fill();
    ctx.fillStyle = '#8a7f6a';
    circle(ctx, ox + 16, 16, 9);
    ctx.fill();
    // The wound tape: a few rings.
    ctx.strokeStyle = '#5c5344';
    ctx.lineWidth = 1.5;
    for (const r of [8, 5.5, 3]) {
      ctx.beginPath();
      ctx.arc(ox + 16, 16, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    // The hub.
    ctx.fillStyle = '#d8d2e8';
    circle(ctx, ox + 16, 16, 2.6);
    ctx.fill();
    // The three spokes.
    ctx.strokeStyle = '#d8d2e8';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.moveTo(ox + 16 + Math.cos(a) * 2.5, 16 + Math.sin(a) * 2.5);
      ctx.lineTo(ox + 16 + Math.cos(a) * 8.5, 16 + Math.sin(a) * 8.5);
      ctx.stroke();
    }
    if (loose) {
      // A loose end of tape trailing off the spool.
      ctx.strokeStyle = '#e8e2d0';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(ox + 22, 20);
      ctx.quadraticCurveTo(ox + 30, 26, ox + 26, 30);
      ctx.stroke();
      ctx.strokeStyle = '#ff3d8b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ox + 25, 28);
      ctx.quadraticCurveTo(ox + 27, 30, ox + 26, 30);
      ctx.stroke();
    }
  };

  // Frame 0: the full spool.
  body(0, false);
  // Frame 1: the spool with the tape running out of it.
  body(32, true);
}

/**
 * The Tracker: the VHS Rewind enemy.
 *
 * Two frames of 32×32: the Tracker on the ground, crawling, and the Tracker
 * in the air, diving, with its head down and its tape trailing behind.
 */
function drawTracker(ctx: Ctx): void {
  ctx.clearRect(0, 0, 64, 32);

  /** The Tracker body, drawn at `ox`. */
  const body = (ox: number, diving: boolean): void => {
    const top = diving ? 2 : 8;
    // The trailing tape: the head of the tape, dragging behind.
    ctx.strokeStyle = 'rgba(25, 227, 208, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ox + 12, top + 12);
    ctx.quadraticCurveTo(ox + 2, top + 16, ox + 1, top + 26);
    ctx.stroke();
    // The body: a tape head that is a squat box with a lens.
    ctx.fillStyle = '#1d3b44';
    rounded(ctx, ox + 7, top, 18, 20, 5);
    ctx.fill();
    ctx.strokeStyle = '#19e3d0';
    ctx.lineWidth = 1.5;
    rounded(ctx, ox + 7, top, 18, 20, 5);
    ctx.stroke();
    // The lens: wide open while it dives.
    ctx.fillStyle = diving ? '#ffd166' : '#8a94a6';
    circle(ctx, ox + 16, top + 8, diving ? 5 : 3);
    ctx.fill();
    ctx.fillStyle = '#241a12';
    circle(ctx, ox + 16, top + 8, diving ? 2.4 : 1.4);
    ctx.fill();
    // The tape reels on its back.
    ctx.fillStyle = '#0e262d';
    circle(ctx, ox + 12, top + 16, 3.4);
    ctx.fill();
    circle(ctx, ox + 21, top + 16, 3.4);
    ctx.fill();
  };

  // Frame 0: crawling along the floor.
  body(0, false);
  // Frame 1: diving.
  body(32, true);
  // The dive gets a speed streak behind it.
  ctx.fillStyle = 'rgba(255, 209, 102, 0.35)';
  ctx.fillRect(32 + 2, 8, 4, 2);
  ctx.fillRect(32 + 1, 14, 3, 2);
}

/**
 * The Signal Bridge: the VHS Rewind blocker.
 *
 * A 32×32 tile that repeats: a run of tape stretched over a frame, with the
 * sprocket holes down the edge. So a row of them reads as one long bridge.
 */
function drawBridge(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  // The tape surface.
  ctx.fillStyle = '#2a3f46';
  ctx.fillRect(0, 6, 32, 22);
  // The bright top edge: the surface the courier stands on.
  ctx.fillStyle = '#e8e2d0';
  ctx.fillRect(0, 4, 32, 4);
  // The tape seam down the middle.
  ctx.fillStyle = 'rgba(11, 7, 22, 0.4)';
  ctx.fillRect(0, 15, 32, 2);
  // The sprocket holes down the bottom edge.
  ctx.fillStyle = '#12262c';
  for (let x = 3; x < 32; x += 8) ctx.fillRect(x, 23, 4, 4);
  // The frame at the ends.
  ctx.fillStyle = '#19e3d0';
  ctx.fillRect(0, 4, 1, 24);
  ctx.fillRect(31, 4, 1, 24);
}

/**
 * The Flare: the Signal Blackout pickup.
 *
 * Two frames of 32×32: the flare cartridge burning bright, and the same
 * cartridge burning low as it fades out. It is the only warm thing in the
 * tower, so it reads as light even on a black screen.
 */
function drawFlare(ctx: Ctx): void {
  ctx.clearRect(0, 0, 64, 32);

  /** The cartridge, drawn at `ox`. */
  const body = (ox: number, low: boolean): void => {
    // The glow behind it: warm, and bigger when it is burning bright.
    const glow = ctx.createRadialGradient(ox + 16, 16, 1, ox + 16, 16, low ? 10 : 15);
    glow.addColorStop(0, low ? 'rgba(255, 179, 71, 0.55)' : 'rgba(255, 220, 150, 0.95)');
    glow.addColorStop(1, 'rgba(255, 179, 71, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(ox, 0, 32, 32);

    // The cartridge body: a squat metal can.
    ctx.fillStyle = '#2b2119';
    rounded(ctx, ox + 9, 12, 14, 16, 3);
    ctx.fill();
    ctx.strokeStyle = '#6b5a44';
    ctx.lineWidth = 1;
    rounded(ctx, ox + 9, 12, 14, 16, 3);
    ctx.stroke();

    // The cap on top.
    ctx.fillStyle = '#8a7f6a';
    ctx.fillRect(ox + 12, 9, 8, 4);

    // The burning element: the bright core, with a flame licking above it.
    ctx.fillStyle = low ? '#c07a2a' : '#ffd166';
    ctx.fillRect(ox + 12, 13, 8, 4);
    ctx.fillStyle = low ? '#e8a34a' : '#fff3c4';
    ctx.fillRect(ox + 14, 13, 4, 2);
    if (!low) {
      // The flame.
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.moveTo(ox + 16, 0);
      ctx.quadraticCurveTo(ox + 21, 6, ox + 16, 10);
      ctx.quadraticCurveTo(ox + 11, 6, ox + 16, 0);
      ctx.fill();
    }
  };

  // Frame 0: burning bright.
  body(0, false);
  // Frame 1: fading low.
  body(32, true);
}

/**
 * The Umbra: the Signal Blackout enemy.
 *
 * Two frames of 32×32: a shapeless shadow with two cold eyes, and the same
 * shadow with its eyes open wide. It is drawn in near-black on purpose — the
 * courier only ever sees it when the light is on them.
 */
function drawUmbra(ctx: Ctx): void {
  ctx.clearRect(0, 0, 64, 32);

  /** The Umbra body, drawn at `ox`. */
  const body = (ox: number, awake: boolean): void => {
    // A wobbly blob of shadow.
    ctx.fillStyle = '#0b0a10';
    ctx.beginPath();
    ctx.moveTo(ox + 16, 3);
    ctx.quadraticCurveTo(ox + 27, 6, ox + 26, 17);
    ctx.quadraticCurveTo(ox + 25, 28, ox + 16, 29);
    ctx.quadraticCurveTo(ox + 7, 28, ox + 6, 17);
    ctx.quadraticCurveTo(ox + 5, 6, ox + 16, 3);
    ctx.fill();

    // A soft edge, so it reads as smoke rather than a cut-out.
    ctx.strokeStyle = 'rgba(90, 70, 130, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // The eyes. Cold when they are closed, hot when the thing is awake.
    const eye = awake ? '#ff6b6b' : '#4a4060';
    ctx.fillStyle = eye;
    circle(ctx, ox + 12, 13, awake ? 2.6 : 1.4);
    ctx.fill();
    circle(ctx, ox + 20, 13, awake ? 2.6 : 1.4);
    ctx.fill();

    // A rim of light along the top of the head, so the shape is readable
    // even in near-black.
    ctx.strokeStyle = awake ? 'rgba(255, 107, 107, 0.5)' : 'rgba(120, 100, 160, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ox + 8, 9);
    ctx.quadraticCurveTo(ox + 16, 2, ox + 24, 9);
    ctx.stroke();
  };

  // Frame 0: dormant, eyes closed.
  body(0, false);
  // Frame 1: awake, eyes open.
  body(32, true);
}

/**
 * The Sequence Gate: the Signal Blackout blocker.
 *
 * A 32×32 tile that repeats: a dead broadcast door with a dark screen and a
 * row of amber lamps down the side. The lamps are where the arrows appear,
 * so a run of them reads as one wide gate.
 */
function drawSequenceGate(ctx: Ctx): void {
  ctx.clearRect(0, 0, 32, 32);
  // The door frame.
  ctx.fillStyle = '#1a1512';
  ctx.fillRect(0, 0, 32, 32);
  // The dead screen.
  ctx.fillStyle = '#0d0b10';
  ctx.fillRect(3, 4, 26, 24);
  // Static on the screen: a few faint scanlines.
  ctx.fillStyle = 'rgba(255, 179, 71, 0.08)';
  for (let y = 6; y < 28; y += 4) ctx.fillRect(3, y, 26, 1);
  // The amber lamps down the left edge.
  ctx.fillStyle = '#ffb347';
  for (let y = 5; y < 28; y += 6) ctx.fillRect(0, y, 3, 3);
  // The frame edge.
  ctx.strokeStyle = '#4a3d2e';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, 31, 31);
}

function drawHero(ctx: Ctx): void {  const ink = '#241a12';  const skin = '#f7a83c';  const skinDark = '#d9842a';
  const jacket = '#2B1B4F';
  const cap = '#19E3D0';
  const badge = '#FFC857';
  const antennaTip = '#FF3D8B';
  const shoe = '#2c2f3a';

  const drawFrame = (index: number) => {
    const ox = index * HERO_FRAME_SIZE;
    ctx.save();
    ctx.clearRect(ox, 0, 32, 32);

    const isRun = index >= 1 && index <= 4;
    const phase = isRun ? index - 1 : 0;
    const bob = isRun && phase % 2 === 1 ? 1 : 0;
    const hurt = index === 7;

    let footA = 26;
    let footB = 26;
    let offA = -6;
    let offB = 2;

    if (isRun) {
      const swing = [0, 2, 0, -2][phase] ?? 0;
      const lift = [0, 1, 0, 1][phase] ?? 0;
      offA = -6 + swing;
      offB = 2 - swing;
      footA = 26 - lift;
      footB = 26 - (1 - lift);
    } else if (index === 5) {
      // jump: feet tucked
      footA = 24;
      footB = 24;
      offA = -5;
      offB = 1;
    } else if (index === 6) {
      // fall: feet spread
      offA = -8;
      offB = 4;
    } else if (hurt) {
      footA = 25;
      footB = 25;
      offA = -8;
      offB = 4;
    }

    // shoes
    ctx.fillStyle = shoe;
    rounded(ctx, ox + 16 + offA, footA, 6, 4, 2);
    ctx.fill();
    rounded(ctx, ox + 16 + offB, footB, 6, 4, 2);
    ctx.fill();

    // navy courier jacket (same silhouette as the old body)
    ctx.fillStyle = jacket;
    rounded(ctx, ox + 8, 7 + bob, 16, 20, 7);
    ctx.fill();

    // warm skin face / head
    ctx.fillStyle = skin;
    rounded(ctx, ox + 9, 8 + bob, 14, 9, 6);
    ctx.fill();
    ctx.fillStyle = skinDark;
    rounded(ctx, ox + 10, 14 + bob, 12, 3, 2);
    ctx.fill();

    // teal cap (stays inside the frame; y >= 0)
    ctx.fillStyle = cap;
    rounded(ctx, ox + 9, 3 + bob, 14, 5, 3);
    ctx.fill();
    ctx.fillRect(ox + 10, 7 + bob, 12, 2);

    // antenna on the cap: 1px stem + 2×2 pink tip, clipped to this frame
    const antX = ox + 22;
    const antTop = bob; // 0 or 1 — never negative
    ctx.fillStyle = antennaTip;
    ctx.fillRect(antX - 1, antTop, 2, 2);
    ctx.fillStyle = ink;
    ctx.fillRect(antX, antTop + 2, 1, 4);

    // gold signal badge on the chest
    ctx.fillStyle = badge;
    rounded(ctx, ox + 13, 18 + bob, 6, 4, 1);
    ctx.fill();
    ctx.strokeStyle = 'rgba(36, 26, 18, 0.45)';
    ctx.lineWidth = 1;
    rounded(ctx, ox + 13, 18 + bob, 6, 4, 1);
    ctx.stroke();

    // eyes
    ctx.fillStyle = '#ffffff';
    circle(ctx, ox + 13, 12.5 + bob, 2.9);
    ctx.fill();
    circle(ctx, ox + 20, 12.5 + bob, 2.9);
    ctx.fill();

    if (hurt) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.4;
      [13, 20].forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(ox + x - 1.6, 11 + bob);
        ctx.lineTo(ox + x + 1.6, 14.2 + bob);
        ctx.moveTo(ox + x + 1.6, 11 + bob);
        ctx.lineTo(ox + x - 1.6, 14.2 + bob);
        ctx.stroke();
      });
    } else {
      ctx.fillStyle = ink;
      circle(ctx, ox + 14, 13.2 + bob, 1.3);
      ctx.fill();
      circle(ctx, ox + 21, 13.2 + bob, 1.3);
      ctx.fill();
    }

    // arms (jacket sleeves)
    ctx.fillStyle = jacket;
    if (index === 5) {
      rounded(ctx, ox + 5, 10 + bob, 4, 8, 2);
      ctx.fill();
    } else {
      rounded(ctx, ox + 5, 15 + bob, 4, 7, 2);
      ctx.fill();
      rounded(ctx, ox + 23, 15 + bob, 4, 7, 2);
      ctx.fill();
    }

    // outline
    ctx.strokeStyle = 'rgba(36, 26, 18, 0.55)';
    ctx.lineWidth = 1;
    rounded(ctx, ox + 8, 7 + bob, 16, 20, 7);
    ctx.stroke();

    ctx.restore();
  };

  for (let i = 0; i < HERO_FRAME_COUNT; i++) drawFrame(i);
}

/* ------------------------------------------------------------------- entry */

export function createGameTextures(scene: Phaser.Scene): void {
  makeCanvas(scene, TEX.tileDirt, 32, 32, drawDirt);
  makeCanvas(scene, TEX.tileGrass, 32, 32, drawGrassTop);
  makeCanvas(scene, TEX.tileOneway, 32, 32, drawOneway);
  makeCanvas(scene, TEX.spike, 32, 32, drawSpike);
  makeCanvas(scene, TEX.spring, 32, 32, drawSpring);
  makeCanvas(scene, TEX.platform, 96, 24, drawPlatform);
  makeCanvas(scene, TEX.coin, 24, 24, drawCoin);
  makeCanvas(scene, TEX.goal, 32, 96, drawGoal);
  makeCanvas(scene, TEX.npc, 32, 32, drawNpc);
  makeCanvas(scene, TEX.pukuPortrait, PUKU_PORTRAIT_SIZE * PUKU_MOODS.length, PUKU_PORTRAIT_SIZE, drawPukuPortraitSheet);
  makeCanvas(scene, TEX.walker, 64, 32, drawWalker);
  makeCanvas(scene, TEX.glitchWalker, 64, 32, drawGlitchWalker);
  makeCanvas(scene, TEX.jammer, 96, 32, drawJammer);
  makeCanvas(scene, TEX.cell, 32, 32, drawCell);
  makeCanvas(scene, TEX.charger, 128, 32, drawCharger);
  makeCanvas(scene, TEX.deadWall, 32, 32, drawDeadWall);
  makeCanvas(scene, TEX.prism, 32, 32, drawPrism);
  makeCanvas(scene, TEX.twin, 64, 32, drawTwin);
  makeCanvas(scene, TEX.nullWall, 32, 32, drawNullWall);
  makeCanvas(scene, TEX.echo, 64, 32, drawEcho);
  makeCanvas(scene, TEX.lagDrone, 64, 32, drawLagDrone);
  makeCanvas(scene, TEX.dataBlock, 32, 32, drawDataBlock);
  makeCanvas(scene, TEX.spool, 64, 32, drawSpool);
  makeCanvas(scene, TEX.tracker, 64, 32, drawTracker);
  makeCanvas(scene, TEX.bridge, 32, 32, drawBridge);
  makeCanvas(scene, TEX.flare, 64, 32, drawFlare);
  makeCanvas(scene, TEX.umbra, 64, 32, drawUmbra);
  makeCanvas(scene, TEX.sequenceGate, 32, 32, drawSequenceGate);
  makeCanvas(scene, TEX.particle, 8, 8, (ctx) => {
    circle(ctx, 4, 4, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  });

  // Hero and walker are strips, so we slice them into frames manually.
  makeCanvas(scene, TEX.hero, HERO_FRAME_SIZE * HERO_FRAME_COUNT, HERO_FRAME_SIZE, (ctx) => {
    drawHero(ctx);
  });
  addStripFrames(scene, TEX.hero, HERO_FRAME_COUNT, HERO_FRAME_SIZE);

  addStripFrames(scene, TEX.pukuPortrait, PUKU_MOODS.length, PUKU_PORTRAIT_SIZE);
  addStripFrames(scene, TEX.walker, 2, 32);
  addStripFrames(scene, TEX.glitchWalker, 2, 32);
  addStripFrames(scene, TEX.jammer, 3, 32);
  addStripFrames(scene, TEX.charger, 4, 32);
  addStripFrames(scene, TEX.twin, 2, 32);
  addStripFrames(scene, TEX.echo, 2, 32);
  addStripFrames(scene, TEX.lagDrone, 2, 32);
  addStripFrames(scene, TEX.spool, 2, 32);
  addStripFrames(scene, TEX.tracker, 2, 32);
  addStripFrames(scene, TEX.flare, 2, 32);
  addStripFrames(scene, TEX.umbra, 2, 32);
}

function addStripFrames(scene: Phaser.Scene, key: string, count: number, size: number): void {
  const texture = scene.textures.get(key);
  if (texture.frameTotal > 1) return;
  for (let i = 0; i < count; i++) {
    texture.add(i, 0, i * size, 0, size, size);
  }
}

function hex(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

function drawThemeTileBody(ctx: Ctx, themeName: string, palette: TilePalette): void {
  ctx.fillStyle = hex(palette.fill);
  ctx.fillRect(0, 0, 32, 32);
  ctx.fillStyle = hex(palette.edge);
  switch (themeName) {
    case 'lcd':
      ctx.globalAlpha = 0.35;
      for (let y = 4; y < 32; y += 8) {
        for (let x = 4; x < 32; x += 8) ctx.fillRect(x, y, 2, 2);
      }
      break;
    case 'glitch':
      ctx.globalAlpha = 0.4;
      ctx.fillRect(4, 10, 20, 1);
      ctx.fillRect(10, 19, 18, 1);
      ctx.fillRect(2, 26, 12, 1);
      break;
    default:
      ctx.globalAlpha = themeName === 'neon' ? 0.35 : 0.5;
      ctx.fillRect(0, 0, 32, 1);
      ctx.fillRect(0, 31, 32, 1);
      ctx.fillRect(0, 0, 1, 32);
      ctx.fillRect(31, 0, 1, 32);
      break;
  }
  ctx.globalAlpha = 1;
}

/**
 * Generates the two solid-tile textures for a themed channel (idempotent) and
 * returns their keys: `top` for exposed tiles, `fill` for buried ones.
 */
export function ensureThemeTiles(
  scene: Phaser.Scene,
  themeName: string,
  palette: TilePalette,
): { top: string; fill: string } {
  const keys = { top: `tile-top-${themeName}`, fill: `tile-fill-${themeName}` };
  makeCanvas(scene, keys.fill, 32, 32, (ctx) => drawThemeTileBody(ctx, themeName, palette));
  makeCanvas(scene, keys.top, 32, 32, (ctx) => {
    drawThemeTileBody(ctx, themeName, palette);
    ctx.fillStyle = hex(palette.top);
    ctx.fillRect(0, 0, 32, 6);
    ctx.fillStyle = hex(palette.edge);
    ctx.fillRect(0, 6, 32, 1);
  });
  return keys;
}
