# Decodify: Signal Lost

**Decodify: Signal Lost** is a retro-TV platformer built on the Decodify starter (Phaser 3 + TypeScript) for the Decode December Online Preliminary Hackathon.

The broadcast tower went dark and every channel is scrambled. You are the Courier. Tune through dead channels, collect floating letters to **spell each channel's cipher word**, **flip between the pink and teal lanes** to cross the gaps, and bring the signal back. A pirate radio host, **Puku on Signal FM**, reacts to your run live through an AI model, and falls back to pre-recorded "tape" lines when you are offline.

**Play online:** https://mmi404.github.io/Decodify_Starter/ (GitHub Pages; Signal FM uses its offline TAPE lines there)

**Repository:** https://github.com/mmi404/Decodify_Starter

## Quickstart

Install **Node 22.12+ LTS**, then:

```bash
npm install
npm run dev
```

Open the printed URL, press Enter twice, and play. On Windows PowerShell, use `npm.cmd` if `npm` is blocked. On Level Select, press **`U`** to unlock every level.

## What we added

### The channel guide: 5 channels of 8 slots

The game is built around a **channel guide**: five channels, eight level slots
each, forty slots in total. **All forty levels are authored** and playable, from
the first step on Green Glass to the last broadcast on Signal Blackout.

| Channel | Key | Theme | Levels | Word | What it teaches |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **CH 01 Green Glass** | `lcd` | Monochrome green handset screen: stepped pixel hills, dot-matrix glass | 1-1 Warm Up, 1-2 Color Bars, 1-3 Ping, 1-4 Charge, 1-5 Charger, 1-6 Dead Wall, 1-7 Relay, 1-8 Blackout | PING | Basic movement, then letters and cipher gates; the Signal Cell, the Charger and the Dead Channel Wall |
| **CH 02 Neon Dusk Strip** | `neon` | 80s synthwave dusk: striped sun, skyline, palms | 2-1 Night Drive, 2-2 Refraction, 2-3 Shell Game, 2-4 Dead Signal, 2-5 Crossfade, 2-6 Static Split, 2-7 Hard Mix, 2-8 The Strip | TUNE, then STRIP | Lane flip (`C`), mid-air flips, the Static Jammer; the Prism Shard, the Twin Drone and the Null Wall |
| **CH 03 Chromatic Lag** | `glitch` | Glitchcore: RGB-split mountains, data blocks, jittering scanlines | 3-1 Lag Spike, 3-2 Echo Cache, 3-3 Delayed Reaction, 3-4 Broken Frame, 3-5 Bait, 3-6 Stuttered Door, 3-7 Worse Mix, 3-8 The Long Lag | CODE, then DECODE | Everything together, two gates, three lane bridges; then the Echo Cache, the Lag Drone and the Data Block |
| **CH 04 VHS Rewind** | `vhs` | Vaporwave VHS: teal and magenta grid floor, tracking-noise bands, a PLAY OSD | 4-1 Rewind, 4-2 Take Two, 4-3 Tracking Noise, 4-4 One Colour, 4-5 Second Run, 4-6 Dropout, 4-7 Head Switch, 4-8 Take It Back | TAPE, TRACK, SOLO, SPOOL, SWITCH, REWIND | Lane flips over spikes, then the Rewind Spool, the Tracker and the Signal Bridge |
| **CH 05 Signal Blackout** | `blackout` | The tower itself: no signal, no light, only what you remember | 5-1 Dark, 5-2 Something In It, 5-3 The Door, 5-4 Low Signal, 5-5 Both Ways, 5-6 Dropout, 5-7 Long Blackout, 5-8 Last Light | LIGHT, SHADE, CODE, LIGHTER, DARK, RELAY, SIGNAL, ONAIR | The Flare, the Umbra and the Sequence Gate; then every kind of wall on one floor |

Each channel has its own backdrop, tiles, HUD accent colour and music. Level
JSON lives in `src/levels/channel<N>/`, and every level id says its channel
and slot (`3-4` is channel 3, slot 4). The channel list itself is one file,
`src/channels/channels.ts`.

**Adding a level is one JSON file plus one line of registration** — see
[docs/LEVEL_FORMAT.md](docs/LEVEL_FORMAT.md).

### Level select: one channel per page

The level guide shows **one channel at a time**, eight cards per page, with
the channel name, a blurb and pager dots in the header. Each card shows its
stars (out of three), its best time and its lock state.

| Action | Keys |
| :--- | :--- |
| Move between slots | `←` / `→` (or `A` / `D`) |
| Change channel | `↑` / `↓` (or `W` / `S`) |
| Play the selected level | `Enter` or `Space` |
| Open the milestones screen | `G` |
| Unlock everything | `U` |

