/**
 * The laptop's own screens, at 1280 x 720 unless a test says another size. There is one markup for the phone and the laptop
 * (`web/src/ui/kit/Sheet.tsx`): from 960 px, or short and landscape, the same sheet lies on the board with a 4 px border, zone
 * numbers and letters and centring marks, the picture on the left, and a strip on the right whose foot is the title block.
 * Written by reading the finished code (`ResultSheet.tsx`, `FindingSheet.tsx`, `RecordSheet.tsx`, `system.css`, `s3.css`,
 * `s4.css`, `record.css`) and not run. Every figure is worked out from the record the test seeded (`tally`, `numberOf`, the
 * server's own record of a finding), never typed.
 *
 * The first half of this file is the sheet on the board, the result, a row opening its finding, Confirm and Undo; the second half is
 * the Details of a virtual-site check (what it scored), the way back to the virtual site, the Details of a finding beside what an
 * agent receives (at 360 and at 1280 px), and the list of checks as a revision table.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { CheckRun } from '../shared/api';
import type { FindingStatus } from '../shared/findings';
import { FIXTURE_MODEL } from './env';
import { MEASURED, PLANTED, REVIEW_ORDER } from './fixtures/measured';
import { act, CHECK_URL, chooseLang, expectKeyOrder, expectShell, openCheck, runSiteCheck, shownName, titleBlock, useSession, type Lang } from './helpers';
import { S, W } from './pins/wide';
import { answerNextCheck, numberOf, seedPhotoCheck, storedRun, tally } from './seed';
import { SEL } from './selectors';
import { OUTCOME, RETIRED, said, W as SHARED, type Pin } from './words';

test.use({ viewport: { width: 1280, height: 720 } });

const LANGS: readonly Lang[] = ['en', 'hi'];
const DEVANAGARI_DIGIT = /[०-९]/;
const langName = (lang: Lang): string => (lang === 'en' ? 'English' : 'Hindi');
const escapeRe = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The rupees as the product writes them: two places under 10, whole rupees grouped in the Indian way from 10. */
const rupeesOf = (value: number): string => `₹${value < 10 ? value.toFixed(2) : Math.round(value).toLocaleString('en-IN')}`;
const secondsOf = (ms: number): string => `${Math.round(ms / 1000)} s`;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
const rightOf = (b: Box): number => b.x + b.width;
const bottomOf = (b: Box): number => b.y + b.height;

/** The box of something that is on the screen; a missing box is a failure with the thing's name. */
async function boxOf(loc: Locator, what: string): Promise<Box> {
  const box = await loc.first().boundingBox();
  if (!box) throw new Error(`${what} has no box on the screen.`);
  return box;
}

/** `inner` lies inside `outer`, give or take a pixel of rounding. */
function lies(inner: Box, outer: Box, slack = 1): boolean {
  return inner.x >= outer.x - slack && inner.y >= outer.y - slack && rightOf(inner) <= rightOf(outer) + slack && bottomOf(inner) <= bottomOf(outer) + slack;
}

/** Seeds a check from the measured fixture, opens it (with `query`) in `lang`, and waits for the sheet. */
async function openWide(page: Page, lang: Lang, query = ''): Promise<{ run: CheckRun; session: string }> {
  await chooseLang(page, lang);
  const seeded = await seedPhotoCheck(page, MEASURED);
  await openCheck(page, seeded.run.id, query);
  await expectShell(page, lang);
  return seeded;
}

/** The rows of the list, in the order the page shows them: each one's number and whether a decision is marked on it. */
async function rowState(page: Page): Promise<{ n: number; decided: string | null }[]> {
  return page.locator(SEL.findingRow).evaluateAll((els) => els.map((el) => ({ n: Number(el.getAttribute('data-n')), decided: el.getAttribute('data-decided') })));
}

/** The picture's ring plates: their numbers and addresses, in the order drawn. */
async function ringsOf(page: Page): Promise<{ n: number; href: string | null }[]> {
  return page.locator(SEL.ringPlate).evaluateAll((els) => els.map((el) => ({ n: Number(el.getAttribute('data-n')), href: el.getAttribute('href') })));
}

/** The stored photograph has loaded into the picture. */
async function pictureLoaded(page: Page): Promise<void> {
  const image = page.locator(SEL.pic).getByRole('img').first();
  await expect.poll(() => image.evaluate((el) => (el as HTMLImageElement).naturalWidth), { message: 'the stored photograph has loaded' }).toBeGreaterThan(0);
}

/** The standards of a finding as its sheet says them: the full names with their brackets taken off, joined by commas. */
function standardsOf(reference: string): string {
  return reference
    .split('; ')
    .filter((x) => x.length > 0)
    .map((x) => x.replace(/\s*\(.*\)$/, ''))
    .join(', ');
}

/** The document does not scroll: a sheet on the board is one frame. The strip may scroll inside it. */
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

/** The sheet's border and whether its zone numbers and centring marks are drawn, as the page computes them. */
async function frameLook(page: Page): Promise<{ border: string; zones: boolean; marks: boolean }> {
  const border = await page.locator(SEL.sheet).evaluate((el) => getComputedStyle(el).borderTopWidth);
  const zones = await page.locator(S.zones).first().isVisible();
  const marks = await page.locator(S.centring).first().isVisible();
  return { border, zones, marks };
}

