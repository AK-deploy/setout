/**
 * One finding open (`/checks/:id?n=<n>`, one sheet at every width, here at 360 x 800 with touch), in each of its states: an element
 * that was not built and is not decided yet, "Cannot judge", a pass opened, "Not assessed", a pass the model was not sure of, and the
 * title block never covering the sheet. Written by reading the finished code (`web/src/ui/result/FindingSheet.tsx`, `PlateStrip.tsx`,
 * `Severity.tsx`, `foot.ts`, `sheet-words.ts`, `text.ts`, `web/src/ui/draw/EvidencePair.tsx`, `KeyPlanView.tsx`) and not run.
 *
 * A finding is a strip of plates, the answer on its own line, the severity mark (or the eye of a pass) beside the key plan, the
 * site and the drawing side by side with a ring on each, the reason, the standards and the row "Details". The model, the
 * confidence and the time are on the Details sheet; no test here looks for them on the face, and several hold that they are not there.
 * The title block holds the name and the floor, the number, and the keys that act.
 *
 * The first describes press no decision: they assert what is offered. The last describe, "deciding", presses the decisions
 * (Confirm, False alarm, Undo) against the real server, each test on its own seeded check, so a decision never leaks into another test.
 * Every figure is worked out from the record the test seeded, never typed: the numbers of the strip from the fixture's review
 * order, the grid reference from the project.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { CheckRun } from '../shared/api';
import type { Finding } from '../shared/findings';
import { FIXTURE_MODEL } from './env';
import { HARD, HARD_REVIEW } from './fixtures/hard';
import { MEASURED, REVIEW_ORDER } from './fixtures/measured';
import { act, chooseLang, expectKeyOrder, expectShell, openCheck, titleBlock, type Lang } from './helpers';
import { S, W } from './pins/finding';
import { underFoot } from './probes';
import { numberOf, seedPhotoCheck, storedRun, tally, type AnswerSet } from './seed';
import { SEL } from './selectors';
import { like, OUTCOME, said, W as SHARED } from './words';

test.use({ viewport: { width: 360, height: 800 }, hasTouch: true });

const LANGS: readonly Lang[] = ['en', 'hi'];
const DEVANAGARI_DIGIT = /[०-९]/;
const langName = (lang: Lang): string => (lang === 'en' ? 'English' : 'Hindi');
const escapeRe = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The words of the old face that the Details sheet holds now: none of them stands on a finding. */
const CONFIDENCE_WORDS = /Confidence|भरोसा|Two looks|दोनों जाँच/;

/** Which finding to open: an element of the fixture, or whatever the record holds that fits. */
type Which = { element: string } | { status: Finding['status'] };

interface Open {
  run: CheckRun;
  /** The session that owns the check, for reading the stored record. */
  session: string;
  f: Finding;
  /** The grid reference of the element, as the project holds it ("B3"), Latin in both languages. */
  grid: string;
}

/** The grid reference of an element, read from the server's own project, not typed. */
async function gridOf(page: Page, run: CheckRun, elementId: string): Promise<string> {
  const res = await page.request.get(`/api/projects/${run.projectId}`);
  expect(res.status(), `GET /api/projects/${run.projectId}`).toBe(200);
  const project = (await res.json()) as { elements: { id: string; grid: string }[] };
  const element = project.elements.find((e) => e.id === elementId);
  if (!element) throw new Error(`The project ${run.projectId} has no element ${elementId}.`);
  return element.grid;
}

/** Seeds a check from `set`, opens one finding of it in `lang`, and waits for the sheet of the finding. */
async function openFinding(page: Page, set: AnswerSet, lang: Lang, which: Which): Promise<Open> {
  await chooseLang(page, lang);
  const { run, session } = await seedPhotoCheck(page, set);
  let f: Finding | undefined;
  if ('element' in which) f = run.findings.find((x) => x.n === numberOf(run, which.element));
  else f = run.findings.find((x) => x.status === which.status);
  if (!f) throw new Error(`Check ${run.id} holds no finding for ${JSON.stringify(which)}.`);
  await openCheck(page, run.id, `?n=${f.n}`);
  await expect(page.locator(SEL.findingPage)).toBeVisible();
  await expectShell(page, lang);
  return { run, session, f, grid: await gridOf(page, run, f.elementId) };
}

/** The standards of a finding as the rule table's line says them: the full names with their brackets taken off, joined by commas. */
function standardsOf(reference: string): string {
  return reference
    .split('; ')
    .filter((x) => x.length > 0)
    .map((x) => x.replace(/\s*\(.*\)$/, ''))
    .join(', ');
}

/** The kind of plate a finding wears in the strip: solid red for a deviation, a broken red edge for "Cannot judge", an ink edge for the rest. */
function plateKindOf(status: Finding['status']): 'nb' | 'cj' | 'ok' {
  if (status === 'cannot_judge') return 'cj';
  return status === 'missing' || status === 'shifted' || status === 'different' ? 'nb' : 'ok';
}

/** The name a screen reader hears for one plate of the strip, as `plateName` of sheet-words.ts writes it (the status is lower case in English only). */
function plateNameOf(lang: Lang, n: number, what: string, where: string, status: string): string {
  return said(W.plateName, lang, { n, what, where, status: lang === 'en' ? status.toLowerCase() : status });
}

/** The strip: one navigation named "Findings", and its links. */
const stripLinks = (page: Page): Locator => page.locator(SEL.strip).getByRole('link');

/** The numbers in the strip, in the order the page shows them. */
async function stripNumbers(page: Page, lang: Lang): Promise<number[]> {
  const strip = page.locator(SEL.strip);
  await expect(strip, 'one strip of the findings that need a person').toHaveCount(1);
  await expect(strip).toHaveAttribute('aria-label', said(W.stripAria, lang));
  const texts = await stripLinks(page).allInnerTexts();
  return texts.map((x) => Number(x.trim()));
}

