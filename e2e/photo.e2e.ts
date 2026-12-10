/**
 * A check from nothing but a photograph. Two ways in, one server. Through the API: one of the four sample photographs of the
 * repository (the virtual site's view of sheet P1 with its QR sheet in it, saved once by `eval/examples.ts`) is sent to the photo
 * route, where the server must find the code, place the camera and draw the design itself; the same view checked in the page knows
 * the camera exactly, so its outlines are the truth the server's are held to. Through the upload screen
 * (`/a/shanti-a/P1?photo=1`, a state of the sheet's address): the choice of a photograph or a sample view and its one key, the wait
 * with Stop, the result of an uploaded photograph with no model and with answers, and the refusal of a picture with no sheet in it.
 *
 * Written by reading the finished code (`web/src/ui/capture/PhotoCheck.tsx`, `ProblemBody.tsx`, `WaitBand.tsx`, `web/src/check/photo.ts`,
 * `web/src/lib/api.ts`, `server/photo/route.ts`, `server/photo/check.ts`, `web/src/ui/result/ResultSheet.tsx`) and not run. Every
 * figure is worked out from the record the server stored (`run.view`, `tally`, `numberOf`), never typed.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type { CheckRun } from '../shared/api';
import { DEMO, FIXTURE_MODEL } from './env';
import { MEASURED } from './fixtures/measured';
import { act, CHECK_URL, chooseLang, expectKeyOrder, expectShell, openCheck, titleBlock, useSession, type Lang } from './helpers';
import { S, W as P } from './pins/photo';
import { answerNextPhotoCheck, storedRun, tally } from './seed';
import { SEL } from './selectors';
import { like, said, W } from './words';

test.describe.configure({ timeout: 120_000 });
test.use({ viewport: { width: 360, height: 800 }, hasTouch: true });

const LANGS: readonly Lang[] = ['en', 'hi'];
const SHEET = DEMO.sheets[0];
/** The pictures drawn by code and kept in the repository, and a picture with no sheet in it. */
const PHOTO = path.resolve('examples/photos/shanti-a-P1.jpg');
const NO_SHEET = path.resolve('examples/column-layout-shanti-a.png');

/** What the photo route answers with, as far as these tests read it. */
interface PhotoReply {
  run: CheckRun;
  pose: { anchorId: string; cornersRefined: boolean; distanceM: number };
}

/** The id of the check the page is on. */
function checkIdOf(page: Page): string {
  const id = /\/checks\/([0-9a-f]{20})/.exec(new URL(page.url()).pathname)?.[1];
  if (!id) throw new Error(`The address ${page.url()} holds no check id.`);
  return id;
}

/** The ids of the session's checks, as the server lists them. */
async function checkIds(page: Page, session: string): Promise<string[]> {
  const res = await page.request.get('/api/checks', { headers: { 'x-session': session } });
  expect(res.status(), 'GET /api/checks').toBe(200);
  return ((await res.json()) as { checks: { id: string }[] }).checks.map((c) => c.id);
}

/** From the page before the camera to the upload screen, the way a person goes: the key "Check a photo" in the title block. */
async function openUpload(page: Page, lang: Lang): Promise<void> {
  await page.goto(`/a/${DEMO.project}/${SHEET}`);
  await act(titleBlock(page), P.uploadHead, lang).click();
  await expect(page).toHaveURL(new RegExp(`/a/${DEMO.project}/${SHEET}\\?(.*&)?photo=1`));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(said(P.uploadHead, lang));
}

/** Holds the answer to every photograph the page sends for `ms`, so that the wait can be read. */
async function holdPhotos(page: Page, ms: number): Promise<void> {
  await page.route('**/api/photo-checks', async (route) => {
    if (route.request().method() !== 'POST') {
      await route.continue();
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, ms));
    // The page may have stopped waiting by now.
    await route.continue().catch(() => undefined);
  });
}

/** The keys of the title block's action row. */
function keysOf(page: Page) {
  return page.locator(SEL.tbAct).first().locator(SEL.key);
}

