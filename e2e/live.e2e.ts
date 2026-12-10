import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import type { CheckMeta, CheckRun } from '../shared/api';
import { DEMO, PLANT, PROOF_DIR } from './env';
import { act, CHECK_URL, chooseLang, expectKeyOrder, expectShell, storeFocal, titleBlock, type Lang } from './helpers';
import { S as FLOW, W as F } from './pins/flow';
import { S, W as L } from './pins/live';
import { S as PHOTO, W as P } from './pins/photo';
import { sidewaysOverflow } from './probes';
import { SEL } from './selectors';
import { said, W } from './words';

/**
 * The camera pages, end to end, with a camera that shows the virtual site from P1 (the footage `live.setup.ts` makes): the sheet's page
 * before the camera, the view locking on the printed code in the picture, the one key `Check`, a check made from that frame, and the
 * first time on a phone, which shows two stations and cannot check.
 *
 * The page before the camera is the sheet's mark at poster size, its name, the plan of where to stand (P1 is a sheet on a stand; the
 * setting-out sketch is the drawing of a floor sheet, whose code opens the unit view) and the title block's keys. The view writes no
 * word on the sheet: its state is the class of `.cam` (`cam--searching`, `cam--locked`, `cam--held`, `cam--lost`), its marks over the
 * picture, and the key, which is hatched until the dot has landed. The sentence of each state is for a screen reader (`role="status"`).
 * The test server has no model, so a check ends on the result that says so; the seeded result is covered in the result tests.
 *
 * Written by reading the finished code (`web/src/ui/Live.tsx`, `capture/CamView.tsx`, `capture/SheetStart.tsx`, `capture/CodeTicks.tsx`,
 * `capture/Scope.tsx`, `capture/WaitBand.tsx`, `draw/CameraMarks.tsx`, `draw/StationPlan.tsx`) and not run.
 *
 * Not covered here, because a still picture played as the camera cannot produce them: the held state (the sensors carrying the lock
 * after the code leaves the picture), the lost state (the hold running out), a camera that was refused, and the measuring itself (the
 * code seen from both stations). Their words and classes are pinned in pins/live.ts (`camHeld`, `camLost`) so that the static check ties
 * them to the source; screens.ts lists the screens in NOT_REACHED.
 */

/**
 * The virtual camera's focal length as a share of the frame's long side (the constant `FOCAL` of e2e/screens.ts, repeated here with its
 * arithmetic). The view is drawn 1600 x 1200 with a focal length of 0.78 x 1600 px, then set 720 rows high in a 1280-wide frame. The
 * app keeps a measured value under this key; here it is given, as a measured phone would have it.
 */
const FOCAL = (0.78 * 1600 * (720 / 1200)) / 1280;

const LANGS: readonly Lang[] = ['en', 'hi'];
const P1 = DEMO.sheets[0];
const P2 = DEMO.sheets[1];

test.use({ viewport: { width: 360, height: 800 } });

/** The sentence of the view, said for a screen reader. */
const statusOf = (page: Page) => page.locator(S.status);

/** The key under the view. */
const checkKey = (page: Page, lang: Lang) => act(titleBlock(page), L.check, lang);

/** Starts the camera and waits for the lock. */
async function lockOn(page: Page, lang: Lang): Promise<void> {
  await act(titleBlock(page), L.startCamera, lang).click();
  await expect(page.locator(S.camLocked)).toBeVisible({ timeout: 20_000 });
}

/** One look at the view: its classes, whether it is hidden, and the state of the first key of the title block (`true` is hatched). */
interface CamLook {
  cls: string;
  hidden: boolean;
  key: string;
}

/**
 * Starts writing down what the view goes through, in the page: the searching state is too short to catch by polling, and the hatch of the
 * key at the moment the code is found is too. Each change of the view's classes or of its `hidden` is one look.
 */
async function watchCam(page: Page): Promise<void> {
  await page.locator(S.cam).evaluate(
    (el, where) => {
      const looks: CamLook[] = [];
      (window as unknown as { __camLooks: CamLook[] }).__camLooks = looks;
      const look = () => {
        const key = document.querySelector(`${where.foot} ${where.key}`);
        looks.push({ cls: el.className, hidden: el.hasAttribute('hidden'), key: key ? (key.getAttribute('aria-disabled') ?? 'enabled') : 'none' });
      };
      look();
      new MutationObserver(look).observe(el, { attributes: true, attributeFilter: ['class', 'hidden'] });
    },
    { foot: SEL.titleBlock, key: SEL.key },
  );
}

