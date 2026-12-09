/**
 * The main path, as the test server truly is: no AI model is connected. A check made on the virtual site says so and shows no
 * findings; the wait says what is happening and can be left; and with answers completed by the test (`answerNextCheck`) the same
 * check has rings, the list worst first and the scorecard. The last test is the list of checks, and a second browser that cannot
 * open one. Written by reading the finished code (`web/src/ui/VirtualSite.tsx`, `capture/`, `result/ResultPhone.tsx`,
 * `result/Scorecard.tsx`, `result/ChecksPhone.tsx`, `Checks.tsx`) and not run.
 *
 * Every figure is worked out from the record (`tally`, `numberOf`, the reply's marks and view), never typed. Decisions, the issue
 * and the report are in finding.e2e.ts and sending.e2e.ts; the start page, the language and erasing are in shell.e2e.ts and
 * start.e2e.ts; the model viewer is in model.e2e.ts.
 */
import { expect, test, type Page } from '@playwright/test';
import type { CheckMeta, CheckRun } from '../shared/api';
import type { FindingStatus } from '../shared/findings';
import { DEMO, FIXTURE_MODEL } from './env';
import { MEASURED, PLANTED, REVIEW_ORDER } from './fixtures/measured';
import { act, CHECK_URL, chooseLang, expectShell, foot, runSiteCheck, useSession, type Lang } from './helpers';
import { S, W as F } from './pins/flow';
import { answerNextCheck, numberOf, seedPhotoCheck, tally } from './seed';
import { SEL } from './selectors';
import { like, OUTCOME, RETIRED, said, W, type Pin } from './words';

test.describe.configure({ mode: 'serial', timeout: 120_000 });
test.use({ viewport: { width: 360, height: 800 }, hasTouch: true });

const LANGS: readonly Lang[] = ['en', 'hi'];

/** What was planted at each element the fixture passes, which is what the scorecard names when the check misses it. */
const STORY: Readonly<Record<string, Pin>> = {
  'COL-S0-C2': F.storyColGround,
  'BM-S1-C2-C3': F.storyBeamFront,
  'COL-S1-A4': F.storyColFirst,
  'GRD-S1-A4-B4': F.storyGuardA4,
  'WAL-S0-A2-A3': F.storyWallRear,
  'STB-S2-A1': F.storyStarterA1,
};

/** The outcomes that flag a deviation: a planted defect with one of these was caught. */
const DEVIATIONS: readonly FindingStatus[] = ['missing', 'shifted', 'different'];

/** The lines of the ink band under the picture of a virtual-site check, as the finished `limitLines()` rounds them. */
function limitSentences(run: CheckRun, lang: Lang, checked: boolean): string[] {
  const lines = [said(W.limitSim, lang)];
  const { view } = run;
  if (view?.photoErrorCm !== undefined) lines.push(said(W.limitSimExact, lang, { cm: Math.round(view.photoErrorCm), m: Math.round(view.atM) }));
  if (checked) lines.push(said(W.limitVisual, lang), said(F.limitRepaired, lang));
  return lines;
}

/** The numbers of the marks the page sent, read from the multipart body of its request. */
function marksSent(body: Buffer): number {
  const text = body.toString('latin1');
  const at = text.indexOf('name="meta"');
  if (at < 0) throw new Error('The check was sent with no "meta" part.');
  const start = text.indexOf('\r\n\r\n', at) + 4;
  const end = text.indexOf('\r\n--', start);
  return (JSON.parse(text.slice(start, end)) as CheckMeta).marks.length;
}

/** Holds the answer to the next check for `ms`, and writes down how many marks the page sent. */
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
    // The page may have stopped waiting by now.
    await route.continue().catch(() => undefined);
  });
  return sent;
}

/** The seconds a timer text says, whichever the language. */
function secondsOf(text: string | null): number {
  const digits = /\d+/.exec(text ?? '');
  if (!digits) throw new Error(`No seconds in "${text}"`);
  return Number(digits[0]);
}

