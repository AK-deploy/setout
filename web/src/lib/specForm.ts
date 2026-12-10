import type { AnchorPlacement } from '../../../shared/api';
import { type FrameSpec, type ScaffoldFace, SpecError, validateSpec } from '../../../shared/frame';
import type { DrawingReading, FieldKey } from '../../../shared/reading';
import { plain } from '../../../shared/words';
import { ROW_ORDER } from '../ui/setup/reader';

/** The project form as the person types it: millimetres as on the drawings, kept as text until checked. */
export interface SpecForm {
  name: string;
  place: string;
  baysX: string;
  baysZ: string;
  storeys: string;
  storeyHeight: string;
  plinth: string;
  columnX: string;
  columnZ: string;
  beamWidth: string;
  beamDepth: string;
  slab: string;
  concreteGrade: string;
  steelGrade: string;
  columnBars: string;
  castStoreys: string;
  columnsAbove: boolean;
  brickworkStoreys: string;
  edgeProtection: '' | 'yes' | 'no';
  scaffold: ScaffoldFace | '';
  anchors: AnchorPlacement[];
}

/** A form with nothing in it: no value, no fact chosen, no sheet. Nothing here is the sample project's. */
export const BLANK_FORM: SpecForm = {
  name: '',
  place: '',
  baysX: '',
  baysZ: '',
  storeys: '',
  storeyHeight: '',
  plinth: '',
  columnX: '',
  columnZ: '',
  beamWidth: '',
  beamDepth: '',
  slab: '',
  concreteGrade: '',
  steelGrade: '',
  columnBars: '',
  castStoreys: '',
  columnsAbove: false,
  brickworkStoreys: '',
  edgeProtection: '',
  scaffold: '',
  anchors: [],
};

/** Where the draft of this page is kept. The draft of the old page ('draftProject') has other fields: it is removed when the page opens and never read. */
export const DRAFT_KEY = 'draftProject2';

/** What is still missing from a form before a project can be saved. */
export type FormGap = FieldKey | 'name' | 'castStoreys' | 'brickworkStoreys' | 'edgeProtection' | 'scaffold' | 'anchors';

/** The gaps of a form, in the order a person fills it: the name, the thirteen values, the four facts, the sheets. */
export function gapsOf(form: SpecForm): FormGap[] {
  const gaps: FormGap[] = [];
  if (form.name.trim().length < 2) gaps.push('name');
  for (const key of ROW_ORDER) {
    if (form[key].trim() === '' || ((key === 'baysX' || key === 'baysZ') && bayFigures(form[key]).includes(''))) gaps.push(key);
  }
  if (form.castStoreys.trim() === '') gaps.push('castStoreys');
  if (form.brickworkStoreys.trim() === '') gaps.push('brickworkStoreys');
  if (form.edgeProtection === '') gaps.push('edgeProtection');
  if (form.scaffold === '') gaps.push('scaffold');
  if (form.anchors.length === 0) gaps.push('anchors');
  return gaps;
}

/**
 * The form after a reading: every field the reading holds replaces the form's value; a value the drawing did not give keeps
 * what the person had typed (nothing, when nothing); the title becomes the name only while the name is empty.
 */
export function formOfReading(form: SpecForm, reading: DrawingReading): SpecForm {
  const next: SpecForm = { ...form };
  const missing = new Set<FieldKey>(reading.missing);
  for (const field of reading.fields) if (!missing.has(field.key)) next[field.key] = field.value;
  const title = plain(reading.title).trim().slice(0, 80);
  if (form.name.trim() === '' && title !== '') next.name = title;
  return next;
}

/**
 * The one rule of the blocked save: 'need' while a value still needs the person, else the first gap, else 'problem' when the
 * numbers do not make a building, else nothing, and the project can be saved.
 */
export function saveBlock(form: SpecForm, need: readonly FieldKey[], problem: string | undefined): { key: 'need' | FormGap | 'problem' } | undefined {
  if (need.length > 0) return { key: 'need' };
  const [gap] = gapsOf(form);
  if (gap !== undefined) return { key: gap };
  if (problem !== undefined) return { key: 'problem' };
  return undefined;
}

