import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { CHECK_BUTTON, type Lang, openFirstCheck, PROOF_DIR } from './helpers';

/**
 * K34 and docs/DESIGN.md section 9: the screenshot set a person looks at to judge the interface, written for review and
 * not committed. At 360 x 740 and 1366 x 900, in English and Hindi: the start page, the virtual site with findings, a
 * check with its handoff, the new-project reader table, the printable sheets (as a screen and as a print PDF). Axe runs
 * on every one of them. The live view is in live.e2e.ts, which has the camera.
 */

const SIZES = [
  { width: 360, height: 740, phone: true },
  { width: 1366, height: 900, phone: false },
] as const;

/**
 * What the drawing reader would return. Reading a drawing needs an AI model and the offline stand-in has none, so the
 * reader answers 503 here; the table is shown from this fixed answer instead, which is the shape of /api/drawings/read.
 */
const READING = {
  reading: {
    title: 'Shanti Residency · Block A',
    units: 'mm',
    fields: [
      { key: 'baysX', label: 'Bay widths along the numbered grid', value: '3600, 3600, 3600', readAs: '3600 3600 3600', trust: 'checked' },
      { key: 'baysZ', label: 'Bay widths along the lettered grid', value: '3000, 3000', readAs: '3000 3000', trust: 'checked' },
      { key: 'storeys', label: 'Number of storeys', value: '4', readAs: 'G+3', trust: 'read' },
      { key: 'storeyHeight', label: 'Floor to floor height', value: '3000', readAs: '3000', trust: 'read' },
      { key: 'plinth', label: 'Plinth height', value: '450', readAs: '+450', trust: 'read' },
      { key: 'concreteGrade', label: 'Concrete grade', value: 'M25', readAs: 'M25', trust: 'unsure', note: 'Printed small and close to the edge of the sheet.' },
    ],
    missing: ['beamDepth', 'slab'],
    notes: ['The bays add up to the overall dimension on both grids.'],
    needsReview: true,
  },
  model: 'fixture',
  seconds: 1.2,
  costInr: 0,
};

async function axeClean(page: Page, what: string) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const summary = results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length}) e.g. ${v.nodes[0]?.target.join(' ')}`);
  expect(summary, `axe on ${what}`).toEqual([]);
}

/**
 * The whole page. A page taller than a screenshot may be (Chromium stops near 16,000 px and fails the capture) is
 * written in parts of 6,000 px, `-p1`, `-p2`, in reading order.
 */
const PART = 6000;
async function shoot(page: Page, name: string, lang: Lang, width: number, height: number) {
  await page.waitForLoadState('networkidle');
  // The 3D scenes finish a frame after the network is quiet.
  await page.waitForTimeout(600);
  const total = await page.evaluate(() => Math.ceil(document.documentElement.scrollHeight));
  const base = path.join(PROOF_DIR, `${name}-${lang}-${width}x${height}`);
  if (total <= PART + 1000) {
    await page.screenshot({ path: `${base}.png`, fullPage: true });
    return;
  }
  for (let y = 0, n = 1; y < total; y += PART, n++) {
    await page.screenshot({ path: `${base}-p${n}.png`, fullPage: true, clip: { x: 0, y, width, height: Math.min(PART, total - y) } });
  }
}

for (const size of SIZES) {
  for (const lang of ['en', 'hi'] as const) {
    test(`proof screenshots at ${size.width} x ${size.height} in ${lang === 'en' ? 'English' : 'Hindi'}, each clean under axe`, async ({ page }) => {
      test.setTimeout(240_000);
      await mkdir(PROOF_DIR, { recursive: true });
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.addInitScript((l) => {
        if (!localStorage.getItem('pramaan.lang')) localStorage.setItem('pramaan.lang', JSON.stringify(l));
      }, lang);
      const at = (what: string) => `${what} (${lang}, ${size.width})`;

      // The start page.
      await page.goto('/');
      await page.waitForLoadState('networkidle');
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await shoot(page, 'home', lang, size.width, size.height);
      await axeClean(page, at('home'));

      // The virtual site with findings: a check is run and the page is looked at when the result is in.
      await page.goto('/site');
      await page.waitForLoadState('networkidle');
      await page.getByRole('button', { name: CHECK_BUTTON[lang] }).click();
      await expect(page.locator('.finding').first()).toBeVisible({ timeout: 45_000 });
      await shoot(page, 'site-findings', lang, size.width, size.height);
      await axeClean(page, at('site with findings'));

      // The check, with the handoff block, in the Checks list.
      await openFirstCheck(page);
      await expect(page.locator('.handoff-block')).toBeVisible();
      await shoot(page, 'check-handoff', lang, size.width, size.height);
      await axeClean(page, at('check with a handoff'));

      // The new-project reader table.
      await page.route('**/api/drawings/read', (route) => route.fulfill({ status: 200, json: READING }));
      await page.goto('/new');
      await page.waitForLoadState('networkidle');
      await page.locator('input[type=file]').first().setInputFiles('examples/column-layout-shanti-a.png');
      await expect(page.locator('table').first()).toBeVisible({ timeout: 15_000 });
      await shoot(page, 'new-reader-table', lang, size.width, size.height);
      await axeClean(page, at('new project reader table'));
      await page.unroute('**/api/drawings/read');

      // The printable sheets: as the screen shows them, and as the printer gets them.
      await page.goto('/sheets/shanti-a');
      await page.waitForLoadState('networkidle');
      await expect(page.locator('.sheet').first()).toBeVisible();
      await shoot(page, 'sheets', lang, size.width, size.height);
      await axeClean(page, at('sheets'));
      if (size.phone === false) {
        await page.emulateMedia({ media: 'print' });
        await page.pdf({ path: path.join(PROOF_DIR, `sheets-print-${lang}.pdf`), format: 'A4', printBackground: true });
        await page.emulateMedia({ media: 'screen' });
      }
    });
  }
}
