/**
 * One finding open on a phone (`/checks/:id?n=<n>`, 360 x 800, touch), in each of its states: an element that was not built and
 * is not decided yet, "Cannot judge", a pass opened, "Not assessed", a pass the model was not sure of, and the foot band never
 * covering the evidence. Written by reading the finished code (`web/src/ui/result/FindingPhone.tsx`, `FindingBody.tsx`,
 * `decide.ts`, `text.ts`, `web/src/ui/draw/EvidencePair.tsx`, `KeyPlanView.tsx`, `web/src/ui/unit/repair/`) and not run.
 *
 * This file presses no decision (BT-10 does, on its own seeded check). It asserts what is offered, in the settled order, and the
 * lines under the two decisions. Every figure is worked out from the record the test seeded, never typed: the numbers of the strip
 * from the fixture's review order, the centimetres of the outline from `run.view`, the grid reference from the project.
 */
import { expect, test, type Page } from '@playwright/test';
import type { CheckRun } from '../shared/api';
import type { Finding } from '../shared/findings';
import { FIXTURE_MODEL } from './env';
import { HARD, HARD_REVIEW } from './fixtures/hard';
import { MEASURED, REVIEW_ORDER } from './fixtures/measured';
import { act, chooseLang, expectFootOrder, expectShell, foot, openCheck, type Lang } from './helpers';
import { S, W } from './pins/finding';
import { underFoot } from './probes';
import { numberOf, seedPhotoCheck, tally, type AnswerSet } from './seed';
import { SEL } from './selectors';
import { OUTCOME, said, W as SHARED } from './words';

test.use({ viewport: { width: 360, height: 800 }, hasTouch: true });

const LANGS: readonly Lang[] = ['en', 'hi'];
const DEVANAGARI_DIGIT = /[०-९]/;
const langName = (lang: Lang): string => (lang === 'en' ? 'English' : 'Hindi');

/** Which finding to open: an element of the fixture, or whatever the record holds that fits. */
type Which = { element: string } | { status: Finding['status'] };