test('the server places a sample photograph from the code in it, and its outlines match the exact ones', async ({ page }) => {
  // One session for the photo route and the app, so the stored check opens in the app afterwards.
  const session = await useSession(page, 'e2e-photo-session-0001');
  await chooseLang(page, 'en');
  const photo = await readFile(PHOTO);

  const res = await page.request.post('/api/photo-checks', {
    headers: { 'x-session': session },
    multipart: { meta: JSON.stringify({ projectId: DEMO.project }), photo: { name: 'view.jpg', mimeType: 'image/jpeg', buffer: photo } },
  });
  expect(res.status()).toBe(201);
  const { run, pose } = (await res.json()) as PhotoReply;
  expect(pose).toMatchObject({ anchorId: SHEET, cornersRefined: true });
  // The sheet is 1.64 m from the eye.
  expect(pose.distanceM).toBeGreaterThan(1.6);
  expect(pose.distanceM).toBeLessThan(1.69);
  expect(run.source).toBe('upload');
  expect(run.anchorId).toBe(SHEET);

  // The view the route stores: the focal length, the distance the outlines are judged at, their error, and the distance to the code.
  const { view } = run;
  if (!view) throw new Error('The photo route stored no view for a sheet seen from the front.');
  expect(view.focalPx, 'the focal length').toBeGreaterThan(0);
  expect(view.atM, 'the distance the outlines are judged at').toBeGreaterThan(0);
  expect(view.outlineErrorCm, 'an uploaded photograph carries its outline error').toBeGreaterThanOrEqual(0);
  expect(view.codeDistanceM, 'the distance to the code').toBeDefined();
  expect(Math.abs((view.codeDistanceM as number) - pose.distanceM), 'the code distance is the pose distance').toBeLessThanOrEqual(0.05);
  // Every mark has a distance from the camera, which the drawing of the design needs.
  expect(run.marks.length).toBeGreaterThan(0);
  for (const mark of run.marks) expect(mark.depth, `mark ${mark.n} (${mark.elementId}) has a depth`).toBeGreaterThan(0);

  // The same view checked in the page: its marks are the exact ones. The sample photograph is the virtual site's view of this sheet.
  await page.goto('/site');
  const truth = page.waitForResponse((r) => r.url().endsWith('/api/checks') && r.request().method() === 'POST', { timeout: 60_000 });
  await act(titleBlock(page), W.check, 'en').click();
  const exact = (await (await truth).json()) as CheckRun;
  const centre = (hull: [number, number][]) => [hull.reduce((a, p) => a + p[0], 0) / hull.length, hull.reduce((a, p) => a + p[1], 0) / hull.length] as const;
  const fromPhoto = new Map<string, readonly [number, number]>(run.marks.map((m) => [m.elementId, centre(m.hull)]));
  const offsets: number[] = [];
  for (const m of exact.marks) {
    const here = fromPhoto.get(m.elementId);
    if (!here) continue;
    const [x, y] = centre(m.hull);
    offsets.push(Math.hypot((here[0] - x) * 1600, (here[1] - y) * 1200));
  }
  offsets.sort((a, b) => a - b);
  const median = offsets[Math.floor(offsets.length / 2)] ?? Number.POSITIVE_INFINITY;
  const worst = offsets[offsets.length - 1] ?? Number.POSITIVE_INFINITY;
  console.log(`photo check outline error: median ${median.toFixed(1)} px, worst ${worst.toFixed(1)} px over ${offsets.length} elements (1600 × 1200 picture)`);
  // The two renderers must agree on what is in view, and on where it is to within a few pixels.
  expect(offsets.length).toBeGreaterThan(0.85 * exact.marks.length);
  expect(median).toBeLessThan(5);

  // The stored check opens in the app like any other. With no model it says so, and it holds no findings.
  await openCheck(page, run.id);
  await expect(page.locator(S.noModelPage)).toBeVisible();
  await expect(page.locator(SEL.main).locator(SEL.stateWhat)).toHaveText(said(W.noModelHead, 'en'));
  await expect(page.locator(SEL.main).locator(S.todo)).toHaveText([said(W.noModelRest, 'en')]);
  expect(run.mode, 'no model looked').toBe('standin');
  expect(run.findings, 'no findings').toEqual([]);

  // The record of the check says how it was made: an uploaded photo.
  await expect(page.locator(S.recordFacts)).toContainText(said(P.sourceUpload, 'en'));

  // A picture with no code in it is refused with a reason, not guessed at.
  const blank = await page.request.post('/api/photo-checks', {
    headers: { 'x-session': session },
    multipart: { meta: JSON.stringify({ projectId: DEMO.project }), photo: { name: 'sheet.png', mimeType: 'image/png', buffer: await readFile(NO_SHEET) } },
  });
  expect(blank.status()).toBeGreaterThanOrEqual(400);
  expect(blank.status()).toBeLessThan(500);
  expect((await blank.json()).message).toMatch(/No QR sheet was found/);
});

