import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Place } from '../../../../shared/place/place';
import { SAMPLE_JOB } from '../../../../shared/place/sample';
import { plannedAtPad } from '../../../../shared/records';
import { decideUnit } from '../../../../shared/unit/compare';
import { readPlate } from '../../../../shared/unit/plate';
import { type PlateReply, REPLY_CH01, REPLY_CH02, REPLY_DEVICE, REPLY_G01, REPLY_HIDDEN, REPLY_SIZE } from '../../../../shared/unit/replies';
import type { PlatePart, Proposal, UnitCheck } from '../../../../shared/unit/types';
import { UNIT_WORDS, unitSentences } from '../../../../shared/unit/words';
import { WORDS } from '../../../../shared/words';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { CannotRead, NoOrder, NotAssessed } from './UnitNoMatch';
import { CannotPlace } from './UnitPlace';
import { UnitRoom } from './UnitRoom';
import { answerProposal, canSend, decidedWord, dropOff, dropOffView, isOpen, nearestRows, plateHalf, quietItems, retakePath, screenOf } from './state';

vi.mock('../draw/useRunImage', () => ({ useRunImage: () => ({ state: 'ready', url: 'blob:picture' }) }));

const { records, equipment, spec } = SAMPLE_JOB;

const placedAt = (padId: string, level: number): Place => ({ status: 'placed', basis: 'placed_by_geometry', sheet: 'floor-3', level, aimAt: 'unit', pad: { id: padId, level } });
const noSheet: Place = { status: 'cannot_place', reason: 'no_sheet_in_view' };
const AT = '2026-12-09T09:00:00.000Z';

/** A stored check made the way the server makes it: the plate read, the one answer decided, the rest as the record holds it. */
function checkOf(reply: PlateReply | PlatePart, place: Place, padId?: string, over: Partial<UnitCheck> = {}): UnitCheck {
  const plate = 'plate_found' in reply ? readPlate(reply, REPLY_SIZE) : reply;
  const planned = padId !== undefined ? plannedAtPad(equipment, records, padId) : undefined;
  const d = decideUnit({ place, plate, planned, records, equipment, spec });
  if (d.outcome !== null && d.compared.length > 0) plate.basis = 'text_matched_exactly';
  return {
    id: 'u1',
    createdAt: AT,
    projectId: 'plant-sample',
    projectName: 'Plant building',
    sample: true,
    aim: [0.5, 0.5],
    aimAt: 'unit',
    outcome: d.outcome,
    place,
    plate,
    candidates: d.candidates,
    compared: d.compared,
    nearest: d.nearest,
    proposals: [],
    withdrew: [],
    recordsFrom: 'sample_job',
    mode: 'live',
    model: 'gemini-3.5-flash',
    usage: { calls: 1, inputTokens: 0, outputTokens: 0, cachedTokens: 0 } as UnitCheck['usage'],
    durationMs: 100,
    appVersion: 'test',
    width: 2000,
    height: 1500,
    hashes: { photo: 'h' },
    images: { photo: 'p' },
    ...(planned ? { planned } : {}),
    ...(d.why ? { why: d.why } : {}),
    ...(d.unit ? { unit: d.unit } : {}),
    ...(d.unitRecords ? { unitRecords: d.unitRecords } : {}),
    ...(d.submittalApproved !== undefined ? { submittalApproved: d.submittalApproved } : {}),
    ...over,
  };
}

const issue: Proposal = { kind: 'delivery_issue', delivery: 'D-014', issue: 'wrong_location' };
const confirmed: Proposal = { kind: 'drop_off_confirmed', delivery: 'D-013' };
const notFree: Proposal = { kind: 'drop_off_not_free', delivery: 'D-013', pad: 'P-1', standingUnit: 'CH-02', bookedUnit: 'CH-01', bookedDate: '2026-12-10' };

