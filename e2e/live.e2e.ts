import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import type { CheckMeta, CheckRun } from '../shared/api';
import { DEMO, PLANT, PROOF_DIR, STORAGE } from './env';
import { act, CHECK_URL, chooseLang, expectShell, foot, inFlow, onScreen, type Lang } from './helpers';
import { S as FLOW, W as F } from './pins/flow';
import { S, W as L } from './pins/live';
import { sidewaysOverflow, smallTargets } from './probes';
import { SEL } from './selectors';
import { like, said, W } from './words';

/**
 * The live view, end to end, with a camera that shows the virtual site from P1: the page must find the printed code in the picture,
 * solve where the camera is, lock the model, draw the design as lines over the picture, and run a check from that frame. The test
 * server has no model, so the check ends on the result that says so; the seeded result is covered in the result tests.
 *
 * Written by reading the finished code (`web/src/ui/Live.tsx`, `capture/LiveBand.tsx`, `capture/LiveStart.tsx`, `capture/Scope.tsx`,
 * `capture/WaitBand.tsx`, `result/ResultPhone.tsx`) and not run. The state word is the element with `role="status"`; its state is
 * `data-lock` (the finished code has no `data-state` on the screen's root).
 *
 * Not covered here, because a still picture played as the camera cannot produce them: the search state (a camera that sees no code),
 * the held state (the sensors carrying the lock after the code leaves the picture), the lost state (the hold running out) and a
 * camera that was refused. Their words are pinned in pins/live.ts (`search`, `held`, `turn`, `lost`) so that the static check ties
 * them to the source; BT-20 lists the screens in NOT_REACHED.
 */

/**
 * The virtual camera's focal length as a share of the frame's long side. The view is drawn
 * 1600 × 1200 with a focal length of 0.78 × 1600 px, then set 720 rows high in a 1280-wide
 * frame. The app keeps a measured value under this key; here it is given, as a calibrated
 * phone would have it.
 */
const FOCAL = (0.78 * 1600 * (720 / 1200)) / 1280;

const LANGS: readonly Lang[] = ['en', 'hi'];
const P1 = DEMO.sheets[0];
const P2 = DEMO.sheets[1];

test.use({ viewport: { width: 360, height: 800 } });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(([key, focal]) => localStorage.setItem(key, JSON.stringify(focal)), [STORAGE.focal, FOCAL] as const);
});

/** The header's place line: the sheet's id and where it is. */
const placeLine = (lang: Lang): string => `${P1} ${said(L.whereP1, lang)}`;
/** The scope line with nothing changed. */
const scopeLine = (lang: Lang): string => `${said(L.scopeAuto, lang)}, ${said(L.allFloors, lang)}`;

/** The state word of the camera band. */
const stateWord = (page: Page) => page.getByRole('status');

/** Starts the camera and waits for the lock. */
async function lockOn(page: Page, lang: Lang): Promise<void> {
  await act(page, L.startCamera, lang).click();
  await expect(stateWord(page)).toHaveText(said(L.locked, lang), { timeout: 20_000 });
  await expect(page.locator(S.locked)).toBeVisible();
}

/** The number of marks a page sent, read from the multipart body of its request. */
function marksSent(body: Buffer): number {
  const text = body.toString('latin1');
  const at = text.indexOf('name="meta"');
  if (at < 0) throw new Error('The check was sent with no "meta" part.');
  const start = text.indexOf('\r\n\r\n', at) + 4;
  const end = text.indexOf('\r\n--', start);
  return (JSON.parse(text.slice(start, end)) as CheckMeta).marks.length;
}

/** Holds the answer to the next check for `ms` and writes down how many marks the page sent. */
async function holdChecks(page: Page, ms: number): Promise<{ marks?: number }> {
  const sent: { marks?: number } = {};
  await page.route('**/api/checks', async (route) => {
    if (route.request().method() !== 'POST') {
      await route.continue();
      return;
    }
    const body = route.request().postDataBuffer();
    if (body) sent.marks = marksSent(body);
    await new Promise((resolve) => setTimeout(resolve, ms));
    await route.continue().catch(() => undefined);
  });
  return sent;
}

