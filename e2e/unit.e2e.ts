/**
 * The buyer's records, the unit pages as far as a server with no model allows, and place by position. Written by reading the
 * finished code (`web/src/ui/unit/` Records, recordData, UnitsLive, UnitSheet, AnswerHead, AnswerNamed, AnswerNoMatch, AnswerPlace,
 * PlateCompare, PlannedRows, rows; `shared/records.ts`, `shared/unit/words.ts`, `shared/place/words.ts`, `server/photo/route.ts`,
 * `server/unit/`) and not run.
 *
 * The records page is a wide page (1280 x 720); the unit pages are phone pages (360 x 800). The rows of the records page are the
 * server's own (`GET /api/projects/plant-sample/records`: the records and the link report made by code), never typed. A unit
 * check is a stored record: `seedUnitCheck()` (e2e/seed.ts) makes one through `POST /api/unit-checks` from a checked-in still of the
 * table and completes the four plate answers by hand with a hand-written plate reading under the model name `e2e-fixture`; no
 * plate reading is ever served to the page, and no model is asked.
 *
 * The unit page a scanned floor sheet opens (S6: the sheet's mark F3, the room and the scale, the drawing with its two stations the
 * first time on a phone, one inked key) and the answers (S7: the head with its outcome and its mark, the plate against the order line
 * in cells, the planned rows led by named pictograms, the keys of the title block, Details one press away) are read from the
 * finished components: the answer's sentences of the old pages are now the names a screen reader hears, found as an accessible name
 * or as hidden text, and the model's name, the seconds and the basis lines live on the Details sheet only.
 *
 * Not reached, and why (BT-20 takes these for NOT_REACHED):
 *   - unit-live-phone (the planned units over the camera, with the tag plates): it needs a camera locked on the floor sheet; the
 *     live project of the configuration feeds footage of the housing sheet only.
 *   - unit-pad-phone ("Pad P-3, Level 3: nothing stands here"): it needs a still of the table aimed at an empty pad; the two checked-in
 *     stills are aimed at CH-01 on P-1.
 *   - place-between-phone (two pads within the margin): no checked-in still stands across the line between P-1 and P-3.
 *   - unit-room-wide (the room view of a check on a wide screen): not asked of this task; the same records open at 1280 x 720.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { BuyerRecords, LinkReport } from '../shared/records';
import type { UnitCheck } from '../shared/unit/types';
import { DEMO, FIXTURE_MODEL, FRAME, PLANT } from './env';
import { act, chooseLang, expectKeyOrder, expectShell, newSession, titleBlock, useSession, type Lang } from './helpers';
import { S, W } from './pins/unit';
import { seedUnitCheck, stillAim, type UnitSeed } from './seed';
import { SEL } from './selectors';
import { said, type Pin, W as SHARED } from './words';

const LANGS: readonly Lang[] = ['en', 'hi'];
const PHONE = { width: 360, height: 800 };
const DEVANAGARI_DIGIT = /[०-९]/;

interface RecordsReply {
  projectId: string;
  sample: boolean;
  source: string;
  records: BuyerRecords;
  report: LinkReport;
}

const escapeRe = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** An order line's id as the page writes it: 'PO 1045 line 3', and in Hindi 'PO 1045 लाइन 3'. */
function lineIn(id: string, lang: Lang): string {
  const at = /^(.*) line (\d+)$/.exec(id);
  if (!at) return id;
  return said(W.orderLineOf, lang, { po: at[1] as string, n: Number(at[2]) });
}

const levelIn = (lang: Lang, n: number): string => said(W.level, lang, { n });

/** 'Not assessed' as the lead of a sentence: the count word without its figure, the first letter a capital in English. */
function notAssessedLead(lang: Lang): string {
  const bare = said(SHARED.notAssessed, lang, { n: '' }).trim();
  return lang === 'en' ? bare.charAt(0).toUpperCase() + bare.slice(1) : bare;
}

