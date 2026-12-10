/**
 * The main path, as the test server truly is: no AI model is connected. A check made on the virtual site says so and shows no
 * findings; the wait is one drawing with one key and can be left; and with answers completed by the test (`answerNextCheck`)
 * the same check has rings, the list worst first, and a scorecard on the Details sheet. The last test is the list of checks
 * (a revision table), and a second browser that cannot open one. Written by reading the finished code
 * (`web/src/ui/VirtualSite.tsx`, `capture/SiteSheet.tsx`, `capture/PlumbWait.tsx`, `draw/StationPlan.tsx`, `draw/WaitString.tsx`,
 * `result/ResultSheet.tsx`, `result/RecordSheet.tsx`, `result/CheckDetails.tsx`, `start/RevisionTable.tsx`, `Checks.tsx`) and not run.
 *
 * Every figure is worked out from the record (`tally`, `numberOf`, the reply's marks and view), never typed. Decisions, the issue
 * and the report are in finding.e2e.ts and sending.e2e.ts; the start page, the language and erasing are in shell.e2e.ts and
 * start.e2e.ts; the model viewer is in model.e2e.ts.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { CheckMeta, CheckRun } from '../shared/api';
import type { FindingStatus } from '../shared/findings';
import { DEMO, FIXTURE_MODEL } from './env';
import { MEASURED, PLANTED, REVIEW_ORDER } from './fixtures/measured';
import { act, CHECK_URL, chooseLang, expectShell, runSiteCheck, shownName, titleBlock, useSession, type Lang } from './helpers';
import { S, W as F } from './pins/flow';
import { answerNextCheck, numberOf, seedPhotoCheck, tally } from './seed';
import { SEL } from './selectors';
import { like, OUTCOME, RETIRED, said, W, type Pin } from './words';

test.describe.configure({ mode: 'serial', timeout: 120_000 });
test.use({ viewport: { width: 360, height: 800 }, hasTouch: true });

const LANGS: readonly Lang[] = ['en', 'hi'];

/** The first station, where every check of this file is made. */
const FIRST = DEMO.sheets[0];

/** What was planted at each element the fixture passes, which is what the Details sheet names when the check misses it. */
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

/** The virtual site's scene, found by its name: the station it is seen from is in the name. */
function scene(page: Page, lang: Lang, id: string): Locator {
  return page.getByRole('application', { name: said(F.sceneName, lang, { id }) });
}

/** The plan of stations: a radio group named by where to stand. */
function plan(page: Page, lang: Lang): Locator {
  return page.getByRole('radiogroup', { name: said(F.whereToStand, lang) });
}

/** One station of the plan, named by its id and its place when the project writes one (`P1, front, left corner`). */
function station(page: Page, lang: Lang, id: string): Locator {
  return plan(page, lang).getByRole('radio', { name: new RegExp(`^${id}, `) });
}

/** The key the title block carries when a check is not out: the one inked key. */
function checkKey(page: Page, lang: Lang): Locator {
  return act(titleBlock(page), W.check, lang);
}

/** The width of an animation or a delay of an element as the page computes it, in milliseconds (the first one named). */
async function animationMs(loc: Locator): Promise<number> {
  return loc.evaluate((el) => {
    const first = getComputedStyle(el).animationDuration.split(',')[0]?.trim() ?? '0s';
    return first.endsWith('ms') ? parseFloat(first) : parseFloat(first) * 1000;
  });
}

/** On the virtual site, presses the check key and returns what the server answered. The page then ends on `/checks/<id>`. */
async function checkOnSite(page: Page, lang: Lang): Promise<CheckRun> {
  await page.goto('/site');
  await expect(scene(page, lang, FIRST)).toBeVisible();
  const answered = page.waitForResponse((r) => r.url().endsWith('/api/checks') && r.request().method() === 'POST', { timeout: 60_000 });
  await checkKey(page, lang).click();
  const response = await answered;
  expect(response.status(), 'POST /api/checks').toBe(201);
  const run = (await response.json()) as CheckRun;
  await expect(page).toHaveURL(CHECK_URL, { timeout: 45_000 });
  return run;
}

