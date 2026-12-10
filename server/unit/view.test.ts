import { beforeAll, describe, expect, it } from 'vitest';
import { PLANT_PROJECT_ID } from '../../shared/place/sample.js';
import { REPLY_CH01, REPLY_CH02, REPLY_DEVICE, REPLY_G01, REPLY_HIDDEN, REPLY_LETTER_O } from '../../shared/unit/replies.js';
import type { UnitCheck } from '../../shared/unit/types.js';
import { tableNotice } from '../../shared/unit/words.js';
import { OUTPUTS } from '../mcp/schemas.js';
import { ScriptedProvider, testConfig } from '../testing.js';
import { MemoryStore } from '../store.js';
import { ModelCallError, type Provider } from '../ai/provider.js';
import { type UnitDeps, decideProposal, startUnitCheck } from './check.js';
import { type TablePhoto, type TablePhotoName, noModel, plateProvider, tablePhoto } from './testing.js';
import { type UnitView, unitCheckView, unitSummary } from './view.js';

const SESSION = 's-view';
const config = testConfig();
const LINKS = { publicUrl: undefined };

const photos = {} as Record<TablePhotoName, TablePhoto>;
beforeAll(async () => {
  for (const name of ['ch02-on-p1', 'ch01-on-p1', 'g01-on-p1', 'g01-on-p3', 'across-p1-p3', 'no-sheet', 'empty-p3'] as const) photos[name] = await tablePhoto(name);
}, 300_000);

/** A clock that moves on a second every time it is read, so the checks of one session have an order. */
function ticking() {
  let n = 0;
  return () => new Date(Date.UTC(2026, 11, 9, 10, 0, n++));
}

interface Made {
  check: UnitCheck;
  store: MemoryStore;
}

async function make(name: TablePhotoName, provider: Provider, more: { store?: MemoryStore; now?: () => Date; aimAt?: 'unit' | 'pad'; records?: unknown } = {}): Promise<Made> {
  const store = more.store ?? new MemoryStore();
  const deps: UnitDeps = { store, provider, config, ...(more.now ? { now: more.now } : {}) };
  const started = await startUnitCheck(deps, {
    session: SESSION,
    projectId: PLANT_PROJECT_ID,
    photo: photos[name].jpeg,
    aim: photos[name].aim,
    ...(more.aimAt ? { aimAt: more.aimAt } : {}),
  });
  if (!started.ok) throw new Error(`refused: ${started.reason}`);
  return { check: await started.done, store };
}

const parses = (view: UnitView) => OUTPUTS.check_unit_here.result.parse(view);