test.describe('the buyer’s records, on a laptop', () => {
  test.use({ viewport: FRAME });

  for (const lang of LANGS) {
    test(`the sample job's records: one schedule of order lines, with a tag where a record is linked and a cross where it is missing (${lang})`, async ({ page }) => {
      const reply = (await (await page.request.get(`/api/projects/${PLANT.project}/records`)).json()) as RecordsReply;
      const { report, records } = reply;
      const lines = records.purchase_orders.flatMap((po) => po.lines.map((row) => ({ id: `${po.number} line ${row.line}`, po: po.number, row })));
      expect(lines.length, 'the sample job holds order lines').toBeGreaterThan(0);
      expect(report.orderLines, 'the report counts every line of every order').toBe(lines.length);

      await chooseLang(page, lang);
      await page.goto(`/records/${PLANT.project}`);
      await expect(page.locator(S.schedule)).toBeVisible();
      await expectShell(page, lang);
      await expect(page, 'the tab is named after the sheet').toHaveTitle(new RegExp(`^${escapeRe(said(W.orders, lang))}, `));

      // The sheet is named once: a hidden heading, the table's own name, and the first line of the title block, with the job under it.
      await expect(page.getByRole('heading', { level: 1, name: said(W.orders, lang), exact: true })).toHaveCount(1);
      await expect(page.getByRole('table', { name: said(W.orders, lang), exact: true })).toHaveCount(1);
      await expect(page.locator(SEL.tbTitle)).toHaveText(said(W.orders, lang));
      await expect(page.locator(SEL.tbSub)).toHaveText(said(W.projectName, lang));

      // One schedule, five heads, in the order of the design.
      await expect(page.locator(S.schedule), 'one schedule, not four tables').toHaveCount(1);
      await expect(page.locator(S.columnHead)).toHaveText([
        said(W.order, lang),
        said(W.unit, lang),
        said(W.delivery, lang),
        said(W.submittalLabel, lang),
        said(W.p6, lang),
      ]);

      // One row an order line of the records, in the records' own order.
      const rows = page.locator(S.scheduleRow);
      await expect(rows, 'one row an order line').toHaveCount(lines.length);
      const none = said(W.none, lang);
      const yes = said(W.yes, lang);
      for (const [i, l] of lines.entries()) {
        const row = rows.nth(i);
        const tag = l.row.equipment_tag;
        const cells = row.locator(S.cell);

        // The order and its line, lettered: 'PO 1045' above 'line 3' ('लाइन 3').
        await expect(row.locator(S.rowHead).locator(S.fig).nth(0), `${l.id}: the order`).toHaveText(l.po);
        await expect(row.locator(S.rowHead).locator(S.fig).nth(1), `${l.id}: the line`).toHaveText(said(W.line, lang, { n: l.row.line }));
        await expect(cells, `${l.id}: unit, delivery, submittal, schedule`).toHaveCount(4);

        // The unit: its tag, or the empty tag with the cross where the line names none.
        const unit = cells.nth(0);
        if (tag === undefined) {
          expect(report.orderLinesWithoutUnit, `the report lists ${l.id} as an order line with no unit`).toContain(l.id);
          await expect(unit.locator(S.tagNone), `${l.id}: no unit, a cross`).toHaveCount(1);
          await expect(unit.locator(S.tagNone)).toHaveAttribute('aria-label', none);
        } else {
          await expect(unit.locator(SEL.tag), `${l.id}: the unit's tag`).toHaveText(tag);
          await expect(unit.locator(S.tagNone)).toHaveCount(0);
        }

        // The delivery: its id above its day, or the cross where the report says the line has none.
        const delivery = cells.nth(1);
        if (report.noDelivery.includes(l.id)) {
          await expect(delivery.locator(S.tagNone), `${l.id}: no delivery, a cross`).toHaveCount(1);
          await expect(delivery.locator(S.tagNone)).toHaveAttribute('aria-label', none);
          await expect(delivery.locator(S.fig)).toHaveCount(0);
        } else {
          const booked = records.deliveries.find((d) => d.purchase_order === l.po && d.line === l.row.line);
          if (!booked) throw new Error(`The link report says ${l.id} has a delivery and the records hold none.`);
          await expect(delivery.locator(S.fig).nth(0), `${l.id}: the delivery's id`).toHaveText(booked.id);
          await expect(delivery.locator(S.fig).nth(1), `${l.id}: the delivery's day`).toHaveText(new RegExp(`^${Number(booked.date.slice(8, 10))} \\S`));
          await expect(delivery.locator(S.tagNone)).toHaveCount(0);
        }

        // The submittal: its revision in a tag (a tick where it has none), and the buyer's own word where it is not approved; the
        // cross where the report says the unit has none.
        const submittalCell = cells.nth(2);
        if (tag === undefined || report.unitsWithoutSubmittal.includes(tag)) {
          await expect(submittalCell.locator(S.tagNone), `${l.id}: no submittal, a cross`).toHaveCount(1);
          await expect(submittalCell.locator(S.tagNone)).toHaveAttribute('aria-label', none);
          await expect(submittalCell.locator(S.tickOk)).toHaveCount(0);
        } else {
          const submittal = records.submittals.find((x) => x.equipment_tag === tag);
          if (!submittal) throw new Error(`The link report says ${tag} has a submittal and the records hold none.`);
          await expect(submittalCell.locator(S.tagNone)).toHaveCount(0);
          if (submittal.revision !== undefined) {
            await expect(submittalCell.locator(SEL.tag), `${l.id}: the submittal's revision`).toHaveText(submittal.revision);
          } else {
            await expect(submittalCell.locator(S.tickOk), `${l.id}: a submittal with no revision is a tick`).toHaveAttribute('aria-label', yes);
          }
          if (report.submittalsNotApproved.includes(tag)) {
            await expect(submittalCell.locator(S.status), `${l.id}: the buyer's own status word`).toHaveText(submittal.approval_status);
            await expect(submittalCell.locator(S.status)).toHaveAttribute('lang', 'en');
          } else {
            await expect(submittalCell.locator(S.status)).toHaveCount(0);
          }
        }

        // The schedule activity: a tick where one names the unit, the bare cross where none does.
        const activity = cells.nth(3);
        if (tag === undefined || report.unitsWithoutActivity.includes(tag)) {
          await expect(activity.locator(S.crossNo), `${l.id}: no schedule activity, the bare cross`).toHaveAttribute('aria-label', none);
          await expect(activity.locator(S.tickOk)).toHaveCount(0);
        } else {
          await expect(activity.locator(S.tickOk), `${l.id}: a schedule activity, a tick`).toHaveAttribute('aria-label', yes);
          await expect(activity.locator(S.crossNo)).toHaveCount(0);
        }
      }

      // The mark cell of the title block is the count of rows, and a screen reader hears it as order lines.
      const n = lines.length;
      await expect(page.locator(SEL.tbMark)).toHaveText(String(n));
      await expect(page.locator(SEL.tbMark).getByRole('img', { name: n === 1 ? said(W.orderLine1, lang) : said(W.orderLines, lang, { n }), exact: true })).toHaveCount(1);

      // No sentence, no notice, no key: the schedule is the whole sheet, and the only way on is back.
      await expect(page.locator(SEL.main).locator(S.paragraph), 'no sentence on the field').toHaveCount(0);
      await expect(page.locator(SEL.notice)).toHaveCount(0);
      await expect(page.locator(SEL.state)).toHaveCount(0);
      await expect(page.locator(SEL.key)).toHaveCount(0);
      await expect(page.locator(SEL.tbBack)).toHaveAttribute('href', '/');

      // No button that takes a person's own file: the design leaves it out.
      await expect(page.getByRole('button', { name: /use these records/i })).toHaveCount(0);
      await expect(page.getByRole('link', { name: /use these records/i })).toHaveCount(0);

      // Every model on the page is one of the records' own (the sample story's), never a real maker's or model.
      const text = await page.locator(SEL.main).innerText();
      const known = new Set(lines.flatMap((l) => (l.row.model === undefined ? [] : [l.row.model])));
      for (const found of text.match(/\b[A-Z]{2,3}-\d{3}-[A-Z]\b/g) ?? []) expect(known.has(found), `${found} is a model of the sample records`).toBe(true);
      expect(text, 'Latin digits only').not.toMatch(DEVANAGARI_DIGIT);
    });
  }
});

