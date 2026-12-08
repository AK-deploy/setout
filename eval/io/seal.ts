// Sealing half of the cases (measurement.md, section 2, steps 2 and 3): the split by the rule, the manifest, the hash.
// Only the bytes of a sealed file are read, to hash them; nothing is copied anywhere.
import { createHash } from 'node:crypto';
import { access, mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { SEAL_RULE, halfOf, planNotes, setOf, type SetId } from '../core/case.js';
import { SealFileSchema, type SealFile } from '../core/seal.js';
import { CASES_DIR, missingPictures, readCases, strayFiles } from './cases.js';

export const MANIFEST = 'eval/sealed-manifest.sha256';
export const SEAL_FILE = 'eval/seal.json';

/** A case id followed by `.` or `-`: the files the split moves. */
const CASE_FILE_NAME = /^((?:S1-P[1-4]|S[23]-\d{3}))[.-]/;

export function sha256(bytes: Buffer | string): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function codeOf(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null ? (error as { code?: string }).code : undefined;
}

function reason(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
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

/** The names in a folder; a folder that is not there is an empty list, any other failure throws. */
async function namesIn(dir: string): Promise<string[]> {
  try {
    return await readdir(dir);
  } catch (error) {
    if (codeOf(error) === 'ENOENT') return [];
    throw new Error(`The folder ${dir} could not be read: ${reason(error)}`);
  }
}

/** The names in eval/sealed that start with S, in byte order. */
async function sealedNames(root: string): Promise<string[]> {
  return (await namesIn(join(root, CASES_DIR.sealed))).filter((name) => name.startsWith('S')).sort();
}

/** The text `shasum -a 256 eval/sealed/S* | LC_ALL=C sort -k2` writes: the hash, two spaces, the path, a newline after every line. */
export async function manifestText(root: string): Promise<string> {
  const names = await sealedNames(root);
  let text = '';
  for (const name of names) {
    const bytes = await readFile(join(root, CASES_DIR.sealed, name));
    text += `${sha256(bytes)}  ${CASES_DIR.sealed}/${name}\n`;
  }
  return text;
}

export async function splitPlan(
  root: string,
): Promise<{ sealed: string[]; open: string[]; problems: string[]; notes: string[] }> {
  const all = join(root, CASES_DIR.all);
  const { cases, problems } = await readCases(all);
  const sealed: string[] = [];
  const open: string[] = [];
  for (const c of cases) (halfOf(c.id) === 'sealed' ? sealed : open).push(c.id);

  if (await exists(all)) {
    if (cases.length === 0 && problems.length === 0) problems.push(`The folder ${all} holds no case file.`);
    const placement = cases.filter((c) => c.set !== 'S1');
    for (const path of await missingPictures(all, placement, 'still')) problems.push(`The picture ${path} is missing.`);
    for (const path of await missingPictures(all, cases.filter((c) => c.set === 'S3'), 'plate')) {
      problems.push(`The plate close-up ${path} is missing.`);
    }
    for (const name of await strayFiles(all)) {
      problems.push(`${all}/${name} is not a case file: a case file is a case id followed by "." or "-". Remove it or rename it.`);
    }
  }

  if (await exists(join(root, MANIFEST))) problems.push(`Already sealed: ${join(root, MANIFEST)} exists.`);
  for (const dir of [CASES_DIR.sealed, CASES_DIR.open]) {
    const held = (await namesIn(join(root, dir))).filter((name) => name.startsWith('S')).sort();
    if (held.length > 0) problems.push(`Already sealed: ${join(root, dir)} holds ${held.length} file(s) starting with S, such as ${held[0]}.`);
  }

  return { sealed, open, problems, notes: planNotes(cases) };
}

function countsOf(ids: readonly string[]): Record<SetId, number> {
  const counts: Record<SetId, number> = { S1: 0, S2: 0, S3: 0 };
  for (const id of ids) counts[setOf(id)] += 1;
  return counts;
}

export async function seal(root: string, now: Date): Promise<{ seal: SealFile; moved: number }> {
  const plan = await splitPlan(root);
  if (plan.problems.length > 0) throw new Error(`The cases were not sealed:\n${plan.problems.join('\n')}`);

  const all = join(root, CASES_DIR.all);
  const sealedDir = join(root, CASES_DIR.sealed);
  const openDir = join(root, CASES_DIR.open);
  await mkdir(sealedDir, { recursive: true });
  await mkdir(openDir, { recursive: true });

  let moved = 0;
  for (const name of (await readdir(all)).sort()) {
    const match = CASE_FILE_NAME.exec(name);
    if (match === null) continue;
    const to = halfOf(match[1]!) === 'sealed' ? sealedDir : openDir;
    await rename(join(all, name), join(to, name));
    moved += 1;
  }

  const manifest = await manifestText(root);
  await writeFile(join(root, MANIFEST), manifest);
  const file: SealFile = {
    rule: SEAL_RULE,
    sealedAt: now.toISOString(),
    manifestSha256: sha256(manifest),
    sealed: countsOf(plan.sealed),
    open: countsOf(plan.open),
  };
  await writeFile(join(root, SEAL_FILE), `${JSON.stringify(SealFileSchema.parse(file), null, 2)}\n`);
  return { seal: file, moved };
}

const MANIFEST_LINE = /^([0-9a-f]{64})  (.+)$/;

/** Proves the sealed half is the one that was hashed. Each problem is one sentence with the path. */
export async function verifySealed(root: string): Promise<{ ok: boolean; problems: string[] }> {
  const problems: string[] = [];
  const listed = new Set<string>();
  let manifest: string | undefined;
  try {
    manifest = await readFile(join(root, MANIFEST), 'utf8');
  } catch (error) {
    problems.push(
      codeOf(error) === 'ENOENT' ? `${MANIFEST} is missing.` : `${MANIFEST} could not be read: ${reason(error)}`,
    );
  }

  if (manifest !== undefined) {
    for (const line of manifest.split('\n')) {
      if (line === '') continue;
      const match = MANIFEST_LINE.exec(line);
      if (match === null) {
        problems.push(`${MANIFEST} has a line that is not a hash, two spaces and a path: "${line}".`);
        continue;
      }
      const [, hash, path] = match as unknown as [string, string, string];
      listed.add(path);
      let bytes: Buffer;
      try {
        bytes = await readFile(join(root, path));
      } catch (error) {
        problems.push(
          codeOf(error) === 'ENOENT' ? `${path} is missing.` : `${path} could not be read: ${reason(error)}`,
        );
        continue;
      }
      if (sha256(bytes) !== hash) problems.push(`${path} has changed: its hash is not the one in ${MANIFEST}.`);
    }
    for (const name of await sealedNames(root)) {
      const path = `${CASES_DIR.sealed}/${name}`;
      if (!listed.has(path)) problems.push(`${path} is in the sealed folder but not in ${MANIFEST}.`);
    }
  }

  let text: string | undefined;
  try {
    text = await readFile(join(root, SEAL_FILE), 'utf8');
  } catch (error) {
    problems.push(
      codeOf(error) === 'ENOENT' ? `${SEAL_FILE} is missing.` : `${SEAL_FILE} could not be read: ${reason(error)}`,
    );
  }
  if (text !== undefined) {
    let parsed: ReturnType<typeof SealFileSchema.safeParse> | undefined;
    try {
      parsed = SealFileSchema.safeParse(JSON.parse(text));
    } catch {
      problems.push(`${SEAL_FILE} is not JSON.`);
    }
    if (parsed !== undefined && !parsed.success) {
      problems.push(`${SEAL_FILE} is not a seal file: ${parsed.error.issues[0]?.message ?? 'it does not fit'}.`);
    } else if (parsed?.success && manifest !== undefined && parsed.data.manifestSha256 !== sha256(manifest)) {
      problems.push(`The hash differs: ${SEAL_FILE} holds ${parsed.data.manifestSha256}, ${MANIFEST} hashes to ${sha256(manifest)}.`);
    }
  }
  return { ok: problems.length === 0, problems };
}

