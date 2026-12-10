import type { CheckRun } from '../../../../shared/api';
import { type Finding, reviewOrder, STATUS_LABEL } from '../../../../shared/findings';
import type { BuildingElement } from '../../../../shared/types';
import { elementName, splitLabel, whereText, WORDS } from '../../../../shared/words';
import { secondLookWords, STATUS_HI } from '../status-words';
import type { Two } from './two';

/** The four schedule values the model viewer shows first; the rest are behind a details line. */
export const FIRST_PROPS = ['Size', 'Main bars', 'Concrete', 'Steel'] as const;

/** The label of each schedule key the product's data uses. A key that is not here is shown as the data has it. */
export const PROP_WORDS: Record<string, Two> = {
  Size: ['Size', 'साइज़'],
  'Main bars': ['Main bars', 'मुख्य सरिया'],
  Concrete: ['Concrete', 'कंक्रीट'],
  Steel: ['Steel', 'स्टील'],
  Ties: ['Ties', 'टाई'],
  'Clear cover': ['Clear cover', 'कवर'],
  'Top level': ['Top level', 'टॉप लेवल'],
  Grid: ['Grid', 'ग्रिड'],
  Span: ['Span', 'स्पैन'],
  Bay: ['Bay', 'बे'],
  Thickness: ['Thickness', 'मोटाई'],
  Height: ['Height', 'ऊँचाई'],
  Width: ['Width', 'चौड़ाई'],
  Projection: ['Projection', 'बाहर निकला'],
  'Lift height': ['Lift height', 'लिफ़्ट'],
  'Top rail height': ['Top rail height', 'ऊपरी रेल की ऊँचाई'],
  'Toe board': ['Toe board', 'टो बोर्ड'],
  Spacing: ['Spacing', 'दूरी'],
  Opening: ['Opening', 'खुला भाग'],
  Bars: ['Bars', 'सरिया'],
  Stirrups: ['Stirrups', 'स्टिरप'],
  'Lap length': ['Lap length', 'लैप की लंबाई'],
  Lap: ['Lap', 'लैप'],
  Length: ['Length', 'लंबाई'],
  Mortar: ['Mortar', 'मसाला'],
  Type: ['Type', 'किस्म'],
  'Mid rail': ['Mid rail', 'बीच की रेल'],
  Masonry: ['Masonry', 'चिनाई'],
  Deck: ['Deck', 'डेक'],
  Bracing: ['Bracing', 'ब्रेसिंग'],
  Props: ['Props', 'सपोर्ट'],
  'Tied to structure': ['Tied to structure', 'ढाँचे से बँधा'],
  'Working platform': ['Working platform', 'प्लेटफ़ॉर्म'],
};

const has = (key: string): boolean => Object.prototype.hasOwnProperty.call(PROP_WORDS, key);

/** The label of a schedule key in the chosen language; a key with no words is shown as the data has it. */
export function propLabel(key: string, lang: 'en' | 'hi'): string {
  return has(key) ? PROP_WORDS[key]![lang === 'hi' ? 1 : 0] : key;
}

/** The rows of the element's panel: the four first values that are present, and the rest behind them. Rows with no value are left out. */
export function panelRows(element: BuildingElement): { first: [string, string][]; rest: [string, string][] } {
  const rows: [string, string][] = [...Object.entries(element.props).map(([k, v]): [string, string] => [k, String(v)]), ['Grid', element.grid]];
  const present = rows.filter(([, v]) => v.trim() !== '');
  const first: [string, string][] = [];
  for (const key of FIRST_PROPS) {
    const row = present.find(([k]) => k === key);
    if (row) first.push(row);
  }
  if (first.length === 0) return { first: present, rest: [] };
  return { first, rest: present.filter(([k]) => !first.some(([f]) => f === k)) };
}

/** What the entry draws or letters elsewhere, so no row repeats it: the size and thickness are the section, the grades are the two symbol rows, the level is in the tag and on the staff. */
export const DRAWN_PROPS: readonly string[] = ['Size', 'Thickness', 'Concrete', 'Steel', 'Top level'];

export const SYMBOL_WORDS: Record<'Concrete' | 'Steel', Two> = { Concrete: ['Concrete', 'कंक्रीट'], Steel: ['Steel', 'स्टील'] };

/** The two grades as symbol rows, then every other value the data holds, ruled, in the data's order. A row with no value is left out. */
export function entryRows(element: Pick<BuildingElement, 'props'>): { symbols: { key: 'Concrete' | 'Steel'; value: string }[]; rows: [string, string][] } {
  const symbols: { key: 'Concrete' | 'Steel'; value: string }[] = [];
  for (const key of ['Concrete', 'Steel'] as const) {
    const value = String(element.props[key] ?? '').trim();
    if (value !== '') symbols.push({ key, value });
  }
  const rows: [string, string][] = [];
  for (const [key, value] of Object.entries(element.props)) {
    if (DRAWN_PROPS.includes(key)) continue;
    if (String(value ?? '').trim() === '') continue;
    rows.push([key, String(value)]);
  }
  return { symbols, rows };
}

