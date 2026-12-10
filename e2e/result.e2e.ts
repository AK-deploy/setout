/**
 * The result of a check on a phone (`/checks/:id`, 360 x 800, touch), in each state: an uploaded photograph with five to review, the
 * hard case where part was not assessed, nothing to review, and one that needs a person. Written by reading the finished code
 * (`web/src/ui/result/ResultSheet.tsx`, `ResultParts.tsx`, `sheet-words.ts`, `model.ts`, `web/src/ui/draw/RingLayer.tsx`,
 * `RunPicture.tsx`, `web/src/ui/kit/Cut.tsx`, `TitleBlock.tsx`) and not run.
 *
 * The count is the heading: a numeral, "of {total}" and "need a person" beside it, and the whole sentence as its name. A pass is an
 * eye with a screen-reader name and its number; no sentence on the page says what it did not check, no line says how the picture was
 * placed, and the model, the seconds and the rupees are on the Details sheet. Every figure is worked out from the record the test
 * seeded (`tally`, `numberOf`), never typed. No scale bar is drawn on any screen.
 */
import { expect, test, type Page } from '@playwright/test';
import type { CheckRun } from '../shared/api';
import type { Finding } from '../shared/findings';
import { FIXTURE_MODEL } from './env';
import { HARD, HARD_REVIEW } from './fixtures/hard';
import { ALL_PASS, MEASURED, REVIEW_ORDER } from './fixtures/measured';
import { act, chooseLang, expectShell, openCheck, shownName, titleBlock, type Lang } from './helpers';
import { S, W } from './pins/result';
import { numberOf, seedPhotoCheck, tally, type AnswerSet } from './seed';
import { SEL } from './selectors';
import { like, OUTCOME, said, W as SHARED } from './words';

test.use({ viewport: { width: 360, height: 800 }, hasTouch: true });

const LANGS: readonly Lang[] = ['en', 'hi'];
const DEVANAGARI_DIGIT = /[०-९]/;
const langName = (lang: Lang): string => (lang === 'en' ? 'English' : 'Hindi');

/** Seeds a check from `set`, opens its result in `lang`, and waits for the count. */
async function openResult(page: Page, set: AnswerSet, lang: Lang, session?: string): Promise<{ run: CheckRun; session: string }> {
  await chooseLang(page, lang);
  const seeded = await seedPhotoCheck(page, set, session);
  await openCheck(page, seeded.run.id);
  await expect(page.locator(SEL.count)).toBeVisible();
  await expectShell(page, lang);
  return seeded;
}

/** The outcome word of a finding as a plate's name ends with it: lower case in English, as written in Hindi. */
function outcomeWord(status: Finding['status'], lang: Lang): string {
  const word = said(OUTCOME[status], lang);
  return lang === 'en' ? word.toLowerCase() : word;
}

/** A plate's name for a screen reader: the number first, the outcome last ('19, Column B3, second floor, not built'). */
function expectPlateName(name: string | null, finding: Finding, lang: Lang): void {
  expect(name, `the plate of finding ${finding.n} has a name`).not.toBeNull();
  expect(name!.startsWith(`${finding.n}, `), `"${name}" starts with the number ${finding.n}`).toBe(true);
  expect(name!.endsWith(`, ${outcomeWord(finding.status, lang)}`), `"${name}" ends with the outcome`).toBe(true);
}

/** The numbers of the rows of the list, in the order the page shows them. */
async function rowNumbers(page: Page): Promise<number[]> {
  return page.locator(SEL.findingRow).evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-n'))));
}

/** The picture's ring plates: their numbers, addresses and names, in the order drawn. */
async function ringsOf(page: Page): Promise<{ n: number; href: string | null; name: string | null }[]> {
  return page.locator(SEL.ringPlate).evaluateAll((els) => els.map((el) => ({ n: Number(el.getAttribute('data-n')), href: el.getAttribute('href'), name: el.getAttribute('aria-label') })));
}

