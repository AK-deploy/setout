// Which commit a build is, and what has changed since (measurement.md, section 2). `execFile` only: no shell string.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { BuildId } from '../core/builds.js';
import type { BuildStamp } from '../core/result.js';

const run = promisify(execFile);

export class GitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GitError';
  }
}

async function git(args: string[], cwd?: string): Promise<string> {
  try {
    const { stdout } = await run('git', args, { cwd, maxBuffer: 64 * 1024 * 1024 });
    return stdout;
  } catch (error) {
    const e = error as { code?: number | string; stderr?: string; message?: string };
    const why = (e.stderr ?? '').trim() || e.message || String(error);
    throw Object.assign(new GitError(`git ${args.join(' ')} failed: ${why}`), { exitCode: e.code });
  }
}

function checkedRef(ref: string): void {
  if (ref === '' || ref.startsWith('-')) throw new GitError(`"${ref}" is not a name git can look up.`);
}

async function committedAtOf(commit: string, cwd?: string): Promise<string> {
  return (await git(['show', '-s', '--format=%cI', commit], cwd)).trim();
}

/** The commit a ref names and its date; undefined when the ref does not exist. */
export async function commitOf(ref: string, cwd?: string): Promise<{ commit: string; committedAt: string } | undefined> {
  checkedRef(ref);
  let out: string;
  try {
    out = await git(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], cwd);
  } catch (error) {
    // With --quiet, git exits 1 and prints nothing when the ref does not exist; any other failure (no repository, say) is an error.
    if ((error as { exitCode?: unknown }).exitCode === 1) return undefined;
    throw error;
  }
  const commit = out.trim();
  return { commit, committedAt: await committedAtOf(commit, cwd) };
}

export async function headState(cwd?: string): Promise<{ commit: string; committedAt: string; dirty: boolean }> {
  const commit = (await git(['rev-parse', 'HEAD'], cwd)).trim();
  const committedAt = await committedAtOf(commit, cwd);
  const dirty = (await git(['status', '--porcelain'], cwd)).trim() !== '';
  return { commit, committedAt, dirty };
}

/**
 * What may still change once the final build is tagged: the results, the two notes, and the browser tests,
 * which are written after the product is finished and are no part of the product, the runner or the scorer.
 */
export const FREE_AFTER_FINAL = ['eval/results/', 'eval/GATE.md', 'eval/seen-early.json', 'e2e/', 'playwright.config.ts'] as const;

function isFree(path: string): boolean {
  return FREE_AFTER_FINAL.some((entry) => (entry.endsWith('/') ? path.startsWith(entry) : path === entry));
}

/** The paths that differ between the working folder and `ref`, committed or not, new files included, without the free ones. */
export async function differsFrom(ref: string, cwd?: string): Promise<string[]> {
  checkedRef(ref);
  const changed = await git(['diff', '--name-only', '-z', ref, '--'], cwd);
  const untracked = await git(['ls-files', '--others', '--exclude-standard', '-z'], cwd);
  const paths = [...changed.split('\0'), ...untracked.split('\0')].filter((p) => p !== '');
  return [...new Set(paths)].filter((p) => !isFree(p)).sort();
}

/** 'working' is the head with its dirty flag; a tag is its commit, clean. A tag that does not exist throws. */
export async function buildStamp(build: BuildId | 'working', cwd?: string): Promise<BuildStamp> {
  if (build === 'working') {
    const head = await headState(cwd);
    return { id: 'working', ...head };
  }
  const found = await commitOf(build, cwd);
  if (found === undefined) {
    throw new GitError(`There is no tag "${build}" in this repository. Fetch it or make it before a run is filed under it.`);
  }
  return { id: build, ...found, dirty: false };
}
