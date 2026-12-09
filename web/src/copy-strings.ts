/// <reference types="node" />
/**
 * Finds every string passed to t(en, hi), and every word pair written as a two-string array or as the `en` and `hi` attributes of one element, in web/src/**\/*.ts and *.tsx
 * (tests, design-md.ts and this file left out), and the pairs of the fixed vocabulary, for the copy lint. Not imported by the app.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import ts from 'typescript';
import { KIND, KIND_MANY, KIND_ONE, UNIT_ANSWER, WHERE, WORDS, type Pair } from '../../shared/words';
import { ROOT } from './design-md';
import { BOARD_WORDS, REPAIR_WORDS as BOARD_REPAIR_WORDS } from '../../eval/core/words';
import { MESSAGE_WORDS, UNIT_MESSAGE_WORDS } from '../../shared/messages';
import { CANNOT_PLACE_REASONS, type Place } from '../../shared/place/place';
import { placeWords } from '../../shared/place/words';
import { recordWords, type Delivery, type P6Activity, type Submittal } from '../../shared/records';
import { CANNOT_READ, HIDDEN, UNIT_BASIS, UNIT_WORDS } from '../../shared/unit/words';
import { REC } from './ui/unit/recordData';
import { REPAIR_WORDS } from './ui/unit/repair/words';

export interface CopyString {
  file: string;
  line: number;
  en: string;
  hi: string;
  /** The name of a vocabulary pair, such as `WORDS.appName`. */
  key?: string;
}

const DEVANAGARI_LETTER = /[\u0904-\u0939\u093D\u0950\u0958-\u0961]/;

/** The text of a string expression, with `${...}` shown as `{}`; undefined when it is not made of string pieces. */
function textOf(node: ts.Expression): string | undefined {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isTemplateExpression(node)) return node.head.text + node.templateSpans.map((s) => `{}${s.literal.text}`).join('');
  if (ts.isParenthesizedExpression(node)) return textOf(node.expression);
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const a = textOf(node.left);
    const b = textOf(node.right);
    return a !== undefined && b !== undefined ? a + b : undefined;
  }
  return undefined;
}

const LEFT_OUT = new Set(['design-md.ts', 'copy-strings.ts']);

/** Every `.ts` and `.tsx` file under a folder, tests and the two helper files of the lint left out. */
function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && !LEFT_OUT.has(name)) out.push(full);
  }
  return out;
}

export function copyStrings(): CopyString[] {
  const found: CopyString[] = [];
  for (const file of sourceFiles(join(ROOT, 'web/src'))) {
    const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.ES2022, true, kind);
    const lineOf = (node: ts.Node) => source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node) && node.arguments.length >= 2) {
        const callee = node.expression;
        const isT = (ts.isIdentifier(callee) && callee.text === 't') || (ts.isPropertyAccessExpression(callee) && callee.name.text === 't');
        const en = node.arguments[0] && textOf(node.arguments[0]);
        const hi = node.arguments[1] && textOf(node.arguments[1]);
        if (isT && en !== undefined && hi !== undefined) found.push({ file: relative(ROOT, file), line: lineOf(node), en, hi });
      }
      // A word pair written as an array: exactly two strings, the second with a Devanagari letter.
      if (ts.isArrayLiteralExpression(node) && node.elements.length === 2) {
        const [first, second] = node.elements;
        const en = first && !ts.isSpreadElement(first) ? textOf(first) : undefined;
        const hi = second && !ts.isSpreadElement(second) ? textOf(second) : undefined;
        if (en !== undefined && hi !== undefined && DEVANAGARI_LETTER.test(hi)) found.push({ file: relative(ROOT, file), line: lineOf(node), en, hi });
      }
      // A word pair written as two attributes of one element, `<Bi en="..." hi="..." />`.
      if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
        const attr = (name: string) => {
          const a = node.attributes.properties.find((p): p is ts.JsxAttribute => ts.isJsxAttribute(p) && p.name.getText() === name);
          const init = a?.initializer;
          if (!init) return undefined;
          if (ts.isStringLiteral(init)) return init.text;
          return ts.isJsxExpression(init) && init.expression ? textOf(init.expression) : undefined;
        };
        const en = attr('en');
        const hi = attr('hi');
        if (en !== undefined && hi !== undefined) found.push({ file: relative(ROOT, file), line: lineOf(node), en, hi });
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return found;
}

