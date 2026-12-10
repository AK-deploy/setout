import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MemberDrawing, SectionFiguresDrawing } from './FrameDrawings';
import { level, memberFigures, sectionFigures, type MemberFigures, type SectionFigures } from './frame-figures';
import type { Slot } from './plan-figures';
import { shotPage } from './testing/shot';

const sample = sectionFigures({ storeys: 4, storeyHeight: 3000, plinth: 450 });
const section = (f: SectionFigures): string => renderToStaticMarkup(createElement(SectionFiguresDrawing, { figures: f }));
const member = (f: MemberFigures, bars?: { total: number } | { top: number; bottom: number }): string =>
  renderToStaticMarkup(createElement(MemberDrawing, bars ? { figures: f, bars } : { figures: f }));

/** the centre of a slot in px of the drawing */
const centre = (w: number, h: number, s: Slot): [number, number] => [(s.left / 100) * w, (s.top / 100) * h];
// a slot is rounded to a tenth of a per cent (0.4 px at most on a drawing this high), so boxes that touch are not overlapping
const SLACK = 0.5;
const overlap = (a: [number, number, number, number], b: [number, number, number, number]): boolean =>
  Math.abs(a[0] - b[0]) < (a[2] + b[2]) / 2 - SLACK && Math.abs(a[1] - b[1]) < (a[3] + b[3]) / 2 - SLACK;

describe('level', () => {
  it('writes a level the one way of the design', () => {
    expect(level(6.45)).toBe('+6.450');
    expect(level(0.45)).toBe('+0.450');
    expect(level(-0.15)).toBe('-0.150');
  });
});

describe('the sample section', () => {
  it('is 328 by 300 with its lines where the mock puts them', () => {
    expect(sample.width).toBe(328);
    expect(sample.height).toBe(300);
    expect(sample.fh).toBe(48);
    expect(sample.py).toBe(264);
    expect(sample.gy).toBe(278);
    expect(sample.top).toBe(72);
    expect(sample.ghost).toBe(24);
    expect(sample.levels).toEqual(['+0.450', '+3.450', '+6.450', '+9.450', '+12.450', '+15.450']);
  });

  it('puts the three figures at 120, 192 and 273, 56 wide, at x 293', () => {
    expect(sample.fields.map((f) => f.key)).toEqual(['slab', 'storeyHeight', 'plinth']);
    expect(sample.fields.map((f) => f.name)).toEqual([
      ['Slab thickness', 'स्लैब की मोटाई'],
      ['Floor to floor', 'फ़्लोर से फ़्लोर'],
      ['Plinth height', 'प्लिंथ की ऊँचाई'],
    ]);
    const at = sample.fields.map((f) => centre(328, 300, f));
    [120, 192, 273].forEach((y, i) => {
      expect(at[i]![1]).toBeCloseTo(y, 0);
      expect(at[i]![0]).toBeCloseTo(293, 0);
      expect(sample.fields[i]!.width).toBe(56);
    });
    expect(sample.fields.map((f) => f.top)).toEqual([40, 64, 91]);
  });

  it('puts the two buttons on the broken floor and the roof slab', () => {
    expect(sample.buttons.map((b) => [b.key, ...b.name])).toEqual([
      ['addStorey', 'Add a storey', 'एक मंज़िल जोड़ें'],
      ['removeStorey', 'Remove the top storey', 'ऊपर की मंज़िल हटाएँ'],
    ]);
    const [a, r] = sample.buttons.map((b) => centre(328, 300, b));
    expect(a![0]).toBeCloseTo(262, 0);
    expect(a![1]).toBeCloseTo(24, 0);
    expect(r![0]).toBeCloseTo(262, 0);
    expect(r![1]).toBeCloseTo(72, 0);
    expect(sample.plus).toEqual([262, 24]);
    expect(sample.minus).toEqual([262, 72]);
  });
});

describe('every height from 1 to 8 storeys', () => {
  for (let n = 1; n <= 8; n += 1) {
    const f = sectionFigures({ storeys: n, storeyHeight: 3000, plinth: 450 });
    it(`${n} storeys: figures 52 px apart, no box over a button`, () => {
      const ys = f.fields.map((s) => centre(f.width, f.height, s)[1]);
      expect(ys[1]! - ys[0]!).toBeGreaterThanOrEqual(52 - SLACK);
      expect(ys[2]! - ys[1]!).toBeGreaterThanOrEqual(52 - SLACK);
      const boxes = f.fields.map((s) => [...centre(f.width, f.height, s), s.width!, 48] as [number, number, number, number]);
      for (const b of f.buttons) {
        const [x, y] = centre(f.width, f.height, b);
        for (const box of boxes) expect(overlap(box, [x, y, 48, 48])).toBe(false);
      }
      for (const s of f.fields) expect(centre(f.width, f.height, s)[1] + 24).toBeLessThanOrEqual(f.height);
    });
  }

  it('has no remove button for one storey', () => {
    const f = sectionFigures({ storeys: 1 });
    expect(f.buttons.map((b) => b.key)).toEqual(['addStorey']);
    expect(f.minus).toBeUndefined();
  });

  it('has no add button and no ghost for eight storeys', () => {
    const f = sectionFigures({ storeys: 8, storeyHeight: 3000, plinth: 450 });
    expect(f.buttons.map((b) => b.key)).toEqual(['removeStorey']);
    expect(f.plus).toBeUndefined();
    expect(f.ghost).toBeUndefined();
    expect(f.levels).toHaveLength(9);
  });

  it('has no levels without a plinth or a storey height', () => {
    for (let n = 1; n <= 8; n += 1) {
      expect(sectionFigures({ storeys: n, storeyHeight: 3000 }).levels).toBeUndefined();
      expect(sectionFigures({ storeys: n, plinth: 450 }).levels).toBeUndefined();
      expect(sectionFigures({ storeys: n, storeyHeight: 0, plinth: 450 }).levels).toBeUndefined();
    }
  });

  it('throws for 0 and 9 storeys and for a part of one', () => {
    expect(() => sectionFigures({ storeys: 0 })).toThrow(RangeError);
    expect(() => sectionFigures({ storeys: 9 })).toThrow(RangeError);
    expect(() => sectionFigures({ storeys: 2.5 })).toThrow(RangeError);
  });

  it('letters a plinth of 0 and one more level for the broken floor', () => {
    const f = sectionFigures({ storeys: 2, storeyHeight: 3000, plinth: 0 });
    expect(f.levels).toEqual([level(0), level(3), level(6), level(9)]);
    expect(f.levels![0]).toBe('+0.000');
  });
});

