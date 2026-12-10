/// <reference types="node" />
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LEGACY_CSS, OLD_MARK, ROOT, SYSTEM_CSS, TOKENS_CSS, cssFiles, readTokens } from './design-md';

/**
 * The style lint, run by `npm test`. The old rules read legacy.css and every area sheet whose first line is the old-look mark
 * (the screens not yet redrawn); the rules for the new language follow in the block 'the drawing sheets'. Both read the
 * component sources too, and fail on what the design forbids: a colour outside
 * the five, a shadow, a gradient, a pill or a bar down one side, text under the floors, capital styling or tracking, a
 * second family, a control under 48 px, an opacity tint, motion that lasts or never stops, and a screen area's CSS that
 * reaches outside its own classes. The rules live in this file; docs/DESIGN.md is not read.
 *
 * Every rule is a function `(decls: Decl[]) => string[]` that returns the offending lines as
 * `file: selector { prop: value }`, so the self-test at the end can run it on a small sample.
 */

interface Decl {
  file: string;
  selector: string;
  selectors: string[];
  prop: string;
  value: string;
  rule: number;
  inPrint: boolean;
  inRoot: boolean;
  inReducedMotion: boolean;
  inMotionWanted: boolean;
  inKeyframes: boolean;
  inFontFace: boolean;
}

