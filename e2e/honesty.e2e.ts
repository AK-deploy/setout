/**
 * The words that never change (SAMPLE-STORY section 3 and the settled points), on the screen each one qualifies, at 360 px, in
 * English and in Hindi: in the flow of the page, inside the screen, and still there after a reload. And the retired words, which
 * are on no screen. Written by reading the finished code (`web/src/ui/Home.tsx`, `VirtualSite.tsx`, `draw/limits.ts`,
 * `result/`, `sending/`, `unit/Records.tsx`, `unit/UnitCheck.tsx`, `shared/words.ts`) and not run.
 *
 * The sentences are typed in the table `LABELS` below, on purpose and in full: this is the one file where a second, independent
 * copy is the point, so that a test cannot pass because someone reworded both the screen and the test. `e2e/pins/honesty.ts` holds
 * the same strings with the file of the product that says each one, and `e2e/static-check.ts` finds them there. Nothing here reads
 * a sentence from `e2e/words.ts` or from the product. The language is chosen the way a person does it, with the switch in the
 * header, followed by a reload; every figure is worked out from the record the test seeded, never typed.
 *
 * Where the finished code differs from the task as first written, the code is followed (the list is in `e2e/pins/honesty.ts`).
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { CheckRun } from '../shared/api';
import type { Finding } from '../shared/findings';
import { DEMO, FIXTURE_MODEL, PLANT } from './env';
import { HARD } from './fixtures/hard';
import { MEASURED, REVIEW_ORDER } from './fixtures/measured';
import { act, CHECK_URL, foot, inFlow, onScreen, openCheck, runSiteCheck, switchLang, useSession, type Lang } from './helpers';
import { S as FS, W as FW } from './pins/finding';
import { S } from './pins/honesty';
import { S as RS } from './pins/result';
import { S as SS } from './pins/sending';
import { S as US } from './pins/unit';
import { answerNextCheck, numberOf, seedPhotoCheck, seedUnitCheck, tally } from './seed';
import { SEL } from './selectors';
import { RETIRED, W as SHARED } from './words';

test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
test.describe.configure({ timeout: 120_000 });

const WIDTH = 360;
const LANGS: readonly Lang[] = ['en', 'hi'];
const langName = (lang: Lang): string => (lang === 'en' ? 'English' : 'Hindi');
const DEVANAGARI_DIGIT = /[०-९]/;

interface Label {
  readonly en: string;
  readonly hi: string;
}

/** The sentences, as SAMPLE-STORY section 3 and the settled points give them. `{name}` stands for a figure the screen fills in. U+2011 joins "sign‑off". */
const LABELS = {
  noModelHead: { en: 'No AI model is connected.', hi: 'कोई AI मॉडल नहीं जुड़ा है।' },
  noModelRest: { en: 'Nothing looked at this picture.', hi: 'इस तस्वीर को किसी ने नहीं देखा।' },
  simulated: { en: 'Simulated site, drawn by code, not a photo.', hi: 'बनावटी साइट, कोड से बनी, फ़ोटो नहीं।' },
  simulatedExact: { en: 'Outlines exact. On a photo: about {cm} cm at {m} m.', hi: 'यहाँ आउटलाइन सटीक हैं। फ़ोटो पर: {m} m पर लगभग {cm} cm।' },
  ringSimulated: { en: 'Ring: where the drawing puts it. Exact in a simulated view.', hi: 'घेरा: ड्रॉइंग इसे यहाँ रखती है। बनावटी दृश्य में सटीक।' },
  outline: { en: 'Outlines within about {cm} cm at {m} m.', hi: '{m} m पर आउटलाइन लगभग {cm} cm के अंदर।' },
  visual: { en: 'Visual check, not a survey.', hi: 'यह देखकर की गई जाँच है, सर्वे नहीं।' },
  limitRepaired: { en: 'Checks whether each element is there, not where or how big.', hi: 'हर एलिमेंट है या नहीं, यह जाँचता है; कहाँ या कितना बड़ा, यह नहीं।' },
  notSignOff: { en: 'That is not a sign‑off.', hi: 'यह मंज़ूरी नहीं है।' },
  need: { en: '{n} of {total} need a person', hi: '{total} में से {n} को इंसान देखे' },
  needTail: { en: 'need a person', hi: 'को इंसान देखे' },
  restRepaired: { en: '{n} seen built. Position and size not checked. That is not a sign‑off.', hi: '{n} बने दिखे। जगह और साइज़ नहीं जाँचे गए। यह मंज़ूरी नहीं है।' },
  passSeen: { en: 'Seen built. Position and size not checked from this photo.', hi: 'बना हुआ दिखा। इस फ़ोटो से जगह और साइज़ नहीं जाँचे गए।' },
  noDifference: { en: 'No difference seen', hi: 'कोई अंतर नहीं दिखा' },
  seenBuilt: { en: 'Seen built', hi: 'बना दिखा' },
  cannotJudge: { en: 'Cannot judge', hi: 'तय नहीं हो सका' },
  notAssessed: { en: 'Not assessed', hi: 'जाँचा नहीं गया' },
  notAssessedCount: { en: '{n} not assessed.', hi: '{n} जाँचे नहीं गए।' },
  confidence: { en: 'Confidence', hi: 'भरोसा' },
  confirm: { en: 'Confirm', hi: 'पुष्टि करें' },
  falseAlarm: { en: 'False alarm', hi: 'ग़लत चेतावनी' },
  eitherUndone: { en: 'Either can be undone.', hi: 'दोनों बदले जा सकते हैं।' },
  nothingSent: { en: 'Nothing is sent until you send it.', hi: 'आपके भेजने तक कुछ नहीं जाता।' },
  saidModel: { en: '{model} saw:', hi: '{model} ने देखा:' },
  ruleTable: { en: 'From the rule table:', hi: 'नियम तालिका से:' },
  template: { en: 'Fixed template, not written by a model.', hi: 'तय टेम्पलेट, किसी मॉडल ने नहीं लिखा।' },
  sample: { en: 'Sample data', hi: 'सैंपल डेटा' },
  noModelRow: { en: 'No model: nothing was checked.', hi: 'मॉडल नहीं: कुछ जाँचा नहीं गया।' },
  projectPlant: { en: 'Plant building, sample job', hi: 'Plant building, sample job' },
} as const satisfies Record<string, Label>;

