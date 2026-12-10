// SPEC section 6 rules 11 and 12 (a text size under 16 px; a radius, a shadow, a blur, a gradient,
// a tint, capitals, tracking or italics) as a component can write them: an SVG font-size, an inline
// style, an rx on a rect, an opacity attribute. The design lint reads the stylesheets and is not
// repeated here; this file reads the components' source and the floor of the type scale in tokens.css.
// What a unit test cannot see (the rendered size of a label inside a scaled drawing) is the browser
// test's (e2e/layout.e2e.ts, textUnderFloor).
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sourceText } from '../copy-strings';
import { ROOT } from '../design-md';

// A real breach that was not plain to fix: the file, the text found, one line of reason, written
// `file :: text :: reason`. The closing task prints every entry. An entry is never a pass.
const KNOWN: Record<string, string[]> = {};

// Pages that only print: their sizes are millimetres on A4, which the design lint also leaves out
// with the class `a4`. Left out of the type rule only.
const PAPER = /^web\/src\/ui\/setup\/(A4Sheet|FloorSheet|Plates|CheckRecord)\.tsx$/;

// True rounds: SPEC section 2 ("No radius except true rounds (grid bubbles, a ring, the vial, the
// reticle)") and section 3 S7 item 1 ("the vial window 64 by 16 with true round ends"), and the shapes
// the design's own generators draw rounded (build/*.mjs).
const TRUE_ROUNDS = new Map<string, string>([
  ['web/src/ui/kit/Vial.tsx', 'SPEC 3 S7 item 1: the vial window 64 by 16 with true round ends (build/pictos.mjs and s7.mjs: rect.vwin rx=8)'],
  ['web/src/ui/unit/AnswerHead.tsx', 'SPEC 3 S7 item 1: the vial window 64 by 16 with true round ends (build/s7.mjs: rect.vwin rx=8)'],
  ['web/src/ui/start/Hero.tsx', 'SPEC 2: a ring is a true round (build/s1.mjs: the ring drawn as a rect with the rx of ringBox)'],
  ['web/src/ui/draw/SectionDrawing.tsx', 'the stirrup tie drawn as a rect rx=3 (build/s5.mjs, rect.tie)'],
  ['web/src/ui/draw/FrameDrawings.tsx', 'the stirrup tie drawn as a rect rx=3 (build/s8.mjs, rect.tie)'],
]);

// The three.js materials of the virtual site and of the paper model are pictures, not paint of a
// sheet: left out of the tint rule only. Only the files that today write an opacity are listed (the
// list must stay needed); web/src/scene/*.ts, web/src/ui/capture/SiteView.tsx and web/src/ui/ModelView.tsx
// are the family, and a file of it that gains an opacity is a new hit here until it is added with this reason.
const SCENES = new Map<string, string>([
  ['web/src/scene/build.ts', 'a three.js line material of the virtual site and the paper model: a picture, not paint of a sheet'],
]);

type Hit = { file: string; line: number; text: string };

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (relative(ROOT, full) === 'web/src/rules') continue;
      sourceFiles(full, out);
    } else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && name !== 'design-md.ts' && name !== 'copy-strings.ts') out.push(relative(ROOT, full));
  }
  return out;
}

const FILES = sourceFiles(join(ROOT, 'web/src')).sort();
const LINES = new Map(FILES.map((f) => [f, sourceText(f).split('\n')]));