The cards are laid out by a Phaser-free module (`src/ui/levelSelectLayout.ts`),
and the unit tests prove that every card sits inside the 960×540 canvas, that
no card overlaps another, and that no card runs under the Puku booth or the
pager dots.

### Milestones: 32 data-driven goals

Thirty-two achievements in the spirit of Clash of Clans — first signal, channel
completed, star totals, coins, stomps, deathless clears and more — each with
tiers and a progress bar. Three of them are about the Green Glass mechanics:
**Overdrive** (Signal Cells picked up), **Dodger** (Charger drones stomped) and
**Signal Breaker** (Dead Channel Walls burned open). Three more are about the
Neon Dusk mechanics: **Refraction** (Prism Shards picked up), **Shell Game**
(Twin Drones stomped after their shell opened) and **Dead Zone** (Null Walls
got through). And three are about the Chromatic Lag mechanics: **Echo Chamber**
(Echo Caches picked up), **Delayed Reaction** (Lag Drones stomped) and
**Broken Frame** (Data Blocks got through while they were open). Four more are
about the VHS Rewind mechanics: **Spool Tower** (Rewind Spools picked up),
**Rewind Runner** (rewinds spent), **Tracking Lost** (Trackers stomped) and
**Retuned** (Signal Bridges crossed). Three are about the Signal Blackout
mechanics: **Lightkeeper** (Flares picked up), **Into the Dark** (Umbras
stomped while they were lit) and **Sequence Breaker** (Sequence Gates opened).
The last one is **Perfectionist** — clear all forty levels of the game without
dying on a single one. They are
defined in one data file
(`src/milestones/milestones.ts`), the logic is Phaser-free and unit tested, and
the state lives in the save file. When you earn one, **Puku announces it**
through the advisor popup.

Press **`G`** on the level guide for the **milestones screen**: every goal with
its progress bar, what is already earned and what is still to do.

### Custom mechanics

- **Cipher Gates.** Floating letters (`glyph`) spell the word on a gate (`gate.cipher`). The HUD shows the next word with collected letters lit; the gate slides open when the word can be spelled. Letters are not used up, so `CODE` and `DECODE` share letters. The level validator rejects a gate whose word cannot be spelled from the level's letters. Code: `src/systems/cipher.ts`, `src/entities/Glyph.ts`, `src/entities/CipherGate.ts`.
- **Channel Flip.** Press **`C`** to swap which lane is solid: pink (A) or teal (B) blocks (`block.band`). The other lane becomes a ghost you pass through. A flip is refused with **BLOCKED** if a block would appear inside you, so you can never be crushed or stuck. A band block is **floor in its own band and a pit in the other**, so a gap in the map is a bridge in exactly one lane. Code: `src/systems/channel.ts`, `src/entities/BandBlock.ts`.
- **Relay antennas (checkpoints).** Touch an antenna (`checkpoint`) and it lights up: SIGNAL SAVED. After a death, or after an arcade CONTINUE, you respawn there with the letters, lane and level time you had when you touched it. Night Drive has one; Lag Spike and Rewind have two each; The Strip has five; The Long Lag has five. Pressing **`R`** (or Pause → Restart) clears the antenna and starts the level from the beginning. Code: `src/entities/Checkpoint.ts`, `src/systems/session.ts`.
- **Rewind (`X`).** A banked Rewind Spool buys one press of **`X`**, which snaps the courier straight back to the last relay antenna they touched — **keeping every letter they collected** and costing them only the spool. It is not a death and not a restart: the run keeps its clock and its score, so a rewind is the answer to "I walked past the last letter". With no spool in the pocket, `X` does nothing and the game says **NO REWIND**. Code: `src/systems/spool.ts`.

### The Green Glass mechanics (CH 01, levels 1-4 to 1-8)

CH 01 gets three new mechanics that only appear on that channel. Each one has
its own object type, its own sound and its own milestone.

- **Signal Cell** (`item.cell`): a floating green cell that starts the
  **overdrive**. While the overdrive is running you run faster and jump
  higher, the overdrive meter on the HUD runs down, and it **eats one hit** —
  so a drone that catches you while overdriven costs you nothing but the
  meter. The cell is what makes the wide gaps on 1-4 jumpable, and it is what
  burns the Dead Channel Walls open on 1-6 to 1-8. Code:
  `src/entities/SignalCell.ts`, `src/systems/overdrive.ts`.
