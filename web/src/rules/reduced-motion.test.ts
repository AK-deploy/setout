// SPEC section 5 (the paragraph before the table: under prefers-reduced-motion every animation and
// transition is cut to 1 ms, the wait's string alone keeps its real speed) and section 6 rule 13.
// The design lint holds what a sheet may animate; this file holds that the one reduced-motion rule
// exists as the design writes it, that no other sheet lengthens a motion again under it except the
// wait's string, and that every script that moves something over time asks the person's setting.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sourceText } from '../copy-strings';
import { ROOT, SYSTEM_CSS, cssFiles } from '../design-md';

// A real breach that was not plain to fix: the file, the text found, one line of reason. The closing
// task prints every entry. An entry is never a pass.
const KNOWN: Record<string, string[]> = {
  // the wipe ends on the part's own, unclipped look: holding a clip-path would cut a wrapped value
  lastFrame: ['web/src/ui/model.css: .s5.go .sw-in { animation: s5-sw 120ms linear backwards }'],
};

// Files that move over time by a loop, a timer or a smooth scroll but draw no motion of their own
// (key: path from the repository root; value: why it is not motion).
const NOT_MOTION = new Map<string, string>([
  ['web/src/ui/capture/session.ts', 'the frame loop reads the camera and solves the pose; it draws nothing that moves by itself'],
]);