describe('the view of a unit check', () => {
  it('the headline case is the answer of agent-surface.md', async () => {
    const { check } = await make('ch02-on-p1', plateProvider(REPLY_CH02));
    const view = unitCheckView(check, LINKS);
    parses(view);

    expect(view).toMatchObject({
      check_id: check.id,
      outcome: 'right_model_planned_elsewhere',
      outcome_text: 'Right model, planned elsewhere',
      sentence: 'You are at pad P-1, Level 3. CH-02 is planned for pad P-2, Level 4.',
      project: 'Plant building, sample job',
      sample: true,
      notice: tableNotice,
      place: { status: 'placed', pad: 'P-1', level: 3, room: 'Level 3 plant room', reason: null, next_step: null, basis: 'placed_by_geometry', model_calls: 0, carried_seconds: null },
      plate: { status: 'read', model_text: 'WC-350-A', serial_text: 'K24-07731', basis: 'text_matched_exactly', reason: null, hidden: null, next_step: null },
      unit: { tag: 'CH-02', planned_pad: 'P-2', planned_level: 4 },
      records: { order_line: 'PO 1045 line 3', submittal: 'approved, revision B', delivery: 'D-014, booked 14 Dec', needed_by: 'Set chillers, Level 4, 14 Dec' },
      model_calls: 1,
    });
    expect(view.compared).toEqual([
      { record: 'order_line', id: 'PO 1045 line 3', unit: 'CH-02', field: 'model', record_text: 'WC-350-A', plate_text: 'WC-350-A', match: true, differs_at: null },
      { record: 'order_line', id: 'PO 1045 line 3', unit: 'CH-02', field: 'serial', record_text: 'K24-07731', plate_text: 'K24-07731', match: true, differs_at: null },
      { record: 'order_line', id: 'PO 1045 line 2', unit: 'CH-01', field: 'serial', record_text: 'K24-07729', plate_text: 'K24-07731', match: false, differs_at: 8 },
    ]);
    expect(view.handoffs[0]).toEqual({
      to: 'a person',
      text: 'Proposed for Amber: delivery issue on D-014, wrong location. Waiting for a person.',
      proposal: {
        kind: 'delivery_issue',
        delivery: 'D-014',
        issue: 'wrong_location',
        pad: null,
        standing_unit: null,
        booked_delivery: null,
        booked_unit: null,
        booked_date: null,
        approved: false,
        dismissed: false,
        withdrawn: false,
        same_as_check: null,
      },
    });

    // The values the record holds itself, nothing else.
    expect(view.place.margin_m).toBe(check.place.status === 'placed' ? (check.place.margin?.m ?? null) : null);
    expect(view.place.margin_on_sheet_mm).toBe(check.place.status === 'placed' ? (check.place.margin?.onSheetMm ?? null) : null);
    const box = check.plate.box;
    expect(box).toBeDefined();
    expect(view.plate.box_px).toEqual([Math.round(box![0] * check.width), Math.round(box![1] * check.height), Math.round((box![2] - box![0]) * check.width), Math.round((box![3] - box![1]) * check.height)]);
    expect(view.seconds).toBe(Math.round(check.durationMs / 100) / 10);
    expect(view.cost_inr).toBeNull();
    expect(view.model).toBe('scripted');

    expect(view.planned_here).toMatchObject({ unit: 'CH-01', order_line: 'PO 1045 line 2' });
    expect(view.sources.map((s) => s.type)).toEqual(['unit_photo', 'floor_sheet', 'buyer_records', 'project_record']);
    expect(view.sources[0]).toMatchObject({ type: 'unit_photo', check_id: check.id, image: `/api/unit-checks/${check.id}/image/photo`, plate_image: `/api/unit-checks/${check.id}/image/plate`, sha256: check.hashes.photo, text: 'photo: the one photograph sent with this call' });
    expect(view.sources[1]).toMatchObject({ type: 'floor_sheet', project_id: PLANT_PROJECT_ID, level: 3, scale: '1:50', text: 'sheet: Level 3 plant room floor sheet, 1:50' });
    expect(view.sources[2]).toMatchObject({ type: 'buyer_records', sample: true, origin: 'sample_job' });
    expect((view.sources[2] as { text: string }).text).toMatch(/^records, sample data: PO 1045 line 2, PO 1045 line 3, submittal for CH-02, .*D-014.*Set chillers, Level 4, 14 Dec$/);
  });

  it('the public address goes in front of the pictures', async () => {
    const { check } = await make('ch02-on-p1', plateProvider(REPLY_CH02));
    const view = unitCheckView(check, { publicUrl: 'https://setout.example' });
    expect(view.sources[0]).toMatchObject({ image: `https://setout.example/api/unit-checks/${check.id}/image/photo`, plate_image: `https://setout.example/api/unit-checks/${check.id}/image/plate` });
    expect(view.sources.at(-1)).toMatchObject({ type: 'project_record', record: `https://setout.example/api/projects/${PLANT_PROJECT_ID}` });
  });

  it('a unit that is not where it is booked is a hand-off to a person, in the three sentences of agent-surface.md', async () => {
    const store = new MemoryStore();
    const now = ticking();
    const first = (await make('g01-on-p1', plateProvider(REPLY_G01), { store, now })).check;
    const view = unitCheckView(first, LINKS);
    parses(view);
    expect(view.handoffs.map((h) => h.proposal.kind)).toEqual(['delivery_issue', 'drop_off_not_free']);
    const drop = view.handoffs[1];
    expect(drop?.text).toBe(
      'Drop-off not free. G-01 stands on pad P-1. Pad P-1 is booked for delivery D-013 (CH-01) on 12 Dec. Proposed for Amber: move delivery D-013 or clear pad P-1. Waiting for a person.',
    );
    expect(drop?.proposal).toEqual({
      kind: 'drop_off_not_free',
      delivery: 'D-013',
      issue: null,
      pad: 'P-1',
      standing_unit: 'G-01',
      booked_delivery: 'D-013',
      booked_unit: 'CH-01',
      booked_date: '12 Dec',
      approved: false,
      dismissed: false,
      withdrawn: false,
      same_as_check: null,
    });
    expect(view.withdrawn).toEqual([]);

    // The unit is moved and the pad photographed again: the later photo says what it withdrew.
    const later = (await make('g01-on-p3', plateProvider(REPLY_G01), { store, now })).check;
    const laterView = unitCheckView(later, LINKS);
    parses(laterView);
    expect(laterView.withdrawn).toHaveLength(1);
    expect(laterView.withdrawn[0]).toMatchObject({ check_id: first.id, pad: 'P-1', at: later.createdAt });
    expect(laterView.withdrawn[0]?.text).toMatch(/^Withdrawn \d{1,2}:\d{2} [ap]m: pad P-1 is free again\.$/);

    // The earlier answer now reads its proposal as withdrawn, with the same words.
    const stored = await store.getUnitCheck(SESSION, first.id);
    const firstAgain = unitCheckView(stored as UnitCheck, LINKS);
    parses(firstAgain);
    const withdrawn = firstAgain.handoffs.find((h) => h.proposal.kind === 'drop_off_not_free');
    expect(withdrawn?.proposal).toMatchObject({ withdrawn: true, approved: false });
    expect(withdrawn?.text).toMatch(/^Withdrawn \d{1,2}:\d{2} [ap]m: pad P-1 is free again\./);
  });

  it('a repeat check’s hand-off follows the check it points at', async () => {
    const store = new MemoryStore();
    const now = ticking();
    const first = (await make('g01-on-p1', plateProvider(REPLY_G01), { store, now })).check;
    const repeat = (await make('g01-on-p1', plateProvider(REPLY_G01), { store, now })).check;
    const pointer = repeat.proposals.find((p) => p.kind === 'drop_off_not_free');
    expect(pointer).toMatchObject({ sameAs: first.id });
    const dropOff = (view: UnitView) => view.handoffs.find((h) => h.proposal.kind === 'drop_off_not_free');
    const origins = async () => new Map([[first.id, (await store.getUnitCheck(SESSION, first.id)) as UnitCheck]]);

    // The origin was read and is still waiting.
    const waiting = unitCheckView(repeat, LINKS, await origins());
    parses(waiting);
    expect(dropOff(waiting)?.proposal).toMatchObject({ same_as_check: first.id, approved: false, dismissed: false, withdrawn: false });
    expect(dropOff(waiting)?.text).toMatch(/Waiting for a person\.$/);

    // The origin was not given: nothing is said about its state.
    const unread = unitCheckView(repeat, LINKS);
    parses(unread);
    expect(dropOff(unread)?.proposal).toMatchObject({ same_as_check: first.id, approved: null, dismissed: null, withdrawn: null });
    expect(dropOff(unread)?.text).toBe(dropOff(waiting)?.text);
    // A check that points at nothing is not affected by the map.
    expect(unitCheckView(first, LINKS, new Map()).handoffs.every((h) => h.proposal.approved === false && h.proposal.withdrawn === false)).toBe(true);

    // The origin is approved: the repeat says so, and the stored repeat was not rewritten.
    await decideProposal({ store, now }, SESSION, first.id, 'drop_off_not_free', 'confirmed');
    const approved = unitCheckView(repeat, LINKS, await origins());
    parses(approved);
    expect(dropOff(approved)?.proposal).toMatchObject({ approved: true, dismissed: false, withdrawn: false });
    expect((await store.getUnitCheck(SESSION, repeat.id))?.proposals.find((p) => p.kind === 'drop_off_not_free')?.decision).toBeUndefined();

    // The origin is dismissed.
    await decideProposal({ store, now }, SESSION, first.id, 'drop_off_not_free', 'dismissed');
    const dismissed = unitCheckView(repeat, LINKS, await origins());
    expect(dropOff(dismissed)?.proposal).toMatchObject({ approved: false, dismissed: true, withdrawn: false });

    // The unit is moved and the pad photographed again: the origin is withdrawn, and the repeat says it with the same words.
    await decideProposal({ store, now }, SESSION, first.id, 'drop_off_not_free', 'undo');
    await make('g01-on-p3', plateProvider(REPLY_G01), { store, now });
    const withdrawn = unitCheckView(repeat, LINKS, await origins());
    parses(withdrawn);
    expect(dropOff(withdrawn)?.proposal).toMatchObject({ same_as_check: first.id, withdrawn: true, approved: false, dismissed: false });
    expect(dropOff(withdrawn)?.text).toMatch(/^Withdrawn \d{1,2}:\d{2} [ap]m: pad P-1 is free again\. The proposal of \d{1,2}:\d{2} [ap]m was not sent\.$/);
    expect(unitSummary(withdrawn)).toContain(dropOff(withdrawn)?.text);
  });

  it('refusals', async () => {
    const hidden = unitCheckView((await make('ch02-on-p1', plateProvider(REPLY_HIDDEN))).check, LINKS);
    parses(hidden);
    expect(hidden.outcome).toBe('cannot_read_plate');
    expect(hidden.outcome_text).toBe('Cannot read the plate');
    expect(hidden.plate).toMatchObject({ status: 'cannot_read', reason: 'characters_hidden', hidden: 'last', next_step: 'Move what covers the plate. Take the photo again.', model_text: null, serial_text: null, basis: null, basis_text: null });
    expect(hidden.place).toMatchObject({ status: 'placed', pad: 'P-1' });
    expect(hidden.planned_here).toMatchObject({ unit: 'CH-01', order_line: 'PO 1045 line 2', delivery: 'D-013, booked 12 Dec', submittal: 'approved, revision B' });
    expect(hidden.compared).toEqual([]);

    const noSheet = unitCheckView((await make('no-sheet', plateProvider(REPLY_CH02))).check, LINKS);
    parses(noSheet);
    expect(noSheet.outcome).toBe('cannot_place');
    expect(noSheet.outcome_text).toBe('Cannot place');
    expect(noSheet.place).toMatchObject({ status: 'cannot_place', reason: 'no_sheet_in_view', next_step: 'Bring the printed floor sheet into the photo. Take the photo again.', pad: null, basis: null, model_calls: 0 });
    expect(noSheet.plate).toMatchObject({ status: 'read', model_text: 'WC-350-A', serial_text: 'K24-07731' });
    expect(noSheet.unit).toMatchObject({ tag: 'CH-02' });
    // No sheet was found, so none is cited.
    expect(noSheet.sources.map((s) => s.type)).toEqual(['unit_photo', 'buyer_records', 'project_record']);
    expect(noSheet.handoffs).toEqual([]);
  });

  it('a place between two pads is said first, with its pads, when no model answered about the plate', async () => {
    const made = (await make('across-p1-p3', noModel)).check;
    // The place a check between two pads holds (the photo of the table gives the edge of one pad).
    const between: UnitCheck = { ...made, place: { status: 'cannot_place', reason: 'between_two_pads', sheet: 'F3', level: 3, pads: ['P-1', 'P-3'] } };
    const view = unitCheckView(between, LINKS);
    parses(view);
    expect(view.outcome).toBeNull();
    expect(view.plate).toMatchObject({ status: 'not_assessed', reason: 'no_model', reason_text: 'No AI model is connected.' });
    expect(view.place).toMatchObject({ status: 'cannot_place', reason: 'between_two_pads', reason_text: 'The aim point is within the margin of pads P-1 and P-3.', pads: ['P-1', 'P-3'], pad: null });
    // A pose exists behind this reason, so the basis sentence stays.
    expect(view.place.basis_text).toBe('No model call. Place from the sheet’s code.');
    expect(view.sentence).toBe('Cannot place. The aim point is within the margin of pads P-1 and P-3.');
    const text = unitSummary(view);
    expect(text).toMatch(/^Cannot place\. The aim point is within the margin of pads P-1 and P-3\. Not assessed\. No AI model is connected\. Step to the side/);
    expect(text.indexOf('P-3')).toBeLessThan(text.indexOf('Not assessed'));
  });

  it('no sheet, a covered code or a code too small gives no place basis', async () => {
    const noSheet = unitCheckView((await make('no-sheet', plateProvider(REPLY_CH02))).check, LINKS);
    parses(noSheet);
    expect(noSheet.place).toMatchObject({ reason: 'no_sheet_in_view', reason_text: 'No floor sheet is in this photo.', pads: [], basis_text: null });
    const none = unitCheckView((await make('no-sheet', noModel)).check, LINKS);
    expect(none.place.basis_text).toBeNull();
    expect(none.sentence).toBe('Cannot place. No floor sheet is in this photo.');
    expect(unitSummary(none)).toMatch(/^Cannot place\. No floor sheet is in this photo\. Not assessed\. No AI model is connected\. Bring the printed floor sheet/);
  });

  it('on no order lists the nearest lines with their words', async () => {
    const view = unitCheckView((await make('ch02-on-p1', plateProvider(REPLY_LETTER_O))).check, LINKS);
    parses(view);
    expect(view.outcome).toBe('on_no_order');
    expect(view.sentence).toBe('No order line has this model or serial.');
    expect(view.nearest.length).toBeGreaterThan(0);
    expect(view.nearest[0]?.text).toMatch(/^PO 1045 line \d: serial differs at the 5th character$/);
    expect(view.nearest[0]?.differs_at).toBe(5);
    expect(view.records).toBeNull();
    const device = unitCheckView((await make('ch02-on-p1', plateProvider(REPLY_DEVICE))).check, LINKS);
    parses(device);
    expect(device.outcome).toBe('on_no_order');
  });

  it('a plate that was not assessed says why, and the place is still stated', async () => {
    const timeout = new ModelCallError('timeout', 'The model did not answer in time.', { seconds: 25 });
    const late = unitCheckView((await make('ch02-on-p1', new ScriptedProvider({ look: () => timeout, read: () => timeout }))).check, LINKS);
    parses(late);
    expect(late.outcome).toBeNull();
    expect(late.outcome_text).toBe('Not assessed');
    expect(late.sentence).toBe('The model did not answer in time.');
    expect(late.plate).toMatchObject({ status: 'not_assessed', reason: 'timeout', next_step: 'Call again.', model_text: null });
    expect(late.place).toMatchObject({ status: 'placed', pad: 'P-1' });
    expect(late.planned_here).toMatchObject({ unit: 'CH-01' });

    const none = unitCheckView((await make('ch02-on-p1', noModel)).check, LINKS);
    parses(none);
    expect(none.plate).toMatchObject({ status: 'not_assessed', reason: 'no_model', next_step: null });
    expect(none.sentence).toBe('No AI model is connected.');
    expect(none.model_calls).toBe(0);
    expect(none.cost_inr).toBeNull();
  });

  it('a pad asked about is not a plate that failed', async () => {
    const view = unitCheckView((await make('empty-p3', plateProvider(REPLY_CH02), { aimAt: 'pad' })).check, LINKS);
    parses(view);
    expect(view.outcome).toBeNull();
    expect(view.outcome_text).toBeNull();
    expect(view.plate).toMatchObject({ status: 'not_asked', reason: null, next_step: null, box_px: null });
    expect(view.place).toMatchObject({ status: 'placed', pad: 'P-3' });
    expect(view.planned_here).toMatchObject({ unit: 'G-01', order_line: 'PO 1052 line 1', delivery: 'D-017, booked 16 Dec' });
    expect(view.model_calls).toBe(0);
    expect(view.sources[0]).toMatchObject({ plate_image: null });
  });

  it('a plain success confirms the drop-off', async () => {
    const view = unitCheckView((await make('ch01-on-p1', plateProvider(REPLY_CH01))).check, LINKS);
    parses(view);
    expect(view.outcome).toBe('right_unit_right_place');
    expect(view.sentence).toBe('CH-01 on pad P-1, Level 3, as planned.');
    expect(view.handoffs.map((h) => h.proposal.kind)).toEqual(['drop_off_confirmed']);
    expect(view.handoffs[0]?.text).toBe('Delivery D-013: drop-off location confirmed. Waiting for a person.');
    expect(view.records?.submittal_approved).toBe(true);
  });

  it('a cost the provider reported is the cost; none is none', async () => {
    const priced: Provider = {
      mode: 'live',
      model: 'priced',
      async look() {
        throw new Error('no look');
      },
      async text() {
        throw new Error('no text');
      },
      async read() {
        return { raw: REPLY_CH02, usage: { calls: 1, inputTokens: 2000, outputTokens: 400, costUsd: 0.05 }, model: 'priced' };
      },
    };
    const { check } = await make('ch02-on-p1', priced);
    const view = unitCheckView(check, LINKS);
    parses(view);
    expect(view.cost_inr).toBe(check.costInr);
    expect(view.cost_inr).not.toBeNull();
    expect(view.model).toBe('priced');
  });

  it('every view parses, and an approved proposal is one a person approved', async () => {
    const cases: [TablePhotoName, Provider][] = [
      ['ch02-on-p1', plateProvider(REPLY_CH02)],
      ['ch01-on-p1', plateProvider(REPLY_CH01)],
      ['g01-on-p1', plateProvider(REPLY_G01)],
      ['ch02-on-p1', plateProvider(REPLY_HIDDEN)],
      ['no-sheet', plateProvider(REPLY_CH02)],
      ['ch02-on-p1', noModel],
    ];
    for (const [name, provider] of cases) {
      const { check } = await make(name, provider);
      const view = unitCheckView(check, LINKS);
      expect(() => parses(view), name).not.toThrow();
      expect(view.handoffs.every((h) => !h.proposal.approved)).toBe(true);
      // A record that was approved by a person reads as approved, and only then.
      const decided = unitCheckView({ ...check, proposals: check.proposals.map((p) => ({ ...p, decision: { verdict: 'confirmed' as const, at: check.createdAt } })) }, LINKS);
      expect(decided.handoffs.every((h) => h.proposal.approved)).toBe(true);
    }
  });

  it('a record that is still being read has an answer too', async () => {
    const { check } = await make('ch02-on-p1', plateProvider(REPLY_CH02));
    const view = unitCheckView({ ...check, plate: { status: 'reading' }, outcome: null, compared: [], nearest: [], proposals: [] }, LINKS);
    parses(view);
    expect(view.plate).toMatchObject({ status: 'reading', reason: null, next_step: null });
    expect(view.outcome).toBeNull();
  });
});