/** A value in Hindi units, as it is spoken. Grades, figures and units such as mm and c/c stay as the data writes them. */
export function valueHi(value: string): string {
  return String(value)
    .replace(/(\d+) nos\. (\d+) mm top, (\d+) nos\. (\d+) mm bottom/, 'ऊपर $1 नग $2 mm, नीचे $3 नग $4 mm')
    .replace(/nos\./g, 'नग')
    .replace(/near joints/, 'जोड़ के पास')
    .replace(/both ways/, 'दोनों ओर')
    .replace(/Fired clay brick/, 'पकी ईंट')
    .replace(/Window/, 'खिड़की')
    .replace(/None/, 'नहीं');
}

export function valueText(value: string, lang: 'en' | 'hi'): string {
  return lang === 'hi' ? valueHi(value) : value;
}

/** A long value wraps between its terms, never inside one. */
export function terms(value: string): string[] {
  return value.split(/(?<=\+) |(?<=,) /);
}

/** The storeys that occur among the elements, lowest first. */
export function floorsOf(elements: readonly BuildingElement[]): number[] {
  return [...new Set(elements.map((e) => e.storey))].sort((a, b) => a - b);
}

/** "G" for the ground storey, else its number. */
export function floorName(storey: number): string {
  return storey === 0 ? 'G' : String(storey);
}

export function onFloor(floor: number | 'all'): (el: BuildingElement) => boolean {
  return (el) => floor === 'all' || el.storey === floor;
}

export type LastCheck =
  | { kind: 'none' }
  | { kind: 'failed'; failure: unknown }
  | { kind: 'noModel' }
  | { kind: 'notIn' }
  | { kind: 'finding'; finding: Finding };

/** What the last check said about one element: its worst finding, or why there is none. */
export function lastCheckOf(run: CheckRun | undefined, failure: unknown, elementId: string): LastCheck {
  if (failure !== undefined && failure !== null) return { kind: 'failed', failure };
  if (!run) return { kind: 'none' };
  if (run.mode === 'standin') return { kind: 'noModel' };
  const own = run.findings.filter((f) => f.elementId === elementId);
  const worst = reviewOrder(own)[0];
  return worst ? { kind: 'finding', finding: worst } : { kind: 'notIn' };
}

const NO_CHECK: Two = ['No check has been run on this model from this browser.', 'इस ब्राउज़र से इस मॉडल की कोई जाँच नहीं हुई है।'];
const NO_MODEL: Two = ['No AI model is connected. Nothing looked at this picture.', 'कोई AI मॉडल नहीं जुड़ा है। इस तस्वीर को किसी ने नहीं देखा।'];
const NOT_IN: Two = ['Not in the last check.', 'पिछली जाँच में नहीं था।'];

/** The sentence under "Last check". A failed check has none here: the screen shows the failure itself. */
export function lastCheckWords(last: LastCheck): Two | undefined {
  if (last.kind === 'failed') return undefined;
  if (last.kind === 'none') return NO_CHECK;
  if (last.kind === 'noModel') return NO_MODEL;
  if (last.kind === 'notIn') return NOT_IN;
  const f = last.finding;
  if (f.status === 'as_designed') return [WORDS.passSeen.en, WORDS.passSeen.hi];
  const out: Two = [STATUS_LABEL[f.status], STATUS_HI[f.status]];
  const looks = secondLookWords(f);
  if (!looks) return [`${out[0]}.`, `${out[1]}।`];
  const bare = (text: string): string => text.replace(/[.।]$/, '');
  return [`${out[0]}. ${bare(looks[0])}.`, `${out[1]}। ${bare(looks[1])}।`];
}

export interface LastMark {
  n: number;
  kind: 'nb' | 'cj' | 'ok';
  word: Two;
  /** a pass: the eye stands between the plate and the word */
  eye: boolean;
}

/** The last check on one part as a plate and a word. Nothing is claimed for a part that was not assessed or not checked. */
export function lastMark(last: LastCheck): LastMark | undefined {
  if (last.kind !== 'finding') return undefined;
  const { n, status } = last.finding;
  if (status === 'missing' || status === 'shifted' || status === 'different') return { n, kind: 'nb', word: [STATUS_LABEL[status], STATUS_HI[status]], eye: false };
  if (status === 'cannot_judge') return { n, kind: 'cj', word: [STATUS_LABEL[status], STATUS_HI[status]], eye: false };
  if (status === 'as_designed') return { n, kind: 'ok', word: [WORDS.seenBuilt.en, WORDS.seenBuilt.hi], eye: true };
  return undefined;
}

/** The name a screen reader says for a part: its kind and grid, its place, and the last check when there is one. */
export function partName(element: Pick<BuildingElement, 'kind' | 'label'>, lang: 'en' | 'hi', mark?: LastMark): string {
  const { what, where } = splitLabel(element.label);
  const name = [elementName(element.kind, what, lang), whereText(where, lang)].filter((s) => s !== '').join(', ');
  return mark ? `${name}, ${mark.n} ${mark.word[lang === 'hi' ? 1 : 0]}` : name;
}

/** Two parts with the same signature have the same ruling and labels, so a pick swaps values in place. */
export function entrySig(element: Pick<BuildingElement, 'kind' | 'props'>, mark: LastMark | undefined): string {
  const { symbols, rows } = entryRows(element);
  return [element.kind, mark ? 'L' : '-', symbols.map((s) => s.key).join(','), rows.map(([k]) => k).join(',')].join('|');
}
