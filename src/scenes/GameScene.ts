import Phaser from 'phaser';
import { setPlayerTile } from '@/ai/dj';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { TUNING } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { createPlayer } from '@/content/player';
import { playSfx } from '@/core/sfx';
import { BAND_COLOR, type BandBlock } from '@/entities/BandBlock';
import type { Checkpoint } from '@/entities/Checkpoint';
import type { Coin } from '@/entities/Coin';
import type { DataBlock } from '@/entities/DataBlock';
import { Echo } from '@/entities/Echo';
import type { EchoCache } from '@/entities/EchoCache';
import type { Enemy } from '@/entities/Enemy';
import type { Flare } from '@/entities/Flare';
import type { Glyph } from '@/entities/Glyph';
import type { MovingPlatform } from '@/entities/MovingPlatform';
import type { Npc } from '@/entities/Npc';
import type { NullWall } from '@/entities/NullWall';
import type { Player } from '@/entities/Player';
import type { PrismShard } from '@/entities/PrismShard';
import type { RewindSpool } from '@/entities/RewindSpool';
import type { SequenceGate } from '@/entities/SequenceGate';
import type { SignalBridge } from '@/entities/SignalBridge';
import type { SignalCell } from '@/entities/SignalCell';
import type { Spring } from '@/entities/Spring';
import type { DeadWall } from '@/entities/DeadWall';
import { getLevel, nextLevel } from '@/levels/worlds';
import { StaticJammer, JAM_RADIUS } from '@/entities/enemies/StaticJammer';
import { TwinDrone } from '@/entities/enemies/TwinDrone';
import { Tracker } from '@/entities/enemies/Tracker';
import { Umbra } from '@/entities/enemies/Umbra';
import { channel, jamStrength } from '@/systems/channel';
import { echoField, lagTrail, resetLagState } from '@/systems/lagState';
import { nullJamStrength } from '@/systems/nullwall';
import { RewindBank, resolveRewind, REWIND_LANDING_SPEED } from '@/systems/spool';
import { courierStandsOn, courierStandsOnSolidBridge } from '@/systems/bridge';
import { Flare as FlareRule, lightRadius, type FlareReading } from '@/systems/flare';
import { DarknessOverlay } from '@/ui/DarknessOverlay';
import { gateInputFromKey, type GateInput } from '@/systems/sequenceGate';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { LevelManager } from '@/systems/LevelManager';
import { overdrive } from '@/systems/overdrive';
import { prismFlip } from '@/systems/prism';
import { save } from '@/systems/SaveManager';
import { session } from '@/systems/session';
import { TuningPanel } from '@/ui/TuningPanel';
import { onKeyPress } from '@/ui/keyPress';
import type { DeathCause, LevelDef, RunResult } from '@/types';

export interface WorldGroups {
  coins: Phaser.Physics.Arcade.Group;
  enemies: Phaser.Physics.Arcade.Group;
  npcs: Phaser.Physics.Arcade.StaticGroup;
  springs: Phaser.Physics.Arcade.StaticGroup;
  hazards: Phaser.Physics.Arcade.StaticGroup;
  platforms: Phaser.Physics.Arcade.Group;
  glyphs: Phaser.Physics.Arcade.Group;
  gates: Phaser.Physics.Arcade.StaticGroup;
  bands: Phaser.Physics.Arcade.StaticGroup;
  checkpoints: Phaser.Physics.Arcade.StaticGroup;
  /** The Signal Cells: pickups that grant the overdrive. */
  cells: Phaser.Physics.Arcade.Group;
  /** The Dead Channel Walls: blockers that the overdrive burns through. */
  deadWalls: Phaser.Physics.Arcade.StaticGroup;
  /** The Prism Shards: pickups that flip the lane, jam-proof. */
  prisms: Phaser.Physics.Arcade.Group;
  /** The Null Walls: blockers that jam the lane flip around them. */
  nullWalls: Phaser.Physics.Arcade.StaticGroup;
  /** The shut shells of the Twin Drones: the walls they turn into. */
  twinShells: Phaser.Physics.Arcade.StaticGroup;
  /** The Echo Caches: pickups that leave a decoy of the courier behind. */
  echoes: Phaser.Physics.Arcade.Group;
  /** The Data Blocks: blockers that flicker between solid and open. */
  flickerBlocks: Phaser.Physics.Arcade.StaticGroup;
  /** The Rewind Spools: pickups that bank a rewind. */
  spools: Phaser.Physics.Arcade.Group;
  /** The Signal Bridges: blockers that are solid in one lane only. */
  bridges: Phaser.Physics.Arcade.StaticGroup;
  /** The Flares: pickups that light the dark for a few seconds. */
  flares: Phaser.Physics.Arcade.Group;
  /** The Sequence Gates: blockers that open when you repeat their arrows. */
  sequenceGates: Phaser.Physics.Arcade.StaticGroup;
}

interface GameSceneData {
  levelId?: string;
}

/**
 * The level scene: builds the world, owns the player, and resolves every
 * interaction (collect, stomp, hurt, bounce, finish).
 *
 * Deliberately flat — you can read it top to bottom. Systems live in
 * `src/systems` so this file stays about *rules*, not plumbing.
 */
export class GameScene extends Phaser.Scene {
  groups!: WorldGroups;
  level!: LevelManager;
  player!: Player;
  levelDef!: LevelDef;

  /**
   * The rewinds the courier is carrying.
   *
   * A spool banks one, and pressing `X` spends one to snap back to the last
   * relay antenna. The bank lives in the scene, so a death and a respawn
   * start the courier with an empty bank again.
   */
  readonly rewinds = new RewindBank();

  /**
   * The Flare the courier is carrying.
   *
   * The tower is dark, so the courier always has a small glow of their own.
   * A Flare widens it for a few seconds. The rule lives in `src/systems/flare.ts`.
   */
  readonly flare = new FlareRule();

  /**
   * The light the courier is carrying, drawn as a soft circle.
   *
   * It is a graphics object that lives in the world, so it scrolls with the
   * camera and sits under the entities.
   */
  private lightGlow?: Phaser.GameObjects.Graphics;

  /**
   * The blackout: the dark the courier is walking through.
   *
   * Only the Signal Blackout has one. It is drawn over the world and under
   * the HUD, and the hole of light in it follows the courier.
   */
  private darkness?: DarknessOverlay;

  private finished = false;
  private dying = false;
  /** True from the moment the last life is gone until the game-over screen. */
  private over = false;
  /** True from the moment a pause has been asked for until play starts again. */
  private pausing = false;
  private lastTileReport = 0;
  private lastJamReported = 0;
  /** True once the player has been warned about a Null Wall's jam. */
  private nullWarned = false;
  /** The Null Walls whose jam radius the courier is inside right now. */
  private nullInside = new Set<NullWall>();
  private tuning?: TuningPanel;
  /** Last-seen platform positions, so we can compute their per-frame motion. */
  private platformPrev = new Map<MovingPlatform, { x: number; y: number }>();
  /** Landing-dust tracking: where the player left the ground, and whether they were grounded. */
  private wasGrounded = false;
  private leaveY = 0;

