/**
 * One finding open on a phone (`/checks/:id?n=<n>`, 360 x 800, touch), in each of its states: an element that was not built and
 * is not decided yet, "Cannot judge", a pass opened, "Not assessed", a pass the model was not sure of, and the foot band never
 * covering the evidence. Written by reading the finished code (`web/src/ui/result/FindingPhone.tsx`, `FindingBody.tsx`,
 * `decide.ts`, `text.ts`, `web/src/ui/draw/EvidencePair.tsx`, `KeyPlanView.tsx`, `web/src/ui/unit/repair/`) and not run.
 *
 * The first describes press no decision: they assert what is offered, in the settled order, and the lines under the two decisions.
 * The last describe, "deciding", presses them (Confirm, False alarm, Undo) against the real server, each test on its own seeded
 * check, so a decision never leaks into another test. Every figure is worked out from the record the test seeded, never typed: the numbers of the strip
 * from the fixture's review order, the centimetres of the outline from `run.view`, the grid reference from the project.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { CheckRun } from '../shared/api';
import type { Finding } from '../shared/findings';
import { FIXTURE_MODEL } from './env';
import { HARD, HARD_REVIEW } from './fixtures/hard';
import { MEASURED, REVIEW_ORDER } from './fixtures/measured';
import { act, chooseLang, expectFootOrder, expectShell, foot, openCheck, shownName, type Lang } from './helpers';
import { S, W } from './pins/finding';
import { underFoot } from './probes';
import { numberOf, seedPhotoCheck, storedRun, tally, type AnswerSet } from './seed';
import { SEL } from './selectors';
import { like, OUTCOME, said, W as SHARED } from './words';

test.use({ viewport: { width: 360, height: 800 }, hasTouch: true });

const LANGS: readonly Lang[] = ['en', 'hi'];
const DEVANAGARI_DIGIT = /[०-९]/;
const langName = (lang: Lang): string => (lang === 'en' ? 'English' : 'Hindi');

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

/** Seeds a check from `set`, opens one finding of it in `lang`, and waits for the top block of the finding. */
async function openFinding(page: Page, set: AnswerSet, lang: Lang, which: Which): Promise<Open> {
  await chooseLang(page, lang);
  const { run, session } = await seedPhotoCheck(page, set);
  let f: Finding | undefined;
  if ('element' in which) f = run.findings.find((x) => x.n === numberOf(run, which.element));
  else f = run.findings.find((x) => x.status === which.status);
  if (!f) throw new Error(`Check ${run.id} holds no finding for ${JSON.stringify(which)}.`);
  await openCheck(page, run.id, `?n=${f.n}`);
  await expect(page.locator(SEL.findingTop)).toBeVisible();
  await expectShell(page, lang, 'phone');
  return { run, session, f, grid: await gridOf(page, run, f.elementId) };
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

/**
 * A grid reference as a heading writes it. The project gives a bay as "B1-C1"; the product joins the two with a non-breaking
 * hyphen (U+2011, `elementName` in shared/words.ts) so that a bay reference never breaks across two lines. A single reference ("B3") is unchanged.
 */
const shownGrid = (grid: string): string => grid.replace(/([A-Z]\d)-([A-Z]\d)/g, '$1\u2011$2');

/** The number is nowhere on the page: not as the stored figure and not rounded to two places. */
async function noConfidenceNumber(page: Page, f: Finding): Promise<void> {
  for (const shown of new Set([String(f.confidence), f.confidence.toFixed(2)])) {
    await expect(page.locator('body'), `the confidence figure ${shown} is not on the page`).not.toContainText(shown);
  }
}

/** The page's header is the one row with the sheet, and it carries no project name. */
async function expectHeaderRow(page: Page, run: CheckRun): Promise<void> {
  await expect(page.locator(SEL.headerRow)).toHaveCount(1);
  // the name as a screen would write it (no middle dot); the stored name, with its dot, could never be on a screen
  await expect(page.locator(SEL.headerRow)).not.toContainText(shownName(run.projectName));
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
      await expect(top.locator(S.name)).toContainText(shownGrid(grid));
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
      await expect(top.locator(S.name)).toContainText(shownGrid(grid));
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
      await expect(top.locator(S.name)).toContainText(shownGrid(grid));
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
      await expect(top.locator(S.name)).toContainText(shownGrid(grid));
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