test.describe('the pages that say what is missing', () => {
  test.use({ viewport: PHONE, hasTouch: true });

  for (const lang of LANGS) {
    test(`a project with no records says so (${lang})`, async ({ page }) => {
      await chooseLang(page, lang);
      await page.goto(`/records/${DEMO.project}`);
      const state = page.locator(SEL.state);
      await expect(state).toBeVisible();
      await expectShell(page, lang);
      // The server's own sentence, which has no Hindi, is shown as it is and marked English.
      await expect(page.locator(SEL.stateWhat)).toHaveText(W.noRecords.en);
      await expect(page.locator(SEL.stateWhat)).toHaveAttribute('lang', 'en');
      // The one way on: the sample job's records.
      const load = act(state, W.loadSample, lang);
      await expect(load).toBeVisible();
      await load.click();
      await expect(page).toHaveURL(new RegExp(`/records/${PLANT.project}$`));
    });

    test(`a unit check address that cannot be one ends on Page not found, and an unknown one too (${lang})`, async ({ page }) => {
      await chooseLang(page, lang);
      await useSession(page);
      // '!' is not a character of an address the product has: the route is the lost page.
      await page.goto('/unit/bad!id');
      await expect(page.locator(SEL.stateWhat)).toHaveText(said(W.notFound, lang));
      await expectShell(page, lang);
      await expect(act(page.locator(SEL.state), W.goToStart, lang)).toBeVisible();

      // An address of the right shape that is not in this browser's session: the server says no check, the page says Page not found.
      await page.goto('/unit/aaaaaaaaaaaaaaaaaaaa');
      await expect(page.locator(SEL.stateWhat)).toHaveText(said(W.notFound, lang));
      await expect(page.locator(SEL.state)).toContainText(said(W.notFoundDo, lang));
      await expect(act(page.locator(SEL.state), W.goToStart, lang)).toBeVisible();
      await expectShell(page, lang);
    });

    test(`the unit view before the camera (${lang})`, async ({ page }) => {
      await chooseLang(page, lang);
      await page.goto(`/units/${PLANT.project}/${PLANT.sheet}`);
      await expect(page.locator(S.unitStart)).toBeVisible();
      await expectShell(page, lang);
      const room = said(W.room, lang);
      await expect(page, 'the tab is named after the sheet and its room').toHaveTitle(new RegExp(`^${escapeRe(`${PLANT.sheet}, ${room}`)}, `));

      // The head: the sheet's mark at poster size and named, the room beside it, and a drawn scale bar with its ratio.
      await expect(page.locator(S.sheetMark)).toHaveText(PLANT.sheet);
      await expect(page.getByRole('img', { name: said(W.sheetName, lang, { id: PLANT.sheet }), exact: true })).toHaveCount(1);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(room);
      await expect(page.locator(SEL.scaleBar)).toContainText('1:50');
      await expect(page.getByRole('img', { name: said(W.scaleName, lang, { n: 50 }), exact: true })).toHaveCount(1);

      // The drawing is one group with a short name: the sheet and, the first time on this phone, its two stations.
      await expect(page.getByRole('group', { name: said(W.sheetStations, lang, { id: PLANT.sheet }), exact: true })).toBeVisible();

      // Reached by its own address, as a scan reaches it: no Print tab on a phone, and no handoff code (the page is already on the phone).
      await expect(page.getByRole('link', { name: /Print|प्रिंट/ })).toHaveCount(0);
      await expect(page.getByRole('img', { name: said(W.openOnPhone, lang), exact: true })).toHaveCount(0);

      // The title block: the job's name, no mark cell (the head holds the mark), one inked key.
      const block = titleBlock(page);
      await expect(page.locator(SEL.tbTitle)).toHaveText(said(W.projectName, lang));
      await expect(page.locator(SEL.tbSub)).toHaveCount(0);
      await expect(page.locator(SEL.tbMark)).toHaveCount(0);
      await expect(block.locator(SEL.key)).toHaveCount(1);
      await expect(block.locator(SEL.inkKey)).toHaveCount(1);
      await expect(act(block, W.startCamera, lang)).toBeVisible();

      // No model is connected: the page says so before a person points a camera.
      await expect(page.locator(SEL.notice)).toContainText(said(SHARED.noModelHead, lang));
      await expect(page.locator(SEL.notice)).toContainText(said(W.willNotLook, lang));

      // Opened from inside the product on a laptop: the Print tab hangs from the sheet, the sheet's own code hands the page to a phone,
      // the stations are not drawn, and Start camera is a paper key (a laptop's camera is not the one that is wanted).
      await page.setViewportSize(FRAME);
      await page.goto(`/units/${PLANT.project}/${PLANT.sheet}?from=home`);
      await expect(page.locator(S.unitStart)).toBeVisible();
      const print = page.getByRole('link', { name: said(W.printSheet, lang), exact: true });
      await expect(print).toBeVisible();
      await expect(print).toHaveAttribute('href', `/sheets/${PLANT.project}`);
      await expect(page.getByRole('group', { name: said(W.sheetName, lang, { id: PLANT.sheet }), exact: true })).toBeVisible();
      await expect(page.getByRole('group', { name: said(W.sheetStations, lang, { id: PLANT.sheet }), exact: true })).toHaveCount(0);
      await expect(page.getByRole('img', { name: said(W.openOnPhone, lang), exact: true })).toBeVisible();
      await expect(titleBlock(page).locator(SEL.paperKey)).toHaveCount(1);
      await expect(titleBlock(page).locator(SEL.inkKey)).toHaveCount(0);
      await expect(act(titleBlock(page), W.startCamera, lang)).toBeVisible();
    });
  }
});