/** The groups of the list as the finding's own status makes them, in the order of `order`: one group for each outcome, first seen first. */
function groupsOf(run: CheckRun, order: readonly number[]): { status: Finding['status']; items: number[] }[] {
  const groups: { status: Finding['status']; items: number[] }[] = [];
  for (const n of order) {
    const status = run.findings.find((f) => f.n === n)!.status;
    const group = groups.find((g) => g.status === status);
    if (group) group.items.push(n);
    else groups.push({ status, items: [n] });
  }
  return groups;
}

/**
 * The count is the heading: one h1 whose name is the whole sentence, the numeral at 112 px, and "of {total}" and "need a person"
 * beside it. With one it is the singular.
 */
async function expectCount(page: Page, lang: Lang, n: number, total: number): Promise<void> {
  const name = n === 1 ? said(W.needOne, lang, { total }) : said(SHARED.need, lang, { n, total });
  const heading = page.getByRole('heading', { level: 1, name, exact: true });
  await expect(heading, 'one heading, named with the whole sentence').toHaveCount(1);
  await expect(page.getByRole('heading', { level: 1 }), 'one h1 on the sheet').toHaveCount(1);
  await expect(page.locator(SEL.count)).toHaveAttribute('aria-label', name);
  await expect(page.locator(S.countNumber)).toHaveText(String(n));
  expect(await page.locator(S.countNumber).evaluate((el) => getComputedStyle(el).fontSize), 'the numeral is a poster numeral').toBe('112px');
  const words = page.locator(S.countWord);
  await expect(words).toHaveCount(2);
  await expect(words.nth(0)).toHaveText(said(W.of, lang, { total }));
  await expect(words.nth(1)).toHaveText(said(n === 1 ? W.needsTail : W.needTail, lang));
}

/** What the result no longer says: a rest sentence, a limit line, a quiet line, a model, seconds, rupees, a confidence figure, a scale bar. */
async function expectNoInternals(page: Page, run: CheckRun, lang: Lang): Promise<void> {
  await expect(page.locator(SEL.page).getByText(/sign.off|अंतर नहीं/), 'no sentence about what a pass is not').toHaveCount(0);
  const main = page.locator(SEL.main);
  await expect(main, 'no model name').not.toContainText(FIXTURE_MODEL);
  await expect(main, 'no seconds').not.toContainText(/\d+\s?s\b/);
  await expect(main, 'no rupees').not.toContainText('₹');
  await expect(main, 'no confidence figure').not.toContainText(/\d\s?%/);
  await expect(main, 'no limit line').not.toContainText(like(W.limitOutline, lang));
  await expect(page.locator(SEL.page), 'no middle dot').not.toContainText('·');
  await expect(page.locator(SEL.scaleBar)).toHaveCount(0);
  expect(run.findings.length).toBeGreaterThan(0);
}

/** The two rows of the list that stand whole above the title block before any scrolling. */
async function twoRowsAboveTitleBlock(page: Page): Promise<void> {
  await page.evaluate(() => window.scrollTo(0, 0));
  const block = await titleBlock(page).boundingBox();
  expect(block, 'the title block has a box').not.toBeNull();
  for (const i of [0, 1]) {
    const box = await page.locator(SEL.findingRow).nth(i).boundingBox();
    expect(box, `row ${i + 1} has a box`).not.toBeNull();
    expect(box!.y + box!.height, `row ${i + 1} ends above the title block`).toBeLessThanOrEqual(block!.y + 0.5);
  }
}

/** The title block: the job, its place, the camera position as its mark, and the one inked key with the worst plate. */
async function expectTitleBlock(page: Page, run: CheckRun, lang: Lang, worst: number): Promise<void> {
  const block = titleBlock(page);
  await expect(block.locator(SEL.tbTitle)).toHaveText(shownName(run.projectName));
  await expect(block.locator(SEL.tbSub)).toHaveText(said(W.jobPlace, lang));
  await expect(block.locator(SEL.tbMark)).toHaveText(run.anchorId);
  await expect(block.getByRole('img', { name: said(W.viewMark, lang, { id: run.anchorId }), exact: true })).toHaveCount(1);
  await expect(block.locator(SEL.key), 'one key in the title block').toHaveCount(1);
  const key = block.locator(SEL.inkKey);
  await expect(key).toHaveCount(1);
  await expect(key).toContainText(said(W.startWith, lang));
  await expect(key.locator(SEL.plate)).toHaveText(String(worst));
  await expect(key).toHaveAttribute('href', new RegExp(`/checks/${run.id}\\?n=${worst}$`));
  await expect(block.getByText(said(W.checkAgain, lang), { exact: true }), 'Check again is not in the title block').toHaveCount(0);
}

