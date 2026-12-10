import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { type DrawingReading, FIELD_KEYS, FIELD_LABEL, type FieldKey, type ReadField, type Trust } from '../../../../shared/reading';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import { BLANK_FORM, type SpecForm } from '../../lib/specForm';

const store = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock('../../lib/session', async (original) => ({
  ...(await original<typeof import('../../lib/session')>()),
  recall: (key: string) => store.value[key],
  remember: () => undefined,
  forget: () => undefined,
}));

const { useNewProject } = await import('./useNewProject');
const { DrawingField, DrawingPanel } = await import('./DrawingStep');

const SAMPLE_VALUES: Record<FieldKey, string> = {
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
};

const complete: SpecForm = {
  ...BLANK_FORM,
  ...SAMPLE_VALUES,
  name: 'Shanti Residency Block A',
  place: 'Baner, Pune',
  castStoreys: '2',
  brickworkStoreys: '1',
  columnsAbove: true,
  edgeProtection: 'yes',
  scaffold: 'left',
  anchors: [{ node: 'C1', face: 'south', height: 1.3 }],
};

const fieldOf = (key: FieldKey, trust: Trust, extra: Partial<ReadField> = {}): ReadField => ({ key, label: FIELD_LABEL[key], value: SAMPLE_VALUES[key], readAs: SAMPLE_VALUES[key], trust, ...extra });

/** Every value read, the second string of bays in doubt: its figures add up to 8500, the sheet prints 9000. */
const doubtful: DrawingReading = {
  title: '',
  units: 'mm',
  fields: FIELD_KEYS.map((key) => (key === 'baysZ' ? fieldOf(key, 'unsure', { overallMm: 9000 }) : fieldOf(key, 'read'))),
  missing: [],
  notes: [],
  needsReview: true,
};

const stored = (confirmed: FieldKey[]) => ({ reading: doubtful, model: 'm', seconds: 1, costInr: 0, confirmed });

function Both() {
  const p = useNewProject();
  return createElement('div', null, createElement(DrawingField, { p }), createElement('hr'), createElement(DrawingPanel, { p }));
}

const render = (form: SpecForm | undefined, reading?: unknown, lang: UiLanguage = 'en'): string => {
  store.value = { ...(form ? { draftProject2: form } : {}), ...(reading ? { draftReading: reading } : {}) };
  return renderToStaticMarkup(createElement(LanguageProvider, { initial: lang, children: createElement(Both) }));
};

const inputOf = (html: string, id: string): string => html.match(new RegExp(`<input[^>]*id="${id}"[^>]*>`))?.[0] ?? '';
const textOf = (html: string): string => html.replace(/<[^>]*>/g, ' ');
const count = (html: string, needle: string | RegExp): number => html.split(needle).length - 1;

describe('step one', () => {
  it('the order of step one', () => {
    const html = render(complete);
    const marks = ['class="view v-plan"', 'class="view v-sec"', 'class="grades"', 'id="np-chk"', '<hr', 'class="view v-mem"', 'class="bars"', 'class="mems"'].map((m) => html.indexOf(m));
    for (const at of marks) expect(at).toBeGreaterThanOrEqual(0);
    for (let i = 1; i < marks.length; i++) expect(marks[i]!).toBeGreaterThan(marks[i - 1]!);
  });

  it('every value of the drawing has its figure', () => {
    const html = render(complete);
    const wanted: [string, string][] = [
      ['f-baysX-0', '3600'],
      ['f-baysX-1', '4200'],
      ['f-baysX-2', '3600'],
      ['f-baysZ-0', '4000'],
      ['f-baysZ-1', '4500'],
      ['f-slab', '125'],
      ['f-storeyHeight', '3000'],
      ['f-plinth', '450'],
      ['f-columnX', '230'],
      ['f-columnZ', '450'],
      ['f-beamWidth', '230'],
      ['f-beamDepth', '450'],
      ['f-columnBars-0', '4'],
      ['f-columnBars-1', '16'],
      ['f-columnBars-2', '4'],
      ['f-columnBars-3', '12'],
    ];
    for (const [id, value] of wanted) expect(inputOf(html, id), id).toContain(`value="${value}"`);
    expect(html).toMatch(/aria-checked="true"[^>]*data-v="M25"|data-v="M25"[^>]*aria-checked="true"/);
    expect(html).toMatch(/aria-checked="true"[^>]*data-v="Fe 500D"|data-v="Fe 500D"[^>]*aria-checked="true"/);
    expect(count(html, 'class="rb"')).toBe(8);
  });

  it('a blank form is a drawing with empty boxes', () => {
    const html = render(undefined);
    for (const id of ['f-baysX-0', 'f-baysZ-0', 'f-slab']) expect(inputOf(html, id), id).toContain('value=""');
    expect(html).not.toContain('is-unsure');
    expect(html).not.toContain('is-wrong');
    expect(html).not.toContain('np-chains');
    expect(html).not.toContain('class="rb"');
    expect(html).not.toContain('+0.');
  });

  it('a string that does not add up shows its open chain under the plan, and no sentence', () => {
    const html = render(complete, stored([]));
    expect(count(html, 'class="np-chains"')).toBe(1);
    const at = html.indexOf('class="np-chains"');
    expect(at).toBeGreaterThan(html.indexOf('class="dw dw-plan"'));
    expect(at).toBeLessThan(html.indexOf('class="vt"'));
    const chains = html.slice(at, html.indexOf('class="vt"'));
    expect(count(chains, '<svg class="chain"')).toBe(1);
    expect(chains).toContain('role="img"');
    const text = textOf(html);
    for (const sentence of ['The sheet prints', 'more.', 'less.', 'The model']) expect(text).not.toContain(sentence);
    expect(render(complete, stored(['baysZ']))).not.toContain('np-chains');
  });

  it('the hidden note of a boxed figure', () => {
    const en = render(complete);
    expect(count(en, '<span class="sr" id="np-chk">Check this figure</span>')).toBe(1);
    expect(render(complete, undefined, 'hi')).toContain('<span class="sr" id="np-chk">यह आँकड़ा जाँचें</span>');
  });
});
