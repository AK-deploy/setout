/**
 * Make the sample inputs in `examples/`: the demo block's column layout drawing, and the
 * virtual site seen from each of its four spots, each view with its QR sheet in it.
 *
 *   npx tsx eval/examples.ts [--url http://localhost:8080]
 *
 * Needs a running server with the web app built. The views are drawn by the app in a browser,
 * so they are exactly what "Save this view as a photo" gives.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { DEMO_SPEC } from '../shared/demo.js';
import { drawingSvg } from '../shared/drawing.js';

const at = process.argv.indexOf('--url');
const url = at >= 0 ? (process.argv[at + 1] ?? '') : 'http://localhost:8080';
const out = path.resolve('examples');
await mkdir(path.join(out, 'photos'), { recursive: true });

const sheet = await sharp(Buffer.from(drawingSvg(DEMO_SPEC, { title: 'Shanti Residency · Block A', place: 'Baner, Pune' })), { density: 144 }).png().toBuffer();
await writeFile(path.join(out, 'column-layout-shanti-a.png'), sheet);
console.log('examples/column-layout-shanti-a.png');

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
await page.goto(`${url}/site`);
await page.locator('.viewport-canvas canvas').waitFor();
for (const spot of ['P1', 'P2', 'P3', 'P4']) {
  await page.getByRole('button', { name: new RegExp(`^${spot} `) }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save this view as a photo' }).click();
  const file = path.join(out, 'photos', `shanti-a-${spot}.jpg`);
  await (await download).saveAs(file);
  console.log(path.relative(process.cwd(), file));
}
await browser.close();
