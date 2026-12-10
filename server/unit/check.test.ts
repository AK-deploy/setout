import sharp from 'sharp';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { MODEL_OUTCOMES } from '../../shared/api.js';
import { DEMO_PROJECT_ID } from '../../shared/demo.js';
import { PLANT_PROJECT_ID } from '../../shared/place/sample.js';
import { REPLY_CH01, REPLY_CH02, REPLY_DEVICE, REPLY_G01, REPLY_HIDDEN } from '../../shared/unit/replies.js';
import type { UnitCheck } from '../../shared/unit/types.js';
import { ModelCallError, type DocumentTask, type ModelReply, type Provider } from '../ai/provider.js';
import { testConfig, ScriptedProvider } from '../testing.js';
import { MemoryStore } from '../store.js';
import { PLATE_BUDGET_MS, STALE_READING_MS, type UnitDeps, type UnitInput, decideProposal, settled, startUnitCheck } from './check.js';
import { type TablePhoto, type TablePhotoName, noModel, plateProvider, tablePhoto } from './testing.js';

const off = vi.hoisted(() => ({ records: false }));
vi.mock('../projects.js', async (original) => {
  const real = await original<typeof import('../projects.js')>();
  return { ...real, jobRecords: (id: string) => (off.records ? undefined : real.jobRecords(id)) };
});

const SESSION = 's-unit';
const config = testConfig();

const photos = {} as Record<TablePhotoName, TablePhoto>;
beforeAll(async () => {
  for (const name of ['ch02-on-p1', 'ch01-on-p1', 'g01-on-p1', 'g01-on-p3', 'no-sheet', 'empty-p3'] as const) photos[name] = await tablePhoto(name);
}, 300_000);

afterEach(() => vi.restoreAllMocks());

function setup(provider: Provider, extra: Partial<UnitDeps> = {}) {
  const store = new MemoryStore();
  const deps: UnitDeps = { store, provider, config, ...extra };
  const input = (name: TablePhotoName, more: Partial<UnitInput> = {}): UnitInput => ({
    session: SESSION,
    projectId: PLANT_PROJECT_ID,
    photo: photos[name].jpeg,
    aim: photos[name].aim,
    ...more,
  });
  return { store, deps, input };
}

async function started(deps: UnitDeps, input: UnitInput) {
  const result = await startUnitCheck(deps, input);
  if (!result.ok) throw new Error(`refused: ${result.reason}: ${result.message}`);
  return result;
}

/** A provider whose plate read answers when the test says so. */
function held() {
  let release: (reply: ModelReply | Error) => void = () => {};
  const asked: DocumentTask[] = [];
  const provider: Provider = {
    mode: 'live',
    model: 'scripted',
    async look() {
      throw new Error('no look expected');
    },
    async text() {
      throw new Error('no text expected');
    },
    read(task) {
      asked.push(task);
      return new Promise<ModelReply>((resolve, reject) => {
        release = (reply) => (reply instanceof Error ? reject(reply) : resolve(reply));
      });
    },
  };
  const reply = (raw: unknown): ModelReply => ({ raw, usage: { calls: 1, inputTokens: 2000, outputTokens: 400 }, model: 'scripted' });
  return { provider, asked, answer: (raw: unknown) => release(reply(raw)), fail: (err: Error) => release(err) };
}

