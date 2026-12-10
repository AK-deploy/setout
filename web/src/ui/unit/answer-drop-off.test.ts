import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Proposal, UnitCheck } from '../../../../shared/unit/types';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { AnswerDropOff } from './AnswerDropOff';
import { dropOffView } from './state';
import { PLANT, SAMPLE, decided } from './testing/checks';

vi.mock('../draw/useRunImage', () => ({ useRunImage: () => ({ state: 'ready', url: 'blob:picture' }) }));

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

const onChange = () => undefined;
const held = (check: UnitCheck) => {
  const view = dropOffView(check);
  if (view === undefined || view.state === 'unloaded') throw new Error('The sample check holds no drop-off proposal.');
  return view;
};
/** What stands in the title block (the foot of the sheet), where the keys are. */
const block = (m: string) => m.slice(m.indexOf('<footer class="tb">'));
const keysOf = (m: string) => [...block(m).matchAll(/<(?:button|a)[^>]*class="key[^"]*"[^>]*>([\s\S]*?)<\/(?:button|a)>/g)].map((k) => (k[1] ?? '').replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ''));
const stripSr = (m: string) => m.replace(/<span class="sr">[\s\S]*?<\/span>/g, '');

const withdrawnCheck: UnitCheck = {
  ...SAMPLE.dropOff,
  proposals: SAMPLE.dropOff.proposals.map((p): Proposal => ({ ...p, withdrawn: { at: '2026-12-09T10:42:00.000Z', by: 'u2' } })),
};
const later: UnitCheck = { ...SAMPLE.right, id: 'u2', createdAt: '2026-12-09T10:42:00.000Z' };

describe('waiting for a person', () => {
  const m = render(h(AnswerDropOff, { holder: SAMPLE.dropOff, view: held(SAMPLE.dropOff), project: PLANT, onChange }));
  it('writes the sheet, the head in red pen and the pad drawing with P-1', () => {
    expect(m).toContain('s7-dropoff');
    expect(m.match(/<h1/g)).toHaveLength(1);
    expect(m).toMatch(/<h1[^>]*>[\s\S]*class="pu"[^>]*>Drop-off not free</);
    expect(m).toContain('class="u-draw"');
    expect(m).toMatch(/<svg class="fsheet keep[ "]/);
    expect(m).toContain('P-1');
  });
  it('has four rows: the unit, the pad with a cross, the delivery with its day, the unit it is booked for', () => {
    const rows = m.slice(m.indexOf('<dl'), m.indexOf('</dl>'));
    for (const piece of ['G-01', 'P-1', 'Level 3', 'D-013', '12 Dec', 'CH-01']) expect(rows).toContain(piece);
    expect(rows.match(/class="row[ "]/g)?.length ?? rows.match(/<dt/g)?.length).toBeGreaterThanOrEqual(4);
    expect(rows).toMatch(/P-1[\s\S]*Level 3[\s\S]*(cross|ex-)/);
  });
  it('has the keys Dismiss then Approve, the main one inked', () => {
    expect(keysOf(m)).toEqual(['Dismiss', 'Approve']);
    expect(block(m)).toMatch(/class="key"[^>]*><span>Dismiss<\/span><\/button><button[^>]*class="key key--ink"[^>]*><span>Approve</);
  });
  it('says the two sentences of the proposal only to a screen reader', () => {
    const said = [...m.matchAll(/<span class="sr">([^<]*)<\/span>/g)].map((x) => x[1] ?? '');
    expect(said).toContain('G-01 stands on pad P-1. Pad P-1 is booked for delivery D-013 (CH-01) on 12 Dec.');
    expect(said.some((s) => s.startsWith('Proposed for'))).toBe(true);
    for (const sentence of said.filter((s) => s.length > 40)) expect(stripSr(m)).not.toContain(sentence);
    for (const word of ['Decided in code', 'What an agent receives', 'Either can be undone']) expect(m).not.toContain(word);
  });
  it('writes the same in Hindi', () => {
    const hi = render(h(AnswerDropOff, { holder: SAMPLE.dropOff, view: held(SAMPLE.dropOff), project: PLANT, onChange }), 'hi');
    expect(hi).toMatch(/class="pu"[^>]*>ड्रॉप-ऑफ़ खाली नहीं</);
    expect(keysOf(hi)).toEqual(['ख़ारिज करें', 'मंज़ूर करें']);
  });
});

describe('decided', () => {
  it('holds a stamp in the head and the keys Undo and Send on WhatsApp', () => {
    const check = decided(SAMPLE.dropOff, 'confirmed');
    const m = render(h(AnswerDropOff, { holder: check, view: held(check), project: PLANT, onChange }));
    expect(m).toMatch(/class="stamp[^"]*"/);
    expect(m.indexOf('class="stamp')).toBeLessThan(m.indexOf('<footer class="tb">'));
    expect(keysOf(m)).toEqual(['Undo', 'Send on WhatsApp']);
  });
});

describe('a repeat shows the first proposal and no keys', () => {
  it('has no key in the title block', () => {
    const view = { ...held(SAMPLE.dropOff), state: 'repeat' as const };
    const m = render(h(AnswerDropOff, { holder: SAMPLE.dropOff, view, project: PLANT, onChange }));
    expect(m).toContain('s7-dropoff');
    expect(m).toContain('D-013');
    expect(keysOf(m)).toEqual([]);
  });
});

describe('withdrawn', () => {
  const view = { ...held(withdrawnCheck), state: 'withdrawn' as const, withdrawnAt: '2026-12-09T10:42:00.000Z', by: 'u2' };
  const m = render(h(AnswerDropOff, { holder: withdrawnCheck, view, later, project: PLANT, onChange }));
  it('has a plain ink head', () => {
    expect(m).toMatch(/<h1[^>]*>Drop-off not free<\/h1>/);
    expect(m).not.toContain('class="pu"');
  });
  it('says when it was withdrawn and that it was not sent, as reason lines', () => {
    const why = [...m.matchAll(/<p class="u-why">([^<]*)<\/p>/g)].map((x) => x[1]);
    expect(why.length).toBeGreaterThanOrEqual(2);
    expect(why[0]).toMatch(/^Withdrawn .*: pad P-1 is free again\.$/);
    expect(why[1]).toMatch(/was not sent\.$/);
  });
  it('has the one key Check a unit', () => {
    expect(keysOf(m)).toEqual(['Check a unit']);
  });
});
