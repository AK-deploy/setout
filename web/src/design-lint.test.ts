/// <reference types="node" />
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DESIGN_MD, ROOT, readCss, rootTokens } from './design-md';

/**
 * The style lint of docs/DESIGN.md section 8, run by `npm test`. It reads web/src/styles.css and fails on the
 * things the "Do not" list forbids: a hex colour outside :root, text under 14 px, a control under 48 px, uppercase or
 * tracked text, a shadow, a radius outside 0 / 4 px / 50%, a gradient other than the two tokens, a dashed border,
 * a runtime CDN, total font bytes over 500 KB, and a missing honesty string.
 */

interface Decl {
  selector: string;
  prop: string;
  value: string;
  inPrint: boolean;
  inRoot: boolean;
}

function parseCss(css: string): Decl[] {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out: Decl[] = [];
  const headers: string[] = [];
  let buf = '';
  let depthParen = 0;
  const flush = () => {
    const text = buf.trim();
    buf = '';
    if (!text) return;
    const at = text.indexOf(':');
    if (at < 0) return;
    const rule = headers[headers.length - 1] ?? '';
    const inPrint = headers.some((h) => /^@media[^{]*\bprint\b/.test(h));
    out.push({
      selector: rule.replace(/\s+/g, ' '),
      prop: text.slice(0, at).trim(),
      value: text.slice(at + 1).trim().replace(/\s+/g, ' '),
      inPrint,
      inRoot: rule === ':root',
    });
  };
  for (const ch of clean) {
    if (ch === '(') depthParen += 1;
    if (ch === ')') depthParen -= 1;
    if (ch === '{' && depthParen === 0) {
      headers.push(buf.trim());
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

const css = readCss();
const decls = parseCss(css);
const tokens = rootTokens(css);
const where = (d: Decl) => `${d.selector} { ${d.prop}: ${d.value} }`;

/** Resolve `var(--x)` once against :root, so `min-height: var(--target)` reads as 48px. */
function resolveVars(value: string): string {
  return value.replace(/var\(--([a-z0-9-]+)\)/g, (m, name: string) => tokens[name] ?? m);
}

/** A length in CSS px. Handles px, rem (16), pt (4/3) and mm; returns undefined for anything it cannot resolve. */
function toPx(value: string): number | undefined {
  const m = /^(-?\d*\.?\d+)(px|rem|pt|mm)?$/.exec(resolveVars(value).trim());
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

describe('styles.css lint', () => {
  it('parses a stylesheet with declarations', () => {
    expect(decls.length).toBeGreaterThan(500);
    expect(decls.some((d) => d.inRoot && d.prop === '--paper')).toBe(true);
  });

  it('has no hex colour outside :root', () => {
    const bad = decls.filter((d) => !d.inRoot && /#[0-9a-f]{3,8}\b/i.test(d.value)).map(where);
    expect(bad).toEqual([]);
  });

  it('has no rgb/hsl colour outside :root (a scrim is a token)', () => {
    const bad = decls.filter((d) => !d.inRoot && /\b(rgba?|hsla?)\(/i.test(d.value)).map(where);
    expect(bad).toEqual([]);
  });

  it('sets no text under 14 px outside print', () => {
    const bad: string[] = [];
    for (const d of decls) {
      if (d.inPrint) continue;
      let size: number | undefined;
      if (d.prop === 'font-size') size = toPx(d.value);
      if (d.prop === 'font') {
        const m = /(?:^|\s)(\d*\.?\d+(?:px|rem|pt))(?:\/|\s|$)/.exec(d.value);
        if (m?.[1]) size = toPx(m[1]);
      }
      if (size !== undefined && size < 14 - 1e-9) bad.push(`${where(d)} is ${size.toFixed(2)}px`);
    }
    expect(bad).toEqual([]);
  });

  it('gives every button, input, select, tab and segmented cell a min-height of at least 48 px', () => {
    // `.link` is left out on purpose: a dense inline link may be 44 px with 16 px of invisible padding to the next target (DESIGN.md 3.5).
    const control = /\.btn\b|(^|[\s,>])(input|select|textarea)\b|\.seg button|\.pill\b|\.icon\b|\[role='tab'\]/;
    const exempt = /type='checkbox'|type='range'/;
    const bad: string[] = [];
    for (const d of decls) {
      if (d.inPrint || d.inRoot || d.prop !== 'min-height') continue;
      if (!control.test(d.selector) || exempt.test(d.selector)) continue;
      const px = toPx(d.value);
      if (px === undefined || px < 48) bad.push(where(d));
    }
    expect(bad).toEqual([]);
  });

  it('never sets text-transform: uppercase', () => {
    expect(decls.filter((d) => d.prop === 'text-transform' && /uppercase/.test(d.value)).map(where)).toEqual([]);
  });

  it('keeps letter-spacing at 0 outside print', () => {
    const bad = decls.filter((d) => !d.inPrint && d.prop === 'letter-spacing' && !/^(0|0px|normal)$/.test(d.value)).map(where);
    expect(bad).toEqual([]);
  });

  it('has no box-shadow or text-shadow', () => {
    const bad = decls.filter((d) => /^(box|text)-shadow$/.test(d.prop) && d.value !== 'none').map(where);
    expect(bad).toEqual([]);
  });

  it('uses only the radii 0, 4px and 50%', () => {
    const allowed = new Set(['0', '0px', '4px', '50%', 'var(--r-0)', 'var(--r-4)', 'var(--r-disc)', 'var(--radius)']);
    const bad = decls
      .filter((d) => /radius/.test(d.prop) && !d.prop.startsWith('--'))
      .filter((d) => d.value.split(' ').some((part) => !allowed.has(part)))
      .map(where);
    expect(bad).toEqual([]);
  });

  it('has no gradient other than --hatch and --scale-bar', () => {
    const bad = decls
      .filter((d) => /gradient\(/.test(d.value) && !(d.inRoot && (d.prop === '--hatch' || d.prop === '--scale-bar')))
      .map(where);
    expect(bad).toEqual([]);
  });

  it('has no dashed border, opacity-based grey, or endless animation', () => {
    const bad = decls
      .filter(
        (d) =>
          (/^border/.test(d.prop) && /dashed|dotted/.test(d.value)) ||
          (d.prop === 'opacity' && d.value !== '1') ||
          (/^animation/.test(d.prop) && /infinite/.test(d.value)),
      )
      .map(where);
    expect(bad).toEqual([]);
  });

  it('names its own focus ring and honours reduced motion', () => {
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline:[^}]*var\(--focus\)/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*transition-duration: 0ms/);
  });
});

describe('fonts and runtime requests', () => {
  const main = readFileSync(join(ROOT, 'web/src/main.tsx'), 'utf8');
  const imports = [...main.matchAll(/import '(@fontsource\/[^']+\.css)'/g)].map((m) => m[1]!);

  /** The woff2 files a browser downloads for the imported fontsource css (it ignores the woff fallback). */
  function woff2Files(): { file: string; bytes: number }[] {
    const seen = new Map<string, number>();
    for (const spec of imports) {
      const cssFile = resolve(ROOT, 'node_modules', spec);
      const text = readFileSync(cssFile, 'utf8');
      for (const m of text.matchAll(/url\(([^)]+\.woff2)\)/g)) {
        const file = resolve(dirname(cssFile), m[1]!.replace(/["']/g, ''));
        seen.set(file, statSync(file).size);
      }
    }
    return [...seen].map(([file, bytes]) => ({ file, bytes }));
  }

  it('imports fonts from @fontsource by subset, and nothing else', () => {
    expect(imports.length).toBeGreaterThan(5);
    for (const spec of imports) {
      expect(spec, spec).toMatch(/^@fontsource\/(ibm-plex-sans|ibm-plex-sans-devanagari|ibm-plex-mono)\/(latin|devanagari)-\d{3}\.css$/);
    }
    expect(imports).toContain('@fontsource/ibm-plex-sans-devanagari/devanagari-500.css');
    expect(imports).toContain('@fontsource/ibm-plex-sans-devanagari/devanagari-700.css');
    // Devanagari 400 is not used: Hindi body is weight 500 (docs/DESIGN.md 3.2).
    expect(imports).not.toContain('@fontsource/ibm-plex-sans-devanagari/devanagari-400.css');
  });

  it('ships at most 500 KB of font files', () => {
    const files = woff2Files();
    const total = files.reduce((sum, f) => sum + f.bytes, 0);
    console.info(`font bytes: ${(total / 1024).toFixed(0)} KB in ${files.length} woff2 files`);
    expect(files.length).toBeGreaterThan(5);
    expect(total).toBeLessThanOrEqual(500 * 1024);
  });

  it('requests nothing from a CDN at runtime', () => {
    const html = readFileSync(join(ROOT, 'web/index.html'), 'utf8');
    expect(html).not.toMatch(/<(link|script)[^>]+(href|src)="https?:/i);
    expect(css).not.toMatch(/@import\s+url\(\s*['"]?https?:/i);
    expect(css).not.toMatch(/url\(\s*['"]?https?:/i);
    expect(main).not.toMatch(/https?:\/\/(fonts|cdn)/i);
  });
});

/** Every .ts and .tsx source the app is built from, test files left out. */
function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && name !== 'design-md.ts') out.push(full);
  }
  return out;
}

describe('honesty strings (docs/DESIGN.md section 2) are in the sources', () => {
  const md = readFileSync(DESIGN_MD, 'utf8');
  const section = md.slice(md.indexOf('## 2. Honesty labels'), md.indexOf('## 3. Tokens'));
  const rows = section.split('\n').filter((l) => /^\|/.test(l) && !/^\|[-| ]+\|$/.test(l)).slice(1);
  const sources = [...sourceFiles(join(ROOT, 'web/src')), ...sourceFiles(join(ROOT, 'shared'))]
    .map((f) => readFileSync(f, 'utf8'))
    .join('\n');
  // Strings in the source are written with straight quotes escaped or not; compare on the characters only.
  const haystack = sources.replace(/\\(['"])/g, '$1');

  // Rows whose cells are patterns or examples, not exact strings. They are covered by their own tests.
  const patterns = new Set(['Confidence band']);

  const cases = rows.flatMap((row) => {
    const cells = row.split('|').map((c) => c.trim());
    const label = cells[1] ?? '';
    if (patterns.has(label)) return [];
    const spans = (text: string | undefined) => [...(text ?? '').matchAll(/`([^`]+)`/g)].map((m) => m[1]!);
    return [
      ...spans(cells[2]).map((text) => ({ label, lang: 'English', text })),
      ...spans(cells[3]).map((text) => ({ label, lang: 'Hindi', text })),
    ];
  });

  it('lists every label of section 2', () => {
    expect(new Set(cases.map((c) => c.label)).size).toBeGreaterThanOrEqual(8);
  });

  it.each(cases)('$label, $lang: $text', ({ text }) => {
    // The source may build a label from parts (`{level} {severity}`, `a · b`); try the whole string first, then every word.
    const whole = haystack.includes(text);
    const parts = text.split(/\s·\s|\s+|:$/).filter((p) => p.length > 0);
    expect(whole || (parts.length > 0 && parts.every((p) => haystack.includes(p))), `"${text}" is not in web/src or shared`).toBe(true);
  });

  it('has the sources it scans', () => {
    expect(existsSync(join(ROOT, 'web/src/ui/Findings.tsx'))).toBe(true);
    expect(relative(ROOT, DESIGN_MD)).toBe('docs/DESIGN.md');
  });
});
