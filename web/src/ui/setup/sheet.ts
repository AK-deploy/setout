import type { Anchor, Project } from '../../../../shared/types';
import { WHERE, splitLabel } from '../../../../shared/words';
import type { Two } from './two';

/** The words of the printed QR sheet, English then Hindi. A sheet prints both whatever the page's language. */
export const SHEET_WORDS = {
  up: ['This way up', 'यह सिरा ऊपर'],
  fix: ['Fix it here', 'यहाँ लगाएँ'],
  how: ['How', 'कैसे'],
  howText: ['Flat, plumb, taped on all four edges. The code’s centre is the reference point.', 'सपाट, सीधी, चारों किनारों पर टेप से। कोड का केंद्र ही रेफ़रेंस पॉइंट है।'],
  use: ['Use', 'उपयोग'],
  useText: ['Scan from about 1 m, wait for “Locked”, then step back.', 'लगभग 1 m से स्कैन करें, “लॉक्ड” आने तक रुकें, फिर पीछे हटें।'],
  useDesk: ['Lay the sheet flat on a table and scan the code. Walk the phone round it.', 'शीट टेबल पर सपाट रखें और कोड स्कैन करें। फ़ोन को उसके चारों ओर घुमाएँ।'],
  bar: ['Print at 100%. This bar must measure 100 mm.', '100% पर प्रिंट करें। यह पट्टी 100 mm होनी चाहिए।'],
} as const satisfies Record<string, Two>;

/** The Hindi of the five fixing sentences of the built-in project, keyed by the English sentence as shared/demo.ts writes it. */
export const FIX_HI: Record<string, string> = {
  'On a stand at the site gate, 1.3 m above the ground': 'साइट गेट पर स्टैंड पर, ज़मीन से 1.3 m ऊपर',
  'On a stand by the material yard, 1.3 m above the ground': 'मटीरियल यार्ड के पास स्टैंड पर, ज़मीन से 1.3 m ऊपर',
  'On a stand by the rear compound wall, 1.3 m above the ground': 'पीछे की कंपाउंड वॉल के पास स्टैंड पर, ज़मीन से 1.3 m ऊपर',
  'On a bracket off the parapet of the next block’s terrace, looking down on the working slab': 'बगल के ब्लॉक की छत की पैरापेट पर ब्रैकेट पर, काम वाले स्लैब की ओर',
  'Flat on a table. The block stands on the page at 1:100.': 'टेबल पर सपाट। ब्लॉक पेज पर 1:100 में खड़ा है।',
};

/** The one place phrase the vocabulary's WHERE lacks. */
export const AT_HI: Record<string, string> = {
  'desk sheet, 1:100': 'डेस्क शीट, 1:100',
};

/** Where a sheet goes, as the label says it: the English with its Hindi, or the English alone when no Hindi exists. */
export function atWords(anchor: Anchor): [string] | Two {
  const where = splitLabel(anchor.label).where;
  const known: Readonly<Record<string, { hi: string }>> = WHERE;
  const hi = Object.prototype.hasOwnProperty.call(known, where) ? known[where]?.hi : Object.prototype.hasOwnProperty.call(AT_HI, where) ? AT_HI[where] : undefined;
  return hi === undefined ? [where] : [where, hi];
}

/** How the sheet is fixed: the sentence of the data, with its Hindi when there is one, else the English alone. */
export function fixWords(anchor: Anchor): [string] | Two {
  const hi = Object.prototype.hasOwnProperty.call(FIX_HI, anchor.where) ? FIX_HI[anchor.where] : undefined;
  return hi === undefined ? [anchor.where] : [anchor.where, hi];
}

/** "Printed 8 Dec 2026" and its Hindi, with Latin digits. */
export function printedWords(date: Date): Two {
  const en = date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const hi = date.toLocaleDateString('hi-IN-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
  return [`Printed ${en}`, `${hi} को प्रिंट हुई`];
}

/**
 * The desk sheet's geometry on the page: the footprint at the sheet's scale, in millimetres, and the distance from its
 * front edge down to the top edge of the code. The 20 mm is the 0.02 m of `anchorMatrix` in web/src/pose/arCamera.ts,
 * which places the model over the code in the live view. It must not change.
 */
export function deskLayout(project: Project, anchor: Anchor): { footprint: { width: number; depth: number }; gapMm: number } {
  const k = 1000 / anchor.scaleDown;
  const width = (project.gridX[project.gridX.length - 1] ?? 0) * k;
  const depth = (project.gridZ[project.gridZ.length - 1] ?? 0) * k;
  return { footprint: { width, depth }, gapMm: 20 };
}

/** Whether the page's own address is this computer's: the codes it prints then lead nowhere from a phone. */
export function isLocalHost(host: string): boolean {
  return /^(localhost|127\.|\[::1\])/.test(host);
}

/** "5 sheets" and its Hindi; "1 sheet" for one. */
export function countSheets(n: number): Two {
  return n === 1 ? ['1 sheet', '1 शीट'] : [`${n} sheets`, `${n} शीट`];
}

/** The sheet the address asks for, else the first. */
export function pageOf(anchors: readonly Anchor[], wanted: string | null): Anchor | undefined {
  return anchors.find((a) => a.id === wanted) ?? anchors[0];
}
