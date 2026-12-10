import { orderLineId, recordsOfUnit } from '../../../../shared/records';
import type { Pair } from '../../../../shared/words';
import type { ProjectRecordsResponse } from './unitApi';

/**
 * The words of the buyer's records page, in both languages. The buyer's own texts (an order line's id, a status word)
 * are never in this table: they are shown as the records have them.
 */
export const REC = {
  loadSample: { en: 'Load the sample job', hi: 'सैंपल जॉब खोलें' },
  unit: { en: 'Unit', hi: 'यूनिट' },
  delivery: { en: 'Delivery', hi: 'डिलीवरी' },
  order: { en: 'Order', hi: 'ऑर्डर' },
  submittalHead: { en: 'Submittal', hi: 'सबमिटल' },
  p6: { en: 'P6', hi: 'P6' },
  yes: { en: 'yes', hi: 'हाँ' },
  none: { en: 'none', hi: 'नहीं' },
  orderLines: { en: '{n} order lines', hi: '{n} ऑर्डर लाइन' },
  orderLine1: { en: '1 order line', hi: '1 ऑर्डर लाइन' },
} as const satisfies Record<string, Pair>;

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