/**
 * Every [en, hi] pair under a value, as one CopyString each. An array of two strings is a pair, an object whose `en` and `hi`
 * are strings is a pair, and any other object or array is walked. A function, a number or a lone string is skipped (the
 * sentences a function builds are covered by its module's own test). `path` names the pair: `X.a`, `X.b`, `X.list.2`.
 */
export function pairsOf(value: unknown, file: string, path: string): CopyString[] {
  const one = (en: string, hi: string): CopyString[] => [{ file, line: 0, en, hi, key: path }];
  if (Array.isArray(value)) {
    if (value.length === 2 && typeof value[0] === 'string' && typeof value[1] === 'string') return one(value[0], value[1]);
    return value.flatMap((item, i) => pairsOf(item, file, `${path}.${i}`));
  }
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    if (typeof record.en === 'string' && typeof record.hi === 'string') return one(record.en, record.hi);
    return Object.entries(record).flatMap(([name, entry]) => pairsOf(entry, file, `${path}.${name}`));
  }
  return [];
}

/** The two sides of a table written once per language (shared/messages.ts MESSAGE_WORDS): the same key in both, as one pair. */
function pairedLanguages(en: unknown, hi: unknown, file: string, path: string): CopyString[] {
  if (typeof en === 'string' && typeof hi === 'string') return [{ file, line: 0, en, hi, key: path }];
  if (typeof en !== 'object' || en === null || typeof hi !== 'object' || hi === null) return [];
  const other = hi as Record<string, unknown>;
  return Object.entries(en).flatMap(([name, entry]) => pairedLanguages(entry, other[name], file, `${path}.${name}`));
}

/** Sample places that between them make placeWords say every sentence it holds (it is a function, so its words are read by calling it). */
function samplePlaces(): { place: Place; twoPhotos: boolean }[] {
  const margin = { m: 0.4, onSheetMm: 8, pose: 0.2, angle: 0.2, focal: 0.1, elevationDeg: 60, focalSource: 'exif' as const, cornerNoisePx: 1 };
  const placed = { status: 'placed' as const, sheet: 'F1', level: 4, aimAt: 'unit' as const, margin };
  const out: { place: Place; twoPhotos: boolean }[] = [
    { place: { ...placed, basis: 'placed_by_geometry' as const, pad: { id: 'P-2', level: 4 } }, twoPhotos: false },
    { place: { ...placed, basis: 'placed_from_photo_before' as const, room: 'Plant room', roomHi: 'प्लांट रूम' }, twoPhotos: false },
    { place: { ...placed, basis: 'placed_by_geometry' as const }, twoPhotos: false },
  ];
  for (const reason of CANNOT_PLACE_REASONS) {
    for (const twoPhotos of [false, true]) {
      out.push({ place: { status: 'cannot_place', reason, pads: reason === 'between_two_pads' ? ['P-1', 'P-2'] : ['P-2'], margin }, twoPhotos });
    }
  }
  return out;
}

