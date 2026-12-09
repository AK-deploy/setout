import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { jobProject } from '../../../../shared/place/job';
import { SAMPLE_JOB } from '../../../../shared/place/sample';
import { floorSheetPrint } from '../../../../shared/place/sheet';
import { demoProject } from '../../../../shared/demo';
import type { Anchor, Project } from '../../../../shared/types';
import { LanguageProvider } from '../../lib/i18n';

const project = jobProject(SAMPLE_JOB);
const f3 = project.anchors.find((a) => a.id === 'F3') as Anchor;
const only = { ...project, anchors: [f3] };

// The address does not exist in a node test, and the project is the one under test, not one fetched.
vi.mock('../../lib/router', async (original) => ({ ...(await original<typeof import('../../lib/router')>()), useQuery: () => new URLSearchParams('') }));
let shown: Project = only;
vi.mock('../../lib/project', async (original) => ({ ...(await original<typeof import('../../lib/project')>()), useProject: () => ({ state: 'ready', project: shown }) }));

const { FloorSheet } = await import('./FloorSheet');
const { Sheets } = await import('../Sheets');
const { PLATE_MARK, Plates } = await import('./Plates');

const sheet = () => renderToStaticMarkup(h(LanguageProvider, { initial: 'en', children: h(FloorSheet, { project, anchor: f3, link: 'https://setout.example/a/plant-sample/F3' }) }));

const attrs = (tag: string): Record<string, string> => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1] as string, m[2] as string]));

describe('the sample room', () => {
  const markup = sheet();

  it('is one landscape section for F3', () => {
    expect(markup).toMatch(/^<section class="a4 a4--land fs" data-sheet="F3"/);
    expect(markup).toContain('width="297mm" height="210mm" viewBox="0 0 297 210"');
  });

  it('draws the outline and the three pads at the sizes place gives', () => {
    const outline = attrs(markup.match(/<rect class="fs-outline"[^>]*>/)?.[0] ?? '');
    expect([outline.x, outline.y, outline.width, outline.height]).toEqual(['28.5', '15', '240', '180']);
    const pads = (markup.match(/<rect class="fs-pad"[^>]*>/g) ?? []).map(attrs);
    expect(pads).toHaveLength(3);
    expect(pads[0]).toMatchObject({ x: '46.5', y: '111', width: '102', height: '42' });
    for (const id of ['P-1', 'P-3', 'P-4']) expect(markup).toContain(`>${id}</text>`);
    expect(markup).not.toContain('P-2');
  });

  it('lays the code at its exact rectangle', () => {
    expect(markup).toContain('class="fs-code" style="left:198.5mm;top:120mm;width:60mm;height:60mm"');
    expect(markup).toContain('QR code, 60 mm');
  });

  it('prints the three captions of the sheet', () => {
    for (const c of floorSheetPrint(project, f3).captions) expect(markup).toContain(c.en);
    expect(markup).toContain('Level 3 plant room');
    expect(markup).toContain('Table model at 1:50');
    expect(markup).toContain('Plant building, sample job');
    expect(markup).toContain('प्लांट बिल्डिंग, सैंपल जॉब');
    expect(markup).not.toContain('Sample data');
    expect(markup).not.toContain('सैंपल डेटा');
  });
});

describe('nothing but what place lists', () => {
  const markup = sheet();

  it('has no bar, no desk layout, no upright sheet words', () => {
    expect(markup).not.toContain('This way up');
    expect(markup).not.toContain('qs-bar');
    expect(markup).not.toContain('qs--desk');
  });

  it('prints no text inside the clear border of the code', () => {
    const clear = floorSheetPrint(project, f3).codeClear;
    for (const tag of markup.match(/<text [^>]*>/g) ?? []) {
      const { x, y } = attrs(tag);
      const inside = Number(x) > clear.x && Number(x) < clear.x + clear.width && Number(y) > clear.y && Number(y) < clear.y + clear.height;
      expect(inside).toBe(false);
    }
  });
});

describe('the sheets page sends a floor sheet to the floor page', () => {
  it('asks isFloorSheet', () => {
    expect(readFileSync(new URL('../Sheets.tsx', import.meta.url), 'utf8')).toContain('isFloorSheet(');
  });

  it('prints F3 as a floor sheet and as no QR sheet', () => {
    const markup = renderToStaticMarkup(h(LanguageProvider, { initial: 'en', children: h(Sheets, { projectId: 'plant-sample' }) }));
    expect(markup).not.toContain('<section class="a4 qs');
    expect(markup).not.toMatch(/<section[^>]*class="[^"]*\bqs\b/);
    expect(markup).toContain('class="a4 a4--land fs"');
    expect(markup).toContain('pr-prev pr-prev--land');
    expect(markup).toContain('Level 3 plant room');
    expect(markup).toContain('Flat on a table. Table model at 1:50.');
  });
});

describe('the stand-in plates', () => {
  const boxes = SAMPLE_JOB.tableBoxes ?? [];
  const markup = renderToStaticMarkup(h(Plates, { boxes }));
  const plates = (markup.match(/<div class="pl-plate">.*?<\/div>/g) ?? []).map((p) => [...p.matchAll(/<span>([^<]*)<\/span>/g)].map((m) => m[1]));

  it('seven boxes, two sets', () => {
    expect(boxes).toHaveLength(7);
    expect(plates).toHaveLength(14);
    expect(plates[0]).toEqual(['WC-350-A', 'K24-07729', 'STAND-IN']);
    expect(plates.find((p) => p[1] === 'K24-07731')).toEqual(['WC-350-A', 'K24-07731', 'STAND-IN']);
    expect(plates.filter((p) => p[0] === 'WC-350-B' && p[1] === 'K24-09914')).toHaveLength(2);
    for (const p of plates) expect(p[2]).toBe('STAND-IN');
    expect(PLATE_MARK).toBe('STAND-IN');
    expect(markup).toContain('Plant building, sample job');
    expect(markup).toContain('प्लांट बिल्डिंग, सैंपल जॉब');
    expect(markup).not.toContain('Sample data');
    expect(markup).not.toContain('सैंपल डेटा');
    expect(markup).toMatch(/^<section class="a4 pl" data-sheet="plates"/);
  });

  it('names the box under the plate, outside its cut line, and puts no tag on the plate', () => {
    expect(markup).toContain('<figcaption class="pl-for">CH-02</figcaption>');
    expect(plates.flat()).not.toContain('CH-02');
  });

  it('only the sample job has plates', () => {
    const page = (p: Project) => {
      shown = p;
      return renderToStaticMarkup(h(LanguageProvider, { initial: 'en', children: h(Sheets, { projectId: p.id }) }));
    };
    const demo = page(demoProject());
    expect(demo).not.toContain('Plates');
    expect(demo).not.toContain('data-sheet="plates"');
    const sample = page(only);
    expect(sample.match(/<span class="pr-at" lang="en">Plates<\/span>/g)).toHaveLength(1);
    expect(sample).toContain('data-sheet="plates"');
    expect(sample).toContain('1 sheet');
    shown = only;
  });
});