test('from 960 px the sheet lies on the board with its border and zones; below it the screen is the sheet', async ({ page }) => {
  await chooseLang(page, 'en');
  const { run } = await seedPhotoCheck(page, MEASURED);
  const n = numberOf(run, REVIEW_ORDER[0]);

  // At 959 by 720 the screen is the sheet: no border, no zones, no centring marks, and the title block spans the width.
  await page.setViewportSize({ width: 959, height: 720 });
  await openCheck(page, run.id);
  await expect(page.locator(S.zones), 'the zone numbers and letters are in the page').toHaveCount(2);
  await expect(page.locator(S.zones).first(), 'no zone numbers below 960 px').toBeHidden();
  await expect(page.locator(S.centring).first(), 'no centring marks below 960 px').toBeHidden();
  expect((await frameLook(page)).border, 'no border below 960 px').toBe('0px');
  const phoneSheet = await boxOf(page.locator(SEL.sheet), 'the sheet at 959 px');
  const phoneBlock = await boxOf(titleBlock(page), 'the title block at 959 px');
  expect(phoneSheet.width, 'the sheet is the screen').toBeGreaterThan(900);
  expect(Math.abs(phoneBlock.width - phoneSheet.width), 'the title block spans the sheet').toBeLessThanOrEqual(1);
  expect(phoneBlock.x, 'the title block starts at the sheet\'s edge').toBeLessThanOrEqual(phoneSheet.x + 1);

  // At 960 by 720 the sheet lies on the board: a 4 px border, zones, centring marks.
  await page.setViewportSize({ width: 960, height: 720 });
  await openCheck(page, run.id);
  const look = await frameLook(page);
  expect(look.border, 'the sheet has a 4 px border').toBe('4px');
  expect(look.zones, 'the zone numbers and letters are drawn').toBe(true);
  expect(look.marks, 'the centring marks are drawn').toBe(true);
  await expect(page.locator(S.zones).last()).toBeVisible();
  await expect(page.locator(S.centring), 'a centring mark at the middle of each side').toHaveCount(4);

  // On the result the strip is the field: the picture is to its left, and the title block is inside it, at its foot.
  const sheet = await boxOf(page.locator(SEL.sheet), 'the sheet at 960 px');
  const pic = await boxOf(page.locator(SEL.pic), 'the picture');
  const strip = await boxOf(page.locator(SEL.main), 'the strip of the result');
  const block = await boxOf(titleBlock(page), 'the title block at 960 px');
  expect(sheet.width, 'the sheet lies on the board, inside the screen').toBeLessThan(960);
  expect(rightOf(pic), 'the picture is left of the strip').toBeLessThanOrEqual(strip.x + 1);
  expect(block.x, 'the title block is in the strip').toBeGreaterThanOrEqual(strip.x - 1);
  expect(rightOf(block), 'the title block ends with the strip').toBeLessThanOrEqual(rightOf(strip) + 1);
  expect(block.y, 'the title block is at the foot of the strip').toBeGreaterThanOrEqual(bottomOf(strip) - 1);
  await expectOneFrame(page);

  // On a finding the same: the pictures are left of the panel, and the title block is inside the panel's column.
  await openCheck(page, run.id, `?n=${n}`);
  await expect(page.locator(SEL.findingPage)).toHaveCount(1);
  const field = await boxOf(page.locator(SEL.main), 'the field of the finding');
  const panel = await boxOf(page.locator(SEL.panel), 'the panel of the finding');
  const foot = await boxOf(titleBlock(page), 'the title block of the finding');
  expect(rightOf(field), 'the pictures are left of the strip').toBeLessThanOrEqual(panel.x + 1);
  expect(foot.x, 'the title block is in the strip').toBeGreaterThanOrEqual(panel.x - 1);
  expect(rightOf(foot), 'the title block ends with the strip').toBeLessThanOrEqual(rightOf(panel) + 1);
  expect(foot.y, 'the title block is under the panel').toBeGreaterThanOrEqual(bottomOf(panel) - 1);
  await expectOneFrame(page);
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

    // one sheet on the board; the document does not scroll
    await expect(page.locator(SEL.resultPage)).toHaveCount(1);
    await expect(page.locator(SEL.sheet)).toBeVisible();
    expect((await frameLook(page)).border).toBe('4px');
    await pictureLoaded(page);
    await expectOneFrame(page);

    // the picture stands whole on the left, and every ring plate is inside it
    const sheet = await boxOf(page.locator(SEL.sheet), 'the sheet');
    const pic = await boxOf(page.locator(SEL.pic), 'the picture');
    const strip = await boxOf(page.locator(SEL.main), 'the strip');
    expect(pic.x, 'the picture starts at the sheet\'s left edge').toBeLessThanOrEqual(sheet.x + 8);
    expect(rightOf(pic), 'the picture ends where the strip begins').toBeLessThanOrEqual(strip.x + 1);
    expect(pic.width, 'the picture takes the left of the sheet').toBeGreaterThan(sheet.width / 2);
    const rings = await ringsOf(page);
    expect(rings.map((r) => r.n).sort((a, b) => a - b), 'one ring plate for each number that needs a person').toEqual([...need].sort((a, b) => a - b));
    for (const [i, ring] of rings.entries()) {
      expect(ring.href, `the plate ${ring.n} leads to its finding`).toMatch(new RegExp(`/checks/${run.id}\\?n=${ring.n}$`));
      const plate = await boxOf(page.locator(SEL.ringPlate).nth(i), `the plate ${ring.n}`);
      // the plate's target is 48 px and its drawn plate is smaller, so the centre is held exactly and the target within half of it
      expect(lies({ x: plate.x + plate.width / 2, y: plate.y + plate.height / 2, width: 0, height: 0 }, pic), `the plate ${ring.n} is inside the picture`).toBe(true);
      expect(lies(plate, pic, 24), `the plate ${ring.n} with its target is inside the picture`).toBe(true);
    }

    // the cut switch hangs under the picture's edge, still in the left column
    await expect(page.locator(SEL.cut)).toHaveCount(1);
    await expect(page.locator(SEL.cutCell)).toHaveText([said(W.site, lang), said(W.drawing, lang)]);
    await expect(page.locator(SEL.cutCell).nth(0)).toHaveAttribute('aria-checked', 'true');
    const cut = await boxOf(page.locator(SEL.cut), 'the cut switch');
    expect(cut.y, 'the switch is under the picture').toBeGreaterThanOrEqual(bottomOf(pic) - 1);
    expect(rightOf(cut), 'the switch is in the left column').toBeLessThanOrEqual(strip.x + 1);

    // the strip: the count, the seen row, the list worst first, the title block at its foot
    await expect(page.locator(SEL.count)).toHaveAttribute('aria-label', said(SHARED.need, lang, { n: need.length, total }));
    const seen = page.locator(SEL.seenRow);
    await expect(seen).toHaveCount(1);
    await expect(seen.getByRole('img', { name: said(SHARED.seenName, lang) }), 'the eye carries the pass\'s limit in its name').toHaveCount(1);
    await expect(seen).toContainText(String(same));
    await expect(page.locator(SEL.groupHead), 'one answer, one group').toHaveCount(1);
    await expect(page.locator(SEL.groupHead)).toContainText(said(OUTCOME.missing, lang));
    await expect(page.locator(SEL.groupHead)).toContainText(String(need.length));
    const rows = await rowState(page);
    expect(rows.map((r) => r.n), 'the rows are in review order').toEqual(order);
    expect(rows.filter((r) => r.decided !== null), 'nothing is decided yet').toEqual([]);
    for (const [i, n] of order.entries()) {
      await expect(page.locator(SEL.findingRow).nth(i)).toHaveAttribute('href', new RegExp(`/checks/${run.id}\\?n=${n}$`));
    }
    for (const [what, loc] of [
      ['the count', page.locator(SEL.count)],
      ['the seen row', seen],
      ['the first row', page.locator(SEL.findingRow).first()],
      ['the last row', page.locator(SEL.findingRow).last()],
    ] as const) {
      const box = await boxOf(loc, what);
      expect(box.x, `${what} is inside the strip`).toBeGreaterThanOrEqual(strip.x - 1);
      expect(rightOf(box), `${what} is inside the strip`).toBeLessThanOrEqual(rightOf(strip) + 1);
    }

    // the title block is in the strip, under the field, with one inked key: start with the worst
    const tb = titleBlock(page);
    const block = await boxOf(tb, 'the title block');
    expect(Math.abs(block.x - strip.x), 'the title block is the strip\'s own width').toBeLessThanOrEqual(1);
    expect(Math.abs(block.width - strip.width), 'the title block is the strip\'s own width').toBeLessThanOrEqual(1);
    expect(block.y, 'the title block is at the foot of the strip').toBeGreaterThanOrEqual(bottomOf(strip) - 1);
    await expect(tb.locator(SEL.tbTitle)).toHaveText(shownName(run.projectName));
    await expect(tb.locator(SEL.tbMark)).toHaveText(run.anchorId);
    await expect(tb.locator(SEL.inkKey)).toHaveCount(1);
    await expect(tb.locator(SEL.inkKey)).toHaveAttribute('href', new RegExp(`/checks/${run.id}\\?n=${worst}$`));
    await expect(tb.locator(SEL.inkKey)).toContainText(said(W.startWith, lang));
    await expect(tb.locator(SEL.inkKey).locator(SEL.plate)).toHaveText(String(worst));

    // no model line, no quiet line, no figure of confidence, and none of what was retired
    const text = await page.locator('body').innerText();
    expect(text, 'the model is named on no face of a result').not.toContain(FIXTURE_MODEL);
    expect(text, 'no rupees on a result').not.toContain('₹');
    for (const word of RETIRED) expect(text, `the result never says "${word}"`).not.toContain(word);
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
    const worstFinding = run.findings.find((f) => f.n === column);
    expect(worstFinding, `finding ${column}`).toBeDefined();
    const rows = await rowState(page);
    const at = rows.findIndex((r) => r.n === column);
    expect(at, 'the column that was not built is one of the rows').toBeGreaterThan(0);

    // a press on a row goes to ?n= and the finding's own sheet stands
    await page.locator(SEL.findingRow).nth(at).click();
    await expect(page).toHaveURL(new RegExp(`/checks/${run.id}\\?n=${column}$`));
    await expect(page.locator(SEL.findingPage)).toHaveCount(1);
    await expect(page.locator(SEL.resultPage)).toHaveCount(0);
    await expectShell(page, lang);
    await expectOneFrame(page);

    // its two pictures fill the left
    const field = await boxOf(page.locator(SEL.main), 'the field');
    const panel = await boxOf(page.locator(SEL.panel), 'the panel');
    await expect(page.locator(SEL.pair)).toHaveCount(1);
    await expect(page.locator(SEL.evCell)).toHaveCount(2);
    await expect(page.locator(SEL.evTab)).toHaveText([said(W.site, lang), said(W.drawing, lang)]);
    const pair = await boxOf(page.locator(SEL.pair), 'the two pictures');
    expect(lies(pair, field), 'the pictures are inside the left').toBe(true);
    expect(pair.width, 'the pictures fill the left in width').toBeGreaterThanOrEqual(field.width - 60);
    expect(pair.height, 'the pictures fill the left in height').toBeGreaterThanOrEqual(field.height - 60);
    expect(rightOf(field), 'the pictures are left of the strip').toBeLessThanOrEqual(panel.x + 1);

    // the strip: the plates with the open one marked, the answer, the severity, the key plan, the reason, the standards, Details, the title block
    const strip = page.locator(SEL.strip);
    await expect(strip.locator(SEL.plate), 'one plate for each number that needs a person').toHaveCount(tally(run).need.length);
    await expect(page.locator(SEL.stripCurrent)).toHaveText(String(column));
    await expect(page.locator(S.answer)).toHaveText(said(OUTCOME.missing, lang));
    await expect(page.locator(SEL.severity)).toContainText(said(SHARED.serious, lang));
    await expect(page.locator(SEL.keyPlan)).toHaveCount(1);
    await expect(page.locator(SEL.why)).toHaveText(W.whyColumnMissing[lang]);
    await expect(page.locator(S.standards)).toHaveText(standardsOf(worstFinding!.reference));
    const details = act(page.locator(SEL.panel), SHARED.details, lang);
    await expect(details).toHaveAttribute('href', new RegExp(`/checks/${run.id}\\?n=${column}&view=record$`));
    for (const [what, loc] of [
      ['the strip of plates', strip],
      ['the answer', page.locator(S.answer)],
      ['the severity', page.locator(SEL.severity)],
      ['the key plan', page.locator(SEL.keyPlan)],
      ['the reason', page.locator(SEL.why)],
      ['the standards', page.locator(S.standards)],
      ['the way to Details', details],
      ['the title block', titleBlock(page)],
    ] as const) {
      const box = await boxOf(loc, what);
      expect(box.x, `${what} is in the strip, right of the pictures`).toBeGreaterThanOrEqual(rightOf(field) - 1);
    }
    await expect(titleBlock(page).locator(SEL.tbTitle)).toHaveText(findingTitle(run, column, lang));
    await expect(titleBlock(page).locator(SEL.tbMark)).toHaveText(String(column));
    await expect(titleBlock(page).locator(SEL.tbMark).getByRole('img', { name: said(W.findingMark, lang, { n: column }) })).toHaveCount(1);

    // a press on a plate of the picture goes the same way: back on the result, the column's plate
    await openCheck(page, run.id);
    await pictureLoaded(page);
    const rings = await ringsOf(page);
    const ring = rings.findIndex((r) => r.n === numberOf(run, 'GRD-S1-C1-C2'));
    expect(ring, 'the guardrail has a plate on the picture').toBeGreaterThanOrEqual(0);
    await page.locator(SEL.ringPlate).nth(ring).locator(SEL.ringHit).click();
    await expect(page).toHaveURL(new RegExp(`/checks/${run.id}\\?n=${numberOf(run, 'GRD-S1-C1-C2')}$`));
    await expect(page.locator(SEL.findingPage)).toHaveCount(1);
    await expect(page.locator(SEL.stripCurrent)).toHaveText(String(numberOf(run, 'GRD-S1-C1-C2')));
    await expectOneFrame(page);
    if (lang === 'hi') await expect(page.locator('body')).not.toContainText(DEVANAGARI_DIGIT);
  });
}

