import { describe, expect, it } from 'vitest';
import type { Place } from '../place/place.js';
import { SAMPLE_JOB } from '../place/sample.js';
import type { BuyerRecords } from '../records.js';
import { plannedAtPad } from '../records.js';
import { decideUnit } from './compare.js';
import { readPlate } from './plate.js';
import { type EarlierCheck, type ProposalCheck, openProposals, proposalsFor, withdrawals } from './proposals.js';
import { type PlateReply, REPLY_CH01, REPLY_CH02, REPLY_DEVICE, REPLY_G01, REPLY_HIDDEN, REPLY_SIZE } from './replies.js';
import type { Proposal, UnitCheck } from './types.js';

const { records, equipment, spec } = SAMPLE_JOB;

const placedAt = (padId: string, level: number): Place => ({ status: 'placed', basis: 'placed_by_geometry', sheet: 'F3', level, aimAt: 'unit', pad: { id: padId, level } });
const inTheRoom: Place = { status: 'placed', basis: 'placed_by_geometry', sheet: 'F3', level: 3, aimAt: 'unit' };
const cannotPlace: Place = { status: 'cannot_place', reason: 'no_sheet_in_view' };

let clock = 0;
const time = () => new Date(Date.UTC(2026, 11, 9, 10, 0, clock++)).toISOString();

/** A check as startUnitCheck would finish it: the answer is what decideUnit says on the sample job. */
function checkOf(reply: PlateReply | undefined, place: Place, over: { id: string; aimAt?: 'unit' | 'pad'; records?: BuyerRecords; padId?: string }): ProposalCheck & Pick<UnitCheck, 'proposals'> {
  const rec = over.records ?? records;
  const plate = reply ? readPlate(reply, REPLY_SIZE) : { status: 'not_asked' as const };
  const planned = over.padId !== undefined ? plannedAtPad(equipment, rec, over.padId) : undefined;
  const decided = decideUnit({ place, plate, planned, records: rec, equipment, spec });
  const check: ProposalCheck & Pick<UnitCheck, 'proposals'> = {
    id: over.id,
    projectId: 'plant-sample',
    createdAt: time(),
    aimAt: over.aimAt ?? 'unit',
    outcome: decided.outcome,
    place,
    proposals: [],
  };
  if (decided.unit) check.unit = decided.unit;
  if (decided.unitRecords) check.unitRecords = decided.unitRecords;
  return check;
}

/** The check with its proposals worked out against the earlier ones. */
function finished(check: ProposalCheck & Pick<UnitCheck, 'proposals'>, earlier: EarlierCheck[] = []) {
  return { ...check, proposals: proposalsFor(check, records, equipment, earlier) };
}

const notFree = (c: Pick<UnitCheck, 'proposals'>): Proposal | undefined => c.proposals.find((p) => p.kind === 'drop_off_not_free');

