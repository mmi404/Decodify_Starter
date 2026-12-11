import { basename, join, relative, resolve } from 'node:path';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { checkSolvable } from '../src/solve/solver';
import { validateLevel } from '../src/utils/validateLevel';
import type { LevelDef } from '../src/types';

/**
 * Level validator.
 *
 *   npm run validate
 *
 * Runs in CI and in `npm test`-adjacent checks. Files starting with `_` are
 * templates and are skipped on purpose.
 *
 * Two checks run on every level:
 *
 *   - the structural check (`validateLevel`): the map is well formed, the
 *     legend is known, the spawn is not inside a wall, the gate words can be
 *     spelled
 *   - the solvability check (`checkSolvable`): the level can actually be
 *     finished — the goal, every cipher letter and every gate are reachable
 *     from the spawn with the real jump, run and spring numbers
 *
 * A level that cannot be finished fails the build.
 */

const ROOT = resolve(process.cwd(), 'src/levels');

function walk(dir: string): string[] {
  if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

const files = walk(ROOT)
  .filter((file) => file.endsWith('.json') && !basename(file).startsWith('_'))
  .sort();

if (files.length === 0) {
  console.error(`No level files found under ${ROOT}`);
  process.exit(1);
}

let errorCount = 0;
let warningCount = 0;
const ids = new Map<string, string>();

for (const file of files) {
  const label = relative(process.cwd(), file);
  let raw: unknown;

  try {
    raw = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    console.error(`✗ ${label}\n    could not parse JSON: ${(error as Error).message}`);
    errorCount += 1;
    continue;
  }

  const { errors, warnings } = validateLevel(raw, label);
  errorCount += errors.length;
  warningCount += warnings.length;

  const id = (raw as { id?: unknown }).id;
  if (typeof id === 'string') {
    const previous = ids.get(id);
    if (previous) {
      errors.push(`${label}: duplicate level id "${id}" (also in ${previous})`);
      errorCount += 1;
    } else {
      ids.set(id, label);
    }
  }

  // The solvability check only runs on a structurally sound level: a broken
  // map has no meaningful reachability to talk about.
  if (errors.length === 0) {
    const solvable = checkSolvable(raw as LevelDef);
    for (const problem of solvable.errors) {
      errors.push(`${label}: level cannot be finished — ${problem.message}`);
    }
    for (const problem of solvable.warnings) {
      warnings.push(`${label}: ${problem.message}`);
    }
    errorCount += solvable.errors.length;
    warningCount += solvable.warnings.length;
  }

  if (errors.length === 0) {
    console.log(`✓ ${label}  (${String(id)})`);
  } else {
    console.error(`✗ ${label}`);
    errors.forEach((message) => console.error(`    ${message}`));
  }
  warnings.forEach((message) => console.warn(`    ⚠ ${message}`));
}

console.log('');

if (errorCount > 0) {
  console.error(
    `${errorCount} error(s), ${warningCount} warning(s) across ${files.length} level(s).`,
  );
  process.exit(1);
}

console.log(`${files.length} level(s) valid, ${warningCount} warning(s).`);