/** Split on commas that are not inside parentheses, brackets or quotes (the rule's selector list). */
function splitSelectors(selector: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote = '';
  let start = 0;
  for (let i = 0; i < selector.length; i += 1) {
    const ch = selector[i]!;
    if (quote) {
      if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(' || ch === '[') depth += 1;
    else if (ch === ')' || ch === ']') depth -= 1;
    else if (ch === ',' && depth === 0) {
      parts.push(selector.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(selector.slice(start));
  return parts.map((p) => p.trim()).filter((p) => p.length > 0);
}

/** A flat list of declarations. A declaration's `selector` is the innermost header; at-rule headers are tracked as flags. */
function parseCss(css: string, file: string): Decl[] {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out: Decl[] = [];
  const headers: { text: string; id: number }[] = [];
  let nextId = 1;
  let buf = '';
  let depthParen = 0;
  let quote = '';
  const flush = () => {
    const text = buf.trim();
    buf = '';
    if (!text) return;
    const at = text.indexOf(':');
    if (at < 0) return;
    const top = headers[headers.length - 1];
    const rule = (top?.text ?? '').replace(/\s+/g, ' ');
    out.push({
      file,
      selector: rule,
      selectors: rule.startsWith('@') ? [rule] : splitSelectors(rule),
      prop: text.slice(0, at).trim(),
      value: text.slice(at + 1).trim().replace(/\s+/g, ' '),
      rule: top?.id ?? 0,
      inPrint: headers.some((h) => /^@media[^{]*\bprint\b/.test(h.text)),
      inRoot: rule === ':root',
      inReducedMotion: headers.some((h) => /^@media[^{]*prefers-reduced-motion:\s*reduce/.test(h.text)),
      inMotionWanted: headers.some((h) => /^@media[^{]*prefers-reduced-motion:\s*no-preference/.test(h.text)),
      inKeyframes: headers.some((h) => /^@(-webkit-)?keyframes\b/.test(h.text)),
      inFontFace: headers.some((h) => /^@font-face\b/.test(h.text)),
    });
  };
  for (const ch of clean) {
    if (quote) {
      buf += ch;
      if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      buf += ch;
      continue;
    }
    if (ch === '(') depthParen += 1;
    if (ch === ')') depthParen -= 1;
    if (ch === '{' && depthParen === 0) {
      headers.push({ text: buf.trim(), id: nextId });
      nextId += 1;
      buf = '';
    } else if (ch === '}' && depthParen === 0) {
      flush();
      headers.pop();
    } else if (ch === ';' && depthParen === 0) {
      flush();
    } else {
      buf += ch;
    }
  }
  return out;
}

const rel = (file: string) => relative(ROOT, file).split('\\').join('/');
const tokens = readTokens();
const where = (d: Decl) => `${d.file}: ${d.selector} { ${d.prop}: ${d.value} }`;

const allSheets = cssFiles().map((file) => ({ file: rel(file), css: readFileSync(file, 'utf8') }));
/** The sheets still drawn in the old look: legacy.css and every area sheet whose first line is the old-look mark. The rules of this block are the old look's and read only these. */
const sheets = allSheets.filter((s) => s.css.startsWith(OLD_MARK));
const decls: Decl[] = sheets.flatMap((s) => parseCss(s.css, s.file));
const TOKENS_FILE = rel(TOKENS_CSS);
const SYSTEM_FILE = rel(SYSTEM_CSS);
const LEGACY_FILE = rel(LEGACY_CSS);
const tokenDecls = parseCss(readFileSync(TOKENS_CSS, 'utf8'), TOKENS_FILE);
const systemDecls = parseCss(readFileSync(SYSTEM_CSS, 'utf8'), SYSTEM_FILE);

/** The sheets of the new language: tokens.css above its old names, system.css, and every area sheet without the old-look mark. */
const OLD_NAMES = '/* ---------- old names';
const newSheets = allSheets
  .filter((s) => !s.css.startsWith(OLD_MARK))
  .map((s) => (s.file === TOKENS_FILE && s.css.includes(OLD_NAMES) ? { ...s, css: s.css.slice(0, s.css.indexOf(OLD_NAMES)) } : s));
const newDecls: Decl[] = newSheets.flatMap((s) => parseCss(s.css, s.file));
const inStyles = (d: Decl) => d.file.startsWith('web/src/styles/');

/** Resolve `var(--x)` against the :root of tokens.css, so `min-height: var(--touch)` reads as 48px. */
function resolveVars(value: string): string {
  let out = value;
  for (let i = 0; i < 4; i += 1) {
    const next = out.replace(/var\(--([a-z0-9-]+)\)/g, (m, name: string) => tokens[name] ?? m);
    if (next === out) break;
    out = next;
  }
  return out;
}

/** A length in CSS px. Handles px, rem (16), pt (4/3) and mm (a size on paper); undefined for anything it cannot resolve. */
function toPx(value: string): number | undefined {
  const m = /^(-?\d*\.?\d+)(px|rem|pt|mm)?$/.exec(resolveVars(value).replace(/\s*!important$/, '').trim());
  if (!m || m[1] === undefined) return undefined;
  const n = Number(m[1]);
  switch (m[2]) {
    case 'rem':
      return n * 16;
    case 'pt':
      return (n * 4) / 3;
    case 'mm':
      return (n * 96) / 25.4;
    case 'px':
      return n;
    default:
      return n === 0 ? 0 : undefined;
  }
}

/** Quoted strings and url(...) hold text and addresses, not colours or lengths. */
const bare = (value: string) => value.replace(/"[^"]*"|'[^']*'/g, '""').replace(/url\([^)]*\)/g, 'url()');
const noImportant = (value: string) => value.replace(/\s*!important$/, '').trim();

/** The selector without the groups that only narrow it, so `:not(.wide *)` is not read as being inside `.wide`. */
const plainSelector = (sel: string) => sel.replace(/:not\([^)]*\)/g, '');
const hasWide = (sel: string) => /\.wide(?![\w-])/.test(plainSelector(sel));
const hasHindi = (sel: string) => /:lang\(hi\)|\[lang=["']?hi["']?\]/.test(plainSelector(sel));
/** A rule whose selector carries the class `a4` is a sheet of paper. */
const isPaper = (sel: string) => /\.a4(?![\w-])/.test(sel);
const hasClass = (sel: string, names: string) => new RegExp(`\\.(${names})(?![\\w-])`).test(sel);

/** The last compound of a selector, without its attribute and pseudo parts. */
function lastCompound(sel: string): string {
  const stripped = plainSelector(sel).replace(/\[[^\]]*\]/g, '').replace(/::?[\w-]+(\([^)]*\))?/g, '').trim();
  const parts = stripped.split(/\s*[>+~]\s*|\s+/).filter(Boolean);
  return parts[parts.length - 1] ?? '';
}

// ---------------------------------------------------------------------------------------------------------------------
// The rules. Each returns the offending lines.
// ---------------------------------------------------------------------------------------------------------------------

/** A colour is written only inside `:root` of tokens.css. */
function colourOutsideTokens(ds: Decl[]): string[] {
  const fn = /(^|[^\w-])(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color-mix)\(|#[0-9a-f]{3,8}(?![\w-])/i;
  return ds.filter((d) => fn.test(bare(d.value)) && !(d.file === TOKENS_FILE && d.inRoot)).map(where);
}

/** Colour keywords, by word. A name that ends or starts with a base colour word (lightgray, whitesmoke) counts too. */
const COLOUR_BASES = ['white', 'black', 'red', 'green', 'blue', 'grey', 'gray', 'silver', 'yellow', 'orange', 'purple', 'magenta', 'cyan', 'pink', 'brown', 'navy', 'teal'];
const COLOUR_EXTRA = new Set(['gold', 'lime', 'maroon', 'olive', 'aqua', 'fuchsia', 'violet', 'indigo', 'beige', 'coral', 'salmon', 'crimson', 'khaki', 'orchid', 'plum', 'azure', 'ivory', 'lavender', 'turquoise', 'tomato', 'chocolate', 'sienna', 'wheat', 'tan', 'rebeccapurple']);
const COLOUR_PROPS = /^(color|background|background-color|border(-[a-z-]+)?|outline(-[a-z-]+)?|fill|stroke|text-decoration-color|caret-color|accent-color)$/;
function isColourWord(word: string): boolean {
  if (COLOUR_EXTRA.has(word)) return true;
  return COLOUR_BASES.some((b) => word === b || word.startsWith(b) || word.endsWith(b));
}
function colourByWord(ds: Decl[]): string[] {
  return ds
    .filter((d) => COLOUR_PROPS.test(d.prop))
    .filter((d) => {
      const words = bare(d.value).replace(/var\([^)]*\)/g, ' ').toLowerCase().match(/[a-z]+/g) ?? [];
      return words.some(isColourWord);
    })
    .map(where);
}

function shadows(ds: Decl[]): string[] {
  return ds
    .filter(
      (d) =>
        (/^(-webkit-)?(box|text)-shadow$/.test(d.prop) && noImportant(d.value) !== 'none') ||
        (/^(-webkit-)?(backdrop-)?filter$/.test(d.prop) && /drop-shadow\(/i.test(d.value)),
    )
    .map(where);
}

function gradients(ds: Decl[]): string[] {
  return ds.filter((d) => /gradient\(/i.test(d.value)).map(where);
}

const RADIUS_OK = new Set(['0', '0px', '4px', '8px', 'var(--radius)']);
function pills(ds: Decl[]): string[] {
  return ds
    .filter((d) => /^border(-(top|bottom)-(left|right)|-(start|end)-(start|end))?-radius$/.test(d.prop))
    .filter((d) => (noImportant(d.value).match(/var\([^)]*\)|[^\s/]+/g) ?? []).some((part) => !RADIUS_OK.has(part)))
    .map(where);
}

/** No bar down one side: a border on one side, or a thin full-height strip drawn by ::before or ::after. */
function sideBars(ds: Decl[]): string[] {
  const rules = new Map<number, Decl[]>();
  for (const d of ds) rules.set(d.rule, [...(rules.get(d.rule) ?? []), d]);
  const zero = (v: string | undefined) => v !== undefined && /^0(px)?$/.test(noImportant(v));
  const get = (group: Decl[], prop: string) => group.find((d) => d.prop === prop)?.value;
  const out: string[] = [];
  for (const group of rules.values()) {
    // A triangle (width 0, height 0, borders making the shape) is not a bar: `.mark` and `.more summary::before`.
    const triangle = zero(get(group, 'width')) && zero(get(group, 'height'));
    if (!triangle) {
      for (const d of group) if (/^border-(left|right|inline-start|inline-end)(-|$)/.test(d.prop)) out.push(where(d));
    }
    const first = group[0];
    if (first && first.selectors.some((s) => /::?(before|after)$/.test(s))) {
      const width = toPx(get(group, 'width') ?? '');
      const full = get(group, 'height') !== undefined && noImportant(get(group, 'height')!) === '100%';
      const both = zero(get(group, 'top')) && zero(get(group, 'bottom'));
      if (width !== undefined && width >= 2 && width <= 8 && (full || both)) out.push(`${first.file}: ${first.selector} { width: ${get(group, 'width')}; a full-height strip }`);
    }
  }
  return out;
}

/**
 * The text floors. Phone Latin 17 px, phone Devanagari 18 px, the wide frame 16 px. Two drawn letterings are named
 * exceptions, each with its reason: `.keyplan text` is the key plan's letters on a thumbnail (15 px, FINAL-DIRECTION fix 12) and
 * `.chain text` is the dimension chain's figures on the wide reader (16 px). A page of paper (`.a4`) and print are not checked.
 */
const DRAWN_LETTERING: [RegExp, number][] = [
  [/(^|\s)\.keyplan text$/, 15],
  [/(^|\s)\.chain text$/, 16],
];
function floorFor(sel: string): number {
  for (const [re, floor] of DRAWN_LETTERING) if (re.test(sel.trim())) return floor;
  if (hasWide(sel)) return 16;
  if (hasHindi(sel)) return 18;
  return 17;
}
function textFloors(ds: Decl[]): string[] {
  const out: string[] = [];
  for (const d of ds) {
    if (d.inPrint) continue;
    if (d.prop === 'font') {
      if (noImportant(d.value) !== 'inherit') out.push(`${where(d)} (a font shorthand may only be inherit)`);
      continue;
    }
    if (/^--fs-/.test(d.prop)) {
      const px = toPx(d.value);
      const floors = d.selectors.filter((s) => !isPaper(s)).map(floorFor);
      const floor = Math.max(0, ...floors);
      if (floors.length > 0 && (px === undefined || px < floor - 1e-9)) out.push(`${where(d)} (under ${floor}px or not a length)`);
      continue;
    }
    if (d.prop !== 'font-size') continue;
    const figures = [...bare(d.value).matchAll(/(\d*\.?\d+)(px|rem)\b/g)].map((m) => Number(m[1]) * (m[2] === 'rem' ? 16 : 1));
    if (figures.length === 0) continue;
    const small = d.selectors.filter((s) => !isPaper(s)).filter((s) => figures.some((f) => f < floorFor(s) - 1e-9));
    if (small.length > 0) out.push(`${where(d)} (under the floor of ${Math.max(...small.map(floorFor))}px)`);
  }
  return out;
}

function capitals(ds: Decl[]): string[] {
  return ds
    .filter(
      (d) =>
        (d.prop === 'text-transform' && noImportant(d.value) !== 'none') ||
        (/^font-variant(-caps)?$/.test(d.prop) && /small-caps|all-small-caps|petite-caps|unicase/.test(d.value)) ||
        (d.prop === 'letter-spacing' && !/^(0|0px|normal)$/.test(noImportant(d.value))),
    )
    .map(where);
}

function families(ds: Decl[]): string[] {
  return ds
    .filter((d) => !d.inFontFace)
    .filter((d) => {
      if (d.file === TOKENS_FILE && d.inRoot && /^--f-(head|text|letter)$/.test(d.prop)) return false;
      if (d.prop === 'font-family' && !/^(var\(--(face|f-head|f-text|f-letter)\)|inherit)$/.test(noImportant(d.value))) return true;
      const value = bare(d.value);
      return /monospace|(^|[^\w-])mono(?![\w-])|(^|[^\w-])serif(?![\w-])/i.test(value);
    })
    .map(where);
}

/** A control on the phone is 48 px or more. Not checked: `.wide`, inside `.tbl`, print, and paper (`.a4`). */
function isControl(sel: string): boolean {
  // A pseudo-element (the triangle of `.more summary::before`) is a part of the control, not the control.
  if (/::[\w-]+(\([^)]*\))?$|:(before|after)$/.test(sel.trim())) return false;
  const last = lastCompound(sel);
  if (/^(button|input|select|textarea|summary)(?![\w-])/.test(last)) return true;
  if (hasClass(last, 'btn|btn2|btn-text|skip')) return true;
  const flat = plainSelector(sel).replace(/\[[^\]]*\]/g, '').replace(/::?[\w-]+(\([^)]*\))?/g, '').replace(/\s+/g, ' ').trim();
  return /(^| )\.(lang|strip) a$/.test(flat);
}
function controls(ds: Decl[]): string[] {
  const out: string[] = [];
  for (const d of ds) {
    if (d.inPrint || (d.prop !== 'min-height' && d.prop !== 'height')) continue;
    const applies = d.selectors.some((s) => isControl(s) && !hasWide(s) && !/\.tbl(?![\w-])/.test(s) && !isPaper(s));
    if (!applies) continue;
    const value = noImportant(d.value);
    if (/^(auto|inherit|initial|unset|revert)$/.test(value)) continue;
    const px = toPx(value);
    if (px === undefined || px < 48 - 1e-9) out.push(where(d));
  }
  return out;
}

function opacities(ds: Decl[]): string[] {
  return ds.filter((d) => d.prop === 'opacity' && !['0', '1'].includes(String(Number(noImportant(d.value))))).map(where);
}

/** Time in ms of every figure of a transition. */
function times(value: string): number[] {
  return [...value.matchAll(/(\d*\.?\d+)(ms|s)\b/g)].map((m) => Number(m[1]) * (m[2] === 's' ? 1000 : 1));
}
function motion(ds: Decl[]): string[] {
  const out: string[] = [];
  for (const d of ds) {
    if ((d.prop === 'transition' || d.prop === 'transition-duration') && times(d.value).some((ms) => ms > 150)) out.push(where(d));
    if ((d.prop === 'animation' || d.prop === 'animation-iteration-count') && /\binfinite\b/.test(d.value)) {
      const stopped = ds.some(
        (x) => x.file === d.file && x.inReducedMotion && x.prop === 'animation' && /^none\b/.test(x.value) && x.selectors.some((s) => d.selectors.includes(s)),
      );
      if (!stopped) out.push(`${where(d)} (no reduced-motion rule with animation: none)`);
    }
  }
  return out;
}

/** The classes a selector names, not counting attribute values or :not(...). */
function classesOf(sel: string): string[] {
  return [...plainSelector(sel).replace(/\[[^\]]*\]/g, '').matchAll(/\.(-?[a-zA-Z_][\w-]*)/g)].map((m) => m[1]!);
}
const SYSTEM_CLASSES = new Set(parseCss(readFileSync(LEGACY_CSS, 'utf8'), LEGACY_FILE).flatMap((d) => d.selectors.flatMap(classesOf)));
/** A screen area's sheet keeps to its own classes: every selector has a class system.css does not define, and none starts with :root, html, body, * or a bare element. */
function areaOwn(ds: Decl[]): string[] {
  const seen = new Set<string>();
  for (const d of ds) {
    if (d.file.startsWith('web/src/styles/') || d.inKeyframes || d.selector.startsWith('@')) continue;
    for (const sel of d.selectors) {
      const startsBare = /^(:root|html|body|\*)(?![\w-])|^[a-zA-Z][\w-]*/.test(sel.trim());
      const ownClass = classesOf(sel).some((c) => !SYSTEM_CLASSES.has(c));
      if (startsBare || !ownClass) seen.add(`${d.file}: ${sel}`);
    }
  }
  return [...seen];
}

// ---------------------------------------------------------------------------------------------------------------------
// The rules of the drawing sheets (SPEC section 6, rules 11 and 12). A font face and print are not read.
// ---------------------------------------------------------------------------------------------------------------------

const live = (d: Decl) => !d.inFontFace && !d.inPrint;

/** No shadow but the paper gap of the focus ring; no blur; no filter but the grey print of a photograph. */
function sheetShadows(ds: Decl[]): string[] {
  const focusGap = /^0 0 0 \d+(\.\d+)?px var\(--(paper|ink)\)$/;
  return ds
    .filter(live)
    .filter((d) => {
      const value = noImportant(d.value);
      if (d.prop === 'text-shadow') return value !== 'none';
      if (/^(-webkit-)?box-shadow$/.test(d.prop)) return value !== 'none' && !(d.selectors.every((s) => s.includes(':focus')) && focusGap.test(value));
      if (/^(-webkit-)?backdrop-filter$/.test(d.prop)) return value !== 'none';
      if (/^(-webkit-)?filter$/.test(d.prop)) {
        if (/drop-shadow\(|blur\(/i.test(value)) return true;
        return value !== 'none' && !d.selectors.some((s) => /\.is-grey(?![\w-])/.test(s));
      }
      return false;
    })
    .map(where);
}

/** A corner is square or a true round. */
function sheetRadius(ds: Decl[]): string[] {
  return ds
    .filter(live)
    .filter((d) => /^border(-(top|bottom)-(left|right)|-(start|end)-(start|end))?-radius$/.test(d.prop))
    .filter((d) => (noImportant(d.value).match(/var\([^)]*\)|[^\s/]+/g) ?? []).some((part) => !['0', '0px', '50%'].includes(part)))
    .map(where);
}

/** A gradient is a hatch: linear, with transparent, and one ink. A token with a fallback reads as its first name. */
function sheetGradients(ds: Decl[]): string[] {
  return ds
    .filter(live)
    .filter((d) => /gradient\(/i.test(d.value))
    .filter((d) => {
      const value = d.value.replace(/var\(--([a-z0-9-]+)\s*,\s*var\(--[a-z0-9-]+\)\)/g, 'var(--$1)');
      const calls = value.split(/(?<![\w-])(?=(?:repeating-)?[a-z]+-gradient\()/).filter((c) => /gradient\(/.test(c));
      return calls.some((call) => {
        if (!/^(repeating-)?linear-gradient\(/.test(call)) return true;
        if (!/transparent/.test(call)) return true;
        return new Set([...call.matchAll(/var\(--([a-z0-9-]+)\)/g)].map((m) => m[1])).size !== 1;
      });
    })
    .map(where);
}

/** Every border and outline is 1.5, 2.5 or 4 px (the tokens --w1, --w2, --w3 pass as tokens). */
function sheetLineWeights(ds: Decl[]): string[] {
  return ds
    .filter(live)
    .filter((d) => /^(border(-(top|right|bottom|left))?(-width)?|outline(-width)?)$/.test(d.prop))
    .filter((d) => [...bare(d.value).matchAll(/(\d*\.?\d+)px\b/g)].some((m) => ![0, 1.5, 2.5, 4].includes(Number(m[1]))))
    .map(where);
}

/** Type: three voices (the three tokens), three weights, never under 16 px, no italics. A page of paper is not read. */
function sheetFonts(ds: Decl[]): string[] {
  const out: string[] = [];
  const sizeToken = /^var\(--s-[a-z0-9-]+\)$/;
  const length = (value: string) => {
    const m = /^(\d*\.?\d+)(px|rem)$/.exec(value);
    return m ? Number(m[1]) * (m[2] === 'rem' ? 16 : 1) : undefined;
  };
  for (const d of ds.filter(live)) {
    const value = noImportant(d.value);
    if (/^--s-/.test(d.prop)) {
      const px = toPx(value);
      if (px === undefined || px < 16 - 1e-9) out.push(`${where(d)} (a type size under 16px or not a length)`);
      continue;
    }
    if (d.selectors.every(isPaper)) continue;
    if (d.prop === 'font') {
      if (value === 'inherit') continue;
      const m = /^(500|600|700) (\S+)\/(\S+) var\(--f-(head|text|letter)\)$/.exec(value);
      const size = m?.[2] ?? '';
      const px = length(size);
      const ok = m !== null && (sizeToken.test(size) || (!inStyles(d) && px !== undefined && px >= 16 - 1e-9));
      if (!ok) out.push(`${where(d)} (a font shorthand is a weight of 500, 600 or 700, a size of 16px or more, a line height and one of the three voices)`);
    } else if (d.prop === 'font-size') {
      const px = length(value);
      const calc = /^calc\((\d*\.?\d+)px \* var\(--k, ?1\)\)$/.exec(value);
      const ok =
        value === 'inherit' ||
        (value === '100%' && d.selectors.every((s) => s === 'html')) ||
        sizeToken.test(value) ||
        (!inStyles(d) && ((px !== undefined && px >= 16 - 1e-9) || (calc !== null && Number(calc[1]) >= 16 - 1e-9)));
      if (!ok) out.push(`${where(d)} (a size is a token, or 16px or more outside system.css)`);
    } else if (d.prop === 'font-family') {
      if (!/^(inherit|var\(--f-(head|text|letter)\))$/.test(value)) out.push(where(d));
    } else if (d.prop === 'font-weight') {
      if (!/^(500|600|700|inherit)$/.test(value)) out.push(where(d));
    } else if (d.prop === 'font-style') {
      if (!/^(normal|inherit)$/.test(value)) out.push(where(d));
    }
  }
  return out;
}

const sheetCapitals = (ds: Decl[]) => capitals(ds.filter(live));
const sheetOpacity = (ds: Decl[]) => opacities(ds.filter(live));
const sheetColours = (ds: Decl[]) => [...colourOutsideTokens(ds.filter(live)), ...colourByWord(ds.filter(live))];

/** A sheet without the old-look mark may not lean on an alias of the old names. */
function sheetOldTokens(ds: Decl[]): string[] {
  const old = /var\(--(ink2|face|fs-[a-z]+|lh-label|lh-run|lh-head-old|side|s[1-5]|touch|btn-h|radius|pic-h|foot-h)\b/;
  return ds.filter(live).filter((d) => old.test(d.value)).map(where);
}

// ---------------------------------------------------------------------------------------------------------------------
// The rules of the drawing sheets for motion, touch and a sheet's own classes (SPEC section 5, section 6 rules 13 and 14).
// ---------------------------------------------------------------------------------------------------------------------

/** What a transition may move: a press is a step, so no colour is in this list. */
const MOVES = /^(transform|clip-path|stroke-dashoffset|fill|stroke|visibility)$/;
/** What a keyframe may set (`animation-timing-function` is the easing of one keyframe and changes nothing that is drawn). */
const KEYFRAME_PROPS = /^(stroke-dashoffset|transform|clip-path|visibility|fill|stroke|stroke-width|animation-timing-function)$/;
/** A rule every selector of which ends in a compound that carries the class `lf`: the wait's string, which runs on real time. */
const endsInLf = (d: Decl) => d.selectors.length > 0 && d.selectors.every((s) => hasClass(lastCompound(s), 'lf'));

function sheetMotion(ds: Decl[]): string[] {
  const out: string[] = [];
  for (const d of ds) {
    if (d.inReducedMotion) continue;
    const value = resolveVars(noImportant(d.value));
    if ((d.prop === 'animation' || d.prop === 'animation-iteration-count') && /\binfinite\b/.test(value)) out.push(`${where(d)} (nothing loops)`);
    if (d.prop === 'transition' || d.prop === 'transition-property') {
      for (const part of splitSelectors(value)) {
        const first = part.split(/\s+/)[0] ?? '';
        if (MOVES.test(first)) continue;
        out.push(`${where(d)} (${/^(background-color|color)$/.test(first) ? 'a press is a step: a fade passes through grey' : `${first} may not move`})`);
      }
    }
    if ((d.prop === 'transition' || d.prop === 'transition-duration') && times(value).some((ms) => ms > 400)) out.push(`${where(d)} (a transition lasts at most 400 ms)`);
    const measured = (d.prop === 'animation' && !/(^|\s)lf-time(\s|$)/.test(value)) || ((d.prop === 'animation-duration' || d.prop === '--t') && !endsInLf(d));
    if (measured && times(value).some((ms) => ms > 4000)) out.push(`${where(d)} (an animation lasts at most 4 s; only the wait's string, lf-time, runs on real time)`);
    if (d.inKeyframes && !KEYFRAME_PROPS.test(d.prop)) out.push(`${where(d)} (a keyframe sets only what may move)`);
  }
  return out;
}

/** Motion starts on a sheet that has `go` or from a state a press sets, so nothing runs while the language block shows. */
function sheetStart(ds: Decl[]): string[] {
  return ds
    .filter((d) => (d.prop === 'animation' || d.prop === 'animation-name') && !d.inKeyframes && !d.inReducedMotion && !/^none\b/.test(d.value))
    .filter((d) => !d.selectors.every((s) => /\.go(?![\w-])|\.is-[a-z]/.test(s)))
    .map(where);
}

/** Under reduced motion nothing waits hidden for `go`: the last frame stands from the first paint. */
function sheetWaits(ds: Decl[]): string[] {
  return ds.filter((d) => d.prop === 'visibility' && noImportant(d.value) === 'hidden' && d.selectors.some((s) => s.includes(':not(.go)')) && !d.inMotionWanted).map(where);
}

/** A control of the new kit: its height is 48 px or more. A selector that ends in a pseudo-element is a part of a control, not a control. */
function isSheetControl(sel: string): boolean {
  if (/::[\w-]+(\([^)]*\))?$|:(before|after)$/.test(sel.trim())) return false;
  const last = lastCompound(sel);
  if (/^(button|input|select|textarea|summary)(?![\w-])/.test(last)) return true;
  if (hasClass(last, 'key|fld|figf|tb-back|skip|fold-head')) return true;
  const flat = plainSelector(sel).replace(/\[[^\]]*\]/g, '').replace(/::?[\w-]+(\([^)]*\))?/g, '').replace(/\s+/g, ' ').trim();
  return /(^| )\.(cut|staff) > \*$/.test(flat);
}
function sheetControls(ds: Decl[]): string[] {
  const out: string[] = [];
  for (const d of ds) {
    if (d.inPrint || (d.prop !== 'min-height' && d.prop !== 'height')) continue;
    if (!d.selectors.some((s) => isSheetControl(s) && !isPaper(s))) continue;
    const value = noImportant(d.value);
    if (/^(auto|inherit|initial|unset|revert)$/.test(value)) continue;
    let px: number | undefined;
    if (/^calc\(/.test(value)) {
      const first = /(-?\d*\.?\d+)(px|rem|pt|mm)/.exec(resolveVars(value));
      px = first ? toPx(first[0]) : undefined;
    } else px = toPx(value);
    if (px === undefined || px < 48 - 1e-9) out.push(`${where(d)} (a control is 48 px or more)`);
  }
  return out;
}

/** A sheet's own classes: the classes system.css defines. */
const SHEET_CLASSES = new Set(systemDecls.flatMap((d) => d.selectors.flatMap(classesOf)));
/** An area sheet keeps to its own classes: every selector names a class system.css does not define and starts with no :root, html, body, * or bare element. */
function sheetOwn(ds: Decl[]): string[] {
  const seen = new Set<string>();
  for (const d of ds) {
    if (inStyles(d) || d.inKeyframes || d.selector.startsWith('@')) continue;
    for (const sel of d.selectors) {
      const startsBare = /^(:root|html|body|\*)(?![\w-])|^[a-zA-Z][\w-]*/.test(sel.trim());
      const ownClass = classesOf(sel).some((c) => !SHEET_CLASSES.has(c));
      if (startsBare || !ownClass) seen.add(`${d.file}: ${sel}`);
    }
  }
  return [...seen];
}

// ---------------------------------------------------------------------------------------------------------------------
// The tests.
// ---------------------------------------------------------------------------------------------------------------------

describe('the old sheets, until the last screen is redrawn', () => {
  it('finds the sheets it checks', () => {
    expect(cssFiles().slice(0, 3)).toEqual([TOKENS_CSS, SYSTEM_CSS, LEGACY_CSS]);
    expect(sheets.map((s) => s.file)).toContain(LEGACY_FILE);
    expect(sheets.some((s) => s.file === TOKENS_FILE || s.file === SYSTEM_FILE)).toBe(false);
    expect(decls.length).toBeGreaterThan(150);
  });

  it('writes a colour only in tokens.css, and only the five', () => {
    expect(colourOutsideTokens(decls)).toEqual([]);
    expect(colourOutsideTokens([...tokenDecls, ...systemDecls])).toEqual([]);
    const hexes = tokenDecls.filter((d) => d.inRoot).flatMap((d) => [...bare(d.value).matchAll(/#[0-9a-f]{3,8}(?![\w-])/gi)].map((m) => m[0].toLowerCase()));
    expect([...new Set(hexes)].sort()).toEqual(['#111111', '#a50e1a', '#e6007e', '#e8e4da', '#ffffff']);
  });

  it('names no colour by word', () => {
    expect(colourByWord(decls)).toEqual([]);
  });

  it('has no shadow', () => {
    expect(shadows(decls)).toEqual([]);
  });

  it('has no gradient', () => {
    expect(gradients(decls)).toEqual([]);
  });

  it('has no pill', () => {
    expect(pills(decls)).toEqual([]);
  });

  it('draws no bar down one side', () => {
    expect(sideBars(decls)).toEqual([]);
  });

  it('sets no text under the floors', () => {
    // The token sizes themselves: 17 px on the phone, 18 px for Devanagari, 16 px on the wide frame.
    const fs = tokenDecls.filter((d) => /^--fs-/.test(d.prop));
    expect(fs.length).toBeGreaterThan(4);
    for (const d of fs) {
      const px = toPx(d.value);
      expect(px, where(d)).toBeDefined();
      const floor = d.inRoot ? 17 : hasWide(d.selector) ? 16 : hasHindi(d.selector) ? 18 : 17;
      expect(px!, where(d)).toBeGreaterThanOrEqual(floor);
    }
    expect(textFloors(decls)).toEqual([]);
  });

  it('styles no capitals and no tracking', () => {
    expect(capitals(decls)).toEqual([]);
  });

  it('uses one family', () => {
    expect(families(decls)).toEqual([]);
  });

  it('gives every phone control 48 px', () => {
    expect(controls(decls)).toEqual([]);
  });

  it('uses no opacity as a tint', () => {
    expect(opacities(decls)).toEqual([]);
  });

  it('moves nothing for long, and stops for reduced motion', () => {
    expect(motion(decls)).toEqual([]);
    const stop = systemDecls.filter((d) => d.inReducedMotion);
    expect(stop.some((d) => d.prop === 'transition-duration' && /^1ms\b/.test(d.value))).toBe(true);
    expect(stop.some((d) => d.prop === 'animation-duration' && /^1ms\b/.test(d.value))).toBe(true);
  });

  it("keeps a screen area's CSS inside its own classes", () => {
    expect(areaOwn(decls)).toEqual([]);
  });

  it('lets a header grow with its text', () => {
    // WCAG 1.4.12: with wider text spacing a header's lines wrap, so neither header may be a fixed or a capped height.
    const header = decls.filter((d) => !d.inPrint && d.selectors.some((s) => /(^|[\s>])\.hdr(-row)?$/.test(s.trim())));
    expect(header.filter((d) => d.prop === 'height' || (d.prop === 'max-height' && d.value !== 'none')).map(where)).toEqual([]);
    expect(header.filter((d) => d.selector === '.hdr-row' && d.prop === 'min-height').map((d) => d.value)).toEqual(['48px']);
  });

  it('has its focus ring', () => {
    const ring = systemDecls.filter((d) => d.selector === ':focus-visible' && d.prop === 'outline');
    expect(ring.map((d) => d.value)).toContain('var(--w2) solid var(--ink)');
  });

  it('holds the style rules of the revised result and finding', () => {
    const selectors = new Set(decls.filter((d) => d.file === LEGACY_FILE).map((d) => d.selector));
    for (const s of ['.quiet-line', '.ctl', '.pair', '.ev-tab', '.hdr-row', '.foot--finding', '.foot .quiet, .capband .quiet']) {
      expect([s, [...selectors].some((x) => x === s || x.split(',').map((p) => p.trim()).includes(s))]).toEqual([s, true]);
    }
    expect([...selectors].filter((x) => x.includes('.row--long'))).toEqual([]);
  });
});

describe('the drawing sheets', () => {
  it('finds the sheets it checks', () => {
    const files = newSheets.map((s) => s.file);
    expect(files.slice(0, 2)).toEqual([TOKENS_FILE, SYSTEM_FILE]);
    expect(files).not.toContain(LEGACY_FILE);
    expect(newSheets.some((s) => s.css.startsWith(OLD_MARK))).toBe(false);
    expect(newDecls.length).toBeGreaterThan(400);
  });

  it('paints with the five colours only', () => {
    expect(sheetColours(newDecls)).toEqual([]);
  });

  it('has no shadow but the focus ring, and no filter but the grey print', () => {
    expect(sheetShadows(newDecls)).toEqual([]);
  });

  it('has no radius but a true round', () => {
    expect(sheetRadius(newDecls)).toEqual([]);
  });

  it('draws a gradient only as a hatch', () => {
    expect(sheetGradients(newDecls)).toEqual([]);
  });

  it('rules with three line weights', () => {
    expect(sheetLineWeights(newDecls)).toEqual([]);
  });

  it('sets type in three voices, three weights, never under 16 px', () => {
    expect(sheetFonts(newDecls)).toEqual([]);
  });

  it('styles no capitals, no tracking, no italics', () => {
    expect(sheetCapitals(newDecls)).toEqual([]);
  });

  it('uses no opacity as a tint', () => {
    expect(sheetOpacity(newDecls)).toEqual([]);
  });

  it('reads no old token name', () => {
    expect(sheetOldTokens(newDecls)).toEqual([]);
  });

  it('moves only what may move, never for long, and never for ever', () => {
    expect(sheetMotion(newDecls)).toEqual([]);
  });

  it('makes a press a step', () => {
    const own = (sel: string) => systemDecls.filter((d) => d.selector === sel);
    for (const sel of ['.key', '.cut > *', '.staff > *']) {
      expect(own(sel).length, sel).toBeGreaterThan(0);
      expect(own(sel).filter((d) => /^transition/.test(d.prop)).map(where), sel).toEqual([]);
    }
    const down = systemDecls.filter((d) => d.selector === '.key:active, .key.is-down');
    expect(down.map((d) => `${d.prop}: ${d.value}`)).toEqual(expect.arrayContaining(['background: var(--ink)', 'color: var(--paper)']));
  });

  it('stops for reduced motion, except the string that is time', () => {
    const stop = systemDecls.filter((d) => d.inReducedMotion);
    const all = stop.filter((d) => d.selector === '*, *::before, *::after');
    const has = (prop: string, value: string) => all.some((d) => d.prop === prop && d.value === value);
    expect(has('animation-duration', '1ms !important')).toBe(true);
    expect(has('animation-delay', '0ms !important')).toBe(true);
    expect(has('animation-iteration-count', '1 !important')).toBe(true);
    expect(has('transition-duration', '1ms !important')).toBe(true);
    expect(stop.filter((d) => d.selector !== '*, *::before, *::after').map((d) => `${d.selector} { ${d.prop}: ${d.value} }`)).toEqual([
      '.go .lf { animation-duration: var(--t, 39333ms) !important }',
    ]);
  });

  it('starts motion only on a sheet that is ready', () => {
    const wait = '.js .page:not(.go) :is(.a-draw, .a-appear, .a-land, .a-wipe-r, .a-wipe-d, .a-wipe-u, .a-set)';
    expect(systemDecls.some((d) => d.selector === wait && d.prop === 'visibility' && d.value === 'hidden' && d.inMotionWanted)).toBe(true);
    for (const name of ['draw', 'appear', 'land', 'wipe-r', 'wipe-d', 'wipe-u', 'set']) {
      expect(systemDecls.some((d) => d.selector === `.go .a-${name}` && d.prop === 'animation'), `.go .a-${name}`).toBe(true);
    }
    expect(sheetStart(newDecls)).toEqual([]);
  });

  it('hides nothing before go when less motion is asked', () => {
    expect(sheetWaits(newDecls)).toEqual([]);
  });

  it('gives every control 48 px', () => {
    expect(sheetControls(newDecls)).toEqual([]);
  });

  it("keeps an area's sheet inside its own classes", () => {
    expect(sheetOwn(newDecls)).toEqual([]);
  });

  it('has the keyboard focus of the sheet', () => {
    const on = (pick: (d: Decl) => boolean, prop: string) => systemDecls.filter(pick).filter((d) => d.prop === prop).map((d) => d.value);
    expect(on((d) => d.selector === ':focus-visible', 'outline-offset')).toEqual(['3px']);
    expect(on((d) => d.selector === ':focus-visible', 'box-shadow')).toEqual(['0 0 0 3px var(--paper)']);
    expect(on((d) => d.selectors.includes('.tb .key:focus-visible'), 'outline-offset')).toEqual(['-8px']);
    expect(on((d) => d.selectors[0] === '.cells > :focus-visible', 'outline-offset')).toEqual(['-6px']);
    expect(on((d) => d.selectors.includes('.s0-block:focus'), 'outline')).toEqual(['0']);
  });
});

describe('fonts and requests', () => {
  const main = readFileSync(join(ROOT, 'web/src/main.tsx'), 'utf8');
  it('the faces are files of the product', () => {
    expect(main.split('\n').filter((l) => /@fontsource/.test(l))).toEqual([]);
    const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8')) as Record<string, Record<string, string> | undefined>;
    const listed = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'].flatMap((k) => Object.keys(pkg[k] ?? {}));
    expect(listed.filter((n) => n.startsWith('@fontsource'))).toEqual([]);
    const tokens = readFileSync(join(ROOT, 'web/src/styles/tokens.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const faces = [...tokens.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => m[1]!);
    expect(faces).toHaveLength(10);
    const families = new Map<string, number>();
    for (const body of faces) {
      const family = /font-family:\s*'([^']+)'/.exec(body)?.[1] ?? '';
      families.set(family, (families.get(family) ?? 0) + 1);
      const url = /url\(([^)]*)\)/.exec(body)?.[1]?.replace(/["']/g, '') ?? '';
      expect(url).toMatch(/^\.\.\/fonts\/[a-z0-9-]+\.woff2$/);
      expect(existsSync(join(ROOT, 'web/src/fonts', url.replace('../fonts/', '')))).toBe(true);
    }
    expect([...families.entries()].sort()).toEqual([['Hind', 4], ['Khand', 4], ['National Park', 2]]);
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const full = resolve(dir, e.name);
        if (e.isDirectory()) return e.name === 'node_modules' || e.name === 'fonts' ? [] : walk(full);
        return /\.test\.tsx?$/.test(e.name) ? [] : [full];
      });
    const found = walk(resolve(ROOT, 'web/src')).filter((f) => readFileSync(f, 'utf8').includes('Anek')).map(rel);
    expect(found).toEqual([]);
  });

  it('ships ten font files, 420 KB at most', () => {
    const files = readdirSync(join(ROOT, 'web/src/fonts')).filter((f) => f.endsWith('.woff2'));
    expect(files).toHaveLength(10);
    const total = files.reduce((sum, f) => sum + statSync(join(ROOT, 'web/src/fonts', f)).size, 0);
    expect(total).toBeLessThanOrEqual(420_000);   // the design's files are 416,940 bytes
  });

  it('the licence texts stand beside the fonts and are served', () => {
    for (const name of ['OFL-Hind.txt', 'OFL-Khand.txt', 'OFL-National-Park.txt']) {
      const beside = join(ROOT, 'web/src/fonts', name);
      const served = join(ROOT, 'web/public/licences', name);
      expect(existsSync(beside)).toBe(true);
      expect(existsSync(served)).toBe(true);
      expect(readFileSync(beside, 'utf8').toLowerCase()).toContain('sil open font license version 1.1');
      expect(readFileSync(served).equals(readFileSync(beside))).toBe(true);
    }
  });

  it('the sheets are ordinary imports', () => {
    expect(main).toMatch(/^import '\.\/styles\/tokens\.css';$/m);
    expect(main).toMatch(/^import '\.\/styles\/system\.css';$/m);
    expect(main).toMatch(/^import '\.\/styles\/legacy\.css';$/m);
    expect(main).not.toContain('?inline');
    const words = ['old' + '.css', 'mount' + 'Looks', 'claim' + 'NewLook', 'data-' + 'look'];
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const full = resolve(dir, e.name);
        if (e.isDirectory()) return e.name === 'node_modules' ? [] : walk(full);
        return /\.(tsx?|css|html)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [full] : [];
      });
    const found = walk(resolve(ROOT, 'web/src')).flatMap((f) => words.filter((w) => readFileSync(f, 'utf8').includes(w)).map((w) => `${rel(f)}: ${w}`));
    expect(found).toEqual([]);
  });

  it('requests nothing from another host', () => {
    const html = readFileSync(join(ROOT, 'web/index.html'), 'utf8');
    expect(html).not.toMatch(/<(link|script)[^>]+(href|src)=["']?(https?:)?\/\//i);
    expect(main).not.toMatch(/https?:\/\//i);
    const bad: string[] = [];
    for (const s of allSheets) {
      const clean = s.css.replace(/\/\*[\s\S]*?\*\//g, '');
      if (/@import\s+(url\()?\s*["']?(https?:)?\/\//i.test(clean) || /url\(\s*["']?(https?:)?\/\//i.test(clean)) bad.push(s.file);
    }
    expect(bad).toEqual([]);
  });
});

describe('components', () => {
  function sourceFiles(dir: string): string[] {
    const out: string[] = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = resolve(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules') out.push(...sourceFiles(full));
      } else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) out.push(full);
    }
    return out;
  }
  const stripComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/\s.*$/gm, '');

  /** The one file that may name colours: the kit's colours module. */
  const COLOUR_MODULE = 'web/src/ui/kit/colours.ts';
  const HEX = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![0-9a-zA-Z_])|\brgba?\(/;

  it('writes no colour in a component', () => {
    // web/src/scene/** paints the simulated picture, which is not interface, so only ui and lib are read.
    const files = [...sourceFiles(resolve(ROOT, 'web/src/ui')), ...sourceFiles(resolve(ROOT, 'web/src/lib'))].map(rel);
    expect(files.length).toBeGreaterThan(10);
    const holding = files.filter((f) => f !== COLOUR_MODULE && HEX.test(stripComments(readFileSync(resolve(ROOT, f), 'utf8'))));
    expect(holding).toEqual([]);
  });

  it('nothing of the old look is imported', () => {
    const removed = ['TopBar', 'Footer', 'BrandMark', 'States', 'bits', 'Surface', 'SegmentedControl', 'Status', 'ConfidenceMeter', 'Provenance', 'ActionBar', 'sun'];
    for (const name of removed) {
      const dir = name === 'sun' ? 'web/src/lib' : 'web/src/ui';
      expect(existsSync(resolve(ROOT, `${dir}/${name}.tsx`)) || existsSync(resolve(ROOT, `${dir}/${name}.ts`)), `${dir}/${name} still exists`).toBe(false);
    }
    const importRe = new RegExp(`(?:from|import|require\\()\\s*\\(?\\s*['"][^'"]*/(?:${removed.join('|')})['"]`);
    const files = [...sourceFiles(resolve(ROOT, 'web/src'))].filter((f) => !/\.test\.tsx?$/.test(f));
    expect(files.filter((f) => importRe.test(readFileSync(f, 'utf8'))).map(rel)).toEqual([]);
  });

  it('Sun mode is gone', () => {
    const words = ['data-' + 'contrast', 'lib/' + 'sun', 'Sun' + 'Switch', 'Sun ' + 'mode', 'धूप ' + 'मोड'];
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const full = resolve(dir, e.name);
        if (e.isDirectory()) return e.name === 'node_modules' ? [] : walk(full);
        return /\.(tsx?|css|md|html)$/.test(e.name) ? [full] : [];
      });
    // Test files name the words to forbid them.
    const files = [...walk(resolve(ROOT, 'web/src')), ...walk(resolve(ROOT, 'docs'))].filter((f) => !/\.test\.tsx?$/.test(f));
    const found = files.flatMap((f) => words.filter((w) => readFileSync(f, 'utf8').includes(w)).map((w) => `${rel(f)}: ${w}`));
    expect(found).toEqual([]);
  });

  it('nothing the revision retired is left in the sources', () => {
    const names = ['pic-' + 'toggle', 'SiteDrawing' + 'Switch', 'draw-' + 'crop'];
    // Test files name the words to forbid them.
    const files = sourceFiles(resolve(ROOT, 'web/src')).filter((f) => !/\.test\.tsx?$/.test(f));
    const found = [...new Set([...files, ...cssFiles()])].flatMap((f) => names.filter((n) => readFileSync(f, 'utf8').includes(n)).map((n) => `${rel(f)}: ${n}`));
    expect(found).toEqual([]);
    const keys = [...readFileSync(resolve(ROOT, 'shared/words.ts'), 'utf8').matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]!);
    expect(keys.length).toBeGreaterThan(50);
  });

  it('brings no icon library', () => {
    const names = 'lucide|react-icons|@heroicons|@mui\\/icons-material|@fortawesome|@tabler\\/icons|phosphor|@phosphor-icons';
    const importRe = new RegExp(`(?:from|import|require\\()\\s*\\(?\\s*['"](?:${names})[^'"]*['"]`);
    const files = ['web/src', 'shared', 'server'].filter((d) => existsSync(resolve(ROOT, d))).flatMap((d) => sourceFiles(resolve(ROOT, d)));
    expect(files.filter((f) => importRe.test(readFileSync(f, 'utf8'))).map(rel)).toEqual([]);
    const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8')) as Record<string, Record<string, string> | undefined>;
    const listed = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'].flatMap((k) => Object.keys(pkg[k] ?? {}));
    expect(listed.filter((n) => new RegExp(`^(?:${names})|phosphor`).test(n))).toEqual([]);
  });
});

describe('the lint itself', () => {
  const UI = 'web/src/ui/result/sample.css';
  const sample = (css: string, file = UI) => parseCss(css, file);

  const cases: { rule: string; run: (ds: Decl[]) => string[]; bad: string[]; good: string[] }[] = [
    {
      rule: 'colour outside tokens.css',
      run: colourOutsideTokens,
      bad: ['.rs-a { color: #123456 }', '.rs-a { background: rgba(0, 0, 0, .5) }', '.rs-a { color: color-mix(in srgb, red, blue) }'],
      good: ['.rs-a { color: var(--ink); background: var(--paper); fill: url(#mask) }'],
    },
    {
      rule: 'colour by word',
      run: colourByWord,
      bad: ['.rs-a { color: red }', '.rs-a { border: 2px solid navy }', '.rs-a { background: lightgray }', '.rs-a { fill: white }'],
      good: ['.rs-a { color: currentColor; background: transparent; border: 2px dashed var(--ink); fill: none; outline: 3px solid var(--ink) }'],
    },
    {
      rule: 'shadow',
      run: shadows,
      bad: ['.rs-a { box-shadow: 0 1px 2px var(--ink) }', '.rs-a { text-shadow: 0 0 2px var(--ink) }', '.rs-a { filter: drop-shadow(0 1px 2px var(--ink)) }'],
      good: ['.rs-a { box-shadow: none; text-shadow: none }'],
    },
    {
      rule: 'gradient',
      run: gradients,
      bad: ['.rs-a { background: linear-gradient(var(--ink), var(--paper)) }', '.rs-a { background-image: radial-gradient(circle, var(--ink), var(--paper)) }'],
      good: ['.rs-a { background: var(--paper) }'],
    },
    {
      rule: 'pill',
      run: pills,
      bad: ['.rs-a { border-radius: 999px }', '.rs-a { border-radius: 50% }', '.rs-a { border-top-left-radius: 12px }'],
      good: ['.rs-a { border-radius: 0 } .rs-b { border-radius: 4px 8px } .rs-c { border-radius: var(--radius) }'],
    },
    {
      rule: 'side bar',
      run: sideBars,
      bad: ['.rs-a { border-left: 4px solid var(--ink) }', '.rs-a { border-inline-start: 3px solid var(--ink) }', '.rs-a::before { content: ""; width: 4px; height: 100% }', '.rs-a::after { content: ""; width: 3px; top: 0; bottom: 0 }'],
      good: ['.rs-a { width: 0; height: 0; border-left: 7px solid transparent; border-right: 7px solid transparent; border-bottom: 13px solid var(--pen) }', '.rs-a::before { content: ""; width: 14px; height: 14px }'],
    },
    {
      rule: 'text floor',
      run: textFloors,
      bad: ['.rs-a { font-size: 14px }', '.rs-a:lang(hi) { font-size: 17px }', '.rs-a { font: 14px/1 var(--face) }', '.rg-page .sh-how { font-size: 16px; min-height: 12mm }', '.wide .rs-a { font-size: 15px }', '.rs-a { --fs-q: 16px }'],
      good: [
        '.rs-a { font-size: 17px } .rs-b:lang(hi) { font-size: 18px } .wide .rs-c { font-size: 16px } .rs-d { font: inherit; font-size: var(--fs-q) }',
        '.keyplan text { font-size: 15px } .chain text { font-size: 16px }',
        '.a4 .sh-how { font-size: 16px; min-height: 12mm }',
        '@media print { .rs-a { font-size: 11px } }',
        '.rs-a:lang(hi):not(.wide *) { --fs-q: 18px }',
      ],
    },
    {
      rule: 'capitals and tracking',
      run: capitals,
      bad: ['.rs-a { text-transform: uppercase }', '.rs-a { letter-spacing: .08em }', '.rs-a { font-variant: small-caps }', '.rs-a { font-variant-caps: all-small-caps }'],
      good: ['.rs-a { text-transform: none; letter-spacing: 0; font-variant-numeric: tabular-nums }'],
    },
    {
      rule: 'family',
      run: families,
      bad: ['.rs-a { font-family: monospace }', '.rs-a { font-family: Georgia, serif }', '.rs-a { font-family: sans-serif }', '.rs-a { font-family: "Courier New" }'],
      good: ['.rs-a { font-family: var(--face) } .rs-b { font-family: inherit }'],
    },
    {
      rule: 'control height',
      run: controls,
      bad: ['.btn { min-height: 40px }', 'button { height: 44px }', '.rs-a input { min-height: 36px }', '.lang a { min-height: 40px }', '.rs-a .btn-text { min-height: 12mm }'],
      good: [
        '.btn { min-height: var(--btn-h) } .rs-a button { min-height: 48px } .rs-b { min-height: 20px }',
        '.wide .btn { min-height: 40px } .tbl input { height: 39px } @media print { .btn { min-height: 10px } }',
        '.a4 button { min-height: 12mm } .strip a span { height: 34px } .btn small { height: 12px }',
        '.more summary::before { width: 0; height: 0 }',
      ],
    },
    {
      rule: 'opacity',
      run: opacities,
      bad: ['.rs-a { opacity: .6 }', '.rs-a { opacity: 0.5 }'],
      good: ['.rs-a { opacity: 1 } .rs-b { opacity: 0 }'],
    },
    {
      rule: 'motion',
      run: motion,
      bad: ['.rs-a { transition: color 300ms }', '.rs-a { transition-duration: .4s }', '.rs-a { animation: spin 1s infinite }'],
      good: [
        '.rs-a { transition: color 100ms, opacity 0.15s }',
        '.rs-a { animation: spin 1s infinite } @media (prefers-reduced-motion: reduce) { .rs-a { animation: none } }',
      ],
    },
    {
      rule: 'area own classes',
      run: areaOwn,
      bad: ['main { margin: 0 }', ':root { --pic-h: 264px }', 'html { color: var(--ink) }', '.btn { color: var(--ink) }', '.rs-a, button { color: var(--ink) }', '* { margin: 0 }'],
      good: ['.rs-page main { margin: 0 } .fd-page { --pic-h: 264px }', '@page record { size: A4 } @page floor { size: A3 }', '@keyframes rs-spin { from { opacity: 0 } 50% { opacity: 1 } }', '[data-x] .rs-a, .btn.rs-a { margin: 0 }'],
    },
  ];

  /** A sample is the CSS, or the CSS with the file it is read as. */
  type Sample = string | [css: string, file: string];
  const SYSTEM = 'web/src/styles/system.css';
  const sheetCases: { rule: string; run: (ds: Decl[]) => string[]; bad: Sample[]; good: Sample[] }[] = [
    {
      rule: 'a colour outside the five',
      run: sheetColours,
      bad: ['.a { color: #123456 }', '.a { background: rgba(0, 0, 0, .5) }', '.a { border: 2.5px solid navy }', '.a { fill: white }'],
      good: ['.a { color: var(--ink); background: var(--paper); fill: none; outline: var(--w3) solid var(--pen) }'],
    },
    {
      rule: 'a shadow or filter of the drawing sheets',
      run: sheetShadows,
      bad: [
        '.a { box-shadow: 0 1px 2px var(--ink) }',
        '.a { text-shadow: 0 0 2px var(--ink) }',
        '.a { filter: drop-shadow(0 1px 2px var(--ink)) }',
        '.a { backdrop-filter: blur(4px) }',
        '.a { filter: grayscale(1) }',
        '.a { box-shadow: 0 0 0 3px var(--paper) }',
      ],
      good: ['.a:focus-visible { box-shadow: 0 0 0 3px var(--paper) }', '.a { box-shadow: none }', '.pic .is-grey { filter: grayscale(1) contrast(1.06) brightness(1.04) }'],
    },
    {
      rule: 'a radius of the drawing sheets',
      run: sheetRadius,
      bad: ['.a { border-radius: 4px }', '.a { border-radius: 999px }', '.a { border-radius: var(--radius) }', '.a { border-top-left-radius: 8px }'],
      good: ['.a { border-radius: 0 } .b { border-radius: 50% }'],
    },
    {
      rule: 'a gradient that is not a hatch',
      run: sheetGradients,
      bad: [
        '.a { background: linear-gradient(var(--ink), var(--paper)) }',
        '.a { background-image: radial-gradient(circle, transparent, var(--ink)) }',
        '.a { background: linear-gradient(var(--ink), var(--ink)) }',
      ],
      good: [
        '.a { background-image: repeating-linear-gradient(135deg, transparent 0 5px, var(--ink) 5px 6.5px) }',
        '.a { background: linear-gradient(45deg, transparent 43%, var(--pen) 43% 57%, transparent 57%), linear-gradient(-45deg, transparent 43%, var(--pen) 43% 57%, transparent 57%) }',
        '.a::before { background: repeating-linear-gradient(to bottom, var(--tk, var(--ink)) 0 1.5px, transparent 1.5px 40px) left / 12px 100% no-repeat }',
      ],
    },
    {
      rule: 'a line weight outside the three',
      run: sheetLineWeights,
      bad: ['.a { border: 1px solid var(--ink) }', '.a { border-left: 2px solid var(--ink) }', '.a { outline: 3px solid var(--ink) }', '.a { border-width: 2.5px 1px }'],
      good: [
        '.a { border: var(--w2) solid var(--ink); border-bottom: 0; outline: var(--w3) solid var(--pen); outline-offset: -6px; border-width: var(--w2) 0 0 var(--w2) }',
        '.a { border-top: 1.5px solid var(--ink) }',
      ],
    },
    {
      rule: 'type outside the three voices, three weights and the floor',
      run: sheetFonts,
      bad: [
        '.a { font: 14px/1 var(--f-text) }',
        '.a { font: 400 var(--s-label)/1.3 var(--f-text) }',
        '.a { font: 600 15px/1 var(--f-letter) }',
        '.a { font-size: 15px }',
        '.a { font-size: .9rem }',
        '.a { font-family: monospace }',
        ".a { font-family: 'Hind' }",
        '.a { font-weight: 400 }',
        '.a { font-style: italic }',
        '.a { font-size: calc(12px * var(--k, 1)) }',
        ['.a { font-size: 1rem }', SYSTEM],
        ['.a { font: 600 1.375rem/1 var(--f-head) }', SYSTEM],
        [':root { --s-x: 14px }', TOKENS_FILE],
      ],
      good: [
        '.a { font: 600 var(--s-title)/1.05 var(--f-head) }',
        '.a { font: 700 84px/.92 var(--f-head) }',
        '.a { font: 600 1.1875rem/1 var(--f-letter) }',
        '.a { font-size: var(--s-min) }',
        '.a { font-size: 56px }',
        '.a { font-size: calc(16px * var(--k, 1)) }',
        '.a { font: inherit; font-family: var(--f-letter); font-weight: 600 }',
        '.a4 .b { font-size: 11px }',
        '@media print { .a { font-size: 11px } }',
        ['html { font-size: 100% }', SYSTEM],
        [':root { --s-x: 1rem; --s-y: 112px }', TOKENS_FILE],
      ],
    },
    {
      rule: 'capitals, tracking and italics of the drawing sheets',
      run: sheetCapitals,
      bad: ['.a { text-transform: uppercase }', '.a { letter-spacing: .08em }'],
      good: ['.a { letter-spacing: 0; text-transform: none }'],
    },
    {
      rule: 'an opacity tint of the drawing sheets',
      run: sheetOpacity,
      bad: ['.a { opacity: .6 }'],
      good: ['.a { opacity: 1 } .b { opacity: 0 }'],
    },
    {
      rule: 'motion that loops, lasts, or moves what may not move',
      run: sheetMotion,
      bad: [
        '.a { animation: spin 1s infinite }',
        '.a { animation: spin 1s infinite } @media (prefers-reduced-motion: reduce) { .a { animation: none } }',
        '.a { transition: all 120ms }',
        '.a { transition: 120ms }',
        '.a { transition: opacity 120ms linear }',
        '.a { transition: width 200ms }',
        '.a { transition: transform 600ms }',
        '.a { transition-duration: .5s }',
        '.a { transition: background-color var(--t-press) linear, color var(--t-press) linear }',
        '.a { transition: color 120ms }',
        '.a { transition-property: background-color }',
        '.go .a { animation: draw 5s linear both }',
        '.go .a { animation: draw 39333ms linear both }',
        '.a { --t: 4200ms }',
        '.prog .lf b { --t: 30000ms }',
        '@keyframes k { from { opacity: 0 } to { opacity: 1 } }',
        '@keyframes k { from { width: 0 } to { width: 10px } }',
        '@keyframes k { from { top: 0 } to { top: 4px } }',
        '@keyframes k { from { background-color: var(--paper) } to { background-color: var(--ink) } }',
      ],
      good: [
        '.a { transition: transform var(--t-mark) var(--ease) }',
        '.a { transition: clip-path 240ms linear }',
        '.go .a { animation: draw var(--t, 600ms) var(--pen-speed) var(--d, 0ms) both }',
        '.a { --t: 4000ms }',
        '.go .prog .lf { animation: lf-time var(--t, 39333ms) linear var(--d, 0ms) both }',
        '.prog .lf { --t: 30000ms }',
        '.lf.is-closing { animation: none; transition: clip-path 240ms linear }',
        '@keyframes lf-time { 0% { clip-path: inset(0 100% 0 0) } 76.27% { clip-path: inset(0 10% 0 0) } 100% { clip-path: inset(0 3% 0 0) } }',
        '@keyframes press { 0% { transform: scale(1); animation-timing-function: var(--ease) } 45% { transform: scale(.58); animation-timing-function: linear } }',
        '@keyframes k { from { visibility: hidden; transform: translateY(-12px) } to { visibility: visible; transform: none } }',
        '@media (prefers-reduced-motion: reduce) { * { animation-duration: 1ms !important; transition-duration: 1ms !important } .go .lf { animation-duration: var(--t, 39333ms) !important } }',
      ],
    },
    {
      rule: 'an animation that does not wait for go',
      run: sheetStart,
      bad: ['.a { animation: draw 600ms linear both }', '.cue .ring { animation-name: press }', '.go .a, .b { animation: draw 600ms linear both }'],
      good: [
        '.go .a { animation: draw 600ms linear both }',
        '.shot.is-drawing .dr { animation: draw 320ms linear both }',
        '.a { animation: none }',
        '@media (prefers-reduced-motion: reduce) { .a { animation: draw 1ms both } }',
      ],
    },
    {
      rule: 'a part hidden before go under reduced motion',
      run: sheetWaits,
      bad: ['.js .page:not(.go) .x { visibility: hidden }', '@media (min-width: 960px) { .js .page:not(.go) .x { visibility: hidden } }'],
      good: [
        '@media (prefers-reduced-motion: no-preference) { .js .page:not(.go) .x { visibility: hidden } }',
        '.x { visibility: hidden }',
        '.has-s0 .tb { visibility: hidden }',
      ],
    },
    {
      rule: 'a control under 48 px',
      run: sheetControls,
      bad: [
        '.key { min-height: 40px }',
        '.a button { height: 44px }',
        '.a .fld { min-height: 36px }',
        '.cut > * { min-height: 32px }',
        '.a .key { min-height: 0 }',
        '.a .figf { height: 100% }',
      ],
      good: [
        '.key { min-height: var(--row) }',
        '.tb-act .key { min-height: calc(var(--key) + env(safe-area-inset-bottom, 0px)) }',
        '.staff > * { min-height: var(--tap) }',
        '.a .key--sq { width: var(--tap); min-height: var(--tap) }',
        '.a4 button { min-height: 12mm }',
        '@media print { .key { min-height: 10px } }',
        '.a .key .pg { height: 24px }',
        '.fold-head .pg { height: 24px }',
      ],
    },
    {
      rule: "a sheet outside an area's own classes",
      run: sheetOwn,
      bad: [
        '.key { color: var(--ink) }',
        'main { margin: 0 }',
        ':root { --strip: 300px }',
        '.tb .key { border: 0 }',
        '.a, button { margin: 0 }',
        '.go .lf { animation: lf-time var(--t, 39333ms) linear both }',
      ],
      good: [
        '.s3 .tb-act .plate { margin-left: 2px }',
        '.set .cut > * { min-width: 76px }',
        '.go .prog .lf { animation: lf-time var(--t, 39333ms) linear both }',
        '@keyframes pan { 30% { transform: translateX(-56px) } }',
      ],
    },
    {
      rule: 'an old token name',
      run: sheetOldTokens,
      bad: ['.a { color: var(--ink2) }', '.a { padding: 0 var(--side) }', '.a { font-size: var(--fs-q) }', '.a { min-height: var(--touch) }', '.a { border-radius: var(--radius) }'],
      good: ['.a { color: var(--ink); padding: 0 var(--gut); min-height: var(--tap) }'],
    },
  ];

  for (const c of sheetCases) {
    it(`reports ${c.rule} on a bad sample and not on a good one`, () => {
      const read = (x: Sample) => (typeof x === 'string' ? sample(x) : sample(x[0], x[1]));
      for (const css of c.bad) expect(c.run(read(css)), String(css)).not.toEqual([]);
      for (const css of c.good) expect(c.run(read(css)), String(css)).toEqual([]);
    });
  }

  for (const c of cases) {
    it(`reports ${c.rule} on a bad sample and not on a good one`, () => {
      for (const css of c.bad) expect(c.run(sample(css)), css).not.toEqual([]);
      for (const css of c.good) expect(c.run(sample(css)), css).toEqual([]);
    });
  }

  it('catches what it is meant to catch', () => {
    // Colour is allowed inside :root of tokens.css, and nowhere else.
    expect(colourOutsideTokens(parseCss(':root { --paper: #ffffff }', TOKENS_FILE))).toEqual([]);
    expect(colourOutsideTokens(parseCss(':root { --paper: #ffffff }', UI))).not.toEqual([]);
    // A sheet of paper skips the phone floors and the 48 px rule only; every other rule still holds.
    expect(textFloors(sample('.a4 .sh-how { font-size: 16px; min-height: 12mm }'))).toEqual([]);
    expect(controls(sample('.a4 .sh-how { font-size: 16px; min-height: 12mm }'))).toEqual([]);
    expect(textFloors(sample('.rg-page .sh-how { font-size: 16px; min-height: 12mm }'))).not.toEqual([]);
    expect(shadows(sample('.a4 .sh-how { box-shadow: 0 1px 2px var(--ink) }'))).not.toEqual([]);
    expect(areaOwn(sample('@page record { size: A4 }'))).toEqual([]);
  });
});