/** On the virtual site, presses the check button and returns what the server answered. The page then ends on `/checks/<id>`. */
async function checkOnSite(page: Page, lang: Lang): Promise<CheckRun> {
  await page.goto('/site');
  await expect(page.getByRole('application', { name: said(F.siteAria, lang) })).toBeVisible();
  const answered = page.waitForResponse((r) => r.url().endsWith('/api/checks') && r.request().method() === 'POST', { timeout: 60_000 });
  await act(page, W.check, lang).click();
  const response = await answered;
  expect(response.status(), 'POST /api/checks').toBe(201);
  const run = (await response.json()) as CheckRun;
  await expect(page).toHaveURL(CHECK_URL, { timeout: 45_000 });
  return run;
}

/** What a check made with no model shows: the answer, the picture with the design on it, the limits, and nothing to review. */
async function expectNoModel(page: Page, run: CheckRun, lang: Lang): Promise<void> {
  const main = page.locator(SEL.main);
  await expect(page.locator(SEL.resultNoModel)).toBeVisible();
  await expect(main.locator(SEL.answer)).toHaveText(said(W.noModelHead, lang));
  await expect(main.locator(SEL.rest)).toHaveText(said(W.noModelRest, lang));
  await expect(main.locator(SEL.limits), 'the lines of the caption band').toHaveText(limitSentences(run, lang, false));
  await expect(main.locator(SEL.design).first(), 'the design is on the picture').toBeAttached();
  await expect(main.locator(SEL.ringPlate), 'no ring plate').toHaveCount(0);
  await expect(main.locator(SEL.row), 'no row of findings').toHaveCount(0);
  await expect(main.locator(SEL.score), 'no scorecard').toHaveCount(0);
  await expect(main, 'no confidence').not.toContainText(said(F.confidence, lang));
  await expect(main, 'no count of what needs a person').not.toContainText(said(F.needTail, lang));
  const controls = foot(page).getByRole('link').or(foot(page).getByRole('button'));
  await expect(controls, 'one control in the foot band').toHaveCount(1);
  await expect(act(foot(page), F.savePicture, lang), 'the one button saves the picture').toBeVisible();
}

/** The numbers an attribute of each element of a list names, in the order the page draws them. */
async function dataN(page: Page, selector: string): Promise<number[]> {
  return page.locator(selector).evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-n'))));
}

/** What a check with answers shows on the phone, apart from the scorecard: the count, the rings, the list worst first. */
async function expectAnswers(page: Page, run: CheckRun, lang: Lang): Promise<void> {
  const main = page.locator(SEL.main);
  const counts = tally(run);
  const order = REVIEW_ORDER.map((id) => numberOf(run, id));
  await expect(page.locator(SEL.resultPage)).toBeVisible();
  await expect(page.locator(SEL.resultNoModel), 'a model answered').toHaveCount(0);

  await expect(main.locator(SEL.answer)).toHaveText(said(W.need, lang, { n: counts.need.length, total: counts.total }));
  await expect(main.locator(SEL.rest)).toHaveText(said(W.restRepaired, lang, { n: counts.same }));
  await expect(main.locator(SEL.limits), 'the lines of the caption band').toHaveText(limitSentences(run, lang, true));
  await expect(main.locator(SEL.quiet).first(), 'the model that answered is named').toContainText(FIXTURE_MODEL);

  // The rings: the numbers that need a person, and no other.
  const plates = await dataN(page, SEL.ringPlate);
  expect([...plates].sort((a, b) => a - b), 'the ring plates are the ones that need a person').toEqual([...counts.need].sort((a, b) => a - b));

  // The list: worst first, each one not built.
  await expect(main.locator(SEL.listHead)).toContainText(said(F.worstFirst, lang));
  await expect(main.locator(SEL.listHead)).toContainText(said(F.secondLook, lang));
  expect(await dataN(page, SEL.row), 'the rows are in review order').toEqual(order);
  await expect(main.locator(SEL.rowOut)).toHaveText(order.map(() => like(OUTCOME.missing, lang)));
  await expect(act(foot(page), F.startWorst, lang, { n: order[0] as number }), 'the one button starts with the worst').toBeVisible();

  // The design is drawn on the picture only when asked for.
  await expect(main.locator(SEL.design)).toHaveCount(0);
  await act(main, F.showDrawing, lang).click();
  await expect(main.locator(SEL.design).first()).toBeAttached();
}