test.describe('place by position, with no model', () => {
  test('place by position answers without a model', async ({ page }) => {
    const aim = await stillAim();
    const headers = { 'x-session': newSession() };
    const table = await readFile(path.resolve('examples/plant-building/table-CH-01-on-P-1.jpg'));

    // The still of CH-01 on pad P-1 (floor sheet F3 in view): placed on pad P-1, Level 3, with no model asked.
    const placed = await page.request.post('/api/place', {
      headers,
      multipart: {
        meta: JSON.stringify({ projectId: PLANT.project, aim }),
        photo: { name: 'table.jpg', mimeType: 'image/jpeg', buffer: table },
      },
    });
    expect(placed.status(), 'POST /api/place').toBe(200);
    expect(await placed.json()).toMatchObject({
      projectId: PLANT.project,
      sample: true,
      modelCalls: 0,
      place: { status: 'placed', level: 3, pad: { id: 'P-1', level: 3 } },
      planned: { pad: { id: 'P-1' }, unit: { tag: 'CH-01' } },
    });

    // The housing photograph has no floor sheet in it: an answer to the question ("Cannot place"), not an error.
    const housing = await page.request.post('/api/place', {
      headers,
      multipart: {
        meta: JSON.stringify({ projectId: PLANT.project }),
        photo: { name: 'housing.jpg', mimeType: 'image/jpeg', buffer: await readFile(path.resolve('examples/photos/shanti-a-P1.jpg')) },
      },
    });
    expect(housing.status(), 'a photo with no floor sheet is a 200 answer').toBe(200);
    const answer = (await housing.json()) as { modelCalls: number; place: { status: string; reason?: string }; planned?: unknown };
    expect(answer.modelCalls).toBe(0);
    expect(answer.place).toMatchObject({ status: 'cannot_place', reason: 'no_sheet_in_view' });
    expect(answer.planned, 'nothing is said to be planned where no place is stated').toBeUndefined();

    // The same still as a unit check, with no model: the place is stated and the plate is not assessed. The page's head carries the
    // outcome in `data-outcome`, says "Not assessed" with the reason, and draws no mark: nothing was measured about the plate.
    const made = await page.request.post('/api/unit-checks', {
      headers,
      multipart: {
        meta: JSON.stringify({ projectId: PLANT.project, anchorId: PLANT.sheet, aim, aimAt: 'unit', wait: true }),
        photo: { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: table },
      },
    });
    expect(made.status(), 'POST /api/unit-checks').toBe(201);
    const check = (await made.json()) as UnitCheck;
    expect(check.place, 'the still is placed on pad P-1').toMatchObject({ status: 'placed', pad: { id: 'P-1', level: 3 } });
    expect(check.plate, 'with no model the plate part is not assessed').toMatchObject({ status: 'not_assessed', reason: 'no_model' });
    await chooseLang(page, 'en');
    await useSession(page, headers['x-session']);
    await page.goto(`/unit/${check.id}`);
    await expect(page.locator(S.answerTop)).toBeVisible();
    await expectShell(page, 'en');
    await expect(page.locator(S.answerTop)).toHaveAttribute('data-outcome', 'not_assessed');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(notAssessedLead('en'));
    await expect(page.locator(S.answerMark), 'nothing was measured, so no mark').toHaveCount(0);
    await expect(page.locator(S.why)).toHaveText(said(SHARED.noModelHead, 'en'));
    const pad = placedPad(check);
    await expectRows(page, 'en', [{ name: W.rowPad, tag: pad.id, words: levelIn('en', pad.level) }, ...plannedHereRows(check, 'en')]);
    await expectKeys(page, 'en', []);
  });
});

test.describe('cannot place, and the plate half as far as it can be answered', () => {
  test.use({ viewport: PHONE, hasTouch: true });

  for (const lang of LANGS) {
    test(`cannot place says why and still answers the plate half as far as it can (${lang})`, async ({ page }) => {
      await chooseLang(page, lang);
      const { check } = await seedUnitCheck(page, 'no_sheet');
      await page.goto(`/unit/${check.id}`);
      await expect(page.locator(S.answerTop)).toBeVisible();
      await expectShell(page, lang);

      // With no pose from a sheet the record has no outcome of its own: the head's hook is the state of the plate part. The answer is
      // two words in broken red underline ('cannot tell') and a level in broken line with a red cross.
      const words = said(W.cannotPlace, lang);
      await expectHead(page, lang, { answer: W.cannotPlace, outcome: 'not_assessed', mark: W.markCannot, pen: [words], broken: true });
      await expectTitleBlock(page, lang, (lang === 'hi' ? (check.place.roomHi ?? check.place.room) : check.place.room) ?? said(W.unitCheck, lang));
      await expectDetails(page, check, lang);

      // The photograph carries the reason: the sentence is the picture's name, and no reason line stands under it.
      await expect(page.getByRole('img', { name: new RegExp(`^${escapeRe(said(W.noSheet, lang))}`) })).toHaveCount(1);
      await expect(page.locator(S.padDrawing)).toHaveCount(0);

      // The plate half, as far as it can be answered: no model was asked, so one line says it, and no reading is made up.
      const half = lang === 'en' ? `${notAssessedLead(lang)}. ${said(SHARED.noModelHead, lang)}` : `${notAssessedLead(lang)}। ${said(SHARED.noModelHead, lang)}`;
      await expect(page.locator(S.why)).toHaveCount(1);
      await expect(page.locator(S.why)).toHaveText(half);
      await expect(page.locator(S.chars), 'no characters of a plate are shown').toHaveCount(0);
      await expect(page.locator(S.comparison)).toHaveCount(0);
      await expect(page.locator(SEL.main)).not.toContainText(/[A-Z]{2}-\d{3}-[A-Z]|K24-/);

      // No unit was named (no model read a plate), so no row stands under the photograph.
      expect(check.unit, 'the record names no unit').toBeUndefined();
      await expect(page.locator(S.plannedRows)).toHaveCount(0);

      // The one way on: a photograph with the sheet in it, from the sheet the check named.
      await expectKeys(page, lang, [W.retake]);
      await expect(act(titleBlock(page), W.retake, lang)).toHaveAttribute('href', `/units/${PLANT.project}/${PLANT.sheet}`);
    });
  }
});

