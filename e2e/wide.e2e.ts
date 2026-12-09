/**
 * The wide screens, at 1280 x 720: the result of a check in one frame of two panes with no foot band, the decisions at the foot of
 * the right column, the scorecard of a virtual-site check as a table, one finding's sources beside the JSON a tool returns, and the
 * list of checks as a table. Written by reading the finished code (`web/src/ui/result/ResultWide.tsx`, `OpenFinding.tsx`,
 * `RecordWide.tsx`, `ChecksWide.tsx`, `Scorecard.tsx`, `wide.css`, `web/src/ui/kit/Page.tsx`, `server/mcp/views.ts`) and not run.
 *
 * Every figure is worked out from the record the test seeded (`tally`, `numberOf`, `run.view`, the server's own record of a finding),
 * never typed. Where the finished code differs from the task as first written, the code is followed (see `pins/wide.ts`): the
 * picture has no scale bar, and the model line stands under the picture at the left.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { CheckRun } from '../shared/api';
import type { FindingStatus } from '../shared/findings';
import { FIXTURE_MODEL } from './env';
import { MEASURED, PLANTED, REVIEW_ORDER } from './fixtures/measured';
import { act, CHECK_URL, chooseLang, expectShell, foot, openCheck, runSiteCheck, shownName, useSession, type Lang } from './helpers';
import { S, W } from './pins/wide';
import { answerNextCheck, numberOf, seedPhotoCheck, storedRun, tally } from './seed';
import { SEL } from './selectors';
import { like, OUTCOME, RETIRED, said, W as SHARED, type Pin } from './words';

test.use({ viewport: { width: 1280, height: 720 } });

const LANGS: readonly Lang[] = ['en', 'hi'];
const DEVANAGARI_DIGIT = /[०-९]/;
const langName = (lang: Lang): string => (lang === 'en' ? 'English' : 'Hindi');
const escapeRe = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The rupees as the product writes them: two places under 10, whole rupees grouped in the Indian way from 10. */
const rupeesOf = (value: number): string => `₹${value < 10 ? value.toFixed(2) : Math.round(value).toLocaleString('en-IN')}`;
const secondsOf = (ms: number): string => `${Math.round(ms / 1000)} s`;

/** The clock as the product writes it: "3:42 pm", Latin digits, in both languages. */
const CLOCK = '\\d{1,2}:\\d{2} (?:am|pm)';
const confirmedLine = (lang: Lang): RegExp => new RegExp(`^${like(W.confirmedAt, lang).source.replace('.+?', CLOCK)}$`);

/** Seeds a check from the measured fixture, opens it (with `query`) in `lang`, and waits for the page to be in the wide frame. */
async function openWide(page: Page, lang: Lang, query = ''): Promise<{ run: CheckRun; session: string }> {
  await chooseLang(page, lang);
  const seeded = await seedPhotoCheck(page, MEASURED);
  await openCheck(page, seeded.run.id, query);
  await expectShell(page, lang, 'wide');
  return seeded;
}

/** The numbers of the rows of the list, and which one is marked as the open one, in the order the page shows them. */
async function rowState(page: Page): Promise<{ n: number; current: string | null }[]> {
  return page.locator(SEL.row).evaluateAll((els) => els.map((el) => ({ n: Number(el.getAttribute('data-n')), current: el.getAttribute('aria-current') })));
}

/** The numbers an attribute of each element of a list names, in the order the page draws them. */
async function dataN(page: Page, selector: string): Promise<number[]> {
  return page.locator(selector).evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-n'))));
}

/** The picture's ring plates: their numbers and addresses, in the order drawn. */
async function ringsOf(page: Page): Promise<{ n: number; href: string | null }[]> {
  return page.locator(SEL.ringPlate).evaluateAll((els) => els.map((el) => ({ n: Number(el.getAttribute('data-n')), href: el.getAttribute('href') })));
}

/** The stored photograph has loaded into the picture of the left pane. */
async function pictureLoaded(page: Page): Promise<void> {
  const image = page.locator(SEL.pic).getByRole('img').first();
  await expect.poll(() => image.evaluate((el) => (el as HTMLImageElement).naturalWidth), { message: 'the stored photograph has loaded' }).toBeGreaterThan(0);
}

/** The lines of the band under the picture of an uploaded photograph that a model looked at, as the finished `limitLines()` rounds them. */
function limitSentences(run: CheckRun, lang: Lang): string[] {
  const outlineErrorCm = run.view?.outlineErrorCm;
  const atM = run.view?.atM;
  if (outlineErrorCm === undefined || atM === undefined) throw new Error(`Check ${run.id} stored no outline error; an uploaded photograph carries one.`);
  return [said(SHARED.limitOutline, lang, { cm: Math.round(outlineErrorCm), m: Math.round(atM) }), said(SHARED.limitVisual, lang), said(W.limitRepaired, lang)];
}

