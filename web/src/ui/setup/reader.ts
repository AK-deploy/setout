import type { DrawingReading, FieldKey, ReadField } from '../../../../shared/reading';
import { gridLetter } from '../../../../shared/types';

/** The rows of the reader, in the order of the reference screen. */
export const ROW_ORDER: readonly FieldKey[] = ['baysX', 'baysZ', 'storeyHeight', 'plinth', 'columnX', 'columnZ', 'beamWidth', 'beamDepth', 'slab', 'storeys', 'concreteGrade', 'steelGrade', 'columnBars'];

/** The fields that carry the unit "mm": the first nine rows. */
export const MM_FIELDS: ReadonlySet<FieldKey> = new Set(ROW_ORDER.slice(0, 9));

export type RowKind = 'loud' | 'none' | 'quiet' | 'form';

export interface ReaderRow {
  key: FieldKey;
  kind: RowKind;
  field?: ReadField;
}

export interface ReaderRows {
  loud: ReaderRow[];
  none: ReaderRow[];
  checked: ReaderRow[];
  read: ReaderRow[];
  form: ReaderRow[];
}

/**
 * Sort the thirteen rows of the reader. With no reading, or one with no fields, every row is a
 * plain form row. Otherwise a field the code is unsure of is loud, a field the drawing did not give
 * is none, and the rest are quiet, split by whether the arithmetic of the sheet checked them.
 */
export function readerRows(reading: DrawingReading | undefined): ReaderRows {
  const out: ReaderRows = { loud: [], none: [], checked: [], read: [], form: [] };
  if (!reading || reading.fields.length === 0) {
    out.form = ROW_ORDER.map((key) => ({ key, kind: 'form' as const }));
    return out;
  }
  const byKey = new Map(reading.fields.map((f) => [f.key, f] as const));
  const missing = new Set(reading.missing);
  for (const key of ROW_ORDER) {
    const field = byKey.get(key);
    if (field?.trust === 'unsure') out.loud.push({ key, kind: 'loud', field });
    else if (missing.has(key)) out.none.push({ key, kind: 'none', ...(field ? { field } : {}) });
    else if (field?.trust === 'checked') out.checked.push({ key, kind: 'quiet', field });
    else if (field?.trust === 'read') out.read.push({ key, kind: 'quiet', field });
  }
  return out;
}

/** The parts of "3600, 4200" as whole positive numbers; [] when the text is empty or any part is not one. */
export function bayNumbers(value: string): number[] {
  const parts = value.split(/[,;\s]+/).filter((p) => p !== '');
  if (parts.length === 0) return [];
  const out: number[] = [];
  for (const p of parts) {
    if (!/^\d+$/.test(p)) return [];
    const n = Number(p);
    if (!Number.isSafeInteger(n) || n <= 0) return [];
    out.push(n);
  }
  return out;
}

export interface Chain {
  bays: number[];
  overall?: number;
  sum: number;
  gap: number;
  /** The tolerance of the reader's own rule (shared/reading.ts): the drawing never contradicts the note. */
  sameWithin: number;
}

/** The numbers of a bay field, for the dimension chain: the bays, their sum, and the overall printed on the sheet. */
export function chainOf(field: ReadField): Chain | undefined {
  if (field.key !== 'baysX' && field.key !== 'baysZ') return undefined;
  const bays = bayNumbers(field.value);
  if (bays.length === 0) return undefined;
  const sum = bays.reduce((s, b) => s + b, 0);
  const overall = field.overallMm;
  if (overall === undefined) return { bays, sum, gap: 0, sameWithin: 0 };
  return { bays, overall, sum, gap: overall - sum, sameWithin: Math.max(2, overall * 0.002) };
}

/** The characters of the quote that the value does not hold, as the "D" of "Fe 500D". */
export function droppedChars(field: ReadField): { kept: string; dropped: string } | undefined {
  if (field.trust !== 'unsure' || field.readAs === field.value || !field.readAs.startsWith(field.value)) return undefined;
  const dropped = field.readAs.slice(field.value.length).trim();
  return dropped === '' ? undefined : { kept: field.value, dropped };
}

/** The last grid line on each side: n bays along the numbers end at n + 1, m bays along the letters at the m-th letter. */
export function gridEnds(baysX: string, baysZ: string): { lastNumber?: number; lastLetter?: string } {
  const x = bayNumbers(baysX);
  const z = bayNumbers(baysZ);
  return {
    ...(x.length > 0 ? { lastNumber: x.length + 1 } : {}),
    ...(z.length > 0 ? { lastLetter: gridLetter(z.length) } : {}),
  };
}

/** The rows that still need the person: loud rows not yet confirmed, then empty rows the drawing did not give. */
export function needed(rows: ReaderRows, values: Readonly<Record<FieldKey, string>>, confirmed: ReadonlySet<FieldKey>): FieldKey[] {
  return [...rows.loud.filter((r) => !confirmed.has(r.key)).map((r) => r.key), ...rows.none.filter((r) => values[r.key].trim() === '').map((r) => r.key)];
}

/** Nothing unsure, nothing missing, and both bay fields checked by the arithmetic of the sheet. */
export function isClean(reading: DrawingReading): boolean {
  if (reading.missing.length > 0 || reading.fields.some((f) => f.trust === 'unsure')) return false;
  return (['baysX', 'baysZ'] as const).every((k) => reading.fields.find((f) => f.key === k)?.trust === 'checked');
}
