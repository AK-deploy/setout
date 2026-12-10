/**
 * The facts that never change, held where the redesigned screens now carry them, at 360 px, in English and in Hindi: in the flow of
 * the page, inside the screen, and still there after a reload. And the sentences the owner retired, which are on no screen.
 *
 * The owner retired most of the old sentences (tells.md 1, 2 and 5): the limits under a picture, "Simulated site, drawn by code, not a
 * photo.", "Visual check, not a survey.", "That is not a sign-off.", "Either can be undone.", "Nothing is sent until you send it.", the
 * line that says who wrote a draft, the tag "Sample data". The facts are still carried, and this file holds them where they live:
 *  - that no model is connected: a notice on the pages that ask one, and the state of a check made with none; the start page says
 *    nothing about a model;
 *  - that a view is the virtual site and not a photo: the words "Virtual site" (the sheet's title block, the cut switch of a result,
 *    the view's tag in the list of checks);
 *  - what a pass did not check: the eye's name on the result and on a pass's sheet, the pass's row on its Details sheet and the
 *    measured page;
 *  - the limits of a photograph (its centimetres): the Details of the check, never under the picture;
 *  - that the model's words are quoted and named: on the Details of a finding, never on its face; severity, reason and standard come
 *    from the rule table on the face and on the Details;
 *  - that a draft with no answer behind it shows the server's own sentence;
 *  - that the sample job names itself "sample job" wherever it is named;
 *  - that the measured page says what the screens no longer say.
 *
 * Written by reading the finished code (`web/src/ui/Home.tsx`, `capture/SiteSheet.tsx`, `result/ResultSheet.tsx`,
 * `result/ResultParts.tsx`, `result/FindingSheet.tsx`, `result/RecordSheet.tsx`, `sending/IssuePage.tsx`, `start/RevisionTable.tsx`,
 * `start/measured.ts`, `unit/Records.tsx`, `unit/UnitsLive.tsx`, `unit/UnitSheet.tsx`, `shared/words.ts`) and not run.
 *
 * The sentences are typed in the table `LABELS` below, on purpose and in full: this is the one file where a second, independent
 * copy is the point, so that a test cannot pass because someone reworded both the screen and the test. `e2e/pins/honesty.ts` holds
 * the same strings with the file of the product that says each one, and `e2e/static-check.ts` finds them there. Nothing here reads
 * a sentence from the product. The language is stored on the phone before the page opens (there is no switch on a screen); every
 * figure is worked out from the record the test seeded, never typed.
 *
 * Where the finished code differs from the task as first written, the code is followed (the list is in `e2e/pins/honesty.ts`).
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { CheckRun } from '../shared/api';
import type { Finding } from '../shared/findings';
import { DEMO, FIXTURE_MODEL, PLANT } from './env';
import { HARD } from './fixtures/hard';
import { MEASURED, REVIEW_ORDER } from './fixtures/measured';
import { act, CHECK_URL, chooseLang, expectKeyOrder, inFlow, onScreen, openCheck, runSiteCheck, titleBlock, useSession, type Lang } from './helpers';
import { S as FS, W as FW } from './pins/finding';
import { S } from './pins/honesty';
import { SCREENS } from './screens';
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

/** The sentences, as SAMPLE-STORY section 3 and the settled points give them. `{name}` stands for a figure the screen fills in. */
const LABELS = {
  noModelHead: { en: 'No AI model is connected.', hi: 'कोई AI मॉडल नहीं जुड़ा है।' },
  noModelRest: { en: 'Nothing looked at this picture.', hi: 'इस तस्वीर को किसी ने नहीं देखा।' },
  noDifference: { en: 'No difference seen', hi: 'कोई अंतर नहीं दिखा' },
  virtualSite: { en: 'Virtual site', hi: 'वर्चुअल साइट' },
  seenName: { en: 'Seen built. Position and size not checked.', hi: 'बना दिखा। जगह और साइज़ की जाँच नहीं हुई।' },
  need: { en: '{n} of {total} need a person', hi: '{total} में से {n} ख़ुद देखें' },
  needOne: { en: '1 of {total} needs a person', hi: '{total} में से 1 ख़ुद देखें' },
  seenWords: { en: 'seen built', hi: 'बने दिखे' },
  seenBuilt: { en: 'Seen built', hi: 'बना दिखा' },
  cannotJudge: { en: 'Cannot judge', hi: 'तय नहीं हो सका' },
  notAssessed: { en: 'Not assessed', hi: 'जाँचा नहीं गया' },
  notAssessedCount: { en: '{n} not assessed', hi: '{n} जाँचे नहीं गए' },
  notAssessedCalls: { en: 'The model did not answer {f} of {c} calls.', hi: 'मॉडल ने {c} में से {f} बार जवाब नहीं दिया।' },
  confirm: { en: 'Confirm', hi: 'पुष्टि करें' },
  falseAlarm: { en: 'False alarm', hi: 'ग़लत चेतावनी' },
  undo: { en: 'Undo', hi: 'वापस लें' },
  confirmedStamp: { en: 'Confirmed', hi: 'पुष्टि हुई' },
  noModelRow: { en: 'No model: nothing was checked.', hi: 'मॉडल नहीं: कुछ जाँचा नहीं गया।' },
  saidModel: { en: '{model} saw:', hi: '{model} ने देखा:' },
  ruleTable: { en: 'From the rule table:', hi: 'नियम तालिका से:' },
  severityHigh: { en: 'High severity.', hi: 'गंभीर।' },
  placementLabel: { en: 'Placement', hi: 'जगह का अनुमान' },
  placement: {
    en: 'One {mm} mm code seen from {d} m. Outlines about {cm} cm off at {m} m.',
    hi: '{d} m से दिखा एक {mm} mm का कोड। {m} m पर रेखाएँ लगभग {cm} cm हट सकती हैं।',
  },
  passOutline: {
    en: 'The outline is placed within about {cm} cm, so a smaller shift cannot be seen here even by eye.',
    hi: 'आउटलाइन लगभग {cm} cm के अंदर रखी गई है, इसलिए इससे छोटा खिसकाव यहाँ आँख से भी नहीं दिखेगा।',
  },
  measuredSeen: { en: 'Seen by eye. A model looked at the photo. Nothing was measured.', hi: 'देखकर बताया गया। मॉडल ने फ़ोटो देखी। कुछ नापा नहीं गया।' },
  measuredPass: { en: 'Seen built. Position and size not checked from this photo.', hi: 'बना हुआ दिखा। इस फ़ोटो से जगह और साइज़ नहीं जाँचे गए।' },
  limitsTitle: { en: 'Limits', hi: 'सीमाएँ' },
  copy: { en: 'Copy', hi: 'कॉपी करें' },
  send: { en: 'Send', hi: 'भेजें' },
  draftFailure: { en: 'The model’s answer could not be used.', hi: 'The model’s answer could not be used.' },
  model3d: { en: '3D model', hi: '3D मॉडल' },
  projectPlant: { en: 'Plant building, sample job', hi: 'प्लांट बिल्डिंग, सैंपल जॉब' },
} as const satisfies Record<string, Label>;

