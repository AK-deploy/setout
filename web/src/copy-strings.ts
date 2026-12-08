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

/** One entry per pair of the fixed vocabulary (shared/words.ts), with the name it has there. */
export function vocabularyStrings(): CopyString[] {
  const tables: Record<string, Record<string, Pair>> = { WORDS, UNIT_ANSWER, KIND, KIND_MANY, KIND_ONE, WHERE };
  return Object.entries(tables).flatMap(([table, rows]) =>
    Object.entries(rows).map(([name, pair]) => ({ file: 'shared/words.ts', line: 0, en: pair.en, hi: pair.hi, key: `${table}.${name}` })),
  );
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
