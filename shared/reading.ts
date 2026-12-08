import { type FrameSpec, SpecError, validateSpec } from './frame.js';

/**
 * Reading a structural drawing. A vision model reads the sheet and reports each value together
 * with the characters it read it from. Code then decides what to believe: a value is kept only
 * if its quoted text parses to the same number, bay widths are checked against the overall
 * dimension printed on the sheet, and anything else is handed to the person as "not found" or
 * "check this". The model never fills a gap; a gap stays a gap.
 */

export type Units = 'mm' | 'm' | 'cm' | 'ft-in' | 'unknown';

/** One value as the model reported it. Nothing here is trusted yet. */
export interface RawValue {
  value?: unknown;
  read_as?: unknown;
  confidence?: unknown;
}

export interface RawBay extends RawValue {
  between?: unknown;
}

export interface RawReading {
  title?: unknown;
  units?: unknown;
  bays_along_numbers?: unknown;
  bays_along_letters?: unknown;
  overall_along_numbers?: RawValue | null;
  overall_along_letters?: RawValue | null;
  storeys?: RawValue | null;
  storey_height?: RawValue | null;
  plinth?: RawValue | null;
  column_width?: RawValue | null;
  column_depth?: RawValue | null;
  beam_width?: RawValue | null;
  beam_depth?: RawValue | null;
  slab_thickness?: RawValue | null;
  concrete_grade?: RawValue | null;
  steel_grade?: RawValue | null;
  column_bars?: RawValue | null;
  could_not_read?: unknown;
}

export type Trust = 'checked' | 'read' | 'unsure';

/** One field of the project form as read from the drawing. */
export interface ReadField {
  key: FieldKey;
  label: string;
  /** What goes in the form: millimetres as text, a count, or the words as printed. */
  value: string;
  /** The characters on the drawing this was read from: its source. */
  readAs: string;
  /** `checked`: confirmed by arithmetic on the sheet. `read`: the quote parses to the value. `unsure`: ask a person. */
  trust: Trust;
  note?: string;
  /** On the two bay fields: the overall dimension printed on the sheet, in millimetres, when one was read and believed. The bays are compared with it. */
  overallMm?: number;
  /** The number the model reported, when the characters it quoted say another one. `value` holds what the characters say. */
  said?: number;
}

export const FIELD_KEYS = ['baysX', 'baysZ', 'storeys', 'storeyHeight', 'plinth', 'columnX', 'columnZ', 'beamWidth', 'beamDepth', 'slab', 'concreteGrade', 'steelGrade', 'columnBars'] as const;
export type FieldKey = (typeof FIELD_KEYS)[number];

export const FIELD_LABEL: Record<FieldKey, string> = {
  baysX: 'Bay widths along the numbered grid',
  baysZ: 'Bay widths along the lettered grid',
  storeys: 'Number of storeys',
  storeyHeight: 'Floor to floor height',
  plinth: 'Plinth height',
  columnX: 'Column size along the numbered grid',
  columnZ: 'Column size along the lettered grid',
  beamWidth: 'Beam width',
  beamDepth: 'Beam depth',
  slab: 'Slab thickness',
  concreteGrade: 'Concrete grade',
  steelGrade: 'Steel grade',
  columnBars: 'Column main bars',
};

export interface DrawingReading {
  title: string;
  units: Units;
  fields: ReadField[];
  /** Form fields the drawing did not give, to be typed in by the person. */
  missing: FieldKey[];
  /** Plain sentences about what code checked and what it could not. */
  notes: string[];
  /** True when a person must look before the project is saved: anything unsure or missing in the grid. */
  needsReview: boolean;
}

const text = (v: unknown, max = 120): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : undefined);

/**
 * A length as printed on a drawing, in millimetres. Understands plain millimetres ("3600",
 * "3,600 mm"), metres ("3.6 m"), centimetres, and feet and inches ("11'-10\"", "11' 10 1/2\"").
 * Undefined when the text is not one clear length.
 */