describe('one unit check', () => {
  it('constants', () => {
    expect(PLATE_BUDGET_MS).toBe(25_000);
    expect(STALE_READING_MS).toBe(35_000);
  });

  it('answers the place before the plate', async () => {
    const wait = held();
    const { store, deps, input } = setup(wait.provider);
    const { check, done } = await started(deps, input('ch02-on-p1'));
    expect(check.place).toMatchObject({ status: 'placed', pad: { id: 'P-1' } });
    expect(check.planned?.unit?.tag).toBe('CH-01');
    expect(check.plate).toEqual({ status: 'reading' });
    expect(check.outcome).toBeNull();
    expect(check.id).toMatch(/^[0-9a-f]{20}$/);
    expect(await store.getUnitCheck(SESSION, check.id)).toEqual(check);
    expect(wait.asked).toHaveLength(1);

    wait.answer(REPLY_CH02);
    const finished = await done;
    expect(finished.outcome).toBe('right_model_planned_elsewhere');
    expect(finished.unit?.tag).toBe('CH-02');
    expect(finished.plate.status).toBe('read');
    expect(finished.place).toEqual(check.place);
    expect(await store.getUnitCheck(SESSION, check.id)).toEqual(finished);
    // The record handed out first was not changed by the second step.
    expect(check.plate).toEqual({ status: 'reading' });
    expect(check.outcome).toBeNull();
  });

  it("headline, plain success, a judge's device", async () => {
    const outcomes: Record<string, [TablePhotoName, unknown, string]> = {
      headline: ['ch02-on-p1', REPLY_CH02, 'right_model_planned_elsewhere'],
      plain: ['ch01-on-p1', REPLY_CH01, 'right_unit_right_place'],
      device: ['ch02-on-p1', REPLY_DEVICE, 'on_no_order'],
    };
    for (const [photo, reply, outcome] of Object.values(outcomes)) {
      const { deps, input } = setup(plateProvider(reply));
      const { done } = await started(deps, input(photo));
      const finished = await done;
      expect(finished.outcome).toBe(outcome);
      expect(finished.model).toBe('scripted');
      expect(finished.costInr).toBeUndefined();
      expect(finished.costUsd).toBeUndefined();
      expect(finished.usage).toMatchObject({ calls: 1, inputTokens: 2000, outputTokens: 400 });
      expect(finished.mode).toBe('live');
    }
    const { deps, input } = setup(plateProvider(REPLY_CH01));
    const plain = await (await started(deps, input('ch01-on-p1'))).done;
    expect(plain.plate.basis).toBe('text_matched_exactly');
    expect(plain.compared.length).toBeGreaterThan(0);
    expect(plain.unit).toMatchObject({ tag: 'CH-01', plannedPad: 'P-1' });
    expect(plain.unitRecords?.tag).toBe('CH-01');
    expect(plain.submittalApproved).toBe(true);
  });

  it('gives a cost only when the provider reported one', async () => {
    const priced: Provider = {
      mode: 'live',
      model: 'priced',
      async look() {
        throw new Error('no look');
      },
      async text() {
        throw new Error('no text');
      },
      async read() {
        return { raw: REPLY_CH02, usage: { calls: 1, inputTokens: 2000, outputTokens: 400, costUsd: 0.05 }, model: 'priced' };
      },
    };
    const { deps, input } = setup(priced);
    const finished = await (await started(deps, input('ch02-on-p1'))).done;
    expect(finished.costUsd).toBe(0.05);
    expect(finished.costInr).toBe(Math.round(0.05 * config.usdInr * 100) / 100);
    expect(finished.model).toBe('priced');
  });

  it('the timer', async () => {
    const timeout = new ModelCallError('timeout', 'The model did not answer in time.', { seconds: 25 });
    const { store, deps, input } = setup(new ScriptedProvider({ look: () => timeout, read: () => timeout }));
    const { check, done } = await started(deps, input('ch02-on-p1'));
    expect(check.plate.status).toBe('reading');
    const finished = await done;
    expect(finished.plate).toMatchObject({ status: 'not_assessed', reason: 'timeout', failure: { outcome: 'timeout', seconds: 25 } });
    expect(finished.outcome).toBeNull();
    expect(finished.place).toMatchObject({ status: 'placed', pad: { id: 'P-1' } });
    expect(finished.planned?.unit?.tag).toBe('CH-01');
    expect(await store.getUnitCheck(SESSION, check.id)).toEqual(finished);
  });

  it('a read left hanging is settled', async () => {
    const wait = held();
    const { store, deps, input } = setup(wait.provider);
    const { check } = await started(deps, input('ch02-on-p1'));
    expect(check.plate.status).toBe('reading');
    const at = (seconds: number) => ({ store, now: () => new Date(Date.parse(check.createdAt) + seconds * 1000) });

    // Still within the time a read may take: handed out as it is, and stored as it was.
    expect(await settled(at(30), SESSION, check)).toEqual(check);
    expect((await store.getUnitCheck(SESSION, check.id))?.plate.status).toBe('reading');

    const late = await settled(at(36), SESSION, check);
    expect(late?.plate).toEqual({ status: 'not_assessed', reason: 'timeout', failure: { outcome: 'timeout', message: 'The model did not answer in time.', seconds: 25 } });
    expect(late?.place).toEqual(check.place);
    expect((await store.getUnitCheck(SESSION, check.id))?.plate).toEqual(late?.plate);

    // A record that is not being read is returned as it is.
    const again = await store.getUnitCheck(SESSION, check.id);
    if (!again) throw new Error('the check was not stored');
    expect(await settled(at(3600), SESSION, again)).toEqual(again);
  });

  it('a read that never answers is aborted by the signal at the budget', async () => {
    const budget = new AbortController();
    const real = AbortSignal.timeout.bind(AbortSignal);
    const asked: number[] = [];
    vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms: number) => {
      if (ms !== PLATE_BUDGET_MS) return real(ms);
      asked.push(ms);
      return budget.signal;
    });
    let seen: AbortSignal | undefined;
    const provider: Provider = {
      mode: 'live',
      model: 'scripted',
      async look() {
        throw new Error('no look');
      },
      async text() {
        throw new Error('no text');
      },
      read(_task, signal) {
        seen = signal;
        return new Promise<ModelReply>((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(new ModelCallError('timeout', 'The model did not answer in time.', { seconds: 25 })), { once: true });
        });
      },
    };
    const { deps, input } = setup(provider);
    const { check, done } = await started(deps, input('ch02-on-p1'));
    expect(asked).toEqual([25_000]);
    expect(seen).toBe(budget.signal);
    expect(seen?.aborted).toBe(false);
    expect(check.plate.status).toBe('reading');
    budget.abort();
    const finished = await done;
    expect(finished.plate).toMatchObject({ status: 'not_assessed', reason: 'timeout', failure: { seconds: 25 } });
  });

  it('budget reached and refused are reasons, not errors', async () => {
    for (const outcome of MODEL_OUTCOMES) {
      const error = new ModelCallError(outcome, `the model said ${outcome}`, { spentUsd: 1, capUsd: 2 });
      const { deps, input } = setup(new ScriptedProvider({ look: () => error, read: () => error }));
      const { check, done } = await started(deps, input('ch02-on-p1'));
      expect(check.place.status).toBe('placed');
      const finished = await done;
      expect(finished.plate, outcome).toMatchObject({ status: 'not_assessed', reason: outcome, failure: { outcome, message: `the model said ${outcome}` } });
      expect(finished.outcome).toBeNull();
    }
  });

  it('a usage carried by the error is kept', async () => {
    const error = new ModelCallError('incomplete', 'cut off', { usage: { calls: 1, inputTokens: 900, outputTokens: 50 } });
    const { deps, input } = setup(new ScriptedProvider({ look: () => error, read: () => error }));
    const finished = await (await started(deps, input('ch02-on-p1'))).done;
    expect(finished.usage).toEqual({ calls: 1, inputTokens: 900, outputTokens: 50 });
  });

  it('any other error is a server error on the plate part, logged, not thrown', async () => {
    const log = vi.fn();
    const { deps, input } = setup(new ScriptedProvider({ look: () => new Error('x'), read: () => new Error('the socket broke') }), { log });
    const finished = await (await started(deps, input('ch02-on-p1'))).done;
    expect(finished.plate).toEqual({
      status: 'not_assessed',
      reason: 'server_error',
      failure: { outcome: 'invalid', message: 'Something went wrong on our side. Try again.' },
    });
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0]?.[1]).toBeInstanceOf(Error);
  });

  it('no model', async () => {
    const { store, deps, input } = setup(noModel);
    const { check, done } = await started(deps, input('ch02-on-p1'));
    expect(check.plate).toEqual({ status: 'not_assessed', reason: 'no_model' });
    expect(check.mode).toBe('standin');
    expect(check.place).toMatchObject({ status: 'placed', pad: { id: 'P-1' } });
    expect(check.planned?.unit?.tag).toBe('CH-01');
    expect(check.outcome).toBeNull();
    expect(await done).toBe(check);
    expect(await store.getUnitCheck(SESSION, check.id)).toEqual(check);
  });

  it('a pad asked about', async () => {
    const wait = held();
    const { store, deps, input } = setup(wait.provider);
    const spend = vi.fn(async () => {});
    const { check, done } = await started(deps, input('empty-p3', { aimAt: 'pad', spend }));
    expect(wait.asked).toHaveLength(0);
    expect(spend).not.toHaveBeenCalled();
    expect(check.plate).toEqual({ status: 'not_asked' });
    expect(check.aimAt).toBe('pad');
    expect(check.place).toMatchObject({ status: 'placed', aimAt: 'pad', pad: { id: 'P-3' } });
    expect(check.planned?.unit?.tag).toBe('G-01');
    expect(check.planned?.records?.orderLine?.id).toBe('PO 1052 line 1');
    expect(check.planned?.records?.delivery?.id).toBe('D-017');
    expect(check.planned?.records?.submittal?.revision).toBe('A');
    expect(await done).toBe(check);
    expect(await store.getUnitCheck(SESSION, check.id)).toEqual(check);
  });

  it('no sheet', async () => {
    const { store, deps, input } = setup(plateProvider(REPLY_CH02));
    const { check, done } = await started(deps, input('no-sheet'));
    expect(check.place).toMatchObject({ status: 'cannot_place', reason: 'no_sheet_in_view' });
    expect(check.scene).toBeUndefined();
    const finished = await done;
    expect(finished.outcome).toBe('cannot_place');
    expect(finished.unit?.tag).toBe('CH-02');
    expect(finished.scene).toBeUndefined();
    expect(await store.getUnitCheck(SESSION, check.id)).toEqual(finished);
  });

  it('plate hidden', async () => {
    const { deps, input } = setup(plateProvider(REPLY_HIDDEN));
    const finished = await (await started(deps, input('ch02-on-p1'))).done;
    expect(finished.outcome).toBe('cannot_read_plate');
    expect(finished.place).toMatchObject({ status: 'placed', pad: { id: 'P-1' } });
    expect(finished.compared).toEqual([]);
    expect(finished.plate).toMatchObject({ status: 'cannot_read', reason: 'characters_hidden', hidden: 'last' });
    expect(finished.plate.basis).toBeUndefined();
  });

  it('quota is taken only for a model call', async () => {
    const spend = vi.fn(async () => {});
    const live = setup(plateProvider(REPLY_CH02));
    await (await started(live.deps, live.input('ch02-on-p1', { spend }))).done;
    expect(spend).toHaveBeenCalledTimes(1);

    const pad = setup(plateProvider(REPLY_CH02));
    await started(pad.deps, pad.input('empty-p3', { aimAt: 'pad', spend }));
    const none = setup(noModel);
    await started(none.deps, none.input('ch02-on-p1', { spend }));
    expect(spend).toHaveBeenCalledTimes(1);

    const refused = setup(plateProvider(REPLY_CH02));
    const stop = new Error('too many checks');
    await expect(startUnitCheck(refused.deps, refused.input('ch02-on-p1', { spend: async () => { throw stop; } }))).rejects.toBe(stop);
    expect(await refused.store.listUnitChecks(SESSION)).toEqual([]);
  });

  it('a check stored without a model call asks to be kept, once, and stores nothing when that is refused', async () => {
    const keep = vi.fn(async () => {});
    const spend = vi.fn(async () => {});
    // A pad asked about, with a model connected.
    const pad = setup(plateProvider(REPLY_CH02));
    await started(pad.deps, pad.input('empty-p3', { aimAt: 'pad', keep, spend }));
    expect(keep).toHaveBeenCalledTimes(1);
    expect(spend).not.toHaveBeenCalled();
    // No model connected.
    const none = setup(noModel);
    await started(none.deps, none.input('ch02-on-p1', { keep, spend }));
    expect(keep).toHaveBeenCalledTimes(2);
    expect(spend).not.toHaveBeenCalled();
    // A check that asks the model is counted as a check, not as kept.
    const live = setup(plateProvider(REPLY_CH02));
    await (await started(live.deps, live.input('ch02-on-p1', { keep, spend }))).done;
    expect(keep).toHaveBeenCalledTimes(2);
    expect(spend).toHaveBeenCalledTimes(1);
    // A photo that is refused asks for neither.
    expect(await startUnitCheck(live.deps, live.input('ch02-on-p1', { projectId: 'nope', keep, spend }))).toMatchObject({ ok: false });
    expect(keep).toHaveBeenCalledTimes(2);
    // Refused: nothing is stored.
    const stop = new Error('no room today');
    const refused = setup(plateProvider(REPLY_CH02));
    await expect(startUnitCheck(refused.deps, refused.input('empty-p3', { aimAt: 'pad', keep: async () => { throw stop; } }))).rejects.toBe(stop);
    expect(await refused.store.listUnitChecks(SESSION)).toEqual([]);
  });

  it('the stored picture is the one the model saw', async () => {
    const wait = held();
    const { store, deps, input } = setup(wait.provider);
    const { check, done } = await started(deps, input('ch02-on-p1'));
    const sent = await sharp(wait.asked[0]?.file.data).metadata();
    const stored = await store.getUnitImage(SESSION, check.id, 'photo');
    expect(stored).toBeDefined();
    const meta = await sharp(stored).metadata();
    expect([meta.width, meta.height]).toEqual([check.width, check.height]);
    expect([sent.width, sent.height]).toEqual([check.width, check.height]);
    expect(stored?.equals(wait.asked[0]?.file.data as Buffer)).toBe(true);
    expect(check.hashes.photo).toMatch(/^[0-9a-f]{64}$/);
    expect(check.images).toEqual({ photo: `/api/unit-checks/${check.id}/image/photo` });
    expect(await store.getUnitImage(SESSION, check.id, 'plate')).toBeUndefined();

    wait.answer(REPLY_CH02);
    const finished = await done;
    expect(finished.images.plate).toBe(`/api/unit-checks/${check.id}/image/plate`);
    const crop = await store.getUnitImage(SESSION, check.id, 'plate');
    expect(crop).toBeDefined();
    const cropMeta = await sharp(crop).metadata();
    expect(cropMeta.width).toBeGreaterThan(0);
    expect(cropMeta.height).toBeGreaterThan(0);
    // The photo is still the one the model saw.
    expect((await store.getUnitImage(SESSION, check.id, 'photo'))?.equals(stored as Buffer)).toBe(true);
  });

  it('a plate with no box has no crop', async () => {
    const reply = { ...REPLY_CH02, plate_box: null };
    const { store, deps, input } = setup(plateProvider(reply));
    const { check, done } = await started(deps, input('ch02-on-p1'));
    const finished = await done;
    expect(finished.plate.status).toBe('read');
    expect(finished.images.plate).toBeUndefined();
    expect(await store.getUnitImage(SESSION, check.id, 'plate')).toBeUndefined();
  });

  it('refusals cost nothing', async () => {
    const spend = vi.fn(async () => {});
    const provider = new ScriptedProvider({ look: () => new Error('no look'), read: () => REPLY_CH02 });
    const { store, deps, input } = setup(provider);

    expect(await startUnitCheck(deps, input('ch02-on-p1', { projectId: 'nope', spend }))).toMatchObject({ ok: false, reason: 'no_project' });
    expect(await startUnitCheck(deps, input('ch02-on-p1', { photo: Buffer.from('this is a text file'), spend }))).toMatchObject({ ok: false, reason: 'bad_photo' });
    expect(await startUnitCheck(deps, input('ch02-on-p1', { projectId: DEMO_PROJECT_ID, spend }))).toMatchObject({ ok: false, reason: 'no_floor_sheet_in_project' });
    expect(spend).not.toHaveBeenCalled();
    expect(provider.documents).toHaveLength(0);
    expect(await store.listUnitChecks(SESSION)).toEqual([]);
  });

  it('a project with no records and none sent is refused with the sentence', async () => {
    const { store, deps, input } = setup(plateProvider(REPLY_CH02));
    // A project whose floor sheet is in the photo, but which carries no records of its own.
    off.records = true;
    const result = await startUnitCheck(deps, input('ch02-on-p1')).finally(() => {
      off.records = false;
    });
    expect(result).toEqual({
      ok: false,
      reason: 'no_records',
      message: 'This project has no records. Send the order lines, submittals, deliveries and schedule activities as records.',
    });
    expect(await store.listUnitChecks(SESSION)).toEqual([]);
  });

  it('records sent with the question are the ones used', async () => {
    const { SAMPLE_JOB } = await import('../../shared/place/sample.js');
    const { deps, input } = setup(plateProvider(REPLY_CH02));
    const { check, done } = await started(deps, input('ch02-on-p1', { records: SAMPLE_JOB.records }));
    expect(check.recordsFrom).toBe('inline');
    expect((await done).outcome).toBe('right_model_planned_elsewhere');
    const own = setup(plateProvider(REPLY_CH02));
    expect((await started(own.deps, own.input('ch02-on-p1'))).check.recordsFrom).toBe('sample_job');
  });

  it('the scene is stored with the check', async () => {
    const { store, deps, input } = setup(plateProvider(REPLY_CH02));
    const { check, done } = await started(deps, input('ch02-on-p1'));
    expect(check.scene?.outlines).toHaveLength(6);
    expect(check.scene?.padHull?.length).toBeGreaterThanOrEqual(3);
    const finished = await done;
    const stored = (await store.getUnitCheck(SESSION, check.id)) as UnitCheck;
    expect(stored.scene?.outlines).toHaveLength(6);
    expect(stored.scene?.padHull).toEqual(check.scene?.padHull);

    const none = setup(plateProvider(REPLY_CH02));
    const noSheet = await started(none.deps, none.input('no-sheet'));
    await noSheet.done;
    expect((await none.store.getUnitCheck(SESSION, noSheet.check.id))?.scene).toBeUndefined();
    expect(finished.scene).toEqual(check.scene);
  });
});