- **Charger** (`enemy.charger`): the Green Glass dash-drone. It does not
  patrol. It stands still, **winds up** with a visible pink halo and a rising
  chirp, and then **dashes** straight at you. A player who waits for the tell
  can step aside or jump it. Code: `src/entities/enemies/Charger.ts`,
  `src/systems/charger.ts`.
- **Dead Channel Wall** (`block.dead`): a grey wall of dead pixels. It is
  solid, and only the overdrive opens it: while the overdrive is running the
  wall burns open and stays open. A burnt wall is a shortcut for the rest of
  the level, so the cell has to be picked up before the wall, not after.
  Code: `src/entities/DeadWall.ts`.

The five new levels build on each other: **1-4 Charge** teaches the cell and
the overdrive, **1-5 Charger** teaches the drone, **1-6 Dead Wall** teaches the
wall, **1-7 Relay** puts all three together with three antennas, and **1-8
Blackout** is the finale with two walls to burn. Every one of them has a
coaching tip on its level card, a par time and a milestone.

Puku introduces each mechanic the first time the player meets it, in a line
of its own: *"That green cell is a signal cell. Grab it!"* — and a line is
never played on a level that does not have the mechanic, so Puku cannot talk
about a wall that is not there.

### The Neon Dusk mechanics (CH 02, levels 2-2 to 2-8)

CH 02 gets three new mechanics of its own, and all three are built around the
**lane flip** — the pink lane and the teal lane are the whole point of the
channel.

- **Prism Shard** (`item.prism`): a floating pink-and-teal crystal. Picking it
  up **swaps the active lane immediately**, and the swap is **jam-proof**: it
  works inside a jammer's radius and inside a Null Wall's radius, where the
  `C` key is dead. It is spent on use, and it still refuses to swap if the
  other band's block would appear inside you. Code:
  `src/entities/PrismShard.ts`, `src/systems/prism.ts`.
- **Twin Drone** (`enemy.twin`): the armoured drone. It hovers above head
  height and does not patrol. While the active lane is the one it is armoured
  in, its shell is **shut** and it is a **wall** — you cannot walk through it
  and you cannot stomp it. Flip the lane and the shell **pops open** for 1.6 s,
  and then it can be stomped. When the window closes the shell shuts again,
  whichever lane you are in, so a drone cannot be sneaked past for free. Code:
  `src/entities/enemies/TwinDrone.ts`, `src/systems/twin.ts`.
- **Null Wall** (`block.null`): a slab of dead signal. It is solid in **both**
  lanes, and it **jams the lane flip** within four tiles of its nearest edge —
  inside that radius the `C` key does nothing at all. That is what makes the
  Prism Shard worth carrying: the shard's flip is the only one that works
  there. Code: `src/entities/NullWall.ts`, `src/systems/nullwall.ts`.

The seven new levels build on each other: **2-2 Refraction** teaches the shard,
**2-3 Shell Game** teaches the drone, **2-4 Dead Signal** teaches the wall,
**2-5 Crossfade** and **2-6 Static Split** combine them into lane puzzles,
**2-7 Hard Mix** is the harder mix, and **2-8 The Strip** is the finale — four
null walls, five drones, four shards and five relay antennas, all the way down
the strip. Every one of them has a coaching tip on its level card, a par time
and a milestone.

Puku introduces each of the three the first time the player meets it, in a
line of its own — *"That twin drone is armoured. Flip the lane to open it!"* —
and a line is never played on a level that does not have the mechanic.

### The Chromatic Lag mechanics (CH 03, levels 3-2 to 3-8)

CH 03 is about a picture that **arrives late and in pieces**. It gets three
mechanics of its own, and all three are built around the same one idea: *the
drone always goes to where you were a moment ago — drop an echo and it goes to
the echo instead.*

- **Echo Cache** (`item.echo`): a floating cache of picture. Picking it up
  leaves a **decoy of the courier** standing where you were, drawn in the
  lagging pink and teal and semi-transparent. The decoy does not move and
  cannot be touched; it lasts five seconds and then fades away. Its whole
  purpose is to be bait. Code: `src/entities/EchoCache.ts`,
  `src/entities/Echo.ts`, `src/systems/lag.ts`.
- **Lag Drone** (`enemy.lag`): the drone that follows the **past**. It flies
  towards where you were 0.6 s ago, not where you are, so it is always a
  little behind you — keep moving and it never catches up. Drop an echo and
  the drone goes to the **decoy** instead, which is the trick the channel
  builds on. It is stompable, like any other drone. Code:
  `src/entities/enemies/LagDrone.ts`, `src/systems/lag.ts`.