/**
 * Words and marks that no screen may carry, besides the shared list: what the old table held and the build before this one said.
 * The English ones are compared in lower case. "by you" is not here: it is asserted only on the line of a decision.
 */
const ALSO_RETIRED: readonly string[] = [
  'Simulated site · not a photo',
  'Visual check, not a survey. Confirm on site before acting.',
  'For a person:',
  'take a closer look',
  'From the code table',
  'इंसान के लिए:',
  'नक़ली साइट',
  'जगह से हटा हुआ',
  'सिर्फ़ नमूने होंगे',
];

function say(label: Label, lang: Lang, vars: Readonly<Record<string, string | number>> = {}): string {
  return label[lang].replace(/\{(\w+)\}/g, (_whole, name: string) => {
    if (!Object.prototype.hasOwnProperty.call(vars, name)) throw new Error(`No value for {${name}} in "${label[lang]}"`);
    return String(vars[name]);
  });
}

const escapeRe = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const main = (page: Page): Locator => page.locator(SEL.main);

/** The smallest element of the main landmark that holds these words (case counted). */
const holding = (page: Page, text: string): Locator => main(page).getByText(new RegExp(escapeRe(text)));

/** The words are on the screen, inside its width, not hidden, and in the flow of the page: never a toast, a tooltip, a dialog or a title. */
async function stated(loc: Locator, what: string): Promise<void> {
  await onScreen(loc, what, WIDTH);
  await inFlow(loc, what);
}

/** Opens a page, chooses the language with the switch of the header like a person, and reloads, so the choice is read again from the first paint. */
async function openIn(page: Page, lang: Lang, url: string): Promise<void> {
  await page.goto(url);
  await expect(main(page)).toBeVisible();
  await switchLang(page, lang);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
  await expect(main(page)).toBeVisible();
}

/** The text of the whole page holds none of the retired words. */
async function retiredNowhere(page: Page, where: string): Promise<void> {
  const text = (await page.evaluate(() => document.body.innerText)).toLowerCase();
  const words = [...RETIRED.filter((word) => word !== 'by you'), ...ALSO_RETIRED];
  for (const word of words) expect(text, `${where} does not say "${word}"`).not.toContain(word.toLowerCase());
}

/** The main landmark has no Devanagari digit (Hindi pages keep Latin digits) and no middle dot; neither has the header. */
async function latinAndNoDot(page: Page, lang: Lang, where: string): Promise<void> {
  const body = await main(page).innerText();
  if (lang === 'hi') expect(body, `${where} writes its digits in Latin`).not.toMatch(DEVANAGARI_DIGIT);
  expect(body, `${where} joins no facts with a middle dot`).not.toContain('·');
  const headers = page.locator(SEL.header).or(page.locator(SEL.headerRow));
  const shown = (await headers.allInnerTexts()).join(' ');
  expect(shown, `the header of ${where} joins no facts with a middle dot`).not.toContain('·');
  if (lang === 'hi') expect(shown, `the header of ${where} writes its digits in Latin`).not.toMatch(DEVANAGARI_DIGIT);
}

