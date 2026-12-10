import { readFileSync } from 'node:fs';
import { createElement, createRef, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import type { CodeTicksHandle } from './CodeTicks';
import { CAM_SAID, CamView, CheckKey, camSaid } from './CamView';
import type { Lock } from './session';

const page = (node: ReactNode, lang: UiLanguage): string => renderToStaticMarkup(createElement(LanguageProvider, { initial: lang, children: node }));

type Props = Partial<Parameters<typeof CamView>[0]>;
const view = (lang: UiLanguage, p: Props = {}): string =>
  page(
    createElement(CamView, {
      video: createRef<HTMLVideoElement>(),
      canvas: createRef<HTMLCanvasElement>(),
      stage: createRef<HTMLDivElement>(),
      ticks: createRef<CodeTicksHandle>(),
      on: true,
      lock: 'locked',
      calibrated: true,
      seen: [true, true],
      ...p,
    }),
    lang,
  );

const status = (m: string): string => m.match(/<p class="sr" role="status">([^<]*)<\/p>/)?.[1] ?? '';
const count = (s: string, re: RegExp): number => s.match(re)?.length ?? 0;

describe('the state is said, not written', () => {
  const states: readonly [Lock, keyof typeof CAM_SAID][] = [
    ['searching', 'search'],
    ['locked', 'found'],
    ['held', 'held'],
    ['lost', 'lost'],
  ];
  for (const [lock, key] of states) {
    for (const [lang, i] of [['en', 0], ['hi', 1]] as const) {
      it(`${lock} in ${lang}: one status paragraph, and no letter outside it`, () => {
        const m = view(lang, { lock });
        expect(m).toContain('<p class="sr" role="status">');
        expect(status(m)).toBe(CAM_SAID[key][i].replace("'", '&#x27;'));
        const rest = m.replace(/<p class="sr" role="status">[^<]*<\/p>/, '');
        const text = rest.replace(/<[^>]*>/g, '');
        expect(text).not.toMatch(/\p{L}/u);
      });
    }
  }

  it('the seven sentences, word for word', () => {
    expect(CAM_SAID.search).toEqual(["Camera view. Looking for the sheet's code.", 'कैमरा व्यू। शीट का कोड ढूँढ़ा जा रहा है।']);
    expect(CAM_SAID.found[0]).toBe('Camera view. The code is found and the drawing is laid over the view.');
    expect(CAM_SAID.held[0]).toBe('Camera view. The code is out of view; its place is held for a short while. Turn, do not walk.');
    expect(CAM_SAID.lost[1]).toBe('कैमरा व्यू। कोड छूट गया। फिर से शीट के कोड की ओर करें।');
    expect(CAM_SAID.first0[1]).toBe('कैमरा व्यू। कोड मिल गया। इसे पहले बाईं ओर के स्टेशन 1 से, फिर दाईं ओर के स्टेशन 2 से देखें।');
    expect(CAM_SAID.first1[0]).toBe('Camera view. The code is found. Station 1 is done; move right to station 2.');
    expect(CAM_SAID.first1r[0]).toBe('Camera view. The code is found. Station 2 is done; move left to station 1.');
    expect(CAM_SAID.first2[1]).toBe('कैमरा व्यू। दोनों स्टेशन हो गए। कोड मिल गया, ड्रॉइंग व्यू पर रखी है।');
  });
});

describe('which sentence', () => {
  it('measured phones', () => {
    expect(camSaid('locked', true, [false, false])).toBe(CAM_SAID.found);
    expect(camSaid('held', true, [false, false])).toBe(CAM_SAID.held);
    expect(camSaid('searching', true, [true, true])).toBe(CAM_SAID.search);
    expect(camSaid('lost', true, [true, true])).toBe(CAM_SAID.lost);
  });
  it('a phone not yet measured', () => {
    expect(camSaid('locked', false, [false, false])).toBe(CAM_SAID.first0);
    expect(camSaid('locked', false, [true, false])).toBe(CAM_SAID.first1);
    expect(camSaid('locked', false, [false, true])).toBe(CAM_SAID.first1r);
    expect(camSaid('locked', false, [true, true])).toBe(CAM_SAID.first2);
    expect(camSaid('held', false, [true, false])).toBe(CAM_SAID.first1);
    expect(camSaid('searching', false, [true, false])).toBe(CAM_SAID.search);
    expect(camSaid('lost', false, [false, false])).toBe(CAM_SAID.lost);
  });
});

describe('the picture, the marks and the aim', () => {
  it('an unmeasured phone is first, a measured one that has the code is laid', () => {
    expect(view('en', { lock: 'searching', calibrated: false, seen: [false, false] })).toContain('<div class="cam cam--searching is-first"');
    expect(view('en', { lock: 'locked', calibrated: true })).toContain('<div class="cam cam--locked is-laid"');
  });

  it('holds one video, one canvas, the ticks and the aim in its order', () => {
    const m = view('en');
    expect(count(m, /<video /g)).toBe(1);
    expect(m).toMatch(/<video [^>]*aria-hidden="true"/);
    expect(m).toMatch(/<video [^>]*playsinline/i);
    expect(m).toMatch(/<video [^>]*muted/);
    expect(count(m, /<canvas /g)).toBe(1);
    expect(count(m, /<svg class="cam-over/g)).toBe(1);
    expect(count(m, /<svg class="cam-aim"/g)).toBe(1);
    expect(m.indexOf('class="aim-case"')).toBeGreaterThan(0);
    expect(m.indexOf('class="aim-case"')).toBeLessThan(m.indexOf('class="aim-pen"'));
  });

  it('is hidden when the camera is off', () => {
    expect(view('en', { on: false })).toMatch(/<div class="cam [^"]*" hidden=""/);
    expect(view('en', { on: true })).not.toMatch(/<div class="cam [^"]*" hidden/);
  });
});

describe('the key', () => {
  it('hatched until ready', () => {
    const m = page(createElement(CheckKey, { ready: false, onCheck: () => {} }), 'en');
    expect(m).toContain('<button type="button" class="key" aria-disabled="true"');
    expect(m).toContain('pg-camera');
    expect(m).toContain('Check');
    expect(page(createElement(CheckKey, { ready: false, onCheck: () => {} }), 'hi')).toContain('जाँचें');
  });
  it('inked when ready', () => {
    const m = page(createElement(CheckKey, { ready: true, onCheck: () => {} }), 'en');
    expect(m).toContain('class="key key--ink"');
    expect(m).not.toContain('aria-disabled');
    expect(m).toContain('<span>Check</span>');
    expect(page(createElement(CheckKey, { ready: true, onCheck: () => {} }), 'hi')).toContain('<span>जाँचें</span>');
  });
});

describe('a wait is drawn and said', () => {
  it('draws the string and ends the status with Checking', () => {
    const m = view('en', { waiting: true });
    expect(m).toContain('class="cam-wait"');
    expect(status(m).endsWith('Checking')).toBe(true);
    expect(status(view('hi', { waiting: true })).endsWith('जाँच चल रही है')).toBe(true);
    expect(view('en')).not.toContain('cam-wait');
  });
  it('says the note after the state sentence', () => {
    const s = status(view('en', { note: 'Pad P-1, Level 3.' }));
    expect(s.indexOf('Pad P-1, Level 3.')).toBeGreaterThan(s.indexOf('Camera view.'));
  });
});

describe('the stations', () => {
  const src = readFileSync(new URL('./CamView.tsx', import.meta.url), 'utf8');
  const marks = readFileSync(new URL('../draw/CameraMarks.tsx', import.meta.url), 'utf8');
  it('are drawn from the view by the draw part, which holds the open station and its press', () => {
    expect(src).toContain('<CameraStations seen={seen} />');
    expect(src).toContain('<SightLine');
    expect(src).toContain("from '../draw/CameraMarks'");
    expect(marks).toContain('Station 2: move right');
    expect(marks).toContain('स्टेशन 2: दाईं ओर जाएँ');
    expect(marks).toContain('setReplay((n) => n + 1)');
  });
  it('are not in a static render, which has no size', () => {
    expect(view('en', { calibrated: false, seen: [false, false] })).not.toContain('cam-st');
  });
});