/**
 * The strip holds one link for each finding that needs a person, in review order. Each is named by its number, its element, its
 * floor and its answer, wears the plate of its answer and is 48 px square; the open one, when it is one of them, is `aria-current`.
 */
async function expectStrip(page: Page, { run, f }: Open, lang: Lang, order: readonly number[]): Promise<void> {
  expect(await stripNumbers(page, lang)).toEqual([...order]);
  const links = stripLinks(page);
  for (const [i, n] of order.entries()) {
    const own = run.findings.find((x) => x.n === n);
    if (!own) throw new Error(`Check ${run.id} holds no finding ${n}.`);
    const link = links.nth(i);
    await expect(link).toHaveAttribute('href', new RegExp(`/checks/${run.id}\\?n=${n}$`));
    await expect(link, `plate ${n} is named by its number, element, floor and answer`).toHaveAccessibleName(
      new RegExp(`^${n}, .+, ${escapeRe(lang === 'en' ? said(OUTCOME[own.status], lang).toLowerCase() : said(OUTCOME[own.status], lang))}$`),
    );
    await expect(link, `plate ${n} wears the plate of its answer`).toHaveClass(new RegExp(`(^|\\s)plate--${plateKindOf(own.status)}(\\s|$)`));
    const box = await link.boundingBox();
    expect(box, `number ${n} has a box`).not.toBeNull();
    expect(box!.width, `number ${n} is 48 px wide`).toBeGreaterThanOrEqual(48);
    expect(box!.height, `number ${n} is 48 px high`).toBeGreaterThanOrEqual(48);
    if (n === f.n) await expect(link).toHaveAttribute('aria-current', 'true');
    else await expect(link).not.toHaveAttribute('aria-current', /.*/);
  }
  await expect(page.locator(SEL.stripCurrent), order.includes(f.n) ? 'the open one is marked' : 'none is marked').toHaveCount(order.includes(f.n) ? 1 : 0);
}

/** The photograph of the pair has loaded (the drawing beside it is drawn from it and is an SVG, named by its description). */
async function picturesLoaded(page: Page): Promise<void> {
  const images = page.locator(S.evImage);
  await expect(images, 'the photograph of the site').toHaveCount(1);
  await expect.poll(() => images.first().evaluate((el) => (el as HTMLImageElement).naturalWidth), { message: 'the photograph of the pair has loaded' }).toBeGreaterThan(0);
}

/**
 * The pair: the site and the drawing side by side, each named by its tab, a ring on each (broken when the finding cannot be
 * judged), and no caption. There is no switch: both are always shown, and the sheet holds no radio group of pictures.
 */
async function expectPair(page: Page, { run, f }: Open, lang: Lang, what: string, broken = false): Promise<void> {
  await expect(page.locator(SEL.pair), 'one pair of pictures').toHaveCount(1);
  await expect(page.getByRole('group', { name: said(W.evGroup, lang) }), 'named as one group of evidence').toHaveCount(1);
  await expect(page.locator(SEL.evCell)).toHaveCount(2);
  await expect(page.locator(SEL.evTab), 'each picture is named by its tab').toHaveText([said(W.site, lang), said(W.drawing, lang)]);
  await expect(page.getByRole('img', { name: said(W.evAltSite, lang, { what }) })).toHaveCount(1);
  await expect(page.getByRole('img', { name: said(W.evAltDrawing, lang, { what }) })).toHaveCount(1);
  await picturesLoaded(page);
  // a ring on each picture; the ring of a finding that cannot be judged is broken on both
  await expect(page.locator(S.evRing), 'a ring on the site and on the drawing').toHaveCount(2);
  await expect(page.locator(S.evRingBroken), broken ? 'both rings are broken' : 'no ring is broken').toHaveCount(broken ? 2 : 0);
  // no caption under the pair, and no switch between the pictures
  await expect(page.locator(SEL.pair).locator(S.caption)).toHaveCount(0);
  await expect(page.locator(SEL.cut)).toHaveCount(0);
  await expect(page.getByRole('radiogroup')).toHaveCount(0);
  expect(run.marks.some((m) => m.n === f.n), 'the finding has a mark to ring').toBe(true);
}

/**
 * A grid reference as a heading writes it. The project gives a bay as "B1-C1"; the product joins the two with a non-breaking
 * hyphen (U+2011, `elementName` in shared/words.ts) so that a bay reference never breaks across two lines. A single reference ("B3") is unchanged.
 */
const shownGrid = (grid: string): string => grid.replace(/([A-Z]\d)-([A-Z]\d)/g, '$1‑$2');

/** The number is nowhere on the page: not as the stored figure and not rounded to two places. */
async function noConfidenceNumber(page: Page, f: Finding): Promise<void> {
  for (const shown of new Set([String(f.confidence), f.confidence.toFixed(2)])) {
    await expect(page.locator('body'), `the confidence figure ${shown} is not on the page`).not.toContainText(shown);
  }
}

/** Nothing of how sure the check was stands on the face: no string, no word, no figure. */
async function noConfidence(page: Page, f: Finding): Promise<void> {
  await expect(page.locator(S.conf), 'no confidence string').toHaveCount(0);
  await expect(page.locator(SEL.page)).not.toContainText(CONFIDENCE_WORDS);
  await noConfidenceNumber(page, f);
}

