import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ApiFailure } from '../../lib/api';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { ReadKeys, type ReadKeysProps } from './ReadKeys';

const props = (over: Partial<ReadKeysProps> = {}): ReadKeysProps => ({ noModel: false, busy: false, onFile: () => undefined, onSample: () => undefined, sampleFailed: false, ...over });
const render = (over: Partial<ReadKeysProps> = {}, lang: UiLanguage = 'en'): string =>
  renderToStaticMarkup(createElement(LanguageProvider, { initial: lang, children: createElement(ReadKeys, props(over)) as ReactElement }));
const count = (html: string, piece: string): number => html.split(piece).length - 1;

describe('ReadKeys', () => {
  it('two paper keys and a file input', () => {
    const html = render();
    expect(html).toContain('class="np-keys"');
    expect(count(html, 'class="key"')).toBe(2);
    expect(html).not.toContain('key--ink');
    expect(html).toMatch(/pg pg-read[\s\S]*?<span>Read a drawing<\/span>/);
    expect(html).toMatch(/pg pg-plan[\s\S]*?<span>Sample<\/span>/);
    expect(html).toContain('aria-label="Get a sample drawing"');
    expect(count(html, '<input')).toBe(1);
    expect(html).toContain('type="file"');
    expect(html).toContain('accept="image/jpeg,image/png,image/webp,application/pdf"');
    expect(html).toMatch(/<input[^>]*\bhidden/);
  });

  it('says nothing about uploading, units or time', () => {
    for (const html of [render(), render({ busy: true })]) {
      for (const word of ['Upload', 'photo, scan or PDF', 'Sizes in mm', ' s<', 'seconds']) expect(html).not.toContain(word);
      expect(html).not.toContain('<small');
    }
  });

  it('while a drawing is read the key cannot run and the status says so', () => {
    const busy = render({ busy: true });
    expect(busy).toMatch(/<button[^>]*aria-disabled="true"/);
    expect(busy).toMatch(/<input[^>]*\bdisabled/);
    expect(busy).toContain('<p class="sr" role="status">Reading the drawing</p>');
    const idle = render();
    expect(idle).toContain('<p class="sr" role="status"></p>');
    expect(idle).not.toContain('aria-disabled');
    expect(idle).not.toMatch(/<input[^>]*\bdisabled/);
  });

  it('with no model the key is hatched, the sample is gone and a screen reader hears why', () => {
    const html = render({ noModel: true });
    expect(count(html, 'class="key"')).toBe(1);
    expect(html).toMatch(/<button[^>]*class="key"[^>]*aria-disabled="true"[^>]*aria-describedby="np-nomodel"|<button[^>]*aria-describedby="np-nomodel"[^>]*aria-disabled="true"/);
    expect(html).not.toContain('Sample');
    expect(html).toContain('<p class="sr" id="np-nomodel">No AI model is connected: type the values in.</p>');
    expect(html).not.toContain('class="notice"');
  });

  it("a refusal is shown in the server's words", () => {
    const refused = render({ failure: new ApiFailure('The spending limit for the AI model is reached.', 503, 'budget_reached') });
    expect(refused).toContain('role="alert"');
    expect(refused).toContain('<span lang="en">The spending limit for the AI model is reached.</span>');
    expect(render({ failure: new ApiFailure('x', 0, 'network') })).toContain('No connection.');
    expect(() => render({ failure: new Error('x') })).toThrow();
    expect(render({ sampleFailed: true })).toContain('The sample could not be made.');
  });

  it('in Hindi', () => {
    const html = render({}, 'hi');
    expect(html).toContain('ड्रॉइंग से भरें');
    expect(html).toContain('सैंपल');
    expect(html).toContain('aria-label="सैंपल ड्रॉइंग लें"');
    expect(render({ busy: true }, 'hi')).toContain('ड्रॉइंग पढ़ी जा रही है');
  });
});
