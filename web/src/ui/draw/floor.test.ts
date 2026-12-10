import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { jobProject } from '../../../../shared/place/job';
import { SAMPLE_JOB } from '../../../../shared/place/sample';
import { floorSheetPrint } from '../../../../shared/place/sheet';
import type { Anchor } from '../../../../shared/types';
import { FLOOR_BAND, floorPoint, floorRect, floorViewBox, qrModules } from './floor';
import { FloorSheetDrawing, type FloorSheetParts } from './FloorSheetDrawing';
import { shotPage } from './testing/shot';

const project = jobProject(SAMPLE_JOB);
const f3 = project.anchors.find((a) => a.id === 'F3') as Anchor;
const print = floorSheetPrint(project, f3);
const link = 'https://setout.example/a/plant-sample/F3';
const css = readFileSync(new URL('./floor.css', import.meta.url), 'utf8');

type Extra = Partial<FloorSheetParts> & { band?: boolean; label?: string; className?: string };
const draw = (extra: Extra = {}): string => renderToStaticMarkup(createElement(FloorSheetDrawing, { project, anchor: f3, link, ...extra }));

const attrs = (tag: string): Record<string, string> => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1] as string, m[2] as string]));
const padOf = (id: string) => print.pads.find((p) => p.id === id)!.rect;
const pad = project.equipment!.pads.find((p) => p.id === 'P-1')!;
const unit = { x: pad.x, z: pad.z, length: 4.5, width: 1.5 };

describe('floor.ts', () => {
  it('puts a model point where the printed page has it', () => {
    expect(floorPoint(print, 0, 0)).toEqual([print.outline.x, print.outline.y]);
    const gx = project.gridX[project.gridX.length - 1] as number;
    const gz = project.gridZ[project.gridZ.length - 1] as number;
    expect(floorPoint(print, gx, gz)).toEqual([print.outline.x + print.outline.width, print.outline.y + print.outline.height]);
    const [cx, cy] = floorPoint(print, f3.position[0], f3.position[2]);
    expect(cx).toBeCloseTo(print.code.x + print.code.width / 2, 6);
    expect(cy).toBeCloseTo(print.code.y + print.code.height / 2, 6);
  });

  it('gives a pad its rectangle of the print', () => {
    for (const q of project.equipment!.pads.filter((p) => p.level === 3)) {
      expect(floorRect(print, q.x, q.z, q.sizeX, q.sizeZ)).toEqual(padOf(q.id));
    }
  });

  it('keeps the band and the view boxes', () => {
    expect(FLOOR_BAND).toBe(72);
    expect(floorViewBox()).toBe('-1 -1 299 212');
    expect(floorViewBox('used')).toBe('-1 -1 299 284');
    expect(floorViewBox('kept')).toBe('-1 -37 299 284');
  });

  it('makes a code of unit squares', () => {
    const q = qrModules(link);
    expect(q.size).toBeGreaterThanOrEqual(29);
    expect(q.d).toMatch(/^(M\d+ \d+h1v1h-1z)+$/);
  });
});

describe('FloorSheetDrawing markup', () => {
  it('is named when it has a label and decoration when it has none', () => {
    const named = draw({ label: 'Sheet F3' });
    expect(named).toContain('role="img"');
    expect(named).toContain('aria-label="Sheet F3"');
    expect(attrs(named.match(/<svg[^>]*>/)?.[0] ?? '').class).toBe('fsheet keep');
    const plain = draw();
    expect(plain).toContain('aria-hidden="true"');
    expect(plain).not.toContain('role=');
  });

  it('holds the page, the room, the grid, the pads and the code', () => {
    const m = draw();
    const paper = attrs(m.match(/<rect class="fs-paper"[^>]*>/)?.[0] ?? '');
    expect([paper.width, paper.height]).toEqual(['297', '210']);
    const room = attrs(m.match(/<rect class="fs-room"[^>]*>/)?.[0] ?? '');
    expect([room.x, room.y, room.width, room.height]).toEqual([print.outline.x, print.outline.y, print.outline.width, print.outline.height].map(String));
    expect(m.match(/class="chain"/g)).toHaveLength(print.gridLines.length);
    for (const id of ['P-1', 'P-3', 'P-4']) expect(m).toContain(`<g class="fix"><text class="fs-tag" x="0" y="-2">${id}</text></g>`);
    expect(m.match(/data-pad=/g)).toHaveLength(3);
    expect(m.match(/class="qr"/g)).toHaveLength(1);
    expect(m).toContain(`<g class="fs-code" transform="translate(${print.code.x} ${print.code.y})"><rect class="code-bg" width="${print.code.width}" height="${print.code.height}"></rect>`);
  });

  it('the thumbnail has no ids', () => {
    const m = draw({ form: 'thumb' });
    expect(attrs(m.match(/<svg[^>]*>/)?.[0] ?? '').class).toBe('fsheet keep thumb');
    expect(m).not.toContain('class="fs-tag"');
  });

  it('draws one pad in magenta inside ink', () => {
    expect(draw({ hot: 'P-1' }).match(/class="fs-pad is-hot"/g)).toHaveLength(1);
    expect(draw().match(/is-hot/g)).toBeNull();
  });
});

