import type { BuildingElement } from '../../../../shared/types';

export type SectionForm = 'column' | 'beam' | 'plinth_beam' | 'slab' | 'wall' | 'chajja' | 'guardrail' | 'scaffold' | 'starter_bars' | 'outline';

export interface SectionFacts {
  form: SectionForm;
  /** the figures lettered on the drawing, as the data writes them */
  a?: string;
  b?: string;
  /** column: how many bars in all; beam: top and bottom */
  bars?: { total: number } | { top: number; bottom: number };
  /** the name for a screen reader: English, Hindi */
  name: readonly [string, string];
  vw: number;
  vh: number;
}

const SIZE = /(\d+)\s*×\s*(\d+)/;
const COLUMN_BARS = /^(\d+) nos\. \d+ mm(?: \+ (\d+) nos\. \d+ mm)?$/;
const BEAM_BARS = /^(\d+) nos\. \d+ mm top, (\d+) nos\. \d+ mm bottom$/;
const FIRST_NUMBER = /(\d+)/;

const COUNT_WORDS: Readonly<Record<number, readonly [string, string]>> = {
  4: ['four', 'चार'],
  6: ['six', 'छह'],
  8: ['eight', 'आठ'],
  10: ['ten', 'दस'],
  12: ['twelve', 'बारह'],
};

const OUTLINE: SectionFacts = { form: 'outline', name: ['Outline', 'आउटलाइन'], vw: 112, vh: 140 };

function barWord(total: number): readonly [string, string] {
  return COUNT_WORDS[total] ?? [String(total), String(total)];
}

/** What a section draws of an element, read from its kind and the props the schedule states. A figure the data does not hold is not drawn: such an element gets the outline. */
export function sectionFacts(element: Pick<BuildingElement, 'kind' | 'props'>): SectionFacts {
  const prop = (key: string): string => String(element.props[key] ?? '');
  const number = (key: string): string | undefined => FIRST_NUMBER.exec(prop(key))?.[1];
  switch (element.kind) {
    case 'column': {
      const size = SIZE.exec(prop('Size'));
      if (!size) return OUTLINE;
      const [, a, b] = size;
      const m = COLUMN_BARS.exec(prop('Main bars'));
      const total = m ? Number(m[1]) + Number(m[2] ?? 0) : 0;
      if (total > 0) {
        const [en, hi] = barWord(total);
        return { form: 'column', a, b, bars: { total }, name: [`Section, ${a} by ${b} mm, ${en} bars`, `सेक्शन, ${a} × ${b} mm, ${hi} सरिये`], vw: 112, vh: 140 };
      }
      return { form: 'column', a, b, name: [`Section, ${a} by ${b} mm`, `सेक्शन, ${a} × ${b} mm`], vw: 112, vh: 140 };
    }
    case 'beam':
    case 'plinth_beam': {
      const size = SIZE.exec(prop('Size'));
      if (!size) return OUTLINE;
      const [, a, b] = size;
      const m = BEAM_BARS.exec(prop('Main bars'));
      const name: [string, string] = [`Section, ${a} by ${b} mm`, `सेक्शन, ${a} × ${b} mm`];
      const base = { form: element.kind, a, b, name, vw: 126, vh: 140 } as const;
      return m ? { ...base, bars: { top: Number(m[1]), bottom: Number(m[2]) } } : base;
    }
    case 'slab': {
      const a = number('Thickness');
      return a ? { form: 'slab', a, name: [`Section, ${a} mm thick`, `सेक्शन, ${a} mm मोटा`], vw: 112, vh: 140 } : OUTLINE;
    }
    case 'wall': {
      const a = number('Thickness');
      return a ? { form: 'wall', a, name: [`Section, ${a} mm brick`, `सेक्शन, ${a} mm ईंट`], vw: 112, vh: 140 } : OUTLINE;
    }
    case 'chajja': {
      const a = number('Projection');
      return a ? { form: 'chajja', a, name: [`Section, projection ${a} mm`, `सेक्शन, ${a} mm बाहर`], vw: 112, vh: 140 } : OUTLINE;
    }
    case 'guardrail': {
      const a = number('Top rail height');
      return a ? { form: 'guardrail', a, name: [`Elevation, top rail ${a} mm`, `एलिवेशन, ऊपरी रेल ${a} mm`], vw: 112, vh: 140 } : OUTLINE;
    }
    case 'scaffold': {
      const a = number('Lift height');
      const b = number('Width');
      return a && b ? { form: 'scaffold', a, b, name: [`Elevation, lift ${a} mm`, `एलिवेशन, लिफ़्ट ${a} mm`], vw: 112, vh: 140 } : OUTLINE;
    }
    case 'starter_bars': {
      const a = number('Projection');
      return a ? { form: 'starter_bars', a, name: [`Elevation, bars projecting ${a} mm`, `एलिवेशन, ${a} mm निकले सरिये`], vw: 112, vh: 140 } : OUTLINE;
    }
    default:
      return OUTLINE;
  }
}

export interface BarDot {
  cx: number;
  cy: number;
  r: number;
}

/** The bars of a column's section: the corners first (r 3.6), then the rest in rows along the two long sides (r 2.7), left then right. */
export function columnBars(total: number, x: number, y: number, w: number, h: number): BarDot[] {
  const corners: BarDot[] = [
    { cx: x + 13, cy: y + 13, r: 3.6 },
    { cx: x + w - 13, cy: y + 13, r: 3.6 },
    { cx: x + 13, cy: y + h - 13, r: 3.6 },
    { cx: x + w - 13, cy: y + h - 13, r: 3.6 },
  ];
  if (total < 4) return corners.slice(0, Math.max(0, total));
  const out = [...corners];
  const rest = total - 4;
  const k = Math.ceil(rest / 2);
  for (let j = 1; j <= k; j++) {
    const cy = y + 13 + ((h - 26) * j) / (k + 1);
    out.push({ cx: x + 13, cy, r: 2.7 });
    if (out.length - 4 < rest) out.push({ cx: x + w - 13, cy, r: 2.7 });
  }
  return out;
}

/** n dots evenly from x0 to x1 on one line; a single dot is in the middle. */
export function rowBars(n: number, x0: number, x1: number, cy: number, r: number): BarDot[] {
  if (n <= 0) return [];
  if (n === 1) return [{ cx: (x0 + x1) / 2, cy, r }];
  return Array.from({ length: n }, (_, i) => ({ cx: x0 + ((x1 - x0) * i) / (n - 1), cy, r }));
}
