/**
 * Replay a saved capture against a running server and score the answer against the defects
 * planted in the virtual site.
 *
 *   npx tsx eval/replay.ts <capture-dir> [--url http://localhost:8080] [--rounds 3]
 *
 * A capture directory holds `meta.json` (the check details as the browser sent them),
 * `photo.jpg` and `design.jpg`. Make one with `eval/export.ts`.
 *
 * Give a photograph instead of a directory and it goes to the photo route, where the server
 * places the camera from the QR sheet in the picture and draws the design itself:
 *
 *   npx tsx eval/replay.ts examples/photos/shanti-a-P4.jpg [--scope safety] [--url URL] [--rounds N]
 */
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { CheckMeta, CheckRun } from '../shared/api.js';
import { DEMO_DEFECTS } from '../shared/demo.js';
import { isDeviation } from '../shared/findings.js';

const args = process.argv.slice(2);
const dir = args.find((a) => !a.startsWith('--'));
const flag = (name: string, fallback: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? (args[i + 1] ?? fallback) : fallback;
};
if (!dir) {
  console.error('Usage: npx tsx eval/replay.ts <capture-dir> [--url URL] [--rounds N]');
  process.exit(2);
}
const url = flag('url', 'http://localhost:8080');
const rounds = Number(flag('rounds', '1'));

const asPhoto = /\.(jpe?g|png|webp)$/i.test(dir);
const planted = new Map(DEMO_DEFECTS.map((d) => [d.elementId, d]));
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

const totals = { caught: 0, missed: 0, unsure: 0, falseAlarms: 0, seconds: 0, inr: 0, calls: 0, done: 0 };
for (let round = 1; round <= rounds; round++) {
  const form = new FormData();
  form.set('meta', JSON.stringify(meta ?? { projectId: 'shanti-a', scope: flag('scope', 'auto') }));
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
  if (asPhoto) inCheck = run.findings.filter((f) => planted.has(f.elementId)).length;
  const caught: string[] = [];
  const missed: string[] = [];
  const unsure: string[] = [];
  const falseAlarms: string[] = [];
  for (const f of run.findings) {
    const tag = `${f.n} ${f.elementId} ${f.status} ${f.confidence.toFixed(2)}${f.secondLook !== 'none' ? ` [${f.secondLook}]` : ''}`;
    if (planted.has(f.elementId)) {
      if (isDeviation(f.status)) caught.push(tag);
      else if (f.status === 'as_designed') missed.push(tag);
      else unsure.push(tag);
    } else if (isDeviation(f.status)) falseAlarms.push(`${tag} | ${f.note}`);
  }
  const notJudged = run.findings.filter((f) => !planted.has(f.elementId) && (f.status === 'cannot_judge' || f.status === 'not_assessed')).length;
  const seconds = (Date.now() - started) / 1000;
  console.log(`round ${round}: ${run.model}, ${seconds.toFixed(1)} s, ₹${run.costInr.toFixed(2)}, ${run.usage.calls} calls, ${run.usage.inputTokens} in / ${run.usage.outputTokens} out`);
  console.log(`  caught ${caught.length}/${inCheck}, missed ${missed.length}, unsure ${unsure.length}, false alarms ${falseAlarms.length}, sound elements not judged ${notJudged}`);
  for (const line of caught) console.log(`    caught  ${line}`);
  for (const line of missed) console.log(`    MISSED  ${line}`);
  for (const line of unsure) console.log(`    unsure  ${line}`);
  for (const line of falseAlarms) console.log(`    FALSE   ${line}`);
  for (const w of run.warnings) console.log(`    note    ${w}`);
  totals.caught += caught.length;
  totals.missed += missed.length;
  totals.unsure += unsure.length;
  totals.falseAlarms += falseAlarms.length;
  totals.seconds += seconds;
  totals.inr += run.costInr;
  totals.calls += run.usage.calls;
  totals.done++;
}
if (totals.done > 1) {
  const n = totals.done;
  console.log(`\nmean of ${n}: caught ${(totals.caught / n).toFixed(1)}/${inCheck}, missed ${(totals.missed / n).toFixed(1)}, unsure ${(totals.unsure / n).toFixed(1)}, false alarms ${(totals.falseAlarms / n).toFixed(1)}, ${(totals.seconds / n).toFixed(1)} s, ₹${(totals.inr / n).toFixed(2)}, ${(totals.calls / n).toFixed(0)} calls`);
}
