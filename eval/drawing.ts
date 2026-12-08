/**
 * Draw the demo block's column layout plan, send it to a running server's drawing reader, and
 * compare what comes back with the numbers the drawing was made from.
 *
 *   npx tsx eval/drawing.ts [--url http://localhost:8080] [--out sheet.png] [--phone] [--file my-drawing.pdf]
 *
 * With --phone, the sheet is first made small, tilted, soft and heavily compressed, as a phone
 * photo of a print would be. With --file, your own drawing is sent instead and the reading is
 * printed without a comparison.
 */
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { DEMO_SPEC } from '../shared/demo.js';
import { drawingSvg } from '../shared/drawing.js';
import type { DrawingReading } from '../shared/reading.js';

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const url = flag('url') ?? 'http://localhost:8080';
const own = flag('file');

let bytes = own ? await readFile(own) : await sharp(Buffer.from(drawingSvg(DEMO_SPEC, { title: 'Shanti Residency · Block A', place: 'Baner, Pune' })), { density: 96 }).png().toBuffer();
if (!own && args.includes('--phone')) {
  // Roughly what a phone photo of a printed sheet does to it: small, tilted, soft, grey, compressed.
  bytes = await sharp(bytes)
    .resize({ width: 1300 })
    .rotate(2.5, { background: '#b9b4aa' })
    .blur(0.9)
    .modulate({ brightness: 0.86 })
    .linear(0.82, 22)
    .jpeg({ quality: 38 })
    .toBuffer();
}
const out = flag('out');
if (out && !own) await writeFile(out, bytes);

const form = new FormData();
form.set('drawing', new Blob([new Uint8Array(bytes)]), own ?? 'sheet.png');
const res = await fetch(`${url}/api/drawings/read`, { method: 'POST', body: form, headers: { 'x-session': randomUUID() } });
if (!res.ok) {
  console.error(`HTTP ${res.status}: ${await res.text()}`);
  process.exit(1);
}
const { reading, model, seconds, costInr } = (await res.json()) as { reading: DrawingReading; model: string; seconds: number; costInr: number };
console.log(`${model}, ${seconds} s, ₹${costInr}. Title: “${reading.title}”, units: ${reading.units}`);

const mm = (m: number) => String(Math.round(m * 1000));
const truth: Record<string, string> = {
  baysX: DEMO_SPEC.baysX.map(mm).join(', '),
  baysZ: DEMO_SPEC.baysZ.map(mm).join(', '),
  storeys: String(DEMO_SPEC.storeyHeights.length),
  storeyHeight: mm(DEMO_SPEC.storeyHeights[0] ?? 0),
  plinth: mm(DEMO_SPEC.plinth),
  columnX: mm(DEMO_SPEC.column.x),
  columnZ: mm(DEMO_SPEC.column.z),
  beamWidth: mm(DEMO_SPEC.beam.width),
  beamDepth: mm(DEMO_SPEC.beam.depth),
  slab: mm(DEMO_SPEC.slabThickness),
  concreteGrade: DEMO_SPEC.concreteGrade,
  steelGrade: DEMO_SPEC.steelGrade,
  columnBars: DEMO_SPEC.columnBars,
};
let right = 0;
let wrong = 0;
for (const f of reading.fields) {
  const verdict = own ? '' : f.value === truth[f.key] ? 'right' : `WRONG (drawn as ${truth[f.key]})`;
  if (!own) f.value === truth[f.key] ? right++ : wrong++;
  console.log(`  ${f.key.padEnd(14)} ${f.value.padEnd(30)} [${f.trust}] read as “${f.readAs}” ${verdict}${f.note ? ` · ${f.note}` : ''}`);
}
for (const key of reading.missing) console.log(`  ${key.padEnd(14)} not found on the drawing`);
for (const note of reading.notes) console.log(`  note: ${note}`);
if (!own) console.log(`\n${right} of ${Object.keys(truth).length} fields right, ${wrong} wrong, ${reading.missing.length} not found. Needs review: ${reading.needsReview}`);