/** The first line of a finding's title block: what the element is. In Hindi the kind word is swapped, so only the grid reference is held. */
function findingTitle(run: CheckRun, n: number, lang: Lang): string | RegExp {
  const f = run.findings.find((g) => g.n === n);
  if (!f) throw new Error(`Check ${run.id} has no finding ${n}.`);
  const what = f.label.split(' · ')[0] ?? f.label;
  if (lang === 'en') return what.replace(/([A-Z]\d)-([A-Z]\d)/g, '$1\u2011$2');
  return new RegExp(escapeRe(what.split(' ').pop() ?? what));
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
    await openCheck(page, run.id, `?n=${n}`);
    await expect(page.locator(SEL.findingPage)).toBeVisible();
    const tb = titleBlock(page);
    const panel = await boxOf(page.locator(SEL.panel), 'the panel');
    await expect(page.locator(S.decided), 'nothing is decided yet').toHaveCount(0);

    // two keys in the title block, which is in the strip: "False alarm" on paper to the left of the inked "Confirm"
    await expectKeyOrder(page);
    const alarm = act(tb, SHARED.falseAlarm, lang);
    const confirm = act(tb, SHARED.confirm, lang);
    await expect(alarm).toHaveCount(1);
    await expect(confirm).toHaveCount(1);
    await expect(confirm).toHaveClass(/(^|\s)key--ink(\s|$)/);
    const [alarmBox, confirmBox, blockBox] = await Promise.all([boxOf(alarm, 'False alarm'), boxOf(confirm, 'Confirm'), boxOf(tb, 'the title block')]);
    expect(alarmBox.x, '"False alarm" is to the left of "Confirm"').toBeLessThan(confirmBox.x);
    expect(blockBox.x, 'the title block is in the strip').toBeGreaterThanOrEqual(panel.x - 1);
    expect(lies(confirmBox, blockBox), 'the keys are inside the title block').toBe(true);

    // Confirm: the server says 200; the stamp stands in the strip, focused, and says what was decided and never who
    await press(page, run, n, 'POST', confirm);
    const stamp = page.locator(S.decided);
    await expect(stamp).toHaveCount(1);
    await expect(stamp).toHaveAttribute('data-decided', 'confirmed');
    await expect(stamp).toBeFocused();
    await expect(page.locator(S.decidedStamp)).toHaveText(said(W.confirmedStamp, lang));
    await expect(stamp).not.toContainText(/by you/i);
    await expect(stamp).not.toContainText('आपने');
    expect(lies(await boxOf(stamp, 'the stamp'), await boxOf(page.locator(SEL.sheet), 'the sheet')), 'the stamp is on the sheet').toBe(true);
    expect((await boxOf(stamp, 'the stamp')).x, 'the stamp is in the strip').toBeGreaterThanOrEqual(panel.x - 1);
    expect((await storedRun(session, run.id)).findings.find((f) => f.n === n)?.decision?.verdict, 'the server stored the decision').toBe('confirmed');

    // the decisions give way to the way on, in the title block: "Undo" on paper, then the inked "Next" with its plate
    await expect(confirm, 'the decisions are gone').toHaveCount(0);
    await expect(alarm).toHaveCount(0);
    const undo = act(tb, SHARED.undo, lang);
    const nextKey = tb.locator(SEL.inkKey);
    await expect(undo).toHaveCount(1);
    await expect(nextKey).toHaveCount(1);
    await expect(nextKey).toContainText(said(W.next, lang));
    await expect(nextKey.locator(SEL.plate)).toHaveText(String(next));
    await expect(nextKey).toHaveAttribute('href', new RegExp(`/checks/${run.id}\\?n=${next}$`));
    await expectKeyOrder(page);
    const [undoBox, nextBox] = await Promise.all([boxOf(undo, 'Undo'), boxOf(nextKey, 'Next')]);
    expect(undoBox.x, '"Undo" is to the left of "Next"').toBeLessThan(nextBox.x);
    expect(lies(nextBox, await boxOf(tb, 'the title block')), '"Next" is in the title block').toBe(true);
    await expect(act(page.locator(SEL.panel), W.draftIssue, lang)).toHaveAttribute('href', new RegExp(`/checks/${run.id}\\?n=${n}&issue=1$`));

    // after a reload it is still decided: the server holds it
    await page.reload();
    await expect(page.locator(SEL.findingPage)).toBeVisible();
    await expect(page.locator(S.decided)).toHaveAttribute('data-decided', 'confirmed');
    await expect(page.locator(S.decidedStamp)).toHaveText(said(W.confirmedStamp, lang));

    // Undo: DELETE says 200, the stamp is gone, focus is on the page, and the two decisions are back
    await press(page, run, n, 'DELETE', act(titleBlock(page), SHARED.undo, lang));
    await expect(page.locator(S.decided)).toHaveCount(0);
    await expect(page.locator(SEL.main), 'focus goes back to the page').toBeFocused();
    await expect(act(titleBlock(page), SHARED.confirm, lang)).toHaveCount(1);
    await expect(act(titleBlock(page), SHARED.falseAlarm, lang)).toHaveCount(1);
    await expectKeyOrder(page);
    const after = await storedRun(session, run.id);
    expect(after.findings.filter((f) => f.decision !== undefined), 'the stored record holds no decision').toEqual([]);
  });
}