/** How the check did against what was planted, worked out from the findings the reply holds. */
function scoreOf(run: CheckRun): { planted: number; caught: number; missed: number; nj: number; fa: number; missedIds: string[] } {
  const inView = PLANTED.filter((id) => run.marks.some((m) => m.elementId === id));
  const byElement = new Map(run.findings.map((f) => [f.elementId, f]));
  let caught = 0;
  let nj = 0;
  const missedIds: string[] = [];
  for (const id of inView) {
    const f = byElement.get(id);
    if (!f) throw new Error(`The planted element ${id} is in view but has no finding in check ${run.id}.`);
    if (DEVIATIONS.includes(f.status)) caught += 1;
    else if (f.status === 'as_designed') missedIds.push(id);
    else nj += 1;
  }
  const fa = run.findings.filter((f) => !PLANTED.includes(f.elementId) && DEVIATIONS.includes(f.status)).length;
  return { planted: inView.length, caught, missed: missedIds.length, nj, fa, missedIds };
}

for (const lang of LANGS) {
  test(`a check on the virtual site with no model says so and shows no findings (${lang})`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await chooseLang(page, lang);
    await useSession(page);
    await page.goto('/site');
    await expectShell(page, lang, 'phone');

    // The picture, the notice that it is simulated, and that no model will look at it.
    const view = page.getByRole('application', { name: said(F.siteAria, lang) });
    await expect(view).toBeVisible();
    await expect(view.locator(S.siteCanvas)).toBeVisible();
    await expect(page.locator(SEL.main).locator(SEL.limits)).toHaveText([said(W.limitSim, lang), said(W.limitVisual, lang)]);
    await expect(page.locator(SEL.notice)).toHaveText(`${said(W.noModelHead, lang)} ${said(F.willNotLook, lang)}`);

    // Stepping to another spot, looking round with the keyboard and stepping back must not break the view.
    const spot = page.getByLabel(said(F.whereToStand, lang));
    const [first, second] = DEMO.sheets;
    await spot.selectOption(second);
    await view.focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowUp');
    await spot.selectOption(first);
    await expect(view.locator(S.siteCanvas)).toBeVisible();

    const answered = page.waitForResponse((r) => r.url().endsWith('/api/checks') && r.request().method() === 'POST', { timeout: 60_000 });
    await act(page, W.check, lang).click();
    const response = await answered;
    expect(response.status(), 'POST /api/checks').toBe(201);
    const run = (await response.json()) as CheckRun;

    // The check is made from two pictures, each element carries its outline, and with no model there is nothing else.
    expect(run.mode, 'no model looked').toBe('standin');
    expect(run.findings, 'no findings').toEqual([]);
    expect(Object.keys(run.images).sort()).toEqual(['design', 'photo']);
    expect(run.marks.length).toBeGreaterThan(40);
    for (const mark of run.marks) expect(mark.hull.length).toBeGreaterThanOrEqual(3);
    expect([run.width, run.height]).toEqual([1600, 1200]);

    await expect(page).toHaveURL(CHECK_URL, { timeout: 45_000 });
    await expectShell(page, lang, 'phone');
    await expectNoModel(page, run, lang);

    // The check is stored: a reload shows the same.
    await page.reload();
    await expectShell(page, lang, 'phone');
    await expectNoModel(page, run, lang);
    expect(errors).toEqual([]);
  });
}

