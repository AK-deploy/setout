// The command of measurement.md, section 3: asks one build one set, writes the result file, prints the counts.
//   npx tsx eval/run.ts --build round1|r2-start|final|working --set S1|S2|S3 [--part place|plates]
//     [--half open|sealed] --url <address> [--case <id>]... [--limit <n>] [--label <word>]
// Exit 0 when the set was asked to its end, 2 when the run was refused (nothing written), 3 when it stopped and
// can be resumed by giving the same command again.
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { asker } from './ask/index.js';
import { BUILD_IDS, type BuildId } from './core/builds.js';
import { SET_IDS, type Half, type SetId } from './core/case.js';
import { notRun } from './core/tally.js';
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

function readOptions(argv: string[]): RunOptions {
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

async function main(): Promise<number> {
  const options = readOptions(process.argv.slice(2));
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
