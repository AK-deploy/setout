import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { type DrawingReading, FIELD_KEYS, FIELD_LABEL, type FieldKey, type ReadField, type Trust } from '../../../../shared/reading';
import { BLANK_FORM, type SpecForm } from '../../lib/specForm';

const store = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock('../../lib/session', async (original) => ({
  ...(await original<typeof import('../../lib/session')>()),
  recall: (key: string) => store.value[key],
  remember: () => undefined,
  forget: () => undefined,
}));

const { useNewProject } = await import('./useNewProject');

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

function Probe() {
  const p = useNewProject();
  return createElement(
    'pre',
    null,
    JSON.stringify({ storeys: p.storeys, baysX: p.baysX, baysZ: p.baysZ, gap: p.drawingGap ?? null, block: p.block ?? null, boxed: [...p.boxedIds], grid: p.grid !== undefined, problem: p.problem ?? null, chains: p.openChains.map((c) => c.key), reveal: p.reveal, busy: p.busy, noModel: p.noModel }),
  );
}

const probe = () => JSON.parse(renderToStaticMarkup(createElement(Probe)).replace(/^<pre>|<\/pre>$/g, '').replace(/&quot;/g, '"'));
const given = (form: SpecForm, reading?: unknown) => {
  store.value = { draftProject2: form, ...(reading ? { draftReading: reading } : {}) };
  return probe();
};

describe('a blank page', () => {
  it('holds one empty bay in each string, one storey, and the first bay is the first thing missing', () => {
    store.value = {};
    expect(probe()).toEqual({ storeys: 1, baysX: [''], baysZ: [''], gap: 'f-baysX-0', block: { key: 'name' }, boxed: [], grid: false, problem: null, chains: [], reveal: false, busy: false, noModel: false });
  });
});

describe('the sample, typed whole', () => {
  it('is drawn complete and can be saved', () => {
    const p = given(complete);
    expect(p).toMatchObject({ storeys: 4, baysX: ['3600', '4200', '3600'], gap: null, block: null, grid: true, problem: null });
  });
});

describe('a drawing that is complete but a project that is not', () => {
  it('leaves the drawing and blocks the save on what is missing', () => {
    expect(given({ ...complete, castStoreys: '' })).toMatchObject({ gap: null, block: { key: 'castStoreys' } });
    expect(given({ ...complete, anchors: [] })).toMatchObject({ gap: null, block: { key: 'anchors' } });
    expect(given({ ...complete, name: '' })).toMatchObject({ gap: null, block: { key: 'name' } });
  });
});

describe('a storey count that is not written', () => {
  it('is one storey, and that is what is built', () => {
    expect(given({ ...complete, storeys: '', castStoreys: '1', brickworkStoreys: '0' })).toMatchObject({ storeys: 1, gap: null, block: null });
  });
});

describe('a reading in doubt', () => {
  it('boxes every figure of the value, shuts the way, and draws the open chain', () => {
    expect(given(complete, stored([]))).toMatchObject({ boxed: ['f-baysZ-0', 'f-baysZ-1'], gap: 'f-baysZ-0', block: { key: 'need' }, chains: ['baysZ'] });
  });

  it('is settled once the value is confirmed', () => {
    expect(given(complete, stored(['baysZ']))).toMatchObject({ boxed: [], gap: null, block: null, chains: [] });
  });
});

describe('an unwritten bay', () => {
  it('keeps the way shut', () => {
    expect(given({ ...complete, baysX: '3600, -, 3600' })).toMatchObject({ baysX: ['3600', '', '3600'], gap: 'f-baysX-1', grid: false });
  });
});

describe('the source', () => {
  it('holds no counter of seconds, no picture of the upload and no cost', () => {
    const source = readFileSync(new URL('./useNewProject.ts', import.meta.url), 'utf8');
    for (const word of ['setInterval', 'seconds', 'createObjectURL', 'costInr']) expect(source).not.toContain(word);
  });
});