for (const lang of LANGS) {
  test(`the wait says what is happening and can be left (${lang})`, async ({ page }) => {
    await chooseLang(page, lang);
    await useSession(page);
    const sent = await holdChecks(page, 20_000);
    await page.goto('/site');
    await expect(page.getByRole('application', { name: said(F.siteAria, lang) })).toBeVisible();
    await act(page, W.check, lang).click();

    // What is being done, with the number of elements that were sent, announced as a status.
    await expect.poll(() => sent.marks, { message: 'the check reached the server' }).toBeGreaterThan(0);
    const n = sent.marks as number;
    const line = page.locator(S.waitLine);
    await expect(line).toHaveText(`${said(F.waitWhat, lang, { n })} ${said(F.waitSecond, lang)}`);
    await expect(line).toHaveAttribute('role', 'status');
    await expect(page.getByRole('progressbar', { name: said(F.running, lang) })).toBeVisible();

    // The seconds are text, and they grow.
    const timer = page.locator(S.timer);
    const before = secondsOf(await timer.textContent());
    await expect.poll(async () => secondsOf(await timer.textContent()), { timeout: 10_000, message: 'the seconds grow' }).toBeGreaterThan(before);

    // The band says what a past check took where it is known, and never a made-up range.
    const band = foot(page);
    await expect(band).toContainText(said(F.oneMeasured, lang));
    await expect(band).not.toContainText(/\b20\b.{0,12}\b60\b/);

    // The way out is the outlined button; leaving says what happened, and a second press returns to the view.
    const stop = act(band, F.stopWaiting, lang);
    await expect(stop).toHaveClass(/(^|\s)btn--alt(\s|$)/);
    await stop.click();
    await expect(page.locator(S.refused)).toContainText(said(F.stopped, lang));
    await expect(page.locator(S.refused)).toContainText(said(F.mayFinish, lang));
    await expect(act(foot(page), F.checks, lang), 'the check may still finish and appear in Checks').toBeVisible();
    await act(foot(page), F.checkAgain, lang).click();

    await expect(page.locator(S.looking)).toBeVisible();
    await expect(act(page, W.check, lang), 'the check button is back').toBeVisible();
    await expect(page.locator(SEL.resultPage), 'no result').toHaveCount(0);
    expect(page.url(), 'still on the virtual site').not.toMatch(CHECK_URL);
  });
}

test('under reduced motion the one moving line stands still', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await chooseLang(page, 'en');
  await useSession(page);
  await holdChecks(page, 10_000);
  await page.goto('/site');
  await expect(page.getByRole('application', { name: said(F.siteAria, 'en') })).toBeVisible();
  await act(page, W.check, 'en').click();
  await expect(page.getByRole('progressbar', { name: said(F.running, 'en') })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length), { message: 'animations running while the check waits' })
    .toBe(0);
});

for (const lang of LANGS) {
  test(`with answers, the virtual site's result has rings, the list worst first and the scorecard (${lang})`, async ({ page }) => {
    await chooseLang(page, lang);
    await useSession(page);
    await answerNextCheck(page, MEASURED);
    const run = await checkOnSite(page, lang);
    expect(run.mode, 'the test completed the answers').toBe('live');
    expect(run.model).toBe(FIXTURE_MODEL);

    await expectShell(page, lang, 'phone');
    await expectAnswers(page, run, lang);

    // The scorecard: the sentence with this view's own numbers, the misses named with what was planted, no pass called a match.
    // Which defects are in view depends on the spot; the fixture names eight elements and the answer fails if one is not in view.
    const score = scoreOf(run);
    expect(score.caught, 'the five that the fixture flags are planted, so they are caught').toBe(REVIEW_ORDER.length);
    const card = page.locator(SEL.main).locator(SEL.score);
    await expect(card).toBeVisible();
    const { missedIds, ...numbers } = score;
    await expect(card).toContainText(said(F.scoreLine, lang, numbers));
    if (missedIds.length > 0) await expect(card).toContainText(said(F.missedSummary, lang, { n: missedIds.length }));
    for (const id of missedIds) {
      const story = STORY[id];
      if (!story) throw new Error(`The check missed the planted element ${id}, which the fixture passes but flow.ts has no story for.`);
      await expect(card, `the miss at ${id} is named`).toContainText(said(story, lang));
    }
    await expect(card, 'a pass is never called a match').not.toContainText(/match/i);
    for (const word of RETIRED) await expect(card).not.toContainText(word);

    // After a reload the result is the same, and the scorecard is gone: nothing stores what was planted in view.
    await page.reload();
    await expectShell(page, lang, 'phone');
    await expectAnswers(page, run, lang);
    await expect(page.locator(SEL.main).locator(SEL.score), 'no scorecard after a reload').toHaveCount(0);
  });
}