  constructor() {
    super(SCENES.GAME);
  }

  create(data: GameSceneData): void {
    const levelId = data.levelId ?? gameState.currentLevelId;
    const def = getLevel(levelId);
    if (!def) {
      // The level is missing, so there is no channel to come back to: the
      // guide opens on CH 01.
      this.scene.start(SCENES.LEVEL_SELECT, { restore: false });
      return;
    }

    this.levelDef = def;
    this.finished = false;
    this.dying = false;
    this.over = false;
    this.pausing = false;
    this.hitStopping = false;
    this.lastJamReported = 0;
    this.nullWarned = false;
    this.nullInside.clear();
    this.platformPrev.clear();
    channel.reset();
    // A new attempt starts without an overdrive.
    overdrive.reset();
    // And without a banked rewind: a spool has to be picked up again.
    this.rewinds.reset();
    // And without a lit Flare: the tower starts dark.
    this.flare.reset();
    // The glow drawn last attempt was destroyed with that scene's display
    // list, so the field must not still point at it.
    this.lightGlow = undefined;
    session.enterLevel(def.id);

    // Respawn from a relay antenna: restore letters BEFORE the level is built
    // so cipher gates that are already spellable start open.
    const cp = session.checkpoint?.levelId === def.id ? session.checkpoint : null;
    if (cp) {
      session.restoreGlyphs(cp.glyphs);
      channel.band = cp.band;
    }
    gameState.startLevel(def.id);
    // Respawning at an antenna resumes the clock from when it was touched, so a
    // checkpoint can never record a falsely short best time.
    if (cp?.timeMs) gameState.levelTimeMs = cp.timeMs;
    input.clearTransient();

    this.physics.world.gravity.y = TUNING.gravity;

    const theme = resolveTheme(def.theme);
    createBackground(this, theme, (def.map[0]?.length ?? 0) * GAME.TILE_SIZE);

    // The Signal Blackout is the one channel that is played in the dark.
    // Every other channel keeps its own look, unchanged.
    if (theme.style === 'blackout') {
      this.darkness = new DarknessOverlay(this);
    } else {
      this.darkness = undefined;
    }

    this.groups = {
      coins: this.physics.add.group({ allowGravity: false }),
      enemies: this.physics.add.group(),
      npcs: this.physics.add.staticGroup(),
      springs: this.physics.add.staticGroup(),
      hazards: this.physics.add.staticGroup(),
      platforms: this.physics.add.group({ allowGravity: false }),
      glyphs: this.physics.add.group({ allowGravity: false }),
      gates: this.physics.add.staticGroup(),
      bands: this.physics.add.staticGroup(),
      checkpoints: this.physics.add.staticGroup(),
      cells: this.physics.add.group({ allowGravity: false }),
      deadWalls: this.physics.add.staticGroup(),
      prisms: this.physics.add.group({ allowGravity: false }),
      nullWalls: this.physics.add.staticGroup(),
      twinShells: this.physics.add.staticGroup(),
      echoes: this.physics.add.group({ allowGravity: false }),
      flickerBlocks: this.physics.add.staticGroup(),
      spools: this.physics.add.group({ allowGravity: false }),
      bridges: this.physics.add.staticGroup(),
      flares: this.physics.add.group({ allowGravity: false }),
      sequenceGates: this.physics.add.staticGroup(),
    };

    this.level = new LevelManager(this, def);
    this.level.build();

    const start = cp ?? def.playerStart;
    const spawn = this.level.tileToWorld(start.x, start.y);
    this.player = createPlayer(this, spawn.x, spawn.y);
    this.player.blinkUntil = this.time.now + 600;
    this.wasGrounded = false;
    this.leaveY = this.player.y;

    // The Lag Drone reads the courier's history, so a new attempt starts with
    // a clean trail. The spawn is the fallback point for the drone.
    resetLagState(spawn.x, spawn.y);

    this.setupCamera();
    this.setupCollisions();
    this.applyBand(true);
    bus.emit('channel:changed', { band: channel.band, jammed: channel.jammed, initial: true });

    // HUD is a parallel scene so it never scrolls or fades with the camera.
    this.scene.launch(SCENES.HUD, { levelId: def.id });
    this.scene.bringToTop(SCENES.HUD);

    bus.emit('level:started', {
      levelId: def.id,
      name: def.name,
      hint: def.hint,
      lives: gameState.lives,
      coins: gameState.coins,
      score: gameState.score,
    });

    this.bindKeys();

    const offFlip = bus.on('input:flip', () => this.flipChannel());
    const offPause = bus.on('input:pause', () => this.pauseGame());
    this.cameras.main.fadeIn(220, 0, 0, 0);

    this.events.once('shutdown', () => {
      offFlip();
      offPause();
      this.pausing = false;
      // The physics plugin may already have released its world here.
      this.physics.world?.resume();
      this.scene.stop(SCENES.HUD);
      this.tuning?.destroy();
      this.tuning = undefined;
      this.darkness?.destroy();
      this.darkness = undefined;
    });
  }

  override update(time: number, delta: number): void {
    if (!this.level || !this.player) return;

    // The game is running, so any pause that was asked for has happened and
    // the next one may be asked for.
    this.pausing = false;

    // Live-tunable gravity.
    this.physics.world.gravity.y = TUNING.gravity;

    if (this.finished || this.dying) return;
    gameState.tick(delta);

    this.player.update(time, delta);
    this.updateOverdrive();
    this.updateLag(time);
    this.updateFlickers(time);
    this.updateBridges();
    this.updateFlare(delta);
    this.updateSequenceGates(delta);
    if (time - this.lastTileReport > 250) {
      this.lastTileReport = time;
      setPlayerTile(this.player.x / GAME.TILE_SIZE, this.player.y / GAME.TILE_SIZE);
    }
    this.carryRiders();
    this.updateJamming();
    this.trackLanding();

    if (this.player.y > this.level.heightPx + 120) this.killPlayer('fall');
  }

