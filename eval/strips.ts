/**
 * Write the comparison strips the model is sent for chosen elements of a capture, to look at
 * them yourself: left the site, middle the design with the element outlined, right the site
 * with the same outline.
 *
 *   npx tsx eval/strips.ts <capture-dir> <out-dir> [--view close|wide] [element numbers…]
 *
 * With no numbers, strips are written for the planted defects in the capture.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { CheckMeta } from '../shared/api.js';
import { DEMO_DEFECTS } from '../shared/demo.js';
import { readPicture, strip } from '../server/images.js';
import { type View, cropRegion } from '../server/verify.js';

const args = process.argv.slice(2);
const viewAt = args.indexOf('--view');
const view = (viewAt >= 0 ? args.splice(viewAt, 2)[1] : 'close') as View;
const [dir, out, ...rest] = args;
if (!dir || !out) {
  console.error('Usage: npx tsx eval/strips.ts <capture-dir> <out-dir> [--view close|wide] [element numbers…]');
  process.exit(2);
}
const meta = JSON.parse(await readFile(path.join(dir, 'meta.json'), 'utf8')) as CheckMeta;
const photo = await readPicture(await readFile(path.join(dir, 'photo.jpg')), 'site photo');
const design = await readPicture(await readFile(path.join(dir, 'design.jpg')), 'design picture');
const planted = new Set(DEMO_DEFECTS.map((d) => d.elementId));
const wanted = rest.length ? new Set(rest.map(Number)) : undefined;
await mkdir(out, { recursive: true });
for (const mark of meta.marks) {
  if (wanted ? !wanted.has(mark.n) : !planted.has(mark.elementId)) continue;
  const file = path.join(out, `${String(mark.n).padStart(2, '0')}-${mark.elementId}-${view}.jpg`);
  await writeFile(file, await strip(photo, design, cropRegion(mark.box, view), mark.hull));
  console.log(file);
}