for (const lang of LANGS) {
  test(`the Checks page lists this browser's checks, and another browser cannot open one (${lang})`, async ({ page, browser, baseURL }) => {
    await chooseLang(page, lang);
    const session = await useSession(page);

    // A fresh session has no checks.
    await page.goto('/checks');
    await expect(page.locator(SEL.stateWhat)).toHaveText(said(F.noChecks, lang));
    await expect(page.locator(SEL.state)).toContainText(said(F.noChecksDo, lang));
    await expect(act(page, F.tryVirtualSite, lang)).toBeVisible();

    // One check from a photograph with answers, and one from the virtual site with no model.
    const seeded = await seedPhotoCheck(page, MEASURED, session);
    const siteId = await runSiteCheck(page, lang);
    const made = [seeded.run.id, siteId];
    const counts = tally(seeded.run);
    const decided = seeded.run.findings.filter((f) => f.decision !== undefined).length;

    await page.goto('/checks');
    await expectShell(page, lang, 'phone');
    await expect(page.locator(SEL.checksSum)).toHaveText(said(F.checksTop, lang, { n: made.length, m: counts.need.length }));
    const rows = page.locator(SEL.checkRow);
    await expect(rows).toHaveCount(made.length);

    // The newest first: the check with no model says so and has no count.
    await expect(rows.nth(0)).toHaveAttribute('href', new RegExp(`/checks/${siteId}$`));
    await expect(rows.nth(0).locator(S.rowCount)).toHaveText(said(F.noModelRow, lang));
    await expect(rows.nth(0)).toContainText(said(F.madeVirtual, lang));
    await expect(rows.nth(0)).not.toContainText(said(F.needTail, lang));

    // The one from the photograph: its sheet, that it came from a photo, and what is left.
    await expect(rows.nth(1)).toHaveAttribute('href', new RegExp(`/checks/${seeded.run.id}$`));
    await expect(rows.nth(1).locator(S.rowSheet)).toContainText(seeded.run.anchorId);
    await expect(rows.nth(1)).toContainText(said(F.madePhoto, lang));
    await expect(rows.nth(1).locator(S.rowCount)).toHaveText(said(F.needDecided, lang, { need: counts.need.length, done: decided }));
    await expect(rows.nth(1)).not.toContainText(said(F.noModelRow, lang));

    // The foot band's one button is the day report.
    const controls = foot(page).getByRole('link').or(foot(page).getByRole('button'));
    await expect(controls).toHaveCount(1);
    await expect(act(foot(page), F.dayReport, lang)).toBeVisible();

    // A row leads to its check.
    await rows.nth(1).click();
    await expect(page).toHaveURL(new RegExp(`/checks/${seeded.run.id}$`));
    await expect(page.locator(SEL.main).locator(SEL.answer)).toHaveText(said(W.need, lang, { n: counts.need.length, total: counts.total }));

    // Another browser has its own session: the same address says the check is not there for it, and shows no result.
    const other = await browser.newContext({ ...(baseURL ? { baseURL } : {}), viewport: { width: 360, height: 800 }, hasTouch: true });
    try {
      const stranger = await other.newPage();
      await chooseLang(stranger, lang);
      await stranger.goto(`/checks/${seeded.run.id}`);
      await expect(stranger.locator(SEL.stateWhat)).toHaveText(said(F.notFound, lang));
      await expect(stranger.locator(SEL.state)).toContainText(said(F.onlyThisBrowser, lang));
      await expect(stranger.locator(SEL.resultPage), 'no result').toHaveCount(0);
      await expect(stranger.locator(SEL.row), 'no finding').toHaveCount(0);
    } finally {
      await other.close();
    }
  });
}
