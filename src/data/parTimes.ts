/**
 * Par times (ms) for the "beat the par" medal.
 *
 * Formula: par = ceil5( 1.6 * (widthTiles * 32 px / 265 px/s) + 4 s * cipherGates )
 *   - 32 px  = GAME.TILE_SIZE, 265 px/s = PHYSICS.maxRun (straight-run speed)
 *   - 1.6x   = allowance for jumps, enemies and detours over a straight run
 *   - ceil5  = round up to a whole 5 seconds
 *
 * The key is the level id, which reads `<channel>-<slot>`:
 *
 * Level          tiles  gates  run(s)  par
 *   1-1            64     0      7.7    15 s
 *   1-2            72     0      8.7    15 s
 *   1-3            88     1     10.6    25 s
 *   1-4           108     1     12.4    25 s
 *   1-5           112     1     12.8    30 s
 *   1-6           110     1     12.7    30 s
 *   1-7           122     1     13.8    30 s
 *   1-8           140     1     15.5    35 s
 *   2-1           108     1     13.0    25 s
 *   2-2            96     1     18.6    25 s
 *   2-3           104     1     20.1    25 s
 *   2-4           104     1     20.1    25 s
 *   2-5           112     1     21.6    30 s
 *   2-6           116     1     22.4    30 s
 *   2-7           128     1     24.7    30 s
 *   2-8           144     1     27.8    35 s
 *   3-1           132     2     15.9    35 s
 *   3-2           104     0     20.1    25 s
 *   3-3           112     0     21.6    25 s
 *   3-4           108     0     20.9    25 s
 *   3-5           120     0     23.2    25 s
 *   3-6           124     0     24.0    25 s
 *   3-7           136     0     26.3    30 s
 *   3-8           152     0     29.4    30 s
 *   4-1           100     2     12.1    30 s
 *   4-2           112     1     25.6    30 s
 *   4-3           118     1     26.8    30 s
 *   4-4           124     1     28.0    30 s
 *   4-5           126     1     28.3    30 s
 *   4-6           132     1     29.5    30 s
 *   4-7           140     1     31.0    35 s
 *   4-8           156     1     34.1    35 s
 *   5-1            96     1     22.5    25 s
 *   5-2           104     1     24.1    25 s
 *   5-3           104     1     24.1    25 s
 *   5-4           116     1     26.4    30 s
 *   5-5           124     1     28.0    30 s
 *   5-6           132     1     29.5    30 s
 *   5-7           140     1     31.0    35 s
 *   5-8           156     1     34.1    35 s
 */
export const PAR_MS: Record<string, number> = {
  '1-1': 15_000,
  '1-2': 15_000,
  '1-3': 25_000,
  '1-4': 25_000,
  '1-5': 30_000,
  '1-6': 30_000,
  '1-7': 30_000,
  '1-8': 35_000,
  '2-1': 25_000,
  '2-2': 25_000,
  '2-3': 25_000,
  '2-4': 25_000,
  '2-5': 30_000,
  '2-6': 30_000,
  '2-7': 30_000,
  '2-8': 35_000,
  '3-1': 35_000,
  '3-2': 25_000,
  '3-3': 25_000,
  '3-4': 25_000,
  '3-5': 25_000,
  '3-6': 25_000,
  '3-7': 30_000,
  '3-8': 30_000,
  '4-1': 30_000,
  '4-2': 30_000,
  '4-3': 30_000,
  '4-4': 30_000,
  '4-5': 30_000,
  '4-6': 30_000,
  '4-7': 35_000,
  '4-8': 35_000,
  '5-1': 25_000,
  '5-2': 25_000,
  '5-3': 25_000,
  '5-4': 30_000,
  '5-5': 30_000,
  '5-6': 30_000,
  '5-7': 35_000,
  '5-8': 35_000,
};

/**
 * Old level ids and the ids they became when the channels were introduced.
 *
 * A save from before the channel guide still holds `best` entries and
 * `unlocked` ids under the old names. This table is what keeps a player's
 * earned progress: see `migrateLevelId` in src/systems/SaveManager.ts.
 */
export const LEGACY_LEVEL_IDS: Record<string, string> = {
  // The test-pattern levels kept their ids when they moved to channel 1.
  '2-1': '1-3',
  '2-2': '2-1',
  '2-3': '3-1',
  '2-4': '4-1',
};

/** The par time in ms for a level, or undefined if it has none. */
export function parFor(levelId: string): number | undefined {
  return Object.prototype.hasOwnProperty.call(PAR_MS, levelId) ? PAR_MS[levelId] : undefined;
}

/** True when the level has a par and `timeMs` is at or under it. */
export function beatsPar(levelId: string, timeMs: number): boolean {
  const par = parFor(levelId);
  return par !== undefined && Number.isFinite(timeMs) && timeMs <= par;
}