function findingOf(run: CheckRun, elementId: string): Finding {
  const found = run.findings.find((f) => f.n === numberOf(run, elementId));
  if (!found) throw new Error(`Check ${run.id} holds no finding for ${elementId}.`);
  return found;
}

/** The figures of an uploaded photograph, rounded as the page rounds them. */
function outlineFigures(run: CheckRun): { cm: number; m: number } {
  const { outlineErrorCm, atM } = run.view ?? {};
  if (outlineErrorCm === undefined || atM === undefined) throw new Error(`Check ${run.id} stored no outline error; an uploaded photograph carries one.`);
  return { cm: Math.round(outlineErrorCm), m: Math.round(atM) };
}

/** The figures a photograph of a simulated view would carry, rounded as the page rounds them. */
function simulatedFigures(run: CheckRun): { cm: number; m: number } {
  const { photoErrorCm, atM } = run.view ?? {};
  if (photoErrorCm === undefined || atM === undefined) throw new Error(`Check ${run.id} stored no photograph figure; a check on the virtual site carries one.`);
  return { cm: Math.round(photoErrorCm), m: Math.round(atM) };
}

/** The standards of a finding as the rule table's line says them: the full names with their brackets taken off, joined by commas. */
function standardsOf(reference: string): string {
  return reference
    .split('; ')
    .filter((x) => x.length > 0)
    .map((x) => x.replace(/\s*\(.*\)$/, ''))
    .join(', ');
}

/** The names the housing block goes by, from the server's own project, never typed. */
async function housingNames(page: Page): Promise<string[]> {
  const res = await page.request.get(`/api/projects/${DEMO.project}`);
  expect(res.status(), `GET /api/projects/${DEMO.project}`).toBe(200);
  const { name } = (await res.json()) as { name: string };
  return [...new Set([name, name.replace(/\s*·\s*/g, ' ')])];
}

/** The page's text never names the housing block (settled point 12). */
async function noHousing(page: Page, where: string): Promise<void> {
  const text = await page.evaluate(() => document.body.innerText);
  for (const name of await housingNames(page)) expect(text, `${where} does not name "${name}"`).not.toContain(name);
}

/** The outline and the visual sentence are the caption band, in this order, each on the screen and in the flow. */
async function expectUploadedLimits(page: Page, lang: Lang, run: CheckRun): Promise<void> {
  const figures = outlineFigures(run);
  const outline = say(LABELS.outline, lang, figures);
  const visual = say(LABELS.visual, lang);
  await expect(page.locator(SEL.limits), 'the caption band: the outline, then the visual check').toHaveText([outline, visual, say(LABELS.limitRepaired, lang)]);
  await stated(holding(page, outline), 'the outline sentence');
  await stated(holding(page, visual), 'the visual-check sentence');
}

/** The count, and what is not claimed: the rest sentence ends "That is not a sign‑off." */
async function expectCountAndRest(page: Page, lang: Lang, run: CheckRun): Promise<void> {
  const { need, same, total } = tally(run);
  await expect(page.locator(SEL.answer)).toHaveText(say(LABELS.need, lang, { n: need.length, total }));
  await expect(page.locator(SEL.rest)).toHaveText(say(LABELS.restRepaired, lang, { n: same }));
  await expect(page.locator(SEL.rest), 'the rest sentence ends with the one that is not a sign-off').toHaveText(new RegExp(`${escapeRe(say(LABELS.notSignOff, lang))}$`));
  const last = page.locator(RS.restSpan).last();
  await expect(last).toHaveText(say(LABELS.notSignOff, lang));
  await stated(last, 'the sentence that this is not a sign-off');
}

