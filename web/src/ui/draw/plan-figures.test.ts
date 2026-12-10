import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PlanDrawing } from './PlanDrawing';
import { planFigures, type PlanFigures, type Slot } from './plan-figures';
import { shotPage } from './testing/shot';

const BX = [3600, 4200, 3600];
const BZ = [4000, 4500];
const sample = planFigures(BX, BZ);
const sample2 = planFigures(BX, BZ, { step2: true });
const markup = (f: PlanFigures): string => renderToStaticMarkup(createElement(PlanDrawing, { figures: f }));
const near = (a: number, b: number, d = 0.2): void => expect(Math.abs(a - b)).toBeLessThanOrEqual(d);

/** the centre of a slot in px of the drawing */
const centre = (f: PlanFigures, s: Slot): [number, number] => [(s.left / 100) * f.width, (s.top / 100) * f.height];
const overlap = (a: [number, number, number, number], b: [number, number, number, number]): boolean =>
  Math.abs(a[0] - b[0]) < (a[2] + b[2]) / 2 && Math.abs(a[1] - b[1]) < (a[3] + b[3]) / 2;

describe('the sample plan, step one', () => {
  it('is 328 by 344 with its lines where the mock puts them', () => {
    expect(sample.width).toBe(328);
    expect(sample.height).toBe(344);
    expect(sample.ys).toBe(54);
    expect(sample.fy).toBe(24);
    [100, 155.6, 220.4, 276].forEach((x, i) => near(sample.xs[i]!, x));
    [144, 208, 280].forEach((z, i) => near(sample.zs[i]!, z));
    expect(sample.namesX).toEqual(['1', '2', '3', '4']);
    expect(sample.namesZ).toEqual(['A', 'B', 'C']);
  });

  it('names five fields, the top ones 30 px above the string', () => {
    expect(sample.fields).toHaveLength(5);
    const top = sample.fields.filter((f) => f.key === 'baysX');
    expect(top.map((f) => f.width)).toEqual([54, 54, 54]);
    expect(top.map((f) => f.name)).toEqual([
      ['Bay 1 to 2', 'बे 1 से 2'],
      ['Bay 2 to 3', 'बे 2 से 3'],
      ['Bay 3 to 4', 'बे 3 से 4'],
    ]);
    for (const f of top) expect(f.top).toBeCloseTo((24 / 344) * 100, 1);
    // the 48 px box of a figure ends 6 px above the string
    expect(centre(sample, top[0]!)[1] + 24).toBeCloseTo(sample.ys - 6, 0);
    const side = sample.fields.filter((f) => f.key === 'baysZ');
    expect(side.map((f) => f.width)).toEqual([56, 56]);
    expect(side.map((f) => f.name[0])).toEqual(['Bay A to B', 'Bay B to C']);
    expect(side.map((f) => f.name[1])).toEqual(['बे A से B', 'बे B से C']);
    expect(side.map((f) => f.index)).toEqual([0, 1]);
  });

  it('names four buttons', () => {
    expect(sample.buttons.map((b) => [b.key, ...b.name])).toEqual([
      ['addX', 'Add a bay, grid 1 to 4', 'बे जोड़ें, ग्रिड 1 से 4'],
      ['removeX', 'Remove bay 3 to 4', 'बे हटाएँ, 3 से 4'],
      ['addZ', 'Add a bay, grid A to C', 'बे जोड़ें, ग्रिड A से C'],
      ['removeZ', 'Remove bay B to C', 'बे हटाएँ, B से C'],
    ]);
  });

  it('keeps a plus and its minus 56 px apart, and every box clear of every other', () => {
    const [px, py] = sample.plusX!;
    const [mx, my] = sample.minusX!;
    expect(Math.hypot(mx - px, my - py)).toBe(56);
    const [qx, qy] = sample.plusZ!;
    const [nx, ny] = sample.minusZ!;
    expect(Math.hypot(nx - qx, ny - qy)).toBe(56);

    const fields = sample.fields.map((f) => ({ f, box: [...centre(sample, f), f.width!, 48] as [number, number, number, number] }));
    const buttons = sample.buttons.map((b) => [...centre(sample, b), 48, 48] as [number, number, number, number]);
    const bubbles = [
      ...sample.xs.map((x) => [x, sample.by, 23, 23] as [number, number, number, number]),
      ...sample.zs.map((z) => [sample.lbx, z, 23, 23] as [number, number, number, number]),
    ];
    for (const { box } of fields) {
      for (const other of [...bubbles, ...buttons]) expect(overlap(box, other)).toBe(false);
    }
    for (let i = 0; i < fields.length; i += 1) {
      for (let j = i + 1; j < fields.length; j += 1) expect(overlap(fields[i]!.box, fields[j]!.box)).toBe(false);
    }
    for (let i = 0; i < buttons.length; i += 1) {
      for (let j = i + 1; j < buttons.length; j += 1) expect(overlap(buttons[i]!, buttons[j]!)).toBe(false);
    }
  });
});