describe('what a unit check adds', () => {
  it('stands a unit on its pad, with the id of that pad under the pad', () => {
    const m = draw({ hot: 'P-1', unit });
    const r = attrs(m.match(/<g class="fs-unit"><rect[^>]*>/)?.[0].replace('<g class="fs-unit">', '') ?? '');
    const p = padOf('P-1');
    expect(Number(r.x)).toBeGreaterThanOrEqual(p.x);
    expect(Number(r.y)).toBeGreaterThanOrEqual(p.y);
    expect(Number(r.x) + Number(r.width)).toBeLessThanOrEqual(p.x + p.width);
    expect(Number(r.y) + Number(r.height)).toBeLessThanOrEqual(p.y + p.height);
    expect(r.style).toMatch(/^fill:url\(#hx-set-/);
    expect(m).toContain(`<g transform="translate(${p.x + 4} ${p.y + p.height})"><g class="fix"><text class="fs-tag" x="0" y="20">P-1</text>`);
    expect(m).toContain('<text class="fs-tag" x="0" y="-2">P-3</text>');
    expect(draw()).not.toContain('fs-unit');
  });

  it('breaks the outline of a unit that is away', () => {
    expect(draw({ unit }).match(/class="fs-unit"/g)).toHaveLength(1);
    expect(draw({ unit: { ...unit, away: true } })).toContain('class="fs-unit is-away"');
  });

  it('puts the aim at its page point', () => {
    const m = draw({ aim: [3, 5] });
    expect(m.match(/class="fix aim"/g)).toHaveLength(1);
    const [ax, ay] = floorPoint(print, 3, 5);
    expect(m).toContain(`<g transform="translate(${ax} ${ay})"><g class="fix aim">`);
    expect(draw()).not.toContain('aim');
  });

  it('draws the arrow to the sheet reference from near the unit\'s right end', () => {
    const m = draw({ unit, elsewhere: 'P-2 / F4' });
    const box = floorRect(print, unit.x, unit.z, unit.length, unit.width);
    const far = m.match(/<path class="far" d="([^"]*)"/)?.[1];
    expect(far).toBe(`M${box.x + box.width - 18} ${box.y + box.height + 2}V206`);
    expect(m).toContain('>P-2 / F4</text>');
    const none = draw({ elsewhere: 'P-2 / F4' });
    expect(none).not.toContain('class="far"');
    expect(none).not.toContain('P-2 / F4');
  });

  it('keeps the band', () => {
    const kept = draw({ band: true });
    expect(attrs(kept.match(/<svg[^>]*>/)?.[0] ?? '').class).toContain('is-band');
    expect(kept).toContain('viewBox="-1 -37 299 284"');
    expect(kept).toMatch(/class="fs-paper" x="0" y="0" width="297" height="210"/);
    const used = draw({ band: true, unit, elsewhere: 'P-2 / F4' });
    expect(used).toContain('viewBox="-1 -1 299 284"');
    expect(used).toMatch(/class="fs-paper" x="0" y="0" width="297" height="280"/);
  });
});

describe('floor.css', () => {
  it('holds no colour written out and no url', () => {
    expect(css).not.toContain('#');
    expect(css).not.toContain('url(');
  });

  it('letters the ids at 17 px, 16 px in the pad drawing', () => {
    expect(css).toContain('.fsheet .fs-tag { font: 600 1.0625rem/1 var(--f-letter); fill: var(--ink); }');
    expect(css).toContain('.fsheet.is-band .fs-tag { font-size: 1rem; }');
  });
});

describe('looking', () => {
  it('writes the drawings when DRAW_SHOT_DIR is set', () => {
    const ground = (inner: string, w = 328) => `<div style="background:var(--board);padding:16px;width:${w}px;margin:0 0 16px">${inner}</div>`;
    const hot = { hot: 'P-1', unit, aim: [3.4, 6.1] as [number, number], band: true };
    const markup =
      ground(draw({ label: 'Sheet F3' })) +
      ground(draw({ ...hot })) +
      ground(draw({ ...hot, unit: { ...unit, away: true }, elsewhere: 'P-2 / F4' })) +
      ground(draw({ form: 'thumb', className: 'thumb-64' }), 64);
    shotPage('floor', markup, ['web/src/ui/draw/hatch.css', 'web/src/ui/draw/floor.css'], { width: 360 });
  });
});
