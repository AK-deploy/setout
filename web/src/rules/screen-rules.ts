// The text rules of the design (SPEC section 6) as pure functions over a parsed page.
// This file imports nothing from the product: it is the rules alone. A test file that
// uses it starts with `// @vitest-environment jsdom`, renders a screen as its own test
// renders it, and passes the markup (or the container) to these functions.
//
// Held here: rules 1 to 10 as far as a unit test can hold them on the words a screen
// renders. Not held here: the second half of rule 4 ("a comma followed by a verb form"
// is not mechanical), and everything about size, layout, colour and focus (those stay
// in the stylesheet lint and the browser tests).

export type Lang = 'en' | 'hi';

/** Grid marks, tags, levels, figures (SPEC 6): not words. */
export const MARK = /^[A-Z]{0,3}-?\d[\d.:+\-×]*[A-Za-z]{0,2}$/;
/** A letter, Latin or Devanagari. */
export const LETTER = /[A-Za-zऄ-हक़-ॡ]/;
/** What a sighted person does not read on the screen: screen-reader text, the paper copy of a page. */
export const NOT_SEEN = '.sr, script, style, template, title, desc, [hidden], .pr-print';

export function parse(markup: string): HTMLElement {
  const doc = new DOMParser().parseFromString(`<!doctype html><body>${markup}</body>`, 'text/html');
  return doc.body;
}

/**
 * The text a sighted person reads, one entry per text node, white space collapsed.
 * `without` is a selector for places left out. The values of aria-label, alt, title
 * and placeholder are attributes and are never text.
 */
