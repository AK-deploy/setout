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
    expect(en).toContain('Sample data');
    const hi = render(createElement(Design), 'hi');
    expect(hi).toContain('75 में से 5 को इंसान देखे');
    expect(hi).toContain('सैंपल डेटा');
  });

  it('lets the code table speak for itself', () => {
    for (const f of sampleFindings()) {
      const { why, reference } = assess(f.kind, f.status);
      expect(f.why).toBe(why);
      expect(f.reference).toBe(reference);
    }
  });
});