export class FormError extends Error {}

/** "3600, 4200 3600" in millimetres to [3.6, 4.2, 3.6] in metres. */
export function parseBays(text: string, what: string): number[] {
  const parts = text.split(/[\s,;]+/).filter(Boolean);
  if (parts.length === 0) throw new FormError(`${what}: enter at least one bay width in mm.`);
  return parts.map((p) => {
    const mm = Number(p);
    if (!Number.isFinite(mm) || mm <= 0) throw new FormError(`${what}: “${p}” is not a width in mm.`);
    return mm / 1000;
  });
}

function mm(text: string, what: string): number {
  const v = Number(text);
  if (text.trim() === '' || !Number.isFinite(v)) throw new FormError(`${what} must be a number in mm.`);
  return v / 1000;
}

function count(text: string, what: string): number {
  const v = Number(text);
  if (text.trim() === '' || !Number.isInteger(v) || v < 0) throw new FormError(`${what} must be a whole number.`);
  return v;
}

/** The spec the form describes. Throws a FormError or SpecError with a message to show. */
export function toSpec(form: SpecForm): FrameSpec {
  // A fault of the caller, which asks gapsOf first. Never shown.
  if (form.edgeProtection === '' || form.scaffold === '') throw new Error('toSpec needs a form with no gap.');
  const storeys = count(form.storeys, 'Number of storeys');
  if (storeys < 1 || storeys > 8) throw new FormError('Number of storeys must be between 1 and 8.');
  const spec: FrameSpec = {
    baysX: parseBays(form.baysX, 'Bays along the numbered grid'),
    baysZ: parseBays(form.baysZ, 'Bays along the lettered grid'),
    plinth: mm(form.plinth, 'Plinth height'),
    storeyHeights: Array.from({ length: storeys }, () => mm(form.storeyHeight, 'Storey height')),
    column: { x: mm(form.columnX, 'Column width'), z: mm(form.columnZ, 'Column depth') },
    beam: { width: mm(form.beamWidth, 'Beam width'), depth: mm(form.beamDepth, 'Beam depth') },
    slabThickness: mm(form.slab, 'Slab thickness'),
    wallThickness: 0.23,
    concreteGrade: form.concreteGrade.trim(),
    steelGrade: form.steelGrade.trim(),
    columnBars: form.columnBars.trim(),
    // The form does not ask for these three, and the sample project's bars are not this project's.
    columnTies: '',
    beamBars: '',
    slabBars: '',
    stage: {
      castStoreys: count(form.castStoreys, 'Storeys cast'),
      columnsAbove: form.columnsAbove,
      brickworkStoreys: count(form.brickworkStoreys, 'Storeys with brickwork'),
      edgeProtection: form.edgeProtection === 'yes',
      scaffold: form.scaffold,
      proppedBays: [],
    },
  };
  validateSpec(spec);
  return spec;
}

export function describeError(e: unknown): string {
  if (e instanceof FormError || e instanceof SpecError) return e.message;
  return e instanceof Error ? e.message : 'The numbers do not make a building.';
}

/** The four figures a column's main bars are written in: corner bars (how many, diameter in mm), then middle bars (how many, diameter). */
export type BarFigures = readonly [string, string, string, string];

export const NO_BARS: BarFigures = ['', '', '', ''];

const BAR_GROUP = /^(\d{1,2})\s*nos?\.?\s*(\d{1,2})\s*mm$/i;

/** '4 nos. 16 mm + 4 nos. 12 mm' as ['4', '16', '4', '12']; '8 nos. 20 mm' as ['8', '20', '', '']; no text as four empty figures; undefined for any other words: they are shown as written, never re-worded. */
export function barsFigures(text: string): BarFigures | undefined {
  const s = text.trim();
  if (s === '') return NO_BARS;
  const parts = s.split('+').map((p) => p.trim());
  if (parts.length > 2) return undefined;
  const groups = parts.map((p) => BAR_GROUP.exec(p));
  if (groups.some((g) => g === null)) return undefined;
  const [a, b] = groups;
  return [a?.[1] ?? '', a?.[2] ?? '', b?.[1] ?? '', b?.[2] ?? ''];
}