/** The standards of a finding as the rule table's line says them: the full names with their brackets taken off, joined by commas. */
function standardsOf(reference: string): string {
  return reference
    .split('; ')
    .filter((x) => x.length > 0)
    .map((x) => x.replace(/\s*\(.*\)$/, ''))
    .join(', ');
}

/** The document does not scroll: the result is one frame. */
async function expectOneFrame(page: Page): Promise<void> {
  const size = await page.evaluate(() => ({
    height: document.documentElement.scrollHeight,
    inner: window.innerHeight,
    width: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(size.height, 'the document is no taller than the window').toBeLessThanOrEqual(size.inner + 1);
  expect(size.width, 'the document is no wider than the window').toBeLessThanOrEqual(size.innerWidth + 1);
}

test('the wide frame starts at 1024 px', async ({ page }) => {
  await chooseLang(page, 'en');
  const { run } = await seedPhotoCheck(page, MEASURED);

  await page.setViewportSize({ width: 1023, height: 720 });
  await openCheck(page, run.id);
  await expect(page.locator(SEL.phone), 'at 1023 px the result is the phone page').toHaveCount(1);
  await expect(page.locator(SEL.wide)).toHaveCount(0);
  await expect(foot(page), 'the phone page has its foot band').toHaveCount(1);

  await page.setViewportSize({ width: 1024, height: 720 });
  await openCheck(page, run.id);
  await expect(page.locator(SEL.wide), 'at 1024 px the result is the wide page').toHaveCount(1);
  await expect(page.locator(SEL.phone)).toHaveCount(0);
  await expect(foot(page), 'the wide page has no foot band').toHaveCount(0);
});

for (const lang of LANGS) {
  test(`the result on a laptop is one frame, ${langName(lang)}`, async ({ page }) => {
    const { run } = await openWide(page, lang);
    const { need, notAssessed, same, total } = tally(run);
    const order = REVIEW_ORDER.map((id) => numberOf(run, id));
    expect(need.length, 'the fixture has five that need a person').toBe(order.length);
    expect(notAssessed, 'the measured check leaves nothing not assessed').toBe(0);
    const worst = order[0] as number;
    const worstFinding = run.findings.find((f) => f.n === worst);
    expect(worstFinding, `finding ${worst}`).toBeDefined();

    // one frame: two panes, no foot band, and the document does not scroll
    await expect(page.locator(SEL.wideResult)).toBeVisible();
    await expect(page.locator(SEL.wide)).toHaveCount(1);
    await expect(page.locator(SEL.widePic)).toHaveCount(1);
    await expect(page.locator(SEL.wideSide)).toHaveCount(1);
    await expect(foot(page), 'no foot band on a wide page').toHaveCount(0);
    await pictureLoaded(page);
    await expect(page.locator(S.evImage)).toHaveCount(2);
    await expectOneFrame(page);

    // the left pane: the header with the sheet, the picture with its rings and plates, the limits, no scale bar, and the model line
    const left = page.locator(SEL.widePic);
    await expect(left.locator(SEL.projectLink)).toHaveText(shownName(run.projectName));
    await expect(left.locator(SEL.place)).toHaveText(`P1 ${said(W.whereP1, lang)}`);
    await expect(left.locator(SEL.header)).not.toContainText('·');
    const rings = (await ringsOf(page)).map((r) => r.n);
    expect([...rings].sort((a, b) => a - b), 'one ring plate for each number that needs a person').toEqual([...need].sort((a, b) => a - b));
    for (const ring of await ringsOf(page)) expect(ring.href, `the plate ${ring.n} leads to its finding`).toMatch(new RegExp(`/checks/${run.id}\\?n=${ring.n}$`));
    await expect(left.locator(SEL.limits), 'the two limit lines, and the repaired build\'s third').toHaveText(limitSentences(run, lang));
    await expect(page.locator(SEL.scaleBar), 'no scale bar is drawn').toHaveCount(0);
    await expect(left.locator(S.quietItem), 'how it was made, the model, the seconds and the rupees').toHaveText([
      said(W.uploaded, lang),
      FIXTURE_MODEL,
      secondsOf(run.durationMs),
      new RegExp(`^${escapeRe('₹')}\\d`),
    ]);
    await expect(left.locator(SEL.quiet)).not.toContainText('·');

    // the right pane: the count, what is not claimed, the list worst first with no groups
    const right = page.locator(SEL.wideSide);
    await expect(right.locator(SEL.answer)).toHaveText(said(SHARED.need, lang, { n: need.length, total }));
    await expect(right.locator(SEL.rest)).toHaveText(said(SHARED.restRepaired, lang, { n: same }));
    await expect(right.locator(SEL.rest)).not.toContainText(like(SHARED.rest, lang));
    await expect(right.locator(SEL.listHead)).toHaveCount(1);
    await expect(right.locator(SEL.listHead)).toContainText(said(W.worstFirst, lang));
    await expect(right.locator(SEL.listHead)).toContainText(said(W.secondLook, lang));
    await expect(right.locator(SEL.group), 'the list is not grouped by outcome').toHaveCount(0);
    const rows = await rowState(page);
    expect(rows.map((r) => r.n), 'the rows are in review order').toEqual(order);

    // the worst is open by default, in its own row; no other row is marked
    expect(rows.filter((r) => r.current === 'true').map((r) => r.n), 'only the worst finding is marked as the open one').toEqual([worst]);
    const open = page.locator(S.openRow);
    await expect(open).toHaveCount(1);
    await expect(page.locator(S.openOutcome)).toHaveText(said(OUTCOME.missing, lang));
    await expect(page.locator(S.openLines), 'the confidence line and what the second look did').toHaveText([
      said(W.confSeen, lang, { band: said(W.bandHigh, lang) }),
      said(W.looksAgree, lang),
    ]);
    for (const i of [1, 2, 3, 4]) {
      const row = page.locator(SEL.row).nth(i);
      await expect(row.locator(SEL.rowOut)).toContainText(said(OUTCOME.missing, lang));
      await expect(row.locator(SEL.rowConf)).toHaveText(said(W.agree, lang));
      await expect(row).toHaveAttribute('href', new RegExp(`/checks/${run.id}\\?n=${order[i]}$`));
    }

    // the open finding: the model's words, then the rule table's, then the way to the record
    const find = page.locator(SEL.wideFinding);
    await expect(find).toHaveCount(1);
    await expect(find).toHaveAttribute('data-outcome', 'missing');
    const saids = find.locator(SEL.said);
    await expect(saids).toHaveCount(2);
    await expect(saids.nth(0).locator(SEL.saidWho)).toHaveText(said(SHARED.saidModel, lang, { model: FIXTURE_MODEL }));
    await expect(saids.nth(0).locator('q')).toHaveText(MEASURED.named['SLB-S1-B2']?.note ?? '');
    await expect(saids.nth(1).locator(SEL.saidWho)).toHaveText(said(SHARED.saidTable, lang));
    await expect(saids.nth(1).locator('b')).toHaveText(said(W.severityHigh, lang));
    await expect(saids.nth(1).locator(S.tableStandard)).toHaveText(standardsOf(worstFinding!.reference));
    await expect(act(find, W.sourcesAndRecord, lang)).toHaveAttribute('href', new RegExp(`/checks/${run.id}\\?n=${worst}&view=record$`));

    // the evidence of the open finding stands in the left pane, under the picture: the site and the drawing, one caption
    await expect(page.locator(S.evCell)).toHaveCount(2);
    await expect(page.locator(S.evTab)).toHaveText([said(W.site, lang), said(W.drawing, lang)]);
    await expect(page.locator(S.evPlate)).toHaveText(String(worst));
    await expect(page.locator(S.evCaption)).toContainText(said(W.ringCaption, lang, { cm: Math.round(run.view?.outlineErrorCm ?? Number.NaN) }));

    // the decisions are at the foot of the right column, "False alarm" to the left of "Confirm", with the line under both
    const acts = page.locator(SEL.wideActs);
    await expect(acts).toHaveCount(1);
    await expect(acts.locator(S.ask)).toHaveText(said(W.personAsk, lang));
    const falseAlarm = acts.locator(SEL.paperButton).filter({ hasText: said(SHARED.falseAlarm, lang) });
    await expect(falseAlarm).toHaveCount(1);
    await expect(falseAlarm.locator(S.buttonSub)).toHaveText(said(SHARED.falseAlarmSub, lang));
    const confirm = act(acts, SHARED.confirm, lang);
    await expect(confirm).toHaveCount(1);
    await expect(acts.locator(S.twoAfter)).toHaveText(said(SHARED.eitherUndone, lang));
    const [alarmBox, confirmBox, actsBox, mainBox, findBox] = await Promise.all([
      falseAlarm.boundingBox(),
      confirm.boundingBox(),
      acts.boundingBox(),
      page.locator(SEL.main).boundingBox(),
      find.boundingBox(),
    ]);
    expect(alarmBox && confirmBox && actsBox && mainBox && findBox, 'the decisions and the column have boxes').toBeTruthy();
    expect(alarmBox!.x, '"False alarm" is to the left of "Confirm"').toBeLessThan(confirmBox!.x);
    expect(actsBox!.y, 'the decisions stand under the open finding').toBeGreaterThanOrEqual(findBox!.y + findBox!.height - 1);
    expect(actsBox!.y + actsBox!.height, 'the decisions end inside the right column').toBeLessThanOrEqual(mainBox!.y + mainBox!.height + 1);
    expect(mainBox!.y + mainBox!.height - (actsBox!.y + actsBox!.height), 'the decisions are at the foot of the right column').toBeLessThanOrEqual(24);

    // nothing is sent from here, and no number is shown for the model's confidence
    await expect(page.locator('body')).not.toContainText(said(SHARED.nothingSent, lang));
    if (worstFinding) {
      for (const shown of new Set([String(worstFinding.confidence), worstFinding.confidence.toFixed(2)])) {
        await expect(page.locator('body'), `the confidence figure ${shown} is not on the page`).not.toContainText(shown);
      }
    }
    if (lang === 'hi') await expect(page.locator('body')).not.toContainText(DEVANAGARI_DIGIT);
  });
}

for (const lang of LANGS) {
  test(`choosing another row opens that finding, ${langName(lang)}`, async ({ page }) => {
    const { run } = await openWide(page, lang);
    const column = numberOf(run, 'COL-S2-B3');
    const rows = await rowState(page);
    const at = rows.findIndex((r) => r.n === column);
    expect(at, 'the column that was not built is one of the rows').toBeGreaterThan(0);

    await page.locator(SEL.row).nth(at).click();
    await expect(page).toHaveURL(new RegExp(`/checks/${run.id}\\?n=${column}$`));
    await expect(page.locator(SEL.wideFinding)).toHaveAttribute('data-outcome', 'missing');
    await expect(page.locator(S.openRow)).toHaveAttribute('data-n', String(column));
    const after = await rowState(page);
    expect(after.filter((r) => r.current === 'true').map((r) => r.n), 'the chosen row is the one marked open').toEqual([column]);
    expect(after.map((r) => r.n), 'the list keeps its order').toEqual(rows.map((r) => r.n));
    await expect(page.locator(S.evPlate), 'the caption of the evidence starts with the chosen plate').toHaveText(String(column));

    // its own words: the model's note, and the rule table's reason for a column
    const find = page.locator(SEL.wideFinding);
    await expect(find.locator(SEL.said).nth(0).locator('q')).toHaveText(MEASURED.named['COL-S2-B3']?.note ?? '');
    await expect(find.locator(SEL.said).nth(1).locator(S.tableWhy)).toHaveText(W.whyColumnMissing[lang]);
    await expect(foot(page)).toHaveCount(0);
    await expectOneFrame(page);
  });
}

/** The address of one finding's decision; POST stores a decision, DELETE takes it off. */
const decisionUrl = (run: CheckRun, n: number): RegExp => new RegExp(`/api/checks/${run.id}/findings/${n}/decision$`);

/** Presses a control and waits for the one request it sends, which the server must answer 200. */
async function press(page: Page, run: CheckRun, n: number, method: 'POST' | 'DELETE', control: Locator): Promise<void> {
  const [response] = await Promise.all([page.waitForResponse((r) => r.request().method() === method && decisionUrl(run, n).test(r.url())), control.click()]);
  expect(response.status(), `${method} the decision of finding ${n}`).toBe(200);
}

for (const lang of LANGS) {
  test(`Confirm, then Undo, in the right column, ${langName(lang)}`, async ({ page }) => {
    const { run, session } = await openWide(page, lang);
    const order = REVIEW_ORDER.map((id) => numberOf(run, id));
    const [n, next] = [order[0] as number, order[1] as number];
    const acts = page.locator(SEL.wideActs);
    await expect(page.locator(S.decided), 'nothing is decided yet').toHaveCount(0);

    // Confirm: the server says 200 and the line says what was decided and when, and never who
    await press(page, run, n, 'POST', act(acts, SHARED.confirm, lang));
    const decided = page.locator(S.decided);
    await expect(decided).toHaveCount(1);
    await expect(decided).toHaveAttribute('data-decided', 'confirmed');
    await expect(decided).toBeFocused();
    await expect(page.locator(S.decidedText)).toHaveText(confirmedLine(lang));
    await expect(decided).not.toContainText(/by you/i);
    await expect(decided).not.toContainText('आपने');
    await expect(act(decided, SHARED.undo, lang), 'Undo is a text button inside the decided line').toHaveCount(1);
    expect((await storedRun(session, run.id)).findings.find((f) => f.n === n)?.decision?.verdict, 'the server stored the decision').toBe('confirmed');

    // the decisions give way to the way on: "Next: {n}" on the left, "Draft the issue" on the right
    await expect(act(acts, SHARED.confirm, lang), 'the decisions are gone').toHaveCount(0);
    await expect(acts.locator(S.ask)).toHaveCount(0);
    const nextLink = act(acts, W.next, lang, { n: next });
    const draft = act(acts, W.draftIssue, lang);
    await expect(nextLink).toHaveAttribute('href', new RegExp(`/checks/${run.id}\\?n=${next}$`));
    await expect(draft).toHaveAttribute('href', new RegExp(`/checks/${run.id}\\?n=${n}&issue=1$`));
    const [nextBox, draftBox] = await Promise.all([nextLink.boundingBox(), draft.boundingBox()]);
    expect(nextBox && draftBox, 'both controls have boxes').toBeTruthy();
    expect(nextBox!.x, '"Next" is to the left of "Draft the issue"').toBeLessThan(draftBox!.x);
    await expect(foot(page)).toHaveCount(0);

    // after a reload it is still decided: the server holds it
    await page.reload();
    await expect(page.locator(SEL.wideFinding)).toBeVisible();
    await expect(page.locator(S.decided)).toHaveAttribute('data-decided', 'confirmed');
    await expect(page.locator(S.decidedText)).toHaveText(confirmedLine(lang));

    // Undo: DELETE says 200, the line is gone, focus is on the page, and the two decisions are back
    await press(page, run, n, 'DELETE', act(page.locator(S.decided), SHARED.undo, lang));
    await expect(page.locator(S.decided)).toHaveCount(0);
    await expect(page.locator(SEL.main), 'focus goes back to the page').toBeFocused();
    await expect(act(acts, SHARED.confirm, lang)).toHaveCount(1);
    await expect(acts.locator(SEL.paperButton).filter({ hasText: said(SHARED.falseAlarm, lang) })).toHaveCount(1);
    await expect(acts.locator(S.twoAfter)).toHaveText(said(SHARED.eitherUndone, lang));
    const after = await storedRun(session, run.id);
    expect(after.findings.filter((f) => f.decision !== undefined), 'the stored record holds no decision').toEqual([]);
  });
}

// The scorecard of a check made on the virtual site

/** What was planted at each element the fixture passes, which is what the scorecard names when the check misses it. */
const STORY: Readonly<Record<string, Pin>> = {
  'COL-S0-C2': W.storyColGround,
  'BM-S1-C2-C3': W.storyBeamFront,
  'COL-S1-A4': W.storyColFirst,
  'GRD-S1-A4-B4': W.storyGuardA4,
  'WAL-S0-A2-A3': W.storyWallRear,
  'STB-S2-A1': W.storyStarterA1,
};

/** The outcomes that flag a deviation: a planted defect with one of these was caught. */
const DEVIATIONS: readonly FindingStatus[] = ['missing', 'shifted', 'different'];

/** How the check did against what was planted, worked out from the findings the server answered with. */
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

/** On the virtual site, presses the check button and returns what the server answered. The page then ends on `/checks/<id>`. */
async function checkOnSite(page: Page, lang: Lang): Promise<CheckRun> {
  await page.goto('/site');
  await expect(act(page, SHARED.check, lang)).toBeVisible();
  const answered = page.waitForResponse((r) => r.url().endsWith('/api/checks') && r.request().method() === 'POST', { timeout: 60_000 });
  await act(page, SHARED.check, lang).click();
  const response = await answered;
  expect(response.status(), 'POST /api/checks').toBe(201);
  const run = (await response.json()) as CheckRun;
  await expect(page).toHaveURL(CHECK_URL, { timeout: 45_000 });
  return run;
}

test.describe('the scorecard as a table, right after a virtual-site check', () => {
  test.describe.configure({ timeout: 120_000 });

  for (const lang of LANGS) {
    test(`${langName(lang)}`, async ({ page }) => {
      await chooseLang(page, lang);
      await useSession(page);
      await answerNextCheck(page, MEASURED);
      const run = await checkOnSite(page, lang);
      expect(run.mode, 'the test completed the answers').toBe('live');
      expect(run.model).toBe(FIXTURE_MODEL);
      await expectShell(page, lang, 'wide');
      await expect(page.locator(SEL.wideResult)).toBeVisible();
      await expect(foot(page)).toHaveCount(0);

      // the picture says it was made on the virtual site, and the list is worst first
      const counts = tally(run);
      const order = REVIEW_ORDER.map((id) => numberOf(run, id));
      await expect(page.locator(S.quietItem).first()).toHaveText(said(W.virtualSite, lang));
      expect((await rowState(page)).map((r) => r.n), 'the rows are in review order').toEqual(order);
      await expect(page.locator(SEL.answer)).toHaveText(said(SHARED.need, lang, { n: counts.need.length, total: counts.total }));

      // the scorecard stands where an open finding would: no finding is open, and no decision is offered
      const score = scoreOf(run);
      expect(score.caught, 'the five that the fixture flags are planted, so they are caught').toBe(REVIEW_ORDER.length);
      const card = page.locator(SEL.wideScore);
      await expect(card).toBeVisible();
      await expect(page.locator(SEL.wideFinding), 'no finding is open under a scorecard').toHaveCount(0);
      await expect(page.locator(SEL.wideActs)).toHaveCount(0);
      await expect(card.locator(S.scoreHead)).toHaveText(said(W.scoreHead, lang));

      // five rows with this view's own numbers
      await expect(card.locator(S.scoreHeads)).toContainText([
        said(W.rowPlanted, lang),
        said(W.rowCaught, lang),
        said(W.rowMissed, lang),
        said(W.rowNotJudged, lang),
        said(W.rowFalseAlarms, lang),
      ]);
      await expect(card.locator(S.scoreNums)).toHaveText([score.planted, score.caught, score.missed, score.nj, score.fa].map(String));
      await expect(card.locator(S.scoreHeads).nth(1).locator(SEL.plate), 'each catch is named by its plate').toHaveCount(score.caught);
      await expect(card.locator(S.scoreHeads).nth(4).locator(SEL.plate), 'each false alarm is named by its plate').toHaveCount(score.fa);

      // each miss is named with what was planted, then the confidence line, and no figure
      const misses = card.locator(S.scoreMisses);
      await expect(misses).toHaveCount(score.missed);
      for (const [i, id] of score.missedIds.entries()) {
        const story = STORY[id];
        if (!story) throw new Error(`The check missed the planted element ${id}, which the fixture passes but pins/wide.ts has no story for.`);
        await expect(misses.nth(i), `the miss at ${id} is named, then the confidence line`).toHaveText(new RegExp(`^${escapeRe(said(story, lang))}\\s+${like(W.confSeen, lang).source}$`));
      }
      const text = await card.innerText();
      expect(text, 'no figure of confidence is on the scorecard').not.toMatch(/\b0[.,]\d{2}\b/);
      expect(text, 'the first build\'s "Passed at" is gone').not.toMatch(/Passed at|पर पास हुई/);
      expect(text, 'a pass is never called a match').not.toMatch(/match/i);
      for (const word of RETIRED) expect(text).not.toContain(word);

      // "Check again" leads back to the virtual site
      const again = act(page.locator(SEL.wideAct), W.checkAgain, lang);
      await expect(again).toHaveCount(1);
      await expect(again).toHaveAttribute('href', '/site');

      // after a reload the scorecard is gone (nothing stores what was planted in view) and the worst finding is open
      await page.reload();
      await expect(page.locator(SEL.wideFinding)).toBeVisible();
      await expect(page.locator(SEL.wideScore), 'no scorecard after a reload').toHaveCount(0);
      expect((await rowState(page)).filter((r) => r.current === 'true').map((r) => r.n)).toEqual([order[0]]);
    });
  }

  test('"Check again" leads to the virtual site', async ({ page }) => {
    const lang: Lang = 'en';
    await chooseLang(page, lang);
    await useSession(page);
    await answerNextCheck(page, MEASURED);
    await checkOnSite(page, lang);
    await expect(page.locator(SEL.wideScore)).toBeVisible();
    await act(page.locator(SEL.wideAct), W.checkAgain, lang).click();
    await expect(page).toHaveURL(/\/site$/);
  });
});

// Sources and record, beside the JSON a tool returns

/** The record as the page sends it: the server's own object for this finding, as an agent receives it. */
async function recordOf(page: Page, session: string, id: string, n: number): Promise<Record<string, unknown>> {
  const res = await page.request.get(`/api/checks/${id}/findings/${n}/record`, { headers: { 'x-session': session } });
  expect(res.status(), `GET the record of finding ${n}`).toBe(200);
  return (await res.json()) as Record<string, unknown>;
}

/** The terms and descriptions of the record's list, as text, in the order shown. */
async function recordRows(page: Page): Promise<Map<string, string>> {
  const pairs = await page.locator(S.recTerm).evaluateAll((els) => els.map((el) => [el.textContent ?? '', el.nextElementSibling?.textContent ?? ''] as const));
  return new Map(pairs);
}

for (const lang of LANGS) {
  test(`sources and record, beside the JSON a tool returns, ${langName(lang)}`, async ({ page }) => {
    const { run, session } = await openWide(page, lang);
    const n = numberOf(run, REVIEW_ORDER[0]);
    const finding = run.findings.find((f) => f.n === n);
    expect(finding, `finding ${n}`).toBeDefined();
    await page.goto(`/checks/${run.id}?n=${n}`);
    await expect(page.locator(SEL.wideFinding)).toBeVisible();

    // the way in: "Sources and record" under the model's and the table's words
    await act(page.locator(SEL.wideFinding), W.sourcesAndRecord, lang).click();
    await expect(page).toHaveURL(new RegExp(`/checks/${run.id}\\?n=${n}&view=record$`));
    await expectShell(page, lang, 'wide');
    await expect(page.locator(SEL.wideRecord)).toBeVisible();
    await expect(foot(page)).toHaveCount(0);

    // the picture's plates lead to the record of each finding, and the one row is the finding of this record
    const rings = await ringsOf(page);
    expect(rings.length, 'one plate for each number that needs a person').toBe(tally(run).need.length);
    for (const ring of rings) expect(ring.href, `the plate ${ring.n} leads to the record of its finding`).toMatch(new RegExp(`\\?n=${ring.n}&view=record$`));
    expect((await rowState(page)).map((r) => [r.n, r.current])).toEqual([[n, 'true']]);

    // the rows: where the finding came from, written from the server's own record
    const record = await recordOf(page, session, run.id, n);
    const sources = (record['sources'] ?? []) as Record<string, unknown>[];
    const photo = sources.find((s) => s['type'] === 'site_photo');
    const schedule = sources.find((s) => s['type'] === 'drawing_schedule');
    expect(photo, 'the record names the photograph as a source').toBeDefined();
    expect(schedule, 'the record names the drawing schedule as a source').toBeDefined();
    const region = photo!['region'] as [number, number, number, number];
    const [x0, y0, x1, y1] = region.map((v) => v.toFixed(3)) as [string, string, string, string];

    await expect(page.locator(S.recSummary)).toHaveText(said(W.sourcesAndRecord, lang));
    await expect(page.locator(S.recMore)).toHaveAttribute('open', /.*/);
    const rows = await recordRows(page);
    const valueOf = (pin: Pin): string => {
      const value = rows.get(said(pin, lang));
      if (value === undefined) throw new Error(`The record shows no row "${said(pin, lang)}"; it shows ${[...rows.keys()].join(', ')}.`);
      return value;
    };
    expect(valueOf(W.recProject)).toBe(`${run.projectId}, ${finding!.elementId}`);
    expect(valueOf(W.recGrid)).toBe(String(schedule!['grid']));
    expect(valueOf(W.recRegion)).toBe(said(W.regionFractions, lang, { x0, x1, y0, y1 }));
    expect(valueOf(W.recPhotoSha)).toBe(run.hashes.photo);
    expect(valueOf(W.recDesignSha)).toBe(run.hashes.design);
    expect(valueOf(W.recModel)).toBe(FIXTURE_MODEL);
    expect(valueOf(W.recTime)).toBe(secondsOf(run.durationMs));
    expect(valueOf(W.recCost)).toBe(rupeesOf(run.costInr));

    // beside it, under its caption, the JSON an agent receives: it parses and equals the server's record
    await expect(page.locator(S.jsonHead)).toHaveText(said(W.sameFinding, lang));
    const json = page.locator(SEL.wideJson);
    await expect(json).toBeVisible();
    await expect(json).toHaveAttribute('lang', 'en');
    expect(JSON.parse(await json.innerText()), 'the JSON on the page is the server\'s record').toEqual(record);
    expect(record['finding_n']).toBe(n);
    expect(record['status']).toBe('missing');

    // the JSON has no frame: no border, no shadow, and no background other than the page's own paper, on it and on what holds it
    const looks = await json.evaluate((el) => {
      const read = (node: Element) => {
        const s = getComputedStyle(node);
        return {
          borders: [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth],
          shadow: s.boxShadow,
          background: s.backgroundColor,
          image: s.backgroundImage,
        };
      };
      const paper = getComputedStyle(document.body).backgroundColor;
      return { paper, pre: read(el), holder: read(el.parentElement as Element) };
    });
    for (const [what, box] of [['the JSON', looks.pre], ['what holds the JSON', looks.holder]] as const) {
      expect(box.borders, `${what} has no border`).toEqual(['0px', '0px', '0px', '0px']);
      expect(box.shadow, `${what} has no shadow`).toBe('none');
      expect(box.image, `${what} has no gradient or picture`).toBe('none');
      expect([looks.paper, 'rgba(0, 0, 0, 0)'], `${what} has no background other than paper`).toContain(box.background);
    }
    await expect(page.locator(S.jsonBox)).toHaveCount(1);

    // "Back" returns to the finding
    const back = act(page.locator(SEL.wideAct), W.back, lang);
    await expect(back).toHaveAttribute('href', new RegExp(`/checks/${run.id}\\?n=${n}$`));
    await back.click();
    await expect(page.locator(SEL.wideFinding)).toBeVisible();
    await expect(page.locator(SEL.wideRecord)).toHaveCount(0);
  });
}

// The list of checks as a table

for (const lang of LANGS) {
  test(`the checks as a table, ${langName(lang)}`, async ({ page }) => {
    await chooseLang(page, lang);
    const session = await useSession(page);

    // one check from a photograph with answers (one decided), then one from the virtual site with no model, which is the newer
    const seeded = await seedPhotoCheck(page, MEASURED, session);
    const first = numberOf(seeded.run, REVIEW_ORDER[0]);
    const decision = await page.request.post(`/api/checks/${seeded.run.id}/findings/${first}/decision`, { headers: { 'x-session': session }, data: { verdict: 'confirmed' } });
    expect(decision.status(), 'the confirmation is stored').toBe(200);
    const siteId = await runSiteCheck(page, lang);
    const photoRun = await storedRun(session, seeded.run.id);
    const siteRun = await storedRun(session, siteId);
    const counts = tally(photoRun);
    const decided = photoRun.findings.filter((f) => f.decision !== undefined).length;
    expect(decided, 'one finding is decided').toBe(1);

    await page.goto('/checks');
    await expectShell(page, lang, 'wide');
    await expect(foot(page)).toHaveCount(0);
    await expect(page.locator(SEL.answer)).toHaveText(said(W.checksTitle, lang));

    // the column heads, and one row for each check, most recent first
    await expect(page.locator(S.listHeads)).toHaveText([W.colSheet, W.colTime, W.colHow, W.colModel, W.colNeed, W.colDecided, W.colTaken, W.colCost].map((pin) => said(pin, lang)));
    const rows = page.locator(S.listRows);
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0).getByRole('link')).toHaveText(siteRun.anchorId);
    await expect(rows.nth(0).getByRole('link')).toHaveAttribute('href', new RegExp(`sel=${siteId}$`));
    await expect(rows.nth(1).getByRole('link')).toHaveText(photoRun.anchorId);
    await expect(rows.nth(1).getByRole('link')).toHaveAttribute('href', new RegExp(`sel=${seeded.run.id}$`));

    // the row of a check with no model says so across its model, count and decided columns, and has no count
    const siteCells = rows.nth(0).getByRole('cell');
    await expect(siteCells).toHaveCount(5);
    await expect(siteCells.nth(1)).toHaveText(said(W.virtualSite, lang));
    await expect(siteCells.nth(2)).toHaveText(said(W.noModelRow, lang));
    await expect(rows.nth(0)).not.toContainText(like(SHARED.need, lang));
    await expect(rows.nth(0)).not.toContainText(FIXTURE_MODEL);

    // the row of the check a model looked at: how made, the model, what needs a person, what is decided, the time, the rupees
    const cells = rows.nth(1).getByRole('cell');
    await expect(cells).toHaveCount(7);
    await expect(cells.nth(0)).toHaveText(/^(?:(?:Today|आज)|\d{1,2} [^\d]+) \d{1,2}:\d{2} (?:am|pm)$/);
    await expect(cells.nth(1)).toHaveText(said(W.uploaded, lang));
    await expect(cells.nth(2)).toHaveText(FIXTURE_MODEL);
    await expect(cells.nth(3)).toHaveText(said(W.ofWords, lang, { n: counts.need.length, total: counts.total }));
    await expect(cells.nth(4)).toHaveText(said(W.ofWords, lang, { n: decided, total: counts.need.length }));
    await expect(cells.nth(5)).toHaveText(secondsOf(photoRun.durationMs));
    await expect(cells.nth(6)).toHaveText(rupeesOf(photoRun.costInr));
    const table = await page.locator(S.listRows).first().evaluate((el) => (el.closest('table') as HTMLElement).innerText);
    for (const word of RETIRED) expect(table, `the table never says "${word}"`).not.toContain(word);

    // the newest is picked, and its picture, its limit and its headline are at the right
    const picked = page.locator(SEL.wideListPicked);
    await expect(picked).toHaveCount(1);
    await expect(picked.getByRole('link')).toHaveAttribute('href', new RegExp(`sel=${siteId}$`));
    await expect(page.locator(S.pickedAnswer)).toHaveText(said(SHARED.noModelHead, lang));
    await expect(page.locator(SEL.rest)).toHaveText(said(SHARED.noModelRest, lang));
    await expect(page.locator(SEL.ringPlate), 'a check with no model has no rings').toHaveCount(0);
    await expect(page.locator(SEL.design).first(), 'the design is drawn on it').toBeAttached();
    await expect(page.locator(S.quietItem), 'no model line for a check that judged nothing').toHaveCount(0);
    const open = act(page.locator(SEL.wideAct), W.openThisCheck, lang);
    await expect(open).toHaveAttribute('href', `/checks/${siteId}`);

    // ?sel= picks that row: its rings, its limit lines, its count, its model line
    await page.goto(`/checks?sel=${seeded.run.id}`);
    await expect(page.locator(SEL.wideListPicked)).toHaveCount(1);
    await expect(page.locator(SEL.wideListPicked).getByRole('link')).toHaveAttribute('href', new RegExp(`sel=${seeded.run.id}$`));
    await expect(page.locator(S.pickedAnswer)).toHaveText(said(SHARED.need, lang, { n: counts.need.length, total: counts.total }));
    await expect(page.locator(SEL.rest)).toHaveText(said(SHARED.restRepaired, lang, { n: counts.same }));
    expect([...(await dataN(page, SEL.ringPlate))].sort((a, b) => a - b), 'one ring plate for each number that needs a person').toEqual([...counts.need].sort((a, b) => a - b));
    await expect(page.locator(SEL.limits)).toHaveText(limitSentences(photoRun, lang));
    await expect(page.locator(S.quietItem)).toHaveText([FIXTURE_MODEL, secondsOf(photoRun.durationMs), rupeesOf(photoRun.costInr)]);
    await expect(page.locator(SEL.wideAct).getByRole('link', { name: said(W.openThisCheck, lang), exact: true })).toHaveAttribute('href', `/checks/${seeded.run.id}`);

    // choosing the other row picks it, and "Open this check" leads to the picked check
    await rows.nth(0).getByRole('link').click();
    await expect(page).toHaveURL(new RegExp(`/checks\\?sel=${siteId}$`));
    await expect(page.locator(SEL.wideListPicked).getByRole('link')).toHaveAttribute('href', new RegExp(`sel=${siteId}$`));
    await rows.nth(1).getByRole('link').click();
    await expect(page).toHaveURL(new RegExp(`/checks\\?sel=${seeded.run.id}$`));
    await act(page.locator(SEL.wideAct), W.openThisCheck, lang).click();
    await expect(page).toHaveURL(new RegExp(`/checks/${seeded.run.id}$`));
    await expect(page.locator(SEL.wideFinding)).toBeVisible();
    if (lang === 'hi') await expect(page.locator('body')).not.toContainText(DEVANAGARI_DIGIT);
  });
}