interface Open {
  run: CheckRun;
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

/** Seeds a check from `set`, opens one finding of it in `lang`, and waits for the top block of the finding. */
async function openFinding(page: Page, set: AnswerSet, lang: Lang, which: Which): Promise<Open> {
  await chooseLang(page, lang);
  const { run } = await seedPhotoCheck(page, set);
  let f: Finding | undefined;
  if ('element' in which) f = run.findings.find((x) => x.n === numberOf(run, which.element));
  else f = run.findings.find((x) => x.status === which.status);
  if (!f) throw new Error(`Check ${run.id} holds no finding for ${JSON.stringify(which)}.`);
  await openCheck(page, run.id, `?n=${f.n}`);
  await expect(page.locator(SEL.findingTop)).toBeVisible();
  await expectShell(page, lang, 'phone');
  return { run, f, grid: await gridOf(page, run, f.elementId) };
}

/** The centimetres the outline of this photograph is placed within, as the page rounds them. */
function outlineCm(run: CheckRun): number {
  const cm = run.view?.outlineErrorCm;
  if (cm === undefined) throw new Error(`Check ${run.id} stored no outline error; an uploaded photograph carries one.`);
  return Math.round(cm);
}

/** The standards of a finding as the rule table's line says them: the full names with their brackets taken off, joined by commas. */
function standardsOf(reference: string): string {
  return reference
    .split('; ')
    .filter((x) => x.length > 0)
    .map((x) => x.replace(/\s*\(.*\)$/, ''))
    .join(', ');
}

/** The numbers in the strip, in the order the page shows them. */
async function stripNumbers(page: Page, lang: Lang): Promise<number[]> {
  const strip = page.getByRole('navigation', { name: said(W.stripAria, lang) });
  await expect(strip, 'one strip of the numbers that need a person').toHaveCount(1);
  const texts = await strip.getByRole('link').allInnerTexts();
  return texts.map((x) => Number(x.trim()));
}

/** Both pictures of the pair have loaded. */
async function picturesLoaded(page: Page): Promise<void> {
  const images = page.locator(S.evImage);
  await expect(images, 'the site and the drawing').toHaveCount(2);
  for (const i of [0, 1]) {
    const image = images.nth(i);
    await expect.poll(() => image.evaluate((el) => (el as HTMLImageElement).naturalWidth), { message: `picture ${i + 1} of the pair has loaded` }).toBeGreaterThan(0);
  }
}

/** The pair, its tabs, its images and its one caption, for the finding opened. */
async function expectPair(page: Page, { run, f }: Open, lang: Lang, what: string): Promise<void> {
  const group = page.getByRole('group', { name: said(W.evGroup, lang) });
  await expect(group, 'one group of evidence').toHaveCount(1);
  await expect(group.locator(S.evCell)).toHaveCount(2);
  await expect(page.locator(S.evTab), 'each picture is named by its tab').toHaveText([said(W.site, lang), said(W.drawing, lang)]);
  await expect(group.getByRole('img', { name: said(W.evAltSite, lang, { what }) })).toHaveCount(1);
  await expect(group.getByRole('img', { name: said(W.evAltDrawing, lang, { what }) })).toHaveCount(1);
  await picturesLoaded(page);
  // there is no switch: both pictures are always shown
  await expect(page.locator(SEL.switchButton)).toHaveCount(0);
  await expect(page.getByRole('button', { pressed: true })).toHaveCount(0);
  await expect(page.getByRole('button', { pressed: false })).toHaveCount(0);
  // the caption says where the ring is, with this photograph's centimetres
  await expect(page.locator(S.caption)).toHaveText(said(W.ringCaption, lang, { cm: outlineCm(run) }));
  expect(run.marks.some((m) => m.n === f.n), 'the finding has a mark to ring').toBe(true);
}

/** The number is nowhere on the page: not as the stored figure and not rounded to two places. */
async function noConfidenceNumber(page: Page, f: Finding): Promise<void> {
  for (const shown of new Set([String(f.confidence), f.confidence.toFixed(2)])) {
    await expect(page.locator('body'), `the confidence figure ${shown} is not on the page`).not.toContainText(shown);
  }
}

/** The page's header is the one row with the sheet, and it carries no project name. */
async function expectHeaderRow(page: Page, run: CheckRun): Promise<void> {
  await expect(page.locator(SEL.headerRow)).toHaveCount(1);
  await expect(page.locator(SEL.headerRow)).not.toContainText(run.projectName);
  await expect(page.locator(SEL.headerRow)).not.toContainText('·');
}

/** Back goes to the check this finding is of. */
async function expectBack(page: Page, run: CheckRun, lang: Lang): Promise<void> {
  const back = page.locator(SEL.back);
  await expect(back).toHaveCount(1);
  await expect(back).toHaveAccessibleName(said(W.back, lang));
  await expect(back).toHaveAttribute('href', `/checks/${run.id}`);
  const box = await back.boundingBox();
  expect(box, 'back has a box').not.toBeNull();
  expect(box!.width, 'back is 48 px wide').toBeGreaterThanOrEqual(48);
  expect(box!.height, 'back is 48 px high').toBeGreaterThanOrEqual(48);
}

test.describe('a finding, open and undecided', () => {
  for (const lang of LANGS) {
    test(`measured, column B3, ${langName(lang)}`, async ({ page }) => {
      const opened = await openFinding(page, MEASURED, lang, { element: 'COL-S2-B3' });
      const { run, f, grid } = opened;
      expect(f.status, 'the example finding was not built').toBe('missing');
      expect(f.note, 'the note is the fixture\'s').toBe(MEASURED.named['COL-S2-B3']?.note);
      const name = `${said(W.kindColumn, lang)} ${grid}`;
      await expectHeaderRow(page, run);
      await expectBack(page, run, lang);

      // the strip: one link for each number that needs a person, in review order, the open one marked, each 48 px
      const order = REVIEW_ORDER.map((id) => numberOf(run, id));
      expect(tally(run).need.slice().sort((a, b) => a - b), 'the strip holds exactly what needs a person').toEqual([...order].sort((a, b) => a - b));
      expect(await stripNumbers(page, lang)).toEqual(order);
      await expect(page.locator(S.stripCurrent)).toHaveCount(1);
      await expect(page.locator(S.stripCurrent)).toHaveText(String(f.n));
      await expect(page.locator(S.stripCannot), 'nothing here cannot be judged').toHaveCount(0);
      const links = page.getByRole('navigation', { name: said(W.stripAria, lang) }).getByRole('link');
      for (const [i, n] of order.entries()) {
        await expect(links.nth(i)).toHaveAttribute('href', new RegExp(`/checks/${run.id}\\?n=${n}$`));
        const box = await links.nth(i).boundingBox();
        expect(box, `number ${n} has a box`).not.toBeNull();
        expect(box!.width, `number ${n} is 48 px wide`).toBeGreaterThanOrEqual(48);
        expect(box!.height, `number ${n} is 48 px high`).toBeGreaterThanOrEqual(48);
      }

      // the top block: the name, its place, the outcome, the confidence and the second look, and the key plan
      const top = page.locator(SEL.findingTop);
      await expect(top).toHaveAttribute('data-outcome', f.status);
      await expect(top.locator(S.name)).toHaveText(name);
      await expect(top.locator(S.where)).toHaveText(said(W.secondFloor, lang));
      await expect(top.locator(S.outcome)).toHaveText(said(OUTCOME.missing, lang));
      await expect(top.locator(S.conf), 'the band and "seen by eye", then what the second look did').toHaveText([
        said(W.confSeen, lang, { band: said(W.bandHigh, lang) }),
        said(W.looksAgree, lang),
      ]);
      await noConfidenceNumber(page, f);
      await expect(page.getByRole('img', { name: said(W.planAria, lang, { grid }) }), 'the key plan is named by the grid reference').toHaveCount(1);
      await expect(page.locator(S.reasonLine), 'two looks that agree say all there is to say').toHaveCount(0);
      await expect(page.locator(SEL.decided), 'nothing is decided yet').toHaveCount(0);

      // the evidence: the site and the drawing side by side, and the caption
      await expectPair(page, opened, lang, name);

      // the model's words, attributed to the model, in quotation marks, equal to the record's
      const saids = page.locator(SEL.said);
      await expect(saids).toHaveCount(2);
      await expect(saids.nth(0).locator(SEL.saidWho)).toHaveText(said(SHARED.saidModel, lang, { model: FIXTURE_MODEL }));
      await expect(saids.nth(0).locator('q')).toHaveText(f.note);
      await expect(saids.nth(0).locator('q')).toHaveAttribute('lang', 'en');

      // the rule table's words: the severity in bold, the reason, the standards
      await expect(saids.nth(1).locator(SEL.saidWho)).toHaveText(said(SHARED.saidTable, lang));
      await expect(saids.nth(1).locator('b')).toHaveText(said(W.severityHigh, lang));
      expect(f.why, 'the record holds the rule table\'s reason').toBe(W.whyColumnMissing.en);
      await expect(saids.nth(1).locator(S.tableWhy)).toHaveText(W.whyColumnMissing[lang]);
      await expect(saids.nth(1).locator(S.tableStandard)).toHaveText(standardsOf(f.reference));
      await expect(saids.nth(1).locator(S.tableStandard)).toContainText('IS 456:2000');

      // "Sources and record" is closed, and opens to a list that holds the start of the photograph's hash
      const sources = page.locator(SEL.more);
      await expect(sources).toHaveCount(1);
      await expect(sources.locator('summary')).toHaveText(said(W.sourcesAndRecord, lang));
      await expect(sources).not.toHaveAttribute('open', /.*/);
      await expect(page.locator(S.sourcesDesc).first()).toBeHidden();
      await sources.locator('summary').click();
      await expect(sources).toHaveAttribute('open', /.*/);
      await expect(page.locator(S.sourcesTerm).first()).toHaveText(said(W.decidedBy, lang).replace(/:$/, ''));
      await expect(page.locator(S.sourcesDesc).first()).toHaveText(said(W.basisTwo, lang));
      await expect(page.locator(S.sourcesDesc).filter({ hasText: run.hashes.photo.slice(0, 8) })).toHaveCount(1);
      await expect(page.locator(S.sourcesDesc).filter({ hasText: f.elementId })).toHaveCount(1);
      await expect(page.locator(S.sourcesDesc).filter({ hasText: FIXTURE_MODEL })).toHaveCount(1);

      // the foot band: the ask, the outlined "False alarm" on the left, "Confirm" on the right, and the one line under them
      const band = foot(page);
      await expect(band).toHaveCount(1);
      await expect(band.locator(SEL.footAsk)).toHaveText(said(W.personAsk, lang));
      await expectFootOrder(page);
      const falseAlarm = band.locator(SEL.altButton);
      await expect(falseAlarm).toContainText(said(SHARED.falseAlarm, lang));
      await expect(falseAlarm.locator(S.buttonSub)).toHaveText(said(SHARED.falseAlarmSub, lang));
      await expect(falseAlarm.locator(S.buttonSub)).toBeVisible();
      const confirm = act(band, SHARED.confirm, lang);
      await expect(confirm).toHaveCount(1);
      await expect(confirm).toHaveClass(/(^|\s)btn(\s|$)/);
      const main = await confirm.boundingBox();
      expect(main, 'the main button has a box').not.toBeNull();
      expect(main!.height, 'the main button is 64 px high').toBeGreaterThanOrEqual(64);
      await expect(band.locator(SEL.footAfter)).toHaveText(said(SHARED.eitherUndone, lang));
      await expect(page.locator('body'), 'the issue page says that nothing is sent, not this one').not.toContainText(said(SHARED.nothingSent, lang));
      await expect(band.locator(SEL.mainButton), 'only the main button is not outlined').toHaveCount(1);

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

          // with the page at its top the pictures and the first attributed line end above the band; the fit settles after the pictures load
          const above = async (what: ReturnType<Page['locator']>): Promise<number> => {
            const box = await what.first().boundingBox();
            const band = await foot(page).boundingBox();
            if (!box || !band) throw new Error('A box is missing for the foot band test.');
            return box.y + box.height - band.y;
          };
          await expect.poll(() => above(page.locator(S.pair)), { message: 'the pair of pictures ends above the foot band' }).toBeLessThanOrEqual(0.5);
          await expect.poll(() => above(page.locator(SEL.said)), { message: 'the model\'s words end above the foot band' }).toBeLessThanOrEqual(0.5);
          await expect(page.locator(SEL.said).first().locator(SEL.saidWho)).toHaveText(said(SHARED.saidModel, lang, { model: FIXTURE_MODEL }));
          expect(opened.f.n).toBeGreaterThan(0);

          // and at the end of the page nothing is left under the band
          expect(await underFoot(page), 'nothing of the page lies under the foot band').toEqual([]);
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
      await expectHeaderRow(page, run);

      // the strip: its number is one of the three dashed ones, and the open one
      const order = HARD_REVIEW.map((id) => numberOf(run, id));
      expect(await stripNumbers(page, lang)).toEqual(order);
      const cannot = run.findings.filter((x) => x.status === 'cannot_judge').map((x) => x.n);
      expect(cannot, 'the hard case has three that cannot be judged').toHaveLength(3);
      await expect(page.locator(S.stripCannot)).toHaveCount(cannot.length);
      const own = page.getByRole('navigation', { name: said(W.stripAria, lang) }).getByRole('link', { name: String(f.n), exact: true });
      await expect(own).toHaveAttribute('data-cannot', '');
      await expect(own).toHaveAttribute('aria-current', 'true');
      await expect(page.locator(S.stripCurrent)).toHaveCount(1);

      // the top block: the dashed plate, "Cannot judge", the low band, and the second look that settled nothing
      const top = page.locator(SEL.findingTop);
      await expect(top).toHaveAttribute('data-outcome', 'cannot_judge');
      await expect(top.locator(S.name)).toContainText(grid);
      if (lang === 'en') await expect(top.locator(S.name)).toHaveText(f.label.split(' · ')[0]!);
      await expect(top.locator(SEL.plateCannot), 'the plate is the dashed one').toHaveCount(1);
      await expect(top.locator(SEL.plateCannot)).toHaveText(String(f.n));
      await expect(top.locator(S.outcome)).toContainText(said(OUTCOME.cannot_judge, lang));
      await expect(top.locator(S.conf)).toHaveText([said(W.confSeen, lang, { band: said(W.bandLow, lang) }), said(W.notSettled, lang)]);
      await noConfidenceNumber(page, f);
      await expect(page.locator(SEL.plate), 'the one plate on the page is the dashed one').toHaveCount(1);

      await expectPair(page, opened, lang, await top.locator(S.name).innerText());

      // the model's words and the rule table's: a medium severity, and the standards
      const saids = page.locator(SEL.said);
      await expect(saids.nth(0).locator(SEL.saidWho)).toHaveText(said(SHARED.saidModel, lang, { model: FIXTURE_MODEL }));
      await expect(saids.nth(0).locator('q')).toHaveText(f.note);
      await expect(saids.nth(1).locator(SEL.saidWho)).toHaveText(said(SHARED.saidTable, lang));
      await expect(saids.nth(1).locator('b')).toHaveText(said(W.severityMedium, lang));
      await expect(saids.nth(1).locator(S.tableStandard)).toHaveText(standardsOf(f.reference));

      // the foot band asks for a closer look, and offers "Check again from here" and "Confirm on site", and no verdict
      const band = foot(page);
      await expect(band.locator(SEL.footAsk)).toHaveText(said(W.personAskCannot, lang));
      await expectFootOrder(page);
      const again = act(band, W.checkAgainFromHere, lang);
      await expect(again).toHaveCount(1);
      await expect(again).toHaveClass(/(^|\s)btn--alt(\s|$)/);
      await expect(again).toHaveAttribute('href', `/a/${run.projectId}/${run.anchorId}`);
      const onSite = act(band, W.confirmOnSite, lang);
      await expect(onSite).toHaveCount(1);
      const box = await onSite.boundingBox();
      expect(box, 'the main button has a box').not.toBeNull();
      expect(box!.height, 'the main button is 64 px high').toBeGreaterThanOrEqual(64);
      await expect(act(band, SHARED.confirm, lang), 'no plain "Confirm" on a finding that cannot be judged').toHaveCount(0);
      await expect(band.getByText(said(SHARED.falseAlarm, lang)), 'no "False alarm" on a finding that cannot be judged').toHaveCount(0);
      await expect(band.locator(SEL.footAfter)).toHaveCount(0);
      await expect(page.locator(SEL.decided)).toHaveCount(0);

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
      await expectHeaderRow(page, run);
      await expectBack(page, run, lang);

      // the top block names the element and holds no outcome of its own; the outcome and what it means stand under it
      const top = page.locator(SEL.findingTop);
      await expect(top).toHaveAttribute('data-outcome', 'as_designed');
      await expect(top.locator(S.name)).toContainText(grid);
      await expect(top.locator(S.outcome)).toHaveCount(0);
      await expect(top.locator(S.conf), 'a pass shows no confidence line').toHaveCount(0);
      await expect(page.locator(S.outcome)).toHaveCount(1);
      await expect(page.locator(S.outcome)).toHaveText(said(OUTCOME.as_designed, lang));
      await expect(page.locator(S.passLine)).toHaveText(`${said(W.passSeen, lang)} ${said(W.passOutline, lang, { cm: outlineCm(run) })}`);
      await expect(page.locator(SEL.saidWho).first(), 'what it rests on comes first').toHaveText(said(W.decidedBy, lang));
      await expect(page.locator(SEL.said).first()).toContainText(said(W.basisOne, lang));
      await noConfidenceNumber(page, f);
      await expect(page.locator(S.reasonLine)).toHaveCount(0);

      // no number of the strip is current: a pass at high confidence is not one of the ones that need a person
      await expect(page.locator(S.stripCurrent)).toHaveCount(0);
      expect(await stripNumbers(page, lang)).not.toContain(f.n);

      await expectPair(page, opened, lang, await top.locator(S.name).innerText());

      // the rule table has nothing to say about a pass, and "Decided by" is not repeated in the sources
      await expect(page.locator(SEL.said).filter({ hasText: said(SHARED.saidTable, lang) })).toHaveCount(0);
      await expect(page.locator(S.sourcesTerm).filter({ hasText: said(W.decidedBy, lang).replace(/:$/, '') })).toHaveCount(0);

      // nothing to decide, so no foot band, no "Confirm" and no "False alarm"
      await expect(foot(page)).toHaveCount(0);
      await expect(act(page, SHARED.confirm, lang)).toHaveCount(0);
      await expect(page.getByText(said(SHARED.falseAlarm, lang))).toHaveCount(0);

      // no word of agreement with the drawing, and none of a smaller shift being looked for
      await expect(page.locator(SEL.main)).not.toContainText(/match/i);
      await expect(page.locator(SEL.main)).not.toContainText('smallest shift');
      await expect(page.locator(SEL.main)).not.toContainText('No difference seen');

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
      await expectHeaderRow(page, run);

      const top = page.locator(SEL.findingTop);
      await expect(top).toHaveAttribute('data-outcome', 'not_assessed');
      await expect(top.locator(S.name)).toContainText(grid);
      await expect(top.locator(S.outcome)).toHaveText(said(OUTCOME.not_assessed, lang));
      await expect(top.locator(SEL.plateCannot)).toHaveCount(0);

      // the reason the code gives, in English where no Hindi for it is approved, and no confidence anywhere
      await expect(page.locator(S.reasonLine)).toHaveCount(1);
      await expect(page.locator(S.reasonLine)).toHaveText(said(W.reasonNotAssessed, lang));
      if (lang === 'hi') await expect(page.locator(S.reasonLine)).toHaveAttribute('lang', 'en');
      await expect(top.locator(S.conf)).toHaveCount(0);
      await expect(page.locator(SEL.main)).not.toContainText(said(W.confidence, lang));
      await expect(page.locator(SEL.said), 'the model said nothing, so no words are attributed to it').toHaveCount(0);

      // it is not one of the ones that need a person
      await expect(page.locator(S.stripCurrent)).toHaveCount(0);
      expect(await stripNumbers(page, lang)).not.toContain(f.n);

      // the only thing to do is to check again
      const band = foot(page);
      await expect(band).toHaveCount(1);
      await expect(band.locator(SEL.footAsk)).toHaveCount(0);
      await expect(band.locator(SEL.footTwo)).toHaveCount(0);
      await expect(band.locator(SEL.mainButton)).toHaveCount(1);
      await expect(band.locator(SEL.altButton)).toHaveCount(0);
      const again = act(band, W.checkAgain, lang);
      await expect(again).toHaveCount(1);
      await expect(again).toHaveAttribute('href', `/a/${run.projectId}/${run.anchorId}`);
      await expect(act(band, SHARED.confirm, lang)).toHaveCount(0);
      await expect(band.getByText(said(SHARED.falseAlarm, lang))).toHaveCount(0);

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
      await expectHeaderRow(page, run);

      // its number is in the strip, and it is the open one
      expect(await stripNumbers(page, lang)).toContain(f.n);
      await expect(page.locator(S.stripCurrent)).toHaveCount(1);
      await expect(page.locator(S.stripCurrent)).toHaveText(String(f.n));
      await expect(page.locator(S.stripCannot).filter({ hasText: new RegExp(`^${f.n}$`) }), 'it is not dashed: it can be judged').toHaveCount(0);

      // it opens as a pass, with the reason it was handed to a person, and no confidence figure
      const top = page.locator(SEL.findingTop);
      await expect(top).toHaveAttribute('data-outcome', 'as_designed');
      await expect(top.locator(S.name)).toContainText(grid);
      await expect(page.locator(S.outcome)).toHaveText(said(OUTCOME.as_designed, lang));
      await expect(page.locator(S.passLine)).toHaveText(`${said(W.passSeen, lang)} ${said(W.passOutline, lang, { cm: outlineCm(run) })}`);
      await expect(page.locator(S.reasonLine)).toHaveText(said(W.reasonPassLow, lang));
      if (lang === 'hi') await expect(page.locator(S.reasonLine)).toHaveAttribute('lang', 'en');
      await expect(top.locator(S.conf)).toHaveCount(0);
      await noConfidenceNumber(page, f);

      await expectPair(page, opened, lang, await top.locator(S.name).innerText());

      // a pass offers no decision
      await expect(foot(page)).toHaveCount(0);
      await expect(act(page, SHARED.confirm, lang)).toHaveCount(0);
      await expect(page.getByText(said(SHARED.falseAlarm, lang))).toHaveCount(0);
      await expect(page.locator(SEL.main)).not.toContainText(/match/i);

      if (lang === 'hi') await expect(page.locator('body')).not.toContainText(DEVANAGARI_DIGIT);
    });
  }
});
