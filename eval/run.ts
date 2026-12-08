// The command of measurement.md, section 3: asks one build one set, writes the result file, prints the counts.
//   npx tsx eval/run.ts --build round1|r2-start|final|working --set S1|S2|S3 [--part place|plates]
//     [--half open|sealed] --url <address> [--case <id>]... [--limit <n>] [--label <word>]
//   npx tsx eval/run.ts --gate     writes the Friday gate line (measurement.md, section 7) to eval/GATE.md
// Exit 0 when the set was asked to its end, 2 when the run was refused (nothing written), 3 when it stopped and
// can be resumed by giving the same command again.
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { asker } from './ask/index.js';
import { BUILD_IDS, type BuildId } from './core/builds.js';
import { SET_IDS, type Half, type SetId } from './core/case.js';
import { resultFileName } from './core/result.js';
import { notRun } from './core/tally.js';
import { gateLine } from './gate.js';
import { RESULTS_DIR, ResultError, loadResult } from './io/results.js';
import { runSet } from './loop.js';
import { tallyLines } from './print.js';
import { EXIT, RunRefused, type RunOptions } from './runner.js';

const USAGE = [
  'Usage: npx tsx eval/run.ts --build round1|r2-start|final|working --set S1|S2|S3 --url <address> [options]',
  '',
  'Options:',
  '  --build <id>      The build asked: round1, r2-start, final or working. Required.',
  '  --set <id>        S1 (structure), S2 (rendered placement) or S3 (table stills). Required.',
  '  --part <part>     S3 only: place (the default) or plates. Plates cost model calls and are asked for by name.',
  '  --half <half>     open (the default) or sealed. The sealed half opens only after the tag final.',
  '  --url <address>   The server to ask, for example http://127.0.0.1:8912. Required, no default.',
  '  --case <id>       Ask only this case. May be given more than once.',
  '  --limit <n>       Ask at most n cases in this run.',
  '  --label <word>    Open half only: a second model or setting on the same build. Such a file never reaches the table.',
  '  --gate            Alone: write the Friday gate line from eval/results/r2-start.S3.open.json to eval/GATE.md.',
  '  --help            Print this and exit.',
  '',
  'Exit codes: 0 done, 2 refused (nothing written), 3 stopped; give the same command again to go on.',
].join('\n');

function say(line = ''): void {
  process.stdout.write(`${line}\n`);
}

function refuse(lines: string[]): never {
  process.stderr.write(`${lines.join('\n')}\n`);
  process.exit(EXIT.refused);
}

function unusable(problem: string): never {
  refuse([problem, '', USAGE]);
}

function readOptions(argv: string[]): RunOptions | 'gate' {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      strict: true,
      options: {
        build: { type: 'string' },
        set: { type: 'string' },
        part: { type: 'string' },
        half: { type: 'string' },
        url: { type: 'string' },
        case: { type: 'string', multiple: true },
        limit: { type: 'string' },
        label: { type: 'string' },
        gate: { type: 'boolean' },
        help: { type: 'boolean' },
      },
    });
  } catch (error) {
    return unusable(error instanceof Error ? error.message : String(error));
  }
  const v = parsed.values;
  if (v.help) {
    say(USAGE);
    process.exit(EXIT.done);
  }
  if (parsed.positionals.length > 0) unusable(`${parsed.positionals[0]} is not an option.`);
  if (v.gate) {
    if (Object.keys(v).some((name) => name !== 'gate')) unusable('--gate is given alone.');
    return 'gate';
  }

  if (v.build === undefined) unusable('--build is required.');
  if (!([...BUILD_IDS, 'working'] as string[]).includes(v.build)) unusable(`--build is round1, r2-start, final or working, not ${v.build}.`);
  if (v.set === undefined) unusable('--set is required.');
  if (!(SET_IDS as readonly string[]).includes(v.set)) unusable(`--set is S1, S2 or S3, not ${v.set}.`);
  if (v.url === undefined || v.url === '') unusable('--url is required. There is no default: give the address of the build to ask.');

  let part: 'place' | 'plates' = 'place';
  if (v.part !== undefined) {
    if (v.part !== 'place' && v.part !== 'plates') unusable(`--part is place or plates, not ${v.part}.`);
    if (v.set !== 'S3') unusable('--part is for the set S3 only.');
    part = v.part;
  }
  let half: Half = 'open';
  if (v.half !== undefined) {
    if (v.half !== 'open' && v.half !== 'sealed') unusable(`--half is open or sealed, not ${v.half}.`);
    half = v.half;
  }
  let limit: number | undefined;
  if (v.limit !== undefined) {
    limit = Number(v.limit);
    if (!Number.isInteger(limit) || limit < 1) unusable(`--limit is a whole number of 1 or more, not ${v.limit}.`);
  }

  return {
    build: v.build as BuildId | 'working',
    set: v.set as SetId,
    part,
    half,
    url: v.url,
    only: v.case ?? [],
    ...(limit !== undefined ? { limit } : {}),
    ...(v.label !== undefined ? { label: v.label } : {}),
    root: fileURLToPath(new URL('..', import.meta.url)),
  };
}