// The Details of a check made on the virtual site: what it scored

/** What was planted at each element the fixture passes, which is what the Details of a virtual-site check name when it misses them. */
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


for (const lang of LANGS) {
  test(`the Details of a virtual-site check score it: the pegs and the tally, ${langName(lang)}`, async ({ page }) => {
    test.setTimeout(120_000);
    await chooseLang(page, lang);
    await useSession(page);
    await answerNextCheck(page, MEASURED);
    const run = await checkOnSite(page, lang);
    expect(run.mode, 'the test completed the answers').toBe('live');
    expect(run.model).toBe(FIXTURE_MODEL);
    await expectShell(page, lang);
    await expect(page.locator(SEL.resultPage)).toBeVisible();
    await expect(page.locator(S.pegs), 'the result carries no scorecard: the pegs are on the Details').toHaveCount(0);

    // The way in is the row Details, pressed on the page (the score lives only in the page that made the check).
    const score = scoreOf(run);
    expect(score.caught, 'the five that the fixture flags are planted, so they are caught').toBe(REVIEW_ORDER.length);
    await expect(page.locator(SEL.detailsRow)).toHaveCount(1);
    await page.locator(SEL.detailsRow).click();
    await expect(page).toHaveURL(new RegExp(`/checks/${run.id}\\?view=record$`));
    await expect(page.locator(SEL.detailsPage)).toBeVisible();
    await expectShell(page, lang);
    await expect(page.locator(SEL.main), 'the record names the model').toContainText(FIXTURE_MODEL);

    // One peg for each planted defect in view; the tally is the pegs' own name, with this check's numbers.
    const { missedIds, ...numbers } = score;
    await expect(page.locator(S.pegs)).toHaveAttribute('aria-label', said(W.tally, lang, numbers));
    await expect(page.locator(S.peg)).toHaveCount(score.planted);

    // Every miss is named with what was planted, each once. They are read as a set: the order they are listed in is not pinned.
    const expected = missedIds.map((id) => {
      const story = STORY[id];
      if (!story) throw new Error(`The check missed the planted element ${id}, which the fixture passes but pins/wide.ts has no story for.`);
      return said(story, lang);
    });
    const shown = await page.locator(S.missedStory).allInnerTexts();
    expect(shown.length, 'each miss is named once').toBe(expected.length);
    expect([...shown].sort(), 'the misses named are the misses').toEqual([...expected].sort());

    // No figure of confidence on the scorecard, and none of the words the design removed.
    const card = page.locator(S.scorecard);
    await expect(card).toBeVisible();
    const text = await card.innerText();
    expect(text, 'no figure of confidence is on the pegs or the scorecard').not.toMatch(/\b0[.,]\d{2}\b/);
    expect(text, 'a pass is never called a match').not.toMatch(/match/i);
    for (const word of RETIRED) expect(text, `the scorecard never says "${word}"`).not.toContain(word);

    // After a reload nothing stores what was planted in view: the Details have no pegs.
    await page.reload();
    await expect(page.locator(SEL.detailsPage)).toBeVisible();
    await expect(page.locator(S.pegs), 'no pegs after a reload').toHaveCount(0);
  });
}

