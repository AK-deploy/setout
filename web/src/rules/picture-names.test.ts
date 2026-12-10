/// <reference types="node" />
// SPEC section 6 rule 10 and section 7 (Pictures, Plates and serials), held at the source: every picture and every
// pictogram that stands for a word takes its name from both languages, and no bare element carries a name. The rendered
// half is held on the screens by the screen rule tests; a name written as one bare string is a name in one language,
// whatever the screen's language is. The components are read with the TypeScript parser the copy lint already uses.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../design-md';
import { PICTOGRAM_NAMES } from '../ui/kit/pictograms';

// A real breach that was not plain to fix: the file, the text found, one line of reason. The closing task prints
// every entry. An entry is never a pass.
const KNOWN: Record<string, string[]> = {
  // The language choice shows before any language is stored, so its name says both words in one string on purpose. The rule allows
  // only 'Setout', 'English' and 'हिन्दी' as one string; the owner of the language block decides whether this stands.
  'web/src/ui/kit/LanguageBlock.tsx': ['<div aria-label="Language, भाषा">'],
  // An overlay layer over a photograph that is named by its <img alt>; the layer itself has neither aria-hidden nor a role.
  'web/src/ui/draw/PictureFrame.tsx': ['an svg with neither aria-hidden nor a role: <svg viewBox={`${win.left}'],
  // A tick nested inside an svg that is aria-hidden; the rule reads the tag, not its ancestors.
  'web/src/ui/setup/A4Sheet.tsx': ['an svg with neither aria-hidden nor a role: <svg key={`${x}${y}`}'],
  // The drawing on a printed sheet whose section is named; the svg itself has neither aria-hidden nor a role.
  'web/src/ui/setup/FloorSheet.tsx': ['an svg with neither aria-hidden nor a role: <svg className="fs-drawing"'],
};

const SRC = join(ROOT, 'web/src');

/** Props that carry a screen-reader name, and the tags they do it on ('*' is every tag; 'html' is every lower-case tag). */
const NAME_PROPS: Record<string, string[]> = {
  'aria-label': ['*'],
  alt: ['*'],
  // On a component `title` is the visible title of a sheet or a title block, not a name; only the attribute of an element is.
  title: ['html'],
  label: ['Pictogram', 'Cut', 'Staff', 'Rows', 'Cells', 'PlateStrip', 'StationPlan', 'FloorSheetDrawing', 'KeyPlan', 'PadDrawing'],
  markName: ['TitleBlock'],
  labelName: ['Row'],
  name: ['Vial', 'Confidence', 'ScaleBar', 'Plate', 'Tag', 'FigureField'],
};

/** The product's name and the two words that stand in their own script. */
const SAME_IN_BOTH = new Set(['Setout', 'English', 'हिन्दी']);
const BARE_ELEMENTS = new Set(['span', 'p', 'div', 'i', 'b', 'g', 'td']);

const LETTER = /\p{L}/u;
const DEVANAGARI = /[ऀ-ॿ]/;

type El = { tag: string; line: number; attrs: Map<string, ts.JsxAttributeValue | undefined>; spread: boolean; hasContent: boolean; text: string };

function tsxFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) tsxFiles(full, out);
    else if (name.endsWith('.tsx') && !name.endsWith('.test.tsx')) out.push(full);
  }
  return out;
}

/** Every JSX element of a source, with its attributes, and whether it has children that hold text or an expression. */
function elementsOf(file: string, text: string): El[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TSX);
  const out: El[] = [];
  const read = (opening: ts.JsxOpeningElement | ts.JsxSelfClosingElement, children: readonly ts.JsxChild[]): El => {
    const attrs = new Map<string, ts.JsxAttributeValue | undefined>();
    let spread = false;
    for (const a of opening.attributes.properties) {
      if (ts.isJsxSpreadAttribute(a)) spread = true;
      else attrs.set(a.name.getText(sf), a.initializer);
    }
    const hasContent = children.some((c) => (ts.isJsxText(c) ? c.getText(sf).trim() !== '' : !ts.isJsxText(c)));
    const line = sf.getLineAndCharacterOfPosition(opening.getStart(sf)).line + 1;
    return { tag: opening.tagName.getText(sf), line, attrs, spread, hasContent, text: opening.getText(sf).replace(/\s+/g, ' ') };
  };
  const visit = (node: ts.Node) => {
    if (ts.isJsxElement(node)) out.push(read(node.openingElement, node.children));
    else if (ts.isJsxSelfClosingElement(node)) out.push(read(node, []));
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

const isHtml = (tag: string) => /^[a-z]/.test(tag);
const isName = (el: El, prop: string): boolean => {
  const tags = NAME_PROPS[prop];
  if (!tags) return false;
  return tags.includes('*') || (tags.includes('html') && isHtml(el.tag)) || tags.includes(el.tag);
};

/** The text of a string-ish expression: a quoted string, a template with no substitution, or a template without its parts. */
function stringOf(node: ts.Node | undefined): string | undefined {
  if (!node) return undefined;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isTemplateExpression(node)) return node.head.text + node.templateSpans.map((s) => s.literal.text).join('');
  return undefined;
}

