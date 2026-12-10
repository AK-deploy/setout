import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { demoAnchors, demoProject } from '../../../../shared/demo';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { jobProject } from '../../../../shared/place/job';
import { SAMPLE_JOB } from '../../../../shared/place/sample';
import { LiveBand, type Lock } from './LiveBand';
import { LiveStart } from './LiveStart';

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

describe('before the camera', () => {
  const project = demoProject();
  const anchor = (id: string) => demoAnchors().find((a) => a.id === id)!;
  const start = (id: string, extra: Partial<Parameters<typeof LiveStart>[0]> = {}, lang: UiLanguage = 'en') =>
    render(h(LiveStart, { project, anchor: anchor(id), noModel: false, calibrated: true, onMeasureAgain: noop, wide: false, link: 'https://example.test/a/shanti-a/P1', ...extra }), lang);

  it('names the sheet, where it is fixed and what to do', () => {
    const markup = start('P1');
    expect(textOf(markup, 'class="answer"')).toBe('P1');
    expect(textOf(markup, 'class="name"')).toBe('front, left corner');
    expect(textOf(markup, 'class="q"')).toBe('On a stand at the site gate, 1.3 m above the ground');
    expect(count(markup, 'class="run"')).toBe(1);
    expect(textOf(markup, 'class="run"')).toBe('Stand about 1 m from the sheet and point at its code.');
    const hi = start('P1', {}, 'hi');
    expect(textOf(hi, 'class="name"')).toBe('सामने, बायाँ कोना');
    expect(textOf(hi, 'class="q"')).toBe('साइट गेट पर स्टैंड पर, ज़मीन से 1.3 m ऊपर');
    expect(textOf(hi, 'class="run"')).toBe('शीट से लगभग 1 m दूर खड़े हों और फ़ोन उसके कोड की ओर करें।');
    expect(tagWith(start('P2', {}, 'hi'), 'class="q"')).toContain('lang="en"');
    expect(tagWith(hi, 'class="q"')).not.toContain('lang=');
  });

  it('says the first use and the desk sheet', () => {
    const first = start('P1', { calibrated: false });
    expect(count(first, 'class="run"')).toBe(2);
    expect(first).toContain('First time on this phone: look at the code from the left, then from the right, so the camera can be measured.');
    expect(first).not.toContain('Measure the camera again');
    expect(start('P1')).toContain('Measure the camera again');
    expect(start('P1')).not.toContain('First time on this phone');
    expect(textOf(start('D1'), 'class="run"')).toBe('Lay the printed desk sheet flat on a table. The building stands on it at 1:100.');
  });

  it('puts a camera refusal in place of the instruction', () => {
    const markup = start('P1', { refusal: 'not_allowed' });
    expect(tagWith(markup, 'class="state"')).toContain('role="alert"');
    expect(textOf(markup, 'class="state-what"')).toBe('The camera was not allowed.');
    expect(markup).toContain('Allow it in the browser’s site settings, then try again.');
    expect(markup).not.toContain('Stand about 1 m');
    expect(markup).not.toContain('class="run"');
    expect(tagWith(start('P1', { refusal: 'no_picture' }, 'hi'), 'class="state-what"')).toContain('lang="en"');
    expect(tagWith(start('P1', { refusal: 'not_allowed' }, 'hi'), 'class="state-what"')).not.toContain('lang=');
  });

  it('says there is no model before a check, and never calls it a placeholder', () => {
    const markup = start('P1', { noModel: true });
    expect(markup).toContain('<p class="notice">No AI model is connected. A check will not look at the picture.</p>');
    expect(start('P1')).not.toContain('A check will not look at the picture.');
    for (const m of [markup, start('P1'), start('D1', { noModel: true, refusal: 'failed' })]) expect(m.toLowerCase()).not.toContain('placeholder');
  });

  it('shows the demo notice and the print link', () => {
    const markup = start('P1');
    expect(markup).toContain('The demo block is not built where you are standing');
    expect(markup).toContain('>Try the virtual site</a>');
    expect(markup).toContain('>Print this sheet</a>');
    const other = render(h(LiveStart, { project: { ...project, id: 'other' }, anchor: anchor('P1'), noModel: false, calibrated: true, onMeasureAgain: noop, wide: false, link: 'x' }));
    expect(other).not.toContain('The demo block');
  });

  it('says nothing of the desk sheet or 1:100 for a floor sheet, and keeps the desk sentence for the demo desk sheet', () => {
    const plant = jobProject(SAMPLE_JOB);
    const f3 = plant.anchors.find((a) => a.id === 'F3')!;
    const floor = render(h(LiveStart, { project: plant, anchor: f3, noModel: false, calibrated: true, onMeasureAgain: noop, wide: false, link: 'x' }));
    expect(floor).not.toContain('desk sheet');
    expect(floor).not.toContain('1:100');
    expect(count(floor, 'class="run"')).toBe(0);
    expect(start('D1')).toContain('Lay the printed desk sheet flat on a table. The building stands on it at 1:100.');
  });

  it('with no model the demo notice promises no check and the virtual-site link stands alone; with a model both stay', () => {
    const none = start('P1', { noModel: true });
    expect(none).toContain('Try the virtual site');
    expect(none).not.toContain('will find everything');
    expect(none).not.toContain('The demo block');
    expect(none).toMatch(/<p class="cap-links"><a [^>]*>Try the virtual site<\/a>/);
    const model = start('P1');
    expect(model).toContain('Try the virtual site');
    expect(model).toContain('will find everything');
  });

  it('shows the laptop hand-over on the wide frame only', () => {
    expect(count(start('P1', { wide: true }), '<svg class="cap-qr"')).toBe(1);
    expect(start('P1', { wide: true })).toContain('On a laptop?');
    expect(count(start('P1'), 'cap-qr')).toBe(0);
  });
});