test.describe('the way back to the virtual site', () => {
  test.describe.configure({ timeout: 120_000 });

  // The key "Check again" stands in the title block of a finding that cannot be judged, and "Check another view" in that of a result with
  // nothing for a person (`mainStep` of web/src/ui/result/model.ts). This check has five that need a person, so its result's main key is
  // "Start with" and the way back to the virtual site is the first cell of the title block, which is `againPath(run)`.
  test('"Check again" leads to the virtual site', async ({ page }) => {
    const lang: Lang = 'en';
    await chooseLang(page, lang);
    await useSession(page);
    await answerNextCheck(page, MEASURED);
    const run = await checkOnSite(page, lang);
    await expect(page.locator(SEL.resultPage)).toBeVisible();
    const block = titleBlock(page);
    await expect(block.locator(SEL.inkKey)).toContainText(said(W.startWith, lang));
    await expect(block.locator(SEL.tbMark)).toHaveText(run.anchorId);
    const back = block.locator(SEL.tbBack);
    await expect(back).toHaveAccessibleName(said(W.back, lang));
    await expect(back).toHaveAttribute('href', '/site');
    await back.click();
    await expect(page).toHaveURL(/\/site$/);
  });
});

// The Details of a finding: what the product keeps for audit, and what an agent receives

const SIZES = [
  { width: 360, height: 800 },
  { width: 1280, height: 720 },
] as const;

