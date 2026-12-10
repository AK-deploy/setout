import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { demoProject } from '../../../../shared/demo';
import type { Lang } from '../../../../shared/words';
import { LanguageProvider } from '../../lib/i18n';
import { shotPage } from '../draw/testing/shot';
import { FloorStaff, floorCells } from './FloorStaff';
import { TurnMark, turnGeometry } from './TurnMark';
import { SITE } from './site-words';
import { tell, type T } from './words';

const css = readFileSync(new URL('./site.css', import.meta.url), 'utf8');
const tFor = (lang: Lang): T => (en, hi) => (lang === 'hi' ? hi : en);
const render = (lang: Lang, node: unknown): string =>
  renderToStaticMarkup(createElement(LanguageProvider, { initial: lang, children: node as never }));
const project = demoProject();

describe('floorCells', () => {
  it('gives the floors top first, then All, in English', () => {
    const cells = floorCells(project, 'en', tFor('en'));
    expect(cells).toHaveLength(4);
    expect(cells.map((c) => c.value)).toEqual([2, 1, 0, 'all']);
    expect(cells.map((c) => c.mark)).toEqual(['2', '1', 'G', 'All']);
    expect(cells.map((c) => c.level)).toEqual(['+6.450', '+3.450', '+0.450', undefined]);
    expect(cells.map((c) => c.name)).toEqual(['Second floor, level +6.450', 'First floor, level +3.450', 'Ground floor, level +0.450', 'All floors']);
    expect(cells[3]?.word).toBe(true);
    expect(cells[0]?.word).toBeUndefined();
  });

  it('says the same in Hindi', () => {
    const cells = floorCells(project, 'hi', tFor('hi'));
    expect(cells.map((c) => c.name)).toEqual(['दूसरी मंज़िल, लेवल +6.450', 'पहली मंज़िल, लेवल +3.450', 'भूतल, लेवल +0.450', 'सभी मंज़िलें']);
    expect(cells[3]?.mark).toBe('सब');
  });

  it('names a floor without a level by its floor alone', () => {
    const cells = floorCells({ elements: project.elements, levels: [0.45] }, 'en', tFor('en'));
    expect(cells[0]).not.toHaveProperty('level');
    expect(cells[0]?.name).toBe('Second floor');
    expect(cells[1]?.name).toBe('First floor');
    expect(cells[2]?.level).toBe('+0.450');
  });
});

describe('FloorStaff', () => {
  const draw = (lang: Lang, props: Record<string, unknown> = {}): string =>
    render(lang, createElement(FloorStaff, { project, value: 'all', onChange: () => undefined, ...props }));

  it('is one radio group named Floors to check with one checked cell', () => {
    const m = draw('en');
    expect(m.match(/role="radiogroup"/g)?.length).toBe(1);
    expect(m).toContain('aria-label="Floors to check"');
    expect(m).toContain('class="staff lvl"');
    expect(m.match(/role="radio"/g)?.length).toBe(4);
    expect(m.match(/aria-checked="true"/g)?.length).toBe(1);
    expect(m).toMatch(/aria-checked="true"[^>]*data-v="all"|data-v="all"[^>]*aria-checked="true"/);
    for (const lv of ['+6.450', '+3.450', '+0.450']) expect(m).toContain(`<span class="lv">${lv}</span>`);
    expect(m).not.toContain('<select');
    expect(m).not.toContain('inert');
  });

  it('is named in Hindi and checks the cell of its value', () => {
    const m = draw('hi', { value: 1 });
    expect(m).toContain('aria-label="किन मंज़िलों की जाँच"');
    expect(m.match(/aria-checked="true"/g)?.length).toBe(1);
    expect(m).toMatch(/aria-checked="true"[^>]*data-v="1"|data-v="1"[^>]*aria-checked="true"/);
  });

  it('is held while a check runs', () => {
    expect(draw('en', { inert: true })).toContain('inert');
  });
});

describe('turnGeometry', () => {
  const g = turnGeometry();
  it('draws the arc from 26 to 154 degrees', () => {
    expect(g.d).toBe('M19.3 30.8A52 30 0 0 1 112.7 30.8');
  });
  it('stands the two keys apart by more than a key', () => {
    expect(g.keys.map((k) => k.dir)).toEqual([-1, 1]);
    expect(g.keys.map((k) => k.x)).toEqual([11.3, 120.7]);
    expect(g.keys.map((k) => k.y)).toEqual([36.8, 36.8]);
    expect(g.keys[1]!.x - g.keys[0]!.x).toBeGreaterThan(48);
  });
  it('gives each head three points', () => {
    expect(g.left.split(' ')).toHaveLength(3);
    expect(g.right.split(' ')).toHaveLength(3);
  });
});

describe('TurnMark', () => {
  const draw = (lang: Lang): string => render(lang, createElement(TurnMark, { onTurn: () => undefined }));

  it('draws the casing before the paper line, for the arc and for each head', () => {
    const m = draw('en');
    expect(m.match(/<div class="turn">/g)?.length).toBe(1);
    expect(m).toContain('aria-hidden="true"');
    expect(m.match(/<path /g)?.length).toBe(2);
    expect(m.match(/<polygon /g)?.length).toBe(4);
    const tc = m.indexOf('<path class="tc"');
    const tl = m.indexOf('<path class="tl"');
    expect(tc).toBeGreaterThan(-1);
    expect(tc).toBeLessThan(tl);
    expect(m.indexOf('<polygon class="tc"')).toBeLessThan(m.indexOf('<polygon class="tl tp"'));
    expect(m.match(/<polygon class="tc"/g)?.length).toBe(2);
    expect(m.match(/<polygon class="tl tp"/g)?.length).toBe(2);
  });

  it('has two named keys and no text', () => {
    const en = draw('en');
    expect(en.match(/<button type="button" class="turn-k"/g)?.length).toBe(2);
    expect(en).toContain('aria-label="Turn left"');
    expect(en).toContain('aria-label="Turn right"');
    expect(en).not.toMatch(/<button[^>]*>[^<]/);
    const hi = draw('hi');
    expect(hi).toContain('aria-label="बाएँ घुमाएँ"');
    expect(hi).toContain('aria-label="दाएँ घुमाएँ"');
  });
});

describe('the sheet', () => {
  it('holds no hex, no opacity and no old token, and the key is 48 by 48', () => {
    expect(css).not.toContain('#');
    expect(css).not.toContain('opacity');
    for (const old of ['--side', '--fs-', '--touch']) expect(css).not.toContain(old);
    expect(css).toMatch(/\.turn-k \{[^}]*width: 48px; height: 48px;/);
  });

  it('writes the still page', () => {
    const t = tFor('en');
    const staff = render('en', createElement(FloorStaff, { project, value: 'all', onChange: () => undefined }));
    const turn = render('en', createElement(TurnMark, { onTurn: () => undefined }));
    expect(tell(t, SITE.turnLeft)).toBe('Turn left');
    shotPage(
      'site-parts',
      `<div class="page go s2"><div style="display:grid;grid-template-columns:5.25rem 1fr;height:300px">${staff}<div class="pic" style="position:relative">${turn}</div></div></div>`,
      ['web/src/styles/system.css', 'web/src/ui/capture/site.css'],
    );
  });
});
