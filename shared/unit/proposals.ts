import type { Equipment } from '../equipment.js';
import type { BuyerRecords, Delivery } from '../records.js';
import type { Proposal, UnitCheck } from './types.js';

/*
 * The proposals a unit check gives rise to. Each is a draft: nothing here marks one approved or
 * sends it anywhere; `decision` is set only by a person's request. This file reads no picture and
 * writes no sentence. It does not change a record of the buyer.
 */

/** What a check must hold for its proposals to be worked out. */
export type ProposalCheck = Pick<UnitCheck, 'id' | 'projectId' | 'createdAt' | 'aimAt' | 'outcome' | 'place' | 'unit' | 'unitRecords'>;

/** What an earlier check must hold for its proposals to be looked at. */
export type EarlierCheck = Pick<UnitCheck, 'id' | 'projectId' | 'createdAt' | 'proposals'>;

export interface Withdrawal {
  check: string;
  pad: string;
  at: string;
}

const NOT_FREE: Proposal['kind'] = 'drop_off_not_free';

/** Earlier checks of the same project, other than this one and not later than it. */
function before(check: Pick<UnitCheck, 'id' | 'projectId' | 'createdAt'>, earlier: readonly EarlierCheck[]): EarlierCheck[] {
  return earlier.filter((e) => e.projectId === check.projectId && e.id !== check.id && e.createdAt < check.createdAt);
}

/** The delivery the unit stands on a pad of, when that pad is booked for another unit's delivery. */
function bookedFor(check: ProposalCheck, records: BuyerRecords): { delivery: Delivery; booked: string | undefined } | undefined {
  const { place, unit } = check;
  if (place.status !== 'placed' || place.pad === undefined || unit === undefined) return undefined;
  const pad = place.pad;
  for (const delivery of records.deliveries) {
    const at = delivery.dropoff_location;
    // Free text names no pad: it is not used.
    if (at === undefined || typeof at === 'string') continue;
    if (at.pad !== pad.id || at.level !== pad.level) continue;
    // The unit's own delivery to its own pad is no conflict.
    if (check.unitRecords?.delivery?.id === delivery.id) continue;
    const row = records.purchase_orders.find((po) => po.number === delivery.purchase_order)?.lines.find((l) => l.line === delivery.line);
    const booked = row?.equipment_tag;
    if (booked === unit.tag) continue;
    return { delivery, booked };
  }
  return undefined;
}

/**
 * The proposals of one check, in this order: the delivery issue or the confirmed drop-off the
 * answer gives rise to, then "drop-off not free" when the unit stands on a pad booked for another
 * delivery. The last is raised once: while an earlier check of the project holds the same one,
 * neither withdrawn nor dismissed, the new one only points at it (`sameAs`).
 */
export function proposalsFor(check: ProposalCheck, records: BuyerRecords, _equipment: Equipment, earlier: readonly EarlierCheck[]): Proposal[] {
  const out: Proposal[] = [];
  const delivery = check.unitRecords?.delivery;
  if (check.outcome === 'right_unit_right_place' && delivery) out.push({ kind: 'drop_off_confirmed', delivery: delivery.id });
  if (check.outcome === 'right_model_planned_elsewhere' && delivery) out.push({ kind: 'delivery_issue', delivery: delivery.id, issue: 'wrong_location' });

  const booking = bookedFor(check, records);
  const pad = check.place.status === 'placed' ? check.place.pad : undefined;
  if (booking && pad && check.unit) {
    const proposal: Proposal = {
      kind: NOT_FREE,
      delivery: booking.delivery.id,
      pad: pad.id,
      standingUnit: check.unit.tag,
      ...(booking.booked !== undefined ? { bookedUnit: booking.booked } : {}),
      bookedDate: booking.delivery.date,
    };
    // The latest earlier check that holds the same one, open: not withdrawn, not dismissed, and not itself a pointer.
    const first = before(check, earlier)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .find((e) =>
        e.proposals.some(
          (p) =>
            p.kind === NOT_FREE &&
            p.sameAs === undefined &&
            p.withdrawn === undefined &&
            p.decision?.verdict !== 'dismissed' &&
            p.pad === proposal.pad &&
            p.standingUnit === proposal.standingUnit &&
            p.delivery === proposal.delivery,
        ),
      );
    if (first) proposal.sameAs = first.id;
    out.push(proposal);
  }
  return out;
}

/**
 * The earlier "drop-off not free" proposals this check withdraws: the unit it names is seen placed
 * anywhere but that pad (another pad, or in the room on no pad), or another unit is seen on that
 * pad. A check that cannot place, cannot read, or only asked about a pad withdraws nothing, and
 * time passing withdraws nothing.
 */
export function withdrawals(check: ProposalCheck, earlier: readonly EarlierCheck[]): Withdrawal[] {
  const { place, unit } = check;
  if (check.aimAt === 'pad' || place.status !== 'placed' || unit === undefined) return [];
  const seenAt = place.pad?.id;
  const out: Withdrawal[] = [];
  for (const e of before(check, earlier)) {
    const open = e.proposals.find((p) => p.kind === NOT_FREE && p.sameAs === undefined && p.withdrawn === undefined);
    if (open?.pad === undefined) continue;
    const elsewhere = unit.tag === open.standingUnit && seenAt !== open.pad;
    const another = seenAt === open.pad && unit.tag !== open.standingUnit;
    if (elsewhere || another) out.push({ check: e.id, pad: open.pad, at: check.createdAt });
  }
  return out;
}

/** The proposals that are neither withdrawn nor a pointer at an earlier check's. */
export function openProposals(check: Pick<UnitCheck, 'proposals'>): Proposal[] {
  return check.proposals.filter((p) => p.withdrawn === undefined && p.sameAs === undefined);
}
