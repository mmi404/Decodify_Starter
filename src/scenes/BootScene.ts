import Phaser from 'phaser';
import { GAME, SCENES } from '@/config/game';
import { loadTuningOverrides } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { registerAnimations } from '@/core/animations';
import { createBackground } from '@/core/background';
import { loadPixelFonts } from '@/core/fonts';
import { createGameTextures } from '@/core/textures';
import { initSignalFm } from '@/ai/dj';
import { initDjVoice } from '@/ai/voice';
import { initAudio, isMuted, preloadAudio } from '@/core/sfx';
import { PLAYER_SPEC } from '@/content/player';
import { initMilestones } from '@/milestones/tracker';
import { save } from '@/systems/SaveManager';
import { addCrtOverlay } from '@/ui/crt';
import { onKeyPress } from '@/ui/keyPress';

/**
 * Boot: build the generated art and restore tuning, then move on.
 * Nothing is drawn here — this scene exists so the rest of the game can assume
 * textures already exist. Animations are registered at the end of preload, so
 * custom spritesheets have loaded by then.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super(SCENES.BOOT);
  }

  create(): void {
    loadTuningOverrides();
    createGameTextures(this);
    this.scene.start(SCENES.PRELOAD);
  }
}

/**
 * Preload: the place to load external files.
 *
 * The starter has none, so this scene is instant. It is still here because
 * every workshop participant eventually adds a sprite, and this is where it
 * goes. See docs/CHARACTERS.md for the full draw → export → load walkthrough.
 */
export class PreloadScene extends Phaser.Scene {
  constructor() {
    super(SCENES.PRELOAD);
  }

  preload(): void {
    // Sound effects and music (public/audio). Missing files only log a warning.
    preloadAudio(this);

    // Ready-made examples live in public/assets/demo-*.png. Uncomment to try
    // them before drawing your own (see docs/CHARACTERS.md).
    // this.load.spritesheet('demo-hero', 'assets/demo-hero.png', {
    //   frameWidth: 32,
    //   frameHeight: 32,
    // });
    // this.load.image('demo-npc', 'assets/demo-npc.png');
    // this.load.spritesheet('demo-enemy', 'assets/demo-enemy.png', {
    //   frameWidth: 32,
    //   frameHeight: 32,
    // });
    //
    // Your hero: an 8-frame strip, 32×32 per frame (256×32 total).
    // this.load.spritesheet('my-hero', 'assets/hero.png', {
    //   frameWidth: 32,
    //   frameHeight: 32,
    // });
    //
    // NPC or single sprite: a 32×32 PNG with a transparent background.
    // this.load.image('npc-smith', 'assets/npc-smith.png');
    //
    // Then point `PLAYER_SPEC.texture` (src/content/player.ts) or the level
    // object's `"texture"` at the new key.
  }

  create(): void {
    // Animations are registered *after* preload, so a custom hero sheet is
    // guaranteed to exist when the animation frames are resolved.
    registerAnimations(this, PLAYER_SPEC);
    initAudio(this.game);
    initSignalFm();
    initMilestones();
    initDjVoice();
    void loadPixelFonts().then(() => this.scene.start(SCENES.TITLE));
  }
}

export class TitleScene extends Phaser.Scene {
  private soundText?: Phaser.GameObjects.Text;

  override update(): void {
    const label = isMuted() ? 'SOUND OFF · press M' : 'SOUND ON · M to mute';
    if (this.soundText && this.soundText.text !== label) {
      this.soundText.setText(label).setColor(isMuted() ? '#ff8fa3' : '#c9d6e8');
    }
  }

  private resetArmed = false;
  private resetArmEvent?: Phaser.Time.TimerEvent;
  private footer!: Phaser.GameObjects.Text;
  /** True once the guide has been asked for, until this screen comes back. */
  private leaving = false;

  constructor() {
    super(SCENES.TITLE);
  }