/** What a check made with no model shows on a phone, and everything it must not show. */
async function expectNoModelResult(page: Page, lang: Lang): Promise<void> {
  await expect(page.locator(SEL.resultNoModel)).toBeVisible();
  const head = page.locator(SEL.answer);
  const rest = page.locator(SEL.rest);
  await expect(head).toHaveText(say(LABELS.noModelHead, lang));
  await expect(rest).toHaveText(say(LABELS.noModelRest, lang));
  await stated(head, 'the line that no model is connected');
  await stated(rest, 'the line that nothing looked at the picture');

  await expect(page.locator(SEL.row), 'no row of findings').toHaveCount(0);
  await expect(page.locator(SEL.ringPlate), 'no ring on the picture').toHaveCount(0);
  await expect(page.locator(SEL.score), 'no scorecard').toHaveCount(0);
  const text = (await main(page).innerText()).toLowerCase();
  for (const word of [LABELS.confidence.en, LABELS.confidence.hi, 'severity', 'गंभीर', LABELS.needTail.en, LABELS.needTail.hi]) {
    expect(text, `a check with no model says nothing of "${word}"`).not.toContain(word.toLowerCase());
  }
  await retiredNowhere(page, 'the result of a check with no model');
}

for (const lang of LANGS) {
  test.describe(`the words that never change at 360 px in ${langName(lang)}`, () => {
    test('start: no model is said once, plainly', async ({ page }) => {
      await openIn(page, lang, '/');
      const check = async (): Promise<void> => {
        const head = say(LABELS.noModelHead, lang);
        const notice = main(page).locator(SEL.notice).filter({ hasText: head });
        await expect(notice, 'the notice that no model is connected').toHaveCount(1);
        await stated(notice, 'the notice that no model is connected');
        const text = await main(page).innerText();
        expect(text.split(head).length - 1, 'it is said once').toBe(1);
        expect(text, 'there is no picture on the start page, so nothing is said of one').not.toContain(say(LABELS.noModelRest, lang));
        // The sample job says it is sample data, next to its own name.
        await stated(main(page).getByText(say(LABELS.sample, lang), { exact: true }), 'the sample-data tag of the plant job');
        await retiredNowhere(page, 'the start page');
      };
      await check();
      await page.reload();
      await check();
    });

    test('virtual site, before any check: it says it is not a photo', async ({ page }) => {
      await openIn(page, lang, '/site');
      const check = async (): Promise<void> => {
        const line = say(LABELS.simulated, lang);
        await expect(page.locator(SEL.limits), 'the caption band: simulated, then the visual check').toHaveText([line, say(LABELS.visual, lang)]);
        await stated(holding(page, line), 'the line that the site is simulated');
        await stated(holding(page, say(LABELS.visual, lang)), 'the visual-check sentence');
        // No model is connected here either, and it says so before a check is made.
        await stated(main(page).locator(SEL.notice).filter({ hasText: say(LABELS.noModelHead, lang) }), 'the notice that no model is connected');
        await retiredNowhere(page, 'the virtual site');
      };
      await check();
      await page.reload();
      await check();
    });

    test('a check with no model shows no findings and says why', async ({ page }) => {
      await useSession(page);
      await openIn(page, lang, '/');
      const id = await runSiteCheck(page, lang);
      await expectNoModelResult(page, lang);
      await page.reload();
      await expectNoModelResult(page, lang);

      // The Checks row for it says the same, and holds no count.
      await page.goto('/checks');
      const row = page.locator(SEL.checkRow).first();
      await expect(row).toHaveAttribute('href', new RegExp(`/checks/${id}$`));
      const count = row.locator(S.rowCount);
      await expect(count).toHaveText(say(LABELS.noModelRow, lang));
      await stated(count, 'the row of the check with no model');
      await expect(row).not.toContainText(say(LABELS.needTail, lang));
    });

    test('an uploaded photograph carries its own limits', async ({ page }) => {
      const { run } = await seedPhotoCheck(page, MEASURED);
      await openIn(page, lang, `/checks/${run.id}`);
      await expect(page.locator(SEL.answer)).toBeVisible();
      await expectUploadedLimits(page, lang, run);
      await expectCountAndRest(page, lang, run);
      await retiredNowhere(page, 'the result of an uploaded photograph');
      await page.reload();
      await expect(page.locator(SEL.answer)).toBeVisible();
      await expectUploadedLimits(page, lang, run);
      await expectCountAndRest(page, lang, run);
    });

    test('a simulated view carries the three simulated lines and no placement figure', async ({ page }) => {
      await useSession(page);
      await openIn(page, lang, '/site');
      await answerNextCheck(page, MEASURED);
      const answered = page.waitForResponse((r) => r.url().endsWith('/api/checks') && r.request().method() === 'POST', { timeout: 60_000 });
      await act(page, SHARED.check, lang).click();
      const response = await answered;
      expect(response.status(), 'POST /api/checks').toBe(201);
      const run = (await response.json()) as CheckRun;
      await expect(page).toHaveURL(CHECK_URL, { timeout: 45_000 });
      await expect(page.locator(SEL.answer)).toBeVisible();

      const figures = simulatedFigures(run);
      const exact = say(LABELS.simulatedExact, lang, figures);
      const lines = [say(LABELS.simulated, lang), exact, say(LABELS.visual, lang)];
      const check = async (): Promise<void> => {
        // The three lines of the virtual site, in order; the repaired build adds the line of what a pass does not say.
        const shown = (await page.locator(SEL.limits).allInnerTexts()).map((line) => line.trim());
        expect(shown.slice(0, 3), 'the three simulated lines, in order').toEqual(lines);
        expect(shown[3], 'then the repaired build\'s own line').toBe(say(LABELS.limitRepaired, lang));
        for (const line of lines) await stated(holding(page, line), `"${line}"`);
        // Outlines are exact here: the only centimetres are the figure of a photograph, inside its own sentence.
        const text = await main(page).innerText();
        expect(text, 'the figure of a photograph is on the screen').toContain(exact);
        expect(text.replace(exact, ''), 'no other placement figure is claimed for the simulated view').not.toMatch(/\d+\s*cm/);
        await retiredNowhere(page, 'the result of the virtual site');
      };
      await check();
      await page.reload();
      await expect(page.locator(SEL.answer)).toBeVisible();
      await check();

      // A finding opened from it says the ring is exact in a simulated view, and gives no figure.
      const first = numberOf(run, REVIEW_ORDER[0]);
      await openCheck(page, run.id, `?n=${first}`);
      await expect(page.locator(SEL.findingTop)).toBeVisible();
      const caption = page.locator(FS.caption);
      await expect(caption).toHaveText(say(LABELS.ringSimulated, lang));
      await stated(caption, 'the caption under the pictures of a simulated finding');
      expect(await main(page).innerText(), 'a simulated finding states no placement figure').not.toMatch(/\d+\s*cm/);
    });

    test("the model's words are quoted and named; severity, reason and standard come from the rule table", async ({ page }) => {
      const { run } = await seedPhotoCheck(page, MEASURED);
      const f = findingOf(run, 'COL-S2-B3');
      expect(f.note, "the fixture's own note").toBe(MEASURED.named['COL-S2-B3']?.note);
      await openIn(page, lang, `/checks/${run.id}?n=${f.n}`);
      await expect(page.locator(SEL.findingTop)).toBeVisible();

      const said = page.locator(SEL.said);
      await expect(said, 'the model\'s words, and the rule table\'s').toHaveCount(2);

      // The only quotation on the page follows "e2e-fixture saw:" and holds the note.
      const quote = page.locator(S.quote);
      await expect(quote, 'one quotation on the page').toHaveCount(1);
      await expect(quote).toHaveText(f.note);
      await expect(said.nth(0).locator(SEL.saidWho)).toHaveText(say(LABELS.saidModel, lang, { model: FIXTURE_MODEL }));
      const follows = await said.nth(0).evaluate((p, who) => {
        const name = p.querySelector(who);
        const q = p.querySelector('q');
        return name !== null && q !== null && (name.compareDocumentPosition(q) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
      }, SEL.saidWho);
      expect(follows, 'the quotation comes after the name of the model').toBe(true);
      await stated(said.nth(0), "the model's words");
      // The note is nowhere outside the quotation marks.
      const outside = await page.evaluate(() => {
        const copy = document.body.cloneNode(true) as HTMLElement;
        copy.querySelectorAll('q').forEach((q) => q.remove());
        return copy.textContent ?? '';
      });
      expect(outside, 'the note is only inside its quotation').not.toContain(f.note);

      // "From the rule table:", then the severity, the reason and the standard, in one paragraph and in this order.
      const table = said.nth(1);
      await expect(table.locator(SEL.saidWho)).toHaveText(say(LABELS.ruleTable, lang));
      const words = (await table.innerText()).replace(/\s+/g, ' ').trim();
      expect(words.startsWith(say(LABELS.ruleTable, lang)), 'the paragraph begins with the rule table').toBe(true);
      expect(f.why, "the record holds the rule table's reason").toBe(FW.whyColumnMissing.en);
      const at = [words.indexOf(FW.severityHigh[lang]), words.indexOf(FW.whyColumnMissing[lang]), words.indexOf(standardsOf(f.reference))];
      expect(at.every((i) => i >= 0), `severity, reason and standard are in "${words}"`).toBe(true);
      expect(at, 'in this order').toEqual([...at].sort((a, b) => a - b));
      await stated(table, "the rule table's words");
      await expect(page.locator(SEL.main), 'the old name of the table is gone').not.toContainText('From the code table');
    });

    test('cannot judge and not assessed are said as that', async ({ page }) => {
      const { run } = await seedPhotoCheck(page, HARD);
      const { need, notAssessed, same, total } = tally(run);
      const cannot = run.findings.filter((f) => f.status === 'cannot_judge');
      expect(cannot.length, 'the hard case has elements that cannot be judged').toBeGreaterThan(0);
      expect(notAssessed, 'and elements that were not assessed').toBeGreaterThan(0);
      expect(need.length + notAssessed + same, 'the three counts add up to the total').toBe(total);
      await openIn(page, lang, `/checks/${run.id}`);
      await expect(page.locator(SEL.answer)).toBeVisible();

      // "Cannot judge" is on each of its rows, and the rows are not passes.
      const cannotWord = say(LABELS.cannotJudge, lang);
      const outs = page.locator(SEL.rowOut).filter({ hasText: cannotWord });
      await expect(outs, 'one row for each element that cannot be judged').toHaveCount(cannot.length);
      await stated(outs.first(), 'the outcome of a row that cannot be judged');
      // A pass stands in this list only when its confidence is low (SAMPLE-STORY: of the eleven that need a person, one passed at
      // low confidence): its row says the pass word, in the page's language, and no other row does.
      const lowPass = run.findings.filter((f) => f.status === 'as_designed' && need.includes(f.n));
      await expect(page.locator(SEL.rowOut).filter({ hasText: say(LABELS.seenBuilt, lang) }), 'one row for each pass that needs a person').toHaveCount(lowPass.length);

      // "Not assessed" has its count, and the count is not added to the passes or to what needs a person.
      const line = page.locator(RS.line);
      await expect(line).toContainText(say(LABELS.notAssessedCount, lang, { n: notAssessed }));
      await stated(line, 'the line that says how many were not assessed');
      await expect(page.locator(SEL.rest), 'the passes are the seen-built ones only').toHaveText(say(LABELS.restRepaired, lang, { n: same }));
      await expect(page.locator(SEL.answer), 'what needs a person leaves them out').toHaveText(say(LABELS.need, lang, { n: need.length, total }));
      expect(await main(page).innerText(), 'a pass is never called a match').not.toMatch(/match/i);

      // ...and its reason, said where the list of them opens.
      const calls = run.firstLooks;
      expect(calls, 'the hard case stores its first-look calls').toBeDefined();
      await page.locator(RS.naSummary).click();
      await expect(page.locator(RS.naList)).toHaveAttribute('open', /.*/);
      if (calls && calls.failed > 0) {
        const note = page.locator(RS.naNote).first();
        await expect(note).toBeVisible();
        await stated(note, 'the reason the elements were not assessed');
      }

      // The open finding says "Cannot judge", or "Not assessed" with its reason, and never a pass.
      const one = cannot.find((f) => f.elementId === 'STB-S2-A1') ?? cannot[0];
      if (!one) throw new Error(`Check ${run.id} holds no finding that cannot be judged.`);
      await openCheck(page, run.id, `?n=${one.n}`);
      const outcome = page.locator(SEL.findingTop).locator(FS.outcome);
      await expect(outcome).toContainText(cannotWord);
      await stated(outcome, 'the outcome of the finding that cannot be judged');

      const none = run.findings.find((f) => f.status === 'not_assessed');
      if (!none) throw new Error(`Check ${run.id} holds no finding that was not assessed.`);
      await openCheck(page, run.id, `?n=${none.n}`);
      const unassessed = page.locator(SEL.findingTop).locator(FS.outcome);
      await expect(unassessed).toHaveText(say(LABELS.notAssessed, lang));
      await stated(unassessed, 'the outcome of the finding that was not assessed');
      await expect(page.locator(FS.reasonLine)).toHaveText(FW.reasonNotAssessed[lang]);
      expect(await main(page).innerText(), 'no confidence, no match').not.toMatch(/match|confidence|भरोसा/i);
    });

    test('a pass never suggests position was looked at', async ({ page }) => {
      const { run } = await seedPhotoCheck(page, MEASURED);
      const f = findingOf(run, 'COL-S0-C2');
      expect(f.status, 'one of the three wrong passes of the measured run').toBe('as_designed');
      const { cm } = outlineFigures(run);
      await openIn(page, lang, `/checks/${run.id}?n=${f.n}`);
      await expect(page.locator(SEL.findingTop)).toBeVisible();

      // "Seen built. Position and size not checked from this photo.", then the outline sentence.
      const sentence = `${say(LABELS.passSeen, lang)} ${FW.passOutline[lang].replace('{cm}', String(cm))}`;
      await expect(page.locator(FS.passLine)).toHaveText(sentence);
      await stated(page.locator(FS.passLine), 'the pass sentence');
      const text = await main(page).innerText();
      for (const word of [/match/i, /smallest shift/i, /as designed/i]) expect(text, `a pass is not described as ${word}`).not.toMatch(word);
      for (const first of [LABELS.noDifference.en, LABELS.noDifference.hi]) expect(text, 'the first build\'s words are gone').not.toContain(first);
      await retiredNowhere(page, 'a pass');

      // The result's own line says the same of every pass, and again names no match.
      await openCheck(page, run.id);
      await expect(page.locator(SEL.rest)).toContainText(say(LABELS.restRepaired, lang, { n: tally(run).same }));
      expect(await main(page).innerText()).not.toMatch(/match|smallest shift|as designed/i);
    });

    test('two decisions, and what follows them', async ({ page }) => {
      const { run } = await seedPhotoCheck(page, MEASURED);
      const [firstId, secondId] = REVIEW_ORDER;
      const first = findingOf(run, firstId);
      const second = findingOf(run, secondId);
      await openIn(page, lang, `/checks/${run.id}?n=${first.n}`);
      await expect(page.locator(SEL.findingTop)).toBeVisible();

      // Undecided: Confirm, False alarm, and the one line under them. The page does not say that nothing is sent: that is the issue's.
      const band = foot(page);
      const confirm = band.getByRole('link', { name: say(LABELS.confirm, lang), exact: true }).or(band.getByRole('button', { name: say(LABELS.confirm, lang), exact: true }));
      const falseAlarm = band.locator(SEL.altButton).filter({ hasText: say(LABELS.falseAlarm, lang) });
      await expect(confirm).toHaveCount(1);
      await expect(falseAlarm).toHaveCount(1);
      await stated(confirm, 'the button that confirms');
      await stated(falseAlarm, 'the button that calls it a false alarm');
      const after = band.locator(SEL.footAfter);
      await expect(after).toHaveText(say(LABELS.eitherUndone, lang));
      await stated(after, 'the line that either can be undone');
      await expect(page.locator('body'), 'what nothing is sent until is said where sending is').not.toContainText(say(LABELS.nothingSent, lang));

      // Confirmed: the decided line says what and when, and never who.
      await confirm.click();
      const decided = page.locator(SEL.decided);
      await expect(decided).toHaveAttribute('data-decided', 'confirmed');
      await stated(decided, 'the decided line');
      await expect(decided).not.toContainText(/by you/i);
      await expect(decided).not.toContainText('आपने');

      // A false alarm, on another element, is the same.
      await openCheck(page, run.id, `?n=${second.n}`);
      await expect(page.locator(SEL.findingTop)).toBeVisible();
      await foot(page).locator(SEL.altButton).filter({ hasText: say(LABELS.falseAlarm, lang) }).click();
      await expect(page.locator(SEL.decided)).toHaveAttribute('data-decided', 'dismissed');
      await expect(page.locator(SEL.decided)).not.toContainText(/by you/i);
      await expect(page.locator(SEL.decided)).not.toContainText('आपने');
    });

    test('a draft says who wrote it', async ({ page }) => {
      const { run } = await seedPhotoCheck(page, MEASURED);
      const f = findingOf(run, REVIEW_ORDER[0]);
      await openIn(page, lang, `/checks/${run.id}?n=${f.n}&issue=1`);
      const under = page.locator(SS.under);
      await expect(under).toBeVisible();
      await expect(under, 'no model is connected, so the fixed template wrote it').toHaveText(say(LABELS.template, lang));
      await stated(under, 'the line that says who wrote the draft');

      // The issue is where sending happens, so it is where the page says that nothing is sent until the person sends it.
      const after = foot(page).locator(SEL.footAfter);
      await expect(after).toHaveText(say(LABELS.nothingSent, lang));
      await stated(after, 'the line that nothing is sent until you send it');
      await retiredNowhere(page, 'the issue');
    });

    test('the sample job says it is sample data', async ({ page }) => {
      // The records of the plant job.
      await openIn(page, lang, `/records/${PLANT.project}`);
      await expect(page.locator(SEL.projectLink)).toHaveText(say(LABELS.projectPlant, lang));
      const tag = page.locator(US.sample);
      await expect(tag).toHaveText(say(LABELS.sample, lang));
      await stated(tag, 'the sample-data tag of the records');
      await noHousing(page, 'the records');

      // The page before the camera names the job and never the housing block. (Its own "Sample data" line is drawn once the camera is on.)
      await page.goto(`/units/${PLANT.project}/${PLANT.sheet}`);
      await expect(page.locator(SEL.answer)).toBeVisible();
      await expect(page.locator(SEL.projectLink)).toHaveText(say(LABELS.projectPlant, lang));
      await noHousing(page, 'the unit view before the camera');

      // A stored unit check carries the tag in its caption band.
      const { check } = await seedUnitCheck(page, 'no_sheet');
      await page.goto(`/unit/${check.id}`);
      await expect(page.locator(US.unitPage)).toBeVisible();
      await expect(page.locator(SEL.projectLink)).toHaveText(say(LABELS.projectPlant, lang));
      const band = page.locator(SEL.limits).filter({ hasText: say(LABELS.sample, lang) });
      await expect(band).toHaveCount(1);
      await stated(band, 'the sample-data line of the unit check');
      await noHousing(page, 'the unit check');
    });
  });
}

/** One screen to open: where it is, and what shows that it has drawn. */
interface Screen {
  name: string;
  url: string;
  ready: Locator;
}

/**
 * Makes what the walk needs, in the language of the walk: a check from a photograph with answers, a check made on the virtual site
 * with no model, and a stored unit check, all in one session. Returns the screens of the tests above, and the others.
 */
async function prepare(page: Page, lang: Lang): Promise<{ above: Screen[]; others: Screen[] }> {
  const { run, session } = await seedPhotoCheck(page, MEASURED);
  const { check } = await seedUnitCheck(page, 'no_sheet', session);
  await openIn(page, lang, '/');
  const siteId = await runSiteCheck(page, lang);
  const f = findingOf(run, REVIEW_ORDER[0]);
  const here = main(page);
  const heading = here.getByRole('heading', { level: 1 });
  const above: Screen[] = [
    { name: 'the start page', url: '/', ready: heading },
    { name: 'the virtual site', url: '/site', ready: page.locator(SEL.limits).first() },
    { name: 'a result with no model', url: `/checks/${siteId}`, ready: page.locator(SEL.resultNoModel) },
    { name: 'the result of a photograph', url: `/checks/${run.id}`, ready: page.locator(SEL.resultPage) },
    { name: 'one finding', url: `/checks/${run.id}?n=${f.n}`, ready: page.locator(SEL.findingTop) },
    { name: 'the issue', url: `/checks/${run.id}?n=${f.n}&issue=1`, ready: page.locator(SS.under) },
    { name: 'the records of the sample job', url: `/records/${PLANT.project}`, ready: page.locator(US.sample) },
    { name: 'the unit view before the camera', url: `/units/${PLANT.project}/${PLANT.sheet}`, ready: page.locator(SEL.answer) },
    { name: 'a unit check', url: `/unit/${check.id}`, ready: page.locator(US.unitPage) },
  ];
  const others: Screen[] = [
    { name: 'the list of checks', url: '/checks', ready: page.locator(SEL.checkRow).first() },
    { name: 'a new project', url: '/new', ready: heading },
    { name: 'privacy', url: '/privacy', ready: heading },
    { name: 'the model viewer', url: `/model/${DEMO.project}`, ready: here },
    { name: 'the sheets', url: `/sheets/${DEMO.project}`, ready: heading },
  ];
  return { above, others };
}

/** Opens a screen and waits for it to have drawn. The language was chosen on the first page and is remembered. */
async function visit(page: Page, screen: Screen): Promise<void> {
  await page.goto(screen.url);
  await expect(main(page), `${screen.name} has its main landmark`).toBeVisible();
  await expect(screen.ready.first(), `${screen.name} has drawn`).toBeVisible();
}

for (const lang of LANGS) {
  test.describe(`on every screen at 360 px in ${langName(lang)}`, () => {
    test('the retired words are on no screen', async ({ page }) => {
      test.setTimeout(300_000);
      const { above, others } = await prepare(page, lang);
      for (const screen of [...above, ...others]) {
        await visit(page, screen);
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
        await retiredNowhere(page, screen.name);
      }
    });

    test('Hindi pages keep Latin digits and no middle dot joins facts', async ({ page }) => {
      test.setTimeout(300_000);
      const { above } = await prepare(page, lang);
      for (const screen of above) {
        await visit(page, screen);
        await latinAndNoDot(page, lang, screen.name);
      }
    });
  });
}