/** What a check made with no model shows: the answer, the picture with the design on it, and nothing to review. */
async function expectNoModel(page: Page, lang: Lang): Promise<void> {
  const main = page.locator(SEL.main);
  await expect(page.locator(SEL.resultPage)).toBeVisible();
  await expect(main.locator(SEL.stateWhat)).toHaveText(said(W.noModelHead, lang));
  await expect(main.locator(SEL.state)).toContainText(said(W.noModelRest, lang));
  await expect(main.locator(SEL.design).first(), 'the design is on the picture').toBeAttached();
  await expect(main.locator(SEL.ringPlate), 'no ring plate').toHaveCount(0);
  await expect(main.locator(SEL.findingRow), 'no row of findings').toHaveCount(0);
  await expect(main.locator(SEL.count), 'no count').toHaveCount(0);
  await expect(page.locator(S.pegs), 'no scorecard').toHaveCount(0);
  await expect(titleBlock(page).locator(SEL.key), 'one key in the title block').toHaveCount(1);
}

/** The numbers an attribute of each element of a list names, in the order the page draws them. */
async function dataN(page: Page, selector: string): Promise<number[]> {
  return page.locator(selector).evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-n'))));
}

/** The findings that need a person as the groups of the list draw them: one group for each answer, worst first, with its count. */
function groupsOf(run: CheckRun, order: readonly number[]): { status: FindingStatus; n: number }[] {
  const status = new Map(run.findings.map((f) => [f.n, f.status]));
  const groups: { status: FindingStatus; n: number }[] = [];
  for (const n of order) {
    const s = status.get(n);
    if (!s) throw new Error(`Check ${run.id} has no finding ${n}.`);
    const last = groups[groups.length - 1];
    if (last && last.status === s) last.n += 1;
    else groups.push({ status: s, n: 1 });
  }
  return groups;
}

