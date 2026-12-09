/**
 * The result of a check on a phone (`/checks/:id`, 360 x 800, touch), in each state: an uploaded photograph with five to review, the
 * hard case where part was not assessed, nothing to review, and one that needs a person. Written by reading the finished code
 * (`web/src/ui/result/ResultPhone.tsx`, `parts.tsx`, `model.ts`, `text.ts`, `web/src/ui/draw/`) and not run.
 *
 * Every figure is worked out from the record the test seeded (`tally`, `numberOf`, `run.view`), never typed. The rest line is the
 * repaired build's ("{n} seen built. Position and size not checked. That is not a sign-off."), with its third limit line; the first
 * build's sentence ("{n} show no difference") is asserted to be gone. No scale bar is drawn on any screen (revision 1.1).
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { CheckRun } from '../shared/api';
import { DEMO, FIXTURE_MODEL } from './env';
import { HARD, HARD_REVIEW } from './fixtures/hard';
import { ALL_PASS, MEASURED, REVIEW_ORDER } from './fixtures/measured';
import { act, chooseLang, expectShell, foot, openCheck, shownName, type Lang } from './helpers';
import { S, W } from './pins/result';
import { numberOf, seedPhotoCheck, tally, type AnswerSet } from './seed';
import { SEL } from './selectors';
import { like, OUTCOME, said, W as SHARED } from './words';

test.use({ viewport: { width: 360, height: 800 }, hasTouch: true });

const LANGS: readonly Lang[] = ['en', 'hi'];
const DEVANAGARI_DIGIT = /[०-९]/;

/** Seeds a check from `set`, opens its result in `lang`, and waits for the answer line. */
async function openResult(page: Page, set: AnswerSet, lang: Lang, session?: string): Promise<{ run: CheckRun; session: string }> {
  await chooseLang(page, lang);
  const seeded = await seedPhotoCheck(page, set, session);
  await openCheck(page, seeded.run.id);
  await expect(page.locator(SEL.answer)).toBeVisible();
  await expectShell(page, lang, 'phone');
  return seeded;
}

/** The number that leads or follows the count sentence, whichever the language puts first. */
function needOf(sentence: string, lang: Lang): { n: number; total: number } {
  const [first, second] = sentence.match(/\d+/g)?.map(Number) ?? [];
  if (first === undefined || second === undefined) throw new Error(`No count in "${sentence}"`);
  return lang === 'en' ? { n: first, total: second } : { n: second, total: first };
}

/** The numbers of the rows of the list, in the order the page shows them. */
async function rowNumbers(page: Page): Promise<number[]> {
  return page.locator(SEL.row).evaluateAll((els) => els.map((el) => Number(el.getAttribute('data-n'))));
}

/** The placing line and the two lines under it, as the finished `limitLines()` rounds them. */
function limitSentences(run: CheckRun, lang: Lang): string[] {
  const outlineErrorCm = run.view?.outlineErrorCm;
  const atM = run.view?.atM;
  if (outlineErrorCm === undefined || atM === undefined) throw new Error(`Check ${run.id} stored no outline error; an uploaded photograph carries one.`);
  const cm = Math.round(outlineErrorCm);
  const m = Math.round(atM);
  return [said(SHARED.limitOutline, lang, { cm, m }), said(SHARED.limitVisual, lang), said(W.limitRepaired, lang)];
}

/** The picture's ring plates: their numbers and addresses, in the order drawn. */
async function ringsOf(page: Page): Promise<{ n: number; href: string | null }[]> {
  return page.locator(SEL.ringPlate).evaluateAll((els) => els.map((el) => ({ n: Number(el.getAttribute('data-n')), href: el.getAttribute('href') })));
}

/** Two whole rows of the list show above the foot band before any scrolling (R4 of the revision). */
async function twoRowsAboveFoot(page: Page): Promise<void> {
  await page.evaluate(() => window.scrollTo(0, 0));
  const band = await foot(page).boundingBox();
  expect(band, 'the foot band has a box').not.toBeNull();
  for (const i of [0, 1]) {
    const box = await page.locator(SEL.row).nth(i).boundingBox();
    expect(box, `row ${i + 1} has a box`).not.toBeNull();
    expect(box!.y + box!.height, `row ${i + 1} ends above the foot band`).toBeLessThanOrEqual(band!.y + 0.5);
  }
}