/**
 * The list: one group for each outcome with its count, the rows in review order, and in each row the plate, the name, the place and a
 * key plan that is only a drawing. A row is a link to its finding, named as the plate of the finding's strip.
 */
async function expectList(page: Page, run: CheckRun, lang: Lang, order: readonly number[]): Promise<void> {
  const groups = groupsOf(run, order);
  const heads = page.locator(SEL.groupHead);
  await expect(heads).toHaveCount(groups.length);
  await expect(page.locator(S.groupCount)).toHaveCount(groups.length);
  for (const [i, g] of groups.entries()) {
    await expect(heads.nth(i)).toContainText(said(OUTCOME[g.status], lang));
    await expect(page.locator(S.groupCount).nth(i)).toHaveText(String(g.items.length));
  }
  expect(await rowNumbers(page), 'the rows follow the groups in review order').toEqual(groups.flatMap((g) => g.items));
  await expect(page.locator(S.rowPlate)).toHaveCount(order.length);
  await expect(page.locator(S.rowName)).toHaveCount(order.length);
  await expect(page.locator(S.rowPlan), 'a key plan in each row').toHaveCount(order.length);
  await expect(page.locator(S.rowPlan).first(), 'the key plan is decoration').toHaveAttribute('aria-hidden', 'true');
  for (const [i, n] of groups.flatMap((g) => g.items).entries()) {
    const row = page.locator(SEL.findingRow).nth(i);
    const finding = run.findings.find((f) => f.n === n)!;
    await expect(row).toHaveAttribute('data-n', String(n));
    await expect(row).toHaveAttribute('href', new RegExp(`/checks/${run.id}\\?n=${n}$`));
    expectPlateName(await row.getAttribute('aria-label'), finding, lang);
    await expect(row.locator(SEL.plate)).toHaveText(String(n));
    await expect(row.locator(SEL.tag), 'no outcome tag in a row: the group says it').toHaveCount(0);
  }
}

/** Each ring plate on the picture is a link to its finding, named as the row of the same finding; a finding that cannot be judged has a broken plate. */
async function expectRings(page: Page, run: CheckRun, lang: Lang, need: readonly number[]): Promise<void> {
  const rings = await ringsOf(page);
  expect(rings.map((r) => r.n).sort((a, b) => a - b), 'one ring plate for each number that needs a person').toEqual([...need].sort((a, b) => a - b));
  const rowNames = new Map(await page.locator(SEL.findingRow).evaluateAll((els) => els.map((el) => [Number(el.getAttribute('data-n')), el.getAttribute('aria-label')] as const)));
  for (const ring of rings) {
    expect(ring.href, `plate ${ring.n} leads to its finding`).toMatch(new RegExp(`/checks/${run.id}\\?n=${ring.n}$`));
    expectPlateName(ring.name, run.findings.find((f) => f.n === ring.n)!, lang);
    expect(ring.name, `plate ${ring.n} is named as the strip names it`).toBe(rowNames.get(ring.n));
  }
  const cannot = run.findings.filter((f) => f.status === 'cannot_judge').length;
  await expect(page.locator(S.ringCannot), 'a broken plate for each finding that cannot be judged').toHaveCount(cannot);
}

