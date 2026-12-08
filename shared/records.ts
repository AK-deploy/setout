import { z } from 'zod';
import type { Equipment, Pad, Unit } from './equipment.js';
import { padById, unitOnPad } from './equipment.js';

/*
 * The buyer's records as one JSON object, in the buyer's own field names: order lines, submittals,
 * deliveries and P6 activities. This module reads no file and calls no service; it is used in the
 * browser too. It changes no character of what it is given: a model or a serial is compared
 * exactly by the unit workstream, and never normalised here.
 */

const text = z.string().min(1).max(120);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const day = z.string().regex(DAY, 'Write the day as YYYY-MM-DD.');

export const OrderLineSchema = z.strictObject({
  line: z.number().int().min(1),
  item: text.optional(),
  equipment_tag: text.optional(),
  model: text.optional(),
  serial: text.optional(),
});

export const PurchaseOrderSchema = z.strictObject({
  /** The buyer's own id, 'PO 1045'. */
  number: z.string().min(1).max(40),
  lines: z.array(OrderLineSchema).max(200),
});

export const SubmittalSchema = z.strictObject({
  number: text.optional(),
  title: text.optional(),
  equipment_tag: text,
  /** The buyer's word, for example 'approved'. */
  approval_status: text,
  revision: text.optional(),
  required_on_job: day.optional(),
});

export const DropoffPlaceSchema = z.strictObject({
  pad: text,
  level: z.number().int().min(0),
  room: text.optional(),
});

export const DeliverySchema = z.strictObject({
  id: text,
  purchase_order: text,
  line: z.number().int().min(1),
  /** The booked day. */
  date: day,
  status: text.optional(),
  dropoff_location: z.union([text, DropoffPlaceSchema]).optional(),
  site_readiness: text.optional(),
});

export const P6ActivitySchema = z.strictObject({
  id: text.optional(),
  name: text,
  date: day,
  equipment_tags: z.array(text),
});

export const BuyerRecordsSchema = z.strictObject({
  sample: z.boolean().optional(),
  purchase_orders: z.array(PurchaseOrderSchema).max(500),
  submittals: z.array(SubmittalSchema).max(2000),
  deliveries: z.array(DeliverySchema).max(2000),
  p6_activities: z.array(P6ActivitySchema).max(2000),
});

export type OrderLine = z.infer<typeof OrderLineSchema>;
export type PurchaseOrder = z.infer<typeof PurchaseOrderSchema>;
export type Submittal = z.infer<typeof SubmittalSchema>;
export type DropoffPlace = z.infer<typeof DropoffPlaceSchema>;
export type Delivery = z.infer<typeof DeliverySchema>;
export type P6Activity = z.infer<typeof P6ActivitySchema>;
export type BuyerRecords = z.infer<typeof BuyerRecordsSchema>;

/** The buyer's own labels. They stay in Latin, in both languages. */
export const RECORD_LABELS = {
  purchase_order: 'PO',
  order_line: 'Order line',
  submittal: 'Submittal',
  required_on_job: 'Required on Job (ROJ)',
  delivery: 'Delivery',
  dropoff_location: 'Dropoff Location',
  site_readiness: 'Site Readiness',
  p6_activity: 'P6 activity',
} as const;

export type Lang = 'en' | 'hi';

/** 'PO 1045 line 3'. */
export function orderLineId(purchaseOrder: string, line: number): string {
  return `${purchaseOrder} line ${line}`;
}

/** 'PO 1045 लाइन 3'. */
export function orderLineIdHi(purchaseOrder: string, line: number): string {
  return `${purchaseOrder} लाइन ${line}`;
}

/** Year, month and day of a 'YYYY-MM-DD' that is a real calendar day, or undefined. */
function realDay(iso: string): { y: number; m: number; d: number } | undefined {
  if (!DAY.test(iso)) return undefined;
  const y = Number(iso.slice(0, 4));
  const m = Number(iso.slice(5, 7));
  const d = Number(iso.slice(8, 10));
  const at = new Date(Date.UTC(y, m - 1, d));
  // Date.UTC maps years 0 to 99 to 1900 to 1999 and rolls 30 February over into March.
  at.setUTCFullYear(y);
  if (at.getUTCFullYear() !== y || at.getUTCMonth() !== m - 1 || at.getUTCDate() !== d) return undefined;
  return { y, m, d };
}

const DAY_EN = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const DAY_HI = new Intl.DateTimeFormat('hi-IN-u-nu-latn', { day: 'numeric', month: 'long', timeZone: 'UTC' });

/** '14 Dec' and '14 दिसंबर': Latin digits in both. Throws for a string that is not a real day. */
export function dayMonth(iso: string, lang: Lang): string {
  const p = realDay(iso);
  if (!p) throw new RangeError(`"${iso}" is not a day written YYYY-MM-DD.`);
  const at = new Date(Date.UTC(p.y, p.m - 1, p.d));
  at.setUTCFullYear(p.y);
  return (lang === 'hi' ? DAY_HI : DAY_EN).format(at);
}