describe('other plans', () => {
  it('widens the drawing for five bays of 3000, none under 55 px', () => {
    const f = planFigures([3000, 3000, 3000, 3000, 3000], BZ);
    expect(f.width).toBeGreaterThan(328);
    for (let i = 1; i < f.xs.length; i += 1) expect(f.xs[i]! - f.xs[i - 1]!).toBeGreaterThanOrEqual(55 - 0.2);
  });

  it('has no remove button with one bay each way', () => {
    const f = planFigures([3600], [4000]);
    expect(f.buttons.map((b) => b.key)).toEqual(['addX', 'addZ']);
    expect(f.minusX).toBeUndefined();
    expect(f.minusZ).toBeUndefined();
  });

  it('draws equal bays when a figure is not written yet, and still names its fields', () => {
    const f = planFigures([undefined, undefined], [undefined]);
    expect(f.xs[1]! - f.xs[0]!).toBeGreaterThanOrEqual(58);
    expect(f.zs[1]! - f.zs[0]!).toBeGreaterThanOrEqual(56);
    expect(f.fields.map((s) => s.name[0])).toEqual(['Bay 1 to 2', 'Bay 2 to 3', 'Bay A to B']);
    const g = planFigures([3600, 0, Number.NaN, -5], [4000]);
    expect(g.xs[1]! - g.xs[0]!).toBeCloseTo(g.xs[2]! - g.xs[1]!, 1);
  });

  it('throws for a list with no bay', () => {
    expect(() => planFigures([], BZ)).toThrow(RangeError);
    expect(() => planFigures(BX, [])).toThrow(RangeError);
  });
});

describe('step two', () => {
  it('is 328 by 394 and keeps the top figures where they were', () => {
    expect(sample2.width).toBe(328);
    expect(sample2.height).toBe(394);
    const top = sample2.fields.filter((f) => f.key === 'baysX');
    expect(top).toHaveLength(3);
    for (const f of top) expect(f.top).toBeCloseTo((24 / 394) * 100, 1);
    expect(sample2.plusX).toBeUndefined();
    expect(sample2.minusZ).toBeUndefined();
  });

  it('has twelve column buttons, named for their state', () => {
    expect(sample2.buttons).toHaveLength(12);
    expect(sample2.buttons.map((b) => b.ref)).toEqual(['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4', 'C1', 'C2', 'C3', 'C4']);
    const f = planFigures(BX, BZ, { step2: true, flags: { C1: 'P1' } });
    const by = (ref: string): Slot => f.buttons.find((b) => b.ref === ref)!;
    expect(by('C1').name).toEqual(['Column C1, QR sheet P1, press to remove', 'कॉलम C1, QR शीट P1, हटाने के लिए दबाएँ']);
    expect(by('A1').name).toEqual(['Column A1, press to place a QR sheet', 'कॉलम A1, QR शीट लगाने के लिए दबाएँ']);
    expect(by('B3').key).toBe('column');
  });

  it('keeps neighbouring 48 px squares apart', () => {
    const boxes = sample2.buttons.map((b) => [...centre(sample2, b), 48, 48] as [number, number, number, number]);
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) expect(overlap(boxes[i]!, boxes[j]!)).toBe(false);
    }
  });
});