test.describe('an uploaded photograph: the count, the picture with rings, the list, and where to start', () => {
  for (const lang of LANGS) {
    test(`measured, ${langName(lang)}`, async ({ page }) => {
      const { run } = await openResult(page, MEASURED, lang);
      const { need, notAssessed, same, total } = tally(run);
      expect(need.length, 'the fixture has five that need a person').toBe(REVIEW_ORDER.length);
      expect(notAssessed, 'the measured check leaves nothing not assessed').toBe(0);
      expect(need.length + notAssessed + same).toBe(total);
      const order = REVIEW_ORDER.map((id) => numberOf(run, id));

      // the heading is the count, and nothing says what a pass is not
      await expect(page.locator(SEL.resultPage)).toHaveCount(1);
      await expectCount(page, lang, need.length, total);
      await expectNoInternals(page, run, lang);

      // the row of what was seen built: the eye with its whole sentence as its name, the number, two words; it opens by kind
      await expect(page.locator(SEL.seenRow)).toHaveCount(1);
      const eye = page.locator(S.seenEye);
      await expect(eye).toHaveCount(1);
      await expect(eye).toHaveAttribute('role', 'img');
      await expect(eye).toHaveAttribute('aria-label', said(SHARED.seenName, lang));
      await expect(page.locator(S.seenNumber)).toHaveText(String(same));
      await expect(page.locator(S.seenOpen)).toHaveText(`${same} ${said(W.seenBuilt, lang)}`);
      await expect(page.locator(S.seenOpen)).toHaveAttribute('aria-expanded', 'false');
      await expect(page.locator(S.seenBody)).toHaveCount(0);
      await expect(page.locator(S.naFold), 'nothing was left unassessed').toHaveCount(0);

      // the picture has loaded, is named for its view, and rings only what needs a person; each plate is a link
      const image = page.locator(SEL.pic).getByRole('img').first();
      await expect.poll(() => image.evaluate((el) => (el as HTMLImageElement).naturalWidth), { message: 'the stored photograph has loaded' }).toBeGreaterThan(0);
      await expect(image).toHaveAttribute('alt', new RegExp(`${run.anchorId} ${said(W.whereP1, lang)}`));
      await expectRings(page, run, lang, need);
      await expect(page.locator(S.ringCannot), 'no plate is broken: nothing here cannot be judged').toHaveCount(0);

      // the switch under the picture: two cells, the site chosen, the drawing off
      const group = page.getByRole('radiogroup', { name: said(W.pictureGroup, lang), exact: true });
      await expect(group).toHaveCount(1);
      await expect(page.locator(S.pictureSwitch).locator(SEL.cutCell)).toHaveCount(2);
      await expect(group.getByRole('radio', { name: said(W.uploadSite, lang), exact: true })).toHaveAttribute('aria-checked', 'true');
      await expect(group.getByRole('radio', { name: said(SHARED.drawing, lang), exact: true })).toHaveAttribute('aria-checked', 'false');
      await expect(page.locator(SEL.design)).toHaveCount(0);

      // the list, in review order, worst first
      await expectList(page, run, lang, order);
      expect(await rowNumbers(page)).toEqual(order);
      await twoRowsAboveTitleBlock(page);

      // the passes open from their row and close again
      await page.locator(S.seenOpen).click();
      await expect(page.locator(S.seenOpen)).toHaveAttribute('aria-expanded', 'true');
      await expect(page.locator(S.seenBody)).toBeVisible();
      await page.locator(S.seenOpen).click();
      await expect(page.locator(S.seenOpen)).toHaveAttribute('aria-expanded', 'false');

      // Details is the last row of the page, after the list
      const details = page.locator(SEL.detailsRow);
      await expect(details).toHaveCount(1);
      await expect(details).toHaveText(said(SHARED.details, lang));
      await expect(details).toHaveAttribute('href', new RegExp(`/checks/${run.id}\\?view=record$`));
      const last = await page.locator(SEL.findingRow).last().boundingBox();
      const end = await details.boundingBox();
      expect(last, 'the last row has a box').not.toBeNull();
      expect(end, 'the Details row has a box').not.toBeNull();
      expect(end!.y, 'Details comes after the last row').toBeGreaterThanOrEqual(last!.y + last!.height - 0.5);

      // the title block: the job, its place, the view, and one inked key to the worst
      await expectTitleBlock(page, run, lang, order[0]!);

      if (lang === 'hi') await expect(page.locator('body')).not.toContainText(DEVANAGARI_DIGIT);
    });
  }
});

