import type { Place, Placed } from '../../shared/place/place.js';
import { placeWords } from '../../shared/place/words.js';
import { FLOOR_SCALE } from '../../shared/place/sheet.js';
import { type Delivery, type OrderLine, type P6Activity, type Submittal, dayMonth, recordWords } from '../../shared/records.js';
import { levelName } from '../../shared/types.js';
import { CANNOT_READ, UNIT_BASIS, basisOf, sideAnswer, tableNotice, unitSentences } from '../../shared/unit/words.js';
import type { CannotReadReason, Proposal, UnitCheck, UnitRef } from '../../shared/unit/types.js';
import type { Links } from '../mcp/views.js';
import { projectSource } from '../mcp/views.js';
import type { Result, Source } from '../mcp/schemas.js';

/**
 * One stored unit check as an agent receives it: the JSON of `check_unit_here`, with every key
 * present and an unknown value `null`. The English sentences come from `unitSentences`, the one
 * function every screen and message takes its sentences from. Nothing here asks a model, and a
 * value the record does not hold is `null`, never worked out again or put in as a stand-in.
 */

export type UnitView = Result<'check_unit_here'>;

/** What a call that gave no answer says to do. */
const CALL_AGAIN = 'Call again.';

const address = (links: Links, path: string): string => (links.publicUrl ? `${links.publicUrl}${path}` : path);

const unitRef = (ref: UnitRef): UnitView['candidates'][number] => ({ tag: ref.tag, planned_pad: ref.plannedPad ?? null, planned_level: ref.plannedLevel ?? null });

/** Left, top, width, height in the pixels of the stored photo, from the box's fractions. */
function boxPx(box: [number, number, number, number] | undefined, width: number, height: number): [number, number, number, number] | null {
  if (box === undefined) return null;
  const [left, top, right, bottom] = box;
  return [Math.round(left * width), Math.round(top * height), Math.round((right - left) * width), Math.round((bottom - top) * height)];
}

function placeView(check: UnitCheck): UnitView['place'] {
  const place: Place = check.place;
  const words = placeWords(place);
  const placed = place.status === 'placed';
  return {
    status: place.status,
    pad: placed ? (place.pad?.id ?? null) : null,
    level: place.level ?? null,
    room: place.room ?? null,
    sheet: place.sheet ?? null,
    reason: placed ? null : place.reason,
    reason_text: placed ? null : (words.reason?.en ?? null),
    pads: placed ? [] : (place.pads ?? []),
    next_step: placed ? null : (words.nextStep?.en ?? null),
    margin_m: place.margin?.m ?? null,
    margin_on_sheet_mm: place.margin?.onSheetMm ?? null,
    basis: placed ? place.basis : null,
    basis_text: basisOf(check)?.en ?? null,
    model_calls: 0,
    carried_seconds: placed ? (place.carried?.ageSeconds ?? null) : null,
  };
}

function plateView(check: UnitCheck): UnitView['plate'] {
  const { plate } = check;
  const notAssessed = unitSentences(check).notAssessed;
  const read = plate.status === 'read';
  let nextStep: string | null = null;
  if (plate.status === 'cannot_read' && plate.reason !== undefined && plate.reason in CANNOT_READ) nextStep = CANNOT_READ[plate.reason as CannotReadReason].nextStep.en;
  // Calling again can help when a model failed to answer; it cannot when none is connected.
  if (plate.status === 'not_assessed' && plate.reason !== 'no_model') nextStep = CALL_AGAIN;
  return {
    status: plate.status,
    model_text: read ? (plate.model?.text ?? null) : null,
    serial_text: read ? (plate.serial?.text ?? null) : null,
    box_px: boxPx(plate.box, check.width, check.height),
    reason: plate.reason ?? null,
    reason_text: notAssessed?.why?.en ?? null,
    hidden: plate.hidden ?? null,
    next_step: nextStep,
    basis: plate.basis ?? null,
    basis_text: plate.basis === undefined ? null : UNIT_BASIS[plate.basis].en,
  };
}

function recordsView(check: UnitCheck): UnitView['records'] {
  const r = check.unitRecords;
  if (r === undefined) return null;
  return {
    order_line: r.orderLine ? recordWords.orderLine(r.orderLine).en : null,
    submittal: r.submittal ? recordWords.submittal(r.submittal).en : null,
    submittal_approved: check.submittalApproved ?? null,
    delivery: r.delivery ? recordWords.delivery(r.delivery).en : null,
    needed_by: r.activity ? recordWords.activity(r.activity).en : null,
  };
}

function plannedHere(check: UnitCheck): UnitView['planned_here'] {
  const at = check.planned;
  if (at?.unit === undefined) return null;
  const r = at.records;
  return {
    unit: at.unit.tag,
    order_line: r?.orderLine ? recordWords.orderLine(r.orderLine).en : null,
    delivery: r?.delivery ? recordWords.delivery(r.delivery).en : null,
    submittal: r?.submittal ? recordWords.submittal(r.submittal).en : null,
  };
}