describe('PlanDrawing markup', () => {
  const texts = (html: string, cls: string): string[] => [...html.matchAll(new RegExp(`<text class="${cls}"[^>]*>([^<]*)</text>`, 'g'))].map((m) => m[1]!);

  it('step one of the sample: bubbles, columns, plus bubbles, minus cells, one whole string', () => {
    const html = markup(sample);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('class="dwg"');
    expect(texts(html, 'bt')).toEqual(['1', '2', '3', '4', 'A', 'B', 'C']);
    expect(html.match(/class="col"/g)).toHaveLength(12);
    expect(html.match(/<circle class="gb"/g)).toHaveLength(2);
    expect(html.match(/<rect class="mb" [^>]*width="24" height="24"/g)).toHaveLength(2);
    expect(html).not.toMatch(/<circle class="mb"/);
    expect(html).toContain('d="M92 54H284M');
    // four ticks on the top string, three on the left one
    expect(html.match(/class="dk"/g)).toHaveLength(7);
    expect(html.match(/class="dk" d="M\d+(\.\d)? 59l10 -10"/g)).toHaveLength(4);
    expect(html).not.toContain('<input');
    expect(html).not.toContain('<button');
    expect(html).not.toContain('#');
  });

  it('step two with one flag: twelve big squares, one inked, one sheet name, no plus', () => {
    const html = markup(planFigures(BX, BZ, { step2: true, flags: { C1: 'P1' } }));
    expect(html.match(/class="col big/g)).toHaveLength(12);
    expect(html.match(/class="col big is-on"/g)).toHaveLength(1);
    expect(html.match(/class="ct"/g)).toHaveLength(1);
    expect(texts(html, 'ct')).toEqual(['P1']);
    expect(html).not.toContain('class="gb"');
    expect(html).not.toContain('class="mb"');
    expect(html).not.toContain('#');
  });

  it('draws no broken bay for a string that is full', () => {
    const f = planFigures(Array(12).fill(3000), BZ);
    const html = markup(f);
    expect(html.match(/<circle class="gb"/g)).toHaveLength(1);
  });

  it('has a stylesheet with no colour written', () => {
    const css = readFileSync(new URL('./figures.css', import.meta.url), 'utf8');
    expect(css).not.toContain('#');
    expect(css).not.toMatch(/rgb|hsl/);
    expect(css).toContain('.dwg .dl { fill: none; stroke: var(--ink); stroke-width: var(--w1); }');
    expect(css).toContain('.dwg .dk { fill: none; stroke: var(--ink); stroke-width: var(--w2); }');
  });
});

describe('twelve bays is the most', () => {
  it('offers no plus on a string that already has twelve bays', () => {
    const f = planFigures(Array(12).fill(3000), BZ);
    expect(f.buttons.some((b) => b.key === 'addX')).toBe(false);
    expect(f.buttons.some((b) => b.key === 'addZ')).toBe(true);
    expect(f.plusX).toBeUndefined();
    expect(f.plusZ).toBeDefined();
    const g = planFigures(BX, Array(12).fill(4000));
    expect(g.plusZ).toBeUndefined();
    expect(g.buttons.some((b) => b.key === 'addZ')).toBe(false);
  });
});

describe('looking', () => {
  it('writes the step-one and the step-two drawing when DRAW_SHOT_DIR is set', () => {
    const box = (f: PlanFigures): string => `<div style="width:328px;margin:0 0 16px 16px">${markup(f)}</div>`;
    const flagged = planFigures(BX, BZ, { step2: true, flags: { C1: 'P1', C4: 'P2', A2: 'P3' } });
    shotPage('plan', box(sample) + box(flagged), ['web/src/ui/draw/figures.css'], { width: 360 });
  });
});