describe('one screen per state', () => {
  it('names the screen of every kind of record', () => {
    expect(screenOf(checkOf({ status: 'reading' }, placedAt('P-1', 3), 'P-1'))).toBe('reading');
    expect(screenOf(checkOf({ status: 'not_asked' }, placedAt('P-1', 3), 'P-1', { outcome: null }))).toBe('pad');
    expect(screenOf(checkOf({ status: 'not_assessed', reason: 'no_model' }, placedAt('P-1', 3), 'P-1'))).toBe('notAssessed');
    expect(screenOf(checkOf(REPLY_CH01, placedAt('P-1', 3), 'P-1'))).toBe('right');
    expect(screenOf(checkOf(REPLY_CH02, placedAt('P-1', 3), 'P-1'))).toBe('elsewhere');
    expect(screenOf(checkOf(REPLY_DEVICE, placedAt('P-1', 3), 'P-1'))).toBe('noOrder');
    expect(screenOf(checkOf(REPLY_HIDDEN, placedAt('P-1', 3), 'P-1'))).toBe('cannotRead');
    expect(screenOf(checkOf(REPLY_CH01, noSheet))).toBe('cannotPlace');
    expect(screenOf(checkOf(REPLY_G01, placedAt('P-3', 3), 'P-3', { outcome: 'model_only', why: 'no_serial_on_record' }))).toBe('side');
    expect(screenOf(checkOf(REPLY_G01, placedAt('P-3', 3), 'P-3', { outcome: 'no_planned_pad' }))).toBe('side');
  });

  it('the plate part being read gives no provisional outcome, whatever the outcome field holds', () => {
    const c = checkOf({ status: 'reading' }, placedAt('P-1', 3), 'P-1', { outcome: 'right_unit_right_place' });
    expect(screenOf(c)).toBe('reading');
  });

  it('a plate nobody assessed: a place that cannot be stated is the screen, else Not assessed', () => {
    expect(screenOf(checkOf({ status: 'not_assessed', reason: 'no_model' }, noSheet))).toBe('cannotPlace');
    expect(screenOf(checkOf({ status: 'not_assessed', reason: 'no_model' }, placedAt('P-1', 3), 'P-1'))).toBe('notAssessed');
  });

  it('a plate that was read with no answer is a fault of the record, not a screen', () => {
    expect(() => screenOf(checkOf(REPLY_CH01, placedAt('P-1', 3), 'P-1', { outcome: null }))).toThrow(/no screen can be chosen/);
  });
});

describe('which proposal a button decides', () => {
  const headline = checkOf(REPLY_CH02, placedAt('P-1', 3), 'P-1', { proposals: [issue, notFree] });

  it('the headline record: the delivery issue is the answer, the drop-off one is the other', () => {
    expect(answerProposal(headline)?.kind).toBe('delivery_issue');
    expect(dropOff(headline)?.kind).toBe('drop_off_not_free');
    expect(isOpen(notFree)).toBe(true);
  });

  it('the drop-off proposal is never the answer, whatever its place in the list', () => {
    expect(answerProposal({ proposals: [notFree, confirmed] })?.kind).toBe('drop_off_confirmed');
    expect(answerProposal({ proposals: [notFree] })).toBeUndefined();
  });

  it('a withdrawn proposal and one that points at an earlier check are not offered for a decision', () => {
    const withdrawn: Proposal = { ...issue, withdrawn: { at: AT, by: 'u2' } };
    const same: Proposal = { ...confirmed, sameAs: 'u0' };
    expect(answerProposal({ proposals: [withdrawn] })).toBeUndefined();
    expect(answerProposal({ proposals: [same] })).toBeUndefined();
    expect(answerProposal({ proposals: [withdrawn, confirmed] })?.kind).toBe('drop_off_confirmed');
    expect(isOpen({ ...notFree, withdrawn: { at: AT, by: 'u2' } })).toBe(false);
    expect(isOpen({ ...notFree, sameAs: 'u0' })).toBe(false);
  });

  it('a check with no proposal has nothing to decide', () => {
    const c = checkOf(REPLY_CH01, placedAt('P-1', 3), 'P-1');
    expect(answerProposal(c)).toBeUndefined();
    expect(dropOff(c)).toBeUndefined();
  });
});

describe('the decided word is the pressed one', () => {
  const words = { main: WORDS.confirm, other: UNIT_WORDS.notRight };
  const at = AT;

  it('confirmed gives the main word, dismissed the other', () => {
    expect(decidedWord({ decision: { verdict: 'confirmed', at } }, words)).toBe(WORDS.confirm);
    expect(decidedWord({ decision: { verdict: 'dismissed', at } }, words)).toBe(UNIT_WORDS.notRight);
  });

  it('an undecided proposal has no word', () => {
    expect(decidedWord({}, words)).toBeUndefined();
  });
});

