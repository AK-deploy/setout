/**
 * Take the screenshots the deck uses, from a running server.
 *
 *   npx tsx deck/shots.ts [--url http://localhost:8080]
 *
 * Run it against a server with a model connected, so the check on the virtual site is a real one.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import type { CheckMeta } from '../shared/api.js';
import { DEMO_DEFECTS } from '../shared/demo.js';
import { readPicture, strip } from '../server/images.js';
import { cropRegion } from '../server/verify.js';

const at = process.argv.indexOf('--url');
const url = at >= 0 ? (process.argv[at + 1] ?? '') : 'http://localhost:8080';
const out = path.resolve('deck/img');
await mkdir(out, { recursive: true });

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });

// 1. The virtual site before a check.
await page.goto(`${url}/site`);
await page.locator('.viewport-canvas canvas').waitFor();
await page.waitForTimeout(800);
await page.locator('.viewport').screenshot({ path: path.join(out, 'site.png') });

// 2. A check, and what came back.
const answered = page.waitForResponse((r) => r.url().endsWith('/api/checks') && r.request().method() === 'POST', { timeout: 150_000 });
await page.getByRole('button', { name: 'Check as-built' }).click();
const run = await (await answered).json();
await page.getByRole('heading', { name: 'Findings to review' }).waitFor({ timeout: 30_000 });
await page.waitForTimeout(600);
await page.screenshot({ path: path.join(out, 'check.png') });
// One finding to show: a planted defect the check caught, never a false alarm.
const plantedIds = new Set(DEMO_DEFECTS.map((d) => d.elementId));
const caught = (run.findings as { n: number; elementId: string; status: string }[]).find((f) => plantedIds.has(f.elementId) && ['missing', 'shifted', 'different'].includes(f.status));
if (caught) {
  const card = page.locator('.finding').filter({ has: page.locator('.mark', { hasText: new RegExp(`^${caught.n}$`) }) }).first();
  await card.scrollIntoViewIfNeeded();
  await card.screenshot({ path: path.join(out, 'finding.png') });
} else console.log('The check caught no planted defect, so finding.png was not updated.');

// 3. One element's strip, as the model is sent it: the first planted defect in the check.
const session = await page.evaluate(() => localStorage.getItem('pramaan.session') ?? '');
const fetchImage = async (name: string) => Buffer.from(await (await fetch(`${url}/api/checks/${run.id}/image/${name}`, { headers: { 'x-session': session } })).arrayBuffer());
const photo = await readPicture(await fetchImage('photo'), 'site photo');
const design = await readPicture(await fetchImage('design'), 'design picture');
const planted = new Set(DEMO_DEFECTS.map((d) => d.elementId));
const marks = (run.marks as CheckMeta['marks']).filter((m) => planted.has(m.elementId));
for (const id of ['GRD-S1-C1-C2', 'COL-S2-B3', 'SLB-S1-B2']) {
  const mark = marks.find((m) => m.elementId === id);
  if (mark) await writeFile(path.join(out, `strip-${id}.jpg`), await strip(photo, design, cropRegion(mark.box, 'close'), mark.hull));
}

// 4. The drawing reader.
await page.goto(`${url}/new`);
await page.locator('input[type=file]').setInputFiles(path.resolve('examples/column-layout-shanti-a.png'));
try {
  await page.getByText('Read by').waitFor({ timeout: 90_000 });
  await page.locator('.reader').screenshot({ path: path.join(out, 'reader.png') });
} catch {
  console.log('The drawing reader did not answer (no model connected?). reader.png was not updated.');
}
await writeFile(path.join(out, 'drawing.png'), await sharp(path.resolve('examples/column-layout-shanti-a.png')).resize({ width: 1600 }).png().toBuffer());

// 5. The model, the sheets and a phone-sized live page.
await page.goto(`${url}/model/shanti-a`);
await page.locator('.model-view canvas').waitFor();
await page.waitForTimeout(800);
await page.locator('.viewport').screenshot({ path: path.join(out, 'model.png') });
await page.goto(`${url}/sheets/shanti-a`);
await page.locator('.sheet').first().screenshot({ path: path.join(out, 'sheet.png') });

await browser.close();
console.log('Wrote the deck screenshots to deck/img');