describe('members', () => {
  const col = memberFigures('column');
  const beam = memberFigures('beam');

  it('draws the column 131 by 166 and the beam 189 by 166', () => {
    expect([col.width, col.height]).toEqual([131, 166]);
    expect([beam.width, beam.height]).toEqual([189, 166]);
  });

  it('names a width and a depth field 58 wide', () => {
    expect(col.fields.map((f) => [f.key, f.width, ...f.name])).toEqual([
      ['width', 58, 'Column width', 'कॉलम की चौड़ाई'],
      ['depth', 58, 'Column depth', 'कॉलम की गहराई'],
    ]);
    expect(beam.fields.map((f) => [f.key, f.width, ...f.name])).toEqual([
      ['width', 58, 'Beam width', 'बीम की चौड़ाई'],
      ['depth', 58, 'Beam depth', 'बीम की गहराई'],
    ]);
    const [w, d] = col.fields.map((f) => centre(col.width, col.height, f));
    expect(w![0]).toBeCloseTo(30, 0);
    expect(w![1]).toBeCloseTo(136, 0);
    expect(d![0]).toBeCloseTo(100, 0);
    expect(d![1]).toBeCloseTo(52, 0);
  });
});

describe('markup', () => {
  const noHash = (html: string): void => expect(html.replace(/url\(#/g, '')).not.toContain('#');

  it('the sample section: six levels, one 24 px minus, one plus, no control', () => {
    const html = section(sample);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('class="dwg"');
    expect(html.match(/class="lt"/g)).toHaveLength(6);
    expect(html.match(/<rect class="mb" /g)).toHaveLength(1);
    expect(html).toContain('<rect class="mb" x="250" y="60" width="24" height="24"></rect>');
    expect(html.match(/<circle class="gb"/g)).toHaveLength(1);
    expect(html.match(/class="lm"/g)).toHaveLength(5);
    expect(html.match(/class="slab"/g)).toHaveLength(4);
    expect(html).not.toContain('<input');
    expect(html).not.toContain('<button');
    noHash(html);
  });

  it('without a plinth the marks are drawn and no level is written', () => {
    const html = section(sectionFigures({ storeys: 4, storeyHeight: 3000 }));
    expect(html.match(/class="lt"/g)).toBeNull();
    expect(html.match(/class="lm"/g)).toHaveLength(5);
    expect(html).toContain('class="gt"');
  });

  it('one storey has no minus cell, eight have no broken floor', () => {
    expect(section(sectionFigures({ storeys: 1 }))).not.toContain('class="mb"');
    const eight = section(sectionFigures({ storeys: 8, storeyHeight: 3000, plinth: 450 }));
    expect(eight).not.toContain('class="gb"');
    expect(eight).not.toContain('class="gt"');
    expect(eight.match(/class="lt"/g)).toHaveLength(9);
  });

  it('the column draws eight dots and a leader with bars, none without', () => {
    const col = memberFigures('column');
    const html = member(col, { total: 8 });
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('class="dwg"');
    expect(html.match(/class="rb"/g)).toHaveLength(8);
    expect(html).toContain('<path class="ld" d="M21 22V-4"></path>');
    const none = member(col);
    expect(none).not.toContain('class="rb"');
    expect(none).not.toContain('class="ld"');
    noHash(html);
    noHash(none);
  });

  it('the beam draws five dots for two on top and three below, and no leader', () => {
    const beam = memberFigures('beam');
    const html = member(beam, { top: 2, bottom: 3 });
    expect(html.match(/class="rb"/g)).toHaveLength(5);
    expect(html).not.toContain('class="ld"');
    expect(html).toContain('class="brk"');
    expect(member(beam)).not.toContain('class="rb"');
    noHash(html);
  });

  it('writes no colour in its sources', () => {
    for (const name of ['./FrameDrawings.tsx', './frame-figures.ts']) {
      const src = readFileSync(new URL(name, import.meta.url), 'utf8');
      expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src).not.toMatch(/rgb|hsl/);
    }
  });
});

describe('a picture to look at', () => {
  it('writes the section and the two details when DRAW_SHOT_DIR is set', () => {
    const markup =
      `<div style="width:328px;margin:16px">${section(sample)}</div>` +
      `<div style="display:flex;gap:16px;margin:16px;width:328px"><div style="width:${memberFigures('column').width}px">${member(memberFigures('column'), { total: 8 })}</div>` +
      `<div style="width:${memberFigures('beam').width}px">${member(memberFigures('beam'), { top: 2, bottom: 3 })}</div></div>`;
    shotPage('frame', markup, ['web/src/ui/draw/hatch.css', 'web/src/ui/draw/figures.css'], { width: 360 });
    expect(true).toBe(true);
  });
});
