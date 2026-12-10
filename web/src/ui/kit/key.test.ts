import { existsSync, readFileSync } from 'node:fs';
import { createElement as h, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { Button } from './Button';
import { Key } from './Key';
import { PRESS_HOLD_MS, holdPress, pressedKey } from './press';

function render(node: ReactElement, lang: UiLanguage = 'en'): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: node }));
}

/** The opening tag that carries `needle`, whole. */
function tagWith(markup: string, needle: string): string {
  const at = markup.indexOf(needle);
  if (at < 0) return '';
  const start = markup.lastIndexOf('<', at);
  return markup.slice(start, markup.indexOf('>', at) + 1);
}

describe('Key', () => {
  it('a paper key is a button with its words in a span', () => {
    expect(render(h(Key, null, 'Stop'))).toBe('<button type="button" class="key"><span>Stop</span></button>');
  });

  it('an inked key with a pictogram, as a link', () => {
    const m = render(h(Key, { kind: 'ink', pictogram: 'camera', to: '/units/x/F3' }, 'Start camera'));
    expect(m).toContain('<a ');
    const tag = tagWith(m, 'class="key key--ink"');
    expect(tag).toContain('href="/units/x/F3"');
    const a = m.indexOf('<svg class="pg pg-camera"');
    const b = m.indexOf('aria-hidden="true"');
    const c = m.indexOf('<span>Start camera</span>');
    expect(a).toBeGreaterThan(m.indexOf('<a '));
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b);
  });

  it('a part after the words', () => {
    const m = render(h(Key, { kind: 'ink', to: '/c/1?n=19', after: h('span', { className: 'plate plate--nb' }, '19') }, 'Start with'));
    expect(m).toContain('<span>Start with</span><span class="plate plate--nb">19</span></a>');
  });

  it('a key that cannot run is hatched, stays a button and says so', () => {
    const m = render(h(Key, { disabled: true, to: '/x', kind: 'ink' }, 'Place QR sheets'));
    expect(m).toContain('<button');
    expect(m).toContain('aria-disabled="true"');
    expect(m).not.toContain('href');
    expect(m).not.toMatch(/\sdisabled(=|>| )/);
    expect(m).toContain('<span>Place QR sheets</span>');
  });

  it('a key that cannot run and carries a pictogram keeps both on paper', () => {
    const m = render(h(Key, { disabled: true, pictogram: 'camera' }, 'Check'));
    expect(m).toContain('<button type="button" class="key" aria-disabled="true"><span class="kw"><svg class="pg pg-camera"');
    const kw = m.slice(m.indexOf('<span class="kw">'), m.indexOf('</span>'));
    expect(kw).toContain('Check');
    expect(m.split('<span').length - 1).toBe(1);
    const live = render(h(Key, { pictogram: 'camera' }, 'Check'));
    expect(live.indexOf('<svg')).toBeLessThan(live.indexOf('<span>Check</span>'));
    expect(live).toContain('<span>Check</span>');
    expect(live).not.toContain('class="kw"');
  });

  it('an outside link opens apart', () => {
    expect(render(h(Key, { href: 'https://wa.me/', target: '_blank' }, 'Send'))).toContain('rel="noopener"');
    expect(render(h(Key, { href: 'https://wa.me/' }, 'Send'))).not.toContain('rel=');
  });

  it('sizes and a pictogram alone', () => {
    expect(render(h(Key, { size: 'tool' }, 'Erase'))).toContain('class="key key--tool"');
    const sq = render(h(Key, { size: 'sq', pictogram: 'camera', 'aria-label': 'Check', to: '/x' }));
    expect(sq).toContain('class="key key--sq"');
    expect(sq).toContain('aria-label="Check"');
    expect(sq).not.toContain('<span');
    expect(render(h(Key, { type: 'submit' }, 'Save'))).toContain('type="submit"');
    expect(render(h(Key, { lang: 'hi' }, 'रोकें'))).toContain('lang="hi"');
  });

  it('the old Button is untouched', () => {
    expect(render(h(Button, { kind: 'paper', children: 'Stop' }))).toContain('class="btn2"');
  });

  it('a hatched key says why and tells the page', () => {
    const m = render(h(Key, { disabled: true, describedBy: 'why' }, 'Save'));
    expect(m).toContain('aria-describedby="why"');
    expect(m).toContain('aria-disabled="true"');
    const onBlocked = vi.fn();
    const onClick = vi.fn();
    const el = Key({ disabled: true, onBlocked, onClick, children: 'Save' }) as ReactElement<{ onClick: (e: { preventDefault(): void }) => void }>;
    el.props.onClick({ preventDefault() {} });
    expect(onBlocked).toHaveBeenCalledTimes(1);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('the pressed look', () => {
  it('is held 140 ms', () => {
    expect(PRESS_HOLD_MS).toBe(140);
    let seen: [string, (e: Event) => void] | undefined;
    const removeEventListener = vi.fn();
    const doc = {
      addEventListener: (type: string, fn: (e: Event) => void) => {
        seen = [type, fn];
      },
      removeEventListener,
    } as unknown as Pick<Document, 'addEventListener' | 'removeEventListener'>;
    const waits: Array<[() => void, number]> = [];
    const wait = (fn: () => void, ms: number) => {
      waits.push([fn, ms]);
    };
    const off = holdPress(doc, wait);
    expect(seen?.[0]).toBe('pointerdown');
    const listener = seen![1];

    const key = { classList: { add: vi.fn(), remove: vi.fn() } };
    listener({ target: { closest: (s: string) => (s === '.key' ? key : null) } } as unknown as Event);
    expect(key.classList.add).toHaveBeenCalledWith('is-down');
    expect(waits).toHaveLength(1);
    expect(waits[0]![1]).toBe(140);
    expect(key.classList.remove).not.toHaveBeenCalled();
    waits[0]![0]();
    expect(key.classList.remove).toHaveBeenCalledWith('is-down');

    listener({ target: { closest: () => null } } as unknown as Event);
    listener({ target: {} } as unknown as Event);
    listener({ target: null } as unknown as Event);
    expect(waits).toHaveLength(1);
    expect(pressedKey({})).toBeNull();

    off();
    expect(removeEventListener).toHaveBeenCalledWith('pointerdown', listener);
  });
});

const CSS = new URL('../../styles/system.css', import.meta.url);
const css = existsSync(CSS) ? readFileSync(CSS, 'utf8') : '';

describe('the press in the sheet', () => {
  it.skipIf(!css.includes('.key--ink'))('is a step, with no transition', () => {
    const at = css.indexOf('.key { display: flex;');
    expect(at).toBeGreaterThanOrEqual(0);
    const rule = css.slice(at, css.indexOf('}', at) + 1);
    expect(rule).not.toContain('transition');
    expect(css).toContain('.key:active, .key.is-down { background: var(--ink); color: var(--paper); }');
    expect(css).toContain('.key--ink:active, .key--ink.is-down { background: var(--paper); color: var(--ink); }');
    expect(css).toContain('.key .kw { display: inline-flex; align-items: center; gap: 12px; }');
  });
});