/** What a check made with no model shows, in the flow of the page and inside the screen. */
async function expectNoModel(page: Page, lang: Lang, width: number): Promise<void> {
  const main = page.locator(SEL.main);
  await expect(page.locator(SEL.resultNoModel)).toBeVisible();
  await expect(main.locator(SEL.answer)).toHaveText(said(W.noModelHead, lang));
  await expect(main.locator(SEL.rest)).toHaveText(said(W.noModelRest, lang));
  await onScreen(main.locator(SEL.answer), 'the no-model answer', width);
  await onScreen(main.locator(SEL.rest), 'the no-model rest', width);
  await inFlow(main.locator(SEL.answer), 'the no-model answer');
  await inFlow(main.locator(SEL.rest), 'the no-model rest');
  await expect(main.locator(SEL.row), 'no row of findings').toHaveCount(0);
  await expect(main.locator(SEL.ringPlate), 'no ring plate').toHaveCount(0);
}

for (const lang of LANGS) {
  test(`before the camera: the sheet, where it is fixed, and one line on where to stand (${lang})`, async ({ page }) => {
    await chooseLang(page, lang);
    await page.goto(`/a/${DEMO.project}/${P1}`);
    await expectShell(page, lang, 'phone');

    await expect(page.locator(SEL.place)).toHaveText(placeLine(lang));
    await expect(page.getByText(said(L.fixedP1, lang), { exact: true }), 'where the sheet is fixed').toBeVisible();
    await expect(page.getByText(said(L.stand, lang), { exact: true }), 'the one line on where to stand').toBeVisible();
    await expect(page.locator(SEL.notice), 'no model is connected, and the page says so before the camera').toHaveText(`${said(W.noModelHead, lang)} ${said(F.willNotLook, lang)}`);

    // The foot band: the main button, and the outlined one that leaves for a photo.
    const band = foot(page);
    const start = act(band, L.startCamera, lang);
    const photo = act(band, L.photoInstead, lang);
    await expect(start).toBeVisible();
    await expect(photo).toBeVisible();
    await expect(start, 'Start camera is the main button').not.toHaveClass(/(^|\s)btn--alt(\s|$)/);
    await expect(photo, 'Check a photo instead is the outlined one').toHaveClass(/(^|\s)btn--alt(\s|$)/);
    await expect(photo).toHaveAttribute('href', /photo=1/);
    await expect(band.locator(SEL.footStack), 'the two buttons are stacked').toBeVisible();

    // The camera is not on: no stage, no state word.
    await expect(page.locator(S.startPage)).toBeVisible();
    await expect(page.locator(S.stage), 'no camera stage').toBeHidden();
    await expect(stateWord(page), 'no state word before the camera').toHaveCount(0);
  });
}

