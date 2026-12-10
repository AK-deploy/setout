import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider } from '../../lib/i18n';
import { jobName, SETTLE_MS, sheetRoom, showsPrint, unitsPathFromApp, useLanguageSettled } from './arrival';

function Probe() {
  return h('span', null, String(useLanguageSettled()));
}

describe('arrival', () => {
  it('a link inside the product is marked, a printed code is not', () => {
    expect(unitsPathFromApp('plant-sample', 'F3')).toBe('/units/plant-sample/F3?from=home');
    expect(showsPrint(new URLSearchParams('from=home'), false)).toBe(true);
    expect(showsPrint(new URLSearchParams(''), false)).toBe(false);
    expect(showsPrint(new URLSearchParams('lang=hi'), false)).toBe(false);
    expect(showsPrint(new URLSearchParams(''), true)).toBe(true);
  });

  it('the choice has settled at once when one was made before', () => {
    expect(renderToStaticMarkup(h(LanguageProvider, { initial: 'en', children: h(Probe) }))).toContain('>true<');
    expect(SETTLE_MS).toBe(300);
  });

  it('names', () => {
    expect(jobName('Plant building, sample job', 'hi')).toBe('प्लांट बिल्डिंग, सैंपल जॉब');
    expect(jobName('Plant building, sample job', 'en')).toBe('Plant building, sample job');
    expect(jobName('Shanti Residency · Block A', 'hi')).toBe('Shanti Residency Block A');
    expect(sheetRoom({ floor: { level: 3, room: 'Level 3 plant room' } }, 'hi')).toBe('लेवल 3 प्लांट रूम');
    expect(sheetRoom({ floor: { level: 3 } }, 'en')).toBe('Level 3');
    expect(sheetRoom({}, 'hi')).toBeUndefined();
  });
});