/** What a seeded check needs of its page: it is opened in `lang`, on a phone, and its record is the server's. */
async function openUnit(page: Page, what: UnitSeed, lang: Lang): Promise<UnitCheck> {
  await chooseLang(page, lang);
  const { check } = await seedUnitCheck(page, what);
  await page.goto(`/unit/${check.id}`);
  await expect(page.locator(S.answerTop)).toBeVisible();
  await expectShell(page, lang);
  return check;
}

function placedPad(check: UnitCheck): { id: string; level: number } {
  if (check.place.status !== 'placed' || check.place.pad === undefined) throw new Error(`The unit check ${check.id} was not placed on a pad.`);
  return check.place.pad;
}

function needUnit(check: UnitCheck): NonNullable<UnitCheck['unit']> {
  if (check.unit === undefined) throw new Error(`The unit check ${check.id} names no unit.`);
  return check.unit;
}

/** What a unit is, in the page's language: the data's own words, the Hindi where the data has one. */
const whatOf = (unit: { what?: string; whatHi?: string }, lang: Lang): string | undefined => (lang === 'hi' ? (unit.whatHi ?? unit.what) : unit.what);

/** A day as the page letters it, '12 Dec' or '12 दिसंबर': the figure of the day, then the month (the same figure in both languages). */
const dayRe = (iso: string): RegExp => new RegExp(`^${Number(iso.slice(8, 10))} \\S`);

/** A serial as a screen reader hears it: the characters one by one. */
const spoken = (text: string): string => [...text].join(' ');

/** An answer in its two lines, broken after the first comma with the comma kept: the same cut as the page (`answerLines`). */
function twoLines(words: string): string[] {
  const at = words.indexOf(',');
  return at < 0 ? [words] : [words.slice(0, at + 1), words.slice(at + 1).trim()];
}

/** An order line's id in its two lettered parts, the order and the line: 'PO 1045 line 3' is 'PO 1045' and 'line 3' ('लाइन 3'). */
function orderParts(id: string, lang: Lang): string[] {
  const at = /^(.*) line (\d+)$/.exec(id);
  if (!at) return [id];
  return [at[1] as string, said(W.line, lang, { n: Number(at[2]) })];
}

/**
 * The head of an answer: its words in two lines, the half that names the fault in red pen (the whole answer for a one-part answer),
 * the broken underline where the answer cannot tell, the outcome on the head, the tab's title, and the mark named.
 */
async function expectHead(
  page: Page,
  lang: Lang,
  o: { answer: Pin; outcome: string; mark: Pin; pen: readonly string[]; broken?: boolean },
): Promise<void> {
  const words = said(o.answer, lang);
  await expect(page.locator(S.answerTop)).toHaveAttribute('data-outcome', o.outcome);
  await expect(page, 'the tab is named after the answer').toHaveTitle(new RegExp(`^${escapeRe(words)}, `));
  await expect(page.getByRole('heading', { level: 1 }), 'one heading: the answer').toHaveText(words);
  const lines = twoLines(words);
  if (lines.length === 2) await expect(page.locator(S.answerLine), 'two lines, broken at the comma').toHaveText(lines);
  else await expect(page.locator(S.answerLine), 'one line').toHaveCount(0);
  if (o.pen.length === 0) await expect(page.locator(S.redPen), 'nothing in red pen: the answer is plain ink').toHaveCount(0);
  else await expect(page.locator(S.redPen), 'the half that names the fault is in red pen').toHaveText([...o.pen]);
  await expect(page.locator(S.redPenBroken), o.broken ? 'cannot tell: the broken underline' : 'no broken underline').toHaveCount(o.broken ? o.pen.length : 0);
  await expect(page.locator(S.answerMark), 'one mark').toHaveCount(1);
  await expect(page.locator(S.answerMark).getByRole('img', { name: said(o.mark, lang), exact: true }), 'the mark is named').toHaveCount(1);
}

/** The title block of an answer: the room, the job, and the sheet's mark named; the way back. */
async function expectTitleBlock(page: Page, lang: Lang, room: string): Promise<void> {
  await expect(page.locator(SEL.tbTitle)).toHaveText(room);
  await expect(page.locator(SEL.tbSub)).toHaveText(said(W.projectName, lang));
  await expect(page.locator(SEL.tbMark)).toHaveText(PLANT.sheet);
  await expect(page.locator(SEL.tbMark).getByRole('img', { name: said(W.sheetName, lang, { id: PLANT.sheet }), exact: true })).toHaveCount(1);
  await expect(page.locator(SEL.tbBack)).toBeVisible();
}

/** The keys of the title block, in order, the last one inked; with two the first is not inked. */
async function expectKeys(page: Page, lang: Lang, keys: readonly Pin[]): Promise<void> {
  const all = titleBlock(page).locator(SEL.key);
  await expect(all, 'the keys of the title block').toHaveCount(keys.length);
  for (const [i, pin] of keys.entries()) await expect(all.nth(i)).toHaveText(said(pin, lang));
  if (keys.length > 0) await expect(all.last(), 'the last key is the main one').toHaveClass(/(^|\s)key--ink(\s|$)/);
  await expectKeyOrder(page);
}

/** Details is one press away: a link on the answer's panel to the record of the check. */
async function expectDetails(page: Page, check: UnitCheck, lang: Lang): Promise<void> {
  const link = page.getByRole('link', { name: said(SHARED.details, lang), exact: true });
  await expect(link).toHaveCount(1);
  await expect(link).toHaveAttribute('href', new RegExp(`/unit/${check.id}\\?show=record$`));
}

/** One ruled row of what is planned, as the page draws it. A key left out means the row has none of that part. */
interface RowSpec {
  /** The word of the pictogram that leads the row: the row says no word of its own for it. */
  name: Pin;
  tag?: string | undefined;
  /** Words after the tag. */
  words?: string | undefined;
  /** The lettered figure: a day, or a serial. */
  fig?: string | RegExp | undefined;
  /** The mark that ends the row. */
  end?: 'tick' | 'cross' | undefined;
  /** The red arrow of the drawing before the tag: it goes there. */
  arrow?: boolean | undefined;
  /** The words name a fault: red pen. */
  pen?: boolean | undefined;
  /** The sentence the row stands for, heard by a screen reader. */
  said?: string | RegExp | undefined;
}

