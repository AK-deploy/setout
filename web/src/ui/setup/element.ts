import type { CheckRun } from '../../../../shared/api';
import { confidenceBand, type Finding, reviewOrder, STATUS_LABEL } from '../../../../shared/findings';
import type { BuildingElement } from '../../../../shared/types';
import { CONFIDENCE_BAND_TEXT, STATUS_HI } from '../status-words';
import type { Two } from './two';

/** The four schedule values the model viewer shows first; the rest are behind a details line. */
export const FIRST_PROPS = ['Size', 'Main bars', 'Concrete', 'Steel'] as const;

/** The label of each schedule key the product's data uses. A key that is not here is shown as the data has it. */
export const PROP_WORDS: Record<string, Two> = {
  Size: ['Size', 'साइज़'],
  'Main bars': ['Main bars', 'मेन बार'],
  Concrete: ['Concrete', 'कंक्रीट'],
  Steel: ['Steel', 'स्टील'],
  Ties: ['Ties', 'टाई'],
  'Clear cover': ['Clear cover', 'क्लियर कवर'],
  'Top level': ['Top level', 'टॉप लेवल'],
  Grid: ['Grid', 'ग्रिड'],
  Span: ['Span', 'स्पैन'],
  Bay: ['Bay', 'बे'],
  Thickness: ['Thickness', 'मोटाई'],
  Height: ['Height', 'ऊँचाई'],
  Width: ['Width', 'चौड़ाई'],
  Projection: ['Projection', 'बाहर निकला हिस्सा'],
  'Lift height': ['Lift height', 'लिफ़्ट की ऊँचाई'],
  'Top rail height': ['Top rail height', 'ऊपरी रेल की ऊँचाई'],
  'Toe board': ['Toe board', 'टो बोर्ड'],
  Spacing: ['Spacing', 'दूरी'],
  Opening: ['Opening', 'खुला हिस्सा'],
  Bars: ['Bars', 'सरिया'],
  Stirrups: ['Stirrups', 'स्टिरप'],
  'Lap length': ['Lap length', 'लैप की लंबाई'],
  Type: ['Type', 'प्रकार'],
  'Mid rail': ['Mid rail', 'बीच की रेल'],
  Masonry: ['Masonry', 'चिनाई'],
  Deck: ['Deck', 'डेक'],
  Bracing: ['Bracing', 'ब्रेसिंग'],
  Props: ['Props', 'सपोर्ट'],
  'Tied to structure': ['Tied to structure', 'ढाँचे से बँधा'],
  'Working platform': ['Working platform', 'काम का प्लेटफ़ॉर्म'],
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
const NOT_MEASURED: Two = ['Position and size not measured.', 'जगह और साइज़ नापे नहीं गए।'];

/** The sentence under "Last check". A failed check has none here: the screen shows the failure itself. */
export function lastCheckWords(last: LastCheck): Two | undefined {
  if (last.kind === 'failed') return undefined;
  if (last.kind === 'none') return NO_CHECK;
  if (last.kind === 'noModel') return NO_MODEL;
  if (last.kind === 'notIn') return NOT_IN;
  const f = last.finding;
  const out: Two = [STATUS_LABEL[f.status], STATUS_HI[f.status]];
  if (f.status === 'not_assessed') return [`${out[0]}.`, `${out[1]}।`];
  const [bandEn, bandHi] = CONFIDENCE_BAND_TEXT[confidenceBand(f.confidence)];
  const v = f.confidence.toFixed(2);
  const en = `${out[0]}, confidence ${bandEn} ${v}.`;
  const hi = `${out[1]}, भरोसा ${bandHi} ${v}।`;
  return f.status === 'as_designed' ? [`${en} ${NOT_MEASURED[0]}`, `${hi} ${NOT_MEASURED[1]}`] : [en, hi];
}
