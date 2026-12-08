import { describe, expect, it } from 'vitest';
import type { Place } from '../../../../shared/place/place';
import { SAMPLE_JOB } from '../../../../shared/place/sample';
import { plannedAtPad } from '../../../../shared/records';
import { decideUnit } from '../../../../shared/unit/compare';
import { readPlate } from '../../../../shared/unit/plate';
import { type PlateReply, REPLY_CH01, REPLY_CH02, REPLY_DEVICE, REPLY_G01, REPLY_HIDDEN, REPLY_SIZE } from '../../../../shared/unit/replies';
import type { PlatePart, Proposal, UnitCheck } from '../../../../shared/unit/types';
import { UNIT_WORDS } from '../../../../shared/unit/words';
import { WORDS } from '../../../../shared/words';
import { answerProposal, decidedWord, dropOff, isOpen, screenOf } from './state';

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
