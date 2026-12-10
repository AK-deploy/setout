import { padById } from '../../../../shared/equipment';
import { RECORD_LABELS, dayMonth, orderLineId, orderLineIdHi, recordWords, recordsOfUnit, type LinkReport, type Submittal } from '../../../../shared/records';
import type { Project } from '../../../../shared/types';
import { UNIT_WORDS } from '../../../../shared/unit/words';
import { say, type Lang, type Pair } from '../../../../shared/words';
import type { ProjectRecordsResponse } from './unitApi';

/**
 * The words of the buyer's records page, in both languages. The buyer's own texts (an order line's id, an activity's
 * name) are never in this table: they are shown as the records have them. The buyer's own labels (`RECORD_LABELS`) are
 * Latin in both languages and stand here only as heads. Hindi marked "new" has not been read by a native reviewer.
 */
export const REC = {
  link: { en: '{o} order lines, {l} linked to a delivery, {n} with no delivery', hi: '{o} ऑर्डर लाइन, {l} डिलीवरी से जुड़ी, {n} बिना डिलीवरी' },
  pads: { en: '{n} units with no planned pad', hi: '{n} यूनिट का पैड तय नहीं' },
  file: { en: 'From {file}', hi: '{file} से' },
  noDelivery: { en: 'No delivery', hi: 'डिलीवरी नहीं' },
  noPad: { en: 'No planned pad', hi: 'पैड तय नहीं' },
  noSubmittal: { en: 'No submittal', hi: 'सबमिटल नहीं' }, // new, needs the owner's yes
  noActivity: { en: 'No schedule activity', hi: 'शेड्यूल एक्टिविटी नहीं' }, // new, needs the owner's yes
  orders: { en: 'Order lines', hi: 'ऑर्डर लाइन' },
  deliveries: { en: 'Deliveries', hi: 'डिलीवरी' },
  activities: { en: 'Schedule activities', hi: 'शेड्यूल एक्टिविटी' },
  units: { en: 'Equipment with planned pad', hi: 'इक्विपमेंट और तय पैड' },
  all: { en: 'Show all {n}', hi: 'सभी {n} दिखाएँ' },
  loadSample: { en: 'Load the sample job', hi: 'सैंपल जॉब खोलें' },
  yourId: { en: 'Your id', hi: 'आपकी id' },
  item: { en: 'Item', hi: 'आइटम' },
  activity: { en: 'Activity', hi: 'एक्टिविटी' },
  delivery: { en: 'Delivery', hi: 'डिलीवरी' },
  orderLine: { en: 'Order line', hi: 'ऑर्डर लाइन' },
  bookedFor: { en: 'Booked for', hi: 'बुकिंग की तारीख़' },
  name: { en: 'Name', hi: 'नाम' },
  starts: { en: 'Starts', hi: 'शुरू' },
  unit: { en: 'Unit', hi: 'यूनिट' },
  plannedPad: { en: 'Planned pad', hi: 'तय पैड' },
  dropoffLocation: { en: RECORD_LABELS.dropoff_location, hi: RECORD_LABELS.dropoff_location },
  submittal: { en: RECORD_LABELS.submittal, hi: RECORD_LABELS.submittal },
  p6Activity: { en: RECORD_LABELS.p6_activity, hi: RECORD_LABELS.p6_activity },
  order: { en: 'Order', hi: 'ऑर्डर' },
  submittalHead: { en: 'Submittal', hi: 'सबमिटल' },
  p6: { en: 'P6', hi: 'P6' },
  yes: { en: 'yes', hi: 'हाँ' },
  none: { en: 'none', hi: 'नहीं' },
  orderLines: { en: '{n} order lines', hi: '{n} ऑर्डर लाइन' },
  orderLine1: { en: '1 order line', hi: '1 ऑर्डर लाइन' },
} as const satisfies Record<string, Pair>;

export type TableKey = 'orders' | 'deliveries' | 'activities' | 'units';

/** A cell is the record's own text, or the words for a link that is missing. */
export type Cell = string | { none: Pair };

export interface Row {
  /** Unique within its table. */
  id: string;
  /** In the order of the table's column heads; the first is the row's name. */
  cells: Cell[];
  /** The link report lists this row as having no delivery or no planned pad. */
  unlinked: boolean;
}

export interface RecordTable {
  key: TableKey;
  heads: Pair[];
  rows: Row[];
  count: number;
}

/** The unlinked rows first, the rest in the order of the records. */
function unlinkedFirst(rows: Row[]): Row[] {
  return [...rows.filter((r) => r.unlinked), ...rows.filter((r) => !r.unlinked)];
}