async function expectRows(page: Page, lang: Lang, specs: readonly RowSpec[]): Promise<void> {
  await expect(page.locator(S.plannedRows), 'one list of ruled rows').toHaveCount(1);
  const rows = page.locator(S.plannedRow);
  await expect(rows, 'one row each').toHaveCount(specs.length);
  for (const [i, spec] of specs.entries()) {
    const row = rows.nth(i);
    const which = `row ${i + 1} (${spec.name.en})`;
    await expect(row.locator(S.rowLabel).locator(SEL.pictogram), `${which}: led by one pictogram`).toHaveCount(1);
    await expect(row.locator(S.rowName), `${which}: the pictogram's word`).toHaveText(said(spec.name, lang));
    if (spec.tag === undefined) await expect(row.locator(SEL.tag), `${which}: no tag`).toHaveCount(0);
    else await expect(row.locator(SEL.tag), `${which}: the tag`).toHaveText(spec.tag);
    if (spec.words !== undefined) await expect(row.locator(S.rowValue), `${which}: the words`).toContainText(spec.words);
    if (spec.fig === undefined) await expect(row.locator(S.fig), `${which}: no figure`).toHaveCount(0);
    else await expect(row.locator(S.fig), `${which}: the figure`).toHaveText(spec.fig);
    await expect(row.locator(S.pen), `${which}: ${spec.pen ? 'the words are in red pen' : 'no red pen'}`).toHaveCount(spec.pen ? 1 : 0);
    await expect(row.locator(S.rowArrow), `${which}: ${spec.arrow ? 'the red arrow' : 'no arrow'}`).toHaveCount(spec.arrow ? 1 : 0);
    await expect(row.getByRole('img', { name: said(W.matches, lang), exact: true }), `${which}: ${spec.end === 'tick' ? 'a tick' : 'no tick'}`).toHaveCount(spec.end === 'tick' ? 1 : 0);
    await expect(row.getByRole('img', { name: said(W.differs, lang), exact: true }), `${which}: ${spec.end === 'cross' ? 'a cross' : 'no cross'}`).toHaveCount(spec.end === 'cross' ? 1 : 0);
    if (spec.end === undefined) await expect(row.locator(S.rowEnd), `${which}: nothing ends the row`).toHaveCount(0);
    if (spec.said === undefined) await expect(row.locator(S.rowSaid), `${which}: no sentence`).toHaveCount(0);
    else await expect(row.locator(S.rowSaid), `${which}: the sentence it stands for`).toHaveText(spec.said);
  }
}

/** What the plan holds at the pad that was aimed at, as rows: the unit planned there and its delivery. Where the record holds none, no row. */
function plannedHereRows(check: UnitCheck, lang: Lang): RowSpec[] {
  const rows: RowSpec[] = [];
  const unit = check.planned?.unit;
  if (unit) rows.push({ name: W.rowPlannedHere, tag: unit.tag, words: whatOf(unit, lang) });
  const delivery = check.planned?.records?.delivery;
  if (delivery) rows.push({ name: W.delivery, tag: delivery.id, fig: dayRe(delivery.date) });
  return rows;
}

/** Whether the first thing in the panel stands above the second, in the page's own order (the news in the first screenful). */
async function expectAbove(upper: Locator, lower: Locator, what: string): Promise<void> {
  const a = await upper.boundingBox();
  const b = await lower.boundingBox();
  if (!a || !b) throw new Error(`${what}: a part has no box on the screen.`);
  expect(a.y, what).toBeLessThan(b.y);
}

