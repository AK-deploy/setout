/**
 * Render the deck to PDF, one 1920 × 1080 page per slide.
 *
 *   npx tsx deck/render.ts [out.pdf]
 */
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';

const out = path.resolve(process.argv[2] ?? 'deck/pramaan-deck.pdf');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto(pathToFileURL(path.resolve('deck/index.html')).href);
await page.evaluate(() => document.fonts.ready);
const slides = await page.locator('section.slide').count();
await page.pdf({ path: out, width: '1920px', height: '1080px', printBackground: true, pageRanges: `1-${slides}` });
await browser.close();
console.log(`${slides} slides → ${path.relative(process.cwd(), out)}`);
