// Test help only: nothing of the product imports this file. It holds the sample unit checks that the tests of the answer screens share.
import type { Place } from '../../../../../shared/place/place';
import { jobProject } from '../../../../../shared/place/job';
import { SAMPLE_JOB } from '../../../../../shared/place/sample';
import { plannedAtPad } from '../../../../../shared/records';
import { decideUnit } from '../../../../../shared/unit/compare';
import { readPlate } from '../../../../../shared/unit/plate';
import { type PlateReply, REPLY_CH01, REPLY_CH02, REPLY_DEVICE, REPLY_G01, REPLY_GLARE, REPLY_HIDDEN, REPLY_NO_PLATE, REPLY_SIZE } from '../../../../../shared/unit/replies';
import type { PlatePart, Proposal, UnitCheck } from '../../../../../shared/unit/types';

const { records, equipment, spec } = SAMPLE_JOB;

export const AT = '2026-12-09T09:00:00.000Z';

export const PLANT = jobProject(SAMPLE_JOB);

/** A place on a pad of sheet F3, with the spot at the pad's own centre (the equipment list's x and z), so the pad drawing has an aim. */
export function placedAt(padId: string, level = 3): Place {
  const pad = SAMPLE_JOB.equipment.pads.find((p) => p.id === padId);
  if (!pad) throw new Error(`The sample job has no pad ${padId}.`);
  return {
    status: 'placed',
    basis: 'placed_by_geometry',
    sheet: 'F3',
    level,
    room: 'Level 3 plant room',
    roomHi: 'लेवल 3 प्लांट रूम',
    aimAt: 'unit',
    pad: { id: padId, level },
    spot: { x: pad.x, z: pad.z },
  };
}

export const NO_SHEET: Place = { status: 'cannot_place', reason: 'no_sheet_in_view' };
export const BETWEEN: Place = { status: 'cannot_place', reason: 'between_two_pads', sheet: 'F3', level: 3, pads: ['P-1', 'P-3'] };

/** A stored check made the way the server makes it: the plate read, the one answer decided, the rest as the record holds it. */
export function checkOf(reply: PlateReply | PlatePart, place: Place, padId?: string, over: Partial<UnitCheck> = {}): UnitCheck {
  const plate = 'plate_found' in reply ? readPlate(reply, REPLY_SIZE) : reply;
  const planned = padId !== undefined ? plannedAtPad(equipment, records, padId) : undefined;
  const d = decideUnit({ place, plate, planned, records, equipment, spec });
  if (d.outcome !== null && d.compared.length > 0) plate.basis = 'text_matched_exactly';
  return {
    id: 'u1',
    createdAt: AT,
    projectId: 'plant-sample',
    projectName: 'Plant building, sample job',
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
    images: { photo: '/api/unit-checks/u1/image/photo', ...(plate.box ? { plate: '/api/unit-checks/u1/image/plate' } : {}) },
    ...(planned ? { planned } : {}),
    ...(d.why ? { why: d.why } : {}),
    ...(d.unit ? { unit: d.unit } : {}),
    ...(d.unitRecords ? { unitRecords: d.unitRecords } : {}),
    ...(d.submittalApproved !== undefined ? { submittalApproved: d.submittalApproved } : {}),
    ...over,
  };
}

const confirmedDropOff: Proposal = { kind: 'drop_off_confirmed', delivery: 'D-013' };
const wrongLocation: Proposal = { kind: 'delivery_issue', delivery: 'D-014', issue: 'wrong_location' };
const notFree: Proposal = { kind: 'drop_off_not_free', delivery: 'D-013', pad: 'P-1', standingUnit: 'G-01', bookedUnit: 'CH-01', bookedDate: '2026-12-12' };

export const SAMPLE = {
  right: checkOf(REPLY_CH01, placedAt('P-1'), 'P-1', { proposals: [confirmedDropOff] }),
  elsewhere: checkOf(REPLY_CH02, placedAt('P-1'), 'P-1', { proposals: [wrongLocation] }),
  noOrder: checkOf(REPLY_DEVICE, placedAt('P-1'), 'P-1'),
  hidden: checkOf(REPLY_HIDDEN, placedAt('P-1'), 'P-1'),
  glare: checkOf(REPLY_GLARE, placedAt('P-1'), 'P-1'),
  noPlate: checkOf(REPLY_NO_PLATE, placedAt('P-1'), 'P-1'),
  noSheet: checkOf(REPLY_CH01, NO_SHEET, undefined, { anchorId: 'F3' }),
  between: checkOf({ status: 'not_assessed', reason: 'no_model' }, BETWEEN, undefined, { outcome: null, model: '', anchorId: 'F3' }),
  noModel: checkOf({ status: 'not_assessed', reason: 'no_model' }, placedAt('P-1'), 'P-1', { outcome: null, model: '' }),
  pad: checkOf({ status: 'not_asked' }, placedAt('P-3'), 'P-3', { outcome: null, aimAt: 'pad' }),
  reading: { ...checkOf(REPLY_CH01, placedAt('P-1'), 'P-1'), plate: { status: 'reading' }, outcome: null } as UnitCheck,
  dropOff: checkOf(REPLY_G01, placedAt('P-1'), 'P-1', { proposals: [notFree] }),
};

/** A copy of the check whose first proposal carries the person's decision. */
export function decided(check: UnitCheck, verdict: 'confirmed' | 'dismissed', at = AT): UnitCheck {
  return { ...check, proposals: check.proposals.map((p, i) => (i === 0 ? { ...p, decision: { verdict, at } } : p)) };
}