/** The words of the Details sheet stand on no finding: no quote, no model, no table's name, no fold of sources. */
async function noRecordOnFace(page: Page, f: Finding): Promise<void> {
  await expect(page.locator(SEL.page)).not.toContainText(FIXTURE_MODEL);
  await expect(page.locator(SEL.page)).not.toContainText('From the rule table');
  await expect(page.locator(SEL.page)).not.toContainText('Sources and record');
  if (f.note !== '') await expect(page.locator(SEL.page), 'the model\'s words are not on the face').not.toContainText(f.note);
  await expect(page.locator(SEL.fold)).toHaveCount(0);
}

/** The answer: the outcome word on its own line. */
async function expectAnswer(page: Page, lang: Lang, status: Finding['status']): Promise<void> {
  await expect(page.locator(S.answer)).toHaveCount(1);
  await expect(page.locator(S.answer)).toHaveText(said(OUTCOME[status], lang));
}

/** The row "Details": one link to the record of this finding. */
async function expectDetailsRow(page: Page, run: CheckRun, f: Finding, lang: Lang): Promise<void> {
  const row = page.locator(SEL.detailsRow);
  await expect(row, 'the one row of Details, and no row to draft an issue yet').toHaveCount(1);
  await expect(row).toContainText(said(SHARED.details, lang));
  await expect(row).toHaveAttribute('href', new RegExp(`/checks/${run.id}\\?n=${f.n}&view=record$`));
  await expect(page.locator(S.draftRow)).toHaveCount(0);
}

/** Back goes to the check this finding is of. */
async function expectBack(page: Page, run: CheckRun, lang: Lang): Promise<void> {
  const back = page.locator(SEL.tbBack);
  await expect(back).toHaveCount(1);
  await expect(back).toHaveAccessibleName(said(W.back, lang));
  await expect(back).toHaveAttribute('href', `/checks/${run.id}`);
  const box = await back.boundingBox();
  expect(box, 'back has a box').not.toBeNull();
  expect(box!.width, 'back is 48 px wide').toBeGreaterThanOrEqual(48);
  expect(box!.height, 'back is 48 px high').toBeGreaterThanOrEqual(48);
}

/** The title block: line 1 the element, line 2 its floor, the mark cell the finding's number, named for a screen reader. */
async function expectTitleBlock(page: Page, f: Finding, lang: Lang, line1: string | RegExp, line2: string | RegExp): Promise<void> {
  await expect(titleBlock(page)).toHaveCount(1);
  await expect(page.locator(SEL.tbTitle)).toHaveText(line1);
  await expect(page.locator(SEL.tbSub)).toHaveText(line2);
  const mark = page.locator(SEL.tbMark).getByRole('img', { name: said(W.findingMark, lang, { n: f.n }) });
  await expect(mark, 'the mark cell is the number of the finding').toHaveCount(1);
  await expect(mark).toHaveText(String(f.n));
}

/** Nothing is decided: no stamp, no focus frame for one. */
async function expectUndecided(page: Page): Promise<void> {
  await expect(page.locator(SEL.stamp), 'nothing is decided yet').toHaveCount(0);
  await expect(page.locator(S.decided)).toHaveCount(0);
}

test.describe('a finding, open and undecided', () => {
  for (const lang of LANGS) {
    test(`measured, column B3, ${langName(lang)}`, async ({ page }) => {
      const opened = await openFinding(page, MEASURED, lang, { element: 'COL-S2-B3' });
      const { run, f, grid } = opened;
      expect(f.status, 'the example finding was not built').toBe('missing');
      const name = `${said(W.kindColumn, lang)} ${grid}`;
      await expectBack(page, run, lang);

      // the strip: one link for each finding that needs a person, in review order, the open one marked, each named and 48 px
      const order = REVIEW_ORDER.map((id) => numberOf(run, id));
      expect(tally(run).need.slice().sort((a, b) => a - b), 'the strip holds exactly what needs a person').toEqual([...order].sort((a, b) => a - b));
      await expectStrip(page, opened, lang, order);
      // the open plate is named in full: its number, the element, the floor and the answer
      await expect(page.locator(SEL.stripCurrent)).toHaveAccessibleName(plateNameOf(lang, f.n, name, said(W.secondFloor, lang), said(OUTCOME.missing, lang)));
      await expect(page.locator(SEL.strip).locator(SEL.plateCj), 'nothing here cannot be judged').toHaveCount(0);

      // the answer, and nothing about how sure the check was under it
      await expectAnswer(page, lang, 'missing');
      await noConfidence(page, f);
      await expectUndecided(page);

      // the severity is one mark on one word, from the rule table
      await expect(page.locator(SEL.severity), 'one severity mark').toHaveCount(1);
      await expect(page.locator(S.sevHigh)).toHaveCount(1);
      await expect(page.locator(S.sevHigh)).toContainText(said(SHARED.serious, lang));
      await expect(page.locator(S.sevMed)).toHaveCount(0);
      await expect(page.locator(S.sevLow)).toHaveCount(0);

      // the key plan, named by the element and so by its grid reference
      await expect(page.getByRole('img', { name: said(W.planAria, lang, { what: name }) }), 'the key plan is named by the element').toHaveCount(1);
      expect(name).toContain(grid);

      // the evidence: the site and the drawing side by side, a ring on each
      await expectPair(page, opened, lang, name);

      // the reason is the rule table's two sentences; the standards stand under it in the lettering face
      expect(f.why, 'the record holds the rule table\'s reason').toBe(W.whyColumnMissing.en);
      await expect(page.locator(SEL.why)).toHaveCount(1);
      await expect(page.locator(SEL.why)).toHaveText(W.whyColumnMissing[lang]);
      await expect(page.locator(S.standards)).toHaveText(standardsOf(f.reference));
      await expect(page.locator(S.standards)).toContainText('IS 456:2000');

      // the row Details; no quote, no model, no table's name and no fold on the face
      await expectDetailsRow(page, run, f, lang);
      await noRecordOnFace(page, f);

      // the title block: the element and its floor, the number, and two keys with no sentence beside them
      await expectTitleBlock(page, f, lang, name, said(W.secondFloor, lang));
      const block = titleBlock(page);
      await expectKeyOrder(page);
      await expect(block.locator(SEL.key)).toHaveCount(2);
      const falseAlarm = act(block, SHARED.falseAlarm, lang);
      const confirm = act(block, SHARED.confirm, lang);
      await expect(falseAlarm).toHaveCount(1);
      await expect(falseAlarm, 'False alarm is on paper').not.toHaveClass(/(^|\s)key--ink(\s|$)/);
      await expect(confirm).toHaveCount(1);
      await expect(confirm, 'Confirm is inked').toHaveClass(/(^|\s)key--ink(\s|$)/);
      const main = await confirm.boundingBox();
      expect(main, 'the main key has a box').not.toBeNull();
      expect(main!.height, 'the main key is at least 48 px high').toBeGreaterThanOrEqual(48);
      await expect(block.locator(SEL.tbAct), 'the keys, and no sentence beside them').toHaveText(
        new RegExp(`^\\s*${escapeRe(said(SHARED.falseAlarm, lang))}\\s*${escapeRe(said(SHARED.confirm, lang))}\\s*$`),
      );

      if (lang === 'hi') await expect(page.locator('body')).not.toContainText(DEVANAGARI_DIGIT);
    });
  }
});

