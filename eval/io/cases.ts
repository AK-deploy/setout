// The runner's dealings with the case files and their pictures (measurement.md, sections 1 to 3).
// A folder is read only when the caller hands it over: `eval/sealed` is named here as a path and never read from here.
import { createHash } from 'node:crypto';
import { access, readFile, readdir } from 'node:fs/promises';
import { z } from 'zod';
import { CASE_ID, parseCase, setOf, type Case, type SetId } from '../core/case.js';

export const CASES_DIR = { all: 'eval/cases/all', open: 'eval/cases/open', sealed: 'eval/sealed' } as const;

/** The four views of the structure set are in the repository: shanti-a-P1.jpg to shanti-a-P4.jpg. */
export const STRUCTURE_PICTURES = 'examples/photos';

function reason(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function codeOf(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null ? (error as { code?: string }).code : undefined;
}

const CASE_FILE = /^(S1-P[1-4]|S[23]-\d{3})\.json$/;
const CASE_FILE_NAME = /^(S1-P[1-4]|S[23]-\d{3})[.-]/;

/** Every `<id>.json` of `dir`, in order of id, each read through parseCase. A folder that cannot be read is a problem, never an empty list. */
export async function readCases(dir: string, set?: SetId): Promise<{ cases: Case[]; problems: string[] }> {
  let names: string[];
  try {
    names = await readdir(dir);
  } catch (error) {
    if (codeOf(error) === 'ENOENT') return { cases: [], problems: [`There is no folder ${dir}.`] };
    return { cases: [], problems: [`The folder ${dir} could not be read: ${reason(error)}`] };
  }
  const ids = names
    .filter((name) => CASE_FILE.test(name))
    .map((name) => name.slice(0, -'.json'.length))
    .filter((id) => set === undefined || setOf(id) === set)
    .sort();
  const cases: Case[] = [];
  const problems: string[] = [];
  for (const id of ids) {
    const file = `${dir}/${id}.json`;
    let text: string;
    try {
      text = await readFile(file, 'utf8');
    } catch (error) {
      problems.push(`${id}.json could not be read: ${reason(error)}`);
      continue;
    }
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      problems.push(`${id}.json is not JSON.`);
      continue;
    }
    const parsed = parseCase(json, id);
    if (parsed.ok) cases.push(parsed.case);
    else problems.push(...parsed.problems);
  }
  return { cases, problems };
}

/** The picture of a case. For S1 it is one of the four views in the repository; for S2 and S3 it lies beside the case file. */
export function picturePath(dir: string, c: Case, which: 'still' | 'plate'): string {
  if (c.set === 'S1') {
    if (which === 'plate') throw new Error(`${c.id} is a structure view and has no plate close-up.`);
    return `${STRUCTURE_PICTURES}/shanti-a-${c.view}.jpg`;
  }
  return which === 'plate' ? `${dir}/${c.id}-plate.jpg` : `${dir}/${c.id}.jpg`;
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

/** The picture paths of these cases that are not on disk. */
export async function missingPictures(dir: string, cases: readonly Case[], which: 'still' | 'plate'): Promise<string[]> {
  const missing: string[] = [];
  for (const c of cases) {
    const path = picturePath(dir, c, which);
    if (!(await exists(path))) missing.push(path);
  }
  return missing;
}

/** Names in `dir` that are not a case id followed by `.` or `-`: the split moves files by that pattern, so a stray file would be left behind unsealed. */
export async function strayFiles(dir: string): Promise<string[]> {
  let names: string[];
  try {
    names = await readdir(dir);
  } catch (error) {
    throw new Error(`The folder ${dir} could not be read: ${reason(error)}`);
  }
  return names.filter((name) => !CASE_FILE_NAME.test(name)).sort();
}

/** SHA-256 over, for each id in the order given, the id, a newline, the SHA-256 of the bytes of `<id>.json`, and a newline. */
export async function casesSha256(dir: string, ids: readonly string[]): Promise<string> {
  const whole = createHash('sha256');
  for (const id of ids) {
    if (!CASE_ID.test(id)) throw new Error(`"${id}" is not a case id.`);
    let bytes: Buffer;
    try {
      bytes = await readFile(`${dir}/${id}.json`);
    } catch (error) {
      throw new Error(`${dir}/${id}.json could not be read: ${reason(error)}`);
    }
    whole.update(`${id}\n${createHash('sha256').update(bytes).digest('hex')}\n`);
  }
  return whole.digest('hex');
}

const SeenEarlySchema = z.array(z.strictObject({ id: z.string().regex(CASE_ID), reason: z.string().min(1).max(200) }));

/** The sealed cases that were seen before the final run, written by hand. No file means none; a file that is not that list throws. */
export async function readSeenEarly(file = 'eval/seen-early.json'): Promise<{ id: string; reason: string }[]> {
  let text: string;
  try {
    text = await readFile(file, 'utf8');
  } catch (error) {
    if (codeOf(error) === 'ENOENT') return [];
    throw new Error(`${file} could not be read: ${reason(error)}`);
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`${file} is not JSON. It must be a list of { "id", "reason" }.`);
  }
  const parsed = SeenEarlySchema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue && issue.path.length > 0 ? ` at ${issue.path.join('.')}` : '';
    throw new Error(`${file} is not a list of { "id", "reason" }: ${issue?.message ?? 'it does not fit'}${where}.`);
  }
  return parsed.data;
}