/** What `watchCam` wrote down. */
function camLooks(page: Page): Promise<CamLook[]> {
  return page.evaluate(() => (window as unknown as { __camLooks: CamLook[] }).__camLooks);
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

/** What a check made with no model shows: a state that says so, with what to do under it, and no findings. */
async function expectNoModel(page: Page, lang: Lang): Promise<void> {
  const main = page.locator(SEL.main);
  await expect(page.locator(PHOTO.noModelPage)).toBeVisible();
  await expect(main.locator(SEL.stateWhat)).toHaveText(said(W.noModelHead, lang));
  await expect(main.locator(PHOTO.todo)).toHaveText([said(W.noModelRest, lang)]);
  await expect(main.locator(SEL.findingRow), 'no row of findings').toHaveCount(0);
  await expect(main.locator(SEL.ringPlate), 'no ring plate').toHaveCount(0);
}

for (const lang of LANGS) {
  test(`before the camera: the sheet's mark, its drawing, and one key (${lang})`, async ({ page }) => {
    await chooseLang(page, lang);
    await storeFocal(page, FOCAL);
    await page.goto(`/a/${DEMO.project}/${P1}`);
    await expectShell(page, lang);
    await expect(page.locator(S.startPage)).toBeVisible();

    // The head: the sheet's mark at poster size, named, and the place of the sheet as the page's one heading.
    const head = page.locator(SEL.head);
    const mark = head.locator(S.sheetMark);
    await expect(mark).toHaveText(P1);
    await expect(head.getByRole('img', { name: said(L.sheetName, lang, { id: P1 }), exact: true })).toBeVisible();
    const size = await mark.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(size, 'the mark is set at poster size').toBeGreaterThanOrEqual(100);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(said(L.whereP1, lang));

    // The drawing: the plan of where to stand, a named group of the sheets on their stands, this sheet chosen.
    const plan = page.locator(FLOW.stationPlan);
    await expect(plan).toBeVisible();
    await expect(page.getByRole('radiogroup', { name: said(F.whereToStand, lang), exact: true })).toBeVisible();
    await expect(plan.getByRole('radio', { name: `${P1}, ${said(L.whereP1, lang)}`, exact: true })).toHaveAttribute('aria-checked', 'true');

    // The title block: the key that starts the camera is the one inked key; the other leads to a photograph.
    const block = titleBlock(page);
    await expect(block.locator(SEL.inkKey), 'one inked key').toHaveCount(1);
    await expect(act(block, L.startCamera, lang)).toHaveClass(/(^|\s)key--ink(\s|$)/);
    await expect(act(block, P.uploadHead, lang)).toHaveAttribute('href', /photo=1/);
    await expectKeyOrder(page);

    // No sentence stands on the page but the notice of a server with no model; the camera is not on.
    await expect(page.locator(SEL.notice), 'no model is connected, and the page says so before the camera').toHaveText(`${said(W.noModelHead, lang)} ${said(F.willNotLook, lang)}`);
    await expect(page.locator(SEL.stateWhat), 'no state sentence').toHaveCount(0);
    await expect(page.locator(S.cam), 'no camera view').toBeHidden();
    await expect(page.locator(S.camPage), 'the page of the camera is not shown').toHaveCount(0);
  });
}

test('the live view locks on the code in the camera picture and checks from it', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await chooseLang(page, 'en');
  await storeFocal(page, FOCAL);
  await page.goto(`/a/${DEMO.project}/${P1}`);
  await watchCam(page);
  await lockOn(page, 'en');
  await expect(page.locator(S.camPage)).toBeVisible();

  // The view opened searching with the key hatched, and the key was still hatched when the code was found: it inks 560 ms after.
  const looks = await camLooks(page);
  const opened = looks.findIndex((l) => !l.hidden && l.cls.includes('cam--searching'));
  const found = looks.findIndex((l) => l.cls.includes('cam--locked'));
  expect(opened, 'the view opened searching').toBeGreaterThanOrEqual(0);
  expect(found, 'the view locked').toBeGreaterThan(opened);
  expect(looks[opened]?.key, 'the key is hatched while the code is looked for').toBe('true');
  expect(looks[found]?.key, 'the key is hatched when the code is found, until the dot has landed').toBe('true');

  // Locked: the sentence for a screen reader, the marks of the code (four ticks and the dot), the design laid over the picture, the key inked.
  await expect(statusOf(page)).toHaveText(said(L.camFound, 'en'));
  await expect(page.locator(S.ticks)).toBeVisible();
  await expect(page.locator(S.overlay), 'the design is laid over the picture').toBeVisible();
  await expect(page.locator(S.first), 'a measured phone shows no stations').toHaveCount(0);
  const key = checkKey(page, 'en');
  await expect(key).toHaveClass(/(^|\s)key--ink(\s|$)/);
  await expect(key).not.toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByRole('slider'), 'no slider over the picture').toHaveCount(0);

  // The view says no word: what it draws over the picture holds no letter. The two fields of the scope stand at its edge.
  const letters = await page.locator(S.marks).evaluateAll((els) => els.map((el) => el.textContent ?? '').join(''));
  expect(letters, 'the marks over the picture hold no word').not.toMatch(/\p{L}/u);
  await expect(page.locator(S.scopeFields)).toBeVisible();
  await expect(page.getByLabel(said(L.whatToCheck, 'en'))).toBeVisible();
  await expect(page.getByLabel(said(L.floor, 'en'))).toBeVisible();

  // A check from the live frame, held for a moment so the wait can be read: the photo is the camera picture, the design is drawn
  // from the solved pose. The wait is the title block with the timing string and one key, Stop.
  const sent = await holdChecks(page, 3_000);
  const answered = page.waitForResponse((r) => r.url().endsWith('/api/checks') && r.request().method() === 'POST', { timeout: 60_000 });
  await key.click();
  await expect.poll(() => sent.marks, { message: 'the page sent the marks in view' }).toBeGreaterThan(30);
  const block = page.locator(PHOTO.waitBlock);
  await expect(block).toBeVisible();
  await expect(block.locator(PHOTO.waitString)).toContainText(said(W.checking, 'en'));
  await expect(block.locator(SEL.key), 'one key').toHaveCount(1);
  await expect(act(block, W.stop, 'en')).toBeVisible();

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
  await expectNoModel(page, 'en');
  expect(run.findings, 'no model, no findings').toEqual([]);
  expect(errors).toEqual([]);

  // How well does the overlay sit? The same view checked on the virtual site knows the camera
  // exactly, so its outlines are the truth. The camera frame holds that view 960 px wide in
  // the middle of 1280, so a point at x there is at 0.125 + 0.75 x here.
  await page.goto('/site');
  const truth = page.waitForResponse((r) => r.url().endsWith('/api/checks') && r.request().method() === 'POST', { timeout: 60_000 });
  await act(titleBlock(page), W.check, 'en').click();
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
  await storeFocal(page, FOCAL);
  await page.goto(`/a/${DEMO.project}/${P1}`);
  await lockOn(page, 'en');
  // The way back of the camera view's title block stops the camera: no button of its own says so.
  await page.locator(SEL.tbBack).click();
  await expect(page.locator(S.startPage)).toBeVisible();
  await expect(act(titleBlock(page), L.startCamera, 'en')).toBeVisible();
  await expect(page.locator(S.cam), 'the camera view is hidden again').toBeHidden();
  await expect(page.locator(S.camPage)).toHaveCount(0);
});