/** What a check with answers shows on the phone: the count, the rings, the list worst first, the one key. No scorecard and no story. */
async function expectAnswers(page: Page, run: CheckRun, lang: Lang): Promise<void> {
  const main = page.locator(SEL.main);
  const counts = tally(run);
  const order = REVIEW_ORDER.map((id) => numberOf(run, id));
  await expect(page.locator(SEL.resultPage)).toBeVisible();
  await expect(main.locator(SEL.stateWhat), 'a model answered').toHaveCount(0);

  await expect(main.locator(SEL.count)).toHaveAttribute('aria-label', said(W.need, lang, { n: counts.need.length, total: counts.total }));

  // The rings: the numbers that need a person, and no other, each plate a link to its finding.
  const plates = await page.locator(SEL.ringPlate).evaluateAll((els) => els.map((el) => ({ n: Number(el.getAttribute('data-n')), href: el.getAttribute('href') ?? '' })));
  expect(plates.map((p) => p.n).sort((a, b) => a - b), 'the ring plates are the ones that need a person').toEqual([...counts.need].sort((a, b) => a - b));
  for (const p of plates) expect(new URL(p.href, 'http://setout.test').searchParams.get('n'), `ring plate ${p.n} links to its finding`).toBe(String(p.n));

  // The list: worst first, a group for each answer, the rows in review order.
  const groups = groupsOf(run, order);
  const heads = page.locator(SEL.groupHead);
  await expect(heads).toHaveCount(groups.length);
  for (const [i, g] of groups.entries()) {
    await expect(heads.nth(i)).toContainText(like(OUTCOME[g.status], lang));
    await expect(heads.nth(i)).toContainText(String(g.n));
  }
  expect(await dataN(page, SEL.findingRow), 'the rows are in review order').toEqual(order);

  // The one key starts with the worst, with its plate.
  const start = titleBlock(page).locator(SEL.inkKey);
  await expect(start).toHaveCount(1);
  await expect(start).toContainText(said(F.startWith, lang));
  await expect(start).toHaveAttribute('href', new RegExp(`[?&]n=${order[0]}$`));
  await expect(start.locator(SEL.plate)).toHaveText(String(order[0]));

  // What the check did against what was planted is on the Details sheet, and the model is in its record: not here.
  await expect(page.locator(S.peg), 'no peg on the result').toHaveCount(0);
  await expect(main, 'no model named on the result').not.toContainText(FIXTURE_MODEL);
  for (const story of Object.values(STORY)) await expect(main, 'no story on the result').not.toContainText(said(story, lang));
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
    await expectShell(page, lang);

    // The scene: one canvas, named by the station it is seen from.
    const view = scene(page, lang, FIRST);
    await expect(view).toBeVisible();
    await expect(page.locator(S.siteCanvas), 'one canvas').toHaveCount(1);
    await expect(view.locator(S.siteCanvas)).toBeVisible();

    // The floors on the staff, All chosen; the stations to stand on, the first chosen; two keys to turn; no select.
    const staff = page.getByRole('radiogroup', { name: said(F.floors, lang) });
    await expect(staff).toBeVisible();
    await expect(staff.getByRole('radio', { name: said(F.allFloors, lang), exact: true })).toBeChecked();
    await expect(plan(page, lang)).toBeVisible();
    await expect(page.locator(S.station), 'four stations to stand on').toHaveCount(4);
    await expect(station(page, lang, FIRST)).toBeChecked();
    await expect(station(page, lang, FIRST)).toHaveAccessibleName(`${FIRST}, ${said(F.stationWhere, lang)}`);
    await expect(page.locator(S.turnKey)).toHaveCount(2);
    await expect(page.getByRole('button', { name: said(F.turnLeft, lang), exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: said(F.turnRight, lang), exact: true })).toBeVisible();
    await expect(page.getByRole('combobox'), 'no select').toHaveCount(0);

    // The title block: the sheet, the project, the mark of the station, and the one inked key.
    const block = titleBlock(page);
    await expect(page.locator(SEL.tbTitle)).toHaveText(said(W.virtualSite, lang));
    await expect(page.locator(SEL.tbSub)).toHaveText(shownName(said(F.siteProject, lang)));
    await expect(page.locator(SEL.tbMark)).toHaveText(FIRST);
    await expect(block.locator(SEL.key), 'one key').toHaveCount(1);
    await expect(block.locator(SEL.inkKey)).toHaveCount(1);
    await expect(checkKey(page, lang)).toBeVisible();
    await expect(page.locator(SEL.notice)).toHaveText(said(W.noModelHead, lang));

    // Standing at another station: it is the one chosen, the mark cell follows and the scene is seen from there.
    const second = DEMO.sheets[1];
    await station(page, lang, second).click();
    await expect(station(page, lang, second)).toBeChecked();
    await expect(station(page, lang, FIRST)).not.toBeChecked();
    await expect(page.locator(SEL.tbMark)).toHaveText(second);
    await expect(scene(page, lang, second)).toBeVisible();

    // Looking round with the keyboard and the two keys, and stepping back, must not break the view.
    await scene(page, lang, second).focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowUp');
    await page.getByRole('button', { name: said(F.turnRight, lang), exact: true }).click();
    await page.getByRole('button', { name: said(F.turnLeft, lang), exact: true }).click();
    await station(page, lang, FIRST).click();
    await expect(station(page, lang, FIRST)).toBeChecked();
    await expect(page.locator(SEL.tbMark)).toHaveText(FIRST);
    await expect(scene(page, lang, FIRST).locator(S.siteCanvas)).toBeVisible();

    const answered = page.waitForResponse((r) => r.url().endsWith('/api/checks') && r.request().method() === 'POST', { timeout: 60_000 });
    await checkKey(page, lang).click();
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
    await expectShell(page, lang);
    await expectNoModel(page, lang);

    // The check is stored: a reload shows the same.
    await page.reload();
    await expectShell(page, lang);
    await expectNoModel(page, lang);
    expect(errors).toEqual([]);
  });
}

for (const lang of LANGS) {
  test(`the wait is one drawing and one key, and can be left (${lang})`, async ({ page }) => {
    await chooseLang(page, lang);
    await useSession(page);
    const sent = await holdChecks(page, 20_000);
    await page.goto('/site');
    await expect(scene(page, lang, FIRST)).toBeVisible();
    await checkKey(page, lang).click();
    await expect.poll(() => sent.marks, { message: 'the check reached the server' }).toBeGreaterThan(0);

    // The wait: a status that a screen reader reads, and no digit of time anywhere in it.
    const wait = page.locator(S.wait);
    await expect(wait).toBeVisible();
    await expect(wait).toHaveText(said(W.checking, lang));
    expect(await wait.innerText(), 'no seconds, no word for them').not.toMatch(/\d+\s*s\b|seconds|सेकंड/);
    await expect(page.locator(S.waitString)).toBeAttached();

    // The staff stands still, the turn keys and the plan are gone, and the title block holds the one key: Stop.
    await expect(page.locator(SEL.staff)).toBeVisible();
    expect(await page.locator(SEL.staff).evaluate((el) => (el as HTMLElement).inert), 'the staff is inert').toBe(true);
    await expect(page.locator(S.turnKey)).toHaveCount(0);
    await expect(page.locator(S.stationPlan)).toHaveCount(0);
    const block = titleBlock(page);
    await expect(block.locator(SEL.key), 'one key').toHaveCount(1);
    const stop = act(block, W.stop, lang);
    await expect(stop).toBeVisible();

    // Leaving says what happened and where the check may still appear; the key to try again returns to the stations.
    await stop.click();
    await expect(page.locator(S.refused)).toContainText(said(F.stopped, lang));
    await expect(page.locator(S.refused)).toContainText(said(F.mayFinish, lang));
    await expect(act(titleBlock(page), F.checks, lang), 'the check may still finish and appear in Checks').toBeVisible();
    await act(titleBlock(page), F.checkAgain, lang).click();

    await expect(page.locator(S.stationPlan)).toBeVisible();
    await expect(page.locator(S.station)).not.toHaveCount(0);
    await expect(checkKey(page, lang), 'the check key is back').toBeVisible();
    await expect(page.locator(SEL.resultPage), 'no result').toHaveCount(0);
    expect(page.url(), 'still on the virtual site').not.toMatch(CHECK_URL);
  });
}