describe('the summary', () => {
  it('is one paragraph: outcome, sentence, place, and each hand-off', async () => {
    const { check } = await make('ch02-on-p1', plateProvider(REPLY_CH02));
    const view = unitCheckView(check, LINKS);
    const text = unitSummary(view);
    expect(text).toContain('Right model, planned elsewhere. You are at pad P-1, Level 3. CH-02 is planned for pad P-2, Level 4.');
    expect(text).toContain('Margin from this photo:');
    expect(text).toContain('Proposed for Amber: delivery issue on D-014, wrong location. Waiting for a person.');
    expect(text).not.toContain('\n');
    // The place is said once.
    expect(text.split('You are at pad P-1, Level 3.').length).toBe(2);
  });

  it('says Not assessed with its reason, and the pad where an answer has no outcome', async () => {
    const none = unitSummary(unitCheckView((await make('ch02-on-p1', noModel)).check, LINKS));
    expect(none).toMatch(/^Not assessed\. No AI model is connected\. You are at pad P-1, Level 3\./);
    const pad = unitSummary(unitCheckView((await make('empty-p3', plateProvider(REPLY_CH02), { aimAt: 'pad' })).check, LINKS));
    expect(pad).toMatch(/^Place: pad P-3, Level 3/);
  });

  it('gives the next step of a refusal', async () => {
    const hidden = unitSummary(unitCheckView((await make('ch02-on-p1', plateProvider(REPLY_HIDDEN))).check, LINKS));
    expect(hidden).toContain('Cannot read the plate. Last characters hidden. Nothing was matched.');
    expect(hidden).toContain('Move what covers the plate. Take the photo again.');
    const noSheet = unitSummary(unitCheckView((await make('no-sheet', plateProvider(REPLY_CH02))).check, LINKS));
    expect(noSheet).toContain('Cannot place. No floor sheet is in this photo.');
    expect(noSheet).toContain('Bring the printed floor sheet into the photo. Take the photo again.');
  });
});