describe('proposalsFor', () => {
  it('plain success: one proposal, drop-off confirmed on D-013', () => {
    const c = finished(checkOf(REPLY_CH01, placedAt('P-1', 3), { id: 'a' }));
    expect(c.proposals).toEqual([{ kind: 'drop_off_confirmed', delivery: 'D-013' }]);
  });

  it('headline raises two: the delivery issue, then drop-off not free', () => {
    const c = finished(checkOf(REPLY_CH02, placedAt('P-1', 3), { id: 'a' }));
    expect(c.proposals).toEqual([
      { kind: 'delivery_issue', delivery: 'D-014', issue: 'wrong_location' },
      { kind: 'drop_off_not_free', delivery: 'D-013', pad: 'P-1', standingUnit: 'CH-02', bookedUnit: 'CH-01', bookedDate: '2026-12-12' },
    ]);
  });

  it("the story's drop-off case: G-01 on P-1", () => {
    const c = finished(checkOf(REPLY_G01, placedAt('P-1', 3), { id: 'a' }));
    expect(c.proposals).toEqual([
      { kind: 'delivery_issue', delivery: 'D-017', issue: 'wrong_location' },
      { kind: 'drop_off_not_free', delivery: 'D-013', pad: 'P-1', standingUnit: 'G-01', bookedUnit: 'CH-01', bookedDate: '2026-12-12' },
    ]);
  });

  it('the right unit on its own pad raises none, and no proposal is approved', () => {
    const c = finished(checkOf(REPLY_CH01, placedAt('P-1', 3), { id: 'a' }));
    expect(notFree(c)).toBeUndefined();
    const g = finished(checkOf(REPLY_G01, placedAt('P-3', 3), { id: 'b' }));
    expect(g.proposals).toEqual([{ kind: 'drop_off_confirmed', delivery: 'D-017' }]);
    for (const p of [...c.proposals, ...g.proposals]) expect(p.decision).toBeUndefined();
  });

  it('nothing is raised on a pad whose delivery names a free-text location, or on a pad nobody booked', () => {
    const free: BuyerRecords = { ...records, deliveries: records.deliveries.map((d) => (d.id === 'D-013' ? { ...d, dropoff_location: 'Level 3, near the lift' } : d)) };
    const check = checkOf(REPLY_G01, placedAt('P-1', 3), { id: 'a' });
    expect(proposalsFor(check, free, equipment, []).map((p) => p.kind)).toEqual(['delivery_issue']);
    // P-6 has no delivery booked for it, and the level of the booking must match too.
    expect(notFree(finished(checkOf(REPLY_G01, placedAt('P-6', 3), { id: 'b' })))).toBeUndefined();
    expect(notFree(finished(checkOf(REPLY_G01, placedAt('P-1', 4), { id: 'c' })))).toBeUndefined();
  });

  it('a booking whose order line names no tag leaves the booked unit unknown', () => {
    const untagged: BuyerRecords = {
      ...records,
      purchase_orders: records.purchase_orders.map((po) => ({ ...po, lines: po.lines.map((l) => (po.number === 'PO 1045' && l.line === 2 ? { ...l, equipment_tag: undefined } : l)) })),
    };
    const check = checkOf(REPLY_G01, placedAt('P-1', 3), { id: 'a' });
    const p = proposalsFor(check, untagged, equipment, []).find((x) => x.kind === 'drop_off_not_free');
    expect(p).toEqual({ kind: 'drop_off_not_free', delivery: 'D-013', pad: 'P-1', standingUnit: 'G-01', bookedDate: '2026-12-12' });
  });

  it('raised once, and again after the first was dismissed', () => {
    const first = finished(checkOf(REPLY_G01, placedAt('P-1', 3), { id: 'first' }));
    const second = finished(checkOf(REPLY_G01, placedAt('P-1', 3), { id: 'second' }), [first]);
    expect(notFree(second)).toMatchObject({ delivery: 'D-013', sameAs: 'first' });
    expect(notFree(second)?.decision).toBeUndefined();
    expect(openProposals(second).map((p) => p.kind)).toEqual(['delivery_issue']);

    // A pointer is never pointed at: the third points at the first.
    const third = finished(checkOf(REPLY_G01, placedAt('P-1', 3), { id: 'third' }), [second, first]);
    expect(notFree(third)?.sameAs).toBe('first');

    const dismissed: typeof first = { ...first, proposals: first.proposals.map((p) => (p.kind === 'drop_off_not_free' ? { ...p, decision: { verdict: 'dismissed', at: time() } } : p)) };
    const again = finished(checkOf(REPLY_G01, placedAt('P-1', 3), { id: 'again' }), [dismissed]);
    expect(notFree(again)?.sameAs).toBeUndefined();

    // A confirmed one is still open: the new one only points at it.
    const confirmed: typeof first = { ...first, proposals: first.proposals.map((p) => (p.kind === 'drop_off_not_free' ? { ...p, decision: { verdict: 'confirmed', at: time() } } : p)) };
    expect(notFree(finished(checkOf(REPLY_G01, placedAt('P-1', 3), { id: 'c' }), [confirmed]))?.sameAs).toBe('first');

    // A withdrawn one is not open; another unit on the pad is another proposal.
    const withdrawn: typeof first = { ...first, proposals: first.proposals.map((p) => (p.kind === 'drop_off_not_free' ? { ...p, withdrawn: { at: time(), by: 'x' } } : p)) };
    expect(notFree(finished(checkOf(REPLY_G01, placedAt('P-1', 3), { id: 'w' }), [withdrawn]))?.sameAs).toBeUndefined();
    expect(notFree(finished(checkOf(REPLY_CH02, placedAt('P-1', 3), { id: 'o' }), [first]))?.sameAs).toBeUndefined();
  });

  it('nothing without an identified unit', () => {
    expect(finished(checkOf(REPLY_DEVICE, placedAt('P-1', 3), { id: 'a' })).proposals).toEqual([]);
    expect(finished(checkOf(REPLY_HIDDEN, placedAt('P-1', 3), { id: 'b' })).proposals).toEqual([]);
    const none = finished(checkOf(undefined, placedAt('P-1', 3), { id: 'c', aimAt: 'pad', padId: 'P-1' }));
    expect(none.outcome).toBeNull();
    expect(none.proposals).toEqual([]);
  });

  it('a unit that cannot be placed raises no drop-off', () => {
    const c = finished(checkOf(REPLY_G01, cannotPlace, { id: 'a' }));
    expect(c.outcome).toBe('cannot_place');
    expect(c.proposals).toEqual([]);
  });
});

