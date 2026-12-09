import { beforeAll, describe, expect, it } from 'vitest';
import type { CheckMeta, CheckRun } from '../shared/api.js';
import { demoProject } from '../shared/demo.js';
import { toInr } from './ai/prices.js';
import { type CallPurpose, type LookItem, ModelCallError, type ModelReply, ProviderBusyError, type Provider } from './ai/provider.js';
import { type Pictures, runCheck } from './check.js';
import { readPicture } from './images.js';
import { jpeg, testConfig } from './testing.js';

const project = demoProject();
const hull = (box: number[]): [number, number][] => [[box[0] ?? 0, box[1] ?? 0], [box[2] ?? 0, box[1] ?? 0], [box[2] ?? 0, box[3] ?? 0], [box[0] ?? 0, box[3] ?? 0]];

function metaOf(count: number): CheckMeta {
  const marks = project.elements.slice(0, count).map((e, i) => {
    const box = [0.1, 0.1, 0.2, 0.3];
    return { n: i + 1, elementId: e.id, box, area: 0.02, hull: hull(box) };
  });
  return { projectId: project.id, anchorId: 'P1', source: 'virtual', marks, width: 640, height: 480 };
}

let pictures: Pictures;
beforeAll(async () => {
  pictures = { photo: await readPicture(await jpeg(), 'photo'), design: await readPicture(await jpeg(640, 480, '#99887a'), 'design') };
});

const config = testConfig({ LOOK_BATCH: '8' });
const answered = (items: LookItem[]) => ({ findings: items.map((i) => ({ mark: i.target.mark.n, status: 'as_designed', confidence: 0.9, note: '' })) });

type LookFn = (items: LookItem[], call: number, purpose: CallPurpose | undefined) => unknown;

/** A live provider whose looks a test scripts. Records the purpose and the size of every call. */
function provider(look: LookFn, usage: Partial<ModelReply['usage']> = {}) {
  const seen: { purpose: CallPurpose | undefined; marks: number[] }[] = [];
  let calls = 0;
  const p: Provider = {
    mode: 'live',
    model: 'scripted',
    look: async (items, _signal, purpose) => {
      const call = ++calls;
      seen.push({ purpose, marks: items.map((i) => i.target.mark.n) });
      const raw = look(items, call, purpose);
      if (raw instanceof Error) throw raw;
      return { raw, usage: { calls: 1, inputTokens: 1000, outputTokens: 100, ...usage }, model: 'scripted' };
    },
    text: async () => {
      throw new Error('not scripted');
    },
    read: async () => {
      throw new Error('not scripted');
    },
  };
  return { p, seen };
}

const run = (p: Provider, count = 20, meta: CheckMeta = metaOf(count)): Promise<CheckRun> => runCheck({ provider: p, config }, project, meta, pictures);