/**
 * Sentences the owner retired. No screen says any of them, in either language; the facts they stated are held above, where the
 * screens now carry them. The English ones are compared in lower case. Each is a piece that no remaining sentence contains.
 */
const RETIRED_SENTENCES: readonly Label[] = [
  { en: 'Simulated site, drawn by code, not a photo.', hi: 'बनावटी साइट, कोड से बनी, फ़ोटो नहीं।' },
  { en: 'Outlines exact.', hi: 'यहाँ आउटलाइन सटीक हैं।' },
  { en: 'Exact in a simulated view', hi: 'बनावटी दृश्य में सटीक' },
  { en: 'Outlines within about', hi: 'cm के अंदर।' },
  { en: 'Visual check, not a survey.', hi: 'यह देखकर की गई जाँच है, सर्वे नहीं।' },
  { en: 'Checks whether each element is there, not where or how big.', hi: 'हर एलिमेंट है या नहीं, यह जाँचता है' },
  { en: 'That is not a sign‑off.', hi: 'यह मंज़ूरी नहीं है।' },
  { en: 'Either can be undone.', hi: 'दोनों बदले जा सकते हैं।' },
  { en: 'Nothing is sent until you send it.', hi: 'आपके भेजने तक कुछ नहीं जाता।' },
  { en: 'Fixed template, not written by a model.', hi: 'तय टेम्पलेट, किसी मॉडल ने नहीं लिखा।' },
  { en: 'Sample data', hi: 'सैंपल डेटा' },
];

/**
 * Words and marks that no screen may carry, besides the shared list: what the old table held and the builds before this one said.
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
  ...RETIRED_SENTENCES.flatMap((s) => [s.en, s.hi]),
];

/** What a face (a result, a finding, a start page) never says of how the model was sure, or of what it was. */
const NOT_ON_A_FACE: readonly string[] = ['Confidence', 'भरोसा'];

/** The tail of the count sentence, in both of its forms, which no screen of a check made with no model may say. */
const COUNT_TAIL: readonly string[] = ['need a person', 'needs a person', 'ख़ुद देखें'];

function say(label: Label, lang: Lang, vars: Readonly<Record<string, string | number>> = {}): string {
  return label[lang].replace(/\{(\w+)\}/g, (_whole, name: string) => {
    if (!Object.prototype.hasOwnProperty.call(vars, name)) throw new Error(`No value for {${name}} in "${label[lang]}"`);
    return String(vars[name]);
  });
}

const escapeRe = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The sheet: the head, the field, the panel and the title block. The panel stands outside `main`, so the words are read from here. */
const sheet = (page: Page): Locator => page.locator(SEL.page);
const sheetText = (page: Page): Promise<string> => sheet(page).innerText();

/** The smallest element of the sheet that holds these words (case counted). */
const holding = (page: Page, text: string): Locator => sheet(page).getByText(new RegExp(escapeRe(text)));

/** The words are on the screen, inside its width, not hidden, and in the flow of the page: never a toast, a tooltip, a dialog or a title. */
async function stated(loc: Locator, what: string): Promise<void> {
  await onScreen(loc, what, WIDTH);
  await inFlow(loc, what);
}

/** A control of a scope found by its words, a link or a button, the whole accessible name. */
function keyNamed(scope: Page | Locator, label: Label, lang: Lang, vars: Readonly<Record<string, string | number>> = {}): Locator {
  const name = say(label, lang, vars);
  return scope.getByRole('link', { name, exact: true }).or(scope.getByRole('button', { name, exact: true }));
}

/** The language is stored before the page opens, as the product stores it (there is no switch on a screen); then the page is opened. */
async function openIn(page: Page, lang: Lang, url: string): Promise<void> {
  await chooseLang(page, lang);
  await page.goto(url);
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
  await expect(page.locator(SEL.main)).toBeVisible();
}

