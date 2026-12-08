/**
 * Turn a check stored by the file store into a capture directory that `eval/replay.ts` can
 * send again.
 *
 *   npx tsx eval/export.ts <data-dir>/runs/<session>/<id>.json <out-dir>
 */
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { CheckMeta, CheckRun } from '../shared/api.js';

const [source, out] = process.argv.slice(2);
if (!source || !out) {
  console.error('Usage: npx tsx eval/export.ts <run.json> <out-dir>');
  process.exit(2);
}
const run = JSON.parse(await readFile(source, 'utf8')) as CheckRun;
await mkdir(out, { recursive: true });
const meta: CheckMeta = { projectId: run.projectId, anchorId: run.anchorId, source: run.source, marks: run.marks, width: run.width, height: run.height };
await writeFile(path.join(out, 'meta.json'), `${JSON.stringify(meta, null, 1)}\n`);
const stem = source.replace(/\.json$/, '');
const names = ['photo', 'design'];
for (const name of names) await copyFile(`${stem}-${name}.jpg`, path.join(out, `${name}.jpg`));
console.log(`Wrote photo.jpg, design.jpg and meta.json (${meta.marks.length} elements) to ${out}`);