/** The sentences behind placeWords and recordWords, read by calling them on sample places and records (the pad ids and days are the only parts put in). */
function calledWords(): CopyString[] {
  const places = samplePlaces().flatMap(({ place, twoPhotos }, i) => pairsOf(placeWords(place, { twoPhotos }), 'shared/place/words.ts', `placeWords.${i}`));
  const submittal: Submittal = { equipment_tag: 'CH-1', approval_status: 'approved', revision: 'B', required_on_job: '2026-12-14' };
  const delivery: Pick<Delivery, 'id' | 'date'> = { id: 'D-017', date: '2026-12-16' };
  const activity: Pick<P6Activity, 'name' | 'date'> = { name: 'Set chillers, Level 4', date: '2026-12-14' };
  const records = {
    orderLine: recordWords.orderLine({ purchaseOrder: 'PO 1052', row: { line: 1 } }),
    delivery: recordWords.delivery(delivery),
    submittal: recordWords.submittal(submittal),
    submittalLong: recordWords.submittalLong(submittal),
    dropoff: recordWords.dropoff({ pad: 'P-2', level: 4 }),
    activity: recordWords.activity(activity),
    activityLong: recordWords.activityLong(activity),
  };
  // The same sentence comes out of several samples (the basis lines, the next steps): one entry for each.
  const seen = new Set<string>();
  return [...places, ...pairsOf(records, 'shared/records.ts', 'recordWords')].filter((c) => {
    const id = `${c.en}\u0000${c.hi}`;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/**
 * One entry per pair of the fixed vocabulary, with the name it has there: shared/words.ts, then the vocabularies of the unit,
 * place, records, message, repair, scoreboard and record screens. The capture words (CAP) are not listed here: they are written as
 * two-string arrays in web/src, so copyStrings() already finds them.
 */
export function vocabularyStrings(): CopyString[] {
  const tables: Record<string, Record<string, Pair>> = { WORDS, UNIT_ANSWER, KIND, KIND_MANY, KIND_ONE, WHERE };
  const fixed = Object.entries(tables).flatMap(([table, rows]) =>
    Object.entries(rows).map(([name, pair]) => ({ file: 'shared/words.ts', line: 0, en: pair.en, hi: pair.hi, key: `${table}.${name}` })),
  );
  return [
    ...fixed,
    ...pairsOf(UNIT_WORDS, 'shared/unit/words.ts', 'UNIT_WORDS'),
    ...pairsOf(CANNOT_READ, 'shared/unit/words.ts', 'CANNOT_READ'),
    ...pairsOf(HIDDEN, 'shared/unit/words.ts', 'HIDDEN'),
    ...pairsOf(UNIT_BASIS, 'shared/unit/words.ts', 'UNIT_BASIS'),
    ...pairsOf(REPAIR_WORDS, 'web/src/ui/unit/repair/words.ts', 'REPAIR_WORDS'),
    ...pairsOf(REC, 'web/src/ui/unit/recordData.ts', 'REC'),
    ...pairsOf(BOARD_WORDS, 'eval/core/words.ts', 'BOARD_WORDS'),
    ...pairsOf(BOARD_REPAIR_WORDS, 'eval/core/words.ts', 'BOARD_REPAIR_WORDS'),
    ...pairedLanguages(MESSAGE_WORDS.en, MESSAGE_WORDS.hi, 'shared/messages.ts', 'MESSAGE_WORDS'),
    ...pairsOf(UNIT_MESSAGE_WORDS, 'shared/messages.ts', 'UNIT_MESSAGE_WORDS'),
    ...calledWords(),
  ];
}

/** The text of a source file (a path from the repository root, or absolute) with its block comments and line comments removed (the line breaks stay, so line numbers still match). */
export function sourceText(file: string): string {
  const path = resolve(ROOT, file);
  const text = readFileSync(path, 'utf8');
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.ES2022, true, path.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  // The parser finds the comments, so a "//" inside a string, a template or JSX text is not taken for one.
  const cuts = new Map<number, number>();
  const note = (ranges: ts.CommentRange[] | undefined) => ranges?.forEach((r) => cuts.set(r.pos, r.end));
  const visit = (node: ts.Node) => {
    // JSX text is shown as written: what looks like a comment there is words.
    if (node.kind !== ts.SyntaxKind.JsxText) note(ts.getLeadingCommentRanges(text, node.getFullStart()));
    note(ts.getTrailingCommentRanges(text, node.getEnd()));
    node.getChildren(source).forEach(visit);
  };
  visit(source);
  let out = '';
  let at = 0;
  for (const [pos, end] of [...cuts].sort((a, b) => a[0] - b[0])) {
    if (pos < at) continue;
    out += text.slice(at, pos);
    out += text.slice(pos, end).replace(/[^\n]/g, '');
    at = end;
  }
  return out + text.slice(at);
}