test.describe('the hard case keeps what was not assessed apart', () => {
  for (const lang of LANGS) {
    test(`hard, ${langName(lang)}`, async ({ page }) => {
      const { run } = await openResult(page, HARD, lang);
      const { need, notAssessed, same, total } = tally(run);
      const calls = run.firstLooks;
      expect(calls, 'the hard case stores its first-look calls').toBeDefined();
      expect(need.length, 'the hard case needs a person for the eleven it names').toBe(HARD_REVIEW.length);
      expect(notAssessed, 'the hard case leaves some elements not assessed').toBeGreaterThan(0);
      expect(same, 'the hard case has some seen built').toBeGreaterThan(0);
      expect(need.length + notAssessed + same, 'the three counts add up to the total').toBe(total);
      expect(total, 'the total is every element of the view').toBe(run.marks.length);
      expect(need.length, 'what needs a person is a part of the view, not the whole').toBeLessThan(total);

      // the count is the eleven, never the whole view and never the not assessed added in
      await expectCount(page, lang, need.length, total);
      await expectNoInternals(page, run, lang);

      // one row for what was not assessed: its number and words, the reasons, the way to check again; closed
      const row = page.locator(S.naRow);
      await expect(row).toHaveCount(1);
      await expect(row).toHaveText(said(SHARED.notAssessed, lang, { n: notAssessed }));
      await expect(row).toHaveAttribute('aria-expanded', 'false');
      await expect(page.locator(S.naNumber)).toHaveText(String(notAssessed));
      await expect(page.locator(S.naLink), 'the names are behind the plus').toHaveCount(0);

      const why = page.locator(S.naWhy);
      if (calls && calls.failed > 0) await expect(why.first()).toHaveText(said(W.notAssessedCalls, lang, { f: calls.failed, c: calls.calls }));
      for (const failure of new Set((run.modelFailures ?? []).map((m) => m.message))) await expect(why.filter({ hasText: failure })).toHaveCount(1);

      const again = act(page.locator(S.naFold), W.checkAgain, lang);
      await expect(again).toHaveCount(1);
      await expect(again).toHaveClass(/(^|\s)key(\s|$)/);
      await expect(again).toHaveAttribute('href', `/a/${run.projectId}/${run.anchorId}`);
      await expect(titleBlock(page).getByText(said(W.checkAgain, lang), { exact: true }), 'Check again is not in the title block').toHaveCount(0);

      // the three numbers on the screen are the three of the record, and they add up
      const onScreen = {
        need: Number(await page.locator(S.countNumber).innerText()),
        notAssessed: Number(await page.locator(S.naNumber).innerText()),
        same: Number(await page.locator(S.seenNumber).innerText()),
      };
      expect(onScreen).toEqual({ need: need.length, notAssessed, same });
      expect(onScreen.need + onScreen.notAssessed + onScreen.same).toBe(total);

      // rings only for what needs a person; the three that cannot be judged are broken on the picture and dashed in the list
      const order = HARD_REVIEW.map((id) => numberOf(run, id));
      const cannot = run.findings.filter((f) => f.status === 'cannot_judge').map((f) => f.n);
      expect(cannot.length, 'the hard case has three that cannot be judged').toBe(3);
      await expectRings(page, run, lang, need);
      await expect(page.locator(S.ringCannot)).toHaveCount(cannot.length);
      await expect(page.locator(SEL.findingRow).locator(SEL.plateCj)).toHaveCount(cannot.length);

      // the list: the outcomes as heads, not built first and cannot judge after, each with its count, in review order
      const groups = groupsOf(run, order);
      expect(groups.length, 'several outcomes, so the list has heads').toBeGreaterThan(1);
      expect(groups.at(-1)!.status, 'cannot judge is the last head').toBe('cannot_judge');
      await expect(page.locator(SEL.groupHead).first()).toContainText(said(W.notBuilt, lang));
      await expect(page.locator(SEL.groupHead).last()).toContainText(said(W.cannotJudge, lang));
      await expectList(page, run, lang, order);
      await twoRowsAboveTitleBlock(page);

      // the names behind the plus: each is a link to its finding, once
      await row.click();
      await expect(row).toHaveAttribute('aria-expanded', 'true');
      const links = page.locator(S.naLink);
      await expect(links).toHaveCount(notAssessed);
      const notAssessedNumbers = run.findings.filter((f) => f.status === 'not_assessed').map((f) => f.n);
      expect(await links.evaluateAll((els) => els.map((el) => el.getAttribute('href')))).toEqual(notAssessedNumbers.map((n) => expect.stringMatching(new RegExp(`/checks/${run.id}\\?n=${n}$`))));
      await expect(page.locator(S.naFold).locator(SEL.plate), 'a name, not a plate').toHaveCount(0);

      // the passes stay behind their own row
      await expect(page.locator(S.seenOpen)).toHaveText(`${same} ${said(W.seenBuilt, lang)}`);
      await expect(page.locator(S.seenOpen)).toHaveAttribute('aria-expanded', 'false');

      // the title block still leads to the worst
      await expectTitleBlock(page, run, lang, order[0]!);

      if (lang === 'hi') await expect(page.locator('body')).not.toContainText(DEVANAGARI_DIGIT);
    });
  }
});