/** The records with the serial of one unit's order line changed, or removed. */
const withSerial = (rec: typeof records, tag: string, serial: string): typeof records => ({
  ...rec,
  purchase_orders: rec.purchase_orders.map((po) => ({ ...po, lines: po.lines.map((l) => (l.equipment_tag === tag ? { ...l, serial } : l)) })),
});

/** The check of a plate that reads K24-07731 against records that hold K24-O7731 (a letter O) for that unit. */
function oneCharacter(over: Partial<UnitCheck> = {}): UnitCheck {
  const place = placedAt('P-1', 3);
  const plate = readPlate(REPLY_CH02, REPLY_SIZE);
  const d = decideUnit({ place, plate, planned: undefined, records: withSerial(records, 'CH-02', 'K24-O7731'), equipment, spec });
  return checkOf(plate, place, undefined, { outcome: d.outcome, nearest: d.nearest, compared: d.compared, candidates: d.candidates, ...over });
}

describe('rows of the nearest lines', () => {
  it('the one-character case: the line, its text, where it differs, and the sentence under the row', () => {
    const c = oneCharacter();
    expect(c.outcome).toBe('on_no_order');
    const rows = nearestRows(c);
    expect(rows[0]).toMatchObject({ id: 'PO 1045 line 3', field: 'serial', text: 'K24-O7731', diffAt: 5 });
    expect(rows[0]?.why.en).toBe('Serial differs at the 5th character');
    expect(rows[0]?.why.hi).not.toBe(rows[0]?.why.en);
  });

  it('a check with no nearest line has no rows', () => {
    expect(nearestRows(oneCharacter({ nearest: [] }))).toEqual([]);
  });
});

describe('the retake link', () => {
  it('names the sheet the place names', () => {
    expect(retakePath(oneCharacter({ place: { ...placedAt('P-1', 3), sheet: 'F3' } }))).toBe('/units/plant-sample/F3');
  });

  it('names the sheet the caller named when the photo had none', () => {
    expect(retakePath(oneCharacter({ place: noSheet, anchorId: 'F3' }))).toBe('/units/plant-sample/F3');
  });

  it('is undefined when neither is known', () => {
    expect(retakePath(oneCharacter({ place: noSheet }))).toBeUndefined();
  });
});

describe('the plate half under a cannot place', () => {
  it('no sheet in the photo: the unit the plate named, its order line and its planned pad', () => {
    const half = plateHalf(checkOf(REPLY_CH02, noSheet));
    expect(half?.en).toBe('Plate: CH-02, matches PO 1045 line 3. CH-02 is planned for pad P-2, Level 4.');
    expect(half?.hi).toBe('प्लेट: CH-02, PO 1045 लाइन 3 से मेल खाती है। CH-02 का प्लान पैड P-2, लेवल 4 पर है।');
  });

  it('a plate that was hidden: its own outcome and reason', () => {
    const half = plateHalf(checkOf(REPLY_HIDDEN, noSheet));
    expect(half?.en).toBe('Cannot read the plate. Last characters hidden.');
    expect(half?.hi).toBe('प्लेट पढ़ी नहीं जा सकी। आख़िरी अक्षर ढके हैं।');
  });

  it('a device on no order: the sentence that no line has it', () => {
    expect(plateHalf(checkOf(REPLY_DEVICE, noSheet))).toEqual(UNIT_WORDS.noLine);
  });

  it('no plate part asked, or the plate still being read: nothing is said about the plate', () => {
    expect(plateHalf(checkOf({ status: 'not_asked' }, noSheet, undefined, { outcome: null }))).toBeUndefined();
    expect(plateHalf(checkOf({ status: 'reading' }, noSheet))).toBeUndefined();
  });

  it('a plate the model did not answer: Not assessed and its reason', () => {
    expect(plateHalf(checkOf({ status: 'not_assessed', reason: 'no_model' }, noSheet))?.en).toMatch(/^Not assessed\. /);
  });
});

