// Writes the case files of S1 and S2 (measurement.md, section 1). Run from the top folder.
//   npx tsx eval/make-cases.ts --set S1 [--out eval/cases/all]
//   npx tsx eval/make-cases.ts --set S2 --seed <whole number> [--out eval/cases/all]
// Truth is written once and never changed after: the command refuses when a file of the set is already there.
// It prints no truth, no seed and no view of a case, because the coder may be at the keyboard.
import { access, mkdir, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseCase, planNotes, type Case, type CaseFile } from './core/case.js';
import { CASES_DIR, STRUCTURE_PICTURES } from './io/cases.js';
import { MANIFEST } from './io/seal.js';
import { planS2, toCaseFile } from './s2/plan.js';
import { renderS2 } from './s2/render.js';

const USAGE = 'Usage: npx tsx eval/make-cases.ts --set S1 [--out <folder>]\n       npx tsx eval/make-cases.ts --set S2 --seed <whole number> [--out <folder>]';
const VIEWS = ['P1', 'P2', 'P3', 'P4'] as const;

function say(line = ''): void {
  process.stdout.write(`${line}\n`);
}

function refuse(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(2);
}

function codeOf(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null ? (error as { code?: string }).code : undefined;
}

function reason(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function readArgs(argv: string[]): { set: string; seed: string | undefined; out: string } {
  const found: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i];
    const value = argv[i + 1];
    if (name !== '--set' && name !== '--seed' && name !== '--out') refuse(`${name ?? ''} is not an option.\n${USAGE}`);
    if (value === undefined || value.startsWith('--')) refuse(`${name} needs a value.\n${USAGE}`);
    if (found[name] !== undefined) refuse(`${name} is given twice.\n${USAGE}`);
    found[name] = value;
  }
  const set = found['--set'];
  if (set !== 'S1' && set !== 'S2') refuse(`--set is S1 or S2.\n${USAGE}`);
  if (set === 'S1' && found['--seed'] !== undefined) refuse(`S1 has no seed.\n${USAGE}`);
  return { set, seed: found['--seed'], out: found['--out'] ?? CASES_DIR.all };
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch (error) {
    if (codeOf(error) === 'ENOENT') return false;
    throw error;
  }
}

/** The files of a set in a folder that is not there is an empty list; a folder that cannot be read is an error. */
async function filesOfSet(dir: string, set: string): Promise<string[]> {
  let names: string[];
  try {
    names = await readdir(dir);
  } catch (error) {
    if (codeOf(error) === 'ENOENT') return [];
    throw new Error(`The folder ${dir} could not be read: ${reason(error)}`);
  }
  return names.filter((name) => name.startsWith(`${set}-`));
}

/** Before anything is written: exit 2 when truth of this set exists anywhere it could be. */
async function refuseIfWritten(set: string, out: string): Promise<void> {
  let held = false;
  for (const dir of new Set([out, CASES_DIR.open, CASES_DIR.sealed])) {
    if ((await filesOfSet(dir, set)).length > 0) held = true;
  }
  if (held || (await exists(MANIFEST))) refuse(`${set} cases already exist. Truth is written once and never changed after.`);
}

async function writeNew(path: string, content: string | Buffer): Promise<void> {
  // 'wx': a file that is already there is an error, never replaced.
  await writeFile(path, content, { flag: 'wx' });
}

function stopped(out: string, error: unknown): never {
  process.stderr.write(`Stopped part way: ${reason(error)}\n`);
  process.stderr.write(`Files may have been written to ${out}. Nothing was deleted. Empty that folder by hand before you run this again.\n`);
  process.exit(1);
}

async function writeS1(out: string): Promise<void> {
  for (const view of VIEWS) {
    const picture = `${STRUCTURE_PICTURES}/shanti-a-${view}.jpg`;
    if (!(await exists(picture))) refuse(`The picture ${picture} is missing.`);
  }
  await refuseIfWritten('S1', out);
  try {
    await mkdir(out, { recursive: true });
    for (const view of VIEWS) {
      const file: CaseFile = { id: `S1-${view}`, view };
      await writeNew(join(out, `${file.id}.json`), `${JSON.stringify(file, null, 1)}\n`);
    }
  } catch (error) {
    stopped(out, error);
  }
  say(`Written: ${VIEWS.length} cases to ${out}.`);
}

async function writeS2(out: string, seedText: string | undefined): Promise<void> {
  if (seedText === undefined) refuse(`--seed is required: a whole number you choose.\n${USAGE}`);
  const seed = Number(seedText);
  if (!/^-?\d+$/.test(seedText) || !Number.isSafeInteger(seed)) refuse(`--seed is a whole number.\n${USAGE}`);
  await refuseIfWritten('S2', out);

  // Everything is planned and checked before the first file is written.
  const cases: Case[] = [];
  const plans = (() => {
    try {
      return planS2(seed);
    } catch (error) {
      const why = reason(error);
      return refuse(why.endsWith('no position and view found. Nothing was written.') ? `${why} Choose another seed.` : why);
    }
  })();
  const files: CaseFile[] = plans.map((plan) => toCaseFile(plan, seed));
  for (const file of files) {
    const parsed = parseCase(file, file.id);
    if (!parsed.ok) refuse(`${file.id}: ${parsed.problems.join(' ')} Nothing was written.`);
    cases.push(parsed.case);
  }

  try {
    await mkdir(out, { recursive: true });
    for (const [n, plan] of plans.entries()) {
      const file = files[n] as CaseFile;
      await writeNew(join(out, `${plan.id}.json`), `${JSON.stringify(file, null, 1)}\n`);
      await writeNew(join(out, `${plan.id}.jpg`), await renderS2(plan));
      if ((n + 1) % 20 === 0) say(plan.id);
    }
  } catch (error) {
    stopped(out, error);
  }
  for (const note of planNotes(cases)) say(note);
  say(`Written: ${plans.length} cases to ${out}. Check them with: npx tsx scripts/seal.ts --check`);
}

async function main(): Promise<void> {
  const { set, seed, out } = readArgs(process.argv.slice(2));
  if (set === 'S1') await writeS1(out);
  else await writeS2(out, seed);
}

try {
  await main();
} catch (error) {
  process.stderr.write(`${reason(error)}\n`);
  process.exit(1);
}
