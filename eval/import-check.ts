/**
 * File a check that the server stored as a result, marked as a stored record.
 *
 *   npx tsx eval/import-check.ts <path to a stored run .json> --build round1
 *
 * The store's file is `<data dir>/runs/<session>/<id>.json`. Exit 0 when filed, 2 when refused (nothing written).
 */
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import type { CheckRun } from '../shared/api.js';
import { BUILD_IDS, type BuildId } from './core/builds.js';
import { ResultFileSchema, resultFileName } from './core/result.js';
import { resultFromStoredCheck } from './core/stored.js';
import { buildStamp } from './io/git.js';
import { RESULTS_DIR, loadResult, saveResult } from './io/results.js';
import { tallyLines } from './print.js';

const USAGE = 'Usage: npx tsx eval/import-check.ts <path to a stored run .json> --build round1|r2-start|final';

function refuse(...lines: string[]): never {
  process.stderr.write(`${lines.join('\n')}\n`);
  process.exit(2);
}

let parsed;
try {
  parsed = parseArgs({ args: process.argv.slice(2), allowPositionals: true, strict: true, options: { build: { type: 'string' } } });
} catch (error) {
  refuse(error instanceof Error ? error.message : String(error), USAGE);
}
const source = parsed.positionals[0];
const build = parsed.values.build;
if (source === undefined || build === undefined) refuse(USAGE);
if (parsed.positionals.length > 1) refuse(`${parsed.positionals[1]} is not an option.`, USAGE);
if (!(BUILD_IDS as readonly string[]).includes(build)) refuse(`--build is round1, r2-start or final, not ${build}.`, USAGE);

let run: CheckRun;
try {
  run = JSON.parse(await readFile(source, 'utf8')) as CheckRun;
} catch (error) {
  refuse(`${source} cannot be read as a stored check: ${error instanceof Error ? error.message : String(error)}`);
}

let file;
try {
  const stamp = await buildStamp(build as BuildId);
  file = resultFromStoredCheck(run, stamp);
} catch (error) {
  refuse(error instanceof Error ? error.message : String(error));
}
const checked = ResultFileSchema.safeParse(file);
if (!checked.success) refuse(`${source} is not a stored check this tool can file: ${checked.error.message}`);

const target = `${RESULTS_DIR}/${resultFileName(file.build.id, file.set, file.half, file.label)}`;
if ((await loadResult(target)) !== undefined) refuse(`${target} already exists. It is not replaced.`);

const path = await saveResult(RESULTS_DIR, file);
for (const line of tallyLines(file)) process.stdout.write(`${line}\n`);
process.stdout.write(`${path}\n`);
process.stdout.write(`Filed under ${build} on your word: a stored check does not say which commit made it.\n`);