test.describe('nothing needs a person is not a sign-off', () => {
  for (const lang of LANGS) {
    test(`nothing needs a person: the count is 0 and the pass still says what it did not check, ${langName(lang)}`, async ({ page }) => {
      const { run } = await openResult(page, ALL_PASS, lang);
      const { need, notAssessed, same, total } = tally(run);
      expect(need, 'nothing needs a person').toEqual([]);
      expect(notAssessed).toBe(0);
      expect(same).toBe(total);

      await expect(page.locator(S.none)).toHaveCount(1);
      await expectCount(page, lang, 0, total);
      await expectNoInternals(page, run, lang);

      // the eye carries what the pass did not check, for a screen reader; no visible sentence says it
      const eye = page.locator(S.seenEye);
      await expect(eye).toHaveCount(1);
      await expect(eye).toHaveAttribute('aria-label', said(SHARED.seenName, lang));
      await expect(page.locator(S.seenOpen)).toHaveText(`${total} ${said(W.seenBuilt, lang)}`);
      const text = await page.locator(SEL.page).innerText();
      expect(text, 'no visible sentence about position, size or a sign-off').not.toMatch(/Position|sign.off|जगह और साइज़/);

      // no ring, no list, and no mark that reads as an approval
      await expect(page.locator(SEL.ringPlate)).toHaveCount(0);
      await expect(page.locator(SEL.findingRow)).toHaveCount(0);
      await expect(page.locator(SEL.groupHead)).toHaveCount(0);
      await expect(page.locator(SEL.main)).not.toContainText(/[✓✔☑]/);

      // every pass is still reachable, behind its row
      await expect(page.locator(S.seenOpen)).toHaveAttribute('aria-expanded', 'false');
      await page.locator(S.seenOpen).click();
      await expect(page.locator(S.seenBody)).toBeVisible();

      // the one key is to check another view, not to start or to report
      const block = titleBlock(page);
      await expect(block.locator(SEL.key), 'one key in the title block').toHaveCount(1);
      const another = act(block, W.checkAnother, lang);
      await expect(another).toHaveCount(1);
      await expect(another).toHaveClass(/(^|\s)key--ink(\s|$)/);
      await expect(another).toHaveAttribute('href', `/a/${run.projectId}/${run.anchorId}`);
      await expect(block.getByText(said(W.startWith, lang)), 'no start key').toHaveCount(0);

      if (lang === 'hi') await expect(page.locator('body')).not.toContainText(DEVANAGARI_DIGIT);
    });
  }
});

/**
 * The all-pass set with one named miss. The view is read from the server: one element in view that has a "missing" row in the
 * measured fixture's table is made a miss, and the check is made again in the same session.
 */