test.describe('nothing is covered by the foot band', () => {
  for (const height of [800, 740]) {
    test.describe(`360 x ${height}`, () => {
      test.use({ viewport: { width: 360, height } });
      for (const lang of LANGS) {
        test(`measured, column B3, ${langName(lang)}`, async ({ page }) => {
          const opened = await openFinding(page, MEASURED, lang, { element: 'COL-S2-B3' });
          await picturesLoaded(page);
          await page.evaluate(() => document.fonts.ready.then(() => undefined));
          await page.evaluate(() => window.scrollTo(0, 0));

          // with the page at its top the pair of pictures ends above the title block; the fit settles after the pictures load
          const above = async (what: Locator): Promise<number> => {
            const box = await what.first().boundingBox();
            const band = await titleBlock(page).boundingBox();
            if (!box || !band) throw new Error('A box is missing for the title block test.');
            return box.y + box.height - band.y;
          };
          await expect.poll(() => above(page.locator(SEL.pair)), { message: 'the pair of pictures ends above the title block' }).toBeLessThanOrEqual(0.5);
          expect(opened.f.n).toBeGreaterThan(0);

          // and at the end of the page nothing is left under the block: the last thing above it is the row Details
          expect(await underFoot(page), 'nothing of the page lies under the title block').toEqual([]);
          await expect
            .poll(() => above(page.locator(SEL.detailsRow).last()), { message: 'the row Details ends above the title block at the end of the page' })
            .toBeLessThanOrEqual(0.5);
        });
      }
    });
  }
});

test.describe('"Cannot judge" says so and asks for a closer look', () => {
  for (const lang of LANGS) {
    test(`hard, starter bars above column A1, ${langName(lang)}`, async ({ page }) => {
      const opened = await openFinding(page, HARD, lang, { element: 'STB-S2-A1' });
      const { run, f, grid } = opened;
      expect(f.status).toBe('cannot_judge');
      expect(f.secondLook, 'the fixture\'s second look settled nothing').toBe('unsure');

      // the strip: its plate is one of the three broken ones, and the open one
      const order = HARD_REVIEW.map((id) => numberOf(run, id));
      await expectStrip(page, opened, lang, order);
      const cannot = run.findings.filter((x) => x.status === 'cannot_judge').map((x) => x.n);
      expect(cannot, 'the hard case has three that cannot be judged').toHaveLength(3);
      await expect(page.locator(SEL.strip).locator(SEL.plateCj), 'three broken plates in the strip').toHaveCount(cannot.length);
      await expect(page.locator(SEL.stripCurrent)).toHaveClass(/(^|\s)plate--cj(\s|$)/);

      // the title block names the element, and its mark cell the number
      await expectTitleBlock(page, f, lang, new RegExp(escapeRe(shownGrid(grid))), /\S/);
      if (lang === 'en') await expect(page.locator(SEL.tbTitle)).toHaveText(f.label.split(' · ')[0]!);

      // the answer, the severity from the table (one level down), and no confidence
      await expectAnswer(page, lang, 'cannot_judge');
      await noConfidence(page, f);
      await expect(page.locator(S.sevMed)).toHaveCount(1);
      await expect(page.locator(S.sevMed)).toContainText(said(SHARED.moderate, lang));
      await expect(page.locator(S.sevHigh)).toHaveCount(0);

      // both rings are broken
      await expectPair(page, opened, lang, await page.locator(SEL.tbTitle).innerText(), true);

      // one reason sentence, the first of the table's line, and the standards
      await expect(page.locator(SEL.why)).toHaveCount(1);
      await expect(page.locator(SEL.why)).toHaveText(W.whyStarter[lang]);
      await expect(page.locator(SEL.why)).not.toContainText(W.notSettled.en);
      await expect(page.locator(S.standards)).toHaveText(standardsOf(f.reference));
      await expectDetailsRow(page, run, f, lang);
      await noRecordOnFace(page, f);
      await expectUndecided(page);

      // the title block offers "Check again" on paper, to the camera at the check's spot, and "Confirm on site" inked; no verdict
      const block = titleBlock(page);
      await expectKeyOrder(page);
      await expect(block.locator(SEL.key)).toHaveCount(2);
      const again = act(block, W.checkAgain, lang);
      await expect(again).toHaveCount(1);
      await expect(again).not.toHaveClass(/(^|\s)key--ink(\s|$)/);
      await expect(again).toHaveAttribute('href', `/a/${run.projectId}/${run.anchorId}`);
      const onSite = act(block, W.confirmOnSite, lang);
      await expect(onSite).toHaveCount(1);
      await expect(onSite).toHaveClass(/(^|\s)key--ink(\s|$)/);
      const box = await onSite.boundingBox();
      expect(box, 'the main key has a box').not.toBeNull();
      expect(box!.height, 'the main key is at least 48 px high').toBeGreaterThanOrEqual(48);
      await expect(act(block, SHARED.confirm, lang), 'no plain "Confirm" on a finding that cannot be judged').toHaveCount(0);
      await expect(act(block, SHARED.falseAlarm, lang), 'no "False alarm" on a finding that cannot be judged').toHaveCount(0);
      // the sentence that asked for a closer look is not on the face
      await expect(page.locator(SEL.page)).not.toContainText(/closer or another side|पास से या दूसरी तरफ़/);

      if (lang === 'hi') await expect(page.locator('body')).not.toContainText(DEVANAGARI_DIGIT);
    });
  }
});