export function seenTexts(root: ParentNode, without?: string): string[] {
  const clone = (root as unknown as Node).cloneNode(true) as ParentNode & Node;
  for (const el of Array.from(clone.querySelectorAll(NOT_SEEN))) el.remove();
  for (const sel of Array.from(clone.querySelectorAll('select'))) {
    const options = Array.from(sel.querySelectorAll('option'));
    options.forEach((o, i) => {
      if (i > 0 && !o.hasAttribute('selected')) o.remove();
    });
  }
  if (without) for (const el of Array.from(clone.querySelectorAll(without))) el.remove();
  const doc = clone.ownerDocument ?? document;
  const walker = doc.createTreeWalker(clone, NodeFilter.SHOW_TEXT);
  const out: string[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = (n.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (text) out.push(text);
  }
  return out;
}

const EDGE = /^[.,;:!?()[\]"'“”‘’।]+|[.,;:!?()[\]"'“”‘’।]+$/g;
function cut(token: string): string {
  return token.replace(EDGE, '');
}

/** SPEC 6, the definition above rule 1: a token with a letter, more than one character, not a mark. */
export function seenWords(root: ParentNode, without?: string): string[] {
  const words: string[] = [];
  for (const text of seenTexts(root, without)) {
    for (const raw of text.split(/\s+/)) {
      const token = cut(raw);
      if (LETTER.test(token) && token.length > 1 && !MARK.test(token)) words.push(token);
    }
  }
  return words;
}

/**
 * Rule 1, the numbers as written (seen words per screen; a person-sized budget).
 * Hindi may run 15 % over (see `allowed`).
 */
export const BUDGET = {
  s0: 2,
  s1First: 24,
  s1Returning: 14,
  s1PerJob: 9,
  s2: 12,
  s3: 26,
  s3PerFinding: 5,
  s4: 28,
  s5: 20,
  s6: 12,
  s6Camera: 8,
  s7: 32,
  s8: 26,
  checks: 8,
  checksPerCheck: 2,
  records: 6,
  sheetsPerSheet: 8,
  settings: 10,
} as const;

export function allowed(base: number, lang: Lang): number {
  return lang === 'hi' ? Math.ceil(base * 1.15) : base;
}

/** Rule 2: the words of every h1 and h2. Hidden ones are included (a hidden h1.sr is the screen's heading). */
export function headings(root: ParentNode): { h1: string[][]; h2: string[][] } {
  const words = (el: Element): string[] =>
    (el.textContent ?? '').split(/\s+/).filter((w) => LETTER.test(w));
  return {
    h1: Array.from(root.querySelectorAll('h1')).map(words),
    h2: Array.from(root.querySelectorAll('h2')).map(words),
  };
}

/** The one fixed headline rule 2 excepts. */
export const NEED_HEADLINE = /^\d+ of \d+ needs? a person$|^\d+ में से \d+ ख़ुद देखें$/;

/** Rule 3: where a label stands. */
export const LABEL =
  '.key, [role="radio"], [role="tab"], .lab, .fold-head, .ev-tab, .tb-title .t1, .tb-title .t2, label > span';

export function longLabels(root: ParentNode): string[] {
  const out: string[] = [];
  for (const el of Array.from(root.querySelectorAll(LABEL))) {
    const n = seenWords(el).length;
    if (n > 3) out.push(`"${(el.textContent ?? '').replace(/\s+/g, ' ').trim()}" (${n} words)`);
  }
  return out;
}

/**
 * Rule 4's places as the product names them: a finding's reason, the reason lines of a
 * unit answer, a failure with its reason, a notice, the measured page, a drafted or
 * quoted message, the Details sheets, paper, the scoreboard.
 */
export const SENTENCE_PLACES =
  '.why, .f-why, .u-why, .state, .notice, .notes-sheet, .notes, .msg, .rec, .a4, .sb, [role="alert"]';

/** Texts outside those places that end like a sentence and are not one of the fixed answers. */
export function sentences(root: ParentNode, fixed: readonly string[] = []): string[] {
  return seenTexts(root, SENTENCE_PLACES).filter((t) => /[.।?!]$/.test(t) && !fixed.includes(t));
}

/** Rule 6: nothing about the inside outside the Details sheets, the measured page, the scoreboard, paper, a drafted message. */
export const INSIDE: readonly RegExp[] = [
  /\b(claude|gemini|gpt|opus|sonnet|haiku)\b[-\w.]*/i,
  /\bseconds?\b/i,
  /₹/,
  /\btokens\b/i,
  /\bcalls\b/i,
  /\b0\.\d\d\b/,
  /two looks/i,
  /saw:/i,
  /rule table/i,
  /calibrat/i,
  /focal/i,
  /re-encod/i,
  /upload/i,
  /ने देखा:/,
  /नियम तालिका/,
  /दोनों जाँच/,
  /सेकंड/,
  /अपलोड/,
  /एनकोड/,
];

export function inside(
  root: ParentNode,
  places = '.rec, .notes-sheet, .notes, .sb, .a4, .msg',
): string[] {
  return seenTexts(root, places).filter((t) => INSIDE.some((re) => re.test(t)));
}

/** Rule 5: the retired sentence shapes, English and the Hindi the product wrote for them. */
export const RETIRED_SHAPES: readonly RegExp[] = [
  /never leaves/i,
  /is uploaded/i,
  /only the .* you send/i,
  /nothing is (saved|sent|kept)/i,
  /until you (save|send)/i,
  /first time on this/i,
  /so the camera can/i,
  /\btap an? /i,
  /to see its/i,
  /scan this with/i,
  /to open the same/i,
  /upload the .* or type/i,
  /sizes in mm/i,
  /\(photo, scan or pdf\)/i,
  /drag to/i,
  /pinch/i,
  /scroll to zoom/i,
  /not to scale/i,
  /print at 100/i,
  /\bwe /i,
  /\byour /i,
  /\bplease\b/i,
  /\bsimply\b/i,
  /\bjust /i,
  /seamless/i,
  /powered/i,
  // the owner's retired sentences (tells.md 1, 2, 5 and the first cut of the disclaimers)
  /not a sign.off/i,
  /sample data/i,
  /simulated site/i,
  /drawn by code/i,
  /not a survey/i,
  /either can be undone/i,
  /a person decides/i,
  // their Hindi, as the product wrote it before this round
  /फ़ोन से बाहर नहीं जाता/,
  /भेजने तक/,
  /सेव करने तक/,
  /टैप करें/,
  /अपलोड करें/,
  /नाप mm में/,
  /खींचें/,
  /स्क्रॉल करें/,
  /पैमाने पर नहीं/,
  /100% पर प्रिंट/,
  /मंज़ूरी नहीं/,
  /सैंपल डेटा/,
  /बनावटी/,
  /कोड से बनी/,
  /सर्वे नहीं/,
  /दोनों बदले जा सकते हैं/,
  /फ़ैसला इंसान करता है/,
];

export function retired(text: string): RegExp[] {
  return RETIRED_SHAPES.filter((re) => re.test(text));
}

export function retiredOn(
  root: ParentNode,
  places = '.notes-sheet, .notes, .rec, .msg, .a4, .sb',
): string[] {
  return seenTexts(root, places).filter((t) => retired(t).length > 0);
}

/** Rule 8: a placeholder is at most two words and not a sentence. */
export function longPlaceholders(root: ParentNode): string[] {
  const out: string[] = [];
  for (const el of Array.from(root.querySelectorAll('[placeholder]'))) {
    const p = (el.getAttribute('placeholder') ?? '').trim();
    if (p.split(/\s+/).filter(Boolean).length > 2 || /[.।?!]$/.test(p)) out.push(p);
  }
  return out;
}

/** Rule 9: Latin that may stand on a Hindi screen. */
export const LATIN_OK: readonly RegExp[] = [
  MARK,
  /^(mm|cm|m|c\/c|kg|nos\.?|QR|PO|IS|SHA-256|MCP|JSON|WhatsApp|Setou[t]|P6|3D|Fe|M\d+|[A-Z]\d*)$/,
];

/**
 * Latin tokens on a Hindi screen. Text marked lang="en", a message and the Details are
 * left out; `names` are the job, place and product names, the buyer's own labels and
 * standards, which a test passes in.
 */
export function latinInHindi(root: ParentNode, names: readonly string[] = []): string[] {
  const nameWords = new Set(names.flatMap((n) => n.split(/\s+/)).map(cut));
  const out: string[] = [];
  for (const text of seenTexts(root, '[lang="en"], .msg, .rec')) {
    for (const raw of text.split(/\s+/)) {
      const token = cut(raw);
      if (!/[A-Za-z]/.test(token)) continue;
      if (LATIN_OK.some((re) => re.test(token))) continue;
      if (nameWords.has(token)) continue;
      out.push(token);
    }
  }
  return out;
}

function openingTag(el: Element): string {
  const html = el.outerHTML;
  const end = html.indexOf('>');
  return (end < 0 ? html : html.slice(0, end + 1)).slice(0, 120);
}

/** Rule 10: every picture and every pictogram has a real name, or is hidden from the screen reader. */
export function unnamed(root: ParentNode): string[] {
  const bad = new Set<Element>();
  for (const svg of Array.from(root.querySelectorAll('svg'))) {
    if (svg.getAttribute('aria-hidden') === 'true') continue;
    if (svg.getAttribute('role') === 'img' && (svg.getAttribute('aria-label') ?? '').trim()) continue;
    if (svg.getAttribute('role') === 'presentation') continue;
    const parent = svg.parentElement;
    if (parent && (parent.closest('[aria-hidden="true"]') || parent.closest('svg'))) continue;
    bad.add(svg);
  }
  for (const el of Array.from(root.querySelectorAll('[role="img"], img'))) {
    const label = (el.getAttribute('aria-label') ?? '').trim();
    if (label) continue;
    if (el.tagName.toLowerCase() === 'img' && el.hasAttribute('alt')) continue;
    bad.add(el);
  }
  for (const el of Array.from(root.querySelectorAll('span[aria-label], p[aria-label], div[aria-label], i[aria-label], b[aria-label]'))) {
    if (!el.hasAttribute('role')) bad.add(el);
  }
  return Array.from(bad).map(openingTag);
}

/** Rule 7, the part a test can hold: how many texts are exactly the unit (on S8 it stands once, in the title block). */
export function unitsTwice(root: ParentNode, unit = 'mm'): number {
  return seenTexts(root).filter((t) => t === unit).length;
}

export interface Over {
  words: number;
  why: string;
}

/**
 * A screen over its budget is never hidden: it is either a failing test or a named
 * entry with its reason. Returns the failure, or undefined.
 */
export function checkBudget(
  name: string,
  count: number,
  limit: number,
  over: Readonly<Record<string, Over>>,
): string | undefined {
  const entry = over[name];
  if (count <= limit) {
    return entry
      ? `${name}: listed as over its budget but is within it (${count} of ${limit}); delete the entry`
      : undefined;
  }
  if (!entry || count > entry.words) return `${name}: ${count} seen words, the budget is ${limit}`;
  return undefined;
}
