// The runner, before the first case is asked (measurement.md, sections 2 and 3): the guards, resuming, a build that
// could not be asked, and the cases. Nothing here sends a case to the build; it talks to the address it is given.
import { access } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import type { Asker } from './ask/asker.js';
import type { BuildId, ResultSet } from './core/builds.js';
import { halfOf, type Case, type Half, type SetId } from './core/case.js';
import type { ResultFile, Session, StopWhy } from './core/result.js';
import { resultFileName } from './core/result.js';
import { CASES_DIR, casesSha256, missingPictures, picturePath, readCases, readSeenEarly } from './io/cases.js';
import { GitError, buildStamp, commitOf, differsFrom, headState } from './io/git.js';
import { RESULTS_DIR, loadResult, saveResult } from './io/results.js';
import { verifySealed } from './io/seal.js';

export interface RunOptions {
  build: BuildId | 'working';
  set: SetId;
  /** Matters for S3 only. */
  part: 'place' | 'plates';
  half: Half;
  url: string;
  /** Case ids; empty for all. */
  only: string[];
  limit?: number;
  label?: string;
  root: string;
}

export interface RunDeps {
  asker: Asker;
  now: () => Date;
  log: (line: string) => void;
}

/** One or more reasons the run does not start. Nothing was written. */
export class RunRefused extends Error {
  constructor(readonly reasons: string[]) {
    super(reasons.join('\n'));
    this.name = 'RunRefused';
  }
}

export const EXIT = { done: 0, refused: 2, stopped: 3 } as const;

const LABEL = /^[a-z0-9-]{1,24}$/;

/** The reasons not to open the sealed half; empty when it may be opened. The only place in the runner that names eval/sealed. */
export async function sealedGuard(options: RunOptions): Promise<string[]> {
  const reasons: string[] = [];
  if (options.build === 'working') reasons.push('A sealed case is run only on a tagged build: round1, r2-start or final.');
  if (options.label !== undefined) reasons.push('A labelled run is for the open half.');
  if ((await commitOf('final', options.root)) === undefined) {
    reasons.push('There is no tag final. The sealed half is opened only after the final build is tagged.');
  } else {
    const paths = await differsFrom('final', options.root);
    if (paths.length > 0) {
      reasons.push(
        `The working folder differs from the tag final in ${paths.join(', ')}. The runner that opens the sealed half is the frozen one: after the tag only eval/results, eval/GATE.md, eval/seen-early.json, e2e/ and playwright.config.ts may change.`,
      );
    }
  }
  reasons.push(...(await verifySealed(options.root)).problems);
  return reasons;
}

export interface Prepared {
  file: ResultFile;
  path: string;
  /** The folder the cases were read from, or would be. */
  dir: string;
  todo: Case[];
  finished?: StopWhy;
}

const MODEL_SCORED: readonly ResultSet[] = ['S1', 'S3-plates'];

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch (error) {
    if (typeof error === 'object' && error !== null && (error as { code?: string }).code === 'ENOENT') return false;
    throw error;
  }
}

/** The pictures the cases still to run need that are not on disk. The structure views lie in the repository, under root. */
async function missingFor(root: string, dir: string, cases: readonly Case[], which: 'still' | 'plate'): Promise<string[]> {
  const missing = await missingPictures(dir, cases.filter((c) => c.set !== 'S1'), which);
  for (const c of cases.filter((x) => x.set === 'S1')) {
    const path = picturePath(dir, c, which);
    const full = isAbsolute(path) ? path : join(root, path);
    if (!(await exists(full))) missing.push(full);
  }
  return missing;
}

function householdFirst(cases: readonly Case[]): Case[] {
  const kind = (c: Case) => (c.set === 'S1' ? undefined : c.plate?.kind);
  return [...cases.filter((c) => kind(c) === 'household'), ...cases.filter((c) => kind(c) === 'printed')];
}