test('under reduced motion the bob hangs still and the string still inks', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await chooseLang(page, 'en');
  await useSession(page);
  await holdChecks(page, 10_000);
  await page.goto('/site');
  await expect(scene(page, 'en', FIRST)).toBeVisible();
  await checkKey(page, 'en').click();
  await expect(page.locator(S.wait)).toBeVisible();

  // The bob stands at once: its animation lasts 1 ms, or there is none.
  expect(await animationMs(page.locator(S.bob)), 'the bob does not swing').toBeLessThanOrEqual(1);

  // The string is time, not ornament: it keeps the length its own `--t` gives (SPEC 6.13, the one named exception).
  const string = page.locator(S.waitString);
  const own = await string.evaluate((el) => {
    const t = (el as HTMLElement).style.getPropertyValue('--t').trim();
    return t.endsWith('ms') ? parseFloat(t) : parseFloat(t) * 1000;
  });
  expect(own, 'the string has its own length').toBeGreaterThan(1000);
  expect(Math.abs((await animationMs(string)) - own), 'the string inks over its own length').toBeLessThan(1);
});

for (const lang of LANGS) {
  test(`with answers, the result has rings and the list worst first, and the Details sheet scores the check (${lang})`, async ({ page }) => {
    await chooseLang(page, lang);
    await useSession(page);
    await answerNextCheck(page, MEASURED);
    const run = await checkOnSite(page, lang);
    expect(run.mode, 'the test completed the answers').toBe('live');
    expect(run.model).toBe(FIXTURE_MODEL);

    await expectShell(page, lang);
    await expectAnswers(page, run, lang);

    // The Details sheet: one peg for each planted defect, the tally as the pegs' name, each miss named with what was planted.
    // Which defects are in view depends on the station; the fixture names eight elements and the answer fails if one is not in view.
    const score = scoreOf(run);
    expect(score.caught, 'the five that the fixture flags are planted, so they are caught').toBe(REVIEW_ORDER.length);
    await page.locator(SEL.detailsRow).click();
    await expect(page).toHaveURL(/[?&]view=record/);
    await expect(page.locator(SEL.detailsPage)).toBeVisible();
    const { missedIds, ...numbers } = score;
    await expect(page.locator(S.pegs)).toHaveAttribute('aria-label', said(F.scoreLine, lang, numbers));
    await expect(page.locator(S.peg)).toHaveCount(score.planted);
    await expect(page.locator(SEL.main), 'the record names the model').toContainText(FIXTURE_MODEL);

    // The misses as a set: the order they are listed in is not pinned.
    const expected = missedIds.map((id) => {
      const story = STORY[id];
      if (!story) throw new Error(`The check missed the planted element ${id}, which the fixture passes but flow.ts has no story for.`);
      return said(story, lang);
    });
    const shown = await page.locator(S.missedStory).allInnerTexts();
    expect([...shown].sort(), 'the misses named are the misses').toEqual([...expected].sort());
    const card = page.locator(S.scorecard);
    await expect(card, 'a pass is never called a match').not.toContainText(/match/i);
    for (const word of RETIRED) await expect(card).not.toContainText(word);

    // After a reload nothing stores what was planted in view: the Details sheet has no pegs, and the result is the same.
    await page.reload();
    await expectShell(page, lang);
    await expect(page.locator(SEL.detailsPage)).toBeVisible();
    await expect(page.locator(S.pegs), 'no pegs after a reload').toHaveCount(0);
    await page.goto(`/checks/${run.id}`);
    await expectShell(page, lang);
    await expectAnswers(page, run, lang);
  });
}

