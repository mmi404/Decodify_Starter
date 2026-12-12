# Level format

A level is one JSON file in `src/levels/channel<N>/`. It has two halves:

1. a rectangular ASCII **map**, one character per tile;
2. a list of **objects** (coins, enemies, NPCs, the goal, …) placed by tile
   coordinate.

The engine turns the map into merged collision bodies and hands each object to
the entity registry. Nothing about a specific level is hard-coded in the
loader.

Start by copying the `_template.json` of the channel you are adding to, for
example `src/levels/channel3/_template.json`.

---

## Channels and slots

The game has **5 channels of 8 slots each**. Every level lives in one slot of
one channel, and its id says which:

```text
<channel>-<slot>      e.g.  3-4   = channel 3, slot 4
```

| Channel | Key       | Name             | Theme      | Levels |
| :------ | :-------- | :--------------- | :--------- | :----- |
| 1      | `lcd`     | Green Glass      | `lcd`      | 1-1 … 1-8 (all eight) |
| 2      | `neon`    | Neon Dusk Strip  | `neon`     | 2-1 … 2-8 (all eight) |
| 3      | `glitch`  | Chromatic Lag    | `glitch`   | 3-1 … 3-8 (all eight) |
| 4      | `vhs`     | VHS Rewind       | `vhs`      | 4-1 … 4-8 (all eight) |
| 5      | `blackout`| Signal Blackout  | `blackout` | *(not authored yet)* |

The channel list lives in `src/channels/channels.ts` and is the single source
of truth for the channel numbers, names, themes and accent colours.

A channel may have fewer levels than it has slots. The missing slots show as
**"coming soon"** in the level guide and are skipped by "next level", so an
empty slot never breaks progression.

---

## A complete, minimal level

```json
{
  "id": "3-2",
  "world": 3,
  "name": "My Level",
  "theme": "glitch",
  "playerStart": { "x": 2, "y": 10 },
  "legend": {
    "#": "solid",
    "=": "oneway",
    "^": "spike",
    "S": "spring"
  },
  "map": [
    "................................................",
    "................................................",
    "................................................",
    "................................................",
    "................................................",
    "....................=====.......................",
    "................................................",
    "................................................",
    "................................................",
    "................................................",
    "................................................",
    "#########.......########........################",
    "#########.......########........################"
  ],
  "objects": [
    { "type": "goal", "x": 40, "y": 10 },
    { "type": "coin", "x": 8, "y": 10 },
    { "type": "enemy.walker", "x": 20, "y": 10 }
  ],
  "hint": "Optional one-line tip shown when the level starts."
}
```

`playerStart` decides where you appear; the map itself does not mark the spawn.
Objects are placed in tile units and may sit on empty tiles.

---

## Top-level fields

| Field         | Type                           | Required | Notes                                                      |
| ------------- | ------------------------------ | -------- | ---------------------------------------------------------- |
| `id`          | string                         | yes      | Unique, and shaped `<channel>-<slot>`. Shown on level-select cards and saved as the key. |
| `world`       | number                         | yes      | The channel number this level belongs to.                  |
| `name`        | string                         | yes      | Display name.                                              |
| `theme`       | string                         | no       | Defaults to the channel's theme. Unknown themes fall back silently. |
| `tileSize`    | number                         | no       | Defaults to `32`. Change only if you know why.             |
| `playerStart` | `{ x, y }`                     | yes      | Tile coordinates. Must not be inside a solid tile.         |
| `legend`      | `{ "<char>": "<kind>" }`       | yes      | Maps map characters to tile kinds.                         |
| `map`         | string[]                       | yes      | Rows of equal length. Max 400×400.                         |
| `objects`     | object[]                       | no       | Everything that is not a tile.                             |
| `hint`        | string                         | no       | Toast shown for a few seconds on entry.                    |

