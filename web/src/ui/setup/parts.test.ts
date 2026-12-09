import { readFileSync } from 'node:fs';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { assess } from '../../../../shared/severity';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { Design } from '../Design';
import { sampleFindings } from './sample';

function render(node: ReactElement, initial: UiLanguage): string {
  return renderToStaticMarkup(createElement(LanguageProvider, { initial, children: node }));
}

describe('the parts page', () => {
  it('imports nothing old', () => {
    const source = readFileSync(new URL('../Design.tsx', import.meta.url), 'utf8');
    const paths = [...source.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]);
    for (const path of paths) {
      expect(path, path).not.toMatch(/(lib\/sun|States|bits|Surface|SegmentedControl|Status|Stamp|ConfidenceMeter|Provenance|Marker|Findings|RunSummary)$/);
    }
    expect(source).not.toContain('placeholder');
    expect(source).not.toContain('Matches the drawing');
    for (const name of ['scale' + 'bar', 'Scale' + 'Bar', 'pic-' + 'toggle', 'SiteDrawing' + 'Switch', 'draw-' + 'crop']) expect(source, name).not.toContain(name);
  });

  it('shows every kit part, in both languages', () => {
    const en = render(createElement(Design), 'en');
    for (const part of [
      'class="answer"', 'class="capband"', 'plate plate--cannot', 'plate plate--plain', 'class="list-head"', 'class="strip"', 'class="switch"', 'class="said"',
      'class="btn2"', 'class="btn-text"', 'msg msg--field', 'class="notice"', 'class="field"', 'class="more ', 'class="state"', 'class="foot"', 'class="foot-two"', 'wide pt-mini',
    ]) {
      expect(en, part).toContain(part);
    }
    expect(en).toContain('5 of 75 need a person');
    expect(en).not.toContain('Sample data');
    expect(en).not.toMatch(/Simulated site|drawn by code|Visual check, not a survey/);
    const hi = render(createElement(Design), 'hi');
    expect(hi).toContain('75 में से 5 को इंसान देखे');
    expect(hi).not.toContain('सैंपल डेटा');
    expect(hi).not.toMatch(/बनावटी|सर्वे नहीं/);
  });

  it('the revised parts are on the page: the pair, the quiet line with its control, the header row, the tight lines and the finding foot', () => {
    const en = render(createElement(Design), 'en');
    expect(en).toContain('.pair .ev .ev-tab');
    expect(en).toContain('<div class="quiet-line"><p class="quiet">');
    expect(en).toContain('<button type="button" class="ctl" aria-pressed="false">Show the drawing</button>');
    expect(en).toContain('class="hdr-row"');
    expect(en).toContain('class="said said--tight"');
    expect(en).toContain('class="foot foot--finding"');
    expect(en).toContain('<p class="foot-after">Either can be undone.</p>');
    expect(en).not.toContain('Nothing is sent until you send it.');
    expect(render(createElement(Design), 'hi')).toContain('ड्रॉइंग दिखाएँ');
  });

  it('the drawn parts are on the page', () => {
    const en = render(createElement(Design), 'en');
    // The key plan's own section holds the plan at both sizes; the list rows hold the small one again.
    const plans = en.slice(en.indexOf('pt-plans'), en.indexOf('</section>', en.indexOf('pt-plans')));
    expect(plans.match(/<svg class="keyplan"/g)).toHaveLength(1);
    expect(plans.match(/<svg class="keyplan keyplan--small"/g)).toHaveLength(1);
    expect(en.match(/<svg class="chain"/g)).toHaveLength(2);
    expect(en).toContain('data-state="closed"');
    expect(en).toContain('data-state="short"');
    expect(en).toContain('class="swatch"');
    expect(en).toContain('class="swatch swatch--ring"');
  });

  it('no check, no made-up picture', () => {
    const en = render(createElement(Design), 'en');
    const start = en.indexOf('(the last check of this browser)');
    expect(start).toBeGreaterThan(0);
    const section = en.slice(start, en.indexOf('</section>', start));
    expect(section).toContain('No checks yet');
    expect(section).not.toContain('pu-plate');
  });

  it('the live band, the wait, a refused photo and the scorecard are on the page', () => {
    const en = render(createElement(Design), 'en');
    for (const part of ['cap-band', 'cap-word', 'cap-pickers', 'cap-prog', 'cap-page', 'rg-score', 'wx-score']) expect(en, part).toContain(part);
  });

  it('the list says "Second look", and the page shows no confidence number', () => {
    const en = render(createElement(Design), 'en');
    expect(en).toMatch(/class="list-head"><span>[^<]*<\/span><span>Second look<\/span>/);
    expect(en).toContain('Confidence high: seen by eye.');
    expect(en).toContain('Two looks agree');
    for (const number of ['0.96', '0.93', '0.90']) expect(en, number).not.toContain(number);
    const hi = render(createElement(Design), 'hi');
    expect(hi).toContain('दूसरी जाँच');
  });

  it('lets the rule table speak for itself', () => {
    for (const f of sampleFindings()) {
      const { why, reference } = assess(f.kind, f.status);
      expect(f.why).toBe(why);
      expect(f.reference).toBe(reference);
    }
  });
});