  /* ------------------------------------------------------------- setup */

  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.level.widthPx, Math.max(this.level.heightPx, GAME.HEIGHT));
    cam.startFollow(this.player, true, 0.14, 0.14);
    cam.setDeadzone(150, 90);
    cam.fadeIn(220, 0, 0, 0);
  }

  private setupCollisions(): void {
    this.physics.add.collider(this.player, this.level.solids);
    // A one-way platform is solid only from above, and holding Down drops the
    // courier through it. The collider is skipped for as long as Down is held,
    // so the courier walks off the plank and falls, and a plank reached on the
    // way down is passed through as well.
    this.physics.add.collider(this.player, this.level.oneways, undefined, () => !input.down);
    this.physics.add.collider(this.player, this.groups.platforms);

    this.physics.add.collider(this.groups.enemies, this.level.solids);
    this.physics.add.collider(this.groups.enemies, this.level.oneways);
    this.physics.add.collider(this.groups.enemies, this.groups.platforms);
    this.physics.add.collider(this.groups.enemies, this.groups.enemies, undefined, (a, b) =>
      this.enemiesBlockEachOther(this.bodyOwner(a), this.bodyOwner(b)),
    );

    // Cipher gates are solid until opened (an opened gate disables its body).
    this.physics.add.collider(this.player, this.groups.gates);
    this.physics.add.collider(this.groups.enemies, this.groups.gates);

    // The Dead Channel Wall bars the way until it burns open. An opened wall
    // disables its own body, so this collider stops biting at that moment.
    //
    // The burn is triggered from the collide callback, not from an overlap:
    // a solid body stops the courier *flush* against the wall, and Phaser's
    // overlap needs a real intersection, so an overlap would never fire.
    this.physics.add.collider(this.player, this.groups.deadWalls, (_p, object) => {
      const wall = (object as Phaser.GameObjects.Rectangle).getData('owner') as DeadWall | undefined;
      if (wall) this.handleDeadWall(wall);
    });
    this.physics.add.collider(this.groups.enemies, this.groups.deadWalls);

    // The Null Wall is a solid slab of dead signal in every band, so it is
    // always in the way.
    this.physics.add.collider(this.player, this.groups.nullWalls);
    this.physics.add.collider(this.groups.enemies, this.groups.nullWalls);

    // Band blocks always have a body; only the active band actually blocks.
    const bandIsSolid = (_mover: unknown, block: unknown) =>
      (block as BandBlock).band === channel.band;
    this.physics.add.collider(this.player, this.groups.bands, undefined, bandIsSolid);
    this.physics.add.collider(this.groups.enemies, this.groups.bands, undefined, bandIsSolid);

    // The Twin Drone's shell is a wall while it is shut. The shell is a
    // separate body that hangs from the drone down to the floor, and it is
    // disabled the moment the shell pops open. Every other enemy is only ever
    // an overlap.
    this.physics.add.collider(this.player, this.groups.twinShells);

    // The Data Block is a wall while it is solid. It disables its own body
    // while it is open, so this collider stops biting at that moment.
    this.physics.add.collider(this.player, this.groups.flickerBlocks);
    this.physics.add.collider(this.groups.enemies, this.groups.flickerBlocks);

    // The Signal Bridge is solid in the lane it is tuned to. It retunes to
    // the courier's lane when they stand on it, so the bridge always stays
    // solid behind them.
    //
    // A bridge in the wrong lane is a hole and nothing else: the courier
    // falls through it, which is the whole point of picking a lane. The
    // flip case is safe because the scene retunes the bridge under the
    // courier's feet in the very frame they flip, so it never vanishes.
    const bridgeIsSolid = (_mover: unknown, block: unknown) => {
      const bridge = (block as Phaser.GameObjects.Rectangle).getData('owner') as
        | SignalBridge
        | undefined;
      if (!bridge) return false;
      return bridge.solidIn(channel.band);
    };
    this.physics.add.collider(this.player, this.groups.bridges, undefined, bridgeIsSolid);
    this.physics.add.collider(this.groups.enemies, this.groups.bridges, undefined, bridgeIsSolid);

    this.physics.add.overlap(this.player, this.groups.coins, (_p, object) => {
      this.handleCoin(object as Coin);
    });

    this.physics.add.overlap(this.player, this.groups.checkpoints, (_p, object) => {
      this.handleCheckpoint(object as Checkpoint);
    });

    this.physics.add.overlap(this.player, this.groups.glyphs, (_p, object) => {
      this.handleGlyph(object as Glyph);
    });

    this.physics.add.overlap(this.player, this.groups.enemies, (_p, object) => {
      this.handleEnemy(object as Enemy);
    });

    this.physics.add.overlap(this.player, this.groups.hazards, () => {
      this.killPlayer('spike');
    });

    this.physics.add.overlap(this.player, this.groups.springs, (_p, object) => {
      this.handleSpring(object as Spring);
    });

    this.physics.add.overlap(this.player, this.groups.npcs, (_p, object) => {
      (object as Npc).talk(this.time.now);
    });

    // The Signal Cell: picking it up starts the overdrive.
    this.physics.add.overlap(this.player, this.groups.cells, (_p, object) => {
      this.handleCell(object as SignalCell);
    });

    // The Prism Shard: picking it up swaps the lane, and it works even where
    // the flip is jammed.
    this.physics.add.overlap(this.player, this.groups.prisms, (_p, object) => {
      this.handlePrism(object as PrismShard);
    });

    // The Echo Cache: picking it up drops a decoy of the courier.
    this.physics.add.overlap(this.player, this.groups.echoes, (_p, object) => {
      this.handleEchoCache(object as EchoCache);
    });

    // The Rewind Spool: picking it up banks a rewind.
    this.physics.add.overlap(this.player, this.groups.spools, (_p, object) => {
      this.handleSpool(object as RewindSpool);
    });

    // The Flare: picking it up lights the tower for a few seconds.
    this.physics.add.overlap(this.player, this.groups.flares, (_p, object) => {
      this.handleFlare(object as Flare);
    });

    // The Sequence Gate is a wall until the courier repeats its arrows.
    this.physics.add.collider(this.player, this.groups.sequenceGates);
    this.physics.add.collider(this.groups.enemies, this.groups.sequenceGates);

    if (this.level.goal) {
      this.physics.add.overlap(this.player, this.level.goal, () => {
        this.completeLevel();
      });
    }
  }

  /**
   * Do these two enemies bump into each other?
   *
   * The Tracker is the odd one out: its position is decided entirely by its
   * brain, and its rule is "crawl to the spot where the courier stopped". A
   * walker that can shove it would break that rule — the Tracker would be
   * pushed off the spot the courier stopped at and dragged across the level,
   * and in a level where a pit follows it could be pushed into the pit, where
   * the courier can no longer reach it to stomp it.
   *
   * So the Tracker neither pushes other enemies nor is pushed by them. It
   * still collides with the world: it rests on the floor like everything
   * else.
   */
  private enemiesBlockEachOther(
    a: Phaser.GameObjects.GameObject | null,
    b: Phaser.GameObjects.GameObject | null,
  ): boolean {
    const isTracker = (o: Phaser.GameObjects.GameObject | null) => o instanceof Tracker;
    return !isTracker(a) && !isTracker(b);
  }

  /** The game object a physics body belongs to, if it has one. */
  private bodyOwner(body: unknown): Phaser.GameObjects.GameObject | null {
    // Phaser hands the process callback the game objects themselves for a
    // group-vs-group collider, and the bodies for a body-vs-body one.
    const maybe = body as {
      gameObject?: Phaser.GameObjects.GameObject;
      parent?: Phaser.GameObjects.GameObject;
    };
    if (maybe.gameObject) return maybe.gameObject;
    if (body instanceof Phaser.GameObjects.GameObject) return body;
    return maybe.parent ?? null;
  }

  private bindKeys(): void {
    onKeyPress(this, ['keydown-ESC', 'keydown-P'], () => this.pauseGame());
    onKeyPress(this, 'keydown-R', () => {
      // Once the last life is gone the run is over and the game-over screen is
      // on its way: restarting the scene here would cancel it and leave the
      // player playing with no hearts.
      if (this.finished || this.over) return;
      session.restartLevel();
      this.scene.restart({ levelId: this.levelDef.id });
    });
    onKeyPress(this, 'keydown-C', () => this.flipChannel());
    onKeyPress(this, 'keydown-X', () => this.doRewind());
    // The Sequence Gate's arrows: the number keys 1 to 4. They are not the
    // arrow keys, because the arrow keys are how the courier moves.
    //
    // Phaser names its events after the KEY CODE name, not after the DOM
    // code: the digit row is ONE..FOUR and the number pad is NUMPAD_ONE..
    // NUMPAD_FOUR. Listening for `keydown-Digit1` would never fire.
    for (const [name, code] of [
      ['ONE', Phaser.Input.Keyboard.KeyCodes.ONE],
      ['TWO', Phaser.Input.Keyboard.KeyCodes.TWO],
      ['THREE', Phaser.Input.Keyboard.KeyCodes.THREE],
      ['FOUR', Phaser.Input.Keyboard.KeyCodes.FOUR],
      ['NUMPAD_ONE', Phaser.Input.Keyboard.KeyCodes.NUMPAD_ONE],
      ['NUMPAD_TWO', Phaser.Input.Keyboard.KeyCodes.NUMPAD_TWO],
      ['NUMPAD_THREE', Phaser.Input.Keyboard.KeyCodes.NUMPAD_THREE],
      ['NUMPAD_FOUR', Phaser.Input.Keyboard.KeyCodes.NUMPAD_FOUR],
    ] as const) {
      onKeyPress(this, `keydown-${name}`, () => {
        const gateInput = gateInputFromKey(code);
        if (gateInput) this.pressSequenceGates(gateInput);
      });
    }
    onKeyPress(this, 'keydown-BACKTICK', () => {
      if (!this.tuning) this.tuning = new TuningPanel(this);
      this.tuning.toggle();
    });
  }

  /* ------------------------------------------------------- interaction */

  private handleCoin(coin: Coin): void {
    if (!coin.collect()) return;
    gameState.addCoin();
    this.burst(coin.x, coin.y, 0xffd166, 6);
    this.floatText(coin.x, coin.y - 14, '+10', '#ffd166', true);
  }

  private handleCheckpoint(cp: Checkpoint): void {
    if (this.dying || this.finished) return;
    const saved = {
      levelId: this.levelDef.id,
      x: cp.tileX,
      y: cp.tileY,
      glyphs: [...session.glyphs],
      band: channel.band,
      timeMs: gameState.levelTimeMs,
    };
    // An antenna that is already lit still saves when the courier comes back
    // to it carrying something new: letters picked up since, or the other
    // lane. Without this a rewind (which lands on the last antenna with every
    // letter in hand) would lose them all on the next death. Standing on it
    // with nothing new stays silent.
    if (cp.isLit && !session.needsSave(saved)) return;
    for (const other of this.groups.checkpoints.getChildren()) {
      if (other !== cp) (other as Checkpoint).setLit(false);
    }
    session.setCheckpoint(saved);
    cp.setLit(true);
    playSfx('sfx_checkpoint', 0.5);
    this.floatText(cp.x, cp.y - 50, 'SIGNAL SAVED', '#19e3d0');
    this.burst(cp.x, cp.y - 24, 0x19e3d0, 8);
  }

  private handleGlyph(glyph: Glyph): void {
    if (!glyph.collect()) return;
    session.addGlyph(glyph.letter);
    this.burst(glyph.x, glyph.y, 0x19e3d0, 6);
  }

  private handleEnemy(enemy: Enemy): void {
    if (!enemy.alive) return;

    const player = this.player;
    // Coming down on the enemy is a stomp, unless the courier is still in the
    // air from a hit's knockback: a hit throws him up and away, and landing
    // on the enemy that hit him is a fall he did not choose, so it must not
    // kill the enemy and pay its points after a heart was already lost.
    const stomping =
      !player.knockedBack &&
      player.body.velocity.y > 40 &&
      player.body.bottom <= enemy.body.top + 18;

    // A Twin Drone with its shell shut cannot be stomped and does no damage:
    // it is a wall. The way past it is to flip the lane.
    if (enemy instanceof TwinDrone && enemy.isSolid) {
      bus.emit('twin:near', { x: enemy.x, y: enemy.y });
      return;
    }

    if (stomping) {
      enemy.kill();
      player.bounce();
      gameState.addScore(enemy.points);
      this.burst(enemy.x, enemy.y, 0x9a6cff, 8);
      this.cameras.main.shake(70, 0.0035);
      this.floatText(enemy.x, enemy.y - 24, `+${enemy.points}`, '#ffffff', true);
      this.hitStop(60);
      bus.emit('enemy:stomped', {
        x: enemy.x,
        y: enemy.y,
        points: enemy.points,
        kind: enemy.kind,
      });
      return;
    }

    // A crawling Tracker is harmless: it is low on the floor and the way past
    // it is to jump on it, so touching it never costs a life. Only a diving
    // Tracker hurts.
    if (enemy instanceof Tracker && enemy.harmless) return;

    // An Umbra in the dark is harmless: it is not there as far as the courier
    // is concerned. Only a *lit* Umbra hurts, and it was on screen when it
    // touched them.
    if (enemy instanceof Umbra && enemy.harmless) return;

    // The shield takes one hit from an enemy, not spikes or pits: a spike or
    // a fall calls `killPlayer` and never gets here.
    if (overdrive.absorbHit()) {
      this.burst(player.x, player.y, 0x9dff5c, 10);
      this.floatText(player.x, player.y - 36, 'SHIELD DOWN', '#9dff5c');
      playSfx('sfx_denied', 0.4);
      player.grantInvulnerability(this.time.now, 400);
      return;
    }

    if (!player.hurt(enemy.x, this.time.now)) return;
    this.burst(player.x, player.y, 0xff6b6b, 5);
    const alive = gameState.loseLife();
    const deaths = session.recordDeath();
    bus.emit('player:died', { levelId: this.levelDef.id, cause: 'enemy', deaths });
    // `gameOver` sets `over` at once, so no key can restart or pause the
    // scene while the game-over screen is on its way.
    if (!alive) this.gameOver();
  }

  private handleSpring(spring: Spring): void {
    const player = this.player;
    // Only launch when not already travelling upward: avoids re-triggering.
    if (player.body.velocity.y < -50 || !spring.canTrigger()) return;
    spring.trigger();
    playSfx('sfx_spring', 0.45);
    player.springBounce();
    this.burst(spring.x, spring.y - 8, 0xff8ba5, 6);
  }

  /* ------------------------------------------------------- Green Glass */

  /** The Signal Cell was picked up: start (or refresh) the overdrive. */
  private handleCell(cell: SignalCell): void {
    if (!cell.collect()) return;
    overdrive.start(gameState.levelTimeMs);
    playSfx('sfx_cell', 0.55);
    this.burst(cell.x, cell.y, 0x9dff5c, 12);
    this.floatText(cell.x, cell.y - 18, 'OVERDRIVE', '#9dff5c');
    bus.emit('cell:collected', { x: cell.x, y: cell.y });
  }

  /**
   * The courier touched a Dead Channel Wall.
   *
   * The wall only burns open while the overdrive is running; it then stays
   * open for the rest of the attempt.
   */
  private handleDeadWall(wall: DeadWall): void {
    bus.emit('deadwall:near', {
      x: wall.rect.x + wall.rect.w / 2,
      y: wall.rect.y + wall.rect.h / 2,
    });
    if (!wall.touch(overdrive.active)) return;
    playSfx('sfx_burn', 0.6);
    this.burst(wall.rect.x + wall.rect.w / 2, wall.rect.y + wall.rect.h / 2, 0xff8ba5, 16);
    this.floatText(wall.rect.x + wall.rect.w / 2, wall.rect.y - 6, 'CHANNEL OPEN', '#ff8ba5');
    this.cameras.main.shake(90, 0.004);
  }

  /* ------------------------------------------------------- Neon Dusk */

  /**
   * The Prism Shard was picked up: swap the lane.
   *
   * The swap is jam-proof, so it works even inside a Null Wall's jam radius.
   * It still refuses to crush the courier: if a block of the other band would
   * appear inside them, the shard is not spent and the player can step clear
   * and try again.
   */
  private handlePrism(shard: PrismShard): void {
    if (!shard.canCollect()) return;
    const body = this.player.body;
    const playerRect = {
      x: body.left + 1,
      y: body.top + 1,
      w: Math.max(0, body.width - 2),
      h: Math.max(0, body.height - 2),
    };
    const blocks = this.groups.bands
      .getChildren()
      .map((child) => child as BandBlock)
      .map((block) => ({ band: block.band, rect: block.rect }));

    const result = prismFlip(channel.band, playerRect, blocks);
    if (!result.ok) {
      // The swap is refused, so the shard is not spent: the courier steps
      // clear and can take it again.
      this.floatText(this.player.x, this.player.y - 36, 'BLOCKED', '#ff6b6b');
      bus.emit('channel:denied', { reason: 'blocked' });
      return;
    }

    shard.collect();
    channel.band = result.band;
    this.applyBand(false);
    bus.emit('channel:changed', { band: channel.band, jammed: channel.jammed });
    const color = BAND_COLOR[result.band];
    this.cameras.main.flash(90, (color >> 16) & 0xff, (color >> 8) & 0xff, color & 0xff, false);
    this.burst(shard.x, shard.y, color, 10);
    this.floatText(shard.x, shard.y - 18, 'LANE SWAP', '#ffffff');
    playSfx('sfx_prism', 0.55);
    bus.emit('prism:collected', { x: shard.x, y: shard.y });
  }

  /**
   * The courier came within a Null Wall's jam radius.
   *
   * Inside that radius the `C` key does nothing, so the game says so and
   * Puku gets to explain the wall.
   */
  private handleNullWall(wall: NullWall): void {
    const center = wall.center;
    bus.emit('nullwall:near', { x: center.x, y: center.y });
    if (!this.nullWarned) {
      this.nullWarned = true;
      playSfx('sfx_null', 0.45);
      this.floatText(center.x, center.y - wall.rect.h / 2 - 8, 'FLIP JAMMED', '#9a6cff');
    }
  }

  /** Count the overdrive down and let the walls finish burning open. */
  private updateOverdrive(): void {
    // The charge is counted on the level clock, which stops while the game is
    // paused, so a pause never costs any of the ten seconds.
    if (overdrive.tick(gameState.levelTimeMs)) {
      playSfx('sfx_denied', 0.25);
      this.floatText(this.player.x, this.player.y - 40, 'OVERDRIVE OFF', '#9a6cff');
    }
    for (const child of this.groups.deadWalls.getChildren()) {
      const wall = (child as Phaser.GameObjects.Rectangle).getData('owner') as DeadWall | undefined;
      if (!wall) continue;
      // `tick` returns true on the frame the wall finishes opening.
      if (wall.tick()) {
        bus.emit('deadwall:opened', {
          x: wall.rect.x + wall.rect.w / 2,
          y: wall.rect.y + wall.rect.h / 2,
        });
      }
    }
  }

  /* ------------------------------------------------------ Chromatic Lag */

  /**
   * The Echo Cache was picked up: drop a decoy of the courier.
   *
   * The decoy appears where the courier is standing, and the Lag Drone goes
   * after it instead of the courier. That is the whole mechanic: the echo is
   * bait, and it only lives a few seconds.
   */
  private handleEchoCache(cache: EchoCache): void {
    if (!cache.canCollect()) return;
    const now = this.time.now;
    cache.collect();
    // The echo is dropped where the courier is, not where the cache was, so
    // it reads as "a copy of you".
    const echo = new Echo(this, this.player.x, this.player.y, now);
    echoField.drop(this.player.x, this.player.y, now);
    playSfx('sfx_echo', 0.55);
    this.burst(this.player.x, this.player.y - 16, 0xff3d8b, 10);
    this.burst(this.player.x + 3, this.player.y - 16, 0x19e3d0, 10);
    this.floatText(this.player.x, this.player.y - 40, 'ECHO', '#19e3d0');
    bus.emit('echo:collected', { x: this.player.x, y: this.player.y });
  }

  /**
   * Keep the courier's trail up to date and advance the Data Blocks.
   *
   * The trail is what the Lag Drone reads, so it has to record where the
   * courier really is, every frame.
   */
  private updateLag(time: number): void {
    lagTrail.push(this.player.x, this.player.y, time);
  }

  /**
   * Advance every Data Block on the beat.
   *
   * A block that would go solid while the courier is touching it stays open
   * until they step clear, so it can never close on them. The block is also
   * told where the middle of the courier is, so it can tell a courier who got
   * through it from one who only stood against it.
   */
  private updateFlickers(time: number): void {
    const body = this.player.body;
    const cx = body.center.x;
    for (const child of this.groups.flickerBlocks.getChildren()) {
      const block = (child as Phaser.GameObjects.Rectangle).getData('owner') as
        | DataBlock
        | undefined;
      if (!block) continue;
      const touching =
        body.right > block.rect.x &&
        body.left < block.rect.x + block.rect.w &&
        body.bottom > block.rect.y &&
        body.top < block.rect.y + block.rect.h;
      block.tick(time, cx, touching);
    }
  }

  /* ---------------------------------------------------------- VHS Rewind */

  /**
   * The Rewind Spool was picked up: bank a rewind.
   *
   * Picking it up does nothing on its own. It puts one rewind in the
   * courier's pocket, and pressing `X` spends it.
   */
  private handleSpool(spool: RewindSpool): void {
    if (!spool.canCollect()) return;
    spool.collect();
    this.rewinds.add();
    bus.emit('rewinds:changed', { count: this.rewinds.available });
    playSfx('sfx_spool', 0.5);
    this.burst(spool.x, spool.y, 0xe8e2d0, 10);
    this.floatText(spool.x, spool.y - 20, 'REWIND READY', '#e8e2d0');
    bus.emit('spool:collected', { x: spool.x, y: spool.y });
  }

  /**
   * Spend a rewind: snap back to the last relay antenna.
   *
   * The courier arrives standing still, so a rewind never flings them out of
   * the antenna. With no spool in the pocket the key does nothing, and the
   * game says so.
   */
  private doRewind(): void {
    if (this.finished || this.dying || this.player.dead) return;

    const spawn = this.level.tileToWorld(this.levelDef.playerStart.x, this.levelDef.playerStart.y);
    const cp = session.checkpoint?.levelId === this.levelDef.id ? session.checkpoint : null;
    const checkpoint = cp ? this.level.tileToWorld(cp.x, cp.y) : null;

    const result = resolveRewind(this.rewinds, checkpoint, spawn);
    if (!result.ok) {
      playSfx('sfx_denied', 0.3);
      this.floatText(this.player.x, this.player.y - 36, 'NO REWIND', '#ff6b6b');
      bus.emit('rewind:empty', { x: this.player.x, y: this.player.y });
      return;
    }

    bus.emit('rewinds:changed', { count: this.rewinds.available });
    // A rewind is a cut: no inertia, no knockback, no camera lurch.
    this.player.body.setVelocity(REWIND_LANDING_SPEED, REWIND_LANDING_SPEED);
    this.player.x = result.x;
    this.player.y = result.y;
    this.player.blinkUntil = this.time.now + 500;
    this.cameras.main.flash(140, 232, 226, 208, false);
    playSfx('sfx_spool', 0.55);
    this.burst(result.x, result.y - 16, 0xe8e2d0, 14);
    this.floatText(result.x, result.y - 44, 'REWIND', '#e8e2d0');
    bus.emit('rewind:used', { x: result.x, y: result.y });
  }

  /**
   * Retune the Signal Bridges the courier is standing on.
   *
   * A bridge is solid in one lane. When the courier stands on it, it retunes
   * to their lane and stays solid behind them: a bridge you set by crossing
   * it. The retune is instant and audible, so the change is never a surprise.
   *
   * A bridge in the *wrong* lane is a hole, and it does not retune: the
   * courier falls through it, which is the whole point of picking a lane.
   */
  private updateBridges(): void {
    const playerRect = this.playerRect();
    for (const child of this.groups.bridges.getChildren()) {
      const bridge = (child as Phaser.GameObjects.Rectangle).getData('owner') as
        | SignalBridge
        | undefined;
      if (!bridge) continue;
      if (!courierStandsOnSolidBridge(bridge.rect, playerRect, channel.band, (b) => bridge.solidIn(b)))
        continue;
      this.retuneBridge(bridge);
    }
  }

  /**
   * Retune the one bridge the courier is standing on, if any.
   *
   * Used the moment the courier flips lane: the bridge they are on has to
   * follow them into the new lane, or they would fall through it. This one
   * retunes whatever lane the bridge was in, because the courier is
   * physically standing on it and it must not vanish under their feet.
   */
  private retuneBridgeUnderfoot(): void {
    const playerRect = this.playerRect();
    for (const child of this.groups.bridges.getChildren()) {
      const bridge = (child as Phaser.GameObjects.Rectangle).getData('owner') as
        | SignalBridge
        | undefined;
      if (!bridge) continue;
      if (!courierStandsOn(bridge.rect, playerRect)) continue;
      this.retuneBridge(bridge);
    }
  }

  /**
   * Retune one bridge to the courier's lane, with the sound and the spark.
   *
   * The bridge only ever retunes to the lane the courier is already in, so it
   * never appears inside them.
   */
  private retuneBridge(bridge: SignalBridge): void {
    if (!bridge.retuneTo(channel.band)) return;
    const color = BAND_COLOR[channel.band];
    playSfx('sfx_bridge', 0.45);
    this.burst(bridge.center.x, bridge.rect.y + 4, color, 8);
    bus.emit('bridge:retuned', { x: bridge.center.x, y: bridge.center.y, band: channel.band });
  }

  /* ------------------------------------------------------ Signal Blackout */

  /**
   * How the Flare is doing right now.
   *
   * The scene asks for this every frame, and so does the Umbra: the light
   * decides whether an Umbra is visible at all.
   */
  flareReading(): FlareReading {
    return this.flare.reading();
  }

  /**
   * Burn the Flare down and draw the light.
   *
   * The courier always has a small glow, so the level is never unreadable.
   * A burning Flare widens it, and the light fades out over the Flare's last
   * second rather than snapping off.
   */
  private updateFlare(delta: number): void {
    const reading = this.flare.update(delta);
    const radius = lightRadius(reading);

    // The blackout: the dark over the world, with the courier's light in it.
    if (this.darkness) {
      this.darkness.update(this.player.x, this.player.y, reading);
    }

    if (!this.lightGlow) {
      this.lightGlow = this.add.graphics().setDepth(DEPTH.background + 1);
    }
    const g = this.lightGlow;
    g.clear();

    // The courier's own glow: dim, but always there.
    const own = 0.5;
    const bright = reading.state === 'spent' ? own : reading.brightness;
    const x = this.player.x;
    const y = this.player.y;

    // A stack of translucent discs reads as a soft pool of light, and it is
    // cheap: no texture, no shader.
    for (let i = 0; i < 5; i++) {
      const t = (i + 1) / 5;
      g.fillStyle(0xffb347, 0.09 * bright * (1 - t * 0.55));
      g.fillCircle(x, y, radius * t);
    }
    // A brighter core, so the courier themselves are never lost in the dark.
    g.fillStyle(0xffe0a3, 0.14 * bright);
    g.fillCircle(x, y, 26);
  }

  /**
   * The Flare was picked up: light the tower.
   *
   * Every Flare burns for its full time, and one picked up while another is
   * still burning tops the light up to a full burn. The courier chooses when
   * to spend it, so the darkness is a resource they manage, not a timer that
   * runs out on them.
   */
  private handleFlare(flare: Flare): void {
    if (!flare.canCollect()) return;
    flare.collect();
    this.flare.ignite();
    playSfx('sfx_flare', 0.55);
    this.burst(flare.x, flare.y, 0xffb347, 16);
    this.floatText(flare.x, flare.y - 20, 'LIGHT', '#ffb347');
    this.cameras.main.flash(160, 255, 200, 120, false);
    bus.emit('flare:collected', { x: flare.x, y: flare.y });
  }

  /**
   * Feed the Sequence Gates the arrows the courier pressed.
   *
   * The gate is a dead broadcast door: it shows a short sequence of arrows,
   * and the courier has to press the same arrows in the same order. The
   * arrows are the same keys the courier moves with, so nothing new has to
   * be learned — the courier just has to look at the gate.
   *
   * Only the gate the courier is standing at takes the press. Every gate
   * listening at once would let one answer scribble on the doors further
   * down the level, and a door that is already half open when the courier
   * arrives cannot be read.
   */
  private pressSequenceGates(input: GateInput): void {
    for (const child of this.groups.sequenceGates.getChildren()) {
      const gate = (child as Phaser.GameObjects.Rectangle).getData('owner') as
        | SequenceGate
        | undefined;
      if (!gate || gate.isOpen) continue;
      if (!this.touchingSequenceGate(gate)) continue;
      const result = gate.press(input);
      // One sound per answer, and the answer picks it: the door opened, the
      // arrow was right and there is more to enter, or the arrow was wrong.
      // The press that opens the door must not also play the small blip of a
      // step, and a wrong arrow must not sound like a right one.
      if (result === 'open') {
        playSfx('sfx_sequence', 0.5);
        this.burst(gate.center.x, gate.center.y, 0xffb347, 14);
        this.floatText(gate.center.x, gate.center.y - 30, 'OPEN', '#ffb347');
        bus.emit('sequence:opened', { x: gate.center.x, y: gate.center.y });
      } else if (result === 'reset') {
        playSfx('sfx_denied', 0.3);
      } else if (result === 'step') {
        playSfx('sfx_sequence', 0.25);
      }
    }
  }

  /**
   * Is the courier at this gate?
   *
   * The courier has to be close enough to read the arrows, so the answer is
   * theirs to give. The check is a plain distance so it does not depend on
   * the physics body being exactly flush with the door.
   *
   * The reach is generous on purpose: a courier who has just landed from a
   * jump is not standing neatly in front of the door, and a door that
   * swallows an answer would be the worst kind of unfair.
   */
  private touchingSequenceGate(gate: SequenceGate): boolean {
    const dx = Math.abs(this.player.x - gate.center.x);
    const dy = Math.abs(this.player.y - gate.center.y);
    return dx <= GAME.TILE_SIZE * 4 && dy <= GAME.TILE_SIZE * 4;
  }

  /** Let the lit arrow on each Sequence Gate fade out. */
  private updateSequenceGates(delta: number): void {
    for (const child of this.groups.sequenceGates.getChildren()) {
      const gate = (child as Phaser.GameObjects.Rectangle).getData('owner') as
        | SequenceGate
        | undefined;
      if (!gate) continue;
      gate.tick(delta);
      // The arrows of a gate the courier is standing at are drawn above the
      // dark, so they are readable exactly when they have to be.
      gate.setReadable(!gate.isOpen && this.touchingSequenceGate(gate));
    }
  }

  /* ------------------------------------------------------------- state */
  private killPlayer(cause: DeathCause): void {
    if (this.dying || this.finished) return;
    this.dying = true;

    this.player.kill();
    const alive = gameState.loseLife();
    if (!alive) this.over = true;
    const deaths = session.recordDeath();
    bus.emit('player:died', { levelId: this.levelDef.id, cause, deaths });
    this.cameras.main.shake(140, 0.009);

    this.time.delayedCall(780, () => {
      if (alive) this.scene.restart({ levelId: this.levelDef.id });
      else this.gameOver();
    });
  }

  private gameOver(): void {
    if (this.finished) return;
    // Nothing may restart or pause the scene between here and the game-over
    // screen: the queued hand-over is cancelled by either.
    this.over = true;
    this.time.delayedCall(120, () => this.finishRun('gameover'));
  }

  private completeLevel(): void {
    if (this.finished || this.dying) return;
    this.finished = true;

    this.player.body.setVelocity(0, 0);
    this.player.body.enable = false;

    save.recordBest(this.levelDef.id, {
      coins: gameState.levelCoins,
      score: gameState.levelScore,
      timeMs: gameState.levelTimeMs,
    });

    const next = nextLevel(this.levelDef.id);
    if (next) save.unlock(next.id);

    bus.emit('level:complete', {
      levelId: this.levelDef.id,
      coins: gameState.levelCoins,
      score: gameState.levelScore,
      lives: gameState.lives,
      timeMs: gameState.levelTimeMs,
    });

    this.burst(this.player.x, this.player.y - 24, 0x7ef2d0, 18);
    this.cameras.main.flash(180, 255, 255, 255);

    const banner = this.add
      .text(GAME.WIDTH / 2, GAME.HEIGHT / 2 - 40, 'SIGNAL RESTORED', {
        fontFamily: GAME.PIXEL,
        fontSize: '22px',
        color: '#19e3d0',
        stroke: '#0b0716',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay)
      .setScale(0.6);
    this.tweens.add({ targets: banner, scale: 1, duration: 320, ease: 'Back.easeOut' });

    this.time.delayedCall(700, () => this.finishRun('complete'));
  }

  private finishRun(outcome: RunResult['outcome']): void {
    if (this.finished && outcome === 'gameover') return;
    this.finished = true;
    // A cleared level never resumes from an antenna. After a game over the
    // checkpoint stays, so an arcade CONTINUE resumes from the last antenna.
    if (outcome === 'complete') session.checkpoint = null;
    if (outcome === 'gameover') {
      bus.emit('game:over', { levelId: this.levelDef.id, coins: gameState.coins, score: gameState.score });
    }

    const result: RunResult = {
      outcome,
      levelId: this.levelDef.id,
      // The coins and points of *this* level, not the run totals: the result
      // screen puts them next to "best on this level", which is also a
      // per-level count.
      coins: gameState.levelCoins,
      score: gameState.levelScore,
      lives: outcome === 'gameover' ? 0 : gameState.lives,
    };

    this.scene.stop(SCENES.HUD);
    this.scene.start(SCENES.RESULT, result);
  }

  private pauseGame(): void {
    // `isPaused` matters for the HUD's button: the pause overlay does not
    // swallow clicks, so a second click would launch a second pause menu.
    // `pausing` covers the frame in between: a pause asked for is only
    // carried out on the next frame, so a second key press (or click) that
    // arrives before then would queue a second pause and a second menu.
    if (this.finished || this.dying || this.over || this.pausing || this.scene.isPaused()) return;
    this.pausing = true;
    this.scene.pause();
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelDef.id });
  }

  /* ---------------------------------------------------------- channel flip */

  /**
   * Strongest jam from any living Static Jammer or Null Wall decides whether
   * the `C` flip is jammed.
   */
  private updateJamming(): void {
    let strongest = 0;
    for (const child of this.groups.enemies.getChildren()) {
      if (!(child instanceof StaticJammer) || !child.alive) continue;
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, child.x, child.y);
      strongest = Math.max(strongest, jamStrength(dist, JAM_RADIUS));
    }
    // A Null Wall jams the flip around it, too. It is not a drone, so it is
    // not in the enemies group: the walls live in their own static group.
    for (const child of this.groups.nullWalls.getChildren()) {
      const wall = (child as Phaser.GameObjects.Rectangle).getData('owner') as NullWall | undefined;
      if (!wall) continue;
      if (!wall.jamsAt(this.player.x, this.player.y)) {
        this.nullInside.delete(wall);
        continue;
      }
      const nearestX = Math.max(wall.rect.x, Math.min(this.player.x, wall.rect.x + wall.rect.w));
      const nearestY = Math.max(wall.rect.y, Math.min(this.player.y, wall.rect.y + wall.rect.h));
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, nearestX, nearestY);
      strongest = Math.max(strongest, nullJamStrength(dist, wall.jamRadius));
      // Only the moment the courier comes into the radius counts, not every
      // frame they spend inside it: the milestone counts walls met, and a
      // wall met once must not count hundreds of times.
      if (!this.nullInside.has(wall)) {
        this.nullInside.add(wall);
        this.handleNullWall(wall);
      }
    }

    const jammed = strongest > 0;
    if (jammed !== channel.jammed) {
      channel.jammed = jammed;
      bus.emit('channel:changed', { band: channel.band, jammed });
      if (jammed) playSfx('sfx_static', 0.4);
    }
    if (Math.abs(strongest - this.lastJamReported) >= 0.1 || (strongest === 0 && this.lastJamReported !== 0)) {
      this.lastJamReported = strongest;
      bus.emit('jammer:near', { strength: strongest });
    }
  }


  /**
   * The courier's body as a plain rectangle.
   *
   * The body is trimmed by a pixel on each side so that a courier standing
   * exactly on a tile edge does not count as overlapping it.
   */
  private playerRect(): { x: number; y: number; w: number; h: number } {
    const body = this.player.body;
    return {
      x: body.left + 1,
      y: body.top + 1,
      w: Math.max(0, body.width - 2),
      h: Math.max(0, body.height - 2),
    };
  }

  private flipChannel(): void {
    if (this.finished || this.dying || this.player.dead) return;

    const playerRect = this.playerRect();
    const blocks = this.groups.bands
      .getChildren()
      .map((child) => child as BandBlock)
      .map((block) => ({ band: block.band, rect: block.rect }));

    const result = channel.tryFlip(playerRect, blocks);
    if (result.ok) {
      this.applyBand(false);
      // A bridge the courier is standing on follows them into the new lane
      // straight away, so flipping on a bridge never drops them through it.
      this.retuneBridgeUnderfoot();
      bus.emit('channel:changed', { band: channel.band, jammed: channel.jammed });
      const color = BAND_COLOR[result.band];
      this.cameras.main.flash(80, (color >> 16) & 0xff, (color >> 8) & 0xff, color & 0xff, false);
      this.burst(this.player.x, this.player.y, color, 6);
      return;
    }

    bus.emit('channel:denied', { reason: result.reason });
    this.cameras.main.shake(60, 0.002);
    this.floatText(this.player.x, this.player.y - 36, result.reason === 'jammed' ? 'JAMMED' : 'BLOCKED', '#ff6b6b');
  }

  /** Show the active band on every block. */
  private applyBand(instant: boolean): void {
    for (const child of this.groups.bands.getChildren()) {
      const block = child as BandBlock;
      block.setBandActive(block.band === channel.band, instant);
    }
  }

  /** Short text that rises and fades. */
  floatText(x: number, y: number, text: string, color: string, small = false): void {
    const label = this.add
      .text(
        x,
        y,
        text,
        small
          ? { fontFamily: GAME.TERM, fontSize: '18px', color, stroke: '#0b0716', strokeThickness: 3 }
          : { fontFamily: GAME.PIXEL, fontSize: '10px', color },
      )
      .setOrigin(0.5)
      .setDepth(DEPTH.effects);
    this.tweens.add({
      targets: label,
      y: y - 22,
      alpha: 0,
      duration: 700,
      onComplete: () => label.destroy(),
    });
  }

  /* -------------------------------------------------------- platform ride */

  /**
   * Carry whoever stands on a moving platform by its per-frame motion.
   *
   * We cannot use `platform.body.deltaX()` here: Arcade resets its delta after
   * the physics step, so by the time the scene's `update` runs it is always 0.
   * Instead we remember where each platform was last frame and move the rider
   * by the difference.
   */
  private carryRiders(): void {
    const body = this.player.body;
    const seen = new Set<MovingPlatform>();

    for (const child of this.groups.platforms.getChildren()) {
      const platform = child as MovingPlatform;
      const platformBody = platform.body;
      if (!platformBody || !platformBody.enable) continue;

      seen.add(platform);
      const prev = this.platformPrev.get(platform);
      const dx = prev ? platform.x - prev.x : 0;
      const dy = prev ? platform.y - prev.y : 0;
      this.platformPrev.set(platform, { x: platform.x, y: platform.y });
      if (dx === 0 && dy === 0) continue;

      if (!body.blocked.down) continue;
      if (Math.abs(body.bottom - platformBody.top) > 8) continue;
      if (body.right <= platformBody.left || body.left >= platformBody.right) continue;

      this.player.x += dx;
      this.player.y += dy;
    }

    for (const platform of this.platformPrev.keys()) {
      if (!seen.has(platform)) this.platformPrev.delete(platform);
    }
  }

  /* ------------------------------------------------------------ effects */

  private hitStopping = false;

  /** Freeze physics for a few ms on impact. Always resumes (also on shutdown). */
  private hitStop(ms: number): void {
    if (this.hitStopping) return;
    this.hitStopping = true;
    this.physics.world.pause();
    this.time.delayedCall(ms, () => {
      this.hitStopping = false;
      this.physics.world?.resume();
    });
  }

  /** Dust puff when landing after dropping more than ~2 tiles. */
  private trackLanding(): void {
    const body = this.player.body;
    const grounded = body.blocked.down || body.touching.down;
    if (this.wasGrounded && !grounded) this.leaveY = this.player.y;
    if (!this.wasGrounded && grounded) {
      if (this.player.y - this.leaveY > GAME.TILE_SIZE * 2) {
        const feetY = body.bottom;
        this.burst(this.player.x, feetY, 0xd8d2e8, 2, { min: 165, max: 195 }, 70);
        this.burst(this.player.x, feetY, 0xd8d2e8, 2, { min: -15, max: 15 }, 70);
      }
    }
    this.wasGrounded = grounded;
  }

  burst(
    x: number,
    y: number,
    tint: number,
    quantity: number,
    angle: { min: number; max: number } = { min: 200, max: 340 },
    maxSpeed = 190,
  ): void {
    const emitter = this.add.particles(x, y, TEX.particle, {
      speed: { min: Math.min(60, maxSpeed / 2), max: maxSpeed },
      angle,
      lifespan: 420,
      gravityY: 520,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      tint,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(quantity);
    this.time.delayedCall(700, () => emitter.destroy());
  }
}