  create(): void {
    // A scene keeps its fields between runs, so a visit to the guide and back
    // would otherwise leave the erase armed and the next single R press wipes
    // the save.
    this.resetArmed = false;
    this.leaving = false;
    this.events.once('shutdown', () => {
      this.resetArmEvent?.remove(false);
      this.resetArmEvent = undefined;
    });
    createBackground(this, resolveTheme('neon'), GAME.WIDTH);

    const centerX = GAME.WIDTH / 2;

    this.add
      .text(centerX, 150, 'DECODIFY', {
        fontFamily: GAME.PIXEL,
        fontSize: '54px',
        color: '#f4f1ff',
        stroke: '#ff3d8b',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setShadow(0, 6, '#00000055', 12);

    const subtitle = this.add
      .text(centerX, 214, 'SIGNAL LOST', {
        fontFamily: GAME.PIXEL,
        fontSize: '18px',
        color: '#19e3d0',
        letterSpacing: 6,
      })
      .setOrigin(0.5)
      .setShadow(0, 4, '#00000066', 10)
      .setAlpha(0.7);
    this.tweens.add({
      targets: subtitle,
      alpha: 1,
      duration: 1200,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    const hero = this.add.sprite(centerX, 300, PLAYER_SPEC.texture, 0).setScale(3);
    hero.play('player-run');
    this.tweens.add({
      targets: hero,
      y: 284,
      duration: 420,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Dark band behind the prompt and controls so they read over the skyline.
    this.add.rectangle(centerX, 448, GAME.WIDTH, 184, 0x0b0718, 0.78);

    const pressEnter = this.add
      .text(centerX, 392, 'PRESS ENTER  ·  INSERT COIN', {
        fontFamily: GAME.PIXEL,
        fontSize: '14px',
        color: '#ffd166',
        stroke: '#1a0b2e',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setShadow(0, 3, '#00000066', 6);
    this.tweens.add({
      targets: pressEnter,
      alpha: 0.2,
      duration: 500,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    const controlsText = this.add
      .text(
        centerX,
        444,
        'A/D ←→ move    SPACE jump    C flip channel    M mute    F Signal FM    V voice    ESC pause',
        {
          fontFamily: GAME.TERM,
          fontSize: '20px',
          color: '#c9d6e8',
        },
      )
      .setOrigin(0.5);
    if (controlsText.width > GAME.WIDTH - 40) {
      controlsText.setScale((GAME.WIDTH - 40) / controlsText.width);
    }

    this.footer = this.add
      .text(centerX, GAME.HEIGHT - 28, 'Broadcast build · R R resets progress', {
        fontFamily: GAME.TERM,
        fontSize: '18px',
        color: '#c9d6e8',
      })
      .setOrigin(0.5);

    addCrtOverlay(this);

    // Sound state is remembered between visits, so show it here: a saved mute
    // otherwise looks like broken audio. Browsers also keep sound off until
    // the first key press or click.
    this.soundText = this.add
      .text(GAME.WIDTH - 16, 14, '', { fontFamily: GAME.TERM, fontSize: '20px', color: '#c9d6e8' })
      .setOrigin(1, 0)
      .setDepth(1000);

    onKeyPress(this, ['keydown-ENTER', 'keydown-SPACE'], () => this.play());
    this.input.once('pointerdown', () => this.play());
    onKeyPress(this, 'keydown-R', () => this.resetProgress());
    this.cameras.main.fadeIn(220, 0, 0, 0);
  }

  private play(): void {
    // A key and a click (or ENTER and SPACE) can both land before the screen
    // changes. Asking twice would start the guide twice.
    if (this.leaving) return;
    this.leaving = true;
    // From the title the guide always opens on CH 01, whatever the save
    // holds: an old save can have a level unlocked on any channel.
    this.scene.start(SCENES.LEVEL_SELECT, { restore: false });
  }

  private resetProgress(): void {
    if (!this.resetArmed) {
      this.resetArmed = true;
      this.footer.setText('Press R again to erase saved progress').setColor('#ffb4b4');
      this.resetArmEvent?.remove(false);
      this.resetArmEvent = this.time.delayedCall(2500, () => {
        this.resetArmed = false;
        this.resetArmEvent = undefined;
        if (!this.sys.isActive()) return;
        this.footer.setText('Broadcast build · R R resets progress').setColor('#c9d6e8');
      });
      return;
    }

    this.resetArmEvent?.remove(false);
    this.resetArmEvent = undefined;
    save.reset();
    this.resetArmed = false;
    this.footer.setText('Progress erased.').setColor('#b7f0c8');
  }
}
