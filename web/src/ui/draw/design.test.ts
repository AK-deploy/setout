import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ElementKind } from '../../../../shared/types';
import { designDrawing, type OutlineMark } from './design';
import { DesignLines } from './DesignLines';
import type { Pt } from './picture';

const W = 360;
const H = 480;
const box = (x0: number, y0: number, x1: number, y1: number): Pt[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];
const mark = (n: number, kind: string, depth: number | undefined): OutlineMark => ({
  n,
  kind: kind as ElementKind,
  hull: box(0.1 * n, 0.1, 0.1 * n + 0.2, 0.5),
  ...(depth === undefined ? {} : { depth }),
});

describe('designDrawing', () => {
  it('orders far to near and hides each layer by the nearer solid ones only', () => {
    const d = designDrawing([mark(1, 'column', 10), mark(2, 'beam', 20), mark(3, 'guardrail', 15)], W, H);
    expect(d.ok).toBe(true);
    if (!d.ok) return;
    expect(d.layers.map((l) => l.n)).toEqual([2, 3, 1]);
    expect(d.layers[0]!.hiddenBy).toEqual([2]);
    expect(d.layers[1]!.hiddenBy).toEqual([2]);
    expect(d.layers[2]!.hiddenBy).toEqual([]);
  });

  it('with depths 20, 10 and 15, the nearest a column and the middle one a guardrail', () => {
    const d = designDrawing([mark(1, 'beam', 20), mark(2, 'column', 10), mark(3, 'guardrail', 15)], W, H);
    if (!d.ok) throw new Error('expected a drawing');
    expect(d.layers.map((l) => l.n)).toEqual([1, 3, 2]);
    expect(d.layers[0]!.hiddenBy).toEqual([2]);
    expect(d.layers[2]!.hiddenBy).toEqual([]);
  });

  it('breaks a tie by n', () => {
    const d = designDrawing([mark(5, 'beam', 10), mark(2, 'beam', 10)], W, H);
    if (!d.ok) throw new Error('expected a drawing');
    expect(d.layers.map((l) => l.n)).toEqual([2, 5]);
  });

  it('draws nothing when one mark has no depth', () => {
    expect(designDrawing([mark(1, 'column', 10), mark(2, 'beam', undefined)], W, H)).toEqual({ ok: false, reason: 'no_depth' });
  });

  it('takes a pad and a unit as outlines that hide like a column', () => {
    for (const kind of ['pad', 'unit']) {
      const d = designDrawing([mark(1, 'beam', 20), mark(2, kind, 5)], W, H);
      if (!d.ok) throw new Error('expected a drawing');
      expect(d.layers.map((l) => l.n)).toEqual([1, 2]);
      expect(d.layers[0]!.hiddenBy).toEqual([1]);
    }
  });
});

describe('DesignLines', () => {
  it('draws two uses per layer outside the defs, in the pu-design class, with no hex colour', () => {
    const html = renderToStaticMarkup(
      createElement('svg', null, createElement(DesignLines, { marks: [mark(1, 'column', 10), mark(2, 'beam', 20), mark(3, 'guardrail', 15)], imgW: W, imgH: H })),
    );
    expect(html).toContain('class="pu-design"');
    const outside = html.replace(/<defs>[\s\S]*?<\/defs>/, '');
    expect((outside.match(/<use /g) ?? []).length).toBe(6);
    expect(html).not.toMatch(/#[0-9a-fA-F]{3,8}["';\s]/);
  });

  it('renders nothing without depth', () => {
    expect(renderToStaticMarkup(createElement('svg', null, createElement(DesignLines, { marks: [mark(1, 'column', undefined)], imgW: W, imgH: H })))).toBe('<svg></svg>');
  });
});