/** The literal a name initializer is when it is one bare string: `"text"`, `{'text'}`, or a template with no substitution. */
function bareString(init: ts.JsxAttributeValue | undefined): string | undefined {
  if (!init) return undefined;
  if (ts.isStringLiteral(init)) return init.text;
  if (ts.isJsxExpression(init) && init.expression && (ts.isStringLiteral(init.expression) || ts.isNoSubstitutionTemplateLiteral(init.expression))) return init.expression.text;
  return undefined;
}

/** A call of `t` with two arguments, when the initializer is `{t(en, hi)}`. */
function tPair(init: ts.JsxAttributeValue | undefined): [string, string] | undefined {
  if (!init || !ts.isJsxExpression(init) || !init.expression) return undefined;
  const call = init.expression;
  if (!ts.isCallExpression(call) || !ts.isIdentifier(call.expression) || call.expression.text !== 't' || call.arguments.length !== 2) return undefined;
  const en = stringOf(call.arguments[0]);
  const hi = stringOf(call.arguments[1]);
  return en === undefined || hi === undefined ? undefined : [en, hi];
}

const withoutParts = (text: string) => text.replace(/\$?\{[^}]*\}/g, '');
const show = (file: string, el: El, what?: string) => `${file}:${el.line} ${what ?? el.text.slice(0, 140)}`;

type Found = {
  bareNames: string[];
  oneLanguage: string[];
  bareElements: string[];
  pictures: string[];
  keysAlone: string[];
  pictogramNames: string[];
};

/** Every rule over one source. `file` is only for the report. */
function scan(file: string, text: string): Found {
  const found: Found = { bareNames: [], oneLanguage: [], bareElements: [], pictures: [], keysAlone: [], pictogramNames: [] };
  const names = new Set<string>(PICTOGRAM_NAMES);
  for (const el of elementsOf(file, text)) {
    for (const [prop, init] of el.attrs) {
      if (isName(el, prop)) {
        const bare = bareString(init);
        if (bare !== undefined && bare !== '' && LETTER.test(bare) && !SAME_IN_BOTH.has(bare)) found.bareNames.push(show(file, el, `<${el.tag} ${prop}="${bare}">`));
        const pair = tPair(init);
        if (pair) {
          const [en, hi] = pair;
          if (en === '' || hi === '' || (/[A-Za-z]{4,}/.test(withoutParts(en)) && !DEVANAGARI.test(hi))) found.oneLanguage.push(show(file, el, `<${el.tag} ${prop}={t('${en}', '${hi}')}>`));
        }
      }
    }
    if (BARE_ELEMENTS.has(el.tag) && el.attrs.has('aria-label') && !el.attrs.has('role') && !el.spread) found.bareElements.push(show(file, el));
    if (el.tag === 'svg' && !el.attrs.has('aria-hidden') && !el.spread) {
      const role = el.attrs.get('role');
      const named = el.attrs.has('aria-label') || el.attrs.has('aria-labelledby');
      if (!el.attrs.has('role')) found.pictures.push(show(file, el, `an svg with neither aria-hidden nor a role: ${el.text.slice(0, 120)}`));
      else if (bareString(role) === 'img' && !named) found.pictures.push(show(file, el, `an svg with role="img" and no name: ${el.text.slice(0, 120)}`));
    }
    if (el.attrs.has('role') && bareString(el.attrs.get('role')) === 'img' && el.tag !== 'svg' && !el.spread && !el.attrs.has('aria-label') && !el.attrs.has('aria-labelledby')) {
      found.pictures.push(show(file, el, `an element with role="img" and no name: ${el.text.slice(0, 120)}`));
    }
    if (el.tag === 'Key' && el.attrs.has('pictogram') && !el.hasContent && !el.spread && !el.attrs.has('aria-label')) found.keysAlone.push(show(file, el));
    const named = el.tag === 'Pictogram' ? el.attrs.get('name') : el.tag === 'Key' ? el.attrs.get('pictogram') : undefined;
    const value = bareString(named);
    if (value !== undefined && !names.has(value)) found.pictogramNames.push(show(file, el, `<${el.tag} ${el.tag === 'Key' ? 'pictogram' : 'name'}="${value}"> is not one of the 37`));
  }
  return found;
}