for (const lang of LANGS) {
  test(`check a photo: choose one or take a sample view, and one key (${lang})`, async ({ page }) => {
    await chooseLang(page, lang);
    await useSession(page);
    await openUpload(page, lang);
    await expectShell(page, lang);

    // The page is a sheet: its one heading is the page's name, and the tab says the same.
    const main = page.locator(SEL.main);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(said(P.uploadHead, lang));
    await expect(page).toHaveTitle(new RegExp(`^${said(P.uploadHead, lang)}`));

    // The test server has no model, and the page says so before anything is sent: one notice, no sentence after it.
    await expect(page.locator(SEL.notice)).toHaveText(said(W.noModelHead, lang));

    // The sample views: four named controls, one for each sheet, under the virtual site's name.
    await expect(page.locator(S.listHead)).toHaveText(said(W.virtualSite, lang));
    await expect(page.locator(S.viewName)).toHaveText(DEMO.sheets.slice(0, 4));
    await expect(page.locator(S.views).getByRole('button')).toHaveCount(4);
    await expect(main.locator(S.chosen), 'nothing is chosen').toHaveCount(0);

    // One key in the title block: Choose a photo, inked. Nothing is sent before it is used, and "Check this photo" is not there yet.
    await expect(keysOf(page)).toHaveCount(1);
    await expect(act(titleBlock(page), P.choose, lang)).toBeVisible();
    await expect(keysOf(page).first(), 'the one key is the inked, main one').toHaveClass(/(^|\s)key--ink(\s|$)/);
    await expect(act(titleBlock(page), P.checkThis, lang), 'nothing to check yet').toHaveCount(0);
    await expect(page.locator(S.fileInput)).toHaveCount(1);
  });
}

test('a photo chosen shows its picture and asks to be checked, and the sample views step aside', async ({ page }) => {
  await chooseLang(page, 'en');
  await useSession(page);
  await openUpload(page, 'en');

  await page.locator(S.fileInput).setInputFiles(PHOTO);
  const picture = page.getByRole('img', { name: path.basename(PHOTO) });
  await expect(picture, 'the chosen picture is shown').toBeVisible();
  await expect.poll(() => picture.evaluate((el) => (el as HTMLImageElement).naturalWidth), { message: 'the chosen picture has loaded' }).toBeGreaterThan(0);
  await expect(page.locator(S.views), 'the sample views step aside').toHaveCount(0);

  // Two keys now: Choose a photo (paper) to choose another, and Check this photo, inked, last, where the thumb is.
  await expect(keysOf(page)).toHaveCount(2);
  await expectKeyOrder(page);
  const check = act(titleBlock(page), P.checkThis, 'en');
  const another = act(titleBlock(page), P.choose, 'en');
  await expect(check, 'Check this photo is the inked key').toHaveClass(/(^|\s)key--ink(\s|$)/);
  await expect(another, 'Choose a photo is the paper key').not.toHaveClass(/(^|\s)key--ink(\s|$)/);
  const left = await another.boundingBox();
  const right = await check.boundingBox();
  expect(left, 'Choose a photo has a box').not.toBeNull();
  expect(right, 'Check this photo has a box').not.toBeNull();
  expect(right!.x, 'the inked key is to the right of the paper one').toBeGreaterThan(left!.x);
});