describe('withdrawals', () => {
  const g01OnP1 = () => finished(checkOf(REPLY_G01, placedAt('P-1', 3), { id: 'first' }));

  it('the unit seen on another pad withdraws it, at that check’s time', () => {
    const first = g01OnP1();
    const later = checkOf(REPLY_G01, placedAt('P-3', 3), { id: 'later' });
    expect(withdrawals(later, [first])).toEqual([{ check: 'first', pad: 'P-1', at: later.createdAt }]);
    // In the room on no pad is elsewhere too.
    expect(withdrawals(checkOf(REPLY_G01, inTheRoom, { id: 'room' }), [first])).toHaveLength(1);
  });

  it('another unit seen on that pad withdraws nothing: the pad is taken, the proposal stays open', () => {
    const first = g01OnP1();
    const later = checkOf(REPLY_CH01, placedAt('P-1', 3), { id: 'later' });
    expect(withdrawals(later, [first])).toEqual([]);
    expect(openProposals(first).some((p) => p.kind === 'drop_off_not_free')).toBe(true);
  });

  it('a check that cannot place, cannot read or only asked about a pad withdraws nothing', () => {
    const first = g01OnP1();
    expect(withdrawals(checkOf(REPLY_G01, cannotPlace, { id: 'a' }), [first])).toEqual([]);
    expect(withdrawals(checkOf(REPLY_HIDDEN, placedAt('P-3', 3), { id: 'b' }), [first])).toEqual([]);
    expect(withdrawals(checkOf(undefined, placedAt('P-1', 3), { id: 'c', aimAt: 'pad', padId: 'P-1' }), [first])).toEqual([]);
  });

  it('the same unit seen again on the same pad withdraws nothing, and neither does another pad’s unit', () => {
    const first = g01OnP1();
    expect(withdrawals(checkOf(REPLY_G01, placedAt('P-1', 3), { id: 'again' }), [first])).toEqual([]);
    expect(withdrawals(checkOf(REPLY_CH01, placedAt('P-3', 3), { id: 'other' }), [first])).toEqual([]);
  });

  it('only an open proposal is withdrawn: not a withdrawn one, not a pointer, not another project’s', () => {
    const first = g01OnP1();
    const pointer = finished(checkOf(REPLY_G01, placedAt('P-1', 3), { id: 'pointer' }), [first]);
    const later = checkOf(REPLY_G01, placedAt('P-3', 3), { id: 'later' });
    expect(withdrawals(later, [pointer, first]).map((w) => w.check)).toEqual(['first']);
    const done: typeof first = { ...first, proposals: first.proposals.map((p) => (p.kind === 'drop_off_not_free' ? { ...p, withdrawn: { at: time(), by: 'x' } } : p)) };
    expect(withdrawals(later, [done])).toEqual([]);
    expect(withdrawals(later, [{ ...first, projectId: 'another' }])).toEqual([]);
  });
});

describe('openProposals', () => {
  it('leaves out the withdrawn and the pointers', () => {
    const open: Proposal = { kind: 'delivery_issue', delivery: 'D-014', issue: 'wrong_location' };
    const proposals: Proposal[] = [open, { kind: 'drop_off_not_free', delivery: 'D-013', sameAs: 'x' }, { kind: 'drop_off_not_free', delivery: 'D-013', withdrawn: { at: 't', by: 'y' } }];
    expect(openProposals({ proposals })).toEqual([open]);
  });
});