/** 'approved, revision B. ROJ 14 Dec': the status and revision as `recordWords.submittal` writes them, then the required-on-job day. */
function submittalCell(s: Submittal, lang: Lang): string {
  const words = recordWords.submittal(s)[lang];
  return s.required_on_job === undefined ? words : `${words}${lang === 'hi' ? '।' : '.'} ROJ ${dayMonth(s.required_on_job, lang)}`;
}

/**
 * The four tables as the server linked them. The orders and the units come with their unlinked rows first. The units
 * table is left out when the project carries no equipment list, because there is nothing to show in it.
 */
export function recordTables(response: ProjectRecordsResponse, project: Project, lang: Lang): RecordTable[] {
  const { records, report } = response;
  const noDelivery = new Set(report.noDelivery);
  const noPad = new Set(report.unitsWithoutPad);

  const orderRows: Row[] = [];
  for (const po of records.purchase_orders) {
    for (const row of po.lines) {
      const id = orderLineId(po.number, row.line);
      const of = row.equipment_tag === undefined ? undefined : recordsOfUnit(records, row.equipment_tag);
      const activity = of?.activity;
      const submittal = of?.submittal;
      // An order line that links to a unit names its item in the unit's word for the page's language.
      const unit = row.equipment_tag === undefined ? undefined : project.equipment?.units.find((u) => u.tag === row.equipment_tag);
      const item = lang === 'hi' && unit?.whatHi !== undefined ? unit.whatHi : (row.item ?? '');
      const delivery = records.deliveries.find((d) => d.purchase_order === po.number && d.line === row.line);
      orderRows.push({
        id,
        cells: [
          lang === 'hi' ? orderLineIdHi(po.number, row.line) : id,
          item,
          row.equipment_tag ?? '',
          submittal ? submittalCell(submittal, lang) : '',
          activity ? recordWords.activity(activity)[lang] : '',
          delivery ? delivery.id : { none: REC.noDelivery },
        ],
        unlinked: noDelivery.has(id),
      });
    }
  }

  const deliveryRows: Row[] = records.deliveries.map((d) => ({
    id: d.id,
    cells: [
      d.id,
      lang === 'hi' ? orderLineIdHi(d.purchase_order, d.line) : orderLineId(d.purchase_order, d.line),
      dayMonth(d.date, lang),
      d.dropoff_location === undefined ? '' : typeof d.dropoff_location === 'string' ? d.dropoff_location : say(UNIT_WORDS.padHead, lang, { pad: d.dropoff_location.pad, n: d.dropoff_location.level }),
    ],
    unlinked: false,
  }));

  const hasActivityIds = records.p6_activities.some((a) => a.id !== undefined);
  const activityRows: Row[] = records.p6_activities.map((a, i) => ({
    id: a.id ?? String(i),
    cells: [...(hasActivityIds ? [a.id ?? ''] : []), a.name, dayMonth(a.date, lang)],
    unlinked: false,
  }));

  const tables: RecordTable[] = [
    { key: 'orders', heads: [REC.yourId, REC.item, REC.unit, REC.submittal, REC.activity, REC.delivery], rows: unlinkedFirst(orderRows), count: orderRows.length },
    { key: 'deliveries', heads: [REC.delivery, REC.orderLine, REC.bookedFor, REC.dropoffLocation], rows: deliveryRows, count: deliveryRows.length },
    { key: 'activities', heads: [...(hasActivityIds ? [REC.yourId] : []), REC.p6Activity, REC.starts], rows: activityRows, count: activityRows.length },
  ];

  const equipment = project.equipment;
  if (equipment) {
    const unitRows: Row[] = equipment.units.map((u) => {
      const unlinked = noPad.has(u.tag);
      const pad = u.pad === undefined ? undefined : padById(equipment, u.pad);
      return {
        id: u.tag,
        cells: [
          u.tag,
          (lang === 'hi' ? (u.whatHi ?? u.what) : u.what) ?? '',
          unlinked || !pad ? { none: REC.noPad } : say(UNIT_WORDS.padHead, lang, { pad: pad.id, n: pad.level }),
        ],
        unlinked,
      };
    });
    tables.push({ key: 'units', heads: [REC.unit, REC.item, REC.plannedPad], rows: unlinkedFirst(unitRows), count: unitRows.length });
  }
  return tables;
}

