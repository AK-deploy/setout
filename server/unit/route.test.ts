import multipart from '@fastify/multipart';
import Fastify, { type FastifyInstance } from 'fastify';
import { beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { DEMO_PROJECT_ID } from '../../shared/demo.js';
import { PLANT_PROJECT_ID } from '../../shared/place/sample.js';
import { REPLY_CH02, REPLY_G01 } from '../../shared/unit/replies.js';
import type { UnitCheck } from '../../shared/unit/types.js';
import { ModelCallError, type ModelReply, type Provider } from '../ai/provider.js';
import { CheckError } from '../check.js';
import { HourlyLimiter, STORED, indiaDay } from '../limits.js';
import { MemoryStore } from '../store.js';
import { ScriptedProvider, testConfig } from '../testing.js';
import { OUTPUTS } from '../mcp/schemas.js';
import { unitChecks } from './route.js';
import { unitCheckView } from './view.js';
import { type TablePhoto, type TablePhotoName, noModel, plateProvider, tablePhoto } from './testing.js';

process.env.NODE_ENV = 'test';

const SESSION = 'session-aaaaaaaaaaaaaaaa';
const OTHER = 'session-bbbbbbbbbbbbbbbb';

const photos = {} as Record<TablePhotoName, TablePhoto>;
beforeAll(async () => {
  for (const name of ['ch02-on-p1', 'empty-p3', 'g01-on-p1', 'g01-on-p3'] as const) photos[name] = await tablePhoto(name);
}, 120_000);

/** The plugin on a Fastify instance of its own, with the error handling the product's app gives it. */
async function build(provider: Provider, env: Record<string, string> = {}) {
  const config = testConfig(env);
  const store = new MemoryStore();
  const app = Fastify({ logger: false, trustProxy: true });
  await app.register(multipart, { limits: { fileSize: 17 * 1024 * 1024, files: 2, fields: 4, fieldSize: 256 * 1024 } });
  app.setErrorHandler((err: unknown, _req, reply) => {
    if (err instanceof CheckError) return reply.status(err.status).send({ error: err.code, message: err.message });
    if (err instanceof z.ZodError) return reply.status(400).send({ error: 'bad_request', message: err.issues[0]?.message ?? 'The request was not valid.' });
    return reply.status(500).send({ error: 'server_error', message: String(err) });
  });
  await app.register(unitChecks, { config, store, provider, checkLimiter: new HourlyLimiter(config.checksPerIpPerHour) });
  return { app, store, config };
}

interface Upload {
  photo?: Buffer | null;
  meta?: unknown;
  session?: string | null;
  multipart?: boolean;
}

async function post(app: FastifyInstance, name: TablePhotoName, upload: Upload = {}) {
  const session = upload.session === undefined ? SESSION : upload.session;
  const headers: Record<string, string> = {};
  if (session !== null) headers['x-session'] = session;
  if (upload.multipart === false) {
    return app.inject({ method: 'POST', url: '/api/unit-checks', payload: JSON.stringify({ projectId: PLANT_PROJECT_ID }), headers: { ...headers, 'content-type': 'application/json' } });
  }
  const form = new FormData();
  form.set('meta', JSON.stringify(upload.meta ?? { projectId: PLANT_PROJECT_ID, aim: photos[name].aim, wait: true }));
  const photo = upload.photo === undefined ? photos[name].jpeg : upload.photo;
  if (photo) form.set('photo', new Blob([new Uint8Array(photo)], { type: 'image/jpeg' }), 'table.jpg');
  const request = new Request('http://x/', { method: 'POST', body: form });
  return app.inject({ method: 'POST', url: '/api/unit-checks', payload: Buffer.from(await request.arrayBuffer()), headers: { ...headers, 'content-type': request.headers.get('content-type') ?? '' } });
}

const get = (app: FastifyInstance, url: string, session: string | null = SESSION) =>
  app.inject({ method: 'GET', url, headers: session === null ? {} : { 'x-session': session } });

/** A provider whose plate read answers when the test says so. */
function held() {
  let release: (reply: ModelReply | Error) => void = () => {};
  const provider: Provider = {
    mode: 'live',
    model: 'scripted',
    async look() {
      throw new Error('no look expected');
    },
    async text() {
      throw new Error('no text expected');
    },
    read() {
      return new Promise<ModelReply>((resolve, reject) => {
        release = (reply) => (reply instanceof Error ? reject(reply) : resolve(reply));
      });
    },
  };
  return { provider, answer: (raw: unknown) => release({ raw, usage: { calls: 1, inputTokens: 2000, outputTokens: 400 }, model: 'scripted' }) };
}

/** The record by id, read again until the plate part is no longer being read. */
async function finished(app: FastifyInstance, id: string): Promise<UnitCheck> {
  for (let i = 0; i < 200; i++) {
    const record = (await get(app, `/api/unit-checks/${id}`)).json<UnitCheck>();
    if (record.plate.status !== 'reading') return record;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('the plate was never finished');
}

describe('POST /api/unit-checks', () => {
  it('place first, then the whole answer', async () => {
    const wait = held();
    const { app } = await build(wait.provider);
    const first = await post(app, 'ch02-on-p1', { meta: { projectId: PLANT_PROJECT_ID, aim: photos['ch02-on-p1'].aim } });
    expect(first.statusCode).toBe(201);
    const early = first.json<UnitCheck>();
    expect(early.plate.status).toBe('reading');
    expect(early.outcome).toBeNull();
    expect(early.place).toMatchObject({ status: 'placed', pad: { id: 'P-1' } });
    expect((await get(app, `/api/unit-checks/${early.id}`)).json<UnitCheck>().plate.status).toBe('reading');

    wait.answer(REPLY_CH02);
    const done = await finished(app, early.id);
    expect(done.plate.status).toBe('read');
    expect(done.outcome).not.toBeNull();
    expect(done.id).toBe(early.id);

    const listed = (await get(app, '/api/unit-checks')).json<{ checks: UnitCheck[] }>();
    expect(listed.checks.map((c) => c.id)).toEqual([early.id]);

    const waited = await build(plateProvider(REPLY_CH02));
    const whole = await post(waited.app, 'ch02-on-p1');
    expect(whole.statusCode).toBe(201);
    expect(whole.json<UnitCheck>().plate.status).toBe('read');
    expect(whole.json<UnitCheck>().outcome).not.toBeNull();
  });

  it('counts as a check only when the model is asked', async () => {
    const day = indiaDay(new Date());
    const live = await build(plateProvider(REPLY_CH02));
    expect((await post(live.app, 'ch02-on-p1')).statusCode).toBe(201);
    expect(await live.store.used('checks', day)).toBe(1);

    const pad = await post(live.app, 'empty-p3', { meta: { projectId: PLANT_PROJECT_ID, aim: photos['empty-p3'].aim, aimAt: 'pad', wait: true } });
    expect(pad.statusCode).toBe(201);
    expect(pad.json<UnitCheck>().plate.status).toBe('not_asked');
    expect(await live.store.used('checks', day)).toBe(1);
    // Stored without asking the model: it counts against the day's cap for such records, and the check that asked the model did not.
    expect(await live.store.used(STORED, day)).toBe(1);

    const none = await build(noModel);
    const answer = await post(none.app, 'ch02-on-p1');
    expect(answer.statusCode).toBe(201);
    expect(answer.json<UnitCheck>().plate).toMatchObject({ status: 'not_assessed', reason: 'no_model' });
    expect(await none.store.used('checks', day)).toBe(0);
    expect(await none.store.used(STORED, day)).toBe(1);
  });

  it("the day's limit for checks that ask no model", async () => {
    const day = indiaDay(new Date());
    const padMeta = { projectId: PLANT_PROJECT_ID, aim: photos['empty-p3'].aim, aimAt: 'pad', wait: true };
    const { app, store } = await build(plateProvider(REPLY_CH02), { STORED_PER_DAY: '1' });
    expect((await post(app, 'empty-p3', { meta: padMeta })).statusCode).toBe(201);
    const second = await post(app, 'empty-p3', { meta: padMeta });
    expect(second.statusCode).toBe(429);
    expect(second.json()).toEqual({ error: 'daily_cap', message: 'Today’s shared limit for saved checks and projects is used up. It resets at midnight IST.' });
    expect(await store.listUnitChecks(SESSION)).toHaveLength(1);
    expect(await store.used(STORED, day)).toBe(1);
    // A check that asks the model has its own allowance and still goes through.
    expect((await post(app, 'ch02-on-p1')).statusCode).toBe(201);
    expect(await store.used('checks', day)).toBe(1);
    // A photo that is refused takes nothing from either.
    expect((await post(app, 'empty-p3', { meta: { ...padMeta, projectId: DEMO_PROJECT_ID } })).statusCode).toBe(422);
    expect(await store.used(STORED, day)).toBe(1);

    // With no model connected every check is stored without one, so every check counts.
    const none = await build(noModel, { STORED_PER_DAY: '1' });
    expect((await post(none.app, 'ch02-on-p1')).statusCode).toBe(201);
    expect((await post(none.app, 'ch02-on-p1')).json()).toMatchObject({ error: 'daily_cap' });
    expect(await none.store.listUnitChecks(SESSION)).toHaveLength(1);
  });

  it('refuses for free', async () => {
    const { app, store } = await build(plateProvider(REPLY_CH02));
    const day = indiaDay(new Date());
    const meta = (more: object = {}) => ({ projectId: PLANT_PROJECT_ID, aim: photos['ch02-on-p1'].aim, wait: true, ...more });

    expect((await post(app, 'ch02-on-p1', { session: null })).statusCode).toBe(401);
    expect((await post(app, 'ch02-on-p1', { session: null })).json()).toMatchObject({ error: 'no_session' });
    expect((await post(app, 'ch02-on-p1', { multipart: false })).statusCode).toBe(415);

    const bad = await post(app, 'ch02-on-p1', { meta: meta({ records: { purchase_orders: 'x' } }) });
    expect(bad.statusCode).toBe(400);
    expect(bad.json()).toMatchObject({ error: 'bad_records' });
    expect(bad.json<{ problems: unknown[] }>().problems.length).toBeGreaterThan(0);

    const noSheet = await post(app, 'ch02-on-p1', { meta: meta({ projectId: DEMO_PROJECT_ID }) });
    expect(noSheet.statusCode).toBe(422);
    expect(noSheet.json()).toMatchObject({ error: 'no_floor_sheet_in_project' });

    const unknown = await post(app, 'ch02-on-p1', { meta: meta({ projectId: 'nowhere-at-all' }) });
    expect(unknown.statusCode).toBe(404);
    expect(unknown.json()).toMatchObject({ error: 'no_project' });

    expect((await post(app, 'ch02-on-p1', { photo: null })).statusCode).toBe(400);

    expect(await store.used('checks', day)).toBe(0);
    expect(await store.listUnitChecks(SESSION)).toEqual([]);
  });

  it("the day's limit", async () => {
    const { app, store } = await build(plateProvider(REPLY_CH02), { CHECKS_PER_DAY: '1' });
    expect((await post(app, 'ch02-on-p1')).statusCode).toBe(201);
    const second = await post(app, 'ch02-on-p1');
    expect(second.statusCode).toBe(429);
    expect(second.json()).toMatchObject({ error: 'daily_cap', message: 'Today’s shared limit for checks is used up. It resets at midnight IST.' });
    expect(await store.listUnitChecks(SESSION)).toHaveLength(1);
  });

  it('a failed model is an answer', async () => {
    const error = new ModelCallError('budget_reached', 'The spending cap is reached.', { spentUsd: 150, capUsd: 150 });
    const { app } = await build(new ScriptedProvider({ look: () => error, read: () => error }));
    const answer = await post(app, 'ch02-on-p1');
    expect(answer.statusCode).toBe(201);
    const record = answer.json<UnitCheck>();
    expect(record.plate).toMatchObject({ status: 'not_assessed', reason: 'budget_reached', failure: { outcome: 'budget_reached' } });
    expect(record.place.status).toBe('placed');
  });
});

describe('the pictures of a unit check', () => {
  it('are served to the session that made the check', async () => {
    const { app } = await build(plateProvider(REPLY_CH02));
    const record = (await post(app, 'ch02-on-p1')).json<UnitCheck>();

    const photo = await get(app, `/api/unit-checks/${record.id}/image/photo`);
    expect(photo.statusCode).toBe(200);
    expect(photo.headers['content-type']).toBe('image/jpeg');
    expect(photo.headers['cache-control']).toBe('private, max-age=3600');
    expect(photo.rawPayload.length).toBeGreaterThan(1000);

    expect((await get(app, `/api/unit-checks/${record.id}/image/plate`)).statusCode).toBe(200);

    const other = await get(app, `/api/unit-checks/${record.id}/image/photo`, OTHER);
    expect(other.statusCode).toBe(404);
    expect(other.json()).toEqual({ error: 'no_image', message: 'No such picture.' });
    expect((await get(app, `/api/unit-checks/${record.id}/image/design`)).statusCode).toBe(404);
    expect((await get(app, `/api/unit-checks/${record.id}`, OTHER)).json()).toEqual({ error: 'no_check', message: 'No check with this id in this browser’s session.' });
    expect((await get(app, `/api/unit-checks/${record.id}`, OTHER)).statusCode).toBe(404);
    expect((await get(app, '/api/unit-checks', OTHER)).json()).toEqual({ checks: [] });
    expect((await get(app, '/api/unit-checks', null)).statusCode).toBe(401);
  });

  it('have no plate crop for a check with no plate box', async () => {
    const { app } = await build(plateProvider(REPLY_CH02));
    const record = (await post(app, 'empty-p3', { meta: { projectId: PLANT_PROJECT_ID, aim: photos['empty-p3'].aim, aimAt: 'pad', wait: true } })).json<UnitCheck>();
    expect(record.images.plate).toBeUndefined();
    expect((await get(app, `/api/unit-checks/${record.id}/image/photo`)).statusCode).toBe(200);
    expect((await get(app, `/api/unit-checks/${record.id}/image/plate`)).statusCode).toBe(404);
  });
});

describe('what an agent receives, over HTTP', () => {
  it('is the view of the stored record and parses with the schema of the tool', async () => {
    const { app, store, config } = await build(plateProvider(REPLY_CH02));
    const record = (await post(app, 'ch02-on-p1')).json<UnitCheck>();
    const stored = await store.getUnitCheck(SESSION, record.id);
    expect(stored).toBeDefined();

    const answer = await get(app, `/api/unit-checks/${record.id}/tool-result`);
    expect(answer.statusCode).toBe(200);
    const body = answer.json();
    expect(body).toEqual(JSON.parse(JSON.stringify(unitCheckView(stored as UnitCheck, { publicUrl: config.publicUrl }))));
    expect(() => OUTPUTS.check_unit_here.result.parse(body)).not.toThrow();
    expect(body).toMatchObject({ check_id: record.id, outcome: 'right_model_planned_elsewhere', place: { pad: 'P-1', model_calls: 0 }, plate: { status: 'read' } });
  });

  it('says a repeat’s proposal is withdrawn once the check it points at is', async () => {
    const { app, store } = await build(plateProvider(REPLY_G01));
    const first = (await post(app, 'g01-on-p1')).json<UnitCheck>();
    const repeat = (await post(app, 'g01-on-p1')).json<UnitCheck>();
    const dropOff = (body: { handoffs: { proposal: { kind: string } }[] }) => body.handoffs.find((h) => h.proposal.kind === 'drop_off_not_free');
    expect(repeat.proposals.find((p) => p.kind === 'drop_off_not_free')?.sameAs).toBe(first.id);

    const before = (await get(app, `/api/unit-checks/${repeat.id}/tool-result`)).json();
    expect(dropOff(before)?.proposal).toMatchObject({ same_as_check: first.id, withdrawn: false, approved: false, dismissed: false });

    // The check that moves the unit withdraws the first proposal; the repeat's own record is not rewritten.
    await post(app, 'g01-on-p3');
    const after = (await get(app, `/api/unit-checks/${repeat.id}/tool-result`)).json();
    expect(() => OUTPUTS.check_unit_here.result.parse(after)).not.toThrow();
    expect(dropOff(after)?.proposal).toMatchObject({ same_as_check: first.id, withdrawn: true, approved: false, dismissed: false });
    expect((dropOff(after) as { text: string }).text).toMatch(/^Withdrawn /);
    expect((await store.getUnitCheck(SESSION, repeat.id))?.proposals.find((p) => p.kind === 'drop_off_not_free')?.withdrawn).toBeUndefined();
  });

  it('is not there for another session or an unknown check', async () => {
    const { app } = await build(plateProvider(REPLY_CH02));
    const record = (await post(app, 'ch02-on-p1')).json<UnitCheck>();
    for (const [id, session] of [[record.id, OTHER], ['no-such-check', SESSION]] as const) {
      const refused = await get(app, `/api/unit-checks/${id}/tool-result`, session);
      expect(refused.statusCode).toBe(404);
      expect(refused.json()).toEqual({ error: 'no_check', message: 'No check with this id in this browser’s session.' });
    }
    expect((await get(app, `/api/unit-checks/${record.id}/tool-result`, null)).statusCode).toBe(401);
  });
});

describe('a decision on a unit check', () => {
  const decide = (app: FastifyInstance, id: string, body: unknown, session: string = SESSION) =>
    app.inject({ method: 'POST', url: `/api/unit-checks/${id}/decision`, payload: body as object, headers: { 'x-session': session } });
  const undo = (app: FastifyInstance, id: string, query = '', session: string = SESSION) =>
    app.inject({ method: 'DELETE', url: `/api/unit-checks/${id}/decision${query}`, headers: { 'x-session': session } });

  it('is recorded with the server’s time and can be undone', async () => {
    const { app } = await build(plateProvider(REPLY_CH02));
    const record = (await post(app, 'ch02-on-p1')).json<UnitCheck>();
    expect(record.proposals.length).toBeGreaterThan(0);
    expect(record.proposals[0]?.decision).toBeUndefined();

    const confirmed = await decide(app, record.id, { verdict: 'confirmed' });
    expect(confirmed.statusCode).toBe(200);
    const decision = confirmed.json<UnitCheck>().proposals[0]?.decision;
    expect(decision?.verdict).toBe('confirmed');
    expect(Number.isNaN(Date.parse(decision?.at ?? ''))).toBe(false);
    expect((await get(app, `/api/unit-checks/${record.id}`)).json<UnitCheck>().proposals[0]?.decision?.verdict).toBe('confirmed');

    const cleared = await undo(app, record.id);
    expect(cleared.statusCode).toBe(200);
    expect(cleared.json<UnitCheck>().proposals[0]?.decision).toBeUndefined();
    expect((await get(app, `/api/unit-checks/${record.id}`)).json<UnitCheck>().proposals[0]?.decision).toBeUndefined();

    const dismissed = await decide(app, record.id, { verdict: 'dismissed', about: 'drop_off_not_free' });
    expect(dismissed.json<UnitCheck>().proposals.find((p) => p.kind === 'drop_off_not_free')?.decision?.verdict).toBe('dismissed');
    expect((await undo(app, record.id, '?about=drop_off_not_free')).json<UnitCheck>().proposals.find((p) => p.kind === 'drop_off_not_free')?.decision).toBeUndefined();
  });

  it('has nothing to decide, or is not the session’s', async () => {
    const { app } = await build(plateProvider(REPLY_CH02));
    const none = await build(noModel);
    const bare = (await post(none.app, 'ch02-on-p1')).json<UnitCheck>();
    expect(bare.proposals).toEqual([]);
    const refused = await decide(none.app, bare.id, { verdict: 'confirmed' });
    expect(refused.statusCode).toBe(400);
    expect(refused.json()).toEqual({ error: 'nothing_to_decide', message: 'This check has no proposal to decide.' });
    expect((await decide(none.app, bare.id, { verdict: 'confirmed', about: 'drop_off_not_free' })).statusCode).toBe(400);
    expect((await undo(none.app, bare.id)).statusCode).toBe(400);

    const record = (await post(app, 'ch02-on-p1')).json<UnitCheck>();
    expect((await decide(app, record.id, { verdict: 'approved' })).statusCode).toBe(400);
    expect((await decide(app, 'no-such-check', { verdict: 'confirmed' })).statusCode).toBe(404);
    const foreign = await decide(app, record.id, { verdict: 'confirmed' }, OTHER);
    expect(foreign.statusCode).toBe(404);
    expect(foreign.json()).toEqual({ error: 'no_check', message: 'No check with this id in this browser’s session.' });
    expect((await undo(app, record.id, '', OTHER)).statusCode).toBe(404);
    expect((await get(app, `/api/unit-checks/${record.id}`)).json<UnitCheck>().proposals[0]?.decision).toBeUndefined();
  });
});
