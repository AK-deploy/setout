import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { PROOF_DIR } from './helpers';

/**
 * The live view, end to end, with a camera that shows the virtual site from P1: the page must
 * find the printed code in the picture, solve where the camera is, lock the model, and run a
 * check from that frame.
 */

/**
 * The virtual camera's focal length as a share of the frame's long side. The view is drawn
 * 1600 × 1200 with a focal length of 0.78 × 1600 px, then set 720 rows high in a 1280-wide
 * frame. The app keeps a measured value under this key; here it is given, as a calibrated
 * phone would have it.
 */
const FOCAL = (0.78 * 1600 * (720 / 1200)) / 1280;

test.beforeEach(async ({ page }) => {
  await page.addInitScript((focal) => localStorage.setItem('pramaan.focal', JSON.stringify(focal)), FOCAL);
});

test('the live view locks on the code in the camera picture and checks from it', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/a/shanti-a/P1');
  await expect(page.getByRole('heading', { name: /P1 · front, left corner/ })).toBeVisible();
  await page.getByRole('button', { name: 'Start camera' }).click();

  const badge = page.locator('.band .badge');
  await expect(badge).toContainText('Locked', { timeout: 20_000 });
  // The sheet stands 1.64 m from the eye (1.5 m ahead, 0.6 m left, 0.3 m down).
  const metres = Number(/([\d.]+) m/.exec(await page.locator('.band .readout').innerText())?.[1]);
  expect(metres).toBeGreaterThan(1.5);
  expect(metres).toBeLessThan(1.8);
  await expect(page.locator('.live-stage > canvas')).toBeVisible();

  // The view settings open and change the overlay without losing the lock.
  await page.getByRole('button', { name: 'View' }).click();
  await page.getByRole('checkbox', { name: 'Brickwork' }).uncheck();
  await page.getByLabel('Model strength').fill('0.8');
  await expect(page.getByText('Motion sensors off')).toBeVisible();
  await page.getByRole('button', { name: 'View' }).click();
  await expect(badge).toContainText('Locked');

  // A check from the live frame: the photo is the camera picture, the design is drawn from the solved pose.
  const answered = page.waitForResponse((r) => r.url().endsWith('/api/checks') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Check as-built' }).click();
  const response = await answered;
  expect(response.status()).toBe(201);
  const run = await response.json();
  expect(run.source).toBe('live');
  expect(run.anchorId).toBe('P1');
  // The building fills the view, so most of what the virtual site check sees is seen here too.
  expect(run.marks.length).toBeGreaterThan(30);
  await expect(page.locator('.sheet-panel.results .finding').first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('placeholders from an offline stand-in')).toBeVisible();

  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Exit' }).click();
  await expect(page.getByRole('button', { name: 'Start camera' })).toBeVisible();
  expect(errors).toEqual([]);

  // How well does the overlay sit? The same view checked on the virtual site knows the camera
  // exactly, so its outlines are the truth. The camera frame holds that view 960 px wide in
  // the middle of 1280, so a point at x there is at 0.125 + 0.75 x here.
  await page.goto('/site');
  const truth = page.waitForResponse((r) => r.url().endsWith('/api/checks') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Check as-built' }).click();
  const exact = await (await truth).json();
  const centre = (hull: [number, number][]) => [hull.reduce((a, p) => a + p[0], 0) / hull.length, hull.reduce((a, p) => a + p[1], 0) / hull.length] as const;
  const live = new Map<string, readonly [number, number]>(run.marks.map((m: { elementId: string; hull: [number, number][] }) => [m.elementId, centre(m.hull)]));
  const offsets: number[] = [];
  for (const m of exact.marks as { elementId: string; hull: [number, number][] }[]) {
    const here = live.get(m.elementId);
    if (!here) continue;
    const [x, y] = centre(m.hull);
    offsets.push(Math.hypot((here[0] - (0.125 + 0.75 * x)) * 1280, (here[1] - y) * 720));
  }
  offsets.sort((a, b) => a - b);
  const median = offsets[Math.floor(offsets.length / 2)] ?? Number.POSITIVE_INFINITY;
  const worst = offsets[offsets.length - 1] ?? Number.POSITIVE_INFINITY;
  test.info().annotations.push({ type: 'overlay error', description: `median ${median.toFixed(1)} px, worst ${worst.toFixed(1)} px over ${offsets.length} elements, on a 1280 × 720 frame` });
  console.log(`overlay error: median ${median.toFixed(1)} px, worst ${worst.toFixed(1)} px over ${offsets.length} elements (1280 × 720 frame)`);
  expect(offsets.length).toBeGreaterThan(30);
  expect(median).toBeLessThan(4);
});

test('a code for another sheet does not move the model', async ({ page }) => {
  // The footage shows sheet P1. On P2's page it must be ignored, with a plain reason.
  await page.goto('/a/shanti-a/P2');
  await page.getByRole('button', { name: 'Start camera' }).click();
  await expect(page.getByText('That code belongs to another sheet. This view is for P2.')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.band .badge')).not.toContainText('Locked');
  await expect(page.getByRole('button', { name: 'Check as-built' })).toBeDisabled();
});

/**
 * K34: the honesty labels on the live view, in Hindi, at 360 px. After a check from the camera frame the result sheet
 * says that nothing looked at the photo, hands the unsure and the deviating findings to a person, and draws the
 * confidence and the severity of each finding, all in the flow of the sheet and inside the screen.
 */
test('the live view in Hindi at 360 px carries the stand-in, handoff, confidence and severity labels', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.addInitScript(
    ([focal]) => {
      localStorage.setItem('pramaan.focal', JSON.stringify(focal));
      localStorage.setItem('pramaan.lang', JSON.stringify('hi'));
    },
    [FOCAL],
  );
  await page.goto('/a/shanti-a/P1');
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await page.getByRole('button', { name: 'कैमरा शुरू करें' }).click();
  await expect(page.locator('.band .badge')).toContainText('लॉक', { timeout: 20_000 });
  await page.getByRole('button', { name: 'निर्माण की जाँच करें' }).click();
  const sheet = page.locator('.sheet-panel.results');
  await expect(sheet.locator('.finding').first()).toBeVisible({ timeout: 30_000 });

  const labels = [
    'इस सर्वर से कोई AI मॉडल नहीं जुड़ा है, इसलिए ये उत्तर सिर्फ़ नमूने हैं। फ़ोटो को किसी ने नहीं देखा।',
    'इंसान के लिए:',
  ];
  for (const text of labels) {
    const loc = sheet.getByText(text).first();
    await expect(loc, text).toBeVisible();
    const box = await loc.boundingBox();
    expect(box && box.x >= -0.5 && box.x + box.width <= 360.5, `${text} is inside the 360 px screen`).toBe(true);
    // Not a toast, a tooltip or something that fades: it is a part of the sheet.
    expect(await loc.evaluate((el) => !el.closest('[role="status"], [role="alert"], [role="tooltip"], .toast, [title]'))).toBe(true);
  }
  const meter = sheet.locator('.meter').first();
  await expect(meter.locator('.meter-word')).toHaveText(/^(High|Medium|Low)$/);
  await expect(meter.locator('.meter-value')).toHaveText(/^\d\.\d\d$/);
  const severity = await sheet.locator('.severity-word').allInnerTexts();
  expect(severity.length).toBeGreaterThan(0);
  for (const s of severity) expect(['गंभीर गंभीरता', 'मध्यम गंभीरता', 'कम गंभीरता']).toContain(s.replace(/\s+/g, ' ').trim());
  // A second look is drawn as one of the four exact strings.
  const looks = ['दोनों जाँच सहमत', 'दोनों जाँच सहमत नहीं', 'दूसरी जाँच में तय हुआ', 'दूसरी जाँच में मिला'];
  let seen = 0;
  for (const l of looks) seen += await sheet.getByText(l, { exact: true }).count();
  expect(seen, 'a second-look label is in the sheet').toBeGreaterThan(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, 'sideways scroll').toBeLessThanOrEqual(1);
});

/**
 * K34: the live view locked on its code, at 360 x 740 and 1366 x 900, in English and Hindi, written to the review
 * folder with the rest of the proof set and run through axe.
 */
for (const size of [
  { width: 360, height: 740 },
  { width: 1366, height: 900 },
]) {
  for (const lang of ['en', 'hi'] as const) {
    test(`proof screenshot of the locked live view at ${size.width} x ${size.height} in ${lang === 'en' ? 'English' : 'Hindi'}`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.addInitScript(
        ([focal, l]) => {
          localStorage.setItem('pramaan.focal', JSON.stringify(focal));
          localStorage.setItem('pramaan.lang', JSON.stringify(l));
        },
        [FOCAL, lang] as const,
      );
      await page.goto('/a/shanti-a/P1');
      await page.getByRole('button', { name: lang === 'en' ? 'Start camera' : 'कैमरा शुरू करें' }).click();
      await expect(page.locator('.band .badge')).toContainText(lang === 'en' ? 'Locked' : 'लॉक', { timeout: 20_000 });
      await page.waitForTimeout(500);
      await mkdir(PROOF_DIR, { recursive: true });
      await page.screenshot({ path: path.join(PROOF_DIR, `live-locked-${lang}-${size.width}x${size.height}.png`) });
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length}) e.g. ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
    });
  }
}