export interface RecordProblem {
  path: string;
  code: 'shape' | 'duplicate_id' | 'bad_date';
  message: string;
}

export type RecordsResult = { ok: true; records: BuyerRecords } | { ok: false; problems: RecordProblem[] };

const dotted = (path: ReadonlyArray<PropertyKey>) => path.map((p) => String(p)).join('.');

function shapeProblems(error: z.ZodError): RecordProblem[] {
  const out: RecordProblem[] = [];
  for (const issue of error.issues) {
    if (issue.code === 'unrecognized_keys') {
      for (const key of issue.keys) {
        out.push({ path: dotted([...issue.path, key]), code: 'shape', message: `Unrecognized key: "${key}"` });
      }
      continue;
    }
    out.push({ path: dotted(issue.path), code: 'shape', message: issue.message });
  }
  return out;
}

/** Every duplicate and every bad date of a well-shaped object, in the order of the records. */
function consistencyProblems(r: BuyerRecords): RecordProblem[] {
  const out: RecordProblem[] = [];

  const poAt = new Map<string, number>();
  r.purchase_orders.forEach((po, i) => {
    if (poAt.has(po.number)) {
      out.push({ path: `purchase_orders.${i}.number`, code: 'duplicate_id', message: `Purchase order ${po.number} is in the records twice.` });
    } else poAt.set(po.number, i);
  });

  const lineByTag = new Map<string, string>();
  const lineBySerial = new Map<string, string>();
  r.purchase_orders.forEach((po, i) => {
    const seen = new Set<number>();
    po.lines.forEach((row, j) => {
      const id = orderLineId(po.number, row.line);
      const path = `purchase_orders.${i}.lines.${j}`;
      if (seen.has(row.line)) {
        out.push({ path: `${path}.line`, code: 'duplicate_id', message: `Line ${row.line} is in ${po.number} twice.` });
      } else seen.add(row.line);
      if (row.equipment_tag !== undefined) {
        const first = lineByTag.get(row.equipment_tag);
        if (first !== undefined) {
          out.push({
            path: `${path}.equipment_tag`,
            code: 'duplicate_id',
            message: `Two order lines name ${row.equipment_tag}: ${first} and ${id}.`,
          });
        } else lineByTag.set(row.equipment_tag, id);
      }
      if (row.model !== undefined && row.serial !== undefined) {
        // Exact: the key keeps every character of both. A serial names one unit.
        const key = JSON.stringify([row.model, row.serial]);
        const first = lineBySerial.get(key);
        if (first !== undefined) {
          out.push({
            path: `${path}.serial`,
            code: 'duplicate_id',
            message: `Two order lines carry model ${row.model} and serial ${row.serial}: ${first} and ${id}.`,
          });
        } else lineBySerial.set(key, id);
      }
    });
  });

  const deliveryAt = new Set<string>();
  r.deliveries.forEach((d, i) => {
    if (deliveryAt.has(d.id)) {
      out.push({ path: `deliveries.${i}.id`, code: 'duplicate_id', message: `Delivery ${d.id} is in the records twice.` });
    } else deliveryAt.add(d.id);
    if (!realDay(d.date)) {
      out.push({ path: `deliveries.${i}.date`, code: 'bad_date', message: `${d.date} is not a day on the calendar.` });
    }
  });

  const activityAt = new Set<string>();
  r.p6_activities.forEach((a, i) => {
    if (a.id !== undefined) {
      if (activityAt.has(a.id)) {
        out.push({ path: `p6_activities.${i}.id`, code: 'duplicate_id', message: `P6 activity ${a.id} is in the records twice.` });
      } else activityAt.add(a.id);
    }
    if (!realDay(a.date)) {
      out.push({ path: `p6_activities.${i}.date`, code: 'bad_date', message: `${a.date} is not a day on the calendar.` });
    }
  });

  const submittalName = (s: Submittal, i: number) => (s.number !== undefined ? `submittal ${s.number}` : `submittal ${i + 1} of the list`);
  const submittalByTag = new Map<string, string>();
  r.submittals.forEach((s, i) => {
    const first = submittalByTag.get(s.equipment_tag);
    if (first !== undefined) {
      out.push({
        path: `submittals.${i}.equipment_tag`,
        code: 'duplicate_id',
        message: `Two submittals name ${s.equipment_tag}: ${first} and ${submittalName(s, i)}.`,
      });
    } else submittalByTag.set(s.equipment_tag, submittalName(s, i));
    if (s.required_on_job !== undefined && !realDay(s.required_on_job)) {
      out.push({ path: `submittals.${i}.required_on_job`, code: 'bad_date', message: `${s.required_on_job} is not a day on the calendar.` });
    }
  });

  return out;
}

