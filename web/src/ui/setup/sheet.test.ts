import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEMO_SPEC, demoProject } from '../../../../shared/demo';
import { placeAnchors } from '../../../../shared/anchors';
import type { Anchor, Project } from '../../../../shared/types';
import { LanguageProvider } from '../../lib/i18n';
import { QrCode } from '../QrCode';
import { A4Sheet } from './A4Sheet';
import { BAR_MM, SHEET_WORDS, atWords, deskLayout, fixWords, printedWords } from './sheet';

const project: Project = demoProject();
const anchor = (id: string): Anchor => {
  const a = project.anchors.find((x) => x.id === id);
  if (!a) throw new Error(`no anchor ${id}`);
  return a;
};
const P1 = anchor('P1');
const D1 = anchor('D1');
const LINK = 'https://setout.example/a/shanti-a/';

function sheet(a: Anchor): string {
  return renderToStaticMarkup(h(LanguageProvider, { initial: 'en', children: h(A4Sheet, { project, anchor: a, link: `${LINK}${a.id}`, printed: new Date(2026, 11, 8) }) }));
}

describe('the desk sheet', () => {
  it('keeps the model where the live view puts it', () => {
    const { footprint, gapMm } = deskLayout(project, D1);
    expect(footprint.width).toBeCloseTo(114, 9);
    expect(footprint.depth).toBeCloseTo(85, 9);
    expect(gapMm).toBe(20);
    // The lift of anchorMatrix, less half the code and half the footprint, is the gap between the footprint and the code.
    const depth = footprint.depth;
    const fromLift = (D1.codeSize / 2 + 0.02 + depth / (2 * D1.scaleDown)) * 1000 - D1.codeSize * 500 - (depth * 500) / D1.scaleDown;
    expect(Math.abs(fromLift - gapMm)).toBeLessThan(1e-9);
  });
});

describe('where a sheet goes', () => {
  it('says it in both languages when the words exist', () => {
    expect(atWords(anchor('P1'))).toEqual(['front, left corner', 'सामने, बायाँ कोना']);
    expect(atWords(D1)).toEqual(['desk sheet, 1:100', 'डेस्क शीट, 1:100']);
    expect(fixWords(P1)[1]).toBe('साइट गेट पर स्टैंड पर, ज़मीन से 1.3 m ऊपर');
    for (const id of ['P1', 'P2', 'P3', 'P4', 'D1']) expect(fixWords(anchor(id))).toHaveLength(2);
  });

  it('prints English alone for a sentence with no Hindi in the wording files', () => {
    const own = placeAnchors(DEMO_SPEC, [{ node: 'A1', face: 'south', height: 1.3 }]);
    const first = own[0];
    expect(first?.where).toContain('On column A1');
    expect(first && fixWords(first)).toHaveLength(1);
    expect(first && atWords(first)).toEqual(['column A1', 'कॉलम A1']);
  });
});

describe('the date', () => {
  it('is in both languages, Latin digits', () => {
    expect(printedWords(new Date(2026, 11, 8))).toEqual(['Printed 8 Dec 2026', '8 दिसंबर 2026 को प्रिंट हुई']);
  });
});

describe('the sheet', () => {
  it('prints an upright sheet in both languages with the real code', () => {
    const html = sheet(P1);
    expect(html).toContain('class="a4 qs"');
    expect(html).toContain('data-sheet="P1"');
    expect(html).toContain('This way up');
    expect(html).toContain('यह सिरा ऊपर');
    expect(html).not.toContain('THIS WAY UP');
    expect(html).not.toContain('▲');
    expect(html).toContain('<p class="qs-id">P1</p>');
    expect(html).toContain('Shanti Residency Block A');
    expect(html).not.toContain('·');
    expect(html).toContain(`${LINK}P1</span>`);
    expect(html).toContain('<div class="qs-code" style="width:160mm;height:160mm">');
    const code = html.slice(html.indexOf('<div class="qs-code"'));
    expect(code.slice(0, code.indexOf('</div>'))).toMatch(/<svg[^>]*><rect [^>]*><\/rect><path [^>]*d="M/);
    const ticks = html.slice(html.indexOf('qs-ticks'), html.indexOf('qs-code'));
    expect(ticks.match(/<line /g)).toHaveLength(8);
    for (const word of ['Fix it here', 'यहाँ लगाएँ', 'How', 'कैसे', 'साइट गेट पर स्टैंड पर, ज़मीन से 1.3 m ऊपर']) expect(html).toContain(word);
    expect(html).toContain('QR code, 160 mm');
    expect(html.match(/qs-bar-on/g)).toHaveLength(5);
    expect(html).toContain('Printed 8 Dec 2026');
    expect(html).toContain('8 दिसंबर 2026 को प्रिंट हुई');
    expect(html).toContain('<p class="qs-barfig">100 mm</p>');
    expect(html).not.toContain('Print at 100');
    expect(html).not.toContain('>Use<');
    expect(html).not.toContain('Locked');
  });

  it('prints the desk sheet with the footprint above a 60 mm code and no upright words', () => {
    const html = sheet(D1);
    expect(html).toContain('class="a4 qs qs--desk"');
    expect(html).not.toContain('This way up');
    expect(html).not.toContain('qs-up');
    expect(html.indexOf('class="qs-plan"')).toBeGreaterThan(-1);
    expect(html.indexOf('class="qs-plan"')).toBeLessThan(html.indexOf('class="qs-zone"'));
    expect(html).toContain('<div class="qs-code" style="width:60mm;height:60mm">');
    expect(html).not.toContain('Walk the phone round it');
    expect(html).toContain('टेबल पर सपाट। ब्लॉक पेज पर 1:100 में खड़ा है।');
    expect(html).not.toContain('>How<');
  });
});

describe('the words of the printed sheet', () => {
  it('are the three for the person who tapes it up, and a bar lettered with its length', () => {
    expect(Object.keys(SHEET_WORDS)).toEqual(['up', 'fix', 'how', 'howText']);
    expect(BAR_MM).toBe(100);
    for (const pair of Object.values(SHEET_WORDS)) for (const w of pair) expect(w).not.toMatch(/print at 100/i);
  });
});

describe('the print sheet is the new language', () => {
  const css = readFileSync(new URL('./print.css', import.meta.url), 'utf8');

  it('is unmarked, in the three faces, and holds only what prints', () => {
    expect(css.startsWith('/* old-look')).toBe(false);
    for (const gone of ['var(--face)', 'var(--ink2)', 'var(--side)', 'var(--fs-', '.pr-row', '.wide']) expect(css).not.toContain(gone);
    expect(css).toContain('.pr-print { display: none; }');
    expect(css).toContain('font-family: var(--f-letter)');
    expect(css).toContain('.a4 .qs-barfig');
  });
});

describe('the code', () => {
  it('is drawn in the kit’s two colours', () => {
    const html = renderToStaticMarkup(h(QrCode, { text: LINK, label: 'QR' }));
    expect(html).toMatch(/<rect class="qr-ground" fill="#ffffff"/);
    expect(html).toMatch(/<path class="qr-ink" fill="#111111"/);
    expect(readFileSync(new URL('../QrCode.tsx', import.meta.url), 'utf8')).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});
