/**
 * The buyer's records, the unit pages as far as a server with no model allows, and place by position. Written by reading the
 * finished code (`web/src/ui/unit/` Records, recordData, UnitsLive, UnitCheck, UnitAnswer, UnitNoMatch, UnitPlace, parts, Decide;
 * `shared/records.ts`, `shared/unit/words.ts`, `shared/place/words.ts`, `server/photo/route.ts`, `server/unit/`) and not run.
 *
 * The records page is a wide page (1280 x 720); the unit pages are phone pages (360 x 800). The counts on the records page are
 * the server's own (`GET /api/projects/plant-sample/records`: the records and the link report made by code), never typed. A unit
 * check is a stored record: `seedUnitCheck()` (e2e/seed.ts) makes one through `POST /api/unit-checks` from a checked-in still of the
 * table and completes the four plate answers by hand with a hand-written plate reading under the model name `e2e-fixture`; no
 * plate reading is ever served to the page, and no model is asked.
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
import { expect, test, type Page } from '@playwright/test';
import type { BuyerRecords, LinkReport } from '../shared/records';
import type { Project } from '../shared/types';
import type { UnitCheck } from '../shared/unit/types';
import { DEMO, FIXTURE_MODEL, FRAME, PLANT } from './env';
import { act, chooseLang, expectFootOrder, expectShell, foot, newSession, useSession, type Lang } from './helpers';
import { S, W } from './pins/unit';
import { seedUnitCheck, stillAim, type UnitSeed } from './seed';
import { SEL } from './selectors';
import { like, said, W as SHARED, type Pin } from './words';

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
    test(`the sample job's records: four tables and a link report computed by code (${lang})`, async ({ page }) => {
      const reply = (await (await page.request.get(`/api/projects/${PLANT.project}/records`)).json()) as RecordsReply;
      const { report, records } = reply;
      const project = (await (await page.request.get(`/api/projects/${PLANT.project}`)).json()) as Project;
      const units = project.equipment?.units ?? [];
      expect(units.length, 'the sample job holds an equipment list').toBeGreaterThan(0);

      await chooseLang(page, lang);
      await page.goto(`/records/${PLANT.project}`);
      await expect(page.locator(SEL.answer)).toBeVisible();
      await expectShell(page, lang, 'wide');

      // The project line, and the tag that says this is sample data.
      await expect(page.locator(SEL.projectLink)).toHaveText(said(W.projectName, lang));
      await expect(page.locator(S.sample)).toHaveText(said(SHARED.sample, lang));

      // The two sentences at the head come from the link report, with its own counts.
      await expect(page.locator(SEL.answer)).toHaveText(said(W.link, lang, { o: report.orderLines, l: report.linkedToDelivery, n: report.noDelivery.length }));
      await expect(page.locator(SEL.rest)).toHaveText(said(W.pads, lang, { n: report.unitsWithoutPad.length }));

      // What the report could not link: one section per list that is not empty, in the report's order.
      const LISTS: { key: keyof LinkReport; head?: Pin; orderLines?: boolean }[] = [
        { key: 'noDelivery', head: W.noDelivery, orderLines: true },
        { key: 'unitsWithoutPad', head: W.noPad },
        { key: 'unitsWithoutSubmittal', head: W.noSubmittal },
        { key: 'unitsWithoutActivity', head: W.noActivity },
        { key: 'deliveriesWithoutOrderLine' },
        { key: 'orderLinesWithoutUnit', orderLines: true },
        { key: 'deliveriesWithoutPad' },
        { key: 'submittalsNotApproved' },
        { key: 'unitsWithoutOrderLine' },
      ];
      const shown = LISTS.filter((l) => (report[l.key] as string[]).length > 0);
      await expect(page.locator(S.unlinked), 'one section for each list of the report that is not empty').toHaveCount(shown.length);
      for (const [i, list] of shown.entries()) {
        const ids = report[list.key] as string[];
        await expect(page.locator(S.unlinkedHead).nth(i)).toContainText(list.head ? said(list.head, lang) : list.key);
        await expect(page.locator(S.unlinkedCount).nth(i)).toHaveText(String(ids.length));
        await expect(page.locator(S.unlinkedIds).nth(i)).toHaveText(ids.map((id) => (list.orderLines ? lineIn(id, lang) : id)).join(', '));
      }

      // Four tables, each with its own count, the rows with no link first; two rows show until "Show all {n}" opens the rest.
      const lines = records.purchase_orders.flatMap((po) => po.lines.map((row) => ({ id: `${po.number} line ${row.line}`, po: po.number, row })));
      const unlinkedLines = lines.filter((l) => report.noDelivery.includes(l.id));
      const orderColumn = [...unlinkedLines, ...lines.filter((l) => !report.noDelivery.includes(l.id))].map((l) => lineIn(l.id, lang));
      const unitColumn = [...units.filter((u) => report.unitsWithoutPad.includes(u.tag)), ...units.filter((u) => !report.unitsWithoutPad.includes(u.tag))].map((u) => u.tag);
      const activityColumn = records.p6_activities.map((a, i) => (records.p6_activities.some((x) => x.id !== undefined) ? (a.id ?? '') : a.name || String(i)));
      const TABLES = [
        { name: W.orders, count: report.orderLines, column: orderColumn },
        { name: W.deliveries, count: records.deliveries.length, column: records.deliveries.map((d) => d.id) },
        { name: W.activities, count: records.p6_activities.length, column: activityColumn },
        { name: W.units, count: report.units, column: unitColumn },
      ] as const;
      expect(report.orderLines, 'the report counts every line of every order').toBe(lines.length);
      expect(report.deliveries).toBe(records.deliveries.length);
      expect(report.activities).toBe(records.p6_activities.length);
      expect(report.units).toBe(units.length);

      await expect(page.locator(S.table), 'four tables').toHaveCount(4);
      await expect(page.locator(S.recordTitle)).toHaveText(TABLES.map((t) => said(t.name, lang)));
      for (const t of TABLES) {
        const table = page.getByRole('table', { name: said(t.name, lang), exact: true });
        const section = page.locator(S.recordSection).filter({ has: table });
        await expect(section.locator(S.recordCount), `the count of ${t.name.en}`).toHaveText(String(t.count));
        await expect(table.locator(S.bodyRow), `${t.name.en} shows two rows first`).toHaveCount(Math.min(2, t.count));
        if (t.count > 2) {
          await act(section, W.showAll, lang, { n: t.count }).click();
          await expect(act(section, W.showAll, lang, { n: t.count })).toHaveCount(0);
        }
        await expect(table.locator(S.bodyRow), `${t.name.en} shows every row`).toHaveCount(t.count);
        // The first column, row by row: the rows with no link first, then the records' own order.
        await expect(table.locator(S.rowHead)).toHaveText(t.column.slice());
      }

      // A row with no link says so in the table.
      const orders = page.getByRole('table', { name: said(W.orders, lang), exact: true });
      for (const [i] of unlinkedLines.entries()) {
        await expect(orders.locator(S.bodyRow).nth(i).locator(S.cell).last()).toContainText(said(W.noDelivery, lang));
      }
      const unitsTable = page.getByRole('table', { name: said(W.units, lang), exact: true });
      for (const [i] of report.unitsWithoutPad.entries()) {
        await expect(unitsTable.locator(S.bodyRow).nth(i).locator(S.cell).last()).toContainText(said(W.noPad, lang));
      }

      // The buyer's own labels stand as the buyer writes them, in Latin, in both languages.
      await expect(page.getByRole('columnheader', { name: said(W.dropoffLocation, lang), exact: true })).toBeVisible();
      await expect(page.getByRole('columnheader', { name: said(W.submittalLabel, lang), exact: true })).toBeVisible();
      await expect(page.getByRole('columnheader', { name: said(W.p6Activity, lang), exact: true })).toBeVisible();
      // An order is written 'PO 1045 line 3' (in Hindi 'PO 1045 लाइन 3'), the number and the word of the buyer's own.
      const last = lines.at(-1);
      if (!last) throw new Error('The sample job holds no order line.');
      await expect(orders.getByRole('rowheader', { name: lineIn(last.id, lang), exact: true })).toBeVisible();
      // The required-on-job day of a submittal stands in its cell as 'ROJ 14 Dec'.
      const roj = records.submittals.find((s) => s.required_on_job !== undefined);
      if (!roj?.required_on_job) throw new Error('The sample job holds no submittal with a required-on-job day.');
      const day = Number(roj.required_on_job.slice(8, 10));
      await expect(orders.locator(S.bodyRow).filter({ has: page.getByRole('cell', { name: roj.equipment_tag, exact: true }) })).toContainText(new RegExp(`${W.roj.en} ${day} `));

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
      await expectShell(page, lang, 'phone');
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
      await expectShell(page, lang, 'phone');
      await expect(act(page.locator(SEL.state), W.goToStart, lang)).toBeVisible();

      // An address of the right shape that is not in this browser's session: the server says no check, the page says Page not found.
      await page.goto('/unit/aaaaaaaaaaaaaaaaaaaa');
      await expect(page.locator(SEL.stateWhat)).toHaveText(said(W.notFound, lang));
      await expect(page.locator(SEL.state)).toContainText(said(W.notFoundDo, lang));
      await expect(act(page.locator(SEL.state), W.goToStart, lang)).toBeVisible();
      await expectShell(page, lang, 'phone');
    });

    test(`the unit view before the camera (${lang})`, async ({ page }) => {
      await chooseLang(page, lang);
      await page.goto(`/units/${PLANT.project}/${PLANT.sheet}`);
      await expectShell(page, lang, 'phone');
      await expect(page.locator(SEL.projectLink)).toHaveText(said(W.projectName, lang));
      // The room of the sheet, which this page writes in English in both languages.
      await expect(page.locator(SEL.place)).toHaveText(said(W.roomBeforeCamera, lang));
      await expect(page, 'the tab is named after the action').toHaveTitle(new RegExp(`^${escapeRe(said(W.checkThisUnit, lang))}, `));
      await expect(page.locator(SEL.answer), 'the sheet is named').toBeVisible();
      // No model is connected: the page says so before a person points a camera.
      await expect(page.locator(SEL.notice)).toContainText(said(SHARED.noModelHead, lang));
      await expect(page.locator(SEL.notice)).toContainText(said(W.willNotLook, lang));
      // The action to start. Nothing is started: the test has no camera for the plant room.
      await expect(act(foot(page), W.startCamera, lang)).toBeVisible();
    });
  }
});

test.describe('place by position, with no model', () => {
  test('place by position answers without a model', async ({ page }) => {
    const aim = await stillAim();
    const headers = { 'x-session': newSession() };

    // The still of CH-01 on pad P-1 (floor sheet F3 in view): placed on pad P-1, Level 3, with no model asked.
    const placed = await page.request.post('/api/place', {
      headers,
      multipart: {
        meta: JSON.stringify({ projectId: PLANT.project, aim }),
        photo: { name: 'table.jpg', mimeType: 'image/jpeg', buffer: await readFile(path.resolve('examples/plant-building/table-CH-01-on-P-1.jpg')) },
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
  });
});

test.describe('cannot place, and the plate half as far as it can be answered', () => {
  test.use({ viewport: PHONE, hasTouch: true });

  for (const lang of LANGS) {
    test(`cannot place says why and still answers the plate half as far as it can (${lang})`, async ({ page }) => {
      await chooseLang(page, lang);
      const { check } = await seedUnitCheck(page, 'no_sheet');
      await page.goto(`/unit/${check.id}`);
      await expect(page.locator(S.unitPage)).toBeVisible();
      await expectShell(page, lang, 'phone');
      await expect(page.locator(SEL.projectLink)).toHaveText(said(W.projectName, lang));
      // With no pose from a sheet, the record has no outcome of its own: the page's hook is the state of the plate part.
      await expect(page.locator(S.unitPage)).toHaveAttribute('data-outcome', 'not_assessed');

      // The outcome, why, and what to do.
      await expect(page.locator(SEL.answer)).toHaveText(said(W.cannotPlace, lang));
      await expect(page.locator(SEL.rest)).toHaveText(said(W.noSheet, lang));
      await expect(page.getByText(said(W.noSheetNext, lang), { exact: true })).toBeVisible();

      // The plate half, as far as it can be answered: no model was asked, and no reading is made up.
      const half = lang === 'en' ? `${notAssessedLead(lang)}. ${said(SHARED.noModelHead, lang)}` : `${notAssessedLead(lang)}। ${said(SHARED.noModelHead, lang)}`;
      await expect(page.getByText(half, { exact: true })).toBeVisible();
      await expect(page.locator(S.chars), 'no characters of a plate are shown').toHaveCount(0);
      await expect(page.locator(SEL.main)).not.toContainText(/[A-Z]{2}-\d{3}-[A-Z]|K24-/);
      await expect(page.locator(SEL.limits)).toContainText(said(SHARED.sample, lang));

      // The one way on: a photograph with the sheet in it, from the sheet the check named.
      const again = act(foot(page), W.tryAgain, lang);
      await expect(again).toBeVisible();
      await expect(again).toHaveAttribute('href', `/units/${PLANT.project}/${PLANT.sheet}`);
    });
  }
});

/** What a seeded check needs of its page: it is opened in `lang`, on a phone, and its record is the server's. */
async function openUnit(page: Page, what: UnitSeed, lang: Lang): Promise<UnitCheck> {
  await chooseLang(page, lang);
  const { check } = await seedUnitCheck(page, what);
  await page.goto(`/unit/${check.id}`);
  await expect(page.locator(S.unitPage)).toBeVisible();
  await expectShell(page, lang, 'phone');
  await expect(page.locator(SEL.projectLink)).toHaveText(said(W.projectName, lang));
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

test.describe('the five answers about a unit are said exactly', () => {
  test.use({ viewport: PHONE, hasTouch: true });

  for (const lang of LANGS) {
    test(`right unit, right place (${lang})`, async ({ page }) => {
      const check = await openUnit(page, 'right', lang);
      const pad = placedPad(check);
      const unit = needUnit(check);
      const line = check.unitRecords?.orderLine;
      const proposal = check.proposals[0];
      if (!line || !proposal) throw new Error('The seeded check holds no order line or no proposal.');

      await expect(page.locator(S.unitPage)).toHaveAttribute('data-outcome', 'right_unit_right_place');
      await expect(page.locator(SEL.place)).toHaveText(said(W.room, lang));
      await expect(page, 'the tab is named after the answer').toHaveTitle(new RegExp(`^${escapeRe(said(W.right, lang))}, `));
      await expect(page.locator(SEL.answer)).toHaveText(said(W.right, lang));
      await expect(page.locator(SEL.rest)).toHaveText(said(W.rightLine, lang, { tag: unit.tag, pad: pad.id, level: levelIn(lang, pad.level) }));

      // The serial the plate showed set over the serial of the order line, character by character.
      expect(check.plate.serial?.text).toBe(line.row.serial);
      await expect(page.locator(S.chars).nth(0)).toHaveText(line.row.serial ?? '');
      await expect(page.locator(S.chars).nth(1)).toHaveText(line.row.serial ?? '');
      await expect(page.getByRole('rowheader', { name: new RegExp(escapeRe(said(W.orderLineOf, lang, { po: line.purchaseOrder, n: line.row.line }))) })).toBeVisible();

      // The one proposal waiting for a person, in its fixed words.
      expect(proposal.kind).toBe('drop_off_confirmed');
      await expect(page.locator(S.strong)).toHaveText(`${said(W.dropoffConfirmed, lang, { d: proposal.delivery })} ${said(W.waiting, lang)}`);

      // How the answer was made: who read the plate, that code compared it, and how the place was found.
      await expect(page.locator(S.basis)).toHaveText([said(W.plateReadBy, lang, { model: FIXTURE_MODEL }), said(W.comparedInCode, lang), said(W.basisShort, lang)]);
      await expect(page.locator(SEL.limits)).toContainText(said(SHARED.sample, lang));
      await expect(page.locator(SEL.notice)).toHaveText(W.tableNotice.en);
      await expect(page.locator(SEL.notice).locator(S.english)).toHaveCount(1);

      // The foot band: the outlined decision first and on the left, the main one second and on the right, and the sentence under them.
      await expectFootOrder(page);
      const two = page.locator(SEL.footTwo);
      await expect(act(two, W.notRight, lang)).toBeVisible();
      await expect(act(two, SHARED.confirm, lang)).toBeVisible();
      await expect(page.locator(SEL.footAfter)).toHaveText(`${said(SHARED.eitherUndone, lang)} ${said(SHARED.nothingSent, lang)}`);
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

      await expect(page.locator(S.unitPage)).toHaveAttribute('data-outcome', 'right_model_planned_elsewhere');
      await expect(page.locator(SEL.place)).toHaveText(said(W.room, lang));
      await expect(page, 'the tab is named after the answer').toHaveTitle(new RegExp(`^${escapeRe(said(W.elsewhere, lang))}, `));
      await expect(page.locator(SEL.answer)).toHaveText(said(W.elsewhere, lang));
      // Where the phone is, then where the unit is planned.
      await expect(page.locator(SEL.rest)).toHaveText(
        `${said(W.youAreAt, lang, { pad: pad.id, level: levelIn(lang, pad.level) })} ${said(W.plannedFor, lang, { tag: unit.tag, pad: unit.plannedPad, level: levelIn(lang, unit.plannedLevel) })}`,
      );

      // The plate and the order line hold the same characters, and the unit is not on this pad.
      await expect(page.locator(S.chars).nth(0)).toHaveText(check.plate.serial?.text ?? '');
      await expect(page.locator(S.chars).nth(1)).toHaveText(line.row.serial ?? '');
      // What the schedule needs it for, in the buyer's own words.
      await expect(page.getByText(said(W.neededBy, lang, { activity: '' }).trim())).toContainText(activity.name);

      // The one consequence, waiting for a person.
      expect(proposal.kind).toBe('delivery_issue');
      await expect(page.locator(S.strong)).toHaveText(said(W.deliveryIssue, lang, { d: proposal.delivery }));
      await expect(page.locator(S.basis)).toHaveText([said(W.plateReadBy, lang, { model: FIXTURE_MODEL }), said(W.comparedInCode, lang), said(W.basisShort, lang)]);

      // The two decisions, the outlined one first: "False alarm", then "Confirm".
      await expectFootOrder(page);
      const two = page.locator(SEL.footTwo);
      await expect(act(two, SHARED.falseAlarm, lang)).toBeVisible();
      await expect(act(two, SHARED.confirm, lang)).toBeVisible();
      await expect(page.locator(SEL.footAfter)).toHaveText(`${said(SHARED.eitherUndone, lang)} ${said(SHARED.nothingSent, lang)}`);
    });

    test(`on no order (${lang})`, async ({ page }) => {
      const check = await openUnit(page, 'no_order', lang);
      const model = check.plate.model?.text;
      const serial = check.plate.serial?.text;
      if (model === undefined || serial === undefined) throw new Error('The seeded plate reading holds no model or serial.');
      expect(check.nearest.length, 'the two nearest order lines').toBeGreaterThan(0);

      await expect(page.locator(S.unitPage)).toHaveAttribute('data-outcome', 'on_no_order');
      await expect(page, 'the tab is named after the answer').toHaveTitle(new RegExp(`^${escapeRe(said(W.noOrder, lang))}, `));
      await expect(page.locator(SEL.answer)).toHaveText(said(W.noOrder, lang));
      await expect(page.locator(SEL.rest)).toHaveText(said(W.noLine, lang));

      // What the plate said, exactly as read: nothing is matched to a line that is not there.
      await expect(page.locator(S.chars).nth(0)).toHaveText(model);
      await expect(page.locator(S.chars).nth(1)).toHaveText(serial);
      await expect(page.getByText(said(W.nearestHead, lang), { exact: true })).toBeVisible();

      // The nearest lines, each with the one character where it differs and the reason under it.
      await expect(page.locator(S.noteRow)).toHaveCount(check.nearest.length);
      for (const [i, near] of check.nearest.entries()) {
        await expect(page.getByRole('rowheader', { name: lineIn(near.id, lang), exact: true })).toBeVisible();
        const note = page.locator(S.noteRow).nth(i);
        await expect(note).toContainText(String(near.differsAt));
        await expect(note).toHaveText(new RegExp(like(W.modelDiffers, lang).source, 'i'));
      }
      await expect(page.locator(S.diff), 'one differing character marked in each nearest line').toHaveCount(check.nearest.length);

      // The place half is still answered: where the phone is, and what is planned there.
      const pad = placedPad(check);
      await expect(page.getByText(said(W.placeShort, lang, { pad: pad.id, level: levelIn(lang, pad.level) }), { exact: true })).toBeVisible();
      await expect(page.getByText(said(W.plannedHere, lang), { exact: true })).toBeVisible();
      await expect(page.locator(S.plannedList)).toContainText(check.planned?.unit?.tag ?? '');

      // One button, and nothing is sent until the person sends it.
      await expect(act(foot(page), W.tellProcurement, lang)).toBeVisible();
      await expect(page.locator(SEL.footTwo)).toHaveCount(0);
      await expect(page.locator(SEL.footAfter)).toHaveText(said(SHARED.nothingSent, lang));
    });

    test(`cannot read the plate (${lang})`, async ({ page }) => {
      const check = await openUnit(page, 'cannot_read', lang);
      const read = check.plate.readSoFar;
      if (read?.model === undefined || read.serial === undefined) throw new Error('The seeded plate reading holds no model or serial read so far.');
      expect(check.plate.hidden, 'the last characters of the serial are covered').toBe('last');

      await expect(page.locator(S.unitPage)).toHaveAttribute('data-outcome', 'cannot_read_plate');
      await expect(page, 'the tab is named after the answer').toHaveTitle(new RegExp(`^${escapeRe(said(W.cannotRead, lang))}, `));
      await expect(page.locator(SEL.answer)).toHaveText(said(W.cannotRead, lang));
      await expect(page.locator(SEL.rest)).toHaveText(said(W.lastHidden, lang));

      // What was read, then one dashed cell for the covered part, whatever its length.
      const table = page.locator(S.cannotReadTable);
      await expect(table.locator(S.chars).nth(0)).toHaveText(read.model);
      await expect(table.locator(S.chars).nth(1)).toHaveText(read.serial);
      await expect(table.locator(S.hiddenCell)).toHaveCount(1);
      await expect(page.locator(S.strong)).toHaveText(said(W.nothingMatched, lang));
      await expect(page.getByText(said(W.hiddenNext, lang), { exact: true })).toBeVisible();

      // The place was still answered; no decision is offered, and nothing was matched.
      const pad = placedPad(check);
      await expect(page.getByText(said(W.placeShort, lang, { pad: pad.id, level: levelIn(lang, pad.level) }), { exact: true })).toBeVisible();
      await expect(page.locator(SEL.footTwo)).toHaveCount(0);
      await expect(act(page, SHARED.confirm, lang)).toHaveCount(0);
      const retake = act(foot(page), W.retake, lang);
      await expect(retake).toBeVisible();
      await expect(retake).toHaveAttribute('href', `/units/${PLANT.project}/${PLANT.sheet}`);
    });
  }
});