Validation rules are enforced by `npm run validate`; see
[Validator](#validator) below.

---

## The map

- One character per tile, left to right, top to bottom.
- **Every row must be the same length.** This is the single most common mistake.
- Empty characters are `.`, a space, or `_`. They never need a legend entry.
- Any other character must appear in `legend`, or validation fails.
- The level's pixel size is `width × tileSize` by `height × tileSize`.

### Built-in tile kinds

| Kind     | Default char | Collision                                  | Drawn as          |
| -------- | ------------ | ------------------------------------------ | ----------------- |
| `solid`  | `#`          | Solid on all sides.                        | Grass-topped dirt |
| `oneway` | `=`          | Solid only from above. Jump up through it. | Thin platform     |
| `spike`  | `^`          | No collision; kills on overlap.            | Spikes            |
| `spring` | `S`          | No collision; launches the player upward.  | Bounce pad        |

The character is yours to choose. `legend` is what gives it meaning, so you can
use `X` for solid and `~` for spikes if that reads better to you.

```json
"legend": { "X": "solid", "~": "spike" }
```

`spike` and `spring` become real entities when the level is built, so they
already behave correctly without object entries.

### Authoring tips

- Use a monospace font in your editor so columns line up.
- Keep a full row of `#` at the bottom as a floor and a row of `#` at the left
  as a wall until the map feels right.
- Because all rows must match, build the map by copy/pasting a blank row and
  editing it, rather than typing rows from scratch.
- `npm run validate` gives the row number when a row is the wrong length.

---

## Objects

Each object has a `type` (a string looked up in the entity registry) and tile
coordinates `x`, `y`.

```json
{ "type": "coin", "x": 12, "y": 9 }
```

The loader converts the tile coordinate to the centre of that tile in pixels
before calling the factory. Beyond `type`, `x`, and `y`, every other field is
passed through untouched — that is how each type gets its own options.

### Built-in types

| Type              | Extra fields        | Behaviour                                            |
| ----------------- | ------------------- | ---------------------------------------------------- |
| `coin`            | —                   | Collectible worth 10 points. Bobs.                   |
| `goal`            | —                   | Level exit. **Every level needs exactly one.**       |
| `enemy.walker`    | —                   | Patrols, turns at walls and ledges. Stomp to defeat. |
| `enemy.glitch`    | —                   | Flickers, then blinks two tiles forward.             |
| `enemy.jammer`    | —                   | Hovers. Jams the lane flip within five tiles.        |
| `enemy.charger`   | —                   | Stands still, winds up with a pink halo, then dashes at you. Stomp to defeat. |
| `enemy.twin`      | `band`              | A Twin Drone: a hovering armoured shell. Solid wall in its armour band, stompable once the lane is flipped. |
| `enemy.lag`       | —                   | A Lag Drone: flies to where you were a moment ago, not where you are. Stomp to defeat. |
| `enemy.tracker`   | —                   | A Tracker: dives at a running courier, crawls low at one who stops. Only a crawling Tracker can be stomped. |
| `npc.keeper`      | `name`, `lines[]`   | Friendly NPC. Bumps into them to read dialogue.      |
| `platform.moving` | `dx`, `dy`, `speed` | Glides back and forth. `dx`/`dy` are in tiles.       |
| `glyph`           | `letter`            | A floating cipher letter.                            |
| `gate.cipher`     | `word`, `h`         | A gate that opens when its word can be spelled.      |
| `block.band`      | `band`, `w`, `h`    | A lane block: solid in one colour band, a ghost in the other. |
| `block.dead`      | `w`, `h`            | A Dead Channel Wall: solid, unless the overdrive burns it open. |
| `block.null`      | `w`, `h`            | A Null Wall: solid in both lanes, and it jams the lane flip within four tiles. |
| `block.flicker`   | `w`, `h`            | A Data Block: solid, then flickering, then open on a shared beat. Never closes on you. |
| `block.bridge`    | `band`, `w`, `h`    | A Signal Bridge: solid in one colour only. Retunes to your lane the moment you stand on it. |
| `item.cell`       | —                   | A Signal Cell. Picking it up starts the overdrive.   |
| `item.prism`      | —                   | A Prism Shard. Picking it up swaps the lane, and the swap is jam-proof. |
| `item.echo`       | —                   | An Echo Cache. Picking it up drops a decoy of you that a Lag Drone will chase. |
| `item.spool`      | —                   | A Rewind Spool. Picking it up banks one rewind: press `X` to snap back to the last relay antenna. |
| `checkpoint`      | —                   | A relay antenna that saves your run.                 |

Example with options:

```json
{
  "type": "npc.keeper",
  "x": 5,
  "y": 13,
  "name": "Keeper",
  "lines": ["Welcome.", "The spring is your friend.", "Mind the spikes."]
}
```

```json
{ "type": "platform.moving", "x": 23, "y": 13, "dx": 5, "dy": 0, "speed": 90 }
```

```json
{ "type": "block.band", "x": 20, "y": 15, "band": "B", "w": 4, "h": 2 }
```

### Where an object sits

Most objects are centred on their tile. Two useful exceptions:

- `goal` is anchored at its **bottom** and is 96 px tall, so place it in the
  empty tile above the floor. A goal at `y: 13` stands on a floor at row 14.
- `npc.keeper` stands centred, with its name label below its feet.
- `block.band` is anchored at its **top-left** tile and covers `w` × `h` tiles
  from there. A block at `x: 20, y: 15, w: 4, h: 2` fills tiles
  (20…23, 15…16). It sits in the map the way a floor tile would.
- `block.dead` and `block.null` are anchored at their **top-left** tile as
  well, and cover `w` × `h` tiles. `w` and `h` are **tile counts**, not
  pixels: `w: 1, h: 2` is a one-tile-wide, two-tile-tall wall.
- `block.flicker` is anchored at its **top-left** tile as well, and covers
  `w` × `h` tiles.
- `block.bridge` is anchored at its **top-left** tile as well, and covers
  `w` × `h` tiles. A bridge at `x: 34, y: 15, w: 6, h: 1` is the span of
  tiles 34…39 on row 15. Put the bridge on the **row the courier walks on**
  — the empty tile above the floor — so it reads as floor rather than as a
  wall.

### The walk row

Most objects sit on the row the courier **walks** on, which is the empty tile
**above** the floor. If the floor is on rows 15 and 16, the walk row is 14 —
so a coin, a pickup, an enemy or a checkpoint goes at `y: 14`, and
`playerStart` goes at `y: 13` (the courier falls one tile onto the ground).

Two other rows come up often:

| What | Row | Why |
| :--- | :--- | :--- |
| On the floor | 14 | The courier's feet are here. |
| On a one-tile bump | 13 | A bump is a solid tile of row 14, so the courier stands one row up. |
| On a one-way ledge at row 12 | 11 | The courier lands on row 11 and can drop through. |

Getting this wrong is easy to miss in the editor and shows up in play as a
pickup you cannot reach, so the validator warns when an object has no solid
ground below it.

### Unknown types do not crash

If a level references a type that is not registered, the loader logs a warning
and skips it. That keeps a participant's typo from making the level
unplayable. The warning lists every registered type.

---

## The Green Glass mechanics (CH 01)

CH 01 has three mechanics of its own. They only appear on that channel, and
each one adds a new object type.

### Signal Cell — `item.cell`

A floating green cell. Picking it up starts the **overdrive**: the courier runs
faster and jumps higher, and the overdrive meter on the HUD runs down. The
overdrive also **eats one hit**, so a drone that catches you while overdriven
costs you the meter and nothing else.

```json
{ "type": "item.cell", "x": 16, "y": 11 }
```

Put the cell somewhere the player passes on the way, not somewhere they have
to go back for. A level that needs the cell twice wants **two** cells.

### Dead Channel Wall — `block.dead`

A grey wall of dead pixels. It is solid, and only the overdrive opens it: run
into it while overdriven and it burns open, and it **stays open** for the rest
of the level.

```json
{ "type": "block.dead", "x": 40, "y": 9, "w": 1, "h": 5 }
```

A burnt wall is a shortcut for the rest of the level, so the cell has to be
picked up **before** the wall. The wall is the reason a level with a wall
always has a cell too.

### Charger — `enemy.charger`

The Green Glass dash-drone. Unlike every other enemy it does not patrol: it
stands still, winds up with a visible pink halo and a rising chirp, and then
dashes straight at the courier. A player who waits for the tell can step aside
or jump it.

```json
{ "type": "enemy.charger", "x": 40, "y": 11 }
```

Give it room to dash into. A wall right behind the drone stops the dash, and
a gap in front of it is a trap for the player who did not wait for the tell.

### The five new levels

| Level | Name | What it adds |
| :--- | :--- | :--- |
| `1-4` | Charge | The Signal Cell and the overdrive. One cell, one wide gap. |
| `1-5` | Charger | The dash-drone. Four chargers, no cell. |
| `1-6` | Dead Wall | The cell *and* the wall: one cell, one wall, one charger. |
| `1-7` | Relay | All three, plus three relay antennas. One cell, one wall, two chargers. |
| `1-8` | Blackout | The finale: two walls, one cell, four chargers, five antennas. |

Every new level also needs three things outside the JSON:

- a **coaching tip** on its level card, in `src/data/guideTips.ts` — and the
  tip may only mention mechanics the level really has;
- a **par time** in `src/data/parTimes.ts`;
- the level has to be registered in `src/levels/worlds.ts`.

`npm run validate` and the unit tests check the first two of these, so a tip
that talks about a wall on a level without walls fails the build.

---

## The Neon Dusk mechanics (CH 02)

CH 02 has three mechanics of its own. Like CH 01's, each one adds a new
object type, and each one is built around the **lane flip**: the pink lane
(`A`) and the teal lane (`B`) are the whole point of the channel.

### Prism Shard — `item.prism`

A floating pink-and-teal crystal. Picking it up **swaps the active lane
immediately**, and the swap is **jam-proof**: it works inside a Static
Jammer's radius and inside a Null Wall's radius, where the `C` key is dead.

```json
{ "type": "item.prism", "x": 29, "y": 13 }
```

The one thing that still stops a shard is the courier's own body: if a block
of the other band would appear inside them, the shard refuses and is not
spent. The shard is **spent on use** — it is a pickup, not a switch — so a
level that needs two lane changes in the same jam wants **two** shards.

### Twin Drone — `enemy.twin`

The Neon Dusk armoured drone. It hovers above head height and does not
patrol. What makes it interesting is its **armour band**: while the active
lane is the one it is armoured in, its shell is **shut** and the drone is a
*wall* — you cannot walk through it and you cannot stomp it.

Flip the lane and the shell **pops open** for 1.6 s: the drone goes limp and
can be stomped. When the window closes the shell shuts again, whichever lane
you are in, so a drone left behind cannot be sneaked past for free.

```json
{ "type": "enemy.twin", "x": 33, "y": 13, "band": "A" }
```

`band` is the band the shell is armoured in. Give a drone room: the shell
hangs from the drone down to the floor, so a shut drone really does block the
way. A drone whose armour matches the lane the player *needs* for the floor
ahead makes the level impossible — check the bands before you place it.

### Null Wall — `block.null`

A slab of dead signal. It is solid in **both** lanes, and it **jams the lane
flip** within four tiles of its nearest edge. While the courier is inside the
jam radius the `C` key does nothing at all.

```json
{ "type": "block.null", "x": 44, "y": 13, "w": 1, "h": 2 }
```

`w` and `h` are **tile counts**. A Null Wall is the reason a level with a
wall usually wants a Prism Shard too: the shard's flip is the only one that
works inside the jam. Set the lane **before** the wall, not inside it.

### The seven new levels

| Level | Name | What it adds |
| :--- | :--- | :--- |
| `2-2` | Refraction | The Prism Shard. One shard, one jammer. |
| `2-3` | Shell Game | The Twin Drone. Two drones, armoured opposite ways. |
| `2-4` | Dead Signal | The Null Wall. One wall, one shard on the safe side of it. |
| `2-5` | Crossfade | Shard and drone together: a drone guards a shard. |
| `2-6` | Static Split | All three. Two walls, three drones, one shard. |
| `2-7` | Hard Mix | A longer mix: two walls, four drones, three shards. |
| `2-8` | The Strip | The finale: four walls, five drones, four shards, five antennas. |

Each of them also needs three things outside the JSON, exactly as CH 01's do:

- a **coaching tip** on its level card, in `src/data/guideTips.ts` — and the
  tip may only mention mechanics the level really has;
- a **par time** in `src/data/parTimes.ts`;
- the level has to be registered in `src/levels/worlds.ts`.

The lane flip is the shared verb, so the order the three mechanics appear in
matters: a level that has a Null Wall and a shard wants the shard, and a
level that has a drone and a wall wants the drone opened **first**, because
after the wall the flip is dead.

---

## The Chromatic Lag mechanics (CH 03)

CH 03 is about a picture that **arrives late and in pieces**. It has three
mechanics of its own, and all three read as one sentence: *the drone always
goes to where you were a moment ago — drop an echo and it goes to the echo
instead.*

### Echo Cache — `item.echo`

A floating cache of picture. Picking it up leaves a **decoy of the courier**
standing where you were, drawn in the lagging pink and teal and
semi-transparent. The decoy does not move and cannot be touched. It lasts
five seconds and then fades away, so a stale echo cannot lure the drone away
forever.

```json
{ "type": "item.echo", "x": 18, "y": 14 }
```

The decoy is dropped **where the courier is**, not where the cache was, so it
reads as "a copy of you".

### Lag Drone — `enemy.lag`

The drone that follows the **past**. It flies towards where you were 0.6 s
ago, not where you are, so it is always a little behind you — keep moving and
it never catches up. Drop an echo and the drone goes to the **decoy** instead.
It is stompable, like any other drone.

```json
{ "type": "enemy.lag", "x": 12, "y": 14 }
```

A drone is a puzzle piece, not a wall: it hovers, so it does not block the
path, and it can always be outrun. Give the player room to keep moving.

### Data Block — `block.flicker`

A slab of picture that keeps arriving in pieces. On a shared 1.4 s beat it is
**solid**, then it **flickers** as a warning, then it is **open** for 0.35 s
and you can walk straight through it.

```json
{ "type": "block.flicker", "x": 40, "y": 12, "w": 1, "h": 3 }
```

`w` and `h` are **tile counts**. Every block in a level shares the beat, so
you can see the whole row open at once and time your run.

Two rules keep it fair, and both are enforced in `src/systems/flicker.ts`:

- it **never closes on you** — while you are touching it, it waits for you to
  step clear;
- it **always opens again**, so it can never lock a level away.

A Data Block that is too short to be worth waiting for is not a puzzle. Make
it a pillar that stands on the floor, tall enough that it cannot simply be
jumped over, so the only way past is to time the beat.

### The seven new levels

| Level | Name | What it adds |
| :--- | :--- | :--- |
| `3-2` | Echo Cache | The Echo Cache. One cache, two antennas, no drone yet. |
| `3-3` | Delayed Reaction | The Lag Drone. Three drones, three antennas. |
| `3-4` | Broken Frame | The Data Block. Four pillars, three antennas. |
| `3-5` | Bait | Cache and drone together: the decoy pulls the drone off you. Two caches, two drones, four antennas. |
| `3-6` | Stuttered Door | Drone and block together: the door opens on the beat, the drone does not wait. Four blocks, four drones, four antennas. |
| `3-7` | Worse Mix | A longer mix: two caches, three drones, three blocks, four antennas. |
| `3-8` | The Long Lag | The finale: three caches, three drones, four blocks, five antennas. |

Each of them also needs three things outside the JSON, exactly as CH 01's and
CH 02's do:

- a **coaching tip** on its level card, in `src/data/guideTips.ts` — and the
  tip may only mention mechanics the level really has;
- a **par time** in `src/data/parTimes.ts`;
- the level has to be registered in `src/levels/worlds.ts`.

### Designing around the solver

The solvability check is deliberately conservative, so it will not stop you
authoring a level the courier cannot finish. Two rules keep a level honest:

- **A raised route must be a one-way platform** (`=`), never a solid slab. The
  courier can drop through a one-way platform; a solid slab is a trap they can
  climb and never leave.
- **A bump is one tile tall and at most four wide**, and **a gap in the floor
  is at most three wide**. A running jump carries about 5.8 tiles and peaks at
  3.3 tiles.

So the reliable raised route is a one-way platform at row 12: the courier
lands on row 11 and drops through to row 14.

---

## The VHS Rewind mechanics (CH 04)

CH 04 is about a tape that **runs backwards and loses the signal**. It has
three mechanics of its own, and all three read as one sentence: *the courier
is allowed to go back, but only if they paid for it first.*

### Rewind Spool — `item.spool`

A spool of tape. Picking it up **banks one rewind** — a second chance carried
in the pocket, not spent on pickup.

```json
{ "type": "item.spool", "x": 12, "y": 16 }
```

Pressing **`X`** spends it and snaps the courier straight back to the last
relay antenna they touched, **keeping every letter they collected**. The run's
clock and score are untouched, so a rewind is *not* a death and *not* a
restart — it is the honest answer to "I walked past the last letter". With an
empty pocket the key does nothing and the game says **NO REWIND**, so the
player learns why.

One spool buys one rewind. That is the whole mechanic, and it is enforced in
`src/systems/spool.ts`.

Place spools **before** the mistake, not after. A spool at the far end of the
level is a treat; a spool on the way in is the safety net the level is built
around. Two spools on one run means two do-overs.

### Tracker — `enemy.tracker`

The tracking noise of the channel. It hangs in the air and **dives at a
courier who is running**. The dive is a lunge at a *fixed* spot — where the
courier was when the dive started — so it can always be sidestepped, and a
courier who keeps running is never hunted down.

**Stop moving and it crawls along the floor** instead: slow, low, and it
cannot hurt you. Only a **crawling** Tracker can be stomped.

```json
{ "type": "enemy.tracker", "x": 48, "y": 14 }
```

So the courier's move is to *stop*, wait for the Tracker to come down, and jump
on it. That is the puzzle: a Tracker placed in a corridor you must run down
forces a pause in the open, and a Tracker over a pit is a wall you have to
wait out.

A Tracker needs **headroom to fall through to the floor**. Give it a tile or
two of air above the ground, or it cannot crawl and the level turns into an
unreadable chase.

A Tracker is **never pushed by another enemy**. Its whole position is decided
by its own rule — "crawl to the spot where the courier stopped" — so a walker
that could shove it would drag it off that spot and across the level, and
could push it into a pit where the courier can no longer reach it. Do not put
a walker right behind a Tracker expecting them to interact.

### Signal Bridge — `block.bridge`

A span of tape that is **only there on one colour**. In one lane it is solid
floor; in the other lane it is a strip of nothing over a pit.

```json
{ "type": "block.bridge", "x": 34, "y": 15, "w": 6, "h": 1, "band": "A" }
```

`w` and `h` are **tile counts**. `band` is the lane the bridge starts solid
in.

The bridge **retunes to the courier's lane the moment they stand on it**, so
it stays solid under their feet: *a bridge you set by crossing it*. Two rules
keep that fair, and both are enforced in `src/systems/bridge.ts`:

- it only ever retunes to the lane the courier is **already** in, so it can
  never appear inside them;
- the retune is instant and audible, so the courier can see the bridge they
  just set.

So the puzzle is the **lane before the bridge**. The courier has to be in the
bridge's colour when they step onto it, and the lane flip (`C`) is the verb.
A bridge the player cannot flip into — a jammer on top of it, a Null Wall
beside it — seals the level off, so check the flip is available before you
place one.

A bridge over a pit needs a **real gap under it**. Put the bridge over solid
floor and it reads as a floor patch instead of a bridge.

### The seven new levels

| Level | Name | What it adds |
| :--- | :--- | :--- |
| `4-2` | Take Two | The Rewind Spool. Two spools, three antennas, one letter on a ledge you have to rewind for. |
| `4-3` | Tracking Noise | The Tracker. Two trackers, four antennas. |
| `4-4` | One Colour | The Signal Bridge. Three bridges on alternating lanes, no tracker yet. |
| `4-5` | Second Run | Spool and Tracker together: bank a spool, stop for the tracker, then snap back. |
| `4-6` | Dropout | All three: three bridges on three lanes, two trackers, one spool. |
| `4-7` | Head Switch | The harder mix: four bridges on four lanes, two trackers, and a last letter *behind* you — the rewind is the answer. |
| `4-8` | Take It Back | The finale: five bridges on five lanes, three spools, three trackers, five antennas, and the word REWIND to spell. |

Each of them also needs three things outside the JSON, exactly as CH 01's,
CH 02's and CH 03's do:

- a **coaching tip** on its level card, in `src/data/guideTips.ts` — and the
  tip may only mention mechanics the level really has;
- a **par time** in `src/data/parTimes.ts`;
- the level has to be registered in `src/levels/worlds.ts`.

The rewind is the shared verb, and it changes what a level can ask for. A
letter the courier walked past is fine **if there is a spool in the pocket and
an antenna behind it** — that is the shape of a good CH 04 level. A letter
that is out of reach with no spool to spend is not a puzzle, it is a wall.

---

## Validator

```bash
npm run validate
```

It checks every JSON file under `src/levels/`, except files beginning with `_`
(templates). It runs two checks per level.

### 1. The structural check

**Errors**

- missing or invalid `id`, `name`, `world`
- `id` not shaped `<channel>-<slot>`
- `map` not a non-empty array of strings
- rows of different lengths
- characters not covered by `legend`
- unknown tile kinds
- `playerStart` outside the map or inside a solid tile
- objects without `type`/`x`/`y`
- no `goal` object
- a gate whose word cannot be spelled from the level's letters
- duplicate level ids across files

**Warnings**

- objects outside the map bounds
- more than one goal (only the first is used)
- objects with no solid ground below them

### 2. The solvability check

The level is also played through in the abstract: starting at the spawn, the
checker works out what the player can reach, using the **real** jump height,
run speed, spring power, moving platforms and lane-flip numbers from the game
config (`src/config/physics.ts` and `src/entities/enemies/StaticJammer.ts`).

On a level with a Signal Cell the search runs **twice**: once with the plain
jump and run numbers, and once with the overdrive numbers. The overdrive
search picks up the cell, so it knows the courier is faster and jumps further
from that point on, and it burns the Dead Channel Walls open on the way. A
level whose goal is only reachable while overdriven still passes, and a level
whose goal is only reachable *without* the cell still passes.

A level fails when the checker cannot reach:

- the **goal**,
- any **cipher letter** the level holds,
- any **cipher gate**.

A level **warns** when it cannot reach an optional thing (a coin, a
checkpoint), because that only makes the level worse, not impossible.

The Neon Dusk mechanics are part of the same search. The checker knows that

- a **Prism Shard** swaps the lane and works inside a jam, so a lane that is
  only reachable by a shard flip is still reachable;
- a **Null Wall** is solid in both lanes and **jams** the flip for four tiles,
  so the checker will not route a lane change through it;
- a **Twin Drone** is a wall in its armour band and stompable in the other,
  so a lane that only opens a drone counts as reachable once the lane can be
  flipped.

Each of those is a rule in `src/solve/rules.ts` and each has a unit test.

The Chromatic Lag mechanics are part of the same search. The checker knows that

- an **Echo Cache** must be reachable. In a level that also holds a Lag Drone
  the cache is **load-bearing** — it is the only way to draw the drone away —
  so an unreachable cache is an **error**. A level with caches but no drone may
  just be handing out a treat, so there an unreachable cache is only a
  **warning**;
- a **Lag Drone** must be reachable. It hovers, so it never blocks the path,
  but a drone nobody can reach is dead weight, and in a level built around
  baiting it the puzzle has no answer — so an unreachable drone is an **error**;
- a **Data Block** is **ground but never a wall**. That is the most generous
  reading: the block is open for part of every beat, so a path over it is a
  real path. Reporting a level as impossible because of a block that opens
  every 1.4 seconds would be wrong, and a false accusation is the one failure
  the solvability check must not have. What the search cannot see is a block
  that has nowhere to go, so the check asks whether there is ground beside or
  above it — and reports the block when there is not.

The model is deliberately **conservative**: it only reports a problem when the
level is *provably* impossible. If the check says a level can be finished, a
player really can finish it.

The VHS Rewind mechanics are part of the same search. The checker knows that

- a **Rewind Spool** must be reachable. A spool nobody can pick up is a
  mechanic the level never uses, so an unreachable spool is an **error**;
- a **Tracker** must be reachable. It hovers and it dives, so it never blocks
  the path, but a Tracker nobody can reach is dead weight — and in a level
  built around stopping for one, there is no answer to give, so an unreachable
  Tracker is an **error**;
- a **Signal Bridge** must be **passable**: the courier has to be able to stand
  on its top edge or walk past its side. A bridge that seals the level off is
  an **error**.

Each of those is a rule in `src/solve/rules.ts` and each has a unit test.

The check lives in `src/solve/` and is Phaser-free:

| File              | What it does                                                     |
| :---------------- | :--------------------------------------------------------------- |
| `movement.ts`     | The numbers the player has: jump family, run speed, spring power. |
| `grid.ts`         | A read-only picture of the level in tile units.                   |
| `reach.ts`        | The flood fill that works out what is reachable.                  |
| `rules.ts`        | One rule per kind of thing a level can hold.                     |
| `solver.ts`       | Puts it together: `checkSolvable(level)`.                        |

### Adding a new blocker or item type

Two extension points, both picked up automatically:

```ts
// 1. Say what a new tile kind does to the player's movement.
import { registerBlockerKind } from '@/solve/grid';

registerBlockerKind('crumble', { blocks: false, stands: false, deadly: true });

// 2. Say what a new object type means for reachability.
import { registerRule } from '@/solve/rules';

registerRule({
  name: 'bridge',
  appliesTo: ['platform.collapse'],
  check({ grid, reachable }) {
    // Return the objects the player can never reach.
    return [];
  },
});
```

A rule returns a list of problems. An empty list means "fine".

---

## Adding a level

1. Copy the `_template.json` of the channel you are adding to, for example
   `src/levels/channel5/_template.json` to `src/levels/channel5/5-1.json`.
2. Edit `id`, `name`, map, legend, and objects.
3. Open `src/levels/worlds.ts` and add two lines:

   ```ts
   import level51 from './channel5/5-1.json';
   ```

   then add it to the channel's level list:

   ```ts
   5: [level51 as unknown as LevelDef],
   ```

4. Add a **coaching tip** for the level in `src/data/guideTips.ts`. The tip is
   what Puku says on the level card, and the unit tests check that it only
   mentions mechanics the level really has — a tip about a wall on a level
   without walls fails the build.
5. Add a **par time** for the level in `src/data/parTimes.ts`. The par time
   drives the gold ★ on the result screen and on the level card.
6. Run `npm run validate`, then `npm run dev`.

That is the whole process. Level select, the next-level button, unlocking,
saved bests, milestones and the solvability check all update automatically.
You do not touch any scene.

> Why the `as unknown as LevelDef` casts? JSON imports are typed structurally
> and the `legend` values come in as `string`. The validator is the real
> guarantee that the data matches the type.

A level's slot is its position in that channel's list. The first entry is
slot 1, the second slot 2, and so on, up to slot 8. Add new levels at the end
of the list to fill the next free slot.

---

## Levels built at runtime

A level does not have to be a file. Anything that produces a valid `LevelDef`
can be registered while the game is running — a level editor, a seed, or a
model response.

```ts
import { registerLevel } from '@/levels/worlds';
import { validateLevel } from '@/utils/validateLevel';
import type { LevelDef } from '@/types';

const candidate: LevelDef = buildMyLevel();
if (validateLevel(candidate).errors.length === 0) {
  registerLevel(candidate);
  this.scene.start('Game', { levelId: candidate.id });
}
```

Runtime levels are found by `getLevel()`, so `GameScene`, the HUD, restart, and
completion all work unchanged. They do **not** appear in level select unless
you also add them to a channel's level list in `src/levels/worlds.ts`.

**Always validate generated data first.** `validateLevel` is the same check the
CLI runs; it catches ragged rows, unknown legend characters, spawns inside
walls, and a missing goal. The AI walkthrough in [AI.md](AI.md) uses this as the
type guard for a generated level.