const GATE_FILE = 'eval/GATE.md';
const GATE_HEADING = '# Friday gate';

function today(now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** Prints the gate line and appends it to eval/GATE.md. The decision is typed by the coder after the owner has spoken. */
async function gate(root: string): Promise<number> {
  const name = resultFileName('r2-start', 'S3', 'open');
  let file;
  try {
    file = await loadResult(join(root, RESULTS_DIR, name));
  } catch (error) {
    if (error instanceof ResultError) return refuse([error.message]);
    throw error;
  }
  if (file === undefined) return refuse(['r2-start has not been run on the open table stills.']);
  if (file.origin !== 'runner') return refuse([`${name} was not written by the runner.`]);
  if (!file.canAsk) {
    return refuse([`r2-start could not be asked on the open table stills: ${file.cannotAskWhy ?? 'no reason was recorded'}`]);
  }
  const left = notRun(file);
  if (left.length > 0) {
    return refuse([`r2-start has not finished the open table stills: ${left.length} of ${file.planned.length} cases not run. Run the same command again to go on, then the gate.`]);
  }

  const result = gateLine(file, today(new Date()));
  say(result.line);
  const path = join(root, GATE_FILE);
  let text: string | undefined;
  try {
    text = await readFile(path, 'utf8');
  } catch (error) {
    if (typeof error !== 'object' || error === null || (error as { code?: string }).code !== 'ENOENT') throw error;
  }
  if (text === undefined) await writeFile(path, `${GATE_HEADING}\n\n${result.line}\n`, 'utf8');
  else await appendFile(path, `${text === '' || text.endsWith('\n') ? '' : '\n'}${result.line}\n`, 'utf8');
  say(`Appended to ${GATE_FILE}. Finish the line with the owner's words after "Decision: ".`);
  if (result.ask !== undefined) {
    say();
    say(result.ask);
  }
  return EXIT.done;
}

async function main(): Promise<number> {
  const options = readOptions(process.argv.slice(2));
  if (options === 'gate') return gate(fileURLToPath(new URL('..', import.meta.url)));
  const server = asker(options.url);
  try {
    const { file, path, stopped } = await runSet(options, { asker: server, now: () => new Date(), log: say });
    say();
    for (const line of tallyLines(file)) say(line);
    say();
    say(`Written: ${path}`);
    if (stopped === 'done') return EXIT.done;

    const session = file.sessions[file.sessions.length - 1];
    const next = session?.stopped?.at !== undefined && file.planned.includes(session.stopped.at) ? session.stopped.at : notRun(file)[0];
    say(`Stopped: ${stopped}`);
    if (session?.stopped !== undefined) say(session.stopped.message);
    say(next === undefined ? 'Run the same command again to go on.' : `Run the same command again to go on from ${next}.`);
    if (stopped === 'too_many') say('Start the build with scripts/serve-build.sh: it lifts the hourly allowance.');
    return EXIT.stopped;
  } catch (error) {
    if (error instanceof RunRefused) refuse(error.reasons);
    throw error;
  } finally {
    await server.close();
  }
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    process.stderr.write(`${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`);
    process.exitCode = 1;
  },
);