async function oneMissSet(page: Page): Promise<{ set: AnswerSet; session: string; elementId: string }> {
  const probe = await seedPhotoCheck(page, ALL_PASS);
  const res = await page.request.get(`/api/projects/${probe.run.projectId}`);
  expect(res.status(), `GET /api/projects/${probe.run.projectId}`).toBe(200);
  const project = (await res.json()) as { elements: { id: string; kind: string }[] };
  const kindOf = new Map(project.elements.map((e) => [e.id, e.kind]));
  const pick = probe.run.marks.find((m) => MEASURED.table[`${kindOf.get(m.elementId)}/missing`] !== undefined);
  if (!pick) throw new Error(`No element in view ${probe.run.anchorId} has a "missing" row in the fixture's table.`);
  const key = `${kindOf.get(pick.elementId)}/missing`;
  const row = MEASURED.table[key];
  if (!row) throw new Error(`The fixture has no table row for ${key}`);
  const set: AnswerSet = {
    ...ALL_PASS,
    name: 'one miss, P2',
    named: { [pick.elementId]: { status: 'missing', confidence: 0.9, note: 'nothing at this position inside the outline', secondLook: 'agreed' } },
    table: { [key]: row },
  };
  return { set, session: probe.session, elementId: pick.elementId };
}

test.describe('one needs a person', () => {
  for (const lang of LANGS) {
    test(`the sentence is the singular, ${langName(lang)}`, async ({ page }) => {
      await chooseLang(page, lang);
      const { set, session, elementId } = await oneMissSet(page);
      const { run } = await openResult(page, set, lang, session);
      const { need, total } = tally(run);
      expect(need, 'one finding needs a person').toEqual([numberOf(run, elementId)]);
      await expectCount(page, lang, 1, total);
      if (lang === 'en') await expect(page.locator(SEL.count)).not.toContainText(/\bneed a person\b/);
      await expect(page.locator(SEL.ringPlate)).toHaveCount(1);
      await expect(page.locator(SEL.findingRow)).toHaveCount(1);
      await expectTitleBlock(page, run, lang, need[0]!);
    });
  }
});

test.describe('a result never calls a pass a match', () => {
  const states: readonly [string, AnswerSet][] = [
    ['measured', MEASURED],
    ['hard', HARD],
    ['all pass', ALL_PASS],
  ];
  for (const [name, set] of states) {
    test(`${name}: no "match" in English`, async ({ page }) => {
      await openResult(page, set, 'en');
      await expect(page.locator(SEL.main)).not.toContainText(/\bmatch(es|ed)?\b/i);
      await expect(page.locator(SEL.head)).not.toContainText(/\bmatch(es|ed)?\b/i);
      await expect(titleBlock(page)).not.toContainText(/\bmatch(es|ed)?\b/i);
    });
  }
});

test.describe('the Drawing view prints the picture grey and lays the outline over it', () => {
  for (const lang of LANGS) {
    test(`the Drawing view prints the picture grey and lays the outline over it, ${langName(lang)}`, async ({ page }) => {
      await openResult(page, MEASURED, lang);
      const group = page.getByRole('radiogroup', { name: said(W.pictureGroup, lang), exact: true });
      const site = group.getByRole('radio', { name: said(W.uploadSite, lang), exact: true });
      const drawing = group.getByRole('radio', { name: said(SHARED.drawing, lang), exact: true });
      const picture = page.locator(SEL.pic);

      // the site first: the photograph in colour, no outline
      await expect(site).toHaveAttribute('aria-checked', 'true');
      await expect(picture.locator(S.greyPicture)).toHaveCount(0);
      await expect(page.locator(SEL.design)).toHaveCount(0);

      // the Drawing: the photograph grey, the outline over it, the plates still links
      await drawing.click();
      await expect(drawing).toHaveAttribute('aria-checked', 'true');
      await expect(site).toHaveAttribute('aria-checked', 'false');
      await expect(picture.locator(S.greyPicture)).toHaveCount(1);
      await expect(page.locator(SEL.design)).toHaveCount(1);
      await expect(page.locator(SEL.design)).toBeVisible();
      expect(await picture.locator(S.greyPicture).evaluate((el) => getComputedStyle(el).filter), 'the photograph is printed in grey').toContain('grayscale');
      await expect(page.locator(SEL.ringPlate)).toHaveCount(REVIEW_ORDER.length);

      // the site again: back as it was
      await site.click();
      await expect(site).toHaveAttribute('aria-checked', 'true');
      await expect(picture.locator(S.greyPicture)).toHaveCount(0);
      await expect(page.locator(SEL.design)).toHaveCount(0);
    });
  }
});