for (const lang of LANGS) {
  test(`the Checks page lists this browser's checks, and another browser cannot open one (${lang})`, async ({ page, browser, baseURL }) => {
    await chooseLang(page, lang);
    const session = await useSession(page);

    // A fresh session has a table with its heads and no row; the one key leads to the virtual site.
    await page.goto('/checks');
    await expectShell(page, lang);
    for (const head of [F.when, F.view, F.result]) await expect(page.getByRole('columnheader', { name: said(head, lang), exact: true })).toBeVisible();
    await expect(page.locator(S.checkRow)).toHaveCount(0);
    await expect(page.locator(SEL.tbMark)).toHaveText('0');
    await expect(act(titleBlock(page), W.virtualSite, lang)).toBeVisible();

    // One check from a photograph with answers, and one from the virtual site with no model.
    const seeded = await seedPhotoCheck(page, MEASURED, session);
    const siteId = await runSiteCheck(page, lang);
    const made = [seeded.run.id, siteId];
    const counts = tally(seeded.run);

    await page.goto('/checks');
    await expectShell(page, lang);
    await expect(page.locator(SEL.tbTitle)).toHaveText(said(F.checksTitle, lang));
    await expect(page.locator(SEL.tbMark), 'the mark cell holds the count of checks').toHaveText(String(made.length));
    const rows = page.locator(S.checkRow);
    await expect(rows).toHaveCount(made.length);

    // The newest first: the check with no model has its picture, its view, and a mark that says nothing was checked, with no count.
    const newest = rows.nth(0);
    await expect(newest.locator(S.checkLink)).toHaveAttribute('href', new RegExp(`/checks/${siteId}$`));
    await expect(newest.locator(S.checkThumb)).toBeVisible();
    await expect(newest.getByRole('cell').nth(2).locator(SEL.tag)).toHaveText(FIRST);
    await expect(newest.getByRole('img', { name: said(F.noModelRow, lang) })).toBeVisible();
    await expect(newest.locator(SEL.plate)).toHaveCount(0);

    // The one from the photograph: its picture, its view, a plate with the count that needs a person and the total after it.
    const older = rows.nth(1);
    await expect(older.locator(S.checkLink)).toHaveAttribute('href', new RegExp(`/checks/${seeded.run.id}$`));
    await expect(older.locator(S.checkThumb)).toBeVisible();
    await expect(older.getByRole('cell').nth(2).locator(SEL.tag)).toHaveText(seeded.run.anchorId);
    await expect(older.locator(SEL.plateNb)).toHaveText(String(counts.need.length));
    await expect(older.locator(S.checkOf)).toHaveText(`/ ${counts.total}`);
    await expect(older.getByRole('img', { name: said(F.noModelRow, lang) })).toHaveCount(0);

    // No sentence on the page, and the one key is the day report.
    expect(await page.locator(SEL.main).innerText(), 'no sentence on the list').not.toMatch(/[.।]/);
    await expect(titleBlock(page).locator(SEL.key)).toHaveCount(1);
    await expect(act(titleBlock(page), F.dayReport, lang)).toBeVisible();

    // A row leads to its check.
    await older.locator(S.checkLink).click();
    await expect(page).toHaveURL(new RegExp(`/checks/${seeded.run.id}$`));
    await expect(page.locator(SEL.main).locator(SEL.count)).toHaveAttribute('aria-label', said(W.need, lang, { n: counts.need.length, total: counts.total }));

    // Another browser has its own session: the same address says the check is not there for it, and shows no result.
    const other = await browser.newContext({ ...(baseURL ? { baseURL } : {}), viewport: { width: 360, height: 800 }, hasTouch: true });
    try {
      const stranger = await other.newPage();
      await chooseLang(stranger, lang);
      await stranger.goto(`/checks/${seeded.run.id}`);
      await expect(stranger.locator(SEL.stateWhat)).toHaveText(said(F.notFound, lang));
      await expect(stranger.locator(SEL.state)).toContainText(said(F.onlyThisBrowser, lang));
      await expect(stranger.locator(SEL.resultPage), 'no result').toHaveCount(0);
      await expect(stranger.locator(SEL.findingRow), 'no finding').toHaveCount(0);
    } finally {
      await other.close();
    }
  });
}
