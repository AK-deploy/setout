/**
 * A check from nothing but a photograph. Two ways in, one server. Through the API: the virtual site's view is saved with its QR
 * sheet in it and sent to the photo route, where the server must find the code, place the camera and draw the design itself; the
 * same view checked in the page knows the camera exactly, so its outlines are the truth the server's are held to. Through the
 * upload screen (`/a/shanti-a/P1?photo=1`): what it asks for, the sample views, one action, the wait, the result of an uploaded
 * photograph with no model and with answers, and the refusal of a picture with no sheet in it.
 *
 * Written by reading the finished code (`web/src/ui/capture/PhotoCheck.tsx`, `ProblemBody.tsx`, `web/src/check/photo.ts`,
 * `web/src/lib/api.ts`, `server/photo/route.ts`, `server/photo/check.ts`, `web/src/ui/result/ResultPhone.tsx`, `result/ChecksWide.tsx`)
 * and not run. Every figure is worked out from the record the server stored (`run.view`, `tally`, `numberOf`), never typed.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type { CheckRun } from '../shared/api';
import { DEMO, FIXTURE_MODEL, SAVED_VIEW } from './env';
import { MEASURED } from './fixtures/measured';
import { act, CHECK_URL, chooseLang, expectShell, foot, openCheck, useSession, type Lang } from './helpers';
import { S as FLOW, W as F } from './pins/flow';
import { W as L } from './pins/live';
import { S, W as P } from './pins/photo';
import { W as R } from './pins/result';
import { answerNextPhotoCheck, storedRun, tally } from './seed';
import { SEL } from './selectors';
import { said, W } from './words';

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

/** From the page before the camera to the upload screen, the way a person goes: "Check a photo instead". */
async function openUpload(page: Page, lang: Lang): Promise<void> {
  await page.goto(`/a/${DEMO.project}/${SHEET}`);
  await act(foot(page), L.photoInstead, lang).click();
  await expect(page).toHaveURL(new RegExp(`/a/${DEMO.project}/${SHEET}\\?(.*&)?photo=1`));
  await expect(page.locator(SEL.answer)).toHaveText(said(P.uploadHead, lang));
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

/** The lines of the ink band under the picture of an uploaded photograph, as the finished `limitLines()` rounds them. */
function limitSentences(run: CheckRun, lang: Lang, checked: boolean): string[] {
  const outlineErrorCm = run.view?.outlineErrorCm;
  const atM = run.view?.atM;
  if (outlineErrorCm === undefined || atM === undefined) throw new Error(`Check ${run.id} stored no outline error; an uploaded photograph carries one.`);
  const lines = [said(W.limitOutline, lang, { cm: Math.round(outlineErrorCm), m: Math.round(atM) })];
  if (checked) lines.push(said(W.limitVisual, lang), said(R.limitRepaired, lang));
  return lines;
}

test('the server places a saved view from the code in it, and its outlines match the exact ones', async ({ page }) => {
  // One session for the photo route and the app, so the stored check opens in the app afterwards.
  const session = await useSession(page, 'e2e-photo-session-0001');
  await chooseLang(page, 'en');
  await page.goto('/site');
  await expect(page.getByRole('application', { name: said(F.siteAria, 'en') }).locator(FLOW.siteCanvas)).toBeVisible();
  const download = page.waitForEvent('download');
  await act(page, L.saveView, 'en').click();
  const saved = await download;
  expect(saved.suggestedFilename()).toBe(SAVED_VIEW);
  const photo = await readFile(await saved.path());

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

  // The same view checked in the page: its marks are the exact ones.
  const truth = page.waitForResponse((r) => r.url().endsWith('/api/checks') && r.request().method() === 'POST', { timeout: 60_000 });
  await act(page, W.check, 'en').click();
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

  // The stored check opens in the app like any other. With no model it says so, and it states this photograph's outline error.
  await openCheck(page, run.id);
  await expect(page.locator(SEL.resultNoModel)).toBeVisible();
  await expect(page.locator(SEL.main).locator(SEL.answer)).toHaveText(said(W.noModelHead, 'en'));
  await expect(page.locator(SEL.main).locator(SEL.rest)).toHaveText(said(W.noModelRest, 'en'));
  await expect(page.locator(SEL.main).locator(SEL.limits), 'the lines of the caption band').toHaveText(limitSentences(run, 'en', false));
  expect(run.mode, 'no model looked').toBe('standin');
  expect(run.findings, 'no findings').toEqual([]);

  // On a laptop the list of checks names it as an uploaded photo.
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/checks');
  await expect(page.getByRole('cell', { name: said(P.sourceUpload, 'en'), exact: true }).first()).toBeVisible();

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
  test(`check a photo: what it must show, the sample views, and one action (${lang})`, async ({ page }) => {
    await chooseLang(page, lang);
    await useSession(page);
    await openUpload(page, lang);
    await expectShell(page, lang, 'phone');

    // The heading, and the one sentence on what the photo must show.
    const main = page.locator(SEL.main);
    await expect(main.locator(SEL.answer)).toHaveText(said(P.uploadHead, lang));
    await expect(main.locator(SEL.rest)).toHaveText(said(P.uploadMust, lang));
    await expect(page).toHaveTitle(new RegExp(`^${said(P.uploadHead, lang)}`));

    // The test server has no model, and the page says so before anything is sent.
    await expect(page.locator(SEL.notice)).toHaveText(`${said(W.noModelHead, lang)} ${said(F.willNotLook, lang)}`);

    // The sample views: named after their sheets, under the sentence that they are simulated.
    await expect(page.locator(S.listHead)).toHaveText(said(P.samples, lang));
    await expect(main.getByText(said(W.limitSim, lang), { exact: true }), 'the sample views are said to be simulated').toBeVisible();
    await expect(page.locator(S.viewName)).toHaveText(DEMO.sheets.slice(0, 4));
    await expect(page.locator(S.views).getByRole('button')).toHaveCount(4);

    // One action in the foot band: Choose a photo, the main button. Nothing is sent before it is used.
    const band = foot(page);
    await expect(band.getByText(said(P.choose, lang), { exact: true })).toBeVisible();
    await expect(band.locator(SEL.mainButton), 'one main button').toHaveCount(1);
    await expect(band.locator(SEL.altButton), 'no outlined button').toHaveCount(0);
    await expect(act(band, P.checkThis, lang), 'nothing to check yet').toHaveCount(0);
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

  // The main button checks it; the outlined one, on its left, chooses another.
  const band = foot(page);
  const check = act(band, P.checkThis, 'en');
  const another = band.getByText(said(P.choose, 'en'), { exact: true });
  await expect(check).toBeVisible();
  await expect(check, 'Check this photo is the main button').not.toHaveClass(/(^|\s)btn--alt(\s|$)/);
  await expect(another).toBeVisible();
  await expect(another, 'Choose a photo is the outlined one').toHaveClass(/(^|\s)btn--alt(\s|$)/);
  const left = await another.boundingBox();
  const right = await check.boundingBox();
  expect(left, 'Choose a photo has a box').not.toBeNull();
  expect(right, 'Check this photo has a box').not.toBeNull();
  expect(right!.x, 'the main button is to the right of the outlined one').toBeGreaterThan(left!.x);
});

for (const lang of LANGS) {
  test(`an uploaded photograph with no model ends on the no-model result (${lang})`, async ({ page }) => {
    await chooseLang(page, lang);
    const session = await useSession(page);
    await holdPhotos(page, 3_000);
    await openUpload(page, lang);
    await page.locator(S.fileInput).setInputFiles(PHOTO);
    await act(foot(page), P.checkThis, lang).click();

    // The wait: what is being done, the way out, and the picture that was sent. It names no count: the server chooses the elements.
    await expect(page.locator(FLOW.waitLine)).toHaveText(said(F.waitSecond, lang));
    await expect(page.locator(FLOW.waitLine)).toHaveAttribute('role', 'status');
    await expect(act(foot(page), F.stopWaiting, lang)).toBeVisible();
    await expect(page.getByRole('progressbar', { name: said(F.running, lang) })).toBeVisible();
    await expect(page.locator(SEL.resultPage), 'no result yet').toHaveCount(0);

    // Then the stored check, which says that no model is connected and holds no findings.
    await expect(page).toHaveURL(CHECK_URL, { timeout: 60_000 });
    const run = await storedRun(session, checkIdOf(page));
    expect(run.source).toBe('upload');
    expect(run.anchorId).toBe(SHEET);
    expect(run.mode, 'no model looked').toBe('standin');
    expect(run.findings, 'no findings').toEqual([]);

    const main = page.locator(SEL.main);
    await expectShell(page, lang, 'phone');
    await expect(page.locator(SEL.resultNoModel)).toBeVisible();
    await expect(main.locator(SEL.answer)).toHaveText(said(W.noModelHead, lang));
    await expect(main.locator(SEL.rest)).toHaveText(said(W.noModelRest, lang));
    await expect(main.locator(SEL.limits), 'the lines of the caption band').toHaveText(limitSentences(run, lang, false));
    const picture = main.locator(SEL.pic).getByRole('img').first();
    await expect.poll(() => picture.evaluate((el) => (el as HTMLImageElement).naturalWidth), { message: 'the stored photograph has loaded' }).toBeGreaterThan(0);
    await expect(main.locator(SEL.design).first(), 'the design is on the picture').toBeAttached();
    await expect(main.locator(SEL.ringPlate), 'no ring plate').toHaveCount(0);
    await expect(main.locator(SEL.row), 'no row of findings').toHaveCount(0);
    await expect(act(foot(page), F.savePicture, lang), 'the one button saves the picture').toBeVisible();
  });
}

test('an uploaded photograph with answers shows its own limits', async ({ page }) => {
  await chooseLang(page, 'en');
  const session = await useSession(page);
  await answerNextPhotoCheck(page, MEASURED);
  await openUpload(page, 'en');
  await page.locator(S.fileInput).setInputFiles(PHOTO);
  await act(foot(page), P.checkThis, 'en').click();
  await expect(page).toHaveURL(CHECK_URL, { timeout: 60_000 });

  const run = await storedRun(session, checkIdOf(page));
  expect(run.source).toBe('upload');
  expect(run.model, 'the fixture answered').toBe(FIXTURE_MODEL);
  const counts = tally(run);
  const main = page.locator(SEL.main);
  await expect(page.locator(SEL.resultNoModel), 'a model answered').toHaveCount(0);

  // The count, and what is not claimed.
  await expect(main.locator(SEL.answer)).toHaveText(said(W.need, 'en', { n: counts.need.length, total: counts.total }));
  await expect(main.locator(SEL.rest)).toHaveText(said(W.restRepaired, 'en', { n: counts.same }));

  // The rings: the numbers that need a person, and no other.
  const picture = main.locator(SEL.pic).getByRole('img').first();
  await expect.poll(() => picture.evaluate((el) => (el as HTMLImageElement).naturalWidth), { message: 'the stored photograph has loaded' }).toBeGreaterThan(0);
  const plates = await main.locator(SEL.ringPlate).evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-n'))));
  expect(plates.sort((a, b) => a - b), 'the ring plates are the ones that need a person').toEqual([...counts.need].sort((a, b) => a - b));

  // The caption band: this photograph's outline sentence, then the limit of a visual check.
  const lines = limitSentences(run, 'en', true);
  await expect(main.locator(SEL.limits)).toHaveText(lines);
  expect(lines[0], 'the first line is this photograph\'s own outline sentence').toBe(said(W.limitOutline, 'en', { cm: Math.round(run.view?.outlineErrorCm as number), m: Math.round(run.view?.atM as number) }));
  expect(lines[1]).toBe(said(W.limitVisual, 'en'));
  await expect(main.locator(SEL.quiet).first(), 'the model that answered is named').toContainText(FIXTURE_MODEL);
});

for (const lang of LANGS) {
  test(`a photo with no sheet in it is refused with what happened and what to do (${lang})`, async ({ page }) => {
    await chooseLang(page, lang);
    const session = await useSession(page);
    const before = await checkIds(page, session);
    await openUpload(page, lang);
    await page.locator(S.fileInput).setInputFiles(NO_SHEET);
    await act(foot(page), P.checkThis, lang).click();

    // What happened is the headline, and what to do is the line under it, in the person's language and in the flow of the page.
    const main = page.locator(SEL.main);
    await expect(page.locator(SEL.answer)).toHaveText(said(P.refusedHead, lang));
    await expect(page.locator(SEL.answer), 'the sentence is the screen\'s own pair, not the server\'s English').not.toHaveAttribute('lang', /.*/);
    await expect(page.locator(S.todo)).toHaveText([said(P.refusedDo, lang)]);
    await expect(page.locator(S.problem), 'the refusal is announced').toBeVisible();
    await expectShell(page, lang, 'phone');

    // It is a refusal, not a lost connection or a failed check, and it keeps the person on this page.
    for (const other of [P.offline, P.failed]) await expect(main).not.toContainText(said(other, lang));
    await expect(page.locator(SEL.resultPage), 'no result').toHaveCount(0);
    expect(page.url(), 'no check was made').not.toMatch(CHECK_URL);
    expect(page.url()).toContain('photo=1');

    // The foot band: Take another is the main button, on top; See an example is the outlined one under it.
    const stack = page.locator(SEL.footStack);
    await expect(stack).toBeVisible();
    const controls = stack.getByRole('link').or(stack.getByRole('button'));
    await expect(controls).toHaveCount(2);
    const take = act(stack, P.takeAnother, lang);
    const example = act(stack, P.seeExample, lang);
    await expect(take).toBeVisible();
    await expect(example).toBeVisible();
    await expect(take, 'Take another is the main button').not.toHaveClass(/(^|\s)btn--alt(\s|$)/);
    await expect(example, 'See an example is the outlined one').toHaveClass(/(^|\s)btn--alt(\s|$)/);
    const top = await take.boundingBox();
    const under = await example.boundingBox();
    expect(top, 'Take another has a box').not.toBeNull();
    expect(under, 'See an example has a box').not.toBeNull();
    expect(under!.y, 'the main button is above the outlined one').toBeGreaterThan(top!.y);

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
    await act(foot(page), P.checkThis, 'en').click();
    await expect(page.locator(SEL.answer)).toHaveText(said(P.refusedHead, 'en'));
  };

  await refuse();
  await act(foot(page), P.takeAnother, 'en').click();
  await expect(page.locator(SEL.answer)).toHaveText(said(P.uploadHead, 'en'));
  await expect(page.locator(S.views), 'the sample views are offered again').toBeVisible();
  await expect(act(foot(page), P.checkThis, 'en'), 'nothing is chosen').toHaveCount(0);

  await refuse();
  await act(foot(page), P.seeExample, 'en').click();
  await expect(page.locator(SEL.answer)).toHaveText(said(P.uploadHead, 'en'));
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
  await expect(page.locator(SEL.main).locator(SEL.limits).first()).toHaveText(limitSentences(run, 'en', false)[0] as string);
});