/** The one button of the foot band and where it leads. */
async function onlyFootButton(page: Page, pin: typeof W.startWorst | typeof W.checkAnother, lang: Lang, vars?: Record<string, string | number>): Promise<Locator> {
  const band = foot(page);
  await expect(band.locator(SEL.mainButton), 'one button in the foot band').toHaveCount(1);
  await expect(band.locator(SEL.altButton), 'no outlined button in the foot band').toHaveCount(0);
  const button = act(band, pin, lang, vars);
  await expect(button).toHaveCount(1);
  return button;
}

test.describe('an uploaded photograph: the count, the picture with rings, the limits, the list, and where to start', () => {
  for (const lang of LANGS) {
    test(`measured, ${lang === 'en' ? 'English' : 'Hindi'}`, async ({ page }) => {
      const { run } = await openResult(page, MEASURED, lang);
      const { need, notAssessed, same, total } = tally(run);
      expect(need.length, 'the fixture has five that need a person').toBe(REVIEW_ORDER.length);
      expect(notAssessed, 'the measured check leaves nothing not assessed').toBe(0);
      expect(need.length + notAssessed + same).toBe(total);
      const order = REVIEW_ORDER.map((id) => numberOf(run, id));

      // the header: the project with no middle dot, and the sheet
      await expect(page.locator(SEL.projectLink)).toHaveText(shownName(run.projectName));
      await expect(page.locator(SEL.place)).toHaveText(`P1 ${said(W.whereP1, lang)}`);
      await expect(page.locator(SEL.header)).not.toContainText('·');

      // the count, and what is not claimed: three sentences, each in its own span, the first build's sentence gone
      await expect(page.locator(SEL.answer)).toHaveText(said(SHARED.need, lang, { n: need.length, total }));
      await expect(page.locator(SEL.rest)).toHaveText(said(SHARED.restRepaired, lang, { n: same }));
      await expect(page.locator(S.restSpan)).toHaveCount(3);
      await expect(page.locator(SEL.rest)).not.toContainText(like(SHARED.rest, lang));
      if (lang === 'en') await expect(page.locator(SEL.rest)).toContainText('sign‑off');

      // the picture has loaded, and rings only what needs a person; each plate is a link to its finding
      const image = page.locator(SEL.pic).getByRole('img').first();
      await expect.poll(() => image.evaluate((el) => (el as HTMLImageElement).naturalWidth), { message: 'the stored photograph has loaded' }).toBeGreaterThan(0);
      const rings = await ringsOf(page);
      expect(rings.map((r) => r.n).sort((a, b) => a - b), 'one ring plate for each number that needs a person').toEqual([...need].sort((a, b) => a - b));
      for (const ring of rings) expect(ring.href, `plate ${ring.n} leads to its finding`).toMatch(new RegExp(`/checks/${run.id}\\?n=${ring.n}$`));
      await expect(page.locator(S.ringCannot), 'no plate is dashed: nothing here cannot be judged').toHaveCount(0);

      // the limits, in the ink band under the picture; no scale bar anywhere
      await expect(page.locator(SEL.limits)).toHaveText(limitSentences(run, lang));
      await expect(page.locator(SEL.scaleBar)).toHaveCount(0);

      // the drawing is a toggle, off at first
      const show = act(page, W.showDrawing, lang);
      await expect(show).toHaveAttribute('aria-pressed', 'false');
      await expect(page.locator(SEL.design)).toHaveCount(0);
      await show.click();
      await expect(page.locator(SEL.design)).toHaveCount(1);
      const hide = act(page, W.hideDrawing, lang);
      await expect(hide).toHaveAttribute('aria-pressed', 'true');
      await expect(act(page, W.showDrawing, lang)).toHaveCount(0);

      // the quiet line: the model, the seconds and the rupees, one span each
      await expect(page.locator(SEL.quiet)).toHaveCount(1);
      const items = page.locator(S.quietItem);
      await expect(items).toHaveCount(3);
      await expect(items.nth(0)).toHaveText(FIXTURE_MODEL);
      await expect(items.nth(1)).toHaveText(`${Math.round(run.durationMs / 1000)} s`);
      await expect(items.nth(2)).toHaveText(/^₹\d/);
      await expect(page.locator(SEL.quiet)).not.toContainText('·');

      // the list: its head and the five rows in review order, worst first
      await expect(page.locator(SEL.listHead)).toHaveCount(1);
      await expect(page.locator(SEL.listHead)).toContainText(said(W.worstFirst, lang));
      await expect(page.locator(SEL.listHead)).toContainText(said(W.secondLook, lang));
      expect(await rowNumbers(page), 'the rows are in review order').toEqual(order);
      for (const [i, n] of order.entries()) {
        const row = page.locator(SEL.row).nth(i);
        const finding = run.findings.find((f) => f.n === n);
        expect(finding, `finding ${n}`).toBeDefined();
        await expect(row).toHaveAttribute('href', new RegExp(`/checks/${run.id}\\?n=${n}$`));
        await expect(row.locator(SEL.rowOut)).toContainText(said(OUTCOME[finding!.status], lang));
        await expect(row.locator(SEL.rowConf)).toHaveText(said(W.agree, lang));
      }
      await twoRowsAboveFoot(page);

      // the passes are behind one closed line
      await expect(page.locator(S.passes)).toHaveCount(1);
      await expect(page.locator(S.passes)).not.toHaveAttribute('open', /.*/);
      await expect(page.locator(S.passesSummary)).toHaveText(said(W.restRepairedShort, lang, { n: same }));
      await expect(page.locator(S.naList), 'nothing was left unassessed').toHaveCount(0);
      await expect(page.locator(S.line)).toHaveCount(0);

      // the foot band: one button, to the worst
      const start = await onlyFootButton(page, W.startWorst, lang, { n: order[0]! });
      await expect(start).toHaveAttribute('href', new RegExp(`/checks/${run.id}\\?n=${order[0]}$`));

      if (lang === 'hi') {
        await expect(page.locator('body')).not.toContainText(DEVANAGARI_DIGIT);
      }
    });
  }
});