const BAR_FIGURE = /^[1-9]\d?$/;

/** The index (0 to 3) of the first figure that keeps the bars from being written: an empty or impossible figure of the first pair, or of a second pair that is half written; undefined when the four figures say a schedule line. */
export function barsGap(figures: BarFigures): number | undefined {
  const f = figures.map((x) => x.trim());
  if (!BAR_FIGURE.test(f[0] ?? '')) return 0;
  if (!BAR_FIGURE.test(f[1] ?? '')) return 1;
  if (f[2] === '' && f[3] === '') return undefined;
  if (!BAR_FIGURE.test(f[2] ?? '')) return 2;
  if (!BAR_FIGURE.test(f[3] ?? '')) return 3;
  return undefined;
}

/** The four figures as the product stores them: 'N nos. D mm + N nos. D mm', or 'N nos. D mm' when the second pair is empty; '' while `barsGap` names a figure. */
export function barsText(figures: BarFigures): string {
  if (barsGap(figures) !== undefined) return '';
  const [n1, d1, n2, d2] = figures.map((x) => x.trim());
  const first = `${n1} nos. ${d1} mm`;
  return n2 === '' ? first : `${first} + ${n2} nos. ${d2} mm`;
}

/** How many main bars the text states, for the dots of the column detail; undefined when it is not written as figures or is not complete. */
export function barsTotal(text: string): number | undefined {
  const f = barsFigures(text);
  if (!f || text.trim() === '' || barsGap(f) !== undefined) return undefined;
  return Number(f[0]) + (f[2] === '' ? 0 : Number(f[2]));
}

/** The cells of the concrete grade and of the steel grade (SPEC S8 item 5). */
export const CONCRETE_GRADES = ['M20', 'M25', 'M30', 'M35'] as const;
export const STEEL_GRADES = ['Fe 415', 'Fe 500', 'Fe 500D'] as const;

const bare = (s: string) => s.replace(/\s+/g, '').toLowerCase();

/** The cell that says the same as the text, spaces and case set aside ('m 25' is M25); undefined when no cell does. */
export function gradeOf(cells: readonly string[], text: string): string | undefined {
  return cells.find((c) => bare(c) === bare(text));
}

/** The cells a grade is chosen from: the list, and after it the grade the form holds when the list does not have it: a drawing that says M40 keeps M40. */
export function gradeCells(list: readonly string[], text: string): string[] {
  const own = text.trim();
  return own === '' || gradeOf(list, own) !== undefined ? [...list] : [...list, own];
}

/** How a bay with no figure yet is written in the form's text. parseBays refuses it, so a plan with an unwritten bay is never built. */
export const UNWRITTEN = '-';

/** The most bays a string holds (validateSpec, shared/frame.ts). */
export const MAX_BAYS = 12;

/** The most storeys (validateSpec). */
export const MAX_STOREYS = 8;

/** The bays of a string as the figures on it, one a bay: '3600, 4200' is ['3600', '4200']; an unwritten bay is ''; no text is one unwritten bay, because a string has at least one. */
export function bayFigures(text: string): string[] {
  const parts = text.split(/[\s,;]+/).filter(Boolean);
  return parts.length === 0 ? [''] : parts.map((p) => (p === UNWRITTEN ? '' : p));
}

/** The figures of a string as the form keeps them: joined by ', ', an empty figure as UNWRITTEN; '' when the string is one unwritten bay, so a blank form stays blank. Spaces, commas and semicolons inside a figure are dropped: they would split it in two. */
export function baysText(figures: readonly string[]): string {
  const f = figures.map((x) => x.replace(/[\s,;]+/g, ''));
  if (f.length <= 1 && (f[0] ?? '') === '') return '';
  return f.map((x) => (x === '' ? UNWRITTEN : x)).join(', ');
}

/** One more bay at the end of a string, its figure not written; the same text when the string has MAX_BAYS. */
export function addBay(text: string): string {
  const f = bayFigures(text);
  return f.length >= MAX_BAYS ? text : baysText([...f, '']);
}

