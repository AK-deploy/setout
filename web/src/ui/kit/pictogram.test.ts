import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider } from '../../lib/i18n';
import { Pictogram } from './Pictogram';
import { PICTOGRAMS, PICTOGRAM_NAMES, type PictogramName, type PictogramShape } from './pictograms';

function render(node: ReactElement): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: 'en', children: node }));
}

const opening = (markup: string): string => markup.slice(markup.indexOf('<svg'), markup.indexOf('>') + 1);

describe('pictograms', () => {
  it('has the 37 pictograms of the design', () => {
    expect([...PICTOGRAM_NAMES]).toEqual([
      'mark', 'back', 'next', 'camera', 'retake', 'print', 'station', 'site', 'sheet-new', 'read', 'sample', 'eye', 'no-rule',
      'tick', 'cross', 'level', 'plumb', 'phone', 'plus', 'minus', 'record', 'undo', 'plate', 'order', 'unit', 'query', 'turn',
      'qrsheet', 'checks', 'model', 'pad', 'plan', 'here', 'planned', 'need', 'doc', 'settings',
    ]);
    expect(PICTOGRAM_NAMES).toHaveLength(37);
  });

  it('every shape is a path or a circle with a known class, and none writes a colour', () => {
    const classes = ['s', 't', 'p', 'r', 'rs', 'h', 'rh', 'pc'];
    for (const name of PICTOGRAM_NAMES) {
      for (const shape of PICTOGRAMS[name] as readonly PictogramShape[]) {
        if (shape.t === 'path') {
          expect(shape.d.startsWith('M')).toBe(true);
        } else {
          expect(shape.t).toBe('circle');
          for (const n of [shape.cx, shape.cy, shape.r]) expect(Number.isFinite(n)).toBe(true);
        }
        if (shape.c !== undefined) expect(classes).toContain(shape.c);
      }
    }
    const text = JSON.stringify(PICTOGRAMS);
    expect(text).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(text).not.toMatch(/rgb|fill=|stroke=/);
  });

  it('pins three of them', () => {
    expect(PICTOGRAMS.back).toEqual([{ t: 'path', d: 'M13 16h16' }, { t: 'path', c: 's', d: 'M2.500 16L14 10.500v11z' }]);
    expect(PICTOGRAMS.tick).toEqual([{ t: 'path', c: 'h', d: 'M4 17l7.500 9L28 5' }]);
    expect(PICTOGRAMS.station).toEqual([{ t: 'path', d: 'M16 4l13 23H3z' }, { t: 'circle', c: 's', cx: 16, cy: 19.5, r: 2.5 }]);
    expect((PICTOGRAMS.planned as readonly PictogramShape[])[1]).toMatchObject({ dash: '3.500 3' });
  });
});

describe('Pictogram', () => {
  it('draws decoration by default', () => {
    const markup = render(h(Pictogram, { name: 'back' }));
    expect(markup.match(/<svg/g)).toHaveLength(1);
    const tag = opening(markup);
    expect(tag).toContain('class="pg pg-back"');
    expect(tag).toContain('viewBox="0 0 32 32"');
    expect(tag).toContain('focusable="false"');
    expect(tag).toContain('aria-hidden="true"');
    expect(tag).not.toContain('role=');
    expect(markup).toContain('<path d="M13 16h16"></path>');
    expect(markup).toContain('<path class="s" d="M2.500 16L14 10.500v11z"></path>');
    expect(markup).not.toContain('style=');
    expect(markup).not.toContain('fill=');
    expect(markup).not.toContain('stroke=');
  });

  it('a pictogram that stands for a word is a named image', () => {
    const named = opening(render(h(Pictogram, { name: 'camera', label: 'Check' })));
    expect(named).toContain('role="img"');
    expect(named).toContain('aria-label="Check"');
    expect(named).not.toContain('aria-hidden');
    const big = opening(render(h(Pictogram, { name: 'plus', size: 'l', className: 'end' })));
    expect(big).toContain('class="pg pg-plus pg--l end"');
  });

  it('draws every pictogram', () => {
    for (const name of PICTOGRAM_NAMES as readonly PictogramName[]) {
      const markup = render(h(Pictogram, { name }));
      const count = (markup.match(/<path/g) ?? []).length + (markup.match(/<circle/g) ?? []).length;
      expect(count).toBe(PICTOGRAMS[name].length);
    }
  });

  it('inside a drawing it takes its place and size from the drawing', () => {
    const placed = opening(render(h(Pictogram, { name: 'print', x: 8, y: 12, width: 24, height: 24 })));
    for (const part of ['x="8"', 'y="12"', 'width="24"', 'height="24"', 'style="width:24px;height:24px"']) expect(placed).toContain(part);
    const plain = opening(render(h(Pictogram, { name: 'print' })));
    expect(plain).not.toContain('width=');
    expect(plain).not.toContain('height=');
    expect(plain).not.toContain('style=');
  });
});