test.describe('the hard case keeps what was not assessed apart', () => {
  for (const lang of LANGS) {
    test(`hard, ${lang === 'en' ? 'English' : 'Hindi'}`, async ({ page }) => {
      const { run } = await openResult(page, HARD, lang);
      const { need, notAssessed, same, total } = tally(run);
      const calls = run.firstLooks;
      expect(calls, 'the hard case stores its first-look calls').toBeDefined();
      expect(need.length, 'the hard case needs a person for the eleven it names').toBe(HARD_REVIEW.length);
      expect(notAssessed, 'the hard case leaves some elements not assessed').toBeGreaterThan(0);
      expect(need.length + notAssessed + same, 'the three counts add up to the total').toBe(total);
      expect(total, 'the total is every element of the view').toBe(run.marks.length);
      expect(need.length, 'what needs a person is a part of the view, not the whole').toBeLessThan(total);

      // the count is the eleven, never the whole view and never the not-assessed added in
      const answer = await page.locator(SEL.answer).innerText();
      expect(answer).toBe(said(SHARED.need, lang, { n: need.length, total }));
      expect(needOf(answer, lang)).toEqual({ n: need.length, total });

      // the rest line counts only what was seen built
      await expect(page.locator(SEL.rest)).toHaveText(said(SHARED.restRepaired, lang, { n: same }));
      const rest = await page.locator(SEL.rest).innerText();

      // under the count one line: how many were not assessed, and the way to check again
      const line = page.locator(S.line);
      await expect(line).toHaveCount(1);
      await expect(line).toContainText(said(W.notAssessedStop, lang, { n: notAssessed }));
      const again = act(line, W.checkAgain, lang);
      await expect(again).toHaveCount(1);
      await expect(again).toHaveClass(/(^|\s)ctl(\s|$)/);
      await expect(again).toHaveAttribute('href', `/a/${run.projectId}/${run.anchorId}`);
      await expect(foot(page).getByText(said(W.checkAgain, lang), { exact: true }), 'Check again is not in the foot band').toHaveCount(0);

      // the three numbers on the screen are the three of the record, and they add up (settled point 1)
      const onScreen = {
        need: needOf(answer, lang).n,
        notAssessed: Number(/\d+/.exec(await page.locator(S.lineText).innerText())?.[0]),
        same: Number(/\d+/.exec(rest)?.[0]),
      };
      expect(onScreen).toEqual({ need: need.length, notAssessed, same });
      expect(onScreen.need + onScreen.notAssessed + onScreen.same).toBe(total);

      // rings only for what needs a person; the three that cannot be judged are dashed on the picture and in the list
      const cannot = run.findings.filter((f) => f.status === 'cannot_judge').map((f) => f.n);
      expect(cannot.length, 'the hard case has three that cannot be judged').toBe(3);
      const rings = await ringsOf(page);
      expect(rings.map((r) => r.n).sort((a, b) => a - b)).toEqual([...need].sort((a, b) => a - b));
      await expect(page.locator(S.ringCannot)).toHaveCount(cannot.length);
      await expect(page.locator(S.rowDashed)).toHaveCount(cannot.length);

      // the list is grouped by outcome in review order, each group with its count
      const order = HARD_REVIEW.map((id) => numberOf(run, id));
      const statusOf = (n: number) => run.findings.find((f) => f.n === n)!.status;
      const groups: { status: ReturnType<typeof statusOf>; items: number[] }[] = [];
      for (const n of order) {
        const group = groups.find((g) => g.status === statusOf(n));
        if (group) group.items.push(n);
        else groups.push({ status: statusOf(n), items: [n] });
      }
      expect(groups.length, 'several outcomes, so the list has headings').toBeGreaterThan(1);
      const headings = page.locator(SEL.group);
      await expect(headings).toHaveCount(groups.length);
      for (const [i, g] of groups.entries()) {
        await expect(headings.nth(i)).toContainText(said(OUTCOME[g.status], lang));
        await expect(page.locator(S.groupCount).nth(i)).toHaveText(String(g.items.length));
      }
      await expect(page.locator(S.groupCount)).toHaveCount(groups.length);
      expect(await rowNumbers(page), 'the rows follow the groups').toEqual(groups.flatMap((g) => g.items));

      // "{n} not assessed" is one closed line; it opens to the reason and to each element
      await expect(page.locator(S.naList)).toHaveCount(1);
      await expect(page.locator(S.naList)).not.toHaveAttribute('open', /.*/);
      await expect(page.locator(S.naSummary)).toHaveText(said(W.notAssessedWhich, lang, { n: notAssessed }));
      await page.locator(S.naSummary).click();
      await expect(page.locator(S.naList)).toHaveAttribute('open', /.*/);
      const notes = page.locator(S.naNote);
      if (calls && calls.failed > 0) await expect(notes.first()).toHaveText(said(W.notAssessedCalls, lang, { f: calls.failed, c: calls.calls }));
      for (const failure of new Set((run.modelFailures ?? []).map((m) => m.message))) await expect(notes.filter({ hasText: failure })).toHaveCount(1);
      const links = page.locator(S.naLink);
      await expect(links).toHaveCount(notAssessed);
      const notAssessedNumbers = run.findings.filter((f) => f.status === 'not_assessed').map((f) => f.n);
      expect(await links.evaluateAll((els) => els.map((el) => el.getAttribute('href')))).toEqual(notAssessedNumbers.map((n) => expect.stringMatching(new RegExp(`/checks/${run.id}\\?n=${n}$`))));
      // each element is a plain link: no plate and no confidence
      await expect(page.locator(S.naList).locator(SEL.plate)).toHaveCount(0);
      await expect(page.locator(S.naList).locator(SEL.rowConf)).toHaveCount(0);

      // the passes stay behind their own closed line
      await expect(page.locator(S.passesSummary)).toHaveText(said(W.restRepairedShort, lang, { n: same }));

      // the foot band still leads to the worst
      const first = order[0]!;
      const start = await onlyFootButton(page, W.startWorst, lang, { n: first });
      await expect(start).toHaveAttribute('href', new RegExp(`/checks/${run.id}\\?n=${first}$`));

      if (lang === 'hi') await expect(page.locator('body')).not.toContainText(DEVANAGARI_DIGIT);
    });
  }
});