/** The text of the whole page holds none of the retired words. */
async function retiredNowhere(page: Page, where: string): Promise<void> {
  const text = (await page.evaluate(() => document.body.innerText)).toLowerCase();
  const words = [...RETIRED.filter((word) => word !== 'by you'), ...ALSO_RETIRED];
  for (const word of words) expect(text, `${where} does not say "${word}"`).not.toContain(word.toLowerCase());
}

/** The page holds no Devanagari digit in Hindi, and joins no facts with a middle dot. */
async function latinAndNoDot(page: Page, lang: Lang, where: string): Promise<void> {
  const body = await page.evaluate(() => document.body.innerText);
  if (lang === 'hi') expect(body, `${where} writes its digits in Latin`).not.toMatch(DEVANAGARI_DIGIT);
  expect(body, `${where} joins no facts with a middle dot`).not.toContain('·');
}

function findingOf(run: CheckRun, elementId: string): Finding {
  const found = run.findings.find((f) => f.n === numberOf(run, elementId));
  if (!found) throw new Error(`Check ${run.id} holds no finding for ${elementId}.`);
  return found;
}

/** The figures of an uploaded photograph, rounded as the Details sheet rounds them. */
function outlineFigures(run: CheckRun): { cm: number; m: number } {
  const { outlineErrorCm, atM } = run.view ?? {};
  if (outlineErrorCm === undefined || atM === undefined) throw new Error(`Check ${run.id} stored no outline error; an uploaded photograph carries one.`);
  return { cm: Math.round(outlineErrorCm), m: Math.round(atM) };
}

/** The values of the Details sheet's placement line: the code's size from the project's own sheet, its distance, the outline error and the distance it holds at. */
async function placementOf(page: Page, run: CheckRun): Promise<{ mm: number; d: string; cm: number; m: number }> {
  const { codeDistanceM } = run.view ?? {};
  if (codeDistanceM === undefined) throw new Error(`Check ${run.id} stored no distance to the code; an uploaded photograph carries one.`);
  const res = await page.request.get(`/api/projects/${run.projectId}`);
  expect(res.status(), `GET /api/projects/${run.projectId}`).toBe(200);
  const { anchors } = (await res.json()) as { anchors: { id: string; codeSize: number }[] };
  const anchor = anchors.find((a) => a.id === run.anchorId);
  if (!anchor) throw new Error(`The project ${run.projectId} has no sheet ${run.anchorId}.`);
  return { mm: Math.round(anchor.codeSize * 1000), d: codeDistanceM.toFixed(1), ...outlineFigures(run) };
}

/** The standards of a finding as the face says them: the full names with their brackets taken off, joined by commas. */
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

/** The row of the Details sheet's schedule whose label is exactly these words. */
function detailsRow(page: Page, label: string): Locator {
  return page.locator(S.recRow).filter({ has: page.locator(S.recLabel).filter({ hasText: new RegExp(`^\\s*${escapeRe(label)}\\s*$`) }) });
}

/** The face of a check or a finding holds no placement figure: no outline centimetres, and none of the sentences that carried them. */
async function noPlacementOnFace(page: Page, lang: Lang, where: string): Promise<void> {
  const text = await sheetText(page);
  expect(text, `${where} states no placement figure`).not.toMatch(/\d+\s*cm/);
  await expect(page.locator(FS.caption), `${where} has no caption under its pictures`).toHaveCount(0);
  for (const sentence of RETIRED_SENTENCES) expect(text.toLowerCase(), `${where} does not say "${sentence[lang]}"`).not.toContain(sentence[lang].toLowerCase());
}

/** What a check made with no model shows, and everything it must not show. */
async function expectNoModelResult(page: Page, lang: Lang): Promise<void> {
  const state = page.locator(SEL.state);
  await expect(state, 'one state, which is the whole answer').toHaveCount(1);
  const head = state.locator(SEL.stateWhat);
  const rest = state.locator('p');
  await expect(head).toHaveText(say(LABELS.noModelHead, lang));
  await expect(rest).toHaveText(say(LABELS.noModelRest, lang));
  await stated(head, 'the line that no model is connected');
  await stated(rest, 'the line that nothing looked at the picture');

  await expect(page.locator(SEL.findingRow), 'no row of findings').toHaveCount(0);
  await expect(page.locator(SEL.ringPlate), 'no ring on the picture').toHaveCount(0);
  await expect(page.locator(SEL.count), 'no count').toHaveCount(0);
  await expect(page.locator(SEL.cut), 'no switch between pictures').toHaveCount(0);
  const text = (await sheetText(page)).toLowerCase();
  for (const word of ['severity', 'गंभीर', ...NOT_ON_A_FACE, ...COUNT_TAIL]) {
    expect(text, `a check with no model says nothing of "${word}"`).not.toContain(word.toLowerCase());
  }
  await retiredNowhere(page, 'the result of a check with no model');
}

/** The headline of a result as one sentence, from what the seeded record holds. */
function headline(lang: Lang, n: number, total: number): string {
  return n === 1 ? say(LABELS.needOne, lang, { total }) : say(LABELS.need, lang, { n, total });
}

