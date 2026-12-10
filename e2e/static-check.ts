/**
 * The browser tests are written by reading and are not run on this branch, so this script stands in for a run: it proves that
 * what the tests pin is in the finished source. Run from the product's root:
 *
 *   npx tsx e2e/static-check.ts [--screens <path to screens.json>]
 *
 * It prints one line per problem and exits 1 if there is any.
 *   (a) words: each fragment of each pinned string is in the text of the file or files named by `in`;
 *   (b) selectors: each class and attribute of each selector, and of each probe class, is a whole word in web/src;
 *   (c) old names: no test file uses a selector or an attribute of the old look;
 *   (d) no stray selectors: no test file writes a CSS selector of its own inside `locator(`;
 *   (e) fixtures: each fixture's table equals the product's own `assess()`, and each element it names is in the sample project;
 *   (f) with --screens: each reference screen has a proof entry or a reason, and no list names a page that is not a reference page.
 *       The redesign has no `screens.json` (its working screens are the mocks, and e2e/screens.ts names them by `refs`), so (f) is not run this round.
 * Only this script imports values from the product (`shared/`); the tests import types only.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { type Pin, W, OUTCOME } from './words';
import { GONE, SEL } from './selectors';
import { DEMO_DEFECTS, demoProject } from '../shared/demo';
import { assess } from '../shared/severity';
import type { ElementKind, EquipmentKind } from '../shared/types';
import type { FindingStatus } from '../shared/findings';

const E2E = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(E2E, '..');
const problems: string[] = [];
const problem = (line: string): void => {
  problems.push(line);
};

function read(file: string): string {
  return readFileSync(file, 'utf8');
}

function walk(dir: string, keep: (file: string) => boolean): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    if (name === 'node_modules') continue;
    if (statSync(full).isDirectory()) out.push(...walk(full, keep));
    else if (keep(full)) out.push(full);
  }
  return out;
}

const rel = (file: string): string => path.relative(ROOT, file).split(path.sep).join('/');
const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function load(file: string): Promise<Record<string, unknown>> {
  return (await import(pathToFileURL(file).href)) as Record<string, unknown>;
}

/** The pin sets to check: the shared ones, and `W` and `S` of every file in e2e/pins. */
interface PinSet {
  from: string;
  words: Record<string, Pin>;
  selectors: Record<string, string>;
}
const sets: PinSet[] = [{ from: 'e2e/words.ts', words: { ...Object.fromEntries(Object.entries(W).map(([k, v]) => ['W.' + k, v])), ...Object.fromEntries(Object.entries(OUTCOME).map(([k, v]) => ['OUTCOME.' + k, v])) }, selectors: {} }];
sets.push({ from: 'e2e/selectors.ts', words: {}, selectors: { ...SEL } });
for (const file of walk(path.join(E2E, 'pins'), (f) => f.endsWith('.ts'))) {
  const mod = await load(file);
  sets.push({ from: rel(file), words: Object.fromEntries(Object.entries((mod.W ?? {}) as Record<string, Pin>).map(([k, v]) => ['W.' + k, v])), selectors: (mod.S ?? {}) as Record<string, string> });
}

// (a) words
const fileText = new Map<string, string | undefined>();
function textOf(file: string): string | undefined {
  if (!fileText.has(file)) fileText.set(file, existsSync(path.join(ROOT, file)) ? read(path.join(ROOT, file)) : undefined);
  return fileText.get(file);
}
for (const set of sets) {
  for (const [name, pin] of Object.entries(set.words)) {
    const files = pin.in.split('|').map((f) => f.trim());
    const texts: string[] = [];
    for (const f of files) {
      const text = textOf(f);
      if (text === undefined) problem(`${set.from}: ${name} names ${f}, which does not exist`);
      else texts.push(text);
    }
    if (texts.length === 0) continue;
    for (const lang of ['en', 'hi'] as const) {
      for (const fragment of pin[lang].split(/\{\w+\}/)) {
        if (fragment.length <= 2) continue;
        if (!texts.some((text) => text.includes(fragment))) problem(`${set.from}: ${name}.${lang} "${fragment}" is not in ${pin.in}`);
      }
    }
  }
}

