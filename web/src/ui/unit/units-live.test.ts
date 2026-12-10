import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BRAND } from '../../../../shared/brand';
import { demoProject } from '../../../../shared/demo';
import { jobProject } from '../../../../shared/place/job';
import { SAMPLE_JOB } from '../../../../shared/place/sample';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { UnitsLive } from './UnitsLive';

vi.mock('../../lib/project', async (original) => {
  const real = await original<typeof import('../../lib/project')>();
  const { jobProject: plant } = await import('../../../../shared/place/job');
  const { SAMPLE_JOB: job } = await import('../../../../shared/place/sample');
  const { demoProject: demo } = await import('../../../../shared/demo');
  return { ...real, useProject: (id: string) => ({ state: 'ready', project: id === 'plant-sample' ? plant(job) : demo() }) };
});

let address = new URLSearchParams('');
vi.mock('../../lib/router', async (original) => ({ ...(await original<typeof import('../../lib/router')>()), useQuery: () => address }));

const stored = new Map<string, string>();
beforeEach(() => {
  stored.clear();
  address = new URLSearchParams('');
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
    removeItem: (key: string) => void stored.delete(key),
  });
  vi.stubGlobal('location', { origin: 'https://example.test', search: '' });
});
afterEach(() => vi.unstubAllGlobals());

const page = (anchorId: string, lang: UiLanguage = 'en', projectId = 'plant-sample'): string =>
  renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(UnitsLive, { projectId, anchorId }) }));

const source = readFileSync(new URL('./UnitsLive.tsx', import.meta.url), 'utf8');

/** The text a person sees: no tags, no attributes. */
const seenText = (markup: string): string =>
  markup
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ');

describe('a scan lands on the sheet', () => {
  it('is the sheet of the unit page, with its heading, mark and scale', () => {
    const markup = page('F3');
    expect(markup.startsWith('<div class="page s6">')).toBe(true);
    expect(markup.match(/<h1/g)).toHaveLength(1);
    expect(markup).toContain('Level 3 plant room');
    expect(markup).toContain('F3');
    expect(markup).toContain('1:50');
  });

  it('draws the setting-out sketch the first time on this phone, and no Print tab after a scan', () => {
    const markup = page('F3');
    expect(markup).toContain('Sheet F3, stations 1 and 2');
    expect(markup).toContain('class="first"');
    expect(markup).not.toContain('class="ptab"');
  });

  it('has a title block with the job, no mark cell, and one key: Start camera', () => {
    const markup = page('F3');
    expect(markup).toContain('Plant building, sample job');
    expect(markup).not.toContain('tb-mark');
    expect(markup.match(/class="key key--ink"/g)).toHaveLength(1);
    expect(markup).toContain('Start camera');
  });

  it('holds the camera view in the markup, hidden', () => {
    const markup = page('F3');
    expect(markup).toMatch(/<div class="cam[^"]*"[^>]*hidden/);
    expect(markup).toContain('<video');
  });
});

describe('from inside the product', () => {
  it('offers Print', () => {
    address = new URLSearchParams('from=home');
    expect(page('F3')).toContain('class="ptab"');
  });
});

describe('a measured phone', () => {
  it('has no sketch', () => {
    stored.set(`${BRAND.slug}.focal`, JSON.stringify(1500));
    expect(page('F3')).not.toContain('class="first"');
  });
});

describe('in Hindi', () => {
  it('says the room, the job and the key in Hindi', () => {
    const markup = page('F3', 'hi');
    expect(markup).toContain('लेवल 3 प्लांट रूम');
    expect(markup).toContain('प्लांट बिल्डिंग, सैंपल जॉब');
    expect(markup).toContain('कैमरा शुरू करें');
    const latin = seenText(markup)
      .replace(/\b(F3|1:50)\b/g, '')
      .match(/[A-Za-z]{2,}/g);
    // Pads' ids and the station numerals are the only Latin that may stand.
    const pads = new Set(jobProject(SAMPLE_JOB).anchors.map((a) => a.id));
    expect((latin ?? []).filter((word) => !pads.has(word) && !/^[A-Z]{1,3}\d*$/.test(word))).toEqual([]);
  });
});

describe('what left the page', () => {
  const gone = ['First time on this phone', 'so the camera can', 'Scan this with', 'never leaves', 'Stop camera', 'Lock first', 'Held by sensors', 'class="hdr"', 'class="lang"', 'LiveStart', 'LiveBand', 'un-band'];

  it('is in neither the markup nor the source', () => {
    const markup = page('F3');
    for (const text of gone) {
      expect(markup).not.toContain(text);
      expect(source).not.toContain(text);
    }
  });

  it('leaves the pieces the page is built on', () => {
    expect(source).toContain('ready={settled}');
    expect(source).toContain('onStations: setSeen');
    expect(source).toContain('back={stop}');
  });
});

describe('a sheet that is not a floor, and one that does not exist', () => {
  it('gives the not-found state for a structure sheet', () => {
    const markup = page('P1', 'en', 'shanti-a');
    expect(demoProject().anchors.some((a) => a.id === 'P1' && !a.floor)).toBe(true);
    expect(markup).toContain('Page not found');
  });

  it('names the sheet that is missing and leads to its sheets', () => {
    const markup = page('F9');
    expect(markup).toContain('This project has no sheet called F9.');
    expect(markup).toContain('See its sheets');
  });
});