/** Checks the shape, then the consistency of the records. Never throws; every problem is returned. */
export function validateRecords(input: unknown): RecordsResult {
  const parsed = BuyerRecordsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, problems: shapeProblems(parsed.error) };
  const problems = consistencyProblems(parsed.data);
  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, records: parsed.data };
}

/** A submittal that is not approved is a flag on the record row, never an outcome. */
export function isApproved(submittal: Pick<Submittal, 'approval_status'>): boolean {
  return submittal.approval_status.trim().toLowerCase() === 'approved';
}

export interface LinkReport {
  orderLines: number;
  linkedToDelivery: number;
  /** Order line ids. */
  noDelivery: string[];
  deliveries: number;
  /** Delivery ids whose order line is not in the records. */
  deliveriesWithoutOrderLine: string[];
  activities: number;
  submittals: number;
  /** Equipment tags. */
  submittalsNotApproved: string[];
  units: number;
  unitsWithoutPad: string[];
  unitsWithoutOrderLine: string[];
  unitsWithoutSubmittal: string[];
  unitsWithoutActivity: string[];
  orderLinesWithoutUnit: string[];
  /** Delivery ids with no drop-off location, a free-text one, or a pad the project has not. */
  deliveriesWithoutPad: string[];
}

const deliveryKey = (purchaseOrder: string, line: number) => JSON.stringify([purchaseOrder, line]);

/** Counts and lists made by code only, in the order of the records. */
export function linkReport(records: BuyerRecords, equipment?: Equipment): LinkReport {
  const orderLines: { id: string; purchaseOrder: string; row: OrderLine }[] = [];
  for (const po of records.purchase_orders) {
    for (const row of po.lines) orderLines.push({ id: orderLineId(po.number, row.line), purchaseOrder: po.number, row });
  }
  const lineKeys = new Set(orderLines.map((l) => deliveryKey(l.purchaseOrder, l.row.line)));
  const deliveredKeys = new Set(records.deliveries.map((d) => deliveryKey(d.purchase_order, d.line)));

  const noDelivery = orderLines.filter((l) => !deliveredKeys.has(deliveryKey(l.purchaseOrder, l.row.line))).map((l) => l.id);
  const deliveriesWithoutOrderLine = records.deliveries.filter((d) => !lineKeys.has(deliveryKey(d.purchase_order, d.line))).map((d) => d.id);

  const padIds = equipment ? new Set(equipment.pads.map((p) => p.id)) : undefined;
  const deliveriesWithoutPad = records.deliveries
    .filter((d) => {
      const place = d.dropoff_location;
      if (place === undefined || typeof place === 'string') return true;
      return padIds !== undefined && !padIds.has(place.pad);
    })
    .map((d) => d.id);

  const report: LinkReport = {
    orderLines: orderLines.length,
    linkedToDelivery: orderLines.length - noDelivery.length,
    noDelivery,
    deliveries: records.deliveries.length,
    deliveriesWithoutOrderLine,
    activities: records.p6_activities.length,
    submittals: records.submittals.length,
    submittalsNotApproved: records.submittals.filter((s) => !isApproved(s)).map((s) => s.equipment_tag),
    units: 0,
    unitsWithoutPad: [],
    unitsWithoutOrderLine: [],
    unitsWithoutSubmittal: [],
    unitsWithoutActivity: [],
    orderLinesWithoutUnit: [],
    deliveriesWithoutPad,
  };
  if (!equipment) return report;

  const tags = new Set(equipment.units.map((u) => u.tag));
  const orderTags = new Set<string>();
  for (const l of orderLines) if (l.row.equipment_tag !== undefined) orderTags.add(l.row.equipment_tag);
  const submittalTags = new Set(records.submittals.map((s) => s.equipment_tag));
  const activityTags = new Set(records.p6_activities.flatMap((a) => a.equipment_tags));

  report.units = equipment.units.length;
  report.unitsWithoutPad = equipment.units.filter((u) => u.pad === undefined || !padById(equipment, u.pad)).map((u) => u.tag);
  report.unitsWithoutOrderLine = equipment.units.filter((u) => !orderTags.has(u.tag)).map((u) => u.tag);
  report.unitsWithoutSubmittal = equipment.units.filter((u) => !submittalTags.has(u.tag)).map((u) => u.tag);
  report.unitsWithoutActivity = equipment.units.filter((u) => !activityTags.has(u.tag)).map((u) => u.tag);
  report.orderLinesWithoutUnit = orderLines
    .filter((l) => l.row.equipment_tag === undefined || !tags.has(l.row.equipment_tag))
    .map((l) => l.id);
  return report;
}

