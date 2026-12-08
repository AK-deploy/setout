import type { Equipment, Unit } from '../equipment.js';
import { padById, roomAt } from '../equipment.js';
import type { FrameSpec } from '../frame.js';
import type { Place } from '../place/place.js';
import type { BuyerRecords, OrderLine, PlannedAtPad, UnitRecords } from '../records.js';
import { isApproved, orderLineId, recordsOfUnit } from '../records.js';
import type { Compared, NearLine, PlatePart, SideAnswer, UnitOutcome, UnitRef } from './types.js';

/**
 * The plate against the records, character for character, and the one answer. This file reads no
 * picture and writes no sentence: it takes a plate part (whose model and serial already stand in a
 * quoted line), a place and the buyer's records, and returns the first true answer of the closed
 * list with the rows that were compared. A model or a serial that differs by one character is no
 * match: nothing is lowercased, no space or hyphen is removed, O is not 0. Only the white space at
 * both ends of a text is ignored. A unit is named only when one order line matches on both.
 */

/** Same characters, white space at both ends ignored. */
export function sameText(a: string, b: string): boolean {
  return a.trim() === b.trim();
}

/** 1-based position of the first character at which the trimmed texts differ; undefined when they are the same text. */
export function firstDifference(a: string, b: string): number | undefined {
  const x = a.trim();
  const y = b.trim();
  if (x === y) return undefined;
  const shorter = Math.min(x.length, y.length);
  for (let i = 0; i < shorter; i++) {
    if (x[i] !== y[i]) return i + 1;
  }
  return shorter + 1;
}

/** The number of positions, up to the longer length, at which the trimmed texts differ. */
function count(a: string, b: string): number {
  const x = a.trim();
  const y = b.trim();
  let n = 0;
  for (let i = 0; i < Math.max(x.length, y.length); i++) if (x[i] !== y[i]) n++;
  return n;
}

export interface FlatLine {
  id: string;
  purchaseOrder: string;
  row: OrderLine;
}

/** Every line of every purchase order, in the order of the records. */
export function orderLines(records: BuyerRecords): FlatLine[] {
  const out: FlatLine[] = [];
  for (const po of records.purchase_orders) {
    for (const row of po.lines) out.push({ id: orderLineId(po.number, row.line), purchaseOrder: po.number, row });
  }
  return out;
}

export interface Decided {
  outcome: UnitOutcome | SideAnswer | null;
  why?: 'no_serial_on_record' | 'no_serial_on_plate';
  unit?: UnitRef;
  unitRecords?: UnitRecords;
  candidates: UnitRef[];
  compared: Compared[];
  nearest: NearLine[];
  submittalApproved?: boolean;
}

export interface DecideInput {
  place: Place;
  plate: PlatePart;
  /** What the records plan at the pad the person is aiming at, when one was stated. */
  planned?: PlannedAtPad;
  records: BuyerRecords;
  equipment: Equipment;
  /** The building's bays, for the room a planned pad stands in. Without it no room is named. */
  spec?: Pick<FrameSpec, 'baysX' | 'baysZ'>;
}

const start = (): Decided => ({ outcome: null, candidates: [], compared: [], nearest: [] });

function unitRef(equipment: Equipment, tag: string, spec: DecideInput['spec']): UnitRef {
  const unit: Unit | undefined = equipment.units.find((u) => u.tag === tag);
  const pad = unit?.pad !== undefined ? padById(equipment, unit.pad) : undefined;
  const ref: UnitRef = { tag };
  if (!unit) return ref;
  if (unit.what !== undefined) ref.what = unit.what;
  if (unit.whatHi !== undefined) ref.whatHi = unit.whatHi;
  if (pad) {
    ref.plannedPad = pad.id;
    ref.plannedLevel = pad.level;
    if (spec) {
      const room = roomAt(spec as FrameSpec, equipment, pad.level, pad.x, pad.z);
      if (room) {
        ref.plannedRoom = room.name;
        if (room.nameHi !== undefined) ref.plannedRoomHi = room.nameHi;
      }
    }
  }
  return ref;
}

/** The unit of an order line, as a candidate: only lines that name a tag can name a unit. */
function candidatesOf(lines: FlatLine[], equipment: Equipment, spec: DecideInput['spec']): UnitRef[] {
  const out: UnitRef[] = [];
  for (const l of lines) {
    const tag = l.row.equipment_tag;
    if (tag !== undefined) out.push(unitRef(equipment, tag, spec));
  }
  return out;
}