describe('the proposals of a unit check', () => {
  /** A clock that moves on a second every time it is read, so the checks of one session have an order. */
  function ticking() {
    let n = 0;
    return () => new Date(Date.UTC(2026, 11, 9, 10, 0, n++));
  }

  it('the answer carries its proposals, every one unapproved', async () => {
    const { deps, input } = setup(plateProvider(REPLY_CH02), { now: ticking() });
    const finished = await (await started(deps, input('ch02-on-p1'))).done;
    expect(finished.proposals.map((p) => p.kind)).toEqual(['delivery_issue', 'drop_off_not_free']);
    expect(finished.proposals.every((p) => p.decision === undefined && p.withdrawn === undefined)).toBe(true);
    expect(finished.withdrew).toEqual([]);
  });

  it('the later photo withdraws the earlier proposal in the store', async () => {
    const store = new MemoryStore();
    const now = ticking();
    const run = async (name: TablePhotoName) => {
      const deps: UnitDeps = { store, provider: plateProvider(REPLY_G01), config, now };
      const input: UnitInput = { session: SESSION, projectId: PLANT_PROJECT_ID, photo: photos[name].jpeg, aim: photos[name].aim };
      return (await started(deps, input)).done;
    };
    const first = await run('g01-on-p1');
    expect(first.proposals.find((p) => p.kind === 'drop_off_not_free')).toMatchObject({ pad: 'P-1', standingUnit: 'G-01', delivery: 'D-013' });

    const second = await run('g01-on-p3');
    expect(second.place).toMatchObject({ status: 'placed', pad: { id: 'P-3' } });
    expect(second.withdrew).toEqual([{ check: first.id, pad: 'P-1', at: second.createdAt }]);
    expect(second.proposals.map((p) => p.kind)).toEqual(['drop_off_confirmed']);

    const stored = await store.getUnitCheck(SESSION, first.id);
    expect(stored?.proposals.find((p) => p.kind === 'drop_off_not_free')?.withdrawn).toEqual({ at: second.createdAt, by: second.id });
    expect(stored?.proposals.find((p) => p.kind === 'delivery_issue')?.withdrawn).toBeUndefined();
    expect((await store.getUnitCheck(SESSION, second.id))?.withdrew).toEqual(second.withdrew);

    // A withdrawn proposal takes no decision.
    expect(await decideProposal({ store, now }, SESSION, first.id, 'drop_off_not_free', 'confirmed')).toBeUndefined();
  });

  it('a second photo of the same unit on the same pad points at the first, and the decision is written on both', async () => {
    const store = new MemoryStore();
    const now = ticking();
    const run = async () => {
      const deps: UnitDeps = { store, provider: plateProvider(REPLY_G01), config, now };
      return (await started(deps, { session: SESSION, projectId: PLANT_PROJECT_ID, photo: photos['g01-on-p1'].jpeg, aim: photos['g01-on-p1'].aim })).done;
    };
    const first = await run();
    const second = await run();
    expect(second.proposals.find((p) => p.kind === 'drop_off_not_free')).toMatchObject({ sameAs: first.id });
    const decided = await decideProposal({ store, now }, SESSION, second.id, 'drop_off_not_free', 'dismissed');
    expect(decided?.proposals.find((p) => p.kind === 'drop_off_not_free')?.decision?.verdict).toBe('dismissed');
    expect((await store.getUnitCheck(SESSION, first.id))?.proposals.find((p) => p.kind === 'drop_off_not_free')?.decision?.verdict).toBe('dismissed');
    // Dismissed, so a third photo raises a new one.
    const third = await run();
    expect(third.proposals.find((p) => p.kind === 'drop_off_not_free')?.sameAs).toBeUndefined();
  });

  it("a decision is recorded with the server's time and can be undone", async () => {
    const store = new MemoryStore();
    const now = ticking();
    const deps: UnitDeps = { store, provider: plateProvider(REPLY_CH02), config, now };
    const finished = await (await started(deps, { session: SESSION, projectId: PLANT_PROJECT_ID, photo: photos['ch02-on-p1'].jpeg, aim: photos['ch02-on-p1'].aim })).done;

    const confirmed = await decideProposal({ store, now }, SESSION, finished.id, 'answer', 'confirmed');
    const issue = confirmed?.proposals.find((p) => p.kind === 'delivery_issue');
    expect(issue?.decision?.verdict).toBe('confirmed');
    expect(new Date(issue?.decision?.at ?? '').getTime()).toBeGreaterThan(new Date(finished.createdAt).getTime());
    // Only that proposal was decided.
    expect(confirmed?.proposals.find((p) => p.kind === 'drop_off_not_free')?.decision).toBeUndefined();
    expect((await store.getUnitCheck(SESSION, finished.id))?.proposals[0]?.decision?.verdict).toBe('confirmed');

    const undone = await decideProposal({ store, now }, SESSION, finished.id, 'answer', 'undo');
    expect(undone?.proposals.find((p) => p.kind === 'delivery_issue')?.decision).toBeUndefined();
    expect((await store.getUnitCheck(SESSION, finished.id))?.proposals[0]?.decision).toBeUndefined();

    const dismissed = await decideProposal({ store, now }, SESSION, finished.id, 'drop_off_not_free', 'dismissed');
    expect(dismissed?.proposals.find((p) => p.kind === 'drop_off_not_free')?.decision?.verdict).toBe('dismissed');
  });

  it('nothing to decide gives nothing', async () => {
    const store = new MemoryStore();
    const deps: UnitDeps = { store, provider: plateProvider(REPLY_DEVICE), config };
    const finished = await (await started(deps, { session: SESSION, projectId: PLANT_PROJECT_ID, photo: photos['ch02-on-p1'].jpeg, aim: photos['ch02-on-p1'].aim })).done;
    expect(finished.proposals).toEqual([]);
    expect(await decideProposal({ store }, SESSION, finished.id, 'answer', 'confirmed')).toBeUndefined();
    expect(await decideProposal({ store }, SESSION, 'nope', 'answer', 'confirmed')).toBeUndefined();
  });
});