for (const lang of LANGS) {
  test.describe(`the facts that never change at 360 px in ${langName(lang)}`, () => {
    test('start: the page says nothing about a model; the pages that ask one say so once', async ({ page }) => {
      await openIn(page, lang, '/');
      const startCheck = async (): Promise<void> => {
        const text = await sheetText(page);
        // The one word of "model" on the start page is the place cell that opens the 3D model.
        const rest = text.replace(say(LABELS.model3d, lang), '');
        expect(rest, 'the start page says nothing about a model').not.toMatch(/model|मॉडल/i);
        expect(text, 'no notice that no model is connected on the start page').not.toContain(say(LABELS.noModelHead, lang));
        await expect(page.locator(SEL.notice), 'no notice on the start page').toHaveCount(0);
        await retiredNowhere(page, 'the start page');
      };
      await startCheck();
      await page.reload();
      await expect(page.locator(SEL.main)).toBeVisible();
      await startCheck();

      // The virtual site asks a model, and says once, in a notice, that none is connected.
      await page.goto('/site');
      const siteCheck = async (): Promise<void> => {
        const head = say(LABELS.noModelHead, lang);
        const notice = sheet(page).locator(SEL.notice).filter({ hasText: head });
        await expect(notice, 'the notice that no model is connected').toHaveCount(1);
        await stated(notice, 'the notice that no model is connected');
        await stated(holding(page, head), 'the line that no model is connected');
        const text = await sheetText(page);
        expect(text.split(head).length - 1, 'it is said once').toBe(1);
        expect(text, 'there is no picture to look at yet, so nothing is said of one').not.toContain(say(LABELS.noModelRest, lang));
        await retiredNowhere(page, 'the virtual site');
      };
      await siteCheck();
      await page.reload();
      await siteCheck();
    });

    test('the virtual site is named as that, on its sheet and on a check made there', async ({ page }) => {
      await useSession(page);
      await openIn(page, lang, '/site');
      const site = say(LABELS.virtualSite, lang);
      const sheetCheck = async (): Promise<void> => {
        await expect(page.locator(SEL.tbTitle), "the title block's first line is the sheet's name").toHaveText(site);
        await retiredNowhere(page, 'the virtual site');
      };
      await sheetCheck();
      await page.reload();
      await sheetCheck();

      // A check made there, answered with the fixture: the result's first picture is named by the same words, once.
      await answerNextCheck(page, MEASURED);
      const answered = page.waitForResponse((r) => r.url().endsWith('/api/checks') && r.request().method() === 'POST', { timeout: 60_000 });
      await act(page, SHARED.check, lang).click();
      const response = await answered;
      expect(response.status(), 'POST /api/checks').toBe(201);
      const run = (await response.json()) as CheckRun;
      await expect(page).toHaveURL(CHECK_URL, { timeout: 45_000 });
      await expect(page.locator(SEL.resultPage)).toBeVisible();

      const resultCheck = async (): Promise<void> => {
        await expect(page.locator(SEL.cut), 'one switch between the pictures').toHaveCount(1);
        await expect(page.locator(SEL.cutCell).nth(0), "the switch's first cell names the picture").toHaveText(site);
        await expect(page.locator(SEL.cutCell).nth(0)).toHaveAttribute('aria-checked', 'true');
        await stated(page.locator(SEL.cutCell).nth(0), 'the first cell of the switch');
        const text = await sheetText(page);
        expect(text.split(site).length - 1, 'the picture is named once').toBe(1);
        await noPlacementOnFace(page, lang, 'the result of the virtual site');
        await retiredNowhere(page, 'the result of the virtual site');
      };
      await resultCheck();
      await page.reload();
      await expect(page.locator(SEL.resultPage)).toBeVisible();
      await resultCheck();

      // In the list of checks, the row carries the view's tag.
      await page.goto('/checks');
      const row = page.locator(S.checkRow).first();
      await expect(row).toBeVisible();
      await expect(row.locator(S.cell).nth(2).locator(SEL.tag), "the row carries the view's tag").toHaveText(run.anchorId);
      await retiredNowhere(page, 'the list of checks');
    });

    test('a check with no model shows no findings and says why', async ({ page }) => {
      await useSession(page);
      await openIn(page, lang, '/');
      const id = await runSiteCheck(page, lang);
      await expectNoModelResult(page, lang);
      await page.reload();
      await expectNoModelResult(page, lang);

      // The row of the list of checks says the same, in the mark with its name, and holds no count.
      await page.goto('/checks');
      const row = page.locator(S.checkRow).first();
      await expect(row).toBeVisible();
      await expect(row.getByRole('link')).toHaveAttribute('href', new RegExp(`/checks/${id}$`));
      const mark = row.getByRole('img', { name: say(LABELS.noModelRow, lang), exact: true });
      await expect(mark, 'the mark of a check that nothing looked at').toHaveCount(1);
      await expect(row.locator(S.noModelTag)).toHaveCount(1);
      await stated(mark, 'the row of the check with no model');
      for (const tail of COUNT_TAIL) await expect(row, `the row holds no count: "${tail}"`).not.toContainText(tail);
    });

    test('an uploaded photograph: the limits are on the Details sheet, not under the picture', async ({ page }) => {
      const { run } = await seedPhotoCheck(page, MEASURED);
      await openIn(page, lang, `/checks/${run.id}`);
      await expect(page.locator(SEL.count)).toBeVisible();
      const face = async (): Promise<void> => {
        await noPlacementOnFace(page, lang, 'the result of an uploaded photograph');
        await retiredNowhere(page, 'the result of an uploaded photograph');
      };
      await face();
      await page.reload();
      await expect(page.locator(SEL.count)).toBeVisible();
      await face();

      // One row ends the page and leads to the Details; the photograph's limit stands there, with its centimetres.
      await expect(page.locator(SEL.detailsRow)).toHaveCount(1);
      await page.locator(SEL.detailsRow).click();
      await expect(page).toHaveURL(new RegExp(`/checks/${run.id}\\?view=record$`));
      await expect(page.locator(SEL.detailsPage)).toBeVisible();
      const placement = detailsRow(page, say(LABELS.placementLabel, lang));
      await expect(placement, 'the Details of the check draw the placement line').toHaveCount(1);
      await expect(placement.locator(S.recValue)).toHaveText(say(LABELS.placement, lang, await placementOf(page, run)));
      await stated(placement, 'the placement line of the Details');
      await retiredNowhere(page, 'the Details of an uploaded photograph');
    });

    test('a virtual-site check shows no placement figure anywhere on its face', async ({ page }) => {
      await useSession(page);
      await openIn(page, lang, '/site');
      await answerNextCheck(page, MEASURED);
      const answered = page.waitForResponse((r) => r.url().endsWith('/api/checks') && r.request().method() === 'POST', { timeout: 60_000 });
      await act(page, SHARED.check, lang).click();
      const response = await answered;
      expect(response.status(), 'POST /api/checks').toBe(201);
      const run = (await response.json()) as CheckRun;
      await expect(page).toHaveURL(CHECK_URL, { timeout: 45_000 });
      await expect(page.locator(SEL.resultPage)).toBeVisible();
      await noPlacementOnFace(page, lang, 'the result of the virtual site');
      await page.reload();
      await expect(page.locator(SEL.resultPage)).toBeVisible();
      await noPlacementOnFace(page, lang, 'the result of the virtual site');

      // A finding opened from it states none either.
      await openCheck(page, run.id, `?n=${numberOf(run, REVIEW_ORDER[0])}`);
      await expect(page.locator(SEL.findingPage)).toBeVisible();
      await noPlacementOnFace(page, lang, 'a finding of the virtual site');

      // Nor does the Details of the check: a view drawn by code has no photograph to place.
      await openCheck(page, run.id, '?view=record');
      await expect(page.locator(SEL.detailsPage)).toBeVisible();
      await expect(detailsRow(page, say(LABELS.placementLabel, lang)), 'the Details of the virtual site hold no placement line').toHaveCount(0);
    });

    test("the model's words are quoted and named on the Details; severity, reason and standard come from the rule table", async ({ page }) => {
      const { run } = await seedPhotoCheck(page, MEASURED);
      const f = findingOf(run, 'COL-S2-B3');
      const table = MEASURED.table['column/missing'];
      if (!table) throw new Error('The fixture holds no rule-table line for a column that is not built.');
      expect(f.note, "the fixture's own note").toBe(MEASURED.named['COL-S2-B3']?.note);
      expect(f.severity, "the record holds the rule table's severity, not the model's").toBe(table.severity);
      expect(f.why, "the record holds the rule table's reason").toBe(table.why);
      expect(f.reference, "the record holds the rule table's standard").toBe(table.reference);
      expect(f.why, "the reason is the pinned sentence's English").toBe(FW.whyColumnMissing.en);
      await openIn(page, lang, `/checks/${run.id}?n=${f.n}`);
      await expect(page.locator(SEL.findingPage)).toBeVisible();

      // The face: the severity word, the reason and the standard are the table's; no quotation, no model's name, no note.
      const face = await sheetText(page);
      await expect(page.locator(S.quote), 'no quotation on the face of a finding').toHaveCount(0);
      expect(face, 'the face names no model').not.toContain(FIXTURE_MODEL);
      expect(face, "the model's note is not on the face").not.toContain(f.note);
      expect(face, 'the face does not name the speakers').not.toContain(say(LABELS.ruleTable, lang));
      await expect(page.locator(SEL.severity), 'one severity mark').toHaveCount(1);
      await expect(page.locator(FS.sevHigh)).toContainText(SHARED.serious[lang]);
      await expect(page.locator(SEL.why), "the reason is the rule table's").toHaveText(FW.whyColumnMissing[lang]);
      await expect(page.locator(FS.standards), "the standard is the rule table's").toHaveText(standardsOf(table.reference));
      await stated(page.locator(SEL.why), "the rule table's reason");

      // The Details: the model's words, named, in quotation marks; the table's words after the table's name.
      await page.locator(SEL.detailsRow).click();
      await expect(page).toHaveURL(new RegExp(`/checks/${run.id}\\?n=${f.n}&view=record$`));
      await expect(page.locator(SEL.detailsPage)).toBeVisible();

      const speaker = say(LABELS.saidModel, lang, { model: FIXTURE_MODEL }).replace(/:$/, '');
      const said = detailsRow(page, speaker);
      await expect(said, 'one row for what the model saw').toHaveCount(1);
      const quote = said.locator(S.quote);
      await expect(quote, 'one quotation on the page').toHaveCount(1);
      await expect(page.locator(S.quote), 'the model has one quotation on the whole sheet').toHaveCount(1);
      await expect(quote).toHaveText(f.note);
      await stated(said, "the model's words");

      const named = detailsRow(page, say(LABELS.ruleTable, lang).replace(/:$/, ''));
      await expect(named, "one row for the rule table's words").toHaveCount(1);
      const words = (await named.locator(S.recValue).innerText()).replace(/\s+/g, ' ').trim();
      const names = table.reference
        .split('; ')
        .filter((x) => x.length > 0)
        .map((x) => x.replace(/\s*\(.*\)$/, ''));
      const at = [words.indexOf(say(LABELS.severityHigh, lang)), words.indexOf(FW.whyColumnMissing[lang]), ...names.map((name) => words.indexOf(name))];
      expect(at.every((i) => i >= 0), `severity, reason and standard are in "${words}"`).toBe(true);
      expect(at, 'in this order').toEqual([...at].sort((a, b) => a - b));
      await stated(named, "the rule table's words");
      await expect(page.locator(SEL.page), 'the old name of the table is gone').not.toContainText('From the code table');
    });

    test('cannot judge and not assessed are said as that', async ({ page }) => {
      const { run } = await seedPhotoCheck(page, HARD);
      const { need, notAssessed, same, total } = tally(run);
      const cannot = run.findings.filter((f) => f.status === 'cannot_judge');
      expect(cannot.length, 'the hard case has elements that cannot be judged').toBeGreaterThan(0);
      expect(notAssessed, 'and elements that were not assessed').toBeGreaterThan(0);
      expect(need.length + notAssessed + same, 'the three counts add up to the total').toBe(total);
      await openIn(page, lang, `/checks/${run.id}`);
      await expect(page.locator(SEL.count)).toBeVisible();
      await expect(page.locator(SEL.count), 'what needs a person leaves the not assessed out').toHaveAttribute('aria-label', headline(lang, need.length, total));

      // "Cannot judge" heads its own group, and its rows wear the broken plate: they are not passes.
      const cannotWord = say(LABELS.cannotJudge, lang);
      const group = page.locator(SEL.groupHead).filter({ hasText: cannotWord });
      await expect(group, 'one group for the elements that cannot be judged').toHaveCount(1);
      await expect(group.locator(S.fig), 'its count').toHaveText(String(cannot.length));
      await stated(group, 'the head of the group that cannot be judged');
      await expect(page.locator(SEL.findingRow).locator(SEL.plateCj), 'one broken plate for each element that cannot be judged').toHaveCount(cannot.length);
      // A pass stands in the list only when its confidence is low: its group says the pass word, in the page's language, and no other does.
      const lowPass = run.findings.filter((f) => f.status === 'as_designed' && need.includes(f.n));
      const passGroup = page.locator(SEL.groupHead).filter({ hasText: say(LABELS.seenBuilt, lang) });
      await expect(passGroup, 'a group for the passes that need a person, when there are some').toHaveCount(lowPass.length > 0 ? 1 : 0);
      if (lowPass.length > 0) await expect(passGroup.locator(S.fig)).toHaveText(String(lowPass.length));

      // "Not assessed" has its own row with its count, and the count is not added to the passes or to what needs a person.
      const na = page.locator(S.naRow);
      await expect(na, 'one row for what was not assessed').toHaveCount(1);
      await expect(na.locator(SEL.seenRow)).toContainText(say(LABELS.notAssessedCount, lang, { n: notAssessed }));
      await stated(na.locator(SEL.seenRow), 'the row that says how many were not assessed');
      if (same > 0) {
        await expect(page.locator(SEL.seenRow).filter({ hasText: say(LABELS.seenWords, lang) }), 'the passes are the seen-built ones only').toContainText(`${same} ${say(LABELS.seenWords, lang)}`);
      }
      expect(await sheetText(page), 'a pass is never called a match').not.toMatch(/match/i);

      // ...its reason is on the row, and the elements behind its plus.
      const calls = run.firstLooks;
      expect(calls, 'the hard case stores its first-look calls').toBeDefined();
      if (calls && calls.failed > 0) {
        const why = na.locator(SEL.why).first();
        await expect(why).toHaveText(say(LABELS.notAssessedCalls, lang, { f: calls.failed, c: calls.calls }));
        await stated(why, 'the reason the elements were not assessed');
      }
      await na.locator(SEL.seenRow).click();
      await expect(na.locator(S.naItems)).toHaveCount(notAssessed);

      // The open finding says "Cannot judge", or "Not assessed" with its reason, and never a pass.
      const one = cannot.find((f) => f.elementId === 'STB-S2-A1') ?? cannot[0];
      if (!one) throw new Error(`Check ${run.id} holds no finding that cannot be judged.`);
      await openCheck(page, run.id, `?n=${one.n}`);
      await expect(page.locator(SEL.findingPage)).toBeVisible();
      const outcome = page.locator(FS.answer);
      await expect(outcome).toHaveText(cannotWord);
      await stated(outcome, 'the outcome of the finding that cannot be judged');
      await expect(page.getByRole('img', { name: say(LABELS.seenName, lang), exact: true }), 'no eye on a finding that cannot be judged').toHaveCount(0);

      const none = run.findings.find((f) => f.status === 'not_assessed');
      if (!none) throw new Error(`Check ${run.id} holds no finding that was not assessed.`);
      await openCheck(page, run.id, `?n=${none.n}`);
      await expect(page.locator(SEL.findingPage)).toBeVisible();
      const unassessed = page.locator(FS.answer);
      await expect(unassessed).toHaveText(say(LABELS.notAssessed, lang));
      await stated(unassessed, 'the outcome of the finding that was not assessed');
      await expect(page.locator(SEL.why)).toContainText(FW.reasonNotAssessed[lang]);
      expect(await sheetText(page), 'no confidence, no match').not.toMatch(/match|confidence|भरोसा/i);
    });

    test('a pass never suggests position was looked at', async ({ page }) => {
      const { run } = await seedPhotoCheck(page, MEASURED);
      const f = findingOf(run, 'COL-S0-C2');
      expect(f.status, 'one of the three wrong passes of the measured run').toBe('as_designed');
      const { cm } = outlineFigures(run);
      const eye = (): Locator => page.getByRole('img', { name: say(LABELS.seenName, lang), exact: true });

      // The result: the eye with its name is the pass; the sentence is not on the screen.
      await openIn(page, lang, `/checks/${run.id}`);
      await expect(page.locator(SEL.count)).toBeVisible();
      await expect(eye(), "the eye's name says what a pass did not check").toHaveCount(1);
      const result = await sheetText(page);
      expect(result, "the eye's sentence is its name, not a line on the screen").not.toContain(say(LABELS.seenName, lang));
      expect(result, 'the result names no match').not.toMatch(/match|smallest shift|as designed/i);
      await retiredNowhere(page, 'the result of a pass');

      // A pass's own sheet: the eye again, the word "Seen built", and nothing that sounds like a match.
      await openCheck(page, run.id, `?n=${f.n}`);
      await expect(page.locator(SEL.findingPage)).toBeVisible();
      await expect(eye(), 'the eye on the sheet of a pass').toHaveCount(1);
      await expect(page.locator(FS.answer)).toHaveText(say(LABELS.seenBuilt, lang));
      await stated(page.locator(FS.answer), 'the pass word');
      const text = await sheetText(page);
      for (const word of [/match/i, /smallest shift/i, /as designed/i]) expect(text, `a pass is not described as ${word}`).not.toMatch(word);
      for (const first of [LABELS.noDifference.en, LABELS.noDifference.hi]) expect(text, "the first build's words are gone").not.toContain(first);
      expect(text, "the eye's sentence is its name, not a line on the screen").not.toContain(say(LABELS.seenName, lang));
      await noPlacementOnFace(page, lang, 'the sheet of a pass');
      await retiredNowhere(page, 'a pass');

      // Its Details say what the pass did not check, and the outline it was placed within.
      await openCheck(page, run.id, `?n=${f.n}&view=record`);
      await expect(page.locator(SEL.detailsPage)).toBeVisible();
      const row = detailsRow(page, say(LABELS.seenBuilt, lang));
      await expect(row).toHaveCount(1);
      await expect(row.locator(S.recValue)).toHaveText(`${say(LABELS.measuredPass, lang)} ${say(LABELS.passOutline, lang, { cm })}`);
      await stated(row, "the pass's row of the Details");
    });

    test('two decisions, and what follows them', async ({ page }) => {
      const { run } = await seedPhotoCheck(page, MEASURED);
      const [firstId, secondId] = REVIEW_ORDER;
      const first = findingOf(run, firstId);
      const second = findingOf(run, secondId);
      await openIn(page, lang, `/checks/${run.id}?n=${first.n}`);
      await expect(page.locator(SEL.findingPage)).toBeVisible();

      // Undecided: two keys, the main one inked and last. Nothing says that either can be undone, or that nothing is sent.
      const block = titleBlock(page);
      const confirm = keyNamed(block, LABELS.confirm, lang);
      const falseAlarm = keyNamed(block, LABELS.falseAlarm, lang);
      await expect(block.locator(SEL.key), 'two keys').toHaveCount(2);
      await expect(confirm).toHaveCount(1);
      await expect(falseAlarm).toHaveCount(1);
      await expectKeyOrder(page);
      await expect(confirm, 'Confirm is the inked key').toHaveClass(/(^|\s)key--ink(\s|$)/);
      await stated(confirm, 'the key that confirms');
      await stated(falseAlarm, 'the key that calls it a false alarm');
      await expect(keyNamed(block, LABELS.undo, lang), 'nothing to undo yet').toHaveCount(0);
      await retiredNowhere(page, 'a finding');

      // Confirmed: a stamp, and Undo offered as a key. The page says nothing of who decided.
      await confirm.click();
      const decided = page.locator(FS.decided);
      await expect(decided).toHaveAttribute('data-decided', 'confirmed');
      await expect(page.locator(SEL.stamp)).toHaveText(say(LABELS.confirmedStamp, lang));
      await stated(decided, 'the stamp of a decision');
      const undo = keyNamed(block, LABELS.undo, lang);
      await expect(undo, 'Undo is offered after a decision').toHaveCount(1);
      await stated(undo, 'the key that undoes the decision');
      expect(await sheetText(page), 'the page does not say who decided').not.toMatch(/by you|आपने/i);
      await retiredNowhere(page, 'a confirmed finding');

      // Undo takes the stamp away and gives the two keys back.
      await undo.click();
      await expect(page.locator(SEL.stamp), 'the stamp is gone').toHaveCount(0);
      await expect(keyNamed(block, LABELS.confirm, lang)).toHaveCount(1);
      await expect(keyNamed(block, LABELS.falseAlarm, lang)).toHaveCount(1);

      // A false alarm, on another element, is the same.
      await openCheck(page, run.id, `?n=${second.n}`);
      await expect(page.locator(SEL.findingPage)).toBeVisible();
      await keyNamed(titleBlock(page), LABELS.falseAlarm, lang).click();
      await expect(page.locator(FS.decided)).toHaveAttribute('data-decided', 'dismissed');
      await expect(page.locator(SEL.stamp)).toHaveText(say(LABELS.falseAlarm, lang));
      await expect(keyNamed(titleBlock(page), LABELS.undo, lang), 'Undo is offered after a false alarm').toHaveCount(1);
      expect(await sheetText(page), 'the page does not say who decided').not.toMatch(/by you|आपने/i);
      await retiredNowhere(page, 'a finding called a false alarm');

      // The issue is where sending happens: the message is a field, the keys are Copy and Send, and opening the page sends nothing.
      const requests: string[] = [];
      page.on('request', (r) => requests.push(r.url()));
      await openCheck(page, run.id, `?n=${first.n}&issue=1`);
      await expect(page.locator(S.messageField), 'the message is a field').toBeVisible();
      await expect(page.locator(SEL.messageText)).toBeVisible();
      const issueBlock = titleBlock(page);
      await expect(keyNamed(issueBlock, LABELS.copy, lang), 'the key that copies').toHaveCount(1);
      const send = keyNamed(issueBlock, LABELS.send, lang);
      await expect(send, 'the key that sends').toHaveCount(1);
      await expect(send, 'Send is the inked key, and it leads out only when pressed').toHaveClass(/(^|\s)key--ink(\s|$)/);
      await expect(send).toHaveAttribute('href', /^https:\/\/wa\.me\//);
      await stated(send, 'the key that sends');
      expect(requests.filter((url) => url.includes('wa.me')), 'nothing was sent by opening the page').toEqual([]);
      await retiredNowhere(page, 'the issue');
    });

    test("a draft with no model behind it shows the server's own sentence", async ({ page }) => {
      const { run } = await seedPhotoCheck(page, MEASURED);
      const f = findingOf(run, REVIEW_ORDER[0]);

      // No model is connected on this server: it drafts with its template, and says nothing about it.
      await openIn(page, lang, `/checks/${run.id}?n=${f.n}&issue=1`);
      await expect(page.locator(SEL.messageText)).toBeVisible();
      await expect(page.locator(SEL.notice), 'no sentence about who wrote the draft').toHaveCount(0);
      expect(await sheetText(page), 'nothing about a template or a model under the draft').not.toMatch(/template|टेम्पलेट/i);
      await retiredNowhere(page, 'the issue');

      // When the model was asked and gave nothing usable, the server says so, and the page shows its sentence as the server wrote it.
      const failure = { outcome: 'invalid', message: say(LABELS.draftFailure, 'en') };
      await page.route('**/api/issues/draft', async (route) => {
        const response = await route.fetch();
        const body = (await response.json()) as Record<string, unknown>;
        await route.fulfill({ status: response.status(), json: { ...body, failure } });
      });
      await page.reload();
      await expect(page.locator(SEL.messageText)).toBeVisible();
      const notice = page.locator(SEL.notice);
      await expect(notice, "the server's own sentence").toHaveCount(1);
      await expect(notice).toHaveText(failure.message);
      await expect(notice.locator('span')).toHaveAttribute('lang', 'en');
      await stated(notice, "the server's sentence about the draft");
      expect(await sheetText(page), 'the note names no model').not.toContain(FIXTURE_MODEL);
      await retiredNowhere(page, 'the issue with a failed draft');
    });

    test('the sample job carries "sample job" in its name wherever it is named', async ({ page }) => {
      const name = say(LABELS.projectPlant, lang);

      // The start page: the job block's name.
      await openIn(page, lang, '/');
      await expect(page.locator(S.jobName)).toHaveText(name);
      await stated(page.locator(S.jobName), 'the name of the sample job on the start page');
      await retiredNowhere(page, 'the start page');

      // The records of the plant job: the second line of the title block.
      await page.goto(`/records/${PLANT.project}`);
      await expect(page.locator(SEL.tbSub)).toHaveText(name);
      await noHousing(page, 'the records');
      await retiredNowhere(page, 'the records');

      // The page before the camera names the job in the title block's first line and never the housing block.
      await page.goto(`/units/${PLANT.project}/${PLANT.sheet}`);
      await expect(page.locator(SEL.tbTitle)).toHaveText(name);
      await noHousing(page, 'the unit view before the camera');
      await retiredNowhere(page, 'the unit view before the camera');

      // A stored unit check names it under the room.
      const { check } = await seedUnitCheck(page, 'no_sheet');
      await page.goto(`/unit/${check.id}`);
      await expect(page.locator(SEL.tbSub)).toHaveText(name);
      await noHousing(page, 'the unit check');
      await retiredNowhere(page, 'the unit check');
    });

    test('the measured page says what the screens no longer say', async ({ page }) => {
      await openIn(page, lang, '/privacy?view=measured');
      await expect(page.locator(S.noteHead).first()).toBeVisible();
      const check = async (): Promise<void> => {
        await expect(page.locator(S.noteHead).first(), 'the first group is the limits').toHaveText(say(LABELS.limitsTitle, lang));
        const limits = page.locator(S.notesList).first().locator('li');
        await expect(limits, 'the limits are two notes').toHaveCount(2);
        const seen = limits.filter({ hasText: say(LABELS.measuredSeen, lang) });
        const pass = limits.filter({ hasText: say(LABELS.measuredPass, lang) });
        await expect(seen, 'what a model looking at a photo does not do').toHaveCount(1);
        await expect(pass, 'what a pass did not check').toHaveCount(1);
        await stated(seen, 'the note that nothing was measured');
        await stated(pass, 'the note that a pass did not check position or size');
        await retiredNowhere(page, 'the measured page');
      };
      await check();
      await page.reload();
      await expect(page.locator(S.noteHead).first()).toBeVisible();
      await check();
    });
  });
}

// Every screen of the list (one entry a screen) is opened once in each language and read. A language block (the first landing) and
// a screen that needs the camera are not opened here: the first has no language chosen, and the second opens in the live project.
for (const lang of LANGS) {
  test.describe(`on every screen at 360 px in ${langName(lang)}`, () => {
    for (const screen of SCREENS) {
      if (screen.name === 'language' || screen.needs === 'camera') continue;
      test(`the retired words are on no screen, and Hindi pages keep Latin digits and no middle dot joins facts: ${screen.name}`, async ({ page }) => {
        test.setTimeout(180_000);
        await screen.open(page, lang);
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
        await retiredNowhere(page, screen.name);
        await latinAndNoDot(page, lang, screen.name);
      });
    }
  });
}