function nearestLines(lines: FlatLine[], model: string, serial: string | undefined): NearLine[] {
  const ranked = lines
    .filter((l) => l.row.model !== undefined)
    .map((l, order) => ({ l, order, distance: count(l.row.model as string, model) + count(l.row.serial ?? '', serial ?? '') }))
    .sort((a, b) => a.distance - b.distance || a.order - b.order)
    .slice(0, 2);
  const out: NearLine[] = [];
  for (const { l } of ranked) {
    const recordModel = l.row.model as string;
    const modelAt = firstDifference(recordModel, model);
    const recordSerial = l.row.serial ?? '';
    const serialAt = firstDifference(recordSerial, serial ?? '');
    const near: NearLine | undefined =
      modelAt !== undefined
        ? { id: l.id, field: 'model', recordText: recordModel, plateText: model, differsAt: modelAt }
        : serialAt !== undefined
          ? { id: l.id, field: 'serial', recordText: recordSerial, plateText: serial ?? '', differsAt: serialAt }
          : undefined;
    if (near === undefined) continue;
    if (l.row.equipment_tag !== undefined) near.unit = l.row.equipment_tag;
    out.push(near);
  }
  return out;
}

function asCompared(n: NearLine): Compared {
  const row: Compared = { record: 'order_line', id: n.id, field: n.field, recordText: n.recordText, plateText: n.plateText, match: false, differsAt: n.differsAt };
  if (n.unit !== undefined) row.unit = n.unit;
  return row;
}

/** The first true answer of the closed list, with the rows that were compared. Never throws. */
export function decideUnit(input: DecideInput): Decided {
  const { place, plate, planned, records, equipment, spec } = input;
  const out = start();

  if (plate.status === 'cannot_read') return { ...out, outcome: 'cannot_read_plate' };
  if (plate.status !== 'read' || plate.model === undefined) return out;

  const model = plate.model.text;
  const serial = plate.serial?.text;
  const lines = orderLines(records);

  const both = lines.filter(
    (l) => l.row.model !== undefined && l.row.serial !== undefined && serial !== undefined && sameText(l.row.model, model) && sameText(l.row.serial, serial),
  );
  const x = both[0];

  if (x !== undefined && serial !== undefined) {
    const tag = x.row.equipment_tag;
    const base = (field: 'model' | 'serial'): Compared => {
      const row: Compared = {
        record: 'order_line',
        id: x.id,
        field,
        recordText: (field === 'model' ? x.row.model : x.row.serial) as string,
        plateText: field === 'model' ? model : serial,
        match: true,
      };
      if (tag !== undefined) row.unit = tag;
      return row;
    };
    out.compared.push(base('model'), base('serial'));

    const planUnit = tag !== undefined ? equipment.units.find((u) => u.tag === tag) : undefined;
    const pad = planUnit?.pad !== undefined ? padById(equipment, planUnit.pad) : undefined;

    if (tag === undefined || planUnit === undefined || pad === undefined) {
      out.outcome = 'no_planned_pad';
      if (tag !== undefined) out.unit = { tag };
    } else {
      out.unit = unitRef(equipment, tag, spec);
      out.unitRecords = recordsOfUnit(records, tag);
      if (out.unitRecords.submittal) out.submittalApproved = isApproved(out.unitRecords.submittal);
      if (place.status === 'cannot_place') out.outcome = 'cannot_place';
      else if (place.pad !== undefined && place.pad.id === pad.id && place.pad.level === pad.level) out.outcome = 'right_unit_right_place';
      else out.outcome = 'right_model_planned_elsewhere';
    }

    // The unit the records plan at the pad the person aimed at, when it is another one.
    const there = planned?.records?.orderLine;
    if (there !== undefined && there.id !== x.id) {
      const unit = planned?.records?.tag;
      const add = (field: 'model' | 'serial', recordText: string, plateText: string) => {
        const at = firstDifference(recordText, plateText);
        const row: Compared = { record: 'order_line', id: there.id, field, recordText, plateText, match: at === undefined };
        if (unit !== undefined) row.unit = unit;
        if (at !== undefined) row.differsAt = at;
        out.compared.push(row);
      };
      if (there.row.model !== undefined && !sameText(there.row.model, model)) add('model', there.row.model, model);
      if (there.row.serial !== undefined) add('serial', there.row.serial, serial);
    }
    return out;
  }

  const sameModel = lines.filter((l) => l.row.model !== undefined && sameText(l.row.model, model));
  if (serial === undefined && sameModel.length > 0) {
    return { ...out, outcome: 'model_only', why: 'no_serial_on_plate', candidates: candidatesOf(sameModel, equipment, spec) };
  }
  const withoutSerial = sameModel.filter((l) => l.row.serial === undefined);
  if (withoutSerial.length > 0) {
    return { ...out, outcome: 'model_only', why: 'no_serial_on_record', candidates: candidatesOf(withoutSerial, equipment, spec) };
  }

  const nearest = nearestLines(lines, model, serial);
  return { ...out, outcome: 'on_no_order', nearest, compared: nearest.map(asCompared) };
}