const MOVER = /requestAnimationFrame\(|\.animate\(|behavior:\s*['"]smooth|setInterval\(/;

type Rule = { selector: string; body: string; media: string[] };

/** Every style rule of a sheet (comments cut) with the conditions of the @media blocks around it; keyframes are skipped. */
function rulesOf(css: string): Rule[] {
  const out: Rule[] = [];
  const walk = (text: string, media: string[]) => {
    let at = 0;
    while (at < text.length) {
      const open = text.indexOf('{', at);
      if (open < 0) break;
      const prelude = text.slice(at, open).trim();
      let depth = 1;
      let i = open + 1;
      while (i < text.length && depth > 0) {
        if (text[i] === '{') depth += 1;
        else if (text[i] === '}') depth -= 1;
        i += 1;
      }
      const inner = text.slice(open + 1, i - 1);
      // a statement such as @import or @charset can sit in front of the next prelude
      const head = prelude.slice(prelude.lastIndexOf(';') + 1).trim();
      if (/^@media\b/.test(head)) walk(inner, [...media, head.replace(/^@media\s*/, '').replace(/\s+/g, ' ')]);
      else if (/^@(supports|layer)\b/.test(head)) walk(inner, media);
      else if (head.startsWith('@')) {
        // @keyframes, @font-face and the like hold no selector that a rule here concerns
      } else out.push({ selector: head, body: inner, media });
      at = i;
    }
  };
  walk(css.replace(/\/\*[\s\S]*?\*\//g, ''), []);
  return out;
}

const sheets = cssFiles().map((file) => ({ file: relative(ROOT, file), rules: rulesOf(readFileSync(file, 'utf8')) }));
const allRules = sheets.flatMap((s) => s.rules.map((r) => ({ ...r, file: s.file })));

const declarations = (body: string): Array<{ prop: string; value: string; important: boolean }> =>
  body
    .split(';')
    .map((d) => d.trim())
    .filter((d) => d.includes(':'))
    .map((d) => {
      const at = d.indexOf(':');
      const raw = d.slice(at + 1).trim();
      return { prop: d.slice(0, at).trim().toLowerCase(), value: raw.replace(/\s*!important\s*$/i, '').trim(), important: /!important\s*$/i.test(raw) };
    });

/** The selectors of a list (split on commas outside brackets). */
function selectorsOf(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < list.length; i += 1) {
    const ch = list[i];
    if (ch === '(' || ch === '[') depth += 1;
    else if (ch === ')' || ch === ']') depth -= 1;
    else if (ch === ',' && depth === 0) {
      parts.push(list.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(list.slice(start).trim());
  return parts.filter(Boolean);
}

/** The last compound selector: what follows the last combinator outside brackets. */
function lastCompound(selector: string): string {
  let depth = 0;
  let start = 0;
  for (let i = 0; i < selector.length; i += 1) {
    const ch = selector[i];
    if (ch === '(' || ch === '[') depth += 1;
    else if (ch === ')' || ch === ']') depth -= 1;
    else if (depth === 0 && /[\s>+~]/.test(ch ?? '')) start = i + 1;
  }
  return selector.slice(start);
}

const reduces = (media: string[]) => media.some((m) => /prefers-reduced-motion:\s*reduce/.test(m));
const noPreference = (media: string[]) => media.some((m) => /prefers-reduced-motion:\s*no-preference/.test(m));
const known = (key: string): string[] => KNOWN[key] ?? [];
const where = (r: { file: string; selector: string }) => `${r.file}: ${r.selector.replace(/\s+/g, ' ')}`;

function sourceFiles(): string[] {
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = resolve(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.tsx?$/.test(entry.name) && !/\.(test|e2e)\.tsx?$/.test(entry.name) && !entry.name.endsWith('.d.ts')) found.push(relative(ROOT, full));
    }
  };
  walk(resolve(ROOT, 'web/src'));
  return found.sort();
}

const isMover = (file: string) => MOVER.test(sourceText(file));

/** A file asks when it names the setting, or imports a helper (lessMotion / reducedMotion) from a file that names it. */
function asks(file: string): boolean {
  const text = sourceText(file);
  if (text.includes('prefers-reduced-motion')) return true;
  const imports = [...text.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)];
  for (const m of imports) {
    if (!/\b(lessMotion|reducedMotion)\b/.test(m[1] ?? '')) continue;
    const base = resolve(dirname(resolve(ROOT, file)), m[2] ?? '');
    for (const candidate of [`${base}.ts`, `${base}.tsx`, resolve(base, 'index.ts'), resolve(base, 'index.tsx')]) {
      if (existsSync(candidate) && sourceText(candidate).includes('prefers-reduced-motion')) return true;
    }
  }
  return false;
}

describe('SPEC section 6 rule 13: every motion stops for a person who asked for less', () => {
  it('the shared sheet cuts every animation and transition to 1 ms', () => {
    const shared = relative(ROOT, SYSTEM_CSS);
    const blocks = sheets.find((s) => s.file === shared)?.rules.filter((r) => reduces(r.media)) ?? [];
    const rule = blocks.find((r) => {
      const list = selectorsOf(r.selector);
      return ['*', '*::before', '*::after'].every((s) => list.includes(s));
    });
    expect(rule, `${shared} holds no reduced-motion rule for *, *::before and *::after`).toBeDefined();
    const want: Array<[string, string]> = [
      ['animation-duration', '1ms'],
      ['animation-delay', '0ms'],
      ['animation-iteration-count', '1'],
      ['transition-duration', '1ms'],
    ];
    const have = declarations(rule?.body ?? '');
    for (const [prop, value] of want) {
      const found = have.find((d) => d.prop === prop);
      expect(found?.value, `${prop} under reduced motion`).toBe(value);
      expect(found?.important, `${prop} under reduced motion is !important`).toBe(true);
    }
    // one such block of the universal selector, not several that could disagree
    const universal = blocks.filter((r) => selectorsOf(r.selector).includes('*'));
    expect(universal.length, 'rules for * under reduced motion in the shared sheet').toBe(1);
  });

  it("the one exception is the wait's string", () => {
    const cuts = new Set(['1ms', '0ms', '0s', 'none']);
    const found: string[] = [];
    for (const r of allRules) {
      if (!reduces(r.media)) continue;
      for (const d of declarations(r.body)) {
        if (!d.important || !['animation-duration', 'animation', 'transition-duration', 'transition'].includes(d.prop)) continue;
        if (d.value.split(',').every((v) => cuts.has(v.trim()))) continue;
        const onlyString = selectorsOf(r.selector).every((s) => /(^|[^\w-])\.lf(?![\w-])/.test(lastCompound(s)));
        if (!onlyString) found.push(`${where(r)} { ${d.prop}: ${d.value} !important }`);
      }
    }
    expect(found.filter((f) => !known('exception').includes(f)), 'a motion that is made long again under reduced motion').toEqual([]);
  });

  it('nothing waits hidden for go under reduced motion', () => {
    const found = allRules
      .filter((r) => r.selector.includes(':not(.go)') && declarations(r.body).some((d) => d.prop === 'visibility' && d.value === 'hidden') && !noPreference(r.media))
      .map(where);
    expect(found.filter((f) => !known('hidden').includes(f)), 'a part hidden for go outside prefers-reduced-motion: no-preference').toEqual([]);
  });

  it('every animation has a last frame', () => {
    const found: string[] = [];
    for (const r of allRules) {
      const decls = declarations(r.body);
      const fill = decls.find((d) => d.prop === 'animation-fill-mode');
      for (const d of decls) {
        if (d.prop !== 'animation' || /^none\b/.test(d.value)) continue;
        if (/\b(both|forwards)\b/.test(d.value)) continue;
        if (fill && /\b(both|forwards)\b/.test(fill.value)) continue;
        found.push(`${where(r)} { animation: ${d.value} }`);
      }
    }
    expect(found.filter((f) => !known('lastFrame').includes(f)), 'an animation that does not keep its last frame').toEqual([]);
  });

  it('a script that moves a thing asks first', () => {
    const movers = sourceFiles().filter(isMover);
    const unasked = movers.filter((f) => !asks(f) && !NOT_MOTION.has(f));
    expect(unasked.filter((f) => !known('movers').includes(f)), 'a script that moves a thing by itself and does not read prefers-reduced-motion').toEqual([]);
  });

  it('the lists are still needed', () => {
    for (const [file, reason] of NOT_MOTION) {
      expect(existsSync(resolve(ROOT, file)), `${file} exists`).toBe(true);
      expect(reason.length, `${file} has a reason`).toBeGreaterThan(0);
      expect(isMover(file), `${file} is still a mover`).toBe(true);
    }
    const files = new Set(allRules.map((r) => r.file));
    const movers = new Set(sourceFiles().filter(isMover));
    for (const [key, list] of Object.entries(KNOWN)) {
      for (const entry of list) {
        if (key === 'movers') expect(movers.has(entry) && !asks(entry), `${entry} is still a mover that does not ask`).toBe(true);
        else expect(files.has(entry.split(':')[0] ?? ''), `${entry} names a sheet`).toBe(true);
      }
    }
  });
});
