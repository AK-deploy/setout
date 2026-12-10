import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { demoProject } from '../../../../shared/demo';
import type { BuildingElement } from '../../../../shared/types';
import { LanguageProvider } from '../../lib/i18n';
import { SectionDrawing } from './SectionDrawing';
import { columnBars, rowBars, sectionFacts } from './section';
import { shotPage } from './testing/shot';

const elements = demoProject().elements;
const find = (id: string): BuildingElement => {
  const e = elements.find((x) => x.id === id);
  if (!e) throw new Error(`no element ${id}`);
  return e;
};
const withProps = (id: string, props: Record<string, string>): Pick<BuildingElement, 'kind' | 'props'> => {
  const e = find(id);
  return { kind: e.kind, props };
};
const draw = (element: Pick<BuildingElement, 'kind' | 'props'>, animate = true, lang: 'en' | 'hi' = 'en'): string =>
  renderToStaticMarkup(createElement(LanguageProvider, { initial: lang, children: createElement(SectionDrawing, { element, animate }) }));
const texts = (m: string): string[] => [...m.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((x) => x[1] ?? '');

describe('sectionFacts', () => {
  it('reads each kind of the demo project', () => {
    const col = sectionFacts(find('COL-S0-A1'));
    expect(col.form).toBe('column');
    expect(col.a).toBe('230');
    expect(col.b).toBe('450');
    expect(col.bars).toEqual({ total: 8 });
    expect(col.name).toEqual(['Section, 230 by 450 mm, eight bars', 'सेक्शन, 230 × 450 mm, आठ सरिये']);

    const bm = sectionFacts(find('BM-S0-A1-A2'));
    expect(bm.form).toBe('beam');
    expect(bm.bars).toEqual({ top: 2, bottom: 3 });
    expect(bm.name[0]).toBe('Section, 230 by 450 mm');
    expect(bm.vw).toBe(126);

    expect(sectionFacts(find('PB-A1-A2')).form).toBe('plinth_beam');
    const slab = sectionFacts(find('SLB-S0-A1'));
    expect(slab.form).toBe('slab');
    expect(slab.a).toBe('125');
    expect(slab.name[0]).toBe('Section, 125 mm thick');
    const wall = sectionFacts(find('WAL-S0-A1-A2'));
    expect(wall.form).toBe('wall');
    expect(wall.name).toEqual(['Section, 230 mm brick', 'सेक्शन, 230 mm ईंट']);
    expect(sectionFacts(find('CHJ-S0-A1-A2')).name[0]).toBe('Section, projection 600 mm');
    expect(sectionFacts(find('GRD-S1-A1-A2')).name[0]).toBe('Elevation, top rail 1000 mm');
    const scf = sectionFacts(find('SCF-A1-B1'));
    expect(scf.name[0]).toBe('Elevation, lift 1800 mm');
    expect(scf.a).toBe('1800');
    expect(scf.b).toBe('1000');
    expect(sectionFacts(find('STB-S2-A1')).name[0]).toBe('Elevation, bars projecting 900 mm');
    const prp = sectionFacts(find('PRP-S2-A1'));
    expect(prp.form).toBe('outline');
    expect(prp.name).toEqual(['Outline', 'आउटलाइन']);
  });

  it('draws only what the data holds', () => {
    expect(sectionFacts(withProps('COL-S0-A1', { Size: 'as drawing' })).form).toBe('outline');
    expect(sectionFacts(withProps('WAL-S0-A1-A2', { Height: '2550 mm' })).form).toBe('outline');
    expect(sectionFacts(withProps('SLB-S0-A1', {})).form).toBe('outline');
    expect(sectionFacts(withProps('SCF-A1-B1', { 'Lift height': '1800 mm' })).form).toBe('outline');
    const six = sectionFacts(withProps('COL-S0-A1', { Size: '230 × 450 mm', 'Main bars': '6 nos. 16 mm' }));
    expect(six.bars).toEqual({ total: 6 });
    expect(six.name[0]).toContain('six bars');
    const seven = sectionFacts(withProps('COL-S0-A1', { Size: '230 × 450 mm', 'Main bars': '7 nos. 16 mm' }));
    expect(seven.name[0]).toBe('Section, 230 by 450 mm, 7 bars');
    const none = sectionFacts(withProps('COL-S0-A1', { Size: '230 × 450 mm' }));
    expect(none.bars).toBeUndefined();
    expect(none.name).toEqual(['Section, 230 by 450 mm', 'सेक्शन, 230 × 450 mm']);
  });
});

describe('columnBars and rowBars', () => {
  it('puts eight bars at the corners and in two rows on the long sides', () => {
    const d = columnBars(8, 26, 8, 48, 94);
    expect(d).toHaveLength(8);
    expect(d.filter((x) => x.r === 3.6)).toHaveLength(4);
    const side = d.filter((x) => x.r === 2.7);
    expect(side).toHaveLength(4);
    expect(new Set(side.map((x) => x.cy)).size).toBe(2);
    expect(new Set(side.map((x) => x.cx))).toEqual(new Set([39, 61]));
    expect(d[0]).toEqual({ cx: 39, cy: 21, r: 3.6 });
  });

  it('six is four and two in one row; three is three corners', () => {
    const six = columnBars(6, 26, 8, 48, 94);
    expect(six.filter((x) => x.r === 3.6)).toHaveLength(4);
    const side = six.filter((x) => x.r === 2.7);
    expect(side).toHaveLength(2);
    expect(side[0]?.cy).toBe(side[1]?.cy);
    expect(columnBars(3, 26, 8, 48, 94)).toHaveLength(3);
    expect(columnBars(3, 26, 8, 48, 94).every((x) => x.r === 3.6)).toBe(true);
    expect(columnBars(7, 26, 8, 48, 94)).toHaveLength(7);
  });

  it('rowBars spreads n dots, one in the middle', () => {
    const r = rowBars(3, 41, 55, 81, 3.4);
    expect(r.map((x) => x.cx)).toEqual([41, 48, 55]);
    expect(r.every((x) => x.cy === 81 && x.r === 3.4)).toBe(true);
    expect(rowBars(1, 41, 55, 81, 3.4)[0]?.cx).toBe(48);
    expect(rowBars(0, 41, 55, 81, 3.4)).toEqual([]);
  });
});

describe('SectionDrawing markup', () => {
  it('draws the column with its name, its figures and eight bars', () => {
    const m = draw(find('COL-S0-A1'));
    expect(m).toContain('role="img"');
    expect(m).toContain('aria-label="Section, 230 by 450 mm, eight bars"');
    expect(m).toContain('viewBox="0 0 112 140"');
    expect(m.match(/class="rb[ "]/g)).toHaveLength(8);
    expect(texts(m)).toEqual(['230', '450']);
    expect(m.match(/<pattern/g)).toHaveLength(1);
    expect(m).not.toContain('patternTransform="rotate(45)"');
    expect(draw(find('COL-S0-A1'), true, 'hi')).toContain('aria-label="सेक्शन, 230 × 450 mm, आठ सरिये"');
  });

  it('draws the beam as a T with its five bars, the plinth beam as a plain rectangle', () => {
    const m = draw(find('BM-S0-A1-A2'));
    expect(m.match(/class="rb[ "]/g)).toHaveLength(5);
    expect(m).toMatch(/ d="M2 10H/);
    expect(m).toContain('viewBox="0 0 126 140"');
    const pb = draw(find('PB-A1-A2'));
    expect(pb).toContain('d="M30 10h36v82h-36z"');
    expect(pb).not.toContain('M2 10H');
    expect(pb.match(/class="rb[ "]/g)).toHaveLength(5);
  });

  it('draws the wall in brick hatch, and a column without bars with no dot', () => {
    const w = draw(find('WAL-S0-A1-A2'));
    expect(w.match(/<pattern/g)).toHaveLength(1);
    expect(w).toContain('patternTransform="rotate(45)"');
    expect(w).toContain('class="brick');
    expect(draw(withProps('COL-S0-A1', { Size: '230 × 450 mm' }))).not.toContain('class="rb');
  });

  it('holds no text in the outline form', () => {
    const m = draw(find('PRP-S2-A1'));
    expect(m).not.toContain('<text');
    expect(m).toContain('aria-label="Outline"');
    expect(m).not.toContain('<pattern');
  });

  it('with animate off holds no motion class and no pathLength', () => {
    for (const id of ['COL-S0-A1', 'BM-S0-A1-A2', 'SLB-S0-A1', 'WAL-S0-A1-A2', 'CHJ-S0-A1-A2', 'GRD-S1-A1-A2', 'SCF-A1-B1', 'STB-S2-A1', 'PRP-S2-A1']) {
      const m = draw(find(id), false);
      expect(m).not.toMatch(/class="[^"]*\ba-/);
      expect(m).not.toContain('pathLength');
      expect(m).not.toContain('--d');
    }
    const on = draw(find('COL-S0-A1'));
    expect(on).toContain('a-draw');
    expect(on).toContain('pathLength="1"');
    expect(on).toContain('--d:calc(var(--b, 0ms) + 0ms)');
  });

  it('holds no # but in url(#', () => {
    for (const id of ['COL-S0-A1', 'WAL-S0-A1-A2', 'CHJ-S0-A1-A2', 'PRP-S2-A1']) {
      expect(draw(find(id)).replace(/url\(#/g, '')).not.toContain('#');
    }
  });

  it('writes the nine forms one under the other to look at', () => {
    const ids = ['COL-S0-A1', 'BM-S0-A1-A2', 'SLB-S0-A1', 'WAL-S0-A1-A2', 'CHJ-S0-A1-A2', 'GRD-S1-A1-A2', 'SCF-A1-B1', 'STB-S2-A1', 'PRP-S2-A1'];
    const rows = ids.map((id) => `<div style="padding:8px 16px;border-bottom:1.5px solid var(--ink)">${draw(find(id), false)}</div>`).join('');
    shotPage('sections', `<div class="go">${rows}</div>`, ['web/src/ui/draw/hatch.css', 'web/src/ui/draw/section.css']);
    expect(rows).toContain('<svg');
  });
});