/** The record as the page's own route sends it (`api.record` of web/src/lib/api.ts): the server's object for this finding, as an agent receives it. */
async function recordOf(page: Page, session: string, id: string, n: number): Promise<Record<string, unknown>> {
  const res = await page.request.get(`/api/checks/${id}/findings/${n}/record`, { headers: { 'x-session': session } });
  expect(res.status(), `GET the record of finding ${n}`).toBe(200);
  return (await res.json()) as Record<string, unknown>;
}

/** The one row of the Details' schedule whose label is exactly these words. */
function detailsRowOf(page: Page, label: string): Locator {
  return page.locator(S.recRow).filter({ has: page.locator(S.recLabel).filter({ hasText: new RegExp(`^\\s*${escapeRe(label)}\\s*$`) }) });
}

/** The value of that row, once; a missing or doubled row fails with the label. */
async function valueOfRow(page: Page, pin: Pin, lang: Lang, vars: Record<string, string | number> = {}): Promise<Locator> {
  const row = detailsRowOf(page, said(pin, lang, vars));
  await expect(row, `one row "${said(pin, lang, vars)}" on the Details`).toHaveCount(1);
  return row.locator(S.recVal);
}

for (const lang of LANGS) {
  for (const size of SIZES) {
    test(`the Details of a finding: what the product keeps for audit, and what an agent receives, ${langName(lang)} at ${size.width} by ${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      const { run, session } = await openWide(page, lang);
      const n = numberOf(run, REVIEW_ORDER[0]);
      const finding = run.findings.find((f) => f.n === n);
      expect(finding, `finding ${n}`).toBeDefined();
      const f = finding!;
      expect(f.note, 'the fixture says something for the model to be quoted on').toBeTruthy();
      expect(f.confidence, 'the fixture is in the high band').toBeGreaterThanOrEqual(0.85);
      expect(f.secondLook, 'the fixture has two looks that agree').toBe('agreed');

      // the way in: the row Details of the finding's own sheet
      await openCheck(page, run.id, `?n=${n}`);
      await expect(page.locator(SEL.findingPage)).toBeVisible();
      await page.locator(SEL.detailsRow).click();
      await expect(page).toHaveURL(new RegExp(`/checks/${run.id}\\?n=${n}&view=record$`));
      await expect(page.locator(SEL.detailsPage)).toBeVisible();
      await expectShell(page, lang);

      // the record as the server holds it, and the photo's region from it
      const record = await recordOf(page, session, run.id, n);
      const photo = ((record['sources'] ?? []) as Record<string, unknown>[]).find((x) => x['type'] === 'site_photo');
      expect(photo, 'the record names the photograph as a source').toBeDefined();
      const region = photo!['region'] as [number, number, number, number];
      const [x0, y0, x1, y1] = region.map((v) => v.toFixed(3)) as [string, string, string, string];

      // the rows: the run, from the stored check
      await expect(await valueOfRow(page, W.recModel, lang)).toHaveText(FIXTURE_MODEL);
      await expect(await valueOfRow(page, W.recTime, lang)).toHaveText(secondsOf(run.durationMs));
      await expect(await valueOfRow(page, W.recCost, lang)).toHaveText(rupeesOf(run.costInr));
      await expect(await valueOfRow(page, W.recRegion, lang)).toHaveText(said(W.regionFractions, lang, { x0, x1, y0, y1 }));
      await expect(await valueOfRow(page, W.recPhotoSha, lang)).toHaveText(String(photo!['sha256']));
      await expect(await valueOfRow(page, W.recDesignSha, lang)).toHaveText(run.hashes.design);
      expect(String(photo!['sha256']), 'the two hashes are the check\'s own').toBe(run.hashes.photo);

      // the model's words, in quotation marks, under its name; the severity and the reason from the rule table, under the table's name
      const said1 = await valueOfRow(page, W.saidModel, lang, { model: FIXTURE_MODEL });
      await expect(said1.locator(S.quote), 'the model\'s words are one quotation').toHaveCount(1);
      await expect(said1.locator(S.quote)).toHaveText(f.note ?? '');
      await expect(page.locator(S.quote), 'the model has one quotation on the whole sheet').toHaveCount(1);
      const table = await valueOfRow(page, W.saidTable, lang);
      await expect(table).toContainText(said(W.sevHigh, lang));
      await expect(table, 'the reason is the rule table\'s, as the record holds it').toContainText(f.why);
      expect(f.severity, 'the severity is the table\'s').toBe(MEASURED.table['slab/missing']?.severity);

      // the confidence is a string of three bays with its number beside it; the two looks are named
      const confidence = await valueOfRow(page, W.recConfidence, lang);
      await expect(confidence.locator(S.conf)).toHaveCount(1);
      await expect(confidence.locator(S.conf)).toHaveAccessibleName(said(W.confSeen, lang, { band: said(W.bandHigh, lang) }));
      await expect(confidence).toHaveText(f.confidence.toFixed(2));
      await expect(await valueOfRow(page, W.secondLook, lang)).toHaveText(said(W.looksAgree, lang));
      await expect(await valueOfRow(page, W.decidedBy, lang)).toContainText(said(W.basisTwo, lang));
      if (lang === 'hi') await expect(page.locator(SEL.main)).not.toContainText(DEVANAGARI_DIGIT);

      // beside the rows, under its caption, the JSON an agent receives: it parses and equals the server's own record
      await expect(page.locator(S.jsonHead)).toHaveText(said(W.sameFinding, lang));
      const json = page.locator(S.jsonBox);
      await expect(json).toHaveCount(1);
      await expect(json).toBeVisible();
      await expect(json).toHaveAttribute('lang', 'en');
      expect(JSON.parse(await json.innerText()), 'the JSON on the page is the server\'s record').toEqual(record);
      expect(record['finding_n']).toBe(n);
      expect(record['status']).toBe('missing');

      // the way back leads to the finding
      const back = titleBlock(page).locator(SEL.tbBack);
      await expect(back).toHaveAccessibleName(said(W.back, lang));
      await expect(back).toHaveAttribute('href', `/checks/${run.id}?n=${n}`);
      await back.click();
      await expect(page).toHaveURL(new RegExp(`/checks/${run.id}\\?n=${n}$`));
      await expect(page.locator(SEL.findingPage)).toBeVisible();
      await expect(page.locator(SEL.detailsPage)).toHaveCount(0);
    });
  }
}

// The list of checks as a revision table

for (const lang of LANGS) {
  test(`the checks as a table, ${langName(lang)}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await chooseLang(page, lang);
    const session = await useSession(page);

    // one check from a photograph with answers, then one from the virtual site with no model, which is the newer
    const seeded = await seedPhotoCheck(page, MEASURED, session);
    const siteId = await runSiteCheck(page, lang);
    const photoRun = await storedRun(session, seeded.run.id);
    const siteRun = await storedRun(session, siteId);
    const counts = tally(photoRun);

    await page.goto('/checks');
    await expectShell(page, lang);
    await expect(page.locator(SEL.tbTitle)).toHaveText(said(W.checksTitle, lang));

    // the table fills the sheet, and the title block lies over its foot corner
    const sheet = await boxOf(page.locator(SEL.sheet), 'the sheet');
    const field = await boxOf(page.locator(SEL.main), 'the field');
    const block = await boxOf(titleBlock(page), 'the title block');
    expect(field.width, 'the table fills the sheet in width').toBeGreaterThanOrEqual(sheet.width - 12);
    expect(field.height, 'the table fills the sheet in height').toBeGreaterThanOrEqual(sheet.height - 12);
    expect(lies(block, field), 'the title block lies over the foot of the table').toBe(true);
    expect(bottomOf(block), 'the title block is at the sheet\'s foot').toBeGreaterThanOrEqual(bottomOf(sheet) - 12);

    // the heads: the number (said to a screen reader), When, View, Result
    const heads = page.locator(S.heads);
    await expect(heads).toHaveCount(4);
    await expect(heads.nth(0)).toHaveText(said(W.number, lang));
    await expect(heads.nth(1)).toHaveText(said(W.when, lang));
    await expect(heads.nth(2)).toHaveText(said(W.view, lang));
    await expect(heads.nth(3)).toHaveText(said(W.result, lang));

    // one real row for each check, most recent first, then ruled empty rows to the foot
    const rows = page.locator(S.checkRow);
    await expect(rows).toHaveCount(2);
    const ghosts = page.locator(S.ghostRow);
    const ghostCount = await ghosts.count();
    expect(ghostCount, 'ruled empty rows follow the real ones').toBeGreaterThan(0);
    const lastReal = await boxOf(rows.last(), 'the last real row');
    const firstGhost = await boxOf(ghosts.first(), 'the first empty row');
    const lastGhost = await boxOf(ghosts.last(), 'the last empty row');
    expect(firstGhost.y, 'the empty rows follow the real ones').toBeGreaterThanOrEqual(bottomOf(lastReal) - 1);
    expect(bottomOf(lastGhost), 'the empty rows run to the foot, under the title block').toBeGreaterThanOrEqual(block.y);
    for (const [i, row] of [siteRun, photoRun].entries()) {
      const mine = rows.nth(i);
      await expect(mine.getByRole('cell').nth(0), `row ${i} carries its number, newest highest`).toContainText(String(2 - i));
      await expect(mine.locator(S.checkLink)).toHaveAttribute('href', `/checks/${row.id}`);
      await expect(mine.getByRole('cell').nth(1)).toHaveText(/^(?:Today|आज|\d{1,2} \S+)\s*\d{1,2}:\d{2} (?:am|pm)$/);
      await expect(mine.getByRole('cell').nth(2), `row ${i} names its view`).toHaveText(row.anchorId);
    }

    // the check with no model says so in one mark, and has no count; the check a model looked at has its plate and its total
    const siteResult = rows.nth(0).getByRole('cell').nth(3);
    await expect(siteResult.locator(S.noModelTag)).toHaveAccessibleName(said(W.noModelRow, lang));
    await expect(siteResult.locator(SEL.plate)).toHaveCount(0);
    const photoResult = rows.nth(1).getByRole('cell').nth(3);
    await expect(photoResult.locator(SEL.plate)).toHaveText(String(counts.need.length));
    await expect(photoResult.locator(S.checkOf)).toHaveText(`/ ${counts.total}`);

    // no model, seconds or cost on the table, and none of the words the design removed
    const text = await page.locator(SEL.main).innerText();
    expect(text, 'no model name on the table').not.toContain(FIXTURE_MODEL);
    expect(text, 'no seconds on the table').not.toMatch(/\d+ s\b/);
    expect(text, 'no rupees on the table').not.toContain('₹');
    for (const word of RETIRED) expect(text, `the table never says "${word}"`).not.toContain(word);
    if (lang === 'hi') await expect(page.locator('body')).not.toContainText(DEVANAGARI_DIGIT);

    // the title block: the title, the number of checks, and the one key to the day's report
    await expect(titleBlock(page).locator(SEL.tbMark)).toHaveText('2');
    await expect(titleBlock(page).locator(SEL.inkKey)).toContainText(said(W.dayReport, lang));

    // a press on a row opens that check
    await rows.nth(1).locator(S.checkLink).click();
    await expect(page).toHaveURL(new RegExp(`/checks/${seeded.run.id}$`));
    await expect(page.locator(SEL.resultPage)).toBeVisible();
    await page.goBack();
    await expect(rows).toHaveCount(2);
    await rows.nth(0).locator(S.checkLink).click();
    await expect(page).toHaveURL(new RegExp(`/checks/${siteId}$`));
  });
}