// (b) selectors
const sourceText = walk(path.join(ROOT, 'web/src'), (f) => /\.(tsx|ts|css)$/.test(f))
  .map(read)
  .join('\n');
const hasWord = (word: string): boolean => new RegExp(`(?<![\\w-])${escape(word)}(?![\\w-])`).test(sourceText);

function tokens(selector: string): { classes: string[]; attributes: string[] } {
  const bare = selector.replace(/"[^"]*"|'[^']*'/g, '');
  return {
    classes: [...bare.matchAll(/\.([A-Za-z_][\w-]*)/g)].map((m) => m[1] as string),
    attributes: [...bare.matchAll(/\[\s*([\w-]+)/g)].map((m) => m[1] as string),
  };
}
function checkSelector(from: string, name: string, selector: string): void {
  const { classes, attributes } = tokens(selector);
  for (const c of classes) if (!hasWord(c)) problem(`${from}: ${name} "${selector}": the class ${c} is not in web/src`);
  for (const a of attributes) if (!hasWord(a)) problem(`${from}: ${name} "${selector}": the attribute ${a} is not in web/src`);
}
for (const set of sets) for (const [name, selector] of Object.entries(set.selectors)) checkSelector(set.from, name, selector);

let probeClasses: readonly string[] = [];
const probesFile = path.join(E2E, 'probes.ts');
if (existsSync(probesFile)) {
  const probes = await load(probesFile);
  if (Array.isArray(probes.PROBE_CLASSES)) probeClasses = probes.PROBE_CLASSES as readonly string[];
}
for (const name of probeClasses) if (!hasWord(name.replace(/^\./, ''))) problem(`e2e/probes.ts: PROBE_CLASSES "${name}" is not in web/src`);

// (c) old names, (d) stray selectors
const testFiles = walk(E2E, (f) => f.endsWith('.ts'));
const allowedOld = new Set(['selectors.ts', 'words.ts', 'env.ts', 'static-check.ts'].map((n) => path.join(E2E, n)));
function usesOld(text: string, old: string): boolean {
  // a class is a class when no identifier character comes before its dot (so `run.finding` is not `.finding`) and no name character follows
  if (old.startsWith('.')) return new RegExp(`(?<![\\w$)\\]])${escape(old)}(?![\\w-])`).test(text);
  return text.includes(old);
}
for (const file of testFiles) {
  const text = read(file);
  if (!allowedOld.has(file)) {
    for (const old of GONE) if (usesOld(text, old)) problem(`${rel(file)}: uses the old name ${old}`);
  }
  const base = path.basename(file);
  if (/(\.e2e\.ts|\.setup\.ts)$/.test(base) || ['helpers.ts', 'seed.ts', 'screens.ts'].includes(base)) {
    const lines = text.split('\n');
    lines.forEach((line, i) => {
      if (/locator\(\s*[`'"][.#\[]/.test(line)) problem(`${rel(file)}:${i + 1}: locator( with a selector of its own; use SEL`);
    });
  }
}

// (e) fixtures
const fixtureFiles = walk(path.join(E2E, 'fixtures'), (f) => f.endsWith('.ts'));
if (fixtureFiles.length > 0) {
  const project = demoProject();
  const elements = new Map(project.elements.map((e) => [e.id, e]));
  for (const file of fixtureFiles) {
    const mod = await load(file);
    for (const [exportName, value] of Object.entries(mod)) {
      const where = `${rel(file)}: ${exportName}`;
      if (exportName === 'PLANTED') {
        const planted = value as readonly string[];
        const expected = DEMO_DEFECTS.map((d) => d.elementId);
        if (planted.length !== expected.length || planted.some((id, i) => id !== expected[i])) problem(`${where} is [${planted.join(', ')}], the ids of DEMO_DEFECTS are [${expected.join(', ')}]`);
        continue;
      }
      if (Array.isArray(value) && (exportName === 'REVIEW_ORDER' || exportName === 'HARD_REVIEW')) {
        for (const id of value as string[]) if (!elements.has(id)) problem(`${where} names ${id}, which is not an element of the sample project`);
        continue;
      }
      if (value && typeof value === 'object' && 'table' in value && 'named' in value) {
        const set = value as { table: Record<string, { severity: string; why: string; reference: string }>; named: Record<string, unknown> };
        for (const id of Object.keys(set.named)) if (!elements.has(id)) problem(`${where} names ${id}, which is not an element of the sample project`);
        for (const [key, row] of Object.entries(set.table)) {
          const [kind, status] = key.split('/') as [ElementKind | EquipmentKind, FindingStatus];
          const own = assess(kind, status);
          for (const field of ['severity', 'why', 'reference'] as const) {
            if (row[field] !== own[field]) problem(`${where}.table["${key}"].${field} is "${row[field]}", assess() says "${own[field]}"`);
          }
        }
      }
    }
  }
}

// (f) screens
const flag = process.argv.indexOf('--screens');
if (flag >= 0) {
  const given = process.argv[flag + 1];
  const screensFile = path.join(E2E, 'screens.ts');
  if (!given) problem('--screens needs the path of screens.json');
  else if (!existsSync(screensFile)) problem('--screens: e2e/screens.ts does not exist yet');
  else {
    const mod = await load(screensFile);
    const SCREENS = (mod.SCREENS ?? []) as readonly { name: string; refs: readonly string[] }[];
    const notBuilt = Object.keys((mod.NOT_BUILT ?? {}) as object);
    const notReached = Object.keys((mod.NOT_REACHED ?? {}) as object);
    // the two printed pages are PDFs of proof.e2e.ts, not screens: screens.ts names them and they count as covered
    const printed = (mod.PRINTED ?? []) as readonly string[];
    const files: string[] = [];
    const collect = (node: unknown): void => {
      if (Array.isArray(node)) node.forEach(collect);
      else if (node && typeof node === 'object') {
        for (const [k, v] of Object.entries(node)) {
          if (k === 'file' && typeof v === 'string') files.push(v.replace(/\.html$/, ''));
          else collect(v);
        }
      }
    };
    collect(JSON.parse(read(path.resolve(given))));
    const known = new Set(files);

    // every reference page is in one of the lists
    const covered = new Set<string>([...SCREENS.flatMap((s) => [...s.refs]), ...notBuilt, ...notReached, ...printed]);
    for (const f of files) if (!covered.has(f)) problem(`${given}: ${f} is in no SCREENS entry, NOT_BUILT or NOT_REACHED`);

    // and no list names a page that is not a reference page, or names one twice
    const where = new Map<string, string[]>();
    const note = (ref: string, list: string): void => {
      where.set(ref, [...(where.get(ref) ?? []), list]);
      if (!known.has(ref)) problem(`e2e/screens.ts: ${list} names ${ref}, which is not in ${given}`);
    };
    for (const s of SCREENS) for (const ref of s.refs) note(ref, `SCREENS "${s.name}"`);
    for (const ref of notBuilt) note(ref, 'NOT_BUILT');
    for (const ref of notReached) note(ref, 'NOT_REACHED');
    for (const ref of printed) note(ref, 'PRINTED');
    for (const [ref, lists] of where) {
      // a page may be held by several entries of SCREENS (one state, two languages of use); it may not be both reached and listed as a gap
      const gaps = lists.filter((l) => !l.startsWith('SCREENS'));
      if (gaps.length > 0 && lists.length > gaps.length) problem(`e2e/screens.ts: ${ref} is both a screen and ${gaps.join(', ')}`);
      if (gaps.length > 1) problem(`e2e/screens.ts: ${ref} is in more than one of NOT_BUILT, NOT_REACHED and PRINTED`);
    }
    const seen = new Set<string>();
    for (const s of SCREENS) {
      if (seen.has(s.name)) problem(`e2e/screens.ts: two entries are named ${s.name}`);
      seen.add(s.name);
    }
  }
}

if (problems.length > 0) {
  for (const line of problems) console.log(line);
  console.log(`${problems.length} problem${problems.length === 1 ? '' : 's'}`);
  process.exit(1);
}
console.log('static check: no problems');