describe('what a pad page lists', () => {
  const empty = checkOf({ status: 'not_asked' }, placedAt('P-3', 3), 'P-3', { outcome: null });

  it('the unit, its order, its delivery and its submittal, in that order', () => {
    const rows = unitSentences(empty).plannedList;
    expect(rows.map((r) => r.label.en)).toEqual(['Unit', 'Order', 'Delivery', 'Submittal']);
    expect(rows.map((r) => r.value.en)).toEqual(['G-01, generator', 'PO 1052 line 1', 'D-017, booked 16 Dec', 'approved, revision A']);
  });

  it('and the same in Hindi', () => {
    const rows = unitSentences(empty).plannedList;
    expect(rows.map((r) => r.value.hi)).toEqual(['G-01, जनरेटर', 'PO 1052 लाइन 1', 'D-017, 16 दिसंबर को बुक', 'मंज़ूर, रिविज़न A']);
  });
});

describe('the drop-off page', () => {
  const g01Notfree: Proposal = { kind: 'drop_off_not_free', delivery: 'D-013', pad: 'P-1', standingUnit: 'G-01', bookedUnit: 'CH-01', bookedDate: '2026-12-12' };
  const raised = checkOf(REPLY_G01, placedAt('P-1', 3), 'P-1', { id: 'u1', proposals: [g01Notfree] });

  it('the rows of the wide table', () => {
    const view = dropOffView(raised);
    if (view === undefined || view.state === 'unloaded') throw new Error('The view of the raised proposal was not drawn.');
    expect(view.state).toBe('waiting');
    const [delivery, unit] = view.rows;
    expect(delivery.head.en).toBe('Delivery D-013, CH-01');
    expect(delivery.cells.map((c) => c.en)).toEqual(['Pad P-1, booked 12 Dec']);
    expect(unit.head.en).toBe('Unit G-01');
    expect(unit.cells.map((c) => c.en)).toEqual(['Planned: pad P-3', 'Now on pad P-1']);
    expect(delivery.head.hi).toBe('डिलीवरी D-013, CH-01');
    expect(delivery.cells.map((c) => c.hi)).toEqual(['पैड P-1, 12 दिसंबर को बुक']);
    expect(unit.head.hi).toBe('यूनिट G-01');
    expect(unit.cells.map((c) => c.hi)).toEqual(['प्लान: पैड P-3', 'अभी पैड P-1 पर']);
  });

  it('a proposal that was decided is a decided one', () => {
    const decided = { ...raised, proposals: [{ ...g01Notfree, decision: { verdict: 'confirmed' as const, at: AT } }] };
    expect(dropOffView(decided)?.state).toBe('decided');
  });

  it('a check with no drop-off proposal has no drop-off page', () => {
    expect(dropOffView(checkOf(REPLY_CH01, placedAt('P-1', 3), 'P-1'))).toBeUndefined();
  });

  it('a repeated proposal shows the first', () => {
    const repeat = checkOf(REPLY_G01, placedAt('P-1', 3), 'P-1', { id: 'u2', proposals: [{ ...g01Notfree, sameAs: 'u1' }] });
    expect(dropOffView(repeat)).toEqual({ holder: 'u1', state: 'unloaded' });
    const view = dropOffView(repeat, raised);
    expect(view?.holder).toBe('u1');
    expect(view?.state).toBe('repeat');
  });

  it('a first check that is not the one the pointer names is a fault of the record', () => {
    const repeat = checkOf(REPLY_G01, placedAt('P-1', 3), 'P-1', { id: 'u2', proposals: [{ ...g01Notfree, sameAs: 'u9' }] });
    expect(() => dropOffView(repeat, raised)).toThrow(/points at check u9/);
  });

  it('withdrawn: its state, the time it was raised and the time of the photo that withdrew it', () => {
    const at = '2026-12-09T10:22:00.000Z';
    const gone = { ...raised, proposals: [{ ...g01Notfree, withdrawn: { at, by: 'u3' } }] };
    const later = checkOf(REPLY_G01, placedAt('P-3', 3), 'P-3', { id: 'u3', createdAt: at });
    const view = dropOffView(gone, undefined, later);
    if (view === undefined || view.state === 'unloaded') throw new Error('The view of the withdrawn proposal was not drawn.');
    expect(view.state).toBe('withdrawn');
    expect(view.raisedAt).toBe(AT);
    expect(view.withdrawnAt).toBe(at);
    expect(view.by).toBe('u3');
    expect(view.standsAt).toBe('P-3');
  });

  it('withdrawn: it is said that the unit now stands as planned only when the later check says so', () => {
    const at = '2026-12-09T10:22:00.000Z';
    const gone = { ...raised, proposals: [{ ...g01Notfree, withdrawn: { at, by: 'u3' } }] };
    const elsewhere = checkOf(REPLY_CH02, placedAt('P-1', 3), 'P-1', { id: 'u3', createdAt: at });
    expect(dropOffView(gone, undefined, elsewhere)).toMatchObject({ state: 'withdrawn', by: 'u3' });
    expect(dropOffView(gone, undefined, elsewhere)).not.toHaveProperty('standsAt');
    expect(() => dropOffView(gone, undefined, { ...elsewhere, id: 'u8' })).toThrow(/withdrawn by check u3/);
  });
});