for (const lang of LANGS) {
  test(`an uploaded photograph with no model ends on the no-model result (${lang})`, async ({ page }) => {
    await chooseLang(page, lang);
    const session = await useSession(page);
    await holdPhotos(page, 3_000);
    await openUpload(page, lang);
    await page.locator(S.fileInput).setInputFiles(PHOTO);
    await act(titleBlock(page), P.checkThis, lang).click();

    // The wait: the title block carries the timing string and one key, Stop. No sentence, no result yet.
    const block = page.locator(S.waitBlock);
    await expect(block).toBeVisible();
    await expect(block.locator(S.waitString)).toHaveAttribute('role', 'status');
    await expect(block.locator(S.waitString)).toContainText(said(W.checking, lang));
    await expect(block.locator(SEL.key), 'one key').toHaveCount(1);
    await expect(act(block, W.stop, lang)).toBeVisible();
    await expect(page.locator(SEL.resultPage), 'no result yet').toHaveCount(0);

    // Then the stored check, which says that no model is connected and holds no findings.
    await expect(page).toHaveURL(CHECK_URL, { timeout: 60_000 });
    const run = await storedRun(session, checkIdOf(page));
    expect(run.source).toBe('upload');
    expect(run.anchorId).toBe(SHEET);
    expect(run.mode, 'no model looked').toBe('standin');
    expect(run.findings, 'no findings').toEqual([]);

    const main = page.locator(SEL.main);
    await expectShell(page, lang);
    await expect(page.locator(S.noModelPage)).toBeVisible();
    await expect(main.locator(SEL.stateWhat)).toHaveText(said(W.noModelHead, lang));
    await expect(main.locator(S.todo)).toHaveText([said(W.noModelRest, lang)]);
    await expect(main, 'no limit line under the result').not.toContainText(like(P.limitOutline, lang));
    const picture = main.locator(SEL.pic).getByRole('img').first();
    await expect.poll(() => picture.evaluate((el) => (el as HTMLImageElement).naturalWidth), { message: 'the stored photograph has loaded' }).toBeGreaterThan(0);
    await expect(main.locator(SEL.design).first(), 'the design is on the picture').toBeAttached();
    await expect(main.locator(SEL.ringPlate), 'no ring plate').toHaveCount(0);
    await expect(main.locator(SEL.findingRow), 'no row of findings').toHaveCount(0);
    await expect(act(titleBlock(page), P.savePicture, lang), 'the one key saves the picture').toBeVisible();
  });
}

/*
 * FAILED IN CI (round 3, laptop project): after "Check this photo" the address stayed `/a/shanti-a/P1?photo=1` for 60 s. The page is
 * redrawn with the same behaviour (`PhotoCheck.tsx` sends the file, waits, and navigates to the check), so this round is NOT known to
 * remove the cause, and it is not known to be a layout cause: the press may not have started a check, or the check may not have
 * finished, on the laptop project. The first run after this round is read against that line: if the address stays on `?photo=1`
 * again, it is a fault of the product to open, not a selector to change.
 */
test('an uploaded photograph with answers ends on its result', async ({ page }) => {
  await chooseLang(page, 'en');
  const session = await useSession(page);
  await answerNextPhotoCheck(page, MEASURED);
  await openUpload(page, 'en');
  await page.locator(S.fileInput).setInputFiles(PHOTO);
  await act(titleBlock(page), P.checkThis, 'en').click();
  await expect(page).toHaveURL(CHECK_URL, { timeout: 60_000 });

  const run = await storedRun(session, checkIdOf(page));
  expect(run.source).toBe('upload');
  expect(run.model, 'the fixture answered').toBe(FIXTURE_MODEL);
  const counts = tally(run);
  const main = page.locator(SEL.main);
  await expect(page.locator(SEL.resultPage)).toBeVisible();
  await expect(page.locator(S.noModelPage), 'a model answered').toHaveCount(0);

  // The count, and no sentence of limits under the picture.
  const name = counts.need.length === 1 ? said(P.needOne, 'en', { total: counts.total }) : said(W.need, 'en', { n: counts.need.length, total: counts.total });
  await expect(page.locator(SEL.count)).toHaveAttribute('aria-label', name);
  await expect(main, 'no limit line').not.toContainText(like(P.limitOutline, 'en'));

  // The rings: the numbers that need a person, and no other.
  const picture = main.locator(SEL.pic).getByRole('img').first();
  await expect.poll(() => picture.evaluate((el) => (el as HTMLImageElement).naturalWidth), { message: 'the stored photograph has loaded' }).toBeGreaterThan(0);
  const plates = await main.locator(SEL.ringPlate).evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-n'))));
  expect(plates.sort((a, b) => a - b), 'the ring plates are the ones that need a person').toEqual([...counts.need].sort((a, b) => a - b));
});

