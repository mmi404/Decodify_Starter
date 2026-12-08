/**
 * Par times (ms) for the "beat the par" medal.
 *
 * Formula: par = ceil5( 1.6 * (widthTiles * 32 px / 265 px/s) + 4 s * cipherGates )
 *   - 32 px  = GAME.TILE_SIZE, 265 px/s = PHYSICS.maxRun (straight-run speed)
 *   - 1.6x   = allowance for jumps, enemies and detours over a straight run
 *   - ceil5  = round up to a whole 5 seconds
 *
 * Level          tiles  gates  run(s)  par
 *   1-1            64     0      7.7    15 s
 *   1-2            72     0      8.7    15 s
 *   2-1            88     1     10.6    25 s
 *   2-2           108     1     13.0    25 s
 *   2-3           132     2     15.9    35 s
 *   2-4           100     2     12.1    30 s
 */
export const PAR_MS: Record<string, number> = {
  '1-1': 15_000,
  '1-2': 15_000,
  '2-1': 25_000,
  '2-2': 25_000,
  '2-3': 35_000,
  '2-4': 30_000,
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