- **Data Block** (`block.flicker`): a slab of picture that keeps arriving in
  pieces. On a shared 1.4 s beat it is **solid**, then it **flickers** as a
  warning, then it is **open** for 0.35 s and you can walk straight through
  it. Every block in a level shares the beat, so you can see the whole row
  open at once and time your run. Two rules keep it fair: it **never closes
  on you** — while you are touching it, it waits for you to step clear — and
  it always opens again, so it can never lock a level away. Code:
  `src/entities/DataBlock.ts`, `src/systems/flicker.ts`.

The seven new levels build on each other: **3-2 Echo Cache** teaches the
cache, **3-3 Delayed Reaction** teaches the drone, **3-4 Broken Frame** teaches
the block, **3-5 Bait** puts the cache and the drone together (the decoy pulls
the drone off you), **3-6 Stuttered Door** puts the drone at the doorway,
**3-7 Worse Mix** is the harder mix of all three, and **3-8 The Long Lag** is
the finale — the longest run on the channel, three caches, three drones, four
data blocks and five relay antennas. Every one of them has a coaching tip on
its level card, a par time and a milestone.

Puku introduces each of the three the first time the player meets it, in a
line of its own — *"That block is scrambled picture. It flickers open."* — and
a line is never played on a level that does not have the mechanic.

### The VHS Rewind mechanics (CH 04, levels 4-2 to 4-8)

CH 04 is about a tape that **runs backwards and loses the signal**. It gets
three mechanics of its own, and all three are built around the same one idea:
*the courier is allowed to go back, but only if they paid for it first.*

- **Rewind Spool** (`item.spool`): a spool of tape. Picking it up **banks one
  rewind** — a second chance, carried in the pocket, not spent on pickup.
  Pressing **`X`** spends it and snaps the courier straight back to the last
  relay antenna they touched, **keeping every letter they collected** and the
  run's clock. It is not a death and not a restart, so a rewind is the honest
  answer to "I walked past the last letter". With an empty pocket the key does
  nothing and the game says **NO REWIND**. Code: `src/entities/RewindSpool.ts`,
  `src/systems/spool.ts`.
- **Tracker** (`enemy.tracker`): the tracking noise of the channel. It hangs in
  the air and **dives at you while you run** — a fixed lunge at the spot you
  were when the dive started, so it can always be sidestepped. **Stop moving
  and it crawls along the floor** instead, slow and harmless, and only a
  crawling Tracker can be stomped. So the courier's move is to *stop*, wait for
  it to come down, and jump on it. Code: `src/entities/enemies/Tracker.ts`,
  `src/systems/tracker.ts`.
- **Signal Bridge** (`block.bridge`): a span of tape that is **only there on
  one colour**. In one lane it is solid floor; in the other it is a strip of
  nothing over a pit. The bridge **retunes to the courier's lane the moment
  they stand on it**, so it stays solid under their feet — *a bridge you set by
  crossing it*. It only ever retunes to the lane the courier is already in, so
  it can never appear inside them, and the retune is instant and audible, so
  the change is never a surprise. Code: `src/entities/SignalBridge.ts`,
  `src/systems/bridge.ts`.

The seven new levels build on each other: **4-2 Take Two** teaches the spool,
**4-3 Tracking Noise** teaches the Tracker, **4-4 One Colour** teaches the
bridge, **4-5 Second Run** puts the spool and the Tracker together (bank a
rewind, stop for the tracker, then snap back), **4-6 Dropout** puts all three
in with lane puzzles, **4-7 Head Switch** is the harder mix — four bridges on
four lanes and a last letter that is behind you, so the rewind is the answer —
and **4-8 Take It Back** is the finale, the longest run on the channel: five bridges,
five lanes, three spools, three trackers, five relay antennas and the word
REWIND to spell. Every one of them has a coaching tip on its level card, a par
time and a milestone.

Puku introduces each of the three the first time the player meets it, in a
line of its own — *"That tracker dives while you run. Stop and it crawls."* —
and a line is never played on a level that does not have the mechanic.

### The Signal Blackout mechanics (CH 05, levels 5-1 to 5-8)

CH 05 is the tower itself, and the tower has **no light of its own**. It gets
three mechanics of its own, and all three are built around the same one idea:
*the dark is only dangerous where you cannot see, so the job is to carry your
own light and read what it shows you.*

The channel never hides the courier's own glow: the courier always carries a
readable light radius of three tiles, so a level is never unreadable — you
always know where you are, and you always know what is about to reach you.

- **Flare** (`item.flare`): a cartridge of emergency light. Picking one up
  **burns for six seconds** and lights the world around you out to six tiles —
  a far wider circle than the courier's own glow. While it burns, the umbras
  in that circle come out and can be seen; when it dies, they go back in. It is
  the answer to a dark stretch and the bait for a hidden enemy. Code:
  `src/entities/Flare.ts`, `src/systems/flare.ts`.
