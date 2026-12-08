import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CheckRun, Mark, RunView } from '../../../../shared/api';
import type { Finding } from '../../../../shared/findings';
import { LanguageProvider } from '../../lib/i18n';
import { RingThumb } from './RingThumb';
import { RunPicture, type RunPictureProps } from './RunPicture';

vi.mock('./useRunImage', () => ({ useRunImage: () => ({ state: 'ready', url: 'blob:photo' }) }));

const hullOf = (n: number): Mark['hull'] => [
  [0.05 + n * 0.1, 0.2],
  [0.12 + n * 0.1, 0.2],
  [0.12 + n * 0.1, 0.5],
  [0.05 + n * 0.1, 0.5],
];

function mark(n: number, depth?: number): Mark {
  return { n, elementId: `E${n}`, box: [0.05 + n * 0.1, 0.2, 0.12 + n * 0.1, 0.5], hull: hullOf(n), area: 0.02, ...(depth !== undefined ? { depth } : {}) };
}

function finding(n: number): Finding {
  return { n, elementId: `E${n}`, kind: 'column', label: `Column ${n}`, status: 'missing', confidence: 0.5, note: '', severity: 'low', why: '', reference: '', secondLook: 'not_needed' } as unknown as Finding;
}

const view: RunView = { focalPx: 1800, atM: 6, eye: [4, -3], towards: [0, 1], outlineErrorCm: 12 };
const five = [1, 2, 3, 4, 5];

function run(over: Partial<CheckRun> = {}): CheckRun {
  return {
    id: 'r1',
    anchorId: 'P1',
    source: 'upload',
    width: 1200,
    height: 900,
    images: { photo: '/api/checks/r1/image/photo', design: '/api/checks/r1/image/design' },
    marks: five.map((n) => mark(n, 10 + n)),
    findings: five.map(finding),
    view,
    ...over,
  } as unknown as CheckRun;
}

function draw(r: CheckRun, props: Partial<RunPictureProps> = {}): string {
  const all: RunPictureProps = { run: r, need: five, labelFor: (f) => `Finding ${f.n}`, alt: 'The photograph', width: 360, ...props };
  return renderToStaticMarkup(h(LanguageProvider, { initial: 'en', children: h(RunPicture, all) }));
}

const count = (markup: string, needle: string): number => markup.split(needle).length - 1;

describe('RunPicture', () => {
  it('an upload with five numbers: five plates, a scale bar with an error block, the toggle, no design', () => {
    const markup = draw(run());
    expect(count(markup, 'class="pu-plate"')).toBe(5);
    expect(count(markup, 'class="scalebar"')).toBe(1);
    const bar = markup.slice(markup.indexOf('class="scalebar"'));
    expect(count(bar.slice(0, bar.indexOf('</div>')), '<svg')).toBe(2);
    expect(count(markup, 'class="pic-toggle"')).toBe(1);
    expect(markup).toContain('Show the drawing');
    expect(markup).not.toContain('pu-design');
    expect(markup).toContain('aria-pressed="false"');
  });

  it('a virtual run has a bar with no error block and rings with no mask stroke', () => {
    const markup = draw(run({ source: 'virtual' }));
    const bar = markup.slice(markup.indexOf('class="scalebar'));
    expect(count(bar.slice(0, bar.indexOf('</div>')), '<svg')).toBe(1);
    expect(markup).toContain('stroke-width="0"');
  });

  it('marks with no depth offer no toggle', () => {
    const markup = draw(run({ marks: five.map((n) => mark(n)) }));
    expect(markup).not.toContain('pic-toggle');
    expect(markup).not.toContain('pu-design');
  });

  it("design 'on' with nothing in need draws the design, no plates and no toggle", () => {
    const markup = draw(run(), { need: [], design: 'on' });
    expect(markup).toContain('pu-design');
    expect(markup).not.toContain('pu-plate');
    expect(markup).not.toContain('pic-toggle');
  });

  it("design 'off' draws neither the design nor the toggle", () => {
    const markup = draw(run(), { design: 'off' });
    expect(markup).not.toContain('pu-design');
    expect(markup).not.toContain('pic-toggle');
  });

  it('a run with no view has no scale bar', () => {
    const markup = draw(run({ view: undefined }));
    expect(markup).not.toContain('scalebar');
  });

  it('rings only what the caller lists', () => {
    const markup = draw(run(), { need: [2, 4] });
    expect(count(markup, 'class="pu-plate"')).toBe(2);
  });
});

describe('RingThumb', () => {
  it('draws two polygons per number, no plates and no link', () => {
    const markup = renderToStaticMarkup(h(LanguageProvider, { initial: 'en', children: h(RingThumb, { run: run(), need: [1, 3], width: 120, alt: 'Photo' }) }));
    expect(count(markup, '<polygon')).toBe(4);
    expect(markup).not.toContain('<a');
    expect(markup).toContain('width:120px;height:90px');
    expect(markup).toContain('aria-hidden="true"');
  });
});