test.describe('a pass opened never says position was looked at', () => {
  for (const lang of LANGS) {
    test(`measured, ground-floor column C2, ${langName(lang)}`, async ({ page }) => {
      const opened = await openFinding(page, MEASURED, lang, { element: 'COL-S0-C2' });
      const { run, f, grid } = opened;
      expect(f.status, 'one of the three wrong passes').toBe('as_designed');
      expect(tally(run).need, 'a pass at high confidence needs no one').not.toContain(f.n);
      await expectBack(page, run, lang);
      await expectTitleBlock(page, f, lang, new RegExp(escapeRe(shownGrid(grid))), /\S/);

      // the answer; in place of a severity the eye stands, named by what it says and what it leaves unsaid
      await expectAnswer(page, lang, 'as_designed');
      await expect(page.locator(SEL.severity), 'a pass has no severity mark').toHaveCount(0);
      await expect(page.getByRole('img', { name: said(SHARED.seenName, lang), exact: true }), 'the eye').toHaveCount(1);
      await noConfidence(page, f);

      // the visible text never says position or size was looked at, and never says "match"
      await expect(page.locator(SEL.page)).not.toContainText(said(SHARED.seenName, lang));
      if (lang === 'en') await expect(page.locator(SEL.page)).not.toContainText(/Position|\bsize\b|match/i);
      await expect(page.locator(SEL.page)).not.toContainText('No difference seen');

      // it needs no one, so it is not one of the plates of the strip, and no plate of the strip is open
      expect(await stripNumbers(page, lang)).not.toContain(f.n);
      await expect(page.locator(SEL.stripCurrent)).toHaveCount(0);

      await expectPair(page, opened, lang, await page.locator(SEL.tbTitle).innerText());

      // no reason, no standards, the row Details, and nothing to decide
      await expect(page.locator(SEL.why)).toHaveCount(0);
      await expect(page.locator(S.standards)).toHaveCount(0);
      await expectDetailsRow(page, run, f, lang);
      await noRecordOnFace(page, f);
      await expect(page.locator(SEL.tbAct), 'a pass offers no key').toHaveCount(0);
      await expect(act(page, SHARED.confirm, lang)).toHaveCount(0);
      await expect(act(page, SHARED.falseAlarm, lang)).toHaveCount(0);
      await expectUndecided(page);

      if (lang === 'hi') await expect(page.locator('body')).not.toContainText(DEVANAGARI_DIGIT);
    });
  }
});

test.describe('"Not assessed" has its reason and no confidence', () => {
  for (const lang of LANGS) {
    test(`hard, an element the model gave no answer for, ${langName(lang)}`, async ({ page }) => {
      const opened = await openFinding(page, HARD, lang, { status: 'not_assessed' });
      const { run, f, grid } = opened;
      expect(tally(run).notAssessed, 'the hard case leaves elements not assessed').toBeGreaterThan(0);
      await expectTitleBlock(page, f, lang, new RegExp(escapeRe(shownGrid(grid))), /\S/);

      // the answer, with no severity and no confidence
      await expectAnswer(page, lang, 'not_assessed');
      await expect(page.locator(SEL.severity)).toHaveCount(0);
      await noConfidence(page, f);
      await noRecordOnFace(page, f);

      // the reason is the table's line, whose first sentence is the code's reason; English on a Hindi page, and marked so
      await expect(page.locator(SEL.why)).toHaveCount(1);
      await expect(page.locator(SEL.why)).toContainText(W.reasonNotAssessed[lang]);
      if (lang === 'hi') await expect(page.locator(SEL.why)).toHaveAttribute('lang', 'en');

      // it is not one of the ones that need a person
      expect(await stripNumbers(page, lang)).not.toContain(f.n);
      await expect(page.locator(SEL.stripCurrent)).toHaveCount(0);

      // the only key is "Check again", inked, to the camera at the check's spot; no decision key
      const block = titleBlock(page);
      await expect(block.locator(SEL.key)).toHaveCount(1);
      const again = act(block, W.checkAgain, lang);
      await expect(again).toHaveCount(1);
      await expect(again).toHaveClass(/(^|\s)key--ink(\s|$)/);
      await expect(again).toHaveAttribute('href', `/a/${run.projectId}/${run.anchorId}`);
      await expect(act(block, SHARED.confirm, lang)).toHaveCount(0);
      await expect(act(block, W.confirmOnSite, lang)).toHaveCount(0);
      await expect(act(block, SHARED.falseAlarm, lang)).toHaveCount(0);
      await expectUndecided(page);

      if (lang === 'hi') await expect(page.locator('body')).not.toContainText(DEVANAGARI_DIGIT);
    });
  }
});