/** Every line of every component the pattern matches (a fresh global copy per line). */
const hits = (re: RegExp, skip: (file: string) => boolean = () => false): Hit[] => {
  const out: Hit[] = [];
  for (const file of FILES) {
    if (skip(file)) continue;
    LINES.get(file)!.forEach((text, i) => {
      if (new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`).test(text)) out.push({ file, line: i + 1, text: text.trim() });
    });
  }
  return out;
};

const show = (h: Hit) => `${h.file}:${h.line}  ${h.text.slice(0, 140)}`;
const known = (rule: string, h: Hit) => (KNOWN[rule] ?? []).some((k) => k.startsWith(`${h.file} :: ${h.text.slice(0, 140)}`));

// The patterns, as the task writes them.
const FONT_SIZE_ATTR = /\bfontSize\s*[=:]\s*\{?\s*["']?(\d+(?:\.\d+)?)(px)?["']?/g;
const FONT_SIZE_CSS = /font-size\s*[=:]\s*["']?(\d+(?:\.\d+)?)(px)?/g;
const FONT_SHORT = /font:\s*["'`][^"'`]*?\b(\d+(?:\.\d+)?)px/g;
const CAPS_TRACKING_ITALIC = /textTransform|letterSpacing|text-transform|letter-spacing|fontStyle\s*[=:]\s*["']italic|font-style\s*[=:]\s*["']?italic/;
const PAINT = /borderRadius|border-radius|boxShadow|box-shadow|textShadow|text-shadow|backdropFilter|backdrop-filter|<(linearGradient|radialGradient|filter|feGaussianBlur|feDropShadow)\b|filter\s*[=:]\s*["'`{]/;
const ROUNDED_RECT = /<rect\b[^>]*\b(rx|ry)=/;
const OPACITY = /\b(opacity|fillOpacity|strokeOpacity|fill-opacity|stroke-opacity)\s*[=:]\s*\{?\s*["']?(\d*\.?\d+)/g;

/** The sizes in px a line writes as a plain number under the floor; an expression is not read. */
function smallSizes(line: string): number[] {
  const found: number[] = [];
  for (const re of [FONT_SIZE_ATTR, FONT_SIZE_CSS, FONT_SHORT]) {
    for (const m of line.matchAll(new RegExp(re.source, 'g'))) found.push(Number(m[1]));
  }
  return found.filter((n) => n < 16);
}
const tints = (line: string): number[] => [...line.matchAll(new RegExp(OPACITY.source, 'g'))].map((m) => Number(m[2])).filter((n) => n !== 0 && n !== 1);

describe('inline look (SPEC section 6 rules 11 and 12)', () => {
  it('catches what it is meant to catch', () => {
    expect(smallSizes('<text fontSize={11}>')).toEqual([11]);
    expect(smallSizes('<text fontSize={16}>')).toEqual([]);
    expect(smallSizes("style={{ fontSize: '12px' }}")).toEqual([12]);
    expect(smallSizes("style={{ font: '600 13px Hind' }}")).toEqual([13]);
    expect(smallSizes('<text fontSize={16 / k}>')).toEqual([]);
    expect(PAINT.test('style={{ borderRadius: 8 }}')).toBe(true);
    expect(PAINT.test('style={{ borderRadius: 0 }}')).toBe(true);
    expect(PAINT.test('style={{ width: 8 }}')).toBe(false);
    expect(ROUNDED_RECT.test('<rect rx="4" />')).toBe(true);
    expect(ROUNDED_RECT.test('<rect width="8" />')).toBe(false);
    expect(tints('opacity={0.4}')).toEqual([0.4]);
    expect(tints('opacity={1}')).toEqual([]);
    expect(tints('opacity={0}')).toEqual([]);
    expect(CAPS_TRACKING_ITALIC.test("style={{ textTransform: 'uppercase' }}")).toBe(true);
    expect(CAPS_TRACKING_ITALIC.test('style={{ margin: 0 }}')).toBe(false);
  });

  it('rule 11: tokens.css has no text size under 16 px, and five sizes besides the display sizes', () => {
    const css = readFileSync(join(ROOT, 'web/src/styles/tokens.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const sizes = [...css.matchAll(/(--s-[a-z0-9-]+)\s*:\s*([\d.]+)(rem|px)\s*;/g)].map((m) => ({ name: m[1], px: Number(m[2]) * (m[3] === 'rem' ? 16 : 1) }));
    expect(sizes.length, 'the type scale is in tokens.css').toBeGreaterThan(0);
    expect(sizes.filter((s) => s.px < 16).map((s) => `${s.name} ${s.px}px`)).toEqual([]);
    expect([...new Set(sizes.map((s) => s.px))].sort((a, b) => a - b)).toEqual([16, 17, 22, 28, 38, 112]);
  });

  it('rule 11: no component writes a text size under 16 px', () => {
    const bad = hits(/fontSize|font-size|font:\s*["'`]/, (f) => PAPER.test(f)).filter((h) => smallSizes(h.text).length > 0 && !known('type', h));
    expect(bad.map(show)).toEqual([]);
  });

  it('rule 11: no capitals, tracking or italics from script', () => {
    const bad = hits(CAPS_TRACKING_ITALIC).filter((h) => !known('caps', h));
    expect(bad.map(show)).toEqual([]);
  });

  it('rule 12: no radius, shadow, blur or gradient from script', () => {
    const bad = hits(PAINT).filter((h) => !known('paint', h));
    expect(bad.map(show)).toEqual([]);
    const rounded = hits(ROUNDED_RECT).filter((h) => !TRUE_ROUNDS.has(h.file) && !known('paint', h));
    expect(rounded.map(show)).toEqual([]);
  });

  it('rule 12: no tint', () => {
    const bad = hits(OPACITY, (f) => SCENES.has(f)).filter((h) => tints(h.text).length > 0 && !known('tint', h));
    expect(bad.map(show)).toEqual([]);
  });

  it('the lists are still needed', () => {
    const stale: string[] = [];
    const needs = (file: string, still: boolean, list: string) => {
      if (!existsSync(join(ROOT, file))) stale.push(`${list}: ${file} does not exist`);
      else if (!still) stale.push(`${list}: ${file} no longer has a hit`);
    };
    for (const file of TRUE_ROUNDS.keys()) needs(file, (LINES.get(file) ?? []).some((l) => ROUNDED_RECT.test(l)), 'TRUE_ROUNDS');
    for (const file of SCENES.keys()) needs(file, (LINES.get(file) ?? []).some((l) => tints(l).length > 0), 'SCENES');
    const rules: Record<string, (l: string) => boolean> = {
      type: (l) => smallSizes(l).length > 0,
      caps: (l) => CAPS_TRACKING_ITALIC.test(l),
      paint: (l) => PAINT.test(l) || ROUNDED_RECT.test(l),
      tint: (l) => tints(l).length > 0,
    };
    for (const [rule, entries] of Object.entries(KNOWN)) {
      const holds = rules[rule];
      if (!holds) {
        stale.push(`KNOWN.${rule} is not a rule of this file`);
        continue;
      }
      for (const entry of entries) {
        const file = entry.split(' :: ')[0] ?? '';
        needs(file, (LINES.get(file) ?? []).some((l) => holds(l)), `KNOWN.${rule}`);
      }
    }
    expect(stale).toEqual([]);
  });
});