- **Umbra** (`enemy.umbra`): the thing that is in the dark. It is **invisible
  and harmless while it is unlit** — it cannot touch you, and you cannot stomp
  it. **Light it and it shows itself**: it becomes visible, it starts crawling
  towards you, and now it can hurt you. So the umbra is only a problem where
  your light reaches it, and the courier's own three-tile glow is enough to
  make it visible before it is close enough to be dangerous. Code:
  `src/entities/enemies/Umbra.ts`, `src/systems/umbra.ts`.
- **Sequence Gate** (`block.sequence`): a dead broadcast door. It shows a short
  row of arrows, and the courier has to **press the same arrows in the same
  order**. The arrows are the same keys the courier moves with, so nothing new
  has to be learned — the courier only has to look at the door. A wrong arrow
  resets the sequence, so the door is never a trap: read it again and try
  again. Only the door the courier is standing at takes the answer, so a door
  further down the level can never be half-open before they arrive. Code:
  `src/entities/SequenceGate.ts`, `src/systems/sequenceGate.ts`.

The eight new levels build on each other: **5-1 Dark** teaches the flare and
the dark, **5-2 Something In It** teaches the umbra, **5-3 The Door** teaches
the gate, **5-4 Low Signal** puts the wall and the door together and brings
back the Signal Cell and the Dead Channel Wall, **5-5 Both Ways** adds the
overdrive walls, **5-6 Dropout** puts every kind of wall on one floor, **5-7
Long Blackout** is the harder mix, and **5-8 Last Light** is the finale — the
longest run in the game, seven doors, and the ending that puts the tower back
on air. Every one of them has a coaching tip on its level card, a par time and
a milestone.

Puku introduces each of the three the first time the player meets it, in a
line of its own — *"Something moved out there. Light it and you will see."* —
and a line is never played on a level that does not have the mechanic.

### New enemies

- **Glitch Walker** (`enemy.glitch`): flickers cyan and pink as a warning, then blinks two tiles forward, but only onto solid floor. Code: `src/entities/enemies/GlitchWalker.ts`, `src/systems/blink.ts`.
- **Static Jammer** (`enemy.jammer`): a hovering TV-static drone. Within 5 tiles it **jams your `C` flip** (the HUD shows `C JAMMED`). Stomp it, or flip from outside its ring. Code: `src/entities/enemies/StaticJammer.ts`.
- **Charger** (`enemy.charger`): the dash-drone of the Green Glass channel. Winds up, then dashes. Code: `src/entities/enemies/Charger.ts`.
- **Twin Drone** (`enemy.twin`): the armoured drone of the Neon Dusk channel. Solid in its armour band, stompable in the other. Code: `src/entities/enemies/TwinDrone.ts`.
- **Lag Drone** (`enemy.lag`): the drone of the Chromatic Lag channel. Flies to where you were a moment ago, not where you are. Code: `src/entities/enemies/LagDrone.ts`.
- **Tracker** (`enemy.tracker`): the tracking noise of the VHS Rewind channel. Dives at a running courier, crawls low at a courier who stops. Code: `src/entities/enemies/Tracker.ts`.
- **Umbra** (`enemy.umbra`): the thing that is in the dark of Signal Blackout. Invisible and harmless while unlit; visible, crawling and dangerous once your light reaches it. Code: `src/entities/enemies/Umbra.ts`, `src/systems/umbra.ts`.

### Arcade shell and polish

- Channel-guide Level Select with a Signal FM booth where **Puku** coaches you on the selected channel, a CRT tuning transition into play, Orbitron / Share Tech Mono fonts, and a per-channel HUD (cipher word, lane indicator).
- Par times: every level has a target time (`src/data/parTimes.ts`). Beat it for a gold ★ on the result screen and the Level Select card. Clearing the last level shows an "All channels restored" ending with the total of your best times.
- Title screen with CRT scanlines and INSERT COIN, a speedrun timer with best times, and an arcade **CONTINUE? 9…0** countdown with credits.
- Sound effects for every action, a music loop per channel, and `M` to mute (remembered).
- Game feel: a short hit-stop on stomps, landing dust, `+10` score pops, a camera kick when a gate opens, a SIGNAL RESTORED banner on the flag, and a respawn blink.
- **Your progress survives the channel move.** The six levels changed channel and their ids changed with them (`2-1` became `1-3`, `2-2` became `2-1`, and so on). The save file is versioned and migrates the old ids, so every unlock, best time and star a player earned is still there.