/** One order line of the buyer as a row of the schedule: what is linked to it, and nothing where a record is missing. */
export interface ScheduleRow {
  /** 'PO 1045 line 2' */
  id: string;
  /** the buyer's own id, 'PO 1045' */
  order: string;
  line: number;
  /** the unit's tag, when the line names one */
  unit?: string;
  /** the delivery booked for this line: its id and its day as the record writes it (YYYY-MM-DD) */
  delivery?: { id: string; day: string };
  /** the unit's submittal: its revision when it has one, the buyer's own status word, and whether that word is the approval */
  submittal?: { revision?: string; status: string; approved: boolean };
  /** a schedule activity names this unit */
  activity: boolean;
}

/** The buyer's order lines in the order of the records, each with what is linked to it. */
export function orderSchedule(response: ProjectRecordsResponse): ScheduleRow[] {
  const { records, report } = response;
  const notApproved = new Set(report.submittalsNotApproved);
  const rows: ScheduleRow[] = [];
  for (const po of records.purchase_orders) {
    for (const row of po.lines) {
      const tag = row.equipment_tag;
      const of = tag === undefined ? undefined : recordsOfUnit(records, tag);
      const delivery = records.deliveries.find((d) => d.purchase_order === po.number && d.line === row.line);
      rows.push({
        id: orderLineId(po.number, row.line),
        order: po.number,
        line: row.line,
        ...(tag !== undefined ? { unit: tag } : {}),
        ...(delivery ? { delivery: { id: delivery.id, day: delivery.date } } : {}),
        ...(of?.submittal
          ? {
              submittal: {
                ...(of.submittal.revision !== undefined ? { revision: of.submittal.revision } : {}),
                status: of.submittal.approval_status,
                approved: !notApproved.has(of.submittal.equipment_tag),
              },
            }
          : {}),
        activity: of?.activity !== undefined,
      });
    }
  }
  return rows;
}

/** The two sentences at the head of the page, from the link report only. */
export function headline(report: LinkReport): { answer: Pair; rest: Pair } {
  const both = (pair: Pair, vars: Record<string, number>): Pair => ({ en: say(pair, 'en', vars), hi: say(pair, 'hi', vars) });
  return {
    answer: both(REC.link, { o: report.orderLines, l: report.linkedToDelivery, n: report.noDelivery.length }),
    rest: both(REC.pads, { n: report.unitsWithoutPad.length }),
  };
}

/** The lists of the link report, in the order the page shows them. The four with words come first. */
type ListKey = {
  [K in keyof LinkReport]: LinkReport[K] extends string[] ? K : never;
}[keyof LinkReport];

const HEADINGS: Partial<Record<ListKey, Pair>> = {
  noDelivery: REC.noDelivery,
  unitsWithoutPad: REC.noPad,
  unitsWithoutSubmittal: REC.noSubmittal,
  unitsWithoutActivity: REC.noActivity,
};

const LIST_ORDER: ListKey[] = [
  'noDelivery',
  'unitsWithoutPad',
  'unitsWithoutSubmittal',
  'unitsWithoutActivity',
  'deliveriesWithoutOrderLine',
  'orderLinesWithoutUnit',
  'deliveriesWithoutPad',
  'submittalsNotApproved',
  'unitsWithoutOrderLine',
];

/** The lists that hold order line ids, which read in Hindi as the records' own Hindi form. */
const ORDER_LINE_LISTS = new Set<ListKey>(['noDelivery', 'orderLinesWithoutUnit']);

export interface ReportList {
  /** The report's own key. */
  key: ListKey;
  /** The heading in both languages; none for a list that has no words yet, which the page shows under its key in English. */
  heading: Pair | undefined;
  ids: string[];
}

/** 'PO 1045 line 3' as 'PO 1045 लाइन 3'. An id that is not an order line's is returned as it is. */
function orderLineIn(id: string, lang: Lang): string {
  if (lang !== 'hi') return id;
  const at = id.match(/^(.*) line (\d+)$/);
  return at ? orderLineIdHi(at[1] as string, Number(at[2])) : id;
}

/** The lists of the link report that are not empty, each with its heading and its ids. */
export function reportLists(report: LinkReport, lang: Lang = 'en'): ReportList[] {
  const out: ReportList[] = [];
  for (const key of LIST_ORDER) {
    const ids = report[key];
    if (ids.length === 0) continue;
    out.push({ key, heading: HEADINGS[key], ids: ORDER_LINE_LISTS.has(key) ? ids.map((id) => orderLineIn(id, lang)) : [...ids] });
  }
  return out;
}