test('the live view locks on the code in the camera picture and checks from it', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await chooseLang(page, 'en');
  await page.goto(`/a/${DEMO.project}/${P1}`);
  await expect(page.locator(SEL.place)).toHaveText(placeLine('en'));
  await lockOn(page, 'en');

  // The sheet stands 1.64 m from the eye (1.5 m ahead, 0.6 m left, 0.3 m down).
  const sub = page.locator(S.sub);
  await expect(sub).toHaveText(like(L.distance, 'en'));
  const metres = Number(/([\d.]+) m/.exec(await sub.innerText())?.[1]);
  expect(metres).toBeGreaterThan(1.5);
  expect(metres).toBeLessThan(1.8);
  // The design is drawn as lines over the picture, and nothing of the old settings is left.
  await expect(page.locator(S.overlay)).toBeVisible();
  await expect(page.getByRole('slider'), 'no slider over the picture').toHaveCount(0);

  // The scope: one line with Change, which opens the choices and closes them without losing the lock.
  const scope = page.locator(S.scope);
  await expect(scope).toContainText(scopeLine('en'));
  await act(scope, L.change, 'en').click();
  await expect(page.locator(S.pickers)).toBeVisible();
  await expect(page.getByLabel(said(L.whatToCheck, 'en'))).toBeVisible();
  await expect(page.getByLabel(said(L.floor, 'en'))).toBeVisible();
  await act(page, L.done, 'en').click();
  await expect(stateWord(page)).toHaveText(said(L.locked, 'en'));
  await expect(page.locator(S.locked)).toBeVisible();
  await expect(scope).toContainText(scopeLine('en'));

  // The check button spans the band and is 64 px high.
  const button = act(foot(page), W.check, 'en');
  await expect(button).toBeVisible();
  const box = await button.boundingBox();
  const band = await foot(page).boundingBox();
  expect(box, 'the check button has a box').not.toBeNull();
  expect(band, 'the foot band has a box').not.toBeNull();
  expect(box!.height, 'the check button is 64 px high').toBeCloseTo(64, 0);
  expect(Math.abs(box!.x - band!.x - (band!.x + band!.width - box!.x - box!.width)), 'the button sits in the middle of the band').toBeLessThanOrEqual(1);
  expect(box!.width, 'the button spans the band').toBeGreaterThanOrEqual(band!.width - 40);

  // A check from the live frame, held for a moment so the wait can be read: the photo is the camera picture, the design is drawn
  // from the solved pose.
  const sent = await holdChecks(page, 3_000);
  const answered = page.waitForResponse((r) => r.url().endsWith('/api/checks') && r.request().method() === 'POST', { timeout: 60_000 });
  await button.click();
  await expect.poll(() => sent.marks, { message: 'the page sent the marks in view' }).toBeGreaterThan(30);
  await expect(page.locator(FLOW.waitLine)).toHaveText(`${said(F.waitWhat, 'en', { n: sent.marks as number })} ${said(F.waitSecond, 'en')}`);
  await expect(page.locator(FLOW.timer)).toBeVisible();
  await expect(act(foot(page), F.stopWaiting, 'en')).toBeVisible();

  const response = await answered;
  expect(response.status()).toBe(201);
  const run = (await response.json()) as CheckRun;
  expect(run.source).toBe('live');
  expect(run.anchorId).toBe(P1);
  // The building fills the view, so most of what the virtual site check sees is seen here too.
  expect(run.marks.length).toBeGreaterThan(30);
  expect(run.view?.codeDistanceM, 'the reply carries the distance to the code').toBeGreaterThan(1.5);
  expect(run.view?.codeDistanceM).toBeLessThan(1.8);

  // With no model, the result says so and holds no findings.
  await expect(page).toHaveURL(CHECK_URL, { timeout: 45_000 });
  await expectNoModel(page, 'en', 360);
  expect(run.findings, 'no model, no findings').toEqual([]);
  expect(errors).toEqual([]);

  // How well does the overlay sit? The same view checked on the virtual site knows the camera
  // exactly, so its outlines are the truth. The camera frame holds that view 960 px wide in
  // the middle of 1280, so a point at x there is at 0.125 + 0.75 x here.
  await page.goto('/site');
  const truth = page.waitForResponse((r) => r.url().endsWith('/api/checks') && r.request().method() === 'POST', { timeout: 60_000 });
  await act(page, W.check, 'en').click();
  const exact = (await (await truth).json()) as CheckRun;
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

test('Stop camera returns to the start', async ({ page }) => {
  await chooseLang(page, 'en');
  await page.goto(`/a/${DEMO.project}/${P1}`);
  await lockOn(page, 'en');
  await act(page, L.stop, 'en').click();
  await expect(act(page, L.startCamera, 'en')).toBeVisible();
  await expect(stateWord(page), 'the state word goes with the camera').toHaveCount(0);
  await expect(page.locator(S.stage), 'the camera stage is hidden again').toBeHidden();
});

test('a code for another sheet does not move the model', async ({ page }) => {
  // The footage shows sheet P1. On P2's page it must be ignored, with a plain reason.
  const requested: string[] = [];
  page.on('request', (r) => {
    if (r.url().endsWith('/api/checks') && r.method() === 'POST') requested.push(r.url());
  });
  await chooseLang(page, 'en');
  await page.goto(`/a/${DEMO.project}/${P2}`);
  await act(page, L.startCamera, 'en').click();
  await expect(page.getByText(said(L.wrongCode, 'en', { id: P2 }), { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(stateWord(page)).not.toHaveText(said(L.locked, 'en'));
  await expect(stateWord(page)).toHaveText(said(L.search, 'en'));
  await expect(page.locator(S.locked)).toHaveCount(0);

  // The check is blocked, not removed: it takes focus, says why inside itself, and pressing it starts nothing. The name holds the
  // reason too, so it is found by the words it starts with.
  const blocked = foot(page).getByRole('button', { name: said(W.check, 'en') });
  await expect(blocked).toHaveAttribute('aria-disabled', 'true');
  await expect(blocked).toContainText(said(L.lockFirst, 'en'));
  await blocked.focus();
  await expect(blocked).toBeFocused();
  // Playwright treats aria-disabled as not enabled, so the press is forced: what is tested is that the page does nothing with it.
  await blocked.click({ force: true });
  await page.waitForTimeout(500);
  expect(requested, 'nothing was sent').toEqual([]);
  await expect(page.locator(FLOW.waitLine), 'no wait began').toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/a/${DEMO.project}/${P2}$`));
  await expect(stateWord(page)).toHaveText(said(L.search, 'en'));
});

test('the live view in Hindi at 360 px', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await chooseLang(page, 'hi');
  await page.goto(`/a/${DEMO.project}/${P1}`);
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await expect(act(page, L.startCamera, 'hi')).toBeVisible();
  await lockOn(page, 'hi');
  await expect(page.locator(S.scope)).toContainText(scopeLine('hi'));
  await expect(act(foot(page), W.check, 'hi')).toBeVisible();
  expect(await sidewaysOverflow(page), 'sideways scroll on the locked view').toEqual([]);
  expect(await smallTargets(page), 'targets under 48 px on the locked view').toEqual([]);

  await act(foot(page), W.check, 'hi').click();
  await expect(page).toHaveURL(CHECK_URL, { timeout: 60_000 });
  await expectNoModel(page, 'hi', 360);
  expect(await sidewaysOverflow(page), 'sideways scroll on the result').toEqual([]);
  expect(errors).toEqual([]);
});

test('a floor sheet opens the unit view', async ({ page }) => {
  await chooseLang(page, 'en');
  await page.goto(`/a/${PLANT.project}/${PLANT.sheet}`);
  await expect(page).toHaveURL(new RegExp(`/units/${PLANT.project}/${PLANT.sheet}$`));
  await expect(page.locator(SEL.main)).toBeVisible();
  await expect(act(page, W.check, 'en'), 'a floor sheet offers no structure check').toHaveCount(0);
});

/**
 * The live view locked on its code at 360 x 800 and at 1366 x 900, in English and Hindi, written to the proof folder and run through
 * axe. The only proof shot that needs the camera.
 */
for (const size of [
  { width: 360, height: 800, name: '' },
  { width: 1366, height: 900, name: '-1366x900' },
]) {
  for (const lang of LANGS) {
    test(`proof: the locked live view at ${size.width} x ${size.height} in ${lang === 'en' ? 'English' : 'Hindi'}`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await chooseLang(page, lang);
      await page.goto(`/a/${DEMO.project}/${P1}`);
      await lockOn(page, lang);
      await page.waitForTimeout(500);
      await mkdir(PROOF_DIR, { recursive: true });
      await page.screenshot({ path: path.join(PROOF_DIR, `live-locked-phone-${lang}${size.name}.png`) });
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length}) e.g. ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
    });
  }
}