const files = tsxFiles(SRC);
const results = files.map((full) => ({ file: relative(ROOT, full), found: scan(relative(ROOT, full), readFileSync(full, 'utf8')) }));

/** The findings of one rule, less what the file's KNOWN entry names. A KNOWN text must still be found, or the entry is stale. */
function open(rule: keyof Found): string[] {
  const out: string[] = [];
  for (const r of results) {
    const known = KNOWN[r.file] ?? [];
    for (const f of r.found[rule]) if (!known.some((k) => f.includes(k))) out.push(f);
  }
  return out;
}

describe('picture names', () => {
  it('reads the components', () => {
    expect(files.length).toBeGreaterThan(40);
    expect(results.some((r) => r.found && r.file.endsWith('ui/kit/Pictogram.tsx'))).toBe(true);
  });

  it('a name is never one bare string', () => {
    expect(open('bareNames')).toEqual([]);
  });

  it('a name built from t() has both languages', () => {
    expect(open('oneLanguage')).toEqual([]);
  });

  it('no name on a bare element', () => {
    expect(open('bareElements')).toEqual([]);
  });

  it('every picture says whether it is named or hidden', () => {
    expect(open('pictures')).toEqual([]);
  });

  it('a pictogram alone in a key names the key', () => {
    expect(open('keysAlone')).toEqual([]);
  });

  it('the 37 pictograms keep their names', () => {
    expect(PICTOGRAM_NAMES).toHaveLength(37);
    expect(new Set(PICTOGRAM_NAMES).size).toBe(37);
    expect(open('pictogramNames')).toEqual([]);
  });

  it('every KNOWN entry still matches something', () => {
    const stale: string[] = [];
    for (const [file, texts] of Object.entries(KNOWN)) {
      const r = results.find((x) => x.file === file);
      const all = r ? Object.values(r.found).flat() : [];
      for (const k of texts) if (!all.some((f) => f.includes(k))) stale.push(`${file}: ${k}`);
    }
    expect(stale).toEqual([]);
  });

  it('catches what it is meant to catch', () => {
    const snippet = (jsx: string) => scan('snippet.tsx', `export const x = ${jsx};`);
    const count = (f: Found) => Object.values(f).flat().length;
    expect(snippet('<svg />').pictures).toHaveLength(1);
    expect(count(snippet('<svg aria-hidden="true" />'))).toBe(0);
    expect(snippet('<span aria-label="F3">F3</span>').bareElements).toHaveLength(1);
    expect(snippet('<Pictogram name="camera" label="Check" />').bareNames).toHaveLength(1);
    expect(count(snippet(`<Pictogram name="camera" label={t('Check', 'जाँचें')} />`))).toBe(0);
    // The rest of what the rules hold.
    expect(snippet(`<Pictogram name="camera" label={t('Check', '')} />`).oneLanguage).toHaveLength(1);
    expect(snippet(`<Pictogram name="camera" label={t('Check', 'Check')} />`).oneLanguage).toHaveLength(1);
    expect(snippet('<svg role="img" />').pictures).toHaveLength(1);
    expect(count(snippet(`<svg role="img" aria-label={t('Level', 'लेवल')} />`))).toBe(0);
    expect(snippet('<Key pictogram="camera" />').keysAlone).toHaveLength(1);
    expect(count(snippet(`<Key pictogram="camera" aria-label={t('Check', 'जाँच करें')} />`))).toBe(0);
    expect(count(snippet('<Key pictogram="camera">Check</Key>'))).toBe(0);
    expect(snippet('<Pictogram name="camra" />').pictogramNames).toHaveLength(1);
    expect(count(snippet('<TitleBlock title="Parts" markName={t(`${n} sheets`, `${n} शीट`)} />'))).toBe(0);
    expect(count(snippet('<img alt="" />'))).toBe(0);
  });
});