test.describe('a low-confidence pass is in the list of those that need a person', () => {
  for (const lang of LANGS) {
    test(`hard, starter bars at B2, ${langName(lang)}`, async ({ page }) => {
      const opened = await openFinding(page, HARD, lang, { element: 'STB-S2-B2' });
      const { run, f, grid } = opened;
      expect(f.status).toBe('as_designed');
      expect(tally(run).need, 'a pass the model was not sure of needs a person').toContain(f.n);

      // it is in the strip, open, with the ink-edged plate of a pass: it can be judged, so it is not broken
      expect(await stripNumbers(page, lang)).toContain(f.n);
      await expect(page.locator(SEL.stripCurrent)).toHaveCount(1);
      await expect(page.locator(SEL.stripCurrent)).toHaveText(String(f.n));
      await expect(page.locator(SEL.stripCurrent)).toHaveClass(/(^|\s)plate--ok(\s|$)/);
      await expect(page.locator(SEL.stripCurrent)).not.toHaveClass(/(^|\s)plate--cj(\s|$)/);
      await expect(page.locator(SEL.strip).locator(SEL.plateOk)).toHaveCount(1);
      await expectTitleBlock(page, f, lang, new RegExp(escapeRe(shownGrid(grid))), /\S/);

      // it opens as a pass with the eye, and the reason it was handed to a person; no confidence word or figure on the face
      await expectAnswer(page, lang, 'as_designed');
      await expect(page.getByRole('img', { name: said(SHARED.seenName, lang), exact: true })).toHaveCount(1);
      await expect(page.locator(SEL.severity)).toHaveCount(0);
      await expect(page.locator(SEL.why)).toHaveCount(1);
      await expect(page.locator(SEL.why)).toHaveText(W.reasonPassLow[lang]);
      if (lang === 'hi') await expect(page.locator(SEL.why)).toHaveAttribute('lang', 'en');
      await noConfidence(page, f);
      await noRecordOnFace(page, f);

      await expectPair(page, opened, lang, await page.locator(SEL.tbTitle).innerText());

      // a pass offers no decision
      await expect(page.locator(SEL.tbAct)).toHaveCount(0);
      await expect(act(page, SHARED.confirm, lang)).toHaveCount(0);
      await expect(act(page, SHARED.falseAlarm, lang)).toHaveCount(0);
      await expect(page.locator(SEL.page)).not.toContainText(/match/i);
      await expectDetailsRow(page, run, f, lang);

      if (lang === 'hi') await expect(page.locator('body')).not.toContainText(DEVANAGARI_DIGIT);
    });
  }
});

// Deciding: the two decisions and Undo, through the buttons, against the real server

/** The address of one finding's decision; POST stores a decision, DELETE takes it off. */
const decisionUrl = (run: CheckRun, n: number): RegExp => new RegExp(`/api/checks/${run.id}/findings/${n}/decision$`);

/** Presses a control and waits for the one request it sends, which the server must answer 200. */
async function press(page: Page, run: CheckRun, n: number, method: 'POST' | 'DELETE', control: Locator): Promise<void> {
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === method && decisionUrl(run, n).test(r.url())),
    control.click(),
  ]);
  expect(response.status(), `${method} the decision of finding ${n}`).toBe(200);
}

/** The clock as `clock()` writes it: "3:42 pm", Latin digits, in both languages. */
const CLOCK = '\\d{1,2}:\\d{2} (?:am|pm)';

/** The whole decided line of a confirmation: the words of "Confirmed {time}" with a clock for the time. */
const confirmedLine = (lang: Lang): RegExp => new RegExp(`^${like(W.confirmedAt, lang).source.replace('.+?', CLOCK)}$`);

/** The time in `text` is this machine's time now, within two minutes (the clock wraps at midnight). */
function expectNow(text: string): void {
  const m = /(\d{1,2}):(\d{2}) (am|pm)/.exec(text);
  if (!m) throw new Error(`No time of the form "3:42 pm" in "${text}".`);
  const at = ((Number(m[1]) % 12) + (m[3] === 'pm' ? 12 : 0)) * 60 + Number(m[2]);
  const now = new Date();
  const apart = Math.abs(at - (now.getHours() * 60 + now.getMinutes()));
  expect(Math.min(apart, 1440 - apart), `"${text}" is within two minutes of now`).toBeLessThanOrEqual(2);
}

/** The outlined "False alarm" of the foot band (its name carries the small line under it, so it is found by its words inside). */
const falseAlarmButton = (page: Page, lang: Lang): Locator => foot(page).locator(SEL.altButton).filter({ hasText: said(SHARED.falseAlarm, lang) });

/** The two buttons of an undecided finding are in the foot band, with the line under them. */
async function expectTwoButtons(page: Page, lang: Lang): Promise<void> {
  const band = foot(page);
  await expectFootOrder(page);
  await expect(falseAlarmButton(page, lang)).toHaveCount(1);
  await expect(falseAlarmButton(page, lang).locator(S.buttonSub)).toHaveText(said(SHARED.falseAlarmSub, lang));
  await expect(act(band, SHARED.confirm, lang)).toHaveCount(1);
  await expect(band.locator(SEL.footAfter)).toHaveText(said(SHARED.eitherUndone, lang));
  await expect(page.locator(SEL.decided)).toHaveCount(0);
}