describe('the quiet line of the room view', () => {
  it('the quiet line holds only what was measured', () => {
    const read = checkOf(REPLY_CH01, placedAt('P-1', 3), 'P-1', { durationMs: 4200 });
    expect(quietItems({ ...read, costInr: 0.06 })).toEqual(['gemini-3.5-flash', '4 s', '₹0.06']);
    expect(quietItems(read)).toEqual(['gemini-3.5-flash', '4 s']);
    const pad = checkOf({ status: 'not_asked' }, placedAt('P-3', 3), 'P-3', { outcome: null, model: '', durationMs: 900 });
    expect(quietItems(pad)).toEqual([]);
  });

  it('no model called: no items, so no "0 s" and no line', () => {
    const none = checkOf({ status: 'not_assessed', reason: 'no_model' }, noSheet, undefined, { model: 'gemini-3.5-flash', durationMs: 100 });
    expect(quietItems(none)).toEqual([]);
    const budget = checkOf({ status: 'not_assessed', reason: 'budget_reached' }, noSheet, undefined, { durationMs: 100 });
    expect(quietItems(budget)).toEqual([]);
    const timeout = checkOf({ status: 'not_assessed', reason: 'timeout' }, noSheet, undefined, { durationMs: 100 });
    expect(quietItems(timeout)).toEqual(['gemini-3.5-flash', '0 s']);
  });
});

describe('a message is offered only after a person confirmed, or for on no order', () => {
  const decide = (p: Proposal, verdict: 'confirmed' | 'dismissed'): Proposal => ({ ...p, decision: { verdict, at: AT } });
  const named = (proposals: Proposal[]) => checkOf(REPLY_CH02, placedAt('P-1', 3), 'P-1', { proposals });

  it('a named unit has no message until its proposal is confirmed', () => {
    expect(canSend(named([issue]), 'check')).toBe(false);
    expect(canSend(named([decide(issue, 'confirmed')]), 'check')).toBe(true);
  });

  it('a dismissed proposal offers no message, and a check with no proposal offers none', () => {
    expect(canSend(named([decide(issue, 'dismissed')]), 'check')).toBe(false);
    expect(canSend(named([]), 'check')).toBe(false);
  });

  it('the answer on no order is offered without a decision', () => {
    const c = checkOf(REPLY_DEVICE, placedAt('P-1', 3), 'P-1');
    expect(c.outcome).toBe('on_no_order');
    expect(canSend(c, 'check')).toBe(true);
  });

  it('a plate that cannot be read, a place that cannot be placed and a plate nobody assessed offer none', () => {
    expect(canSend(checkOf(REPLY_HIDDEN, placedAt('P-1', 3), 'P-1'), 'check')).toBe(false);
    expect(canSend(checkOf(REPLY_CH02, noSheet), 'check')).toBe(false);
    const notAssessed = checkOf(REPLY_CH02, placedAt('P-1', 3), 'P-1', { outcome: null, plate: { status: 'not_assessed', reason: 'no_model' } as UnitCheck['plate'] });
    expect(canSend(notAssessed, 'check')).toBe(false);
  });

  it('the drop-off proposal is offered only once approved, and not when withdrawn, dismissed or a pointer', () => {
    expect(canSend(named([notFree]), 'proposal')).toBe(false);
    expect(canSend(named([decide(notFree, 'confirmed')]), 'proposal')).toBe(true);
    expect(canSend(named([decide(notFree, 'dismissed')]), 'proposal')).toBe(false);
    expect(canSend(named([{ ...decide(notFree, 'confirmed'), withdrawn: { at: AT, by: 'u2' } }]), 'proposal')).toBe(false);
    expect(canSend(named([{ ...decide(notFree, 'confirmed'), sameAs: 'u0' }]), 'proposal')).toBe(false);
    expect(canSend(named([]), 'proposal')).toBe(false);
  });
});

