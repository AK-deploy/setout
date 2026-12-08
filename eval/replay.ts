/**
 * Replay a saved capture against a running server and score the answer against the defects
 * planted in the virtual site. The scoring is the runner's: `scoreStructureView` of eval/core/structure.ts.
 *
 *   npx tsx eval/replay.ts <capture-dir> --url http://127.0.0.1:8912 [--rounds 3]
 *
 * A capture directory holds `meta.json` (the check details as the browser sent them),
 * `photo.jpg` and `design.jpg`. Make one with `eval/export.ts`.
 *
 * Give a photograph instead of a directory and it goes to the photo route, where the server
 * places the camera from the QR sheet in the picture and draws the design itself:
 *
 *   npx tsx eval/replay.ts examples/photos/shanti-a-P4.jpg --url http://127.0.0.1:8912 [--scope safety] [--rounds N]
 *
 * `--url` is required: there is no default address.
 */
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import type { CheckMeta, CheckRun } from '../shared/api.js';
import { DEMO_DEFECTS } from '../shared/demo.js';
import { scoreStructureView, type DefectCount } from './core/structure.js';

const USAGE = 'Usage: npx tsx eval/replay.ts <capture-dir or photograph> --url <address> [--rounds N] [--scope <scope>]';

function refuse(message: string): never {
  console.error(`${message}\n${USAGE}`);
  process.exit(2);
}

let parsed;
try {
  parsed = parseArgs({
    args: process.argv.slice(2),
    allowPositionals: true,
    strict: true,
    options: { url: { type: 'string' }, rounds: { type: 'string' }, scope: { type: 'string' } },
  });
} catch (error) {
  refuse(error instanceof Error ? error.message : String(error));
}
const dir = parsed.positionals[0];
if (!dir) refuse('A capture directory or a photograph is required.');
if (parsed.positionals.length > 1) refuse(`${parsed.positionals[1]} is not an option.`);
const url = parsed.values.url;
if (url === undefined || url === '') refuse('--url is required. There is no default: give the address of the server to ask.');
const rounds = Number(parsed.values.rounds ?? '1');
if (!Number.isInteger(rounds) || rounds < 1) refuse(`--rounds is a whole number of 1 or more, not ${parsed.values.rounds}.`);
const scope = parsed.values.scope ?? 'auto';

const asPhoto = /\.(jpe?g|png|webp)$/i.test(dir);
const planted = new Set(DEMO_DEFECTS.map((d) => d.elementId));
const files = new Map<string, Buffer>();
let meta: CheckMeta | undefined;
let inCheck = 0;
if (asPhoto) {
  files.set('photo', await readFile(dir));
  console.log(`${dir}: sent as a photograph; the server finds the code and draws the design\n`);
} else {
  meta = JSON.parse(await readFile(path.join(dir, 'meta.json'), 'utf8')) as CheckMeta;
  for (const name of ['photo', 'design']) files.set(name, await readFile(path.join(dir, `${name}.jpg`)));
  inCheck = meta.marks.filter((m) => planted.has(m.elementId)).length;
  console.log(`${dir}: ${meta.marks.length} elements, ${inCheck} planted defects among them\n`);
}

// The names of the five counts, as the runner's lines say them.
const COUNT_NAMES: Record<DefectCount, string> = {
  caught: 'caught',
  handed: 'handed to a person',
  passed_wrongly: 'passed wrongly',
  not_checked: 'not checked',
  not_assessed: 'not assessed',
};
const COUNTS = Object.keys(COUNT_NAMES) as DefectCount[];

const totals = { counts: { caught: 0, handed: 0, passed_wrongly: 0, not_checked: 0, not_assessed: 0 } as Record<DefectCount, number>, falseAlarms: 0, seconds: 0, inr: 0, calls: 0, done: 0 };

function countsLine(counts: Record<DefectCount, number>, falseAlarms: number, of: number, digits: number): string {
  const n = (value: number) => value.toFixed(digits);
  return [
    `caught ${n(counts.caught)}/${of}`,
    `handed to a person ${n(counts.handed)}`,
    `passed wrongly ${n(counts.passed_wrongly)}`,
    `not checked ${n(counts.not_checked)}`,
    `not assessed ${n(counts.not_assessed)}`,
    `false alarms ${n(falseAlarms)}`,
  ].join(', ');
}

for (let round = 1; round <= rounds; round++) {
  const form = new FormData();
  form.set('meta', JSON.stringify(meta ?? { projectId: 'shanti-a', scope }));
  for (const [name, bytes] of files) form.set(name, new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' }), `${name}.jpg`);
  const started = Date.now();
  // A fresh session each round, so rounds do not see each other's data.
  const res = await fetch(`${url}/api/${asPhoto ? 'photo-checks' : 'checks'}`, { method: 'POST', body: form, headers: { 'x-session': randomUUID() } });
  if (!res.ok) {
    console.log(`round ${round}: HTTP ${res.status} ${await res.text()}`);
    continue;
  }
  const body = (await res.json()) as CheckRun | { run: CheckRun };
  const run = 'run' in body ? body.run : body;
  const score = scoreStructureView(run.findings, DEMO_DEFECTS);
  if (asPhoto) inCheck = score.planted.length;
  const seconds = (Date.now() - started) / 1000;
  const counts = Object.fromEntries(COUNTS.map((c) => [c, score.planted.filter((p) => p.count === c).length])) as Record<DefectCount, number>;
  console.log(`round ${round}: ${run.model}, ${seconds.toFixed(1)} s, ₹${run.costInr.toFixed(2)}, ${run.usage.calls} calls, ${run.usage.inputTokens} in / ${run.usage.outputTokens} out`);
  console.log(`  ${countsLine(counts, score.falseAlarms.length, inCheck, 0)}`);
  for (const count of COUNTS) {
    for (const p of score.planted.filter((x) => x.count === count)) {
      console.log(`    ${COUNT_NAMES[count].padEnd(18)}  ${p.n} ${p.elementId} ${p.status} ${p.confidence.toFixed(2)}${p.secondLook !== 'none' ? ` [${p.secondLook}]` : ''}`);
    }
  }
  for (const a of score.falseAlarms) {
    const note = run.findings.find((f) => f.n === a.n)?.note;
    console.log(`    FALSE               ${a.n} ${a.elementId} ${a.status} ${a.confidence.toFixed(2)}${note ? ` | ${note}` : ''}`);
  }
  for (const w of run.warnings) console.log(`    note    ${w}`);
  for (const c of COUNTS) totals.counts[c] += counts[c];
  totals.falseAlarms += score.falseAlarms.length;
  totals.seconds += seconds;
  totals.inr += run.costInr;
  totals.calls += run.usage.calls;
  totals.done++;
}
if (totals.done > 1) {
  const n = totals.done;
  const mean = Object.fromEntries(COUNTS.map((c) => [c, totals.counts[c] / n])) as Record<DefectCount, number>;
  console.log(`\nmean of ${n}: ${countsLine(mean, totals.falseAlarms / n, inCheck, 1)}, ${(totals.seconds / n).toFixed(1)} s, ₹${(totals.inr / n).toFixed(2)}, ${(totals.calls / n).toFixed(0)} calls`);
}