/** Everything that happens before the first case is asked. A refusal throws RunRefused and leaves the disk as it was. */
export async function prepareRun(options: RunOptions, deps: RunDeps): Promise<Prepared> {
  const { root, half, url } = options;
  const plates = options.set === 'S3' && options.part === 'plates';
  const resultSet: ResultSet = plates ? 'S3-plates' : options.set;
  const modelScored = MODEL_SCORED.includes(resultSet);

  // Step 1, before any request.
  if (options.label !== undefined && !LABEL.test(options.label)) {
    throw new RunRefused([`The label "${options.label}" is not a name of 1 to 24 characters from a to z, 0 to 9 and -.`]);
  }
  if (half === 'sealed') {
    const reasons = await sealedGuard(options);
    if (reasons.length > 0) throw new RunRefused(reasons);
  }
  let stamp;
  try {
    stamp = await buildStamp(options.build, root);
  } catch (error) {
    if (error instanceof GitError) throw new RunRefused([error.message]);
    throw error;
  }

  // Step 2, the server and its model.
  const health = await deps.asker.health();
  if ('kind' in health) throw new RunRefused([health.message]);
  // A tagged build is asked only of a server that runs that tag's commit: a sealed half is run cleanly once.
  if (options.build !== 'working') {
    const served = 'commit' in health && typeof health.commit === 'string' ? health.commit : null;
    if (served === null) {
      throw new RunRefused([`The server at ${url} does not say which commit it runs. Start it with scripts/serve-build.sh ${options.build}.`]);
    }
    if (served !== stamp.commit) {
      throw new RunRefused([`The server at ${url} runs ${served.slice(0, 7)}, not ${options.build} (${stamp.commit.slice(0, 7)}).`]);
    }
  }
  if (modelScored && health.mode !== 'live') {
    throw new RunRefused([`No AI model is connected at ${url}. A model-scored set is not run without one.`]);
  }

  // Step 3, resuming.
  const resultsDir = join(root, RESULTS_DIR);
  const path = join(resultsDir, resultFileName(stamp.id, resultSet, half, options.label));
  const found = await loadResult(path);
  if (found !== undefined) {
    if (found.build.commit !== stamp.commit) {
      throw new RunRefused([`This result file was begun on another commit of ${options.build}.`]);
    }
    const last = found.sessions[found.sessions.length - 1];
    if (modelScored && last !== undefined && last.health.model !== health.model) {
      throw new RunRefused([
        `This result file was begun on ${last.health.model}; the server now reports ${health.model}. Every build runs on the same model.`,
      ]);
    }
  }
  const file: ResultFile =
    found ?? {
      format: 1,
      origin: 'runner',
      build: stamp,
      set: resultSet,
      half,
      ...(options.label !== undefined ? { label: options.label } : {}),
      casesSha256: '',
      planned: [],
      excluded: [],
      canAsk: true,
      sessions: [],
      cases: [],
    };
  const startedAt = deps.now().toISOString();
  // The stored session keeps the fields the result file has; the served commit was checked above.
  const kept: Session['health'] = { version: health.version, mode: health.mode, model: health.model, ...(health.provider !== undefined ? { provider: health.provider } : {}) };
  const session: Session = { startedAt, url, runnerCommit: (await headState(root)).commit, health: kept };
  file.sessions.push(session);

  const end = (why: StopWhy, message: string): void => {
    session.endedAt = deps.now().toISOString();
    session.stopped = { why, message, at: session.endedAt };
  };

  // Step 4, can the build be asked this at all.
  if (resultSet !== 'S1') {
    const can = plates ? await deps.asker.canAskPlate() : await deps.asker.canAskPlace();
    if ('kind' in can) {
      end(can.why, can.message);
      const saved = await saveResult(resultsDir, file);
      return { file, path: saved, dir: join(root, half === 'sealed' ? CASES_DIR.sealed : CASES_DIR.open), todo: [], finished: can.why };
    }
    if (!can.can) {
      file.canAsk = false;
      file.cannotAskWhy = can.why;
      end('done', can.why);
      const saved = await saveResult(resultsDir, file);
      return { file, path: saved, dir: join(root, half === 'sealed' ? CASES_DIR.sealed : CASES_DIR.open), todo: [], finished: 'done' };
    }
    file.canAsk = true;
    delete file.cannotAskWhy;
  }

  // Step 5, the cases.
  const shown = half === 'sealed' ? CASES_DIR.sealed : CASES_DIR.open;
  const dir = join(root, shown);
  const read = await readCases(dir, options.set);
  if (read.problems.length > 0) throw new RunRefused(read.problems);
  const wrongHalf = read.cases
    .filter((c) => halfOf(c.id) !== half)
    .map((c) => `${c.id} is ${half === 'open' ? 'a sealed' : 'an open'} id and lies in ${shown}.`);
  if (wrongHalf.length > 0) throw new RunRefused(wrongHalf);

  const planned: Case[] = plates ? householdFirst(read.cases) : read.cases;
  if (planned.length === 0) throw new RunRefused([`There is no ${plates ? 'plate' : resultSet} case to run in ${shown}.`]);
  if (options.only.length > 0) {
    const have = new Set(planned.map((c) => c.id));
    const unknown = options.only.filter((id) => !have.has(id));
    if (unknown.length > 0) {
      throw new RunRefused(unknown.map((id) => `${id} is not among the ${half} ${plates ? 'plate' : resultSet} cases in ${shown}.`));
    }
  }

  // The plan and its hash cover every case of the half in the folder; --case only narrows what is asked now.
  const ids = planned.map((c) => c.id);
  const hash = await casesSha256(dir, ids);
  if (found !== undefined && found.casesSha256 !== '' && found.casesSha256 !== hash) {
    throw new RunRefused(['The case files changed since this run began. Truth is never changed after it is written.']);
  }
  file.casesSha256 = hash;
  file.planned = ids;
  if (half === 'sealed') {
    const early = await readSeenEarly(join(root, 'eval/seen-early.json'));
    file.excluded = early.filter((row) => ids.includes(row.id)).map((row) => ({ id: row.id, reason: row.reason }));
  } else {
    file.excluded = [];
  }

  const done = new Set(file.cases.map((row) => row.id));
  const left = new Set(file.excluded.map((row) => row.id));
  const wanted = options.only.length > 0 ? new Set(options.only) : undefined;
  const todo = planned.filter((c) => (wanted === undefined || wanted.has(c.id)) && !done.has(c.id) && !left.has(c.id));
  const missing = await missingFor(root, dir, todo, plates ? 'plate' : 'still');
  if (missing.length > 0) throw new RunRefused(missing.map((p) => `The picture ${p} is missing.`));

  const saved = await saveResult(resultsDir, file);
  deps.log(`${resultSet} ${half} on ${options.build}: ${todo.length} to ask, ${done.size} already answered, ${file.excluded.length} left out.`);
  return { file, path: saved, dir, todo };
}