export function parseLength(raw: string, units: Units = 'unknown'): number | undefined {
  const s = raw
    .trim()
    .toLowerCase()
    .replace(/,(?=\d{3}\b)/g, '')
    .replace(/[“”″]/g, '"')
    .replace(/[‘’′]/g, "'")
    // A level is written "+450"; a thickness "125 thk". Neither changes the length.
    .replace(/^[+±]\s*/, '')
    .replace(/\s*(thk|thick|deep|wide|high)\.?$/, '');
  if (s === '') return undefined;
  const feet = /^(\d+)\s*(?:'|ft|feet)\s*-?\s*(?:(\d+)(?:\s+(\d+)\s*\/\s*(\d+))?\s*(?:"|in|inch(?:es)?)?)?$/.exec(s);
  if (feet) {
    const frac = feet[3] && feet[4] && Number(feet[4]) !== 0 ? Number(feet[3]) / Number(feet[4]) : 0;
    return Math.round((Number(feet[1]) * 12 + Number(feet[2] ?? 0) + frac) * 25.4);
  }
  const m = /^(\d+(?:\.\d+)?)\s*(mm|cm|m|metres?|meters?)?\.?$/.exec(s);
  if (!m) return undefined;
  const v = Number(m[1]);
  const unit = m[2] ?? '';
  if (unit === 'mm') return Math.round(v);
  if (unit === 'cm') return Math.round(v * 10);
  if (unit.startsWith('m')) return Math.round(v * 1000);
  // No unit written: take the sheet's stated units, and otherwise judge by size.
  if (units === 'm') return Math.round(v * 1000);
  if (units === 'cm') return Math.round(v * 10);
  if (units === 'mm') return Math.round(v);
  if (units === 'ft-in') return undefined;
  return m[1]?.includes('.') && v < 50 ? Math.round(v * 1000) : Math.round(v);
}

interface Length {
  mm: number;
  readAs: string;
  trust: Trust;
  note?: string;
  said?: number;
}

/** A length is believed only if the model's number and its own quote agree. */
function readLength(raw: RawValue | null | undefined, units: Units): Length | undefined {
  if (!raw) return undefined;
  const readAs = text(raw.read_as, 60);
  if (readAs === '') return undefined;
  const quoted = parseLength(readAs, units);
  const claimed = num(raw.value);
  const confidence = num(raw.confidence) ?? 0;
  if (quoted === undefined) {
    if (claimed === undefined || claimed <= 0) return undefined;
    return { mm: Math.round(claimed), readAs, trust: 'unsure', note: 'The text read from the drawing is not a plain dimension. Check this value.' };
  }
  if (claimed !== undefined && Math.abs(claimed - quoted) > Math.max(1, quoted * 0.01)) {
    return { mm: quoted, readAs, trust: 'unsure', note: `The model reported ${Math.round(claimed)} but the text it read says ${quoted}. The text is used; check it.`, said: Math.round(claimed) };
  }
  return { mm: quoted, readAs, trust: confidence >= 0.6 ? 'read' : 'unsure', ...(confidence >= 0.6 ? {} : { note: 'The model was not sure of this reading.' }) };
}

function readBays(raw: unknown, units: Units): { bays: Length[]; dropped: number } {
  if (!Array.isArray(raw)) return { bays: [], dropped: 0 };
  const bays: Length[] = [];
  let dropped = 0;
  for (const item of raw.slice(0, 16)) {
    const bay = item && typeof item === 'object' ? readLength(item as RawBay, units) : undefined;
    if (bay) bays.push(bay);
    else dropped++;
  }
  return { bays, dropped };
}

function readWords(raw: RawValue | null | undefined, pattern: RegExp, max: number): { value: string; readAs: string; trust: Trust } | undefined {
  if (!raw) return undefined;
  const readAs = text(raw.read_as, max);
  const value = text(raw.value, max);
  if (readAs === '' || value === '') return undefined;
  // The value must be words that are on the sheet, not a paraphrase.
  const same = readAs.toLowerCase().replace(/\s+/g, '').includes(value.toLowerCase().replace(/\s+/g, ''));
  return { value: same ? value : readAs, readAs, trust: same && pattern.test(value) && (num(raw.confidence) ?? 0) >= 0.6 ? 'read' : 'unsure' };
}

/** The ranges a real frame falls in, in millimetres. A reading outside its range is not believed. */
const RANGE: Partial<Record<FieldKey, [number, number]>> = {
  storeyHeight: [2400, 6000],
  plinth: [0, 2000],
  columnX: [200, 1200],
  columnZ: [200, 1200],
  beamWidth: [150, 800],
  beamDepth: [230, 1200],
  slab: [100, 300],
};

/**
 * Turn whatever the model returned into fields for the project form. A total function: any
 * input gives a reading, possibly an empty one, and never throws.
 */
export function readDrawing(raw: unknown): DrawingReading {
  const r = (raw && typeof raw === 'object' ? raw : {}) as RawReading;
  const units: Units = (['mm', 'm', 'cm', 'ft-in'] as const).find((u) => u === r.units) ?? 'unknown';
  const fields: ReadField[] = [];
  const notes: string[] = [];
  const add = (key: FieldKey, value: string, readAs: string, trust: Trust, note?: string, extra?: { overallMm?: number; said?: number }) =>
    fields.push({
      key,
      label: FIELD_LABEL[key],
      value,
      readAs,
      trust,
      ...(note ? { note } : {}),
      ...(extra?.overallMm !== undefined ? { overallMm: extra.overallMm } : {}),
      ...(extra?.said !== undefined ? { said: extra.said } : {}),
    });

  if (units === 'ft-in') notes.push('The drawing is in feet and inches. Every length was converted to millimetres.');
  if (units === 'unknown') notes.push('The drawing does not say what its units are. Lengths were read as millimetres unless written otherwise.');

  // The grid: each chain of bays is checked against the overall dimension printed beside it.
  const chains: [FieldKey, unknown, RawValue | null | undefined, string][] = [
    ['baysX', r.bays_along_numbers, r.overall_along_numbers, 'numbered'],
    ['baysZ', r.bays_along_letters, r.overall_along_letters, 'lettered'],
  ];
  for (const [key, rawBays, rawOverall, name] of chains) {
    const { bays, dropped } = readBays(rawBays, units);
    if (dropped > 0) notes.push(`${dropped} bay width${dropped === 1 ? '' : 's'} along the ${name} grid could not be read and ${dropped === 1 ? 'was' : 'were'} left out. Count the bays against the drawing.`);
    if (bays.length === 0) continue;
    const bad = bays.find((b) => b.mm < 1500 || b.mm > 12000);
    const overall = readLength(rawOverall, units);
    const sum = bays.reduce((s, b) => s + b.mm, 0);
    let trust: Trust = bays.every((b) => b.trust === 'read') && dropped === 0 ? 'read' : 'unsure';
    let note: string | undefined;
    if (bad) {
      trust = 'unsure';
      note = `A bay of ${bad.mm} mm is outside what a building frame has. Check the reading.`;
    } else if (overall && overall.trust !== 'unsure') {
      if (Math.abs(sum - overall.mm) <= Math.max(2, overall.mm * 0.002)) {
        if (trust === 'read') trust = 'checked';
        note = `The bays add up to the overall ${overall.mm} mm printed on the drawing.`;
      } else {
        trust = 'unsure';
        note = `The bays add up to ${sum} mm but the drawing gives ${overall.mm} mm overall. A bay was misread or missed.`;
      }
    } else if (trust === 'read') {
      note = 'No overall dimension was found to check the bays against.';
    }
    add(key, bays.map((b) => String(b.mm)).join(', '), bays.map((b) => b.readAs).join(' · '), trust, note ?? bays.find((b) => b.note)?.note, overall && overall.trust !== 'unsure' ? { overallMm: overall.mm } : undefined);
  }

  const lengths: [FieldKey, RawValue | null | undefined][] = [
    ['storeyHeight', r.storey_height],
    ['plinth', r.plinth],
    ['columnX', r.column_width],
    ['columnZ', r.column_depth],
    ['beamWidth', r.beam_width],
    ['beamDepth', r.beam_depth],
    ['slab', r.slab_thickness],
  ];
  for (const [key, rawValue] of lengths) {
    const v = readLength(rawValue, units);
    if (!v) continue;
    const range = RANGE[key];
    if (range && (v.mm < range[0] || v.mm > range[1])) {
      add(key, String(v.mm), v.readAs, 'unsure', `${v.mm} mm is outside the usual ${range[0]} to ${range[1]} mm. Check the reading.`, { said: v.said });
    } else add(key, String(v.mm), v.readAs, v.trust, v.note, { said: v.said });
  }

  if (r.storeys) {
    const readAs = text(r.storeys.read_as, 60);
    const claimed = num(r.storeys.value);
    // "G+3" means four storeys; a bare number is taken as it stands.
    const g = /g\s*\+\s*(\d+)/i.exec(readAs);
    const quoted = g ? Number(g[1]) + 1 : (/\b(\d+)\s*(?:storeys?|stories|floors?)\b/i.exec(readAs)?.[1] ?? undefined);
    const n = quoted !== undefined ? Number(quoted) : undefined;
    if (readAs !== '' && n !== undefined && n >= 1 && n <= 8) {
      const agree = claimed === undefined || claimed === n;
      add('storeys', String(n), readAs, agree && (num(r.storeys.confidence) ?? 0) >= 0.6 ? 'read' : 'unsure', agree ? undefined : `The model reported ${claimed} storeys but the text it read gives ${n}.`, agree ? undefined : { said: claimed });
    } else if (readAs !== '' && claimed !== undefined && Number.isInteger(claimed) && claimed >= 1 && claimed <= 8) {
      add('storeys', String(claimed), readAs, 'unsure', 'The number of storeys could not be confirmed from the text read. Check it.');
    }
  }

  const words: [FieldKey, RawValue | null | undefined, RegExp, number][] = [
    ['concreteGrade', r.concrete_grade, /^m\s?\d{2}$/i, 20],
    ['steelGrade', r.steel_grade, /^fe\s?\d{3}\s?d?$/i, 20],
    ['columnBars', r.column_bars, /\d/, 80],
  ];
  for (const [key, rawValue, pattern, max] of words) {
    const w = readWords(rawValue, pattern, max);
    if (w) add(key, w.value, w.readAs, w.trust, w.trust === 'unsure' ? 'Check this against the schedule on the drawing.' : undefined);
  }

  if (Array.isArray(r.could_not_read)) {
    for (const item of r.could_not_read.slice(0, 6)) {
      const s = text(item, 160);
      if (s) notes.push(`The model could not read: ${s}`);
    }
  }

  const have = new Set(fields.map((f) => f.key));
  const missing = FIELD_KEYS.filter((k) => !have.has(k));
  const gridUnsure = fields.some((f) => (f.key === 'baysX' || f.key === 'baysZ') && f.trust === 'unsure');
  const needsReview = gridUnsure || missing.includes('baysX') || missing.includes('baysZ') || fields.some((f) => f.trust === 'unsure');
  if (fields.length === 0) notes.unshift('Nothing usable was read from this drawing. Type the grid in, or try a sharper picture of the column layout.');
  return { title: text(r.title, 120), units, fields, missing, notes, needsReview };
}

/** Whether the grid read from a drawing can stand as a frame, with the given defaults for the rest. */
export function specProblem(spec: FrameSpec): string | undefined {
  try {
    validateSpec(spec);
    return undefined;
  } catch (e) {
    return e instanceof SpecError ? e.message : 'The numbers do not make a building.';
  }
}
