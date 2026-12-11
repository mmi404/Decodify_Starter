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
each, forty slots in total. Six levels are authored so far; the rest are empty
slots that show as **"coming soon"** and are skipped by "next level", so an
empty slot never breaks progression.

| Channel | Key | Theme | Levels | Word | What it teaches |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **CH 01 Green Glass** | `lcd` | Monochrome green handset screen: stepped pixel hills, dot-matrix glass | 1-1 Warm Up, 1-2 Color Bars, 1-3 Ping | PING | Basic movement, then letters and cipher gates; first Glitch Walker |
| **CH 02 Neon Dusk Strip** | `neon` | 80s synthwave dusk: striped sun, skyline, palms | 2-1 Night Drive | TUNE | Lane flip (`C`), mid-air flips, the Static Jammer |
| **CH 03 Chromatic Lag** | `glitch` | Glitchcore: RGB-split mountains, data blocks, jittering scanlines | 3-1 Lag Spike | CODE, then DECODE | Everything together, two gates, three lane bridges |
| **CH 04 VHS Rewind** | `vhs` | Vaporwave VHS: teal and magenta grid floor, tracking-noise bands, a PLAY OSD | 4-1 Rewind | TAPE, then REWIND | Two forced lane flips, jammer over spikes, two checkpoints |
| **CH 05 Signal Blackout** | `blackout` | The tower itself: no signal, no light, only what you remember | *(not authored yet)* | | |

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

### Milestones: 15 data-driven goals

Fifteen achievements in the spirit of Clash of Clans — first signal, channel
completed, star totals, coins, stomps, deathless clears and more — each with
tiers and a progress bar. They are defined in one data file
(`src/milestones/milestones.ts`), the logic is Phaser-free and unit tested,
and the state lives in the save file. When you earn one, **Puku announces it**
through the advisor popup.

Press **`G`** on the level guide for the **milestones screen**: every goal with
its progress bar, what is already earned and what is still to do.

### Custom mechanics

- **Cipher Gates.** Floating letters (`glyph`) spell the word on a gate (`gate.cipher`). The HUD shows the next word with collected letters lit; the gate slides open when the word can be spelled. Letters are not used up, so `CODE` and `DECODE` share letters. The level validator rejects a gate whose word cannot be spelled from the level's letters. Code: `src/systems/cipher.ts`, `src/entities/Glyph.ts`, `src/entities/CipherGate.ts`.
- **Channel Flip.** Press **`C`** to swap which lane is solid: pink (A) or teal (B) blocks (`block.band`). The other lane becomes a ghost you pass through. A flip is refused with **BLOCKED** if a block would appear inside you, so you can never be crushed or stuck. Code: `src/systems/channel.ts`, `src/entities/BandBlock.ts`.
- **Relay antennas (checkpoints).** Touch an antenna (`checkpoint`) and it lights up: SIGNAL SAVED. After a death, or after an arcade CONTINUE, you respawn there with the letters, lane and level time you had when you touched it. Night Drive has one; Lag Spike and Rewind have two each. Pressing **`R`** (or Pause → Restart) clears the antenna and starts the level from the beginning. Code: `src/entities/Checkpoint.ts`, `src/systems/session.ts`.

### New enemies

- **Glitch Walker** (`enemy.glitch`): flickers cyan and pink as a warning, then blinks two tiles forward, but only onto solid floor. Code: `src/entities/enemies/GlitchWalker.ts`, `src/systems/blink.ts`.
- **Static Jammer** (`enemy.jammer`): a hovering TV-static drone. Within 5 tiles it **jams your `C` flip** (the HUD shows `C JAMMED`). Stomp it, or flip from outside its ring. Code: `src/entities/enemies/StaticJammer.ts`.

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
| `npm test` | Vitest unit tests (cipher, channel, blink and jam maths, DJ validation and limits, audio map, milestones, level-select layout, solvability, levels) |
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
  ai/voice.ts                   optional DJ voice (V), browser speech, offline
  channels/channels.ts          the 5 channels: names, themes, accent colours
  core/sfx.ts, core/audioMap.ts sound and music, mute
  core/fonts.ts                 UI font loading
  core/textures.ts              all runtime art, including the Puku portraits
  data/djLines.ts               offline "tape" lines
  data/parTimes.ts              par time per level (HUD, result star, DJ brag)
  entities/Glyph.ts, CipherGate.ts, BandBlock.ts, Checkpoint.ts
  entities/enemies/GlitchWalker.ts, StaticJammer.ts
  systems/cipher.ts, channel.ts, session.ts, blink.ts
  milestones/milestones.ts      the 15 milestone definitions and their logic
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

Try the finale, **CH 04 · 4-1 Rewind**: spell TAPE, then REWIND, and press
**`C`** to switch lanes for the teal bridge and back for the pink one. Beat
the par time for a gold ★, press **`V`** to hear Puku, and clear it for the
"All channels restored" ending.
