import { readFileSync } from 'node:fs';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { clock } from '../../../../shared/unit/words';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { AT, PLANT, SAMPLE, decided } from './testing/checks';
import { UnitRecord } from './UnitRecord';

vi.mock('../draw/useRunImage', () => ({ useRunImage: () => ({ state: 'ready', url: 'blob:picture' }) }));

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

describe('what the face no longer shows is here', () => {
  it('holds the model, how the plate was read and compared, and the plate', () => {
    const m = render(h(UnitRecord, { check: SAMPLE.right }));
    expect(m.startsWith('<div class="page s7 s7-record">')).toBe(true);
    expect(m.match(/<h1/g)).toHaveLength(1);
    expect(m).toMatch(/<h1[^>]*>Details<\/h1>/);
    expect(m).toContain('gemini-3.5-flash');
    expect(m).toContain('Plate read by gemini-3.5-flash');
    expect(m).toContain('Compared in code, character for character');
    expect(m).toContain('class="u-photo pic"');
    expect(m).toContain('<figure>');
    expect(m).toMatch(/<a href="\/unit\/u1" class="tb-back"/);
  });

  it('says the same in Hindi', () => {
    const m = render(h(UnitRecord, { check: SAMPLE.right }), 'hi');
    expect(m).toMatch(/<h1[^>]*>ब्योरा<\/h1>/);
    expect(m).toContain('gemini-3.5-flash');
  });
});

describe('nothing measured, nothing lettered', () => {
  it('has no model, no seconds and no rupees for a pad no model was asked about', () => {
    const m = render(h(UnitRecord, { check: SAMPLE.pad }));
    expect(m).not.toContain('gemini');
    expect(m).not.toContain('0 s');
    expect(m).not.toContain('₹');
    expect(m).toContain('class="rows u-rec"');
    expect(m).toMatch(/class="lab"/);
  });
});

describe('a decided proposal has its time', () => {
  it('holds the time of the decision and the line that says who decided what', () => {
    const check = decided(SAMPLE.elsewhere, 'confirmed');
    const m = render(h(UnitRecord, { check }));
    expect(m).toContain(clock(AT));
    expect(m).toContain('Decided in code from the place and the records.');
    expect(render(h(UnitRecord, { check }), 'hi')).toContain('जगह और रिकॉर्ड से कोड में तय हुआ।');
  });

  it('has no time for a proposal nobody decided', () => {
    const m = render(h(UnitRecord, { check: SAMPLE.elsewhere }));
    expect(m).not.toContain(clock(AT));
  });
});

describe('what an agent receives is asked for only when the check holds a proposal', () => {
  const source = readFileSync(new URL('./UnitRecord.tsx', import.meta.url), 'utf8');

  it('asks inside an effect, behind a proposal', () => {
    expect(source.match(/unitApi\.toolResult/g)).toHaveLength(1);
    const effect = source.slice(source.indexOf('useEffect('));
    expect(effect.indexOf('unitApi.toolResult')).toBeGreaterThan(-1);
    expect(effect.slice(0, effect.indexOf('unitApi.toolResult'))).toContain('check.proposals.length === 0');
  });

  it('shows the wait only for a check with a proposal', () => {
    expect(render(h(UnitRecord, { check: SAMPLE.right }))).toContain('aria-busy');
    expect(render(h(UnitRecord, { check: SAMPLE.pad }))).not.toContain('aria-busy');
  });
});

describe('the Details of a check whose place could not be stated', () => {
  it('names the room of its sheet when the project is loaded, else the unit check', () => {
    expect(render(h(UnitRecord, { check: SAMPLE.noSheet, project: PLANT }))).toContain('<p class="t1">Level 3 plant room</p>');
    expect(render(h(UnitRecord, { check: SAMPLE.noSheet }))).toContain('<p class="t1">Unit check</p>');
  });
});