/**
 * The proposals of a check as they stand now. One that only points at an earlier check's (`sameAs`) takes its
 * withdrawal and its decision from that check's proposal of the same kind and delivery, read just now; the stored
 * pointer is not changed. `read` is false for a pointer whose origin was not given or holds no such proposal: its
 * state is then not known.
 */
function standing(check: UnitCheck, origins: ReadonlyMap<string, UnitCheck> | undefined): { proposal: Proposal; read: boolean }[] {
  return check.proposals.map((p) => {
    if (p.sameAs === undefined) return { proposal: p, read: true };
    const held = origins?.get(p.sameAs)?.proposals.find((o) => o.kind === p.kind && o.delivery === p.delivery);
    if (held === undefined) return { proposal: p, read: false };
    const { decision: _decision, withdrawn: _withdrawn, ...rest } = p;
    return { proposal: { ...rest, ...(held.decision ? { decision: held.decision } : {}), ...(held.withdrawn ? { withdrawn: held.withdrawn } : {}) }, read: true };
  });
}

/** The ids of the checks the proposals of a check point at, once each. */
export function originIds(check: Pick<UnitCheck, 'proposals'>): string[] {
  return [...new Set(check.proposals.flatMap((p) => (p.sameAs === undefined ? [] : [p.sameAs])))];
}

/** The checks a check points at, read through `get`; one that is no longer stored is left out. */
export async function readOrigins(check: Pick<UnitCheck, 'proposals'>, get: (id: string) => Promise<UnitCheck | undefined>): Promise<Map<string, UnitCheck>> {
  const out = new Map<string, UnitCheck>();
  for (const id of originIds(check)) {
    const origin = await get(id);
    if (origin !== undefined) out.set(id, origin);
  }
  return out;
}

function proposalView(p: Proposal, read: boolean): UnitView['handoffs'][number]['proposal'] {
  return {
    kind: p.kind,
    delivery: p.delivery,
    issue: p.issue ?? null,
    pad: p.pad ?? null,
    standing_unit: p.standingUnit ?? null,
    booked_delivery: p.kind === 'drop_off_not_free' ? p.delivery : null,
    booked_unit: p.bookedUnit ?? null,
    booked_date: p.bookedDate === undefined ? null : dayMonth(p.bookedDate, 'en'),
    approved: read ? p.decision?.verdict === 'confirmed' : null,
    dismissed: read ? p.decision?.verdict === 'dismissed' : null,
    withdrawn: read ? p.withdrawn !== undefined : null,
    same_as_check: p.sameAs ?? null,
  };
}

/** The records an answer cites, as the buyer writes them: order lines, submittals, deliveries, activities. */
function citedRecords(check: UnitCheck): string[] {
  const lines = new Set<string>();
  const submittals = new Set<string>();
  const deliveries = new Set<string>();
  const activities = new Set<string>();
  const take = (r: { orderLine?: { purchaseOrder: string; row: OrderLine }; submittal?: Submittal; delivery?: Delivery; activity?: P6Activity } | undefined) => {
    if (r === undefined) return;
    if (r.orderLine) lines.add(recordWords.orderLine(r.orderLine).en);
    if (r.submittal) submittals.add(`submittal for ${r.submittal.equipment_tag}`);
    if (r.delivery) deliveries.add(r.delivery.id);
    if (r.activity) activities.add(recordWords.activity(r.activity).en);
  };
  for (const c of check.compared) lines.add(c.id);
  for (const n of check.nearest) lines.add(n.id);
  // What is planned at the pad is cited when it is all the answer holds; beside a unit's own records it is context, not a source.
  take(check.unitRecords ?? check.planned?.records);
  const sorted = (set: Set<string>) => [...set].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  return [...sorted(lines), ...sorted(submittals), ...sorted(deliveries), ...sorted(activities)];
}

function sourcesOf(check: UnitCheck, links: Links): Source[] {
  const out: Source[] = [
    {
      type: 'unit_photo',
      check_id: check.id,
      image: address(links, check.images.photo),
      plate_image: check.images.plate === undefined ? null : address(links, check.images.plate),
      sha256: check.hashes.photo,
      text: 'photo: the one photograph sent with this call',
    },
  ];
  const { place } = check;
  if (place.sheet !== undefined && place.level !== undefined) {
    const name = place.room ?? levelName(place.level);
    out.push({ type: 'floor_sheet', project_id: check.projectId, anchor_id: place.sheet, level: place.level, scale: `1:${FLOOR_SCALE}`, text: `sheet: ${name} floor sheet, 1:${FLOOR_SCALE}` });
  }
  const ids = citedRecords(check);
  if (ids.length > 0) {
    out.push({ type: 'buyer_records', sample: check.sample, origin: check.recordsFrom, ids, text: `${check.sample ? 'records, sample data' : 'records'}: ${ids.join(', ')}` });
  }
  out.push(projectSource(check.projectId, links));
  return out;
}

/**
 * The answer of one stored unit check, as `check_unit_here` returns it. `origins` holds the checks this one points
 * at, by id: a repeat's hand-off reports the state of the proposal it points at. A pointer whose check is not in the
 * map says null for approved, dismissed and withdrawn, and its text says only what the pointer itself holds.
 */