test('a code for another sheet does not move the model', async ({ page }) => {
  // The footage shows sheet P1. On P2's page it must be ignored, with a plain reason.
  const requested: string[] = [];
  page.on('request', (r) => {
    if (r.url().endsWith('/api/checks') && r.method() === 'POST') requested.push(r.url());
  });
  await chooseLang(page, 'en');
  await storeFocal(page, FOCAL);
  await page.goto(`/a/${DEMO.project}/${P2}`);
  await act(titleBlock(page), L.startCamera, 'en').click();
  await expect(page.locator(SEL.notice)).toHaveText(said(L.wrongCode, 'en', { id: P2 }), { timeout: 20_000 });
  await expect(page.locator(S.camSearching)).toBeVisible();
  await expect(page.locator(S.camLocked)).toHaveCount(0);
  await expect(statusOf(page)).toHaveText(said(L.camSearching, 'en'));

  // The key is hatched, not removed: it takes focus, and pressing it starts nothing.
  const blocked = checkKey(page, 'en');
  await expect(blocked).toHaveAttribute('aria-disabled', 'true');
  await blocked.focus();
  await expect(blocked).toBeFocused();
  // Playwright treats aria-disabled as not enabled, so the press is forced: what is tested is that the page does nothing with it.
  await blocked.click({ force: true });
  await page.waitForTimeout(500);
  expect(requested, 'nothing was sent').toEqual([]);
  await expect(page.locator(PHOTO.waitBlock), 'no wait began').toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/a/${DEMO.project}/${P2}$`));
  await expect(statusOf(page)).toHaveText(said(L.camSearching, 'en'));
});

test('the live view in Hindi at 360 px', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await chooseLang(page, 'hi');
  await storeFocal(page, FOCAL);
  await page.goto(`/a/${DEMO.project}/${P1}`);
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await expect(act(titleBlock(page), L.startCamera, 'hi')).toBeVisible();
  await lockOn(page, 'hi');
  await expect(statusOf(page)).toHaveText(said(L.camFound, 'hi'));
  await expect(page.locator(S.overlay)).toBeVisible();
  const key = checkKey(page, 'hi');
  await expect(key).toBeVisible();
  await expect(key).toHaveClass(/(^|\s)key--ink(\s|$)/);
  expect(await sidewaysOverflow(page), 'sideways scroll on the locked view').toEqual([]);

  await key.click();
  await expect(page).toHaveURL(CHECK_URL, { timeout: 60_000 });
  await expectNoModel(page, 'hi');
  expect(await sidewaysOverflow(page), 'sideways scroll on the result').toEqual([]);
  expect(errors).toEqual([]);
});

test('a floor sheet opens the unit view', async ({ page }) => {
  await chooseLang(page, 'en');
  await storeFocal(page, FOCAL);
  await page.goto(`/a/${PLANT.project}/${PLANT.sheet}`);
  await expect(page).toHaveURL(new RegExp(`/units/${PLANT.project}/${PLANT.sheet}$`));
  await expect(page.locator(SEL.main)).toBeVisible();
  await expect(page.locator(S.sheetMark)).toHaveText(PLANT.sheet);
  await expect(act(page, W.check, 'en'), 'a floor sheet offers no structure check').toHaveCount(0);
});

test('a phone that was never measured is shown two stations, and the key stays hatched', async ({ page }) => {
  test.setTimeout(120_000);
  const requested: string[] = [];
  page.on('request', (r) => {
    if (r.url().endsWith('/api/checks') && r.method() === 'POST') requested.push(r.url());
  });
  // No storeFocal: the phone has no measure. The footage shows the code from one spot, so only one station is ever seen.
  await chooseLang(page, 'en');
  await page.goto(`/a/${DEMO.project}/${P1}`);
  await lockOn(page, 'en');

  // The two stations stand over the picture, with no word; the drawing is not laid over it; the key is hatched.
  await expect(page.locator(S.first), 'the view of a phone not yet measured').toBeVisible();
  await expect(page.locator(S.stations)).toBeVisible();
  await expect(page.locator(S.station), 'two stations').toHaveCount(2);
  const key = checkKey(page, 'en');
  await expect(key).toHaveAttribute('aria-disabled', 'true');
  await expect(key).not.toHaveClass(/(^|\s)key--ink(\s|$)/);

  // The side the footage stands on gives its station its readings; the other is the open one, a button named by its move.
  await expect(page.locator(S.stationDone), 'one station is done').toHaveCount(1, { timeout: 30_000 });
  const go = page.locator(S.stationGo);
  await expect(go, 'the open station is one button').toHaveCount(1);
  const name = await go.getAttribute('aria-label');
  const right = said(L.stationMove, 'en');
  const left = said(L.stationMoveLeft, 'en');
  expect([right, left], 'the open station is named by its move').toContain(name);
  await expect(statusOf(page)).toHaveText(said(name === right ? L.camFirst1 : L.camFirst1r, 'en'));
  await expect(page.getByRole('button', { name: name ?? '', exact: true })).toBeVisible();

  // It stays so for as long as the footage runs: the code is seen from one side only, so the key stays hatched and the drawing stays off.
  for (let i = 0; i < 6; i += 1) {
    await expect(key).toHaveAttribute('aria-disabled', 'true');
    await expect(page.locator(S.first)).toBeVisible();
    await expect(page.locator(S.stationDone)).toHaveCount(1);
    await expect(page.locator(S.overlay), 'the drawing is not laid over the picture').toBeHidden();
    await page.waitForTimeout(500);
  }

  // A press on the hatched key starts nothing.
  await key.click({ force: true });
  await page.waitForTimeout(500);
  expect(requested, 'nothing was sent').toEqual([]);
  await expect(page.locator(PHOTO.waitBlock), 'no wait began').toHaveCount(0);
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
      await storeFocal(page, FOCAL);
      await page.goto(`/a/${DEMO.project}/${P1}`);
      await lockOn(page, lang);
      // The drawing is laid by its wipe, and the key inks when the dot has landed: the proof is taken at the end of both.
      await expect(page.locator(S.overlay)).toBeVisible();
      await expect(checkKey(page, lang)).toHaveClass(/(^|\s)key--ink(\s|$)/);
      await page.waitForTimeout(1_200);
      await mkdir(PROOF_DIR, { recursive: true });
      await page.screenshot({ path: path.join(PROOF_DIR, `live-locked-phone-${lang}${size.name}.png`) });
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length}) e.g. ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
    });
  }
}