test.describe('the five answers about a unit are said exactly', () => {
  test.use({ viewport: PHONE, hasTouch: true });

  for (const lang of LANGS) {
    test(`right unit, right place (${lang})`, async ({ page }) => {
      const check = await openUnit(page, 'right', lang);
      const pad = placedPad(check);
      const unit = needUnit(check);
      const line = check.unitRecords?.orderLine;
      const delivery = check.unitRecords?.delivery;
      const submittal = check.unitRecords?.submittal;
      const proposal = check.proposals[0];
      if (!line || !delivery || !submittal || !proposal) throw new Error('The seeded check holds no order line, delivery, submittal or proposal.');
      expect(proposal.kind).toBe('drop_off_confirmed');
      expect(check.submittalApproved, 'the story: the submittal is approved').toBe(true);

      await expectHead(page, lang, { answer: W.right, outcome: 'right_unit_right_place', mark: W.markRight, pen: [] });
      await expectTitleBlock(page, lang, said(W.room, lang));
      await expect(page.getByRole('img', { name: said(W.drawingRight, lang, { sheet: PLANT.sheet, pad: pad.id }), exact: true }), 'the pad drawing is named').toHaveCount(1);

      // The comparison first: the plate's serial as one image named by its characters, its model lettered once, the order line under it
      // with its order and line, and the tick at the end that says it matches.
      expect(check.plate.serial?.text).toBe(line.row.serial);
      const serial = line.row.serial ?? '';
      const comparison = page.locator(S.comparison);
      await expect(comparison.locator(S.chars)).toHaveCount(2);
      await expect(comparison.getByRole('img', { name: spoken(serial), exact: true }), 'the plate and the order line, each named by its characters').toHaveCount(2);
      await expect(comparison.locator(S.chars).nth(0)).toHaveText(serial);
      await expect(comparison.locator(S.chars).nth(1)).toHaveText(serial);
      await expect(comparison.getByRole('img', { name: said(W.plate, lang), exact: true })).toHaveCount(1);
      await expect(comparison.getByRole('img', { name: said(W.orderLineName, lang), exact: true })).toHaveCount(1);
      await expect(comparison.locator(S.compareLabel).nth(0).locator(S.fig)).toHaveText(check.plate.model?.text ?? '');
      await expect(comparison.locator(S.compareLabel).nth(1).locator(S.fig)).toHaveText([line.purchaseOrder, said(W.line, lang, { n: line.row.line })]);
      await expect(comparison.getByRole('img', { name: said(W.matches, lang), exact: true })).toHaveCount(1);
      await expect(comparison.getByRole('img', { name: said(W.differs, lang), exact: true })).toHaveCount(0);
      await expect(page.locator(S.diffCell)).toHaveCount(0);
      await expect(page.locator(S.hiddenCell)).toHaveCount(0);

      // What is planned: a row for the unit, the pad, the delivery and the submittal, each led by a named pictogram, each with a tick.
      // The answer sentence and the proposal's sentence are the names a screen reader hears, not lines of the page.
      await expectRows(page, lang, [
        { name: W.unit, tag: unit.tag, words: whatOf(unit, lang), end: 'tick' },
        { name: W.rowPad, tag: pad.id, words: levelIn(lang, pad.level), end: 'tick', said: said(W.rightLine, lang, { tag: unit.tag, pad: pad.id, level: levelIn(lang, pad.level) }) },
        { name: W.delivery, tag: delivery.id, fig: dayRe(delivery.date), end: 'tick', said: said(W.dropoffConfirmed, lang, { d: proposal.delivery }) },
        { name: W.submittalLabel, tag: submittal.revision, end: 'tick' },
      ]);
      await expectAbove(comparison, page.locator(S.plannedRows), 'for a right unit the comparison stands above the rows');
      await expect(page.locator(S.why), 'no reason line: nothing is wrong').toHaveCount(0);

      // The keys: the outlined decision first, the main one inked and last.
      await expectKeys(page, lang, [W.notRight, SHARED.confirm]);
      await expectDetails(page, check, lang);

      // The model's name is not in the normal flow; it is one press away, on the Details sheet, with how the answer was made.
      await expect(page.locator(SEL.page)).not.toContainText(FIXTURE_MODEL);
      await page.getByRole('link', { name: said(SHARED.details, lang), exact: true }).click();
      await expect(page).toHaveURL(/show=record/);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(said(SHARED.details, lang));
      await expect(page.locator(SEL.page)).toContainText(FIXTURE_MODEL);
      await expect(page.getByText(said(W.plateReadBy, lang, { model: FIXTURE_MODEL }), { exact: true })).toBeVisible();
      await expect(page.getByText(said(W.comparedInCode, lang), { exact: true })).toBeVisible();
    });

    test(`right model, planned elsewhere (${lang})`, async ({ page }) => {
      const check = await openUnit(page, 'elsewhere', lang);
      const pad = placedPad(check);
      const unit = needUnit(check);
      const line = check.unitRecords?.orderLine;
      const activity = check.unitRecords?.activity;
      const proposal = check.proposals[0];
      if (!line || !activity || !proposal) throw new Error('The seeded check holds no order line, no activity or no proposal.');
      if (unit.plannedPad === undefined || unit.plannedLevel === undefined) throw new Error(`${unit.tag} has no planned pad.`);
      expect(proposal.kind).toBe('delivery_issue');

      // The second half of the answer is in red pen, as `Wrong location` is in its row; the level has its bubble at one end and a red arrow.
      const lines = twoLines(said(W.elsewhere, lang));
      await expectHead(page, lang, { answer: W.elsewhere, outcome: 'right_model_planned_elsewhere', mark: W.markElsewhere, pen: [lines[1] as string] });
      await expectTitleBlock(page, lang, said(W.room, lang));
      await expect(
        page.getByRole('img', {
          name: said(W.drawingElsewhere, lang, { sheet: PLANT.sheet, pad: pad.id, planned: unit.plannedPad, plannedSheet: `F${unit.plannedLevel}` }),
          exact: true,
        }),
        'the pad drawing says where the unit stands and where it is planned',
      ).toHaveCount(1);

      // The place rows stand directly under the drawing: the unit, where it is (with the cross: it is here, wrong), where it is planned
      // (the red arrow of the drawing leads it), what needs it and the proposal in red pen.
      const youAre = said(W.youAreAt, lang, { pad: pad.id, level: levelIn(lang, pad.level) });
      const plannedFor = said(W.plannedFor, lang, { tag: unit.tag, pad: unit.plannedPad, level: levelIn(lang, unit.plannedLevel) });
      await expectRows(page, lang, [
        { name: W.unit, tag: unit.tag, words: whatOf(unit, lang), end: 'tick' },
        { name: W.rowHere, tag: pad.id, words: levelIn(lang, pad.level), end: 'cross', said: `${youAre} ${plannedFor}` },
        { name: W.rowPlanned, tag: unit.plannedPad, words: levelIn(lang, unit.plannedLevel), arrow: true },
        {
          name: W.rowNeeded,
          words: activity.name,
          fig: dayRe(activity.date),
          said: new RegExp(`^${escapeRe(said(W.neededBy, lang, { activity: '' }).trim())}\\s*${escapeRe(activity.name)}`),
        },
        { name: W.rowProposed, tag: proposal.delivery, words: said(W.wrongLocation, lang), pen: true, said: said(W.deliveryIssue, lang, { d: proposal.delivery }) },
      ]);

      // The serial comparison after them: the plate and the order line hold the same characters, so every end is a tick.
      const comparison = page.locator(S.comparison);
      await expectAbove(page.locator(S.plannedRows), comparison, 'for a unit planned elsewhere the rows stand above the comparison');
      await expect(comparison.locator(S.chars).nth(0)).toHaveText(check.plate.serial?.text ?? '');
      await expect(comparison.locator(S.chars).nth(1)).toHaveText(line.row.serial ?? '');
      await expect(comparison.getByRole('img', { name: said(W.matches, lang), exact: true })).toHaveCount(1);
      await expect(comparison.getByRole('img', { name: said(W.differs, lang), exact: true })).toHaveCount(0);
      await expect(page.locator(S.diffCell)).toHaveCount(0);

      // The two decisions, the outlined one first: "False alarm", then "Confirm".
      await expectKeys(page, lang, [SHARED.falseAlarm, SHARED.confirm]);
      await expectDetails(page, check, lang);
    });

    test(`on no order (${lang})`, async ({ page }) => {
      const check = await openUnit(page, 'no_order', lang);
      const model = check.plate.model?.text;
      const serial = check.plate.serial?.text;
      if (model === undefined || serial === undefined) throw new Error('The seeded plate reading holds no model or serial.');
      expect(check.nearest.length, 'the two nearest order lines').toBeGreaterThan(0);
      // The story: the model differs from the order lines' at the 8th character, on both.
      for (const near of check.nearest) {
        expect(near.field).toBe('model');
        expect(near.differsAt).toBe(8);
      }

      // The whole answer is in red pen, and the empty level has a red cross over it.
      await expectHead(page, lang, { answer: W.noOrder, outcome: 'on_no_order', mark: W.markNoOrder, pen: [said(W.noOrder, lang)] });
      await expectTitleBlock(page, lang, said(W.room, lang));

      // What the plate said, exactly as read, set over each nearest line: the plate's model, then each line, one differing cell in each
      // (the 8th), a red cross at the end of each line, and no tick: nothing is matched to a line that is not there.
      const comparison = page.locator(S.comparison);
      const n = check.nearest.length;
      await expect(comparison.locator(S.chars)).toHaveCount(1 + n);
      await expect(comparison.locator(S.chars).nth(0)).toHaveText(model);
      await expect(comparison.getByRole('img', { name: spoken(model), exact: true })).toHaveCount(1);
      await expect(comparison.locator(S.chars).nth(0).locator(S.charCell).nth(7)).toHaveClass(/is-diff/);
      await expect(comparison.getByRole('img', { name: said(W.plate, lang), exact: true })).toHaveCount(1);
      await expect(comparison.getByRole('img', { name: said(W.orderLineName, lang), exact: true })).toHaveCount(n);
      await expect(comparison.getByRole('img', { name: said(W.differs, lang), exact: true })).toHaveCount(n);
      await expect(comparison.getByRole('img', { name: said(W.matches, lang), exact: true })).toHaveCount(0);
      await expect(page.locator(S.diffCell), 'one differing cell in the plate and in each nearest line').toHaveCount(1 + n);
      await expect(page.locator(S.comparatorDiff), 'one red cross in the comparator row').toHaveCount(1);
      for (const [i, near] of check.nearest.entries()) {
        const strip = comparison.locator(S.chars).nth(1 + i);
        await expect(strip).toHaveText(near.recordText);
        await expect(strip.locator(S.charCell).nth(near.differsAt - 1)).toHaveClass(/is-diff/);
        await expect(comparison.locator(S.compareLabel).nth(1 + i).locator(S.fig)).toHaveText(orderParts(near.id, lang));
      }

      // What is planned: the serial as read, and the pad the phone is at.
      const pad = placedPad(check);
      await expectRows(page, lang, [
        { name: W.rowSerial, fig: serial },
        { name: W.rowPad, tag: pad.id, words: levelIn(lang, pad.level) },
      ]);
      await expect(page.locator(S.why)).toHaveCount(0);

      // One key, and nothing is sent until the person sends it: the text opens only on a press, so the page holds no message yet.
      await expectKeys(page, lang, [W.tellProcurement]);
      await expect(act(titleBlock(page), SHARED.confirm, lang)).toHaveCount(0);
      await expect(page.locator(SEL.message)).toHaveCount(0);
      await expectDetails(page, check, lang);
    });

    test(`cannot read the plate (${lang})`, async ({ page }) => {
      const check = await openUnit(page, 'cannot_read', lang);
      const read = check.plate.readSoFar;
      if (read?.model === undefined || read.serial === undefined) throw new Error('The seeded plate reading holds no model or serial read so far.');
      const order = check.planned?.records?.orderLine;
      if (!order?.row.serial) throw new Error('The unit planned at the pad has no order line with a serial.');
      expect(check.plate.hidden, 'the last characters of the serial are covered').toBe('last');

      // The answer in the broken red underline of 'cannot tell', and the struck plate.
      await expectHead(page, lang, { answer: W.cannotRead, outcome: 'cannot_read_plate', mark: W.markNoPlate, pen: [said(W.cannotRead, lang)], broken: true });
      await expectTitleBlock(page, lang, said(W.room, lang));

      // What was read, then one hatched cell for the covered part, whatever its length, with a broken tick under it. The picture carries
      // the reason, so the sentence is for a screen reader only and no reason line is drawn.
      const comparison = page.locator(S.comparison);
      await expect(comparison.locator(S.chars)).toHaveCount(2);
      await expect(comparison.locator(S.chars).nth(0)).toHaveText(read.serial);
      await expect(comparison.locator(S.chars).nth(0)).toHaveAttribute('aria-label', new RegExp(`^${escapeRe(spoken(read.serial))}\\s*$`));
      await expect(comparison.locator(S.compareLabel).nth(0).locator(S.fig)).toHaveText(read.model);
      await expect(page.locator(S.hiddenCell)).toHaveCount(1);
      await expect(page.locator(S.comparatorHidden)).toHaveCount(1);
      await expect(comparison.locator(S.chars).nth(1)).toHaveText(order.row.serial);
      await expect(comparison.locator(S.compareLabel).nth(1).locator(S.fig)).toHaveText([order.purchaseOrder, said(W.line, lang, { n: order.row.line })]);
      await expect(page.locator(S.diffCell)).toHaveCount(0);
      await expect(comparison.locator(S.compareEnd), 'nothing was matched, so no tick and no cross at the end of the order line').toHaveCount(0);
      await expect(page.locator(S.why)).toHaveCount(0);
      await expect(page.locator(S.hiddenText)).toHaveText(`${said(W.lastHidden, lang)} ${said(W.hiddenNext, lang)}`);

      // The place was still answered: the pad, and what is planned there. No decision is offered.
      const pad = placedPad(check);
      await expectRows(page, lang, [{ name: W.rowPad, tag: pad.id, words: levelIn(lang, pad.level), end: 'tick' }, ...plannedHereRows(check, lang)]);
      await expectKeys(page, lang, [W.retake]);
      await expect(act(titleBlock(page), SHARED.confirm, lang)).toHaveCount(0);
      await expect(act(titleBlock(page), W.retake, lang)).toHaveAttribute('href', `/units/${PLANT.project}/${PLANT.sheet}`);
      await expectDetails(page, check, lang);
    });
  }
});