export function unitCheckView(check: UnitCheck, links: Links, origins?: ReadonlyMap<string, UnitCheck>): UnitView {
  const shown = standing(check, origins);
  const said = unitSentences({ ...check, proposals: shown.map((s) => s.proposal) });
  const side = sideAnswer(check);
  // The sentence after the outcome; for an answer with none, what the record says instead.
  // A place that cannot be stated is said first, whether or not a model answered about the plate.
  const placeWord = placeWords(check.place);
  const placeSaid = check.outcome === null && check.place.status === 'cannot_place' && placeWord.outcome !== undefined && placeWord.reason !== undefined ? `${placeWord.outcome.en}. ${placeWord.reason.en}` : undefined;
  const sentence = placeSaid ?? said.sentence?.en ?? side?.en ?? said.notAssessed?.why?.en ?? (check.outcome === null ? (said.placeLine?.en ?? null) : null);
  return {
    check_id: check.id,
    created_at: check.createdAt,
    outcome: check.outcome,
    outcome_text: said.outcome?.en ?? null,
    sentence,
    project: check.projectName,
    sample: check.sample,
    notice: check.sample ? tableNotice : null,
    place: placeView(check),
    plate: plateView(check),
    unit: check.unit === undefined ? null : unitRef(check.unit),
    candidates: check.candidates.map(unitRef),
    compared: check.compared.map((c) => ({
      record: c.record,
      id: c.id,
      unit: c.unit ?? null,
      field: c.field,
      record_text: c.recordText,
      plate_text: c.plateText,
      match: c.match,
      differs_at: c.differsAt ?? null,
    })),
    nearest: check.nearest.map((n, i) => ({
      id: n.id,
      unit: n.unit ?? null,
      field: n.field,
      record_text: n.recordText,
      plate_text: n.plateText,
      differs_at: n.differsAt,
      text: said.nearest[i]?.line.en ?? n.id,
    })),
    records: recordsView(check),
    planned_here: plannedHere(check),
    handoffs: shown.map(({ proposal, read }, i) => {
      const lines = said.proposals[i];
      return {
        to: 'a person' as const,
        text: [lines?.head === undefined ? undefined : `${lines.head.en}.`, ...(lines?.lines.map((l) => l.en) ?? [])].filter((t): t is string => t !== undefined).join(' '),
        proposal: proposalView(proposal, read),
      };
    }),
    withdrawn: check.withdrew.map((w, i) => ({ check_id: w.check, pad: w.pad, at: w.at, text: said.withdrew[i]?.en ?? '' })),
    model: check.model === '' ? null : check.model,
    model_calls: check.usage.calls,
    seconds: Math.round(check.durationMs / 100) / 10,
    cost_inr: check.costInr ?? null,
    sources: sourcesOf(check, links),
  };
}

/** The place line of a view and its margin: the words of `placeWords`, put in again from the view's own values. */
function placeLines(view: UnitView): { line?: string; margin?: string } {
  const { place } = view;
  if (place.status !== 'placed' || place.pad === null || place.level === null) return {};
  const placed: Placed = {
    status: 'placed',
    basis: place.basis ?? 'placed_by_geometry',
    sheet: place.sheet ?? '',
    level: place.level,
    pad: { id: place.pad, level: place.level },
    aimAt: 'unit',
    // Only `m` is read for the sentence; the other parts are shown nowhere.
    ...(place.margin_m !== null ? { margin: { m: place.margin_m, onSheetMm: place.margin_on_sheet_mm ?? 0, pose: 0, angle: 0, focal: 0, elevationDeg: 0, focalSource: 'default' as const, cornerNoisePx: 0 } } : {}),
  };
  const words = placeWords(placed);
  return { ...(words.line ? { line: words.line.en } : {}), ...(words.margin ? { margin: words.margin.en } : {}) };
}

/** The answer in one paragraph: the outcome, its sentence, the place with its margin, the next step, and each hand-off. */
export function unitSummary(view: UnitView): string {
  const parts: string[] = [];
  if (view.outcome === null && view.plate.status === 'not_assessed' && view.place.status === 'cannot_place' && view.place.reason_text !== null) {
    // The place first, with its pads, then the plate half.
    if (view.sentence !== null) parts.push(view.sentence);
    parts.push('Not assessed.');
    if (view.plate.reason_text !== null) parts.push(view.plate.reason_text);
  } else {
    const lead = view.outcome_text ?? (view.plate.status === 'not_assessed' ? 'Not assessed' : null);
    if (lead !== null) parts.push(`${lead}.`);
    if (view.sentence !== null) parts.push(view.sentence);
  }
  const { line, margin } = placeLines(view);
  // The sentence of some answers already says where the pad is.
  if (line !== undefined && !(view.sentence ?? '').includes(line)) parts.push(line);
  if (margin !== undefined) parts.push(`${margin}.`);
  const next = view.place.next_step ?? view.plate.next_step;
  if (next !== null) parts.push(next);
  for (const h of view.handoffs) parts.push(h.text);
  return parts.join(' ');
}