describe('what is planned at the pad is headed, and the place is stated first', () => {
  const draw = (el: (props: { check: UnitCheck }) => unknown, check: UnitCheck, lang: UiLanguage = 'en') =>
    renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(el as never, { check }) }));
  const noOrder = checkOf(REPLY_DEVICE, placedAt('P-1', 3), 'P-1');
  const noModel = checkOf({ status: 'not_assessed', reason: 'no_model' }, placedAt('P-1', 3), 'P-1', { outcome: null, model: '' });

  it('on no order, "Planned here" stands before the unit tag; in Hindi too; the nearest row is in Hindi', () => {
    expect(noOrder.nearest.length).toBeGreaterThan(0);
    const en = draw(NoOrder, noOrder);
    expect(en).toContain('Planned here');
    expect(en.indexOf('Planned here')).toBeLessThan(en.indexOf('CH-01', en.indexOf('Planned here')));
    expect(en).toContain('PO 1045 line 2');
    const hi = draw(NoOrder, noOrder, 'hi');
    expect(hi).toContain('यहाँ का प्लान');
    expect(hi.indexOf('यहाँ का प्लान')).toBeLessThan(hi.indexOf('CH-01', hi.indexOf('यहाँ का प्लान')));
    expect(hi).toContain('PO 1045 लाइन 2');
    expect(hi).not.toContain('PO 1045 line 2');
  });

  it('a plate that could not be read and a plate nobody assessed: "Planned here" stands before the planned unit', () => {
    for (const el of [CannotRead, NotAssessed]) {
      const check = el === CannotRead ? checkOf(REPLY_HIDDEN, placedAt('P-1', 3), 'P-1') : noModel;
      const en = draw(el, check);
      expect(en).toContain('Planned here');
      expect(draw(el, check, 'hi')).toContain('यहाँ का प्लान');
    }
  });

  it('the room view of a plate nobody assessed holds the heading and the planned unit', () => {
    const en = draw(UnitRoom, noModel);
    expect(en).toContain('Planned here');
    expect(en.indexOf('Planned here')).toBeLessThan(en.indexOf('CH-01', en.indexOf('Planned here')));
    expect(draw(UnitRoom, noModel, 'hi')).toContain('यहाँ का प्लान');
  });

  it('the room view of a no-model check has no quiet line, so no "0 s"', () => {
    expect(draw(UnitRoom, noModel)).not.toContain('0 s');
    expect(draw(UnitRoom, noModel)).not.toContain('class="quiet');
    expect(draw(UnitRoom, checkOf(REPLY_CH01, placedAt('P-1', 3), 'P-1'))).toContain('class="quiet');
  });

  it('a no-model check between two pads: Cannot place with its reason, next step and retake, then the plate half', () => {
    const between: Place = { status: 'cannot_place', reason: 'between_two_pads', sheet: 'floor-3', level: 3, pads: ['P-1', 'P-3'], margin: { m: 0.12, onSheetMm: 2.4, pose: 0.08, angle: 0.06, focal: 0.05, elevationDeg: 35, focalSource: 'exif', cornerNoisePx: 0.5 } };
    const check = checkOf({ status: 'not_assessed', reason: 'no_model' }, between, undefined, { outcome: null, model: '', anchorId: 'F3' });
    expect(screenOf(check)).toBe('cannotPlace');
    const en = draw(CannotPlace, check);
    expect(en).toContain('Cannot place');
    expect(en).toContain('P-1');
    expect(en).toContain('P-3');
    expect(en).toContain('href="/units/plant-sample/F3"');
    expect(en).toContain('Not assessed. No AI model is connected.');
    expect(en.indexOf('Cannot place')).toBeLessThan(en.indexOf('Not assessed. No AI model is connected.'));
  });
});