test.describe('nothing needs a person is not a sign-off', () => {
  for (const lang of LANGS) {
    test(`all pass, ${lang === 'en' ? 'English' : 'Hindi'}`, async ({ page }) => {
      const { run } = await openResult(page, ALL_PASS, lang);
      const { need, notAssessed, same, total } = tally(run);
      expect(need, 'nothing needs a person').toEqual([]);
      expect(notAssessed).toBe(0);
      expect(same).toBe(total);

      await expect(page.locator(SEL.resultNone)).toHaveCount(1);
      await expect(page.locator(SEL.answer)).toHaveText(said(SHARED.need, lang, { n: 0, total }));
      await expect(page.locator(SEL.rest)).toHaveText(said(SHARED.restRepaired, lang, { n: total }));
      await expect(page.locator(S.restSpan)).toHaveCount(3);
      if (lang === 'en') await expect(page.locator(SEL.rest)).toContainText('sign‑off');

      // no ring, no list, and no mark that reads as an approval
      await expect(page.locator(SEL.ringPlate)).toHaveCount(0);
      await expect(page.locator(SEL.row)).toHaveCount(0);
      await expect(page.locator(SEL.listHead)).toHaveCount(0);
      await expect(page.locator(SEL.main)).not.toContainText(/[✓✔☑]/);
      await expect(page.locator(SEL.limits)).toHaveText(limitSentences(run, lang));

      // every pass is still reachable, behind one closed line
      await expect(page.locator(S.passesSummary)).toHaveText(said(W.restRepairedShort, lang, { n: total }));
      await expect(page.locator(S.passes)).not.toHaveAttribute('open', /.*/);

      // the one action is to check another view, not to start or to report
      const another = await onlyFootButton(page, W.checkAnother, lang);
      await expect(another).toHaveAttribute('href', `/a/${run.projectId}/${run.anchorId}`);
      await expect(act(foot(page), W.startWorst, lang, { n: 1 })).toHaveCount(0);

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
  const res = await page.request.get(`/api/projects/${DEMO.project}`);
  expect(res.status(), `GET /api/projects/${DEMO.project}`).toBe(200);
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
    test(`the sentence is the singular, ${lang === 'en' ? 'English' : 'Hindi'}`, async ({ page }) => {
      await chooseLang(page, lang);
      const { set, session, elementId } = await oneMissSet(page);
      const { run } = await openResult(page, set, lang, session);
      const { need, total } = tally(run);
      expect(need, 'one finding needs a person').toEqual([numberOf(run, elementId)]);
      await expect(page.locator(SEL.answer)).toHaveText(said(W.needOne, lang, { total }));
      if (lang === 'en') await expect(page.locator(SEL.answer)).not.toContainText(/\bneed a person\b/);
      await expect(page.locator(SEL.ringPlate)).toHaveCount(1);
      await expect(page.locator(SEL.row)).toHaveCount(1);
      const start = await onlyFootButton(page, W.startWorst, lang, { n: need[0]! });
      await expect(start).toHaveAttribute('href', new RegExp(`/checks/${run.id}\\?n=${need[0]}$`));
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
      await expect(page.locator(SEL.header)).not.toContainText(/\bmatch(es|ed)?\b/i);
      await expect(foot(page)).not.toContainText(/\bmatch(es|ed)?\b/i);
    });
  }
});