describe('runCheck', () => {
  it('asks no model when none is connected', async () => {
    const p: Provider = {
      mode: 'standin',
      model: 'none',
      look: async () => {
        throw new Error('the model was asked');
      },
      text: async () => {
        throw new Error('the model was asked');
      },
      read: async () => {
        throw new Error('the model was asked');
      },
    };
    const result = await run(p, 3);
    expect(result).toMatchObject({ mode: 'standin', model: 'none', findings: [], warnings: [], costUsd: 0, costInr: 0, usage: { calls: 0, inputTokens: 0, outputTokens: 0 } });
    expect(result.images.photo).toBe(`/api/checks/${result.id}/image/photo`);
    expect(result.images.design).toBe(`/api/checks/${result.id}/image/design`);
    expect(result.hashes).toEqual({ photo: pictures.photo.sha256, design: pictures.design.sha256 });
    expect(result.marks).toHaveLength(3);
    expect(result.firstLooks).toBeUndefined();
    expect(result.modelFailures).toBeUndefined();
  });

  it('says on every finding that it was seen by eye', async () => {
    const r = await run(provider(answered).p, 5);
    expect(r.findings).toHaveLength(5);
    for (const f of r.findings) expect(f.basis).toBe('seen_by_eye');
  });

  it('leaves the basis off a finding no model answered about, and says seen by eye on the others', async () => {
    const r = await run(provider((items, call) => (call === 2 ? new ProviderBusyError('busy') : answered(items))).p, 20);
    const unanswered = r.findings.filter((f) => f.status === 'not_assessed');
    const answeredOnes = r.findings.filter((f) => f.status !== 'not_assessed');
    expect(unanswered.length).toBeGreaterThan(0);
    expect(answeredOnes.length).toBeGreaterThan(0);
    for (const f of unanswered) expect(f.basis).toBeUndefined();
    for (const f of unanswered) expect('basis' in f).toBe(false);
    for (const f of answeredOnes) expect(f.basis).toBe('seen_by_eye');
  });

  it('passes the purpose of each look', async () => {
    const { p, seen } = provider((items, _call, purpose) =>
      purpose === 'first_look' ? { findings: items.map((i) => ({ mark: i.target.mark.n, status: i.target.mark.n === 1 ? 'shifted' : 'as_designed', confidence: 0.9, offset_cm: 5, direction: 'left', note: '' })) } : answered(items),
    );
    await run(p, 3);
    expect(seen.filter((s) => s.purpose === 'first_look')).toHaveLength(1);
    const second = seen.filter((s) => s.purpose === 'second_look');
    expect(second.length).toBeGreaterThan(0);
    expect(seen.every((s) => s.purpose === 'first_look' || s.purpose === 'second_look')).toBe(true);
    expect(seen[0]?.purpose).toBe('first_look');
  });

  it('counts each kind of failure once', async () => {
    const { p } = provider((items, call) => {
      if (call === 1) return new ModelCallError('timeout', 'The model did not answer in time.', { seconds: 30 });
      if (call === 2) return new ProviderBusyError('The model is busy.');
      return answered(items);
    });
    const result = await run(p, 20);
    expect(result.modelFailures).toHaveLength(2);
    expect(result.modelFailures).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ outcome: 'timeout', calls: 1, elements: 8, seconds: 30 }),
        expect.objectContaining({ outcome: 'busy', calls: 1, elements: 8 }),
      ]),
    );
    expect(result.findings.filter((f) => f.status === 'as_designed')).toHaveLength(4);
    expect(result.findings.filter((f) => f.status === 'not_assessed')).toHaveLength(16);
  });

  it('says how many first looks were made and how many got no answer', async () => {
    expect((await run(provider((items, call) => (call === 2 ? new ProviderBusyError('busy') : answered(items))).p, 20)).firstLooks).toEqual({ calls: 3, failed: 1 });
    expect((await run(provider((items) => answered(items)).p, 20)).firstLooks).toEqual({ calls: 3, failed: 0 });
    const budget = () => new ModelCallError('budget_reached', 'The spending limit for the AI model is reached.', { spentUsd: 5, capUsd: 5 });
    expect((await run(provider(budget).p, 20)).firstLooks).toEqual({ calls: 3, failed: 3 });
  });

  it('returns not assessed when the budget is reached', async () => {
    const { p, seen } = provider(() => new ModelCallError('budget_reached', 'The spending limit for the AI model is reached.', { spentUsd: 5, capUsd: 5 }));
    const result = await run(p, 5);
    expect(result.findings).toHaveLength(5);
    expect(result.findings.every((f) => f.status === 'not_assessed')).toBe(true);
    expect(result.modelFailures?.[0]).toMatchObject({ outcome: 'budget_reached', spentUsd: 5, capUsd: 5, calls: 1, elements: 5 });
    expect(result.warnings.join(' ')).toMatch(/shown as “Not assessed”/);
    expect(seen.every((s) => s.purpose === 'first_look')).toBe(true);
  });

  it('returns not assessed when the time is gone', async () => {
    const { p } = provider(() => new ModelCallError('timeout', 'The model did not answer in time.', { seconds: 55 }));
    const result = await run(p, 3);
    expect(result.findings.every((f) => f.status === 'not_assessed')).toBe(true);
    expect(result.modelFailures).toEqual([expect.objectContaining({ outcome: 'timeout', seconds: 55 })]);
  });

  it('still fails the check when the model is busy on every call', async () => {
    const busy = new ProviderBusyError('The model is busy.');
    await expect(run(provider(() => busy).p, 5)).rejects.toBe(busy);
  });

  it('takes the cost the provider reports', async () => {
    const { p } = provider((items) => answered(items), { costUsd: 0.047848 });
    const first = await run(p, 16);
    expect(first.usage.costUsd).toBeCloseTo(0.095696, 6);
    expect(first.costUsd).toBe(0.0957);
    expect(first.costInr).toBe(toInr(0.095696, config.usdInr));
    const priced = await run(provider((items) => answered(items)).p, 16);
    expect(priced.costUsd).toBe(Math.round(((2000 * config.priceInPerM + 200 * config.priceOutPerM) / 1_000_000) * 100000) / 100000);
  });

  it('keeps the view of the check', async () => {
    const view = { focalPx: 700, atM: 4.2, eye: [3.6, 1.2] as [number, number], towards: [0, 1] as [number, number], outlineErrorCm: 6 };
    const result = await run(provider((items) => answered(items)).p, 2, { ...metaOf(2), view });
    expect(result.view).toEqual(view);
    expect((await run(provider((items) => answered(items)).p, 2)).view).toBeUndefined();
  });
});
