import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Place } from '../../../../shared/place/place';
import { SAMPLE_JOB } from '../../../../shared/place/sample';
import { plannedAtPad } from '../../../../shared/records';
import { decideUnit } from '../../../../shared/unit/compare';
import { readPlate } from '../../../../shared/unit/plate';
import { REPLY_G01, REPLY_SIZE } from '../../../../shared/unit/replies';
import type { Proposal, UnitCheck } from '../../../../shared/unit/types';
import { LanguageProvider, type UiLanguage } from '../../lib/i18n';
import type { UnitToolResult } from './unitApi';

vi.mock('../../lib/project', async (original) => {
  const real = await original<typeof import('../../lib/project')>();
  const { jobProject: plant } = await import('../../../../shared/place/job');
  const { SAMPLE_JOB: job } = await import('../../../../shared/place/sample');
  return { ...real, useProject: () => ({ state: 'ready', project: plant(job) }) };
});
// The picture needs a browser to measure; the test reads what the page asks of it.
vi.mock('./parts', async (original) => {
  const real = await original<typeof import('./parts')>();
  return { ...real, ScenePicture: (props: { maxH?: number | 'css' }) => h('div', { 'data-maxh': String(props.maxH) }) };
});

const { DropOffWide } = await import('./DropOff');
const { dropOffView } = await import('./state');

describe('the wide drop-off page', () => {
  const AT = '2026-12-09T09:00:00.000Z';
  const { records, equipment, spec } = SAMPLE_JOB;
  const place: Place = { status: 'placed', basis: 'placed_by_geometry', sheet: 'floor-3', level: 3, aimAt: 'unit', pad: { id: 'P-1', level: 3 } };
  const proposal: Proposal = { kind: 'drop_off_not_free', delivery: 'D-013', pad: 'P-1', standingUnit: 'G-01', bookedUnit: 'CH-01', bookedDate: '2026-12-12' };
  const plate = readPlate(REPLY_G01, REPLY_SIZE);
  const planned = plannedAtPad(equipment, records, 'P-1');
  const d = decideUnit({ place, plate, planned, records, equipment, spec });
  const check: UnitCheck = {
    id: 'u1', createdAt: AT, projectId: 'plant-sample', projectName: 'Plant building', sample: true, aim: [0.5, 0.5], aimAt: 'unit',
    outcome: d.outcome, place, plate, candidates: d.candidates, compared: d.compared, nearest: d.nearest, proposals: [proposal], withdrew: [],
    recordsFrom: 'sample_job', mode: 'live', model: 'gemini-3.5-flash', usage: { calls: 1, inputTokens: 0, outputTokens: 0, cachedTokens: 0 } as UnitCheck['usage'],
    durationMs: 100, appVersion: 'test', width: 2000, height: 1500, hashes: { photo: 'h' }, images: { photo: 'p' },
    ...(planned ? { planned } : {}),
    ...(d.unit ? { unit: d.unit } : {}),
  };
  const view = dropOffView(check);
  if (view === undefined || view.state === 'unloaded') throw new Error('The view of the raised proposal was not drawn.');
  const handoff = { value: { handoffs: [{ proposal: { kind: 'drop_off_not_free' }, type: 'dropoff_conflict' }] } as unknown as UnitToolResult, retry: () => undefined };
  const draw = (lang: UiLanguage) =>
    renderToStaticMarkup(h(LanguageProvider, { initial: lang, children: h(DropOffWide, { holder: check, view, later: undefined, handoff, onChange: () => undefined }) }));

  it('draws the picture with a height of its own', () => {
    expect(draw('en')).toContain('data-maxh="360"');
  });

  it('puts the two buttons before what an agent receives', () => {
    const html = draw('en');
    const approve = html.indexOf('>Approve<');
    const dismiss = html.indexOf('>Dismiss<');
    const agent = html.indexOf('What an agent receives');
    expect(approve).toBeGreaterThan(-1);
    expect(dismiss).toBeGreaterThan(approve);
    expect(agent).toBeGreaterThan(dismiss);
  });

  it('says the booking in the buyer\'s label, then the booked day', () => {
    expect(draw('en')).toContain('Dropoff Location: pad P-1, Level 3. Booked 12 Dec.');
    expect(draw('hi')).toContain('Dropoff Location: पैड P-1, लेवल 3। 12 दिसंबर को बुक।');
  });
});
