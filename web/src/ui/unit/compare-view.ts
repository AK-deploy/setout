import type { UnitCheck } from '../../../../shared/unit/types';

export interface CompareLine {
  /** the buyer's order, 'PO 1045' */
  order: string;
  line?: number;
  text: string;
  /** places (from 0) where it differs from the plate */
  diff: number[];
  /** true: it matches; false: it does not; absent: nothing was matched against it */
  match?: boolean;
}

export interface CompareGroup {
  /** the model, lettered once beside the plate's mark, when the cells are the serial */
  model?: string;
  text: string;
  diff: number[];
  hidden: number[];
  lines: CompareLine[];
}

/** 'PO 1045 line 2' as its two parts; an id written another way is the order alone. */
export function orderOf(id: string): { order: string; line?: number } {
  const m = /^(.*) line (\d+)$/.exec(id);
  return m ? { order: m[1]!, line: Number(m[2]) } : { order: id };
}

/** A stored check read into what is compared: the plate's cells, and under them each order line it stands against. The comparison is the check's own; this only reads it. */
export function compareOf(check: UnitCheck): CompareGroup[] {
  const plate = check.plate;
  const line = check.unitRecords?.orderLine;
  if (plate.status === 'read') {
    if (check.unit && line) {
      const serial = plate.serial?.text;
      const rec = line.row.serial;
      const byModel = serial === undefined || rec === undefined;
      const text = byModel ? plate.model?.text : serial;
      const record = byModel ? line.row.model : rec;
      if (text === undefined) return [];
      return [
        {
          ...(byModel || !plate.model ? {} : { model: plate.model.text }),
          text,
          diff: [],
          hidden: [],
          lines:
            record === undefined
              ? []
              : [{ order: line.purchaseOrder, line: line.row.line, text: record, diff: [], match: true }],
        },
      ];
    }
    if (check.nearest.length > 0) {
      const fields: ('model' | 'serial')[] = [];
      for (const near of check.nearest) if (!fields.includes(near.field)) fields.push(near.field);
      return fields.map((field) => {
        const near = check.nearest.filter((n) => n.field === field);
        const diff = [...new Set(near.map((n) => n.differsAt - 1))].sort((a, b) => a - b);
        return {
          ...(field === 'serial' && plate.model ? { model: plate.model.text } : {}),
          text: near[0]!.plateText,
          diff,
          hidden: [],
          lines: near.map((n) => ({ ...orderOf(n.id), text: n.recordText, diff: [n.differsAt - 1], match: false })),
        };
      });
    }
    if (plate.serial) return [{ ...(plate.model ? { model: plate.model.text } : {}), text: plate.serial.text, diff: [], hidden: [], lines: [] }];
    if (plate.model) return [{ text: plate.model.text, diff: [], hidden: [], lines: [] }];
    return [];
  }
  const so = plate.status === 'cannot_read' ? plate.readSoFar : undefined;
  if (so && (so.serial !== undefined || so.model !== undefined)) {
    const bySerial = so.serial !== undefined;
    const read = (so.serial ?? so.model) as string;
    const cover = plate.hidden === 'last' ? 'last' : plate.hidden === 'first' ? 'first' : undefined;
    const text = cover === 'last' ? `${read} ` : cover === 'first' ? ` ${read}` : read;
    const hidden = cover === 'last' ? [[...read].length] : cover === 'first' ? [0] : [];
    const rec = check.planned?.records?.orderLine;
    const record = rec ? (bySerial ? rec.row.serial : rec.row.model) : undefined;
    return [
      {
        ...(bySerial && so.model !== undefined ? { model: so.model } : {}),
        text,
        diff: [],
        hidden,
        lines: rec && record !== undefined ? [{ order: rec.purchaseOrder, line: rec.row.line, text: record, diff: [] }] : [],
      },
    ];
  }
  return [];
}