/** The last bay taken off; the same text when the string has one bay. */
export function removeBay(text: string): string {
  const f = bayFigures(text);
  return f.length <= 1 ? text : baysText(f.slice(0, -1));
}

/** The storeys the section draws: the form's count when it is a whole number from 1 to MAX_STOREYS, else 1, the least a section can show. */
export function storeysDrawn(form: Pick<SpecForm, 'storeys'>): number {
  const n = Number(form.storeys);
  return form.storeys.trim() !== '' && Number.isInteger(n) && n >= 1 && n <= MAX_STOREYS ? n : 1;
}

/** The form as the drawing states it: the storey count is the one the section draws. Every other value is the form's own. What the drawing shows is what is saved. */
export function asDrawn(form: SpecForm): SpecForm {
  return { ...form, storeys: String(storeysDrawn(form)) };
}

export type FigureKind = 'bay' | 'storeyHeight' | 'plinth' | 'columnX' | 'columnZ' | 'beamWidth' | 'beamDepth' | 'slab';

/** The least and the most a figure may be, in millimetres: the limits validateSpec holds (shared/frame.ts). A test holds the two together. */
export const FIGURE_RANGE: Readonly<Record<FigureKind, readonly [number, number]>> = {
  bay: [1500, 12000],
  storeyHeight: [2400, 6000],
  plinth: [0, 2000],
  columnX: [200, 1200],
  columnZ: [200, 1200],
  beamWidth: [150, 800],
  beamDepth: [230, 1200],
  slab: [100, 300],
};

/** True when a figure is written and cannot be right: not a whole number, or outside its range. An empty figure is not wrong: it is not written yet. */
export function figureWrong(kind: FigureKind, text: string): boolean {
  const s = text.trim();
  if (s === '') return false;
  if (!/^\d+$/.test(s)) return true;
  const [least, most] = FIGURE_RANGE[kind];
  const v = Number(s);
  return v < least || v > most;
}

/** True when a count is written and cannot be right: not a whole number from least to most. */
export function countWrong(text: string, least: number, most: number): boolean {
  const s = text.trim();
  if (s === '') return false;
  if (!/^\d+$/.test(s)) return true;
  const v = Number(s);
  return v < least || v > most;
}

export interface ReadNote {
  lead?: string;
  text: string;
  /** Left as the reader wrote it, so it is set in English. */
  en: boolean;
}

const FIXED_NOTE = /^(The drawing is in feet and inches|The drawing does not say what|No units on the sheet)/;

/** What the reader said of the sheet as a whole, in the page's language: the fixed notes are written here, the rest stand as read. */
export function readNotes(notes: string[], units: DrawingReading['units'] | undefined, t: (en: string, hi: string) => string): ReadNote[] {
  return notes.map((note): ReadNote => {
    if (FIXED_NOTE.test(note) && units === 'ft-in') return { text: t('The drawing is in feet and inches. Every length was converted to millimetres.', 'ड्रॉइंग फ़ुट और इंच में है। हर नाप मिलीमीटर में बदली गई।'), en: false };
    if (FIXED_NOTE.test(note) && units === 'unknown') return { text: t('No units on the sheet. Read as millimetres.', 'शीट पर इकाई नहीं लिखी। मिलीमीटर मानकर पढ़ा।'), en: false };
    const nr = /^(?:Not read|The model could not read): ([\s\S]*)$/.exec(note);
    if (nr) return { lead: t('Not read', 'नहीं पढ़ा गया'), text: nr[1] ?? '', en: true };
    const db = /^(\d+) bay widths? along the (numbered|lettered) grid/.exec(note);
    if (db) {
      const g = db[2] === 'numbered' ? '1, 2, 3' : 'A, B, C';
      return { text: t(`${db[1]} bay${db[1] === '1' ? '' : 's'} not read on grid ${g}. Count the bays.`, `ग्रिड ${g} पर ${db[1]} बे नहीं पढ़ी गई। बे गिन लें।`), en: false };
    }
    return { text: note, en: true };
  });
}