## Controls

| Action | Keys |
| :--- | :--- |
| Move | `A` / `D` or Left / Right |
| Jump | `Space`, `W`, `Z`, or Up |
| **Flip lane (pink and teal)** | **`C`** |
| **Rewind to the last relay antenna** (needs a banked Rewind Spool) | **`X`** |
| **Mute sound** | **`M`** (saved) |
| **Signal FM AI on or off** | **`F`** (saved) |
| **DJ voice on or off** (reads Signal FM lines aloud with the browser's built-in speech, works offline, silent when muted) | **`V`** (saved, off by default) |
| Pause | `Esc` or `P` |
| Restart level | `R` (clears checkpoint; starts from the beginning) |
| Quit to Level Select | `Q` (from Pause) |
| Move between slots (Level Select) | `←` / `→` (or `A` / `D`) |
| Change channel (Level Select) | `↑` / `↓` (or `W` / `S`) |
| Play the selected level | `Enter` or `Space` |
| Milestones screen (Level Select) | `G` |
| Unlock all levels (Level Select) | `U` |
| Tuning panel | `~` (backtick) |
| Erase saved progress | `R` twice on the title screen |

## AI: Signal FM (optional bonus) and offline behaviour

Puku comments on your run in an **advisor popup**: a big hand-drawn portrait of Puku slides up from the bottom-left with a rounded speech bubble, a `PUKU` name tag and typewriter text. It appears when a channel starts, when you die (by cause), when a gate opens (they name the word), the first time a Static Jammer gets close, when a jammer blocks your lane flip (a tip, at most once every 8 s), and when you clear the channel. On your **second death in a level** (your last life), they give a **Cipher Whisper** hint pointing to the nearest missing letter, for example *"The N is ahead and up high, about 12 tiles."* The direction is computed by the game; the AI may only rephrase it.

On CH 01 they also **introduce each new mechanic** the first time the player
meets it: the Signal Cell, the Charger and the Dead Channel Wall each get
their own line, once per level. CH 02 does the same for the Prism Shard, the
Twin Drone and the Null Wall, CH 03 for the Echo Cache, the Lag Drone and
the Data Block, and CH 04 for the Rewind Spool, the Tracker and the Signal
Bridge. A line is never played on a level that does
not have the mechanic — the game reads what the level really contains and
drops any line that talks about something that is not there.

The popup never pauses the game and never takes keyboard input. Lines queue by priority (a jammer warning can cut in on a channel intro, a hint cuts in on anything), never stack, leave on their own once the line has been readable, and can be dismissed early with a click or tap. Puku's face changes with the mood of the line (happy, worried, excited). `M` cancels the popup along with the speech.

- **Live:** requests go to an OpenAI-compatible `/v1/chat/completions` endpoint through the Vite dev proxy (`/llm`). The model returns JSON (`{"lines": [...]}`); every line is validated (at most 60 characters, no links, no mentions, ASCII only) before it is shown with a **LIVE** badge.
- **Never blocks the game:** requests run in the background with an 8 s timeout, at most one in flight, at least 6 s apart, at most 12 per level, and a 30 s back-off after a failure. Replies for an old level are dropped.
- **Hosted build:** `.github/workflows/pages.yml` publishes the game to GitHub Pages on every push to `main`. A static site has no server to hold a key, so there Signal FM plays its TAPE lines; live AI runs with `npm run dev` and a key in `.env.local`.
- **Offline fallback:** if the AI is off (`F`), unreachable, slow, or returns anything invalid, the same moment shows a pre-written line from `src/data/djLines.ts` with a **TAPE** badge. The game starts, plays and finishes the same with the network unplugged.
- **Keys:** never in `src/` or any `VITE_` variable. For OpenAI, put `OPENAI_API_KEY=...` in `.env.local` (git-ignored); the dev proxy adds the `Authorization` header on the server side, so the key never reaches the browser bundle. Set `VITE_AI_MODEL` to your model name. A FreeLLMAPI gateway also works through `FREELLMAPI_URL` (see `.env.example`).

Code: `src/ai/dj.ts` (wiring), `src/ai/djCore.ts` (validation, rate limiter, hint maths; unit tested), `src/ai/advisorQueue.ts` (popup queue, priority and timing; unit tested), `src/ui/AdvisorPopup.ts` (portrait, speech bubble, typewriter), `src/ai/client.ts`.

## Asset credits

All assets are CC0 or SIL OFL 1.1. Sprites and tiles are drawn in code at runtime.

| File (`public/`) | Source | Author | Licence |
| :--- | :--- | :--- | :--- |
| `audio/sfx_jump`, `sfx_coin`, `sfx_glyph`, `sfx_hurt`, `sfx_gate`, `sfx_spring`, `sfx_checkpoint` | [Digital Audio](https://kenney.nl/assets/digital-audio) | Kenney | CC0 1.0 |
| `audio/sfx_flip`, `sfx_denied`, `sfx_blink`, `sfx_click`, `sfx_confirm`, `sfx_back` | [Interface Sounds](https://kenney.nl/assets/interface-sounds) | Kenney | CC0 1.0 |
| `audio/sfx_stomp` | [Impact Sounds](https://kenney.nl/assets/impact-sounds) | Kenney | CC0 1.0 |
| `audio/jingle_clear`, `jingle_over` | [Music Jingles](https://kenney.nl/assets/music-jingles) | Kenney | CC0 1.0 |
| `audio/sfx_static` | [Glitch music](https://opengameart.org/content/glitch-music) | celestialghost8 | CC0 1.0 |
| `audio/music_neon` | [Space City](https://opengameart.org/node/169155) | MintoDog | CC0 1.0 |
| `audio/music_lcd` | [Chiptune battle loop](https://opengameart.org/node/98535) | pmiller | CC0 1.0 |
| `audio/music_glitch` | [Pynchon](https://opengameart.org/content/pynchon) | cinameng | CC0 1.0 |
| `audio/music_menu` | [Jungleloop](https://opengameart.org/content/jungleloop) | Tozan | CC0 1.0 |
| `audio/music_meadow` (1-1) | [Happy Adventure (loop)](https://opengameart.org/content/happy-adventure-loop) | TinyWorlds | CC0 1.0 |
| `audio/music_dusk` (1-2) | [Forgotten Path](https://opengameart.org/content/forgotten-path) | johndekale | CC0 1.0 |
| `fonts/Orbitron-VF.ttf` | [Google Fonts](https://fonts.google.com/specimen/Orbitron) | The Orbitron Project Authors | SIL OFL 1.1 |
| `fonts/ShareTechMono-Regular.ttf` | [Google Fonts](https://fonts.google.com/specimen/Share+Tech+Mono) | Carrois Type Design | SIL OFL 1.1 |

Music was trimmed to short loops and re-encoded. Full details are in [CREDITS.md](CREDITS.md).

## Scripts and submission check

Run `npm run check` before submitting. It verifies the Decodify name, scans `src/` for hardcoded keys, and runs `validate`, `typecheck`, `test` and `build`.

| Command | What it does |
| :--- | :--- |
| `npm run dev` | Dev server with hot reload (and the AI proxy) |
| `npm run check` | Identity check, secret scan, `validate`, `typecheck`, `test`, `build` |
| `npm run build` | Type-check and build static files into `dist/` |
| `npm test` | Vitest unit tests (cipher, channel, blink and jam maths, the Chromatic Lag trail, echo and beat rules, the VHS Rewind spool, tracker and bridge rules, DJ validation and limits, audio map, milestones, level-select layout, solvability, levels) |
| `npm run validate` | Validate every level JSON: the structural check (rows, legend, spawn, gate spelling) **and** the solvability check (can the goal, every letter and every gate actually be reached?) |

### The solvability check

`npm run validate` does not only look at the shape of a level, it plays it in
the abstract. Starting from the spawn it works out what the player can reach
using the **real** numbers from the game config — jump height and the family of
short hops, run speed, spring power, moving platforms and lane flips — and it
fails the level when the goal, a cipher letter or a gate cannot be reached.

The model is deliberately conservative: it only reports a problem when the
level is *provably* impossible, because a false accusation would block a level
a player can finish. The check lives in `src/solve/` and is Phaser-free, so it
runs in plain Node and is unit tested. New blocker or item types plug in with
`registerBlockerKind` and `registerRule` — see
[docs/LEVEL_FORMAT.md](docs/LEVEL_FORMAT.md).

## Project map (new files)

```text
src/
  ai/dj.ts, ai/djCore.ts        Signal FM: triggers, validation, rate limits, hints
  ai/advisorQueue.ts            advisor popup queue, priority and timing
  ai/levelFacts.ts              what a level really contains, so Puku stays on topic
  ai/voice.ts                   optional DJ voice (V), browser speech, offline
  channels/channels.ts          the 5 channels: names, themes, accent colours
  core/sfx.ts, core/audioMap.ts sound and music, mute
  core/fonts.ts                 UI font loading
  core/textures.ts              all runtime art, including the Puku portraits
  data/djLines.ts               offline "tape" lines
  data/guideTips.ts             the coaching tip on each level card
  data/parTimes.ts              par time per level (HUD, result star, DJ brag)
  entities/Glyph.ts, CipherGate.ts, BandBlock.ts, Checkpoint.ts
  entities/SignalCell.ts, DeadWall.ts     the Green Glass cell and wall
  entities/PrismShard.ts, NullWall.ts     the Neon Dusk shard and wall
  entities/EchoCache.ts, Echo.ts, DataBlock.ts   the Chromatic Lag cache, decoy and block
  entities/RewindSpool.ts, SignalBridge.ts     the VHS Rewind spool and bridge
  entities/enemies/GlitchWalker.ts, StaticJammer.ts, Charger.ts
  entities/enemies/TwinDrone.ts           the Neon Dusk armoured drone
  entities/enemies/LagDrone.ts            the Chromatic Lag drone
  entities/enemies/Tracker.ts             the VHS Rewind tracker
  systems/cipher.ts, channel.ts, session.ts, blink.ts
  systems/overdrive.ts, charger.ts, deadwall.ts   the Green Glass rules
  systems/prism.ts, twin.ts, nullwall.ts          the Neon Dusk rules
  systems/lag.ts, flicker.ts              the Chromatic Lag rules
  systems/spool.ts, tracker.ts, bridge.ts the VHS Rewind rules
  milestones/milestones.ts      the 30 milestone definitions and their logic
  solve/grid.ts, reach.ts       the solvability check: the level grid, the flood fill
  solve/movement.ts, rules.ts   the jump model, the reachability rules
  solve/solver.ts               the check itself
  ui/AdvisorPopup.ts            Puku portrait, speech bubble, typewriter
  ui/levelSelectLayout.ts       card layout maths, Phaser-free
  ui/crt.ts, utils/time.ts      CRT overlay, speedrun time format
  levels/channel1/ ... channel5/  one JSON per level, five folders of eight slots
public/audio, public/fonts      CC0 sound and music, OFL fonts
```

## Note for judges

The level guide is a **channel guide**: five channels of eight slots. On Level
Select press **`↑` / `↓`** to change channel and **`←` / `→`** to move between
slots, **`G`** for the milestones screen and **`U`** to unlock every level.
To see the offline fallback, press **`F`** to turn Signal FM AI off (lines
switch to TAPE), or run without `.env.local`.

**CH 01 Green Glass** is the channel to try: eight levels, and the last five
introduce the three new mechanics one at a time — **1-4 Charge** (pick up the
Signal Cell for the overdrive), **1-5 Charger** (the dash-drone), **1-6 Dead
Wall** (the wall the overdrive burns open), **1-7 Relay** and **1-8 Blackout**
put all three together. Puku explains each new mechanic the first time you
meet it.

**CH 02 Neon Dusk Strip** is the channel with the most to teach: eight levels
that all run on the lane flip. **2-2 Refraction** gives you the Prism Shard (a
lane swap that works even where `C` is jammed), **2-3 Shell Game** the Twin
Drone (a wall until you flip, then a target), **2-4 Dead Signal** the Null
Wall (solid in both lanes, and it kills your flip for four tiles around it),
and **2-5** to **2-8** put the three together — **2-8 The Strip** is the
finale, all the way down the strip with five drones and four null walls.

**CH 03 Chromatic Lag** is the channel where the picture arrives late.
**3-2 Echo Cache** drops a copy of you behind, **3-3 Delayed Reaction** sends
a drone after where you *were*, and **3-4 Broken Frame** puts a wall in the
way that opens on a shared beat. **3-5 Bait** is where it clicks: drop an
echo and the drone chases the decoy instead of you. **3-6** to **3-8** put all
three together, ending with **3-8 The Long Lag**, the longest run on the
channel.

**CH 04 VHS Rewind** is the channel where you are allowed to go back.
**4-2 Take Two** hands you a tape spool: pick it up, and **`X`** snaps you back
to the last relay antenna with every letter you collected. **4-3 Tracking
Noise** introduces the Tracker — it dives while you run, so stop and let it
crawl, then jump on it. **4-4 One Colour** puts a Signal Bridge over a pit: it
is solid in one lane only, and it retunes to your lane the moment you stand
on it. **4-5** to **4-8** put all three together, ending with **4-8 Take It
Back**: five bridges on five lanes, three spools, three trackers and the word
REWIND to spell.

Try the finale, **CH 04 · 4-8 Take It Back**: spell REWIND, cross all five bridges in
the right colour, and press **`X`** when you have to go back for a letter. Beat
the par time for a gold ★, press **`V`** to hear Puku, and clear it for the
"All channels restored" ending.
