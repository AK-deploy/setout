/// <reference types="node" />
/**
 * Finds every string passed to t(en, hi) in web/src/**\/*.tsx, for the copy lint. Not imported by the app.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { ROOT } from './design-md';

export interface CopyString {
  file: string;
  line: number;
  en: string;
  hi: string;
}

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

function tsxFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) tsxFiles(full, out);
    else if (name.endsWith('.tsx') && !name.endsWith('.test.tsx')) out.push(full);
  }
  return out;
}

export function copyStrings(): CopyString[] {
  const found: CopyString[] = [];
  for (const file of tsxFiles(join(ROOT, 'web/src'))) {
    const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.ES2022, true, ts.ScriptKind.TSX);
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node) && node.arguments.length >= 2) {
        const callee = node.expression;
        const isT = (ts.isIdentifier(callee) && callee.text === 't') || (ts.isPropertyAccessExpression(callee) && callee.name.text === 't');
        const en = node.arguments[0] && textOf(node.arguments[0]);
        const hi = node.arguments[1] && textOf(node.arguments[1]);
        if (isT && en !== undefined && hi !== undefined) {
          found.push({ file: relative(ROOT, file), line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1, en, hi });
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return found;
}