export interface UnitRecords {
  tag: string;
  orderLine?: { id: string; purchaseOrder: string; row: OrderLine };
  delivery?: Delivery;
  submittal?: Submittal;
  activity?: P6Activity;
}

/** The records that name one unit's tag. A record that is not there is left out, never filled in. */
export function recordsOfUnit(records: BuyerRecords, tag: string): UnitRecords {
  const out: UnitRecords = { tag };
  for (const po of records.purchase_orders) {
    const row = po.lines.find((l) => l.equipment_tag === tag);
    if (row) {
      out.orderLine = { id: orderLineId(po.number, row.line), purchaseOrder: po.number, row };
      break;
    }
  }
  if (out.orderLine) {
    const { purchaseOrder, row } = out.orderLine;
    const delivery = records.deliveries.find((d) => d.purchase_order === purchaseOrder && d.line === row.line);
    if (delivery) out.delivery = delivery;
  }
  const submittal = records.submittals.find((s) => s.equipment_tag === tag);
  if (submittal) out.submittal = submittal;
  const activity = records.p6_activities.find((a) => a.equipment_tags.includes(tag));
  if (activity) out.activity = activity;
  return out;
}

export interface PlannedAtPad {
  pad: Pad;
  unit?: Unit;
  records?: UnitRecords;
}

/** The pad, the unit planned there and, when records were given, that unit's records. */
export function plannedAtPad(equipment: Equipment, records: BuyerRecords | undefined, padId: string): PlannedAtPad | undefined {
  const pad = padById(equipment, padId);
  if (!pad) return undefined;
  const unit = unitOnPad(equipment, padId);
  const out: PlannedAtPad = { pad };
  if (unit) {
    out.unit = unit;
    if (records) out.records = recordsOfUnit(records, unit.tag);
  }
  return out;
}

export interface Words {
  en: string;
  hi: string;
}

const APPROVED: Words = { en: 'approved', hi: 'मंज़ूर' };

const submittalWords = (s: Submittal): Words => {
  const status = isApproved(s) ? APPROVED : { en: s.approval_status, hi: s.approval_status };
  if (s.revision === undefined) return status;
  return { en: `${status.en}, revision ${s.revision}`, hi: `${status.hi}, रिविज़न ${s.revision}` };
};

/** One record in the buyer's words, in both languages. The buyer's labels and texts are never translated. */
export const recordWords = {
  /** 'PO 1052 line 1'. Takes the order line as recordsOfUnit gives it. */
  orderLine(line: { purchaseOrder: string; row: { line: number } }): Words {
    return { en: orderLineId(line.purchaseOrder, line.row.line), hi: orderLineIdHi(line.purchaseOrder, line.row.line) };
  },
  /** 'D-017, booked 16 Dec'. */
  delivery(d: Pick<Delivery, 'id' | 'date'>): Words {
    return { en: `${d.id}, booked ${dayMonth(d.date, 'en')}`, hi: `${d.id}, ${dayMonth(d.date, 'hi')} को बुक` };
  },
  /** 'approved, revision A'; a status that is not 'approved' stays as the buyer wrote it. */
  submittal(s: Submittal): Words {
    return submittalWords(s);
  },
  /** 'Submittal approved, revision B. ROJ 14 Dec'. */
  submittalLong(s: Submittal): Words {
    const w = submittalWords(s);
    const roj = s.required_on_job;
    return {
      en: `${RECORD_LABELS.submittal} ${w.en}${roj !== undefined ? `. ROJ ${dayMonth(roj, 'en')}` : ''}`,
      hi: `सबमिटल ${w.hi}${roj !== undefined ? `। ROJ ${dayMonth(roj, 'hi')}` : ''}`,
    };
  },
  /** 'Dropoff Location: pad P-2, Level 4'; a free-text location is shown as written. */
  dropoff(place: string | DropoffPlace): Words {
    const label = RECORD_LABELS.dropoff_location;
    if (typeof place === 'string') return { en: `${label}: ${place}`, hi: `${label}: ${place}` };
    return { en: `${label}: pad ${place.pad}, Level ${place.level}`, hi: `${label}: पैड ${place.pad}, लेवल ${place.level}` };
  },
  /** 'Set chillers, Level 4, 14 Dec': the buyer's name, a comma, the day. */
  activity(a: Pick<P6Activity, 'name' | 'date'>): Words {
    return { en: `${a.name}, ${dayMonth(a.date, 'en')}`, hi: `${a.name}, ${dayMonth(a.date, 'hi')}` };
  },
  /** 'P6 activity: Set chillers, Level 4, 14 Dec'. */
  activityLong(a: Pick<P6Activity, 'name' | 'date'>): Words {
    const w = recordWords.activity(a);
    return { en: `${RECORD_LABELS.p6_activity}: ${w.en}`, hi: `${RECORD_LABELS.p6_activity}: ${w.hi}` };
  },
};
