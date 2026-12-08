// Result files: written whole, so that a crash cannot leave half a file (measurement.md, section 3).
import { mkdir, open, readFile, readdir, rename } from 'node:fs/promises';
import { dirname } from 'node:path';
import { CASE_ID } from '../core/case.js';
import { ResultFileSchema, resultFileName, type ResultFile } from '../core/result.js';

export const RESULTS_DIR = 'eval/results';

export class ResultError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ResultError';
  }
}

function codeOf(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null ? (error as { code?: string }).code : undefined;
}

function reason(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Undefined only when the file does not exist. A file that cannot be read or does not parse throws ResultError. */
export async function loadResult(path: string): Promise<ResultFile | undefined> {
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch (error) {
    if (codeOf(error) === 'ENOENT') return undefined;
    throw new ResultError(`${path} could not be read: ${reason(error)}`);
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    throw new ResultError(`${path} is not JSON: ${reason(error)}`);
  }
  const parsed = ResultFileSchema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue && issue.path.length > 0 ? ` at ${issue.path.join('.')}` : '';
    throw new ResultError(`${path} is not a result file: ${issue?.message ?? 'it does not fit'}${where}.`);
  }
  return parsed.data;
}

/** Write to `<path>.tmp` beside the file, flush it, then rename it over the file. */
async function writeWhole(path: string, text: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const tmp = `${path}.tmp`;
  const handle = await open(tmp, 'w');
  try {
    await handle.writeFile(text, 'utf8');
    await handle.sync();
  } finally {
    await handle.close();
  }
  await rename(tmp, path);
}

function nameOf(file: ResultFile): string {
  return resultFileName(file.build.id, file.set, file.half, file.label);
}

/** Returns the path written. */
export async function saveResult(dir: string, file: ResultFile): Promise<string> {
  const path = `${dir}/${nameOf(file)}`;
  await writeWhole(path, `${JSON.stringify(file, null, 1)}\n`);
  return path;
}

/** The build's whole answer for one case, kept beside the result file: `<dir>/raw/<name without .json>/<id>.json`. */
export async function saveRaw(dir: string, file: ResultFile, id: string, raw: unknown): Promise<void> {
  if (!CASE_ID.test(id)) throw new ResultError(`"${id}" is not a case id.`);
  const folder = nameOf(file).replace(/\.json$/, '');
  const text = JSON.stringify(raw, null, 1);
  if (text === undefined) throw new ResultError(`The answer for ${id} cannot be written as JSON.`);
  await writeWhole(`${dir}/raw/${folder}/${id}.json`, `${text}\n`);
}

/** Every `*.json` directly in `dir`, by name. A folder that cannot be read throws. */
export async function loadAllResults(dir: string = RESULTS_DIR): Promise<ResultFile[]> {
  let names: string[];
  try {
    names = await readdir(dir);
  } catch (error) {
    if (codeOf(error) === 'ENOENT') throw new ResultError(`There is no folder ${dir}.`);
    throw new ResultError(`The folder ${dir} could not be read: ${reason(error)}`);
  }
  const files: ResultFile[] = [];
  for (const name of names.filter((n) => n.endsWith('.json')).sort()) {
    const file = await loadResult(`${dir}/${name}`);
    if (file === undefined) throw new ResultError(`${dir}/${name} went away while it was being read.`);
    files.push(file);
  }
  return files;
}