/** The number a finding is followed by in review order, worked out from the fixture, not typed. */
const reviewNumbers = (run: CheckRun): number[] => REVIEW_ORDER.map((id) => numberOf(run, id));

/** A decision never says who made it, in either language. */
async function saysNoOne(page: Page): Promise<void> {
  await expect(page.locator(SEL.decided)).not.toContainText(/by you/i);
  await expect(page.locator(SEL.decided)).not.toContainText('आपने');
}

test.describe('deciding', () => {
  for (const lang of LANGS) {
    test(`Confirm, then Undo: the two buttons are back, ${langName(lang)}`, async ({ page }) => {
      const { run, session, f } = await openFinding(page, MEASURED, lang, { element: REVIEW_ORDER[0] });
      const order = reviewNumbers(run);
      const next = order[1]!;
      expect(f.n, 'the first of the ones that need a person').toBe(order[0]);
      expect(f.decision, 'nothing is decided yet').toBeUndefined();
      await expectTwoButtons(page, lang);

      // Confirm: the server answers 200 and the decided line says what was decided and when, and never who
      await press(page, run, f.n, 'POST', act(foot(page), SHARED.confirm, lang));
      const decided = page.locator(SEL.decided);
      await expect(decided).toHaveCount(1);
      await expect(decided).toHaveAttribute('data-decided', 'confirmed');
      await expect(decided).toBeFocused();
      const line = page.locator(S.decidedText);
      await expect(line).toHaveText(confirmedLine(lang));
      expectNow(await line.innerText());
      await saysNoOne(page);
      await expect(act(decided, SHARED.undo, lang), 'Undo is a text button inside the decided line').toHaveCount(1);
      await expect(decided.locator(SEL.textButton)).toHaveText(said(SHARED.undo, lang));
      expect((await storedRun(session, run.id)).findings.find((x) => x.n === f.n)?.decision?.verdict, 'the server stored the decision').toBe('confirmed');

      // the foot band now leads on: "Next: {n}" outlined on the left, "Draft the issue" main on the right; the two decisions are gone
      const band = foot(page);
      await expectFootOrder(page);
      const nextLink = act(band, W.next, lang, { n: next });
      await expect(nextLink).toHaveCount(1);
      await expect(nextLink).toHaveClass(/(^|\s)btn--alt(\s|$)/);
      await expect(nextLink).toHaveAttribute('href', new RegExp(`/checks/${run.id}\\?n=${next}$`));
      const draft = act(band, W.draftIssue, lang);
      await expect(draft).toHaveCount(1);
      await expect(draft).not.toHaveClass(/(^|\s)btn--alt(\s|$)/);
      await expect(draft).toHaveAttribute('href', new RegExp(`/checks/${run.id}\\?n=${f.n}&issue=1$`));
      const box = await draft.boundingBox();
      expect(box, 'the main button has a box').not.toBeNull();
      expect(box!.height, 'the main button is 64 px high').toBeGreaterThanOrEqual(64);
      await expect(act(band, SHARED.confirm, lang), 'the decisions are gone from the foot band').toHaveCount(0);
      await expect(band.getByText(said(SHARED.falseAlarm, lang))).toHaveCount(0);
      await expect(band.locator(SEL.footAsk)).toHaveCount(0);
      // the foot band of a decided finding has no line under it; "Nothing is sent until you send it." belongs to the issue page
      await expect(band.locator(SEL.footAfter)).toHaveCount(0);
      await expect(page.locator('body')).not.toContainText(said(SHARED.nothingSent, lang));
      if (lang === 'hi') await expect(page.locator('body')).not.toContainText(DEVANAGARI_DIGIT);

      // after a reload it is still decided: the server holds it
      await page.reload();
      await expect(page.locator(SEL.findingTop)).toBeVisible();
      await expect(page.locator(SEL.decided)).toHaveAttribute('data-decided', 'confirmed');
      await expect(page.locator(S.decidedText)).toHaveText(confirmedLine(lang));
      await expect(act(foot(page), W.draftIssue, lang)).toHaveCount(1);

      // Undo: DELETE answers 200, the decided line is gone, the two buttons and the line under them are back
      await press(page, run, f.n, 'DELETE', act(page.locator(SEL.decided), SHARED.undo, lang));
      await expect(page.locator(SEL.decided)).toHaveCount(0);
      await expect(page.locator(SEL.main), 'focus goes back to the page').toBeFocused();
      await expectTwoButtons(page, lang);
      await expect(foot(page).locator(SEL.footAsk), 'the ask of the foot band is back').toHaveCount(1);
      await expect(act(foot(page), W.draftIssue, lang)).toHaveCount(0);
      const after = await storedRun(session, run.id);
      expect(after.findings.find((x) => x.n === f.n)?.decision, 'the stored record holds no decision for that number').toBeUndefined();
      expect(after.findings.filter((x) => x.decision !== undefined), 'and none for any other').toEqual([]);

      // after a reload it is still undecided
      await page.reload();
      await expect(page.locator(SEL.findingTop)).toBeVisible();
      await expect(page.locator(SEL.decided)).toHaveCount(0);
      await expectTwoButtons(page, lang);
    });
  }

  test('False alarm takes it off the day report and can be undone', async ({ page }) => {
    const lang: Lang = 'en';
    const { run, session, f } = await openFinding(page, MEASURED, lang, { element: REVIEW_ORDER[0] });
    const next = reviewNumbers(run)[1]!;

    await press(page, run, f.n, 'POST', falseAlarmButton(page, lang));
    const decided = page.locator(SEL.decided);
    await expect(decided).toHaveAttribute('data-decided', 'dismissed');
    await expect(page.locator(S.decidedText)).toContainText(said(W.falseAlarmDecided, lang));
    // a dismissal says what it did, and its time stands beside it
    await expect(page.locator(S.decidedClock)).toHaveText(new RegExp(`^${CLOCK}$`));
    expectNow(await page.locator(S.decidedClock).innerText());
    await saysNoOne(page);
    await expect(decided.locator(SEL.textButton)).toHaveText(said(SHARED.undo, lang));
    expect((await storedRun(session, run.id)).findings.find((x) => x.n === f.n)?.decision?.verdict).toBe('dismissed');

    // a dismissed finding has no issue to draft: the foot band holds the way on, and nothing else
    const band = foot(page);
    await expect(act(band, W.next, lang, { n: next })).toHaveCount(1);
    await expect(act(band, W.draftIssue, lang)).toHaveCount(0);
    await expect(act(band, SHARED.confirm, lang)).toHaveCount(0);
    await expect(band.locator(SEL.altButton)).toHaveCount(0);

    // Undo brings both buttons back
    await press(page, run, f.n, 'DELETE', act(decided, SHARED.undo, lang));
    await expect(page.locator(SEL.decided)).toHaveCount(0);
    await expectTwoButtons(page, lang);
    expect((await storedRun(session, run.id)).findings.find((x) => x.n === f.n)?.decision).toBeUndefined();
  });

  test('the strip and Next walk the ones that need a person', async ({ page }) => {
    const lang: Lang = 'en';
    const { run, f } = await openFinding(page, MEASURED, lang, { element: REVIEW_ORDER[0] });
    const order = reviewNumbers(run);
    const last = order[order.length - 1]!;
    expect(f.n).toBe(order[0]);

    // Confirm, then Next opens the second of the ones that need a person
    await press(page, run, f.n, 'POST', act(foot(page), SHARED.confirm, lang));
    await act(foot(page), W.next, lang, { n: order[1]! }).click();
    await expect(page).toHaveURL(new RegExp(`/checks/${run.id}\\?n=${order[1]}$`));
    await expect(page.locator(S.stripCurrent)).toHaveText(String(order[1]));
    await expect(page.locator(SEL.findingTop)).toBeVisible();
    await expect(page.locator(SEL.decided), 'the second is not decided').toHaveCount(0);
    await expectTwoButtons(page, lang);

    // the strip's link to the last number opens it
    await page.getByRole('navigation', { name: said(W.stripAria, lang) }).getByRole('link', { name: String(last), exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/checks/${run.id}\\?n=${last}$`));
    await expect(page.locator(S.stripCurrent)).toHaveText(String(last));
    await expect(page.locator(SEL.findingTop)).toBeVisible();

    // Back returns to the result
    await page.locator(SEL.back).click();
    await expect(page).toHaveURL(new RegExp(`/checks/${run.id}$`));
    await expect(page.locator(SEL.resultPage)).toBeVisible();
  });

  test('the decided line in Hindi', async ({ page }) => {
    const lang: Lang = 'hi';
    const { run, f } = await openFinding(page, MEASURED, lang, { element: REVIEW_ORDER[0] });
    const next = reviewNumbers(run)[1]!;

    await press(page, run, f.n, 'POST', act(foot(page), SHARED.confirm, lang));
    const decided = page.locator(SEL.decided);
    await expect(decided).toHaveAttribute('data-decided', 'confirmed');
    // the Hindi of "Confirmed {time}" as decidedWords writes it, with the time in Latin digits
    await expect(page.locator(S.decidedText)).toHaveText(confirmedLine(lang));
    expectNow(await page.locator(S.decidedText).innerText());
    await saysNoOne(page);
    await expect(decided.locator(SEL.textButton)).toHaveText(said(SHARED.undo, lang));
    await expect(page.locator('body')).not.toContainText(DEVANAGARI_DIGIT);

    // the foot band offers the way on and the issue, in Hindi
    const band = foot(page);
    await expectFootOrder(page);
    await expect(act(band, W.next, lang, { n: next })).toHaveCount(1);
    await expect(act(band, W.draftIssue, lang)).toHaveCount(1);
  });

  test('a decision that the server refuses is shown, and nothing is marked decided', async ({ page }) => {
    const lang: Lang = 'en';
    const { run, session, f } = await openFinding(page, MEASURED, lang, { element: REVIEW_ORDER[0] });
    const refusal = 'The server could not take the decision.';
    const route = decisionUrl(run, f.n);
    await page.route(route, (r) => r.fulfill({ status: 503, contentType: 'application/json', json: { error: 'unavailable', message: refusal } }));

    // the server says no: the finding stays undecided, the two buttons stay, and the screen says it was not saved
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.request().method() === 'POST' && route.test(r.url())),
      act(foot(page), SHARED.confirm, lang).click(),
    ]);
    expect(response.status()).toBe(503);
    const alert = page.locator(SEL.notice).filter({ hasText: said(W.notSaved, lang) });
    await expect(alert).toHaveCount(1);
    await expect(alert).toHaveAttribute('role', 'alert');
    await expect(alert).toContainText(refusal);
    await expect(page.locator(SEL.decided), 'never a decided line').toHaveCount(0);
    await expectTwoButtons(page, lang);
    expect((await storedRun(session, run.id)).findings.find((x) => x.n === f.n)?.decision, 'nothing was stored').toBeUndefined();

    // pressing again is the retry: with the server back, it is decided and the notice is gone
    await page.unroute(route);
    await press(page, run, f.n, 'POST', act(foot(page), SHARED.confirm, lang));
    await expect(page.locator(SEL.decided)).toHaveAttribute('data-decided', 'confirmed');
    await expect(page.locator(SEL.notice).filter({ hasText: said(W.notSaved, lang) })).toHaveCount(0);
  });
});