for (const lang of LANGS) {
  test(`a photo with no sheet in it is refused with what happened and what to do (${lang})`, async ({ page }) => {
    await chooseLang(page, lang);
    const session = await useSession(page);
    const before = await checkIds(page, session);
    await openUpload(page, lang);
    await page.locator(S.fileInput).setInputFiles(NO_SHEET);
    await act(titleBlock(page), P.checkThis, lang).click();

    // What happened is the headline, and what to do is the line under it, in the person's language.
    const main = page.locator(SEL.main);
    await expect(page.locator(SEL.stateWhat)).toHaveText(said(P.refusedHead, lang));
    await expect(page.locator(SEL.stateWhat), 'the sentence is the screen\'s own pair, not the server\'s English').not.toHaveAttribute('lang', /.*/);
    await expect(page.locator(S.todo)).toHaveText([said(P.refusedDo, lang)]);
    await expect(page.locator(SEL.state), 'the refusal is announced').toHaveAttribute('role', 'alert');
    await expect(page.locator(SEL.state)).toBeVisible();
    await expectShell(page, lang);

    // It is a refusal, not a lost connection or a failed check, and it keeps the person on this page.
    for (const other of [P.offline, P.failed]) await expect(main).not.toContainText(said(other, lang));
    await expect(page.locator(SEL.resultPage), 'no result').toHaveCount(0);
    expect(page.url(), 'no check was made').not.toMatch(CHECK_URL);
    expect(page.url()).toContain('photo=1');

    // The keys of the title block: See an example (paper) first, Take another (inked) last.
    await expect(keysOf(page)).toHaveCount(2);
    await expectKeyOrder(page);
    const example = act(titleBlock(page), P.seeExample, lang);
    const take = act(titleBlock(page), P.takeAnother, lang);
    await expect(example).toBeVisible();
    await expect(take).toBeVisible();
    await expect(take, 'Take another is the inked key').toHaveClass(/(^|\s)key--ink(\s|$)/);
    await expect(example, 'See an example is the paper one').not.toHaveClass(/(^|\s)key--ink(\s|$)/);
    const first = await example.boundingBox();
    const last = await take.boundingBox();
    expect(first, 'See an example has a box').not.toBeNull();
    expect(last, 'Take another has a box').not.toBeNull();
    expect(last!.x, 'the inked key is to the right of the paper one').toBeGreaterThan(first!.x);

    // The refused photograph cost nothing and stored nothing.
    expect(await checkIds(page, session), 'the session lists no new check').toEqual(before);
  });
}

test('after a refusal, Take another returns to the choice and See an example to the sample views', async ({ page }) => {
  await chooseLang(page, 'en');
  await useSession(page);
  await openUpload(page, 'en');

  const refuse = async (): Promise<void> => {
    await page.locator(S.fileInput).setInputFiles(NO_SHEET);
    await act(titleBlock(page), P.checkThis, 'en').click();
    await expect(page.locator(SEL.stateWhat)).toHaveText(said(P.refusedHead, 'en'));
  };

  await refuse();
  await act(titleBlock(page), P.takeAnother, 'en').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(said(P.uploadHead, 'en'));
  await expect(page.locator(S.views), 'the sample views are offered again').toBeVisible();
  await expect(act(titleBlock(page), P.checkThis, 'en'), 'nothing is chosen').toHaveCount(0);

  await refuse();
  await act(titleBlock(page), P.seeExample, 'en').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(said(P.uploadHead, 'en'));
  await expect(page.locator(S.listHead), 'focus is on the sample views').toBeFocused();
  await expect(page.locator(S.views)).toBeVisible();
});

test('a sample view can be checked from the upload screen', async ({ page }) => {
  await chooseLang(page, 'en');
  const session = await useSession(page);
  await openUpload(page, 'en');

  const sheet = DEMO.sheets[3];
  const answered = page.waitForResponse((r) => r.url().endsWith('/api/photo-checks') && r.request().method() === 'POST', { timeout: 60_000 });
  await page.locator(S.views).getByRole('button', { name: new RegExp(`^${sheet}`) }).click();
  const response = await answered;
  expect(response.status(), 'POST /api/photo-checks').toBe(201);
  await expect(page).toHaveURL(CHECK_URL, { timeout: 60_000 });

  const run = await storedRun(session, checkIdOf(page));
  expect(run.anchorId, 'the check is from the sample view of this sheet').toBe(sheet);
  expect(run.source).toBe('upload');
  await expect(page.locator(SEL.resultPage)).toBeVisible();
});
