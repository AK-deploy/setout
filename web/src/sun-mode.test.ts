/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT, contrast, readCss, readDesign, rootTokens } from './design-md';

/**
 * K32 (motion contract), K33 (Sun mode) and K39 (design preview) as tests over web/src/styles.css and the sources.
 * Sun mode is a block of token values: this reads that block, resolves it against the colours in the front matter of
 * docs/DESIGN.md and computes every allowed pair again, so the high-contrast mode cannot drift below the floor.
 */
const css = readCss().replace(/\/\*[\s\S]*?\*\//g, '');
const design = readDesign();
const root = rootTokens(readCss());
const code = (file: string) => readFileSync(resolve(ROOT, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  expect(start, `${selector} block`).toBeGreaterThanOrEqual(0);
  const end = css.indexOf('}', start);
  const out: Record<string, string> = {};
  for (const decl of css.slice(start + selector.length + 2, end).split(';')) {
    const at = decl.indexOf(':');
    if (at > 0) out[decl.slice(0, at).trim()] = decl.slice(at + 1).trim().replace(/\s+/g, ' ');
  }
  return out;
}

const sun = block(":root[data-contrast='high']");

/** The colour a token has in Sun mode, as #rrggbb: an override resolved through var(), else the front matter value. */
function sunColour(name: string, seen = new Set<string>()): string {
  const own = sun[`--${name}`];
  if (own === undefined) {
    const base = design.colors[name] ?? root[name];
    expect(base, `--${name} has no value`).toBeDefined();
    const alias = /^var\(--([a-z0-9-]+)\)$/.exec(base as string);
    return alias?.[1] ? sunColour(alias[1], seen) : (base as string);
  }
  const alias = /^var\(--([a-z0-9-]+)\)$/.exec(own);
  expect(alias, `--${name}: ${own} should be var(--token)`).not.toBeNull();
  expect(seen.has(name), `--${name} loops`).toBe(false);
  seen.add(name);
  return sunColour(alias![1]!, seen);
}

describe('Sun mode (K33)', () => {
  it('overrides token values only, and only names that exist', () => {
    expect(Object.keys(sun).length).toBeGreaterThan(8);
    for (const [prop, value] of Object.entries(sun)) {
      expect(prop.startsWith('--'), `${prop} is not a custom property`).toBe(true);
      expect(root[prop.slice(2)], `${prop} is not a token of :root`).toBeDefined();
      expect(/#[0-9a-f]{3,8}\b/i.test(value), `${prop}: ${value} has a colour of its own`).toBe(false);
    }
  });

  it('makes paper and card white, secondary text ink, and rule and edge one ink value', () => {
    expect(sunColour('paper')).toBe(design.colors.white);
    expect(sunColour('card')).toBe(design.colors.white);
    expect(sunColour('ink-2')).toBe(design.colors.ink);
    expect(sunColour('ink-3')).toBe(design.colors.ink);
    expect(sunColour('rule')).toBe(design.colors.ink);
    expect(sunColour('edge')).toBe(design.colors.ink);
    expect(sun['--w-2e']).toMatch(/^3px solid/);
  });

  it('removes the four status tints in favour of a white ground', () => {
    for (const name of ['ok-bg', 'bad-bg', 'warn-bg', 'diff-bg']) expect(sunColour(name), name).toBe(design.colors.white);
  });

  it('keeps every allowed pair at its minimum', () => {
    for (const pair of design.pairs) {
      for (const bg of pair.bg) {
        const ratio = contrast(sunColour(pair.fg), sunColour(bg));
        expect(ratio, `${pair.fg} on ${bg} in Sun mode is ${ratio.toFixed(2)}, needs ${pair.min}`).toBeGreaterThanOrEqual(pair.min);
      }
    }
  });

  it('keeps the unsure pair readable and the status inks on the white ground', () => {
    expect(contrast(sunColour('ink'), sunColour('paper-2'))).toBeGreaterThanOrEqual(7);
    for (const ink of ['ok-ink', 'bad-ink', 'warn-ink', 'diff-ink']) expect(contrast(sunColour(ink), sunColour('card')), ink).toBeGreaterThanOrEqual(7);
  });

  it('is switched on by the person only: the stored choice is the only thing that sets the attribute', () => {
    const src = code('web/src/lib/sun.ts');
    expect(src).not.toMatch(/prefers-contrast|prefers-color-scheme|AmbientLight|matchMedia/);
    const hint = code('web/src/ui/SunSwitch.tsx');
    // The hint reads the media query to show a suggestion; it must not call setSun from it.
    expect(hint).toMatch(/prefers-contrast: more/);
    expect(hint).not.toMatch(/useEffect[\s\S]{0,200}setSun\(true\)/);
  });
});

describe('motion contract (K32)', () => {
  const decls = [...css.matchAll(/(?<![\w-])(transition|animation)\s*:\s*([^;}]+)[;}]/g)].map((m) => ({ prop: m[1]!, value: m[2]!.trim() }));

  it('has transitions and animations that use only --dur-1 and --dur-2', () => {
    expect(decls.length).toBeGreaterThan(0);
    for (const d of decls) {
      if (d.value === 'none' || /^0ms/.test(d.value)) continue;
      const times = d.value.match(/\b\d+(\.\d+)?m?s\b/g) ?? [];
      expect(times, `${d.prop}: ${d.value} has a literal duration`).toEqual([]);
      expect(/var\(--dur-[12]\)/.test(d.value), `${d.prop}: ${d.value} has no motion token`).toBe(true);
    }
  });

  it('transitions only colour and translate on controls, never shadow, opacity or size', () => {
    for (const d of decls.filter((x) => x.prop === 'transition')) {
      for (const prop of d.value.split(',').map((p) => p.trim().split(/\s+/)[0])) {
        expect(['background-color', 'border-color', 'transform', 'color']).toContain(prop);
      }
    }
  });

  it('animates only the dimension line, in --dur-2, once', () => {
    const anim = decls.filter((d) => d.prop === 'animation');
    expect(anim.length).toBe(1);
    expect(anim[0]!.value).toMatch(/^dim-draw var\(--dur-2\)/);
    expect(anim[0]!.value).not.toMatch(/infinite/);
  });

  it('zeroes both durations and every transition and animation under reduced motion', () => {
    const at = css.indexOf('@media (prefers-reduced-motion: reduce)');
    expect(at).toBeGreaterThanOrEqual(0);
    const text = css.slice(at, css.indexOf('/* Sun mode', at) > at ? css.indexOf('/* Sun mode', at) : undefined);
    expect(text).toMatch(/--dur-1:\s*0ms/);
    expect(text).toMatch(/--dur-2:\s*0ms/);
    expect(text).toMatch(/transition-duration:\s*0ms\s*!important/);
    expect(text).toMatch(/animation-duration:\s*0ms\s*!important/);
  });
});

describe('design preview (K39)', () => {
  it('has a route only when import.meta.env.DEV is true, and imports the page only then', () => {
    const router = readFileSync(resolve(ROOT, 'web/src/lib/router.tsx'), 'utf8');
    expect(router).toMatch(/import\.meta\.env\.DEV && a === 'design'/);
    const app = readFileSync(resolve(ROOT, 'web/src/App.tsx'), 'utf8');
    expect(app).toMatch(/import\.meta\.env\.DEV \? lazy\(\(\) => import\('\.\/ui\/Design'\)/);
    // The nav does not link to it.
    expect(code('web/src/ui/TopBar.tsx')).not.toMatch(/\/design/);
  });
});
