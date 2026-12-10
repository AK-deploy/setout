import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { BLANK_FORM, type SpecForm } from '../../lib/specForm';

const store = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock('../../lib/session', async (original) => ({
  ...(await original<typeof import('../../lib/session')>()),
  recall: (key: string) => store.value[key],
  remember: () => undefined,
  forget: () => undefined,
}));

const { SheetsField, SheetsPanel } = await import('./SheetsStep');
const { useNewProject } = await import('./useNewProject');

const complete: SpecForm = {
  ...BLANK_FORM,
  baysX: '3600, 4200, 3600',
  baysZ: '4000, 4500',
  storeys: '4',
  storeyHeight: '3000',
  plinth: '450',
  columnX: '230',
  columnZ: '450',
  beamWidth: '230',
  beamDepth: '450',
  slab: '125',
  concreteGrade: 'M25',
  steelGrade: 'Fe 500D',
  columnBars: '4 nos. 16 mm + 4 nos. 12 mm',
  name: 'Shanti Residency Block A',
  place: 'Baner, Pune',
  castStoreys: '2',
  brickworkStoreys: '1',
  columnsAbove: true,
  edgeProtection: 'yes',
  scaffold: 'left',
  anchors: [{ node: 'C1', face: 'south', height: 1.3 }],
};

function Probe() {
  const p = useNewProject();
  return createElement('div', null, createElement(SheetsField, { p }), createElement('hr'), createElement(SheetsPanel, { p }));
}

function render(form: SpecForm, lang: UiLanguage = 'en'): string {
  store.value = { draftProject2: form };
  return renderToStaticMarkup(createElement(LanguageProvider, { initial: lang, children: createElement(Probe) }));
}

/** The text of the markup, tags removed. */
const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ');

describe('SheetsStep', () => {
  it('the plan, then the schedule, then what stands today', () => {
    const html = render(complete);
    const at = ['class="view v-plan"', '<hr', 'class="rows sched"', 'class="rows today"'].map((s) => html.indexOf(s));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(html.match(/class="colb"/g)).toHaveLength(12);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toMatch(/<button[^>]*id="col-C1"[^>]*aria-pressed="true"|<button[^>]*aria-pressed="true"[^>]*id="col-C1"/);
    expect(html).toContain('P1');
    expect(html).toContain('aria-label="on column C1"');
    expect(html).toMatch(/<input[^>]*id="f-castStoreys"[^>]*value="2"|<input[^>]*value="2"[^>]*id="f-castStoreys"/);
    expect(html).toMatch(/<input[^>]*id="f-brickworkStoreys"[^>]*value="1"|<input[^>]*value="1"[^>]*id="f-brickworkStoreys"/);
    expect(html).toMatch(/aria-checked="true"[^>]*data-v="yes"|data-v="yes"[^>]*aria-checked="true"/);
    expect(html).toContain('<option value="left" selected="">');
    expect(html).toMatch(/<input[^>]*type="checkbox"[^>]*checked=""|<input[^>]*checked=""[^>]*type="checkbox"/);
    expect(html).toMatch(/<input[^>]*id="np-place"[^>]*value="Baner, Pune"|<input[^>]*value="Baner, Pune"[^>]*id="np-place"/);
  });

  it('no sheet yet: the plan and the rows, no schedule', () => {
    const html = render({ ...complete, anchors: [] });
    expect(html).not.toContain('class="rows sched"');
    expect(html).not.toContain('aria-pressed="true"');
    expect(html).toContain('class="view v-plan"');
    expect(html).toContain('class="rows today"');
  });

  it("numbers that do not make a building are said in the reader's words", () => {
    const fine = render({ ...complete, castStoreys: '4', brickworkStoreys: '4', storeys: '4' });
    expect(fine).not.toContain('class="notice"');
    const html = render({ ...complete, castStoreys: '2', brickworkStoreys: '3' });
    expect(html.match(/class="notice"/g)).toHaveLength(1);
    expect(html).toMatch(/<p class="notice" role="alert"><span lang="en">[^<]*Brickwork cannot be ahead of the cast frame/);
    expect(html).toMatch(/<input[^>]*id="f-brickworkStoreys"[^>]*is-wrong|<input[^>]*is-wrong[^>]*id="f-brickworkStoreys"/);
  });

  it('no sentence of the old page', () => {
    const text = textOf(render(complete));
    for (const old of ['Anyone with', 'Nothing is saved', 'Press a column', 'Where the QR sheets go', 'What stands today']) expect(text).not.toContain(old);
  });

  it('in Hindi', () => {
    const html = render(complete, 'hi');
    expect(html).toContain('aria-label="QR शीट"');
    expect(html).toContain('ढली हुई मंज़िलें');
    expect(html).toContain('कॉलम C1, QR शीट P1, हटाने के लिए दबाएँ');
  });
});
