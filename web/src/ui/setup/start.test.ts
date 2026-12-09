import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { Home } from '../Home';
import { SAMPLE_JOB_LINKS, startActions } from './start';

function render(lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(Home) }));
}

describe('startActions', () => {
  it('a first visit', () => {
    expect(startActions([])).toEqual({ main: { kind: 'site' }, other: { kind: 'drawing' }, links: ['checks', 'model', 'settings'], modelProject: 'shanti-a' });
  });

  it('a returning person', () => {
    const actions = startActions([
      { id: 'p1', name: 'Sai Heights' },
      { id: 'p0', name: 'Old' },
    ]);
    expect(actions.main).toEqual({ kind: 'continue', project: { id: 'p1', name: 'Sai Heights' } });
    expect(actions.other).toEqual({ kind: 'site' });
    expect(actions.links).toEqual(['drawing', 'checks', 'model', 'settings']);
    expect(actions.modelProject).toBe('p1');
  });
});

describe('the start page', () => {
  it('says the job and nothing it cannot keep', () => {
    const markup = render();
    expect(markup).toMatch(/<p class="hdr-proj"><a [^>]*>Setout: is it built where the drawing says\?<\/a><\/p>/);
    expect(markup).toContain('Check what is built against the drawing, on site.');
    expect(markup.match(/<summary>/g)).toBeNull();
    expect(markup).not.toContain('Measured so far');
    expect(markup).not.toContain('not yet measured on a real site');
    expect(markup).toContain('<footer class="foot">');
    const stack = markup.slice(markup.indexOf('foot-stack'));
    const site = stack.indexOf('Try the virtual site');
    const drawing = stack.indexOf('Start from a drawing');
    expect(site).toBeGreaterThan(-1);
    expect(drawing).toBeGreaterThan(site);
    expect(stack).toContain('href="/site"');
    expect(stack).toContain('href="/new"');
    for (const banned of ['placeholder', 'catches', 'phone exactly', 'looks twice', '12 languages', 'Can’t']) expect(markup).not.toContain(banned);
    for (const gone of ['Visual check, not a survey.', 'It says when it cannot judge.', 'Severity comes from a table in code, not the model.', 'A person decides.', 'Each answer states its basis', 'A pass is not a sign', 'Simulated site', 'drawn by code']) expect(markup, gone).not.toContain(gone);
    expect(markup).not.toContain('A visual check');
    expect(markup).not.toContain('cannot tell');
    expect(markup).not.toContain('That number is not proof');
  });

  it('says it in Hindi', () => {
    const markup = render('hi');
    expect(markup).toContain('जो बना है उसे ड्रॉइंग से मिलाएँ, साइट पर ही।');
    for (const gone of ['यह देखकर की गई जाँच है, सर्वे नहीं।', 'जब तय नहीं हो पाता, तो बताता है।', 'गंभीरता कोड की तालिका से आती है', 'फ़ैसला इंसान करता है।', 'हर उत्तर अपना आधार बताता है', 'अब तक सिर्फ़ कोड से बनी', 'बनावटी']) expect(markup, gone).not.toContain(gone);
    expect(markup).toContain('वर्चुअल साइट आज़माएँ');
    expect(markup).not.toContain('यह नंबर सबूत नहीं है');
  });

  it('carries the links the old chrome held', () => {
    const markup = render();
    expect(markup).toContain('href="/checks"');
    expect(markup).toContain('href="/model/shanti-a"');
    expect(markup).toContain('href="/privacy"');
  });
});

describe('the sample job', () => {
  it('links the sheet, the planned units and the records', () => {
    expect(SAMPLE_JOB_LINKS.map((l) => l.to)).toEqual(['/sheets/plant-sample', '/units/plant-sample/F3', '/records/plant-sample']);
  });

  it('the start page lists it by its name, with no sample-data tag, in both languages', () => {
    const markup = render();
    expect(markup).toContain('Plant building, sample job');
    expect(markup).not.toContain('Sample data');
    for (const [href, text] of [
      ['/sheets/plant-sample', 'QR sheets'],
      ['/units/plant-sample/F3', 'Planned units'],
      ['/records/plant-sample', 'Records'],
    ]) {
      expect(markup).toMatch(new RegExp(`<a [^>]*href="${href}"[^>]*>${text}</a>`));
    }
    const hi = render('hi');
    expect(hi).toContain('प्लांट बिल्डिंग, सैंपल जॉब');
    expect(hi).not.toContain('सैंपल डेटा');
    expect(hi).toContain('QR शीट');
    expect(hi).toContain('प्लान की यूनिट');
    expect(hi).toContain('रिकॉर्ड');
  });
});

describe('the start page code', () => {
  it("three.js is not in the start page's own code", () => {
    const source = readFileSync(new URL('../Home.tsx', import.meta.url), 'utf8');
    expect(source).not.toMatch(/from ['"]three['"]/);
    const imports = source.match(/['"]\.\/setup\/SitePicture['"]/g) ?? [];
    expect(imports).toHaveLength(1);
    expect(source).toMatch(/lazy\(\(\) => import\('\.\/setup\/SitePicture'\)/);
  });
});
