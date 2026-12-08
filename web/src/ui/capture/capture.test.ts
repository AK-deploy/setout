import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SCOPES } from '../../../../shared/check/marks';
import { demoProject } from '../../../../shared/demo';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { LiveBand, type Lock } from './LiveBand';
import { ScopeFields } from './Scope';

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

const noop = () => undefined;
const base = { sheetId: 'P1', scopeText: 'Everything in view, all floors', options: false, onOptions: noop, pickers: null, onCheck: noop, onStop: noop };
const band = (extra: Partial<Parameters<typeof LiveBand>[0]> & { lock: Lock }, lang: UiLanguage = 'en') => render(h(LiveBand, { ...base, ...extra }), lang);

/** The text inside the first element whose opening tag contains `needle`, tags removed. */
function textOf(markup: string, needle: string): string {
  const at = markup.indexOf(needle);
  if (at < 0) return '';
  const open = markup.indexOf('>', at) + 1;
  const tag = /^<(\w+)/.exec(markup.slice(markup.lastIndexOf('<', at)))?.[1] ?? 'p';
  const close = markup.indexOf(`</${tag}>`, open);
  return markup.slice(open, close).replace(/<[^>]*>/g, '');
}

/** The opening tag that carries `needle`, whole. */
function tagWith(markup: string, needle: string): string {
  const at = markup.indexOf(needle);
  if (at < 0) return '';
  return markup.slice(markup.lastIndexOf('<', at), markup.indexOf('>', at) + 1);
}

const count = (markup: string, needle: string): number => markup.split(needle).length - 1;

describe('the live band', () => {
  it('has the same parts in every state', () => {
    for (const lock of ['searching', 'locked', 'held', 'lost'] as const) {
      const markup = band({ lock, distanceM: 1.6, holdLeftS: 87 });
      expect(count(markup, '<footer class="foot cap-band"'), lock).toBe(1);
      expect(count(markup, 'class="cap-word'), lock).toBe(1);
      expect(tagWith(markup, 'class="cap-word')).toContain('role="status"');
      expect(tagWith(markup, 'class="cap-word')).toContain(`data-lock="${lock}"`);
      expect(count(markup, '<h1'), lock).toBe(1);
      expect(count(markup, '<p class="cap-sub">'), lock).toBe(1);
      expect(markup, lock).toContain('Stop camera');
      expect(count(markup, 'Check as-built'), lock).toBe(1);
    }
  });

  it('blocks the check in searching and lost, and says why', () => {
    for (const lock of ['searching', 'lost'] as const) {
      const markup = band({ lock });
      const button = tagWith(markup, 'aria-disabled');
      expect(button).toContain('class="btn btn--alt"');
      expect(button).toContain('aria-disabled="true"');
      expect(button).not.toContain(' disabled');
      expect(markup).toContain('<small>Lock first</small>');
      expect(markup).not.toContain('cap-scope');
    }
    expect(textOf(band({ lock: 'searching' }), 'class="cap-word')).toBe('Point at the sheet’s code');
    expect(textOf(band({ lock: 'lost' }), 'class="cap-word')).toBe('Lost. Point back at the sheet’s code.');
  });

  it('says Locked with the distance and lets the check run', () => {
    const markup = band({ lock: 'locked', distanceM: 1.6415 });
    expect(tagWith(markup, 'class="cap-word')).toContain('cap-word--big');
    expect(textOf(markup, 'class="cap-word')).toBe('Locked');
    expect(textOf(markup, 'class="cap-sub"')).toBe('Code 1.6 m away.');
    expect(textOf(markup, 'class="cap-scope"')).toBe('Everything in view, all floorsChange');
    expect(markup).toContain('>Change</button>');
    expect(markup).not.toContain('aria-disabled');
    const bare = band({ lock: 'locked' });
    expect(textOf(bare, 'class="cap-sub"')).toBe('');
    expect(textOf(bare, 'class="cap-sub"')).not.toMatch(/\d/);
  });

  it('says how long the sensors can hold', () => {
    const markup = band({ lock: 'held', holdLeftS: 87.4 });
    expect(textOf(markup, 'class="cap-word')).toBe('Held by sensors, 87 s');
    expect(textOf(markup, 'class="cap-sub"')).toBe('Turn, do not walk.');
    expect(markup).not.toContain('aria-disabled');
  });

  it('names the sheet when the code is another sheet’s', () => {
    expect(textOf(band({ lock: 'searching', wrongCode: true }), 'class="cap-sub"')).toBe('That code belongs to another sheet. This view is for P1.');
    expect(textOf(band({ lock: 'held', wrongCode: true, holdLeftS: 40 }), 'class="cap-sub"')).toBe('Turn, do not walk.');
  });

  it('reads in Hindi', () => {
    const locked = band({ lock: 'locked', distanceM: 1.6 }, 'hi');
    expect(textOf(locked, 'class="cap-word')).toBe('लॉक');
    expect(textOf(locked, 'class="cap-sub"')).toBe('कोड 1.6 m दूर।');
    expect(locked).toContain('>बदलें</button>');
    expect(locked).toContain('निर्माण की जाँच करें');
    expect(band({ lock: 'searching' }, 'hi')).toContain('पहले लॉक करें');
  });

  it('puts the pickers in the band’s place when the options are open', () => {
    const markup = band({ lock: 'locked', distanceM: 1.6, options: true, pickers: h('div', { className: 'mine' }, 'Pickers') });
    expect(markup).toContain('<div class="mine">Pickers</div>');
    expect(markup).toContain('>Done</button>');
    expect(markup).not.toContain('cap-word');
    expect(count(markup, '<footer class="foot cap-band"')).toBe(1);
  });
});

describe('the scope pickers', () => {
  const project = demoProject();
  const fields = (lang: UiLanguage) => render(h(ScopeFields, { project, scope: SCOPES[0]!, storey: 'all', onScope: noop, onStorey: noop }), lang);
  const options = (markup: string, select: number): string[] => {
    const part = markup.split('<select')[select + 1]!.split('</select>')[0]!;
    return [...part.matchAll(/<option[^>]*>([^<]*)<\/option>/g)].map((m) => m[1]!);
  };

  it('has two selects, the scopes and the floors', () => {
    const markup = fields('en');
    expect(count(markup, '<select class="cap-pick"')).toBe(2);
    expect(options(markup, 0)).toEqual(['Everything in view', 'Structure', 'Safety and temporary works', 'Brickwork and chajjas']);
    const storeys = new Set(project.elements.map((e) => e.storey));
    const floors = options(markup, 1);
    expect(floors[0]).toBe('All floors');
    expect(floors.length).toBe(storeys.size + 1);
    expect(floors[1]).toBe('Ground floor');
  });

  it('reads in Hindi', () => {
    const markup = fields('hi');
    expect(options(markup, 0)[0]).toBe('जो दिख रहा है वह सब');
    expect(options(markup, 1)[0]).toBe('सभी मंज़िलें');
  });
});
