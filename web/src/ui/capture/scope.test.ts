import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SCOPES } from '../../../../shared/check/marks';
import { demoProject } from '../../../../shared/demo';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { ScopeFields } from './Scope';

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

const noop = () => undefined;
const count = (markup: string, needle: string): number => markup.split(needle).length - 1;

describe('the scope pickers', () => {
  const project = demoProject();
  const fields = (lang: UiLanguage) => render(h(ScopeFields, { project, scope: SCOPES[0]!, storey: 'all', onScope: noop, onStorey: noop }), lang);
  const options = (markup: string, select: number): string[] => {
    const part = markup.split('<select')[select + 1]!.split('</select>')[0]!;
    return [...part.matchAll(/<option[^>]*>([^<]*)<\/option>/g)].map((m) => m[1]!);
  };

  it('has two selects, the scopes and the floors', () => {
    const markup = fields('en');
    expect(count(markup, '<select class="fld"')).toBe(2);
    expect(count(markup, '<label class="fldl">')).toBe(2);
    expect(markup).toMatch(/<label class="fldl"><span class="lab">What to check<\/span><select class="fld"/);
    expect(markup).toMatch(/<label class="fldl"><span class="lab">Floor<\/span><select class="fld"/);
    expect(markup).not.toContain('class="field"');
    expect(markup).not.toContain('cap-pick');
    expect(options(markup, 0)).toEqual(['Everything in view', 'Structure', 'Safety and temporary works', 'Brickwork and chajjas']);
    const storeys = new Set(project.elements.map((e) => e.storey));
    const floors = options(markup, 1);
    expect(floors[0]).toBe('All floors');
    expect(floors.length).toBe(storeys.size + 1);
    expect(floors[1]).toBe('Ground floor');
  });

  it('passes disabled to both', () => {
    const markup = render(h(ScopeFields, { project, scope: SCOPES[0]!, storey: 'all', onScope: noop, onStorey: noop, disabled: true }));
    expect(count(markup, '<select class="fld" disabled=""')).toBe(2);
  });

  it('reads in Hindi', () => {
    const markup = fields('hi');
    expect(markup).toContain('<span class="lab">क्या जाँचना है</span>');
    expect(markup).toContain('<span class="lab">मंज़िल</span>');
    expect(options(markup, 0)[0]).toBe('जो दिख रहा है वह सब');
    expect(options(markup, 1)[0]).toBe('सभी मंज़िलें');
  });
});
