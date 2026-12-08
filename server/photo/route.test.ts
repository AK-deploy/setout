import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import type { CheckRun } from '../../shared/api.js';
import { DEMO_DEFECTS, applyDefects, demoProject } from '../../shared/demo.js';
import { jobProject } from '../../shared/place/job.js';
import type { Placed, PlaceAnswer } from '../../shared/place/place.js';
import { SAMPLE_JOB } from '../../shared/place/sample.js';
import type { Anchor } from '../../shared/types.js';
import { type Provider, ProviderBusyError } from '../ai/provider.js';
import { buildApp } from '../app.js';
import { indiaDay } from '../limits.js';
import { lookAt, projectPoint } from '../render/raster.js';
import { sheetAxes, standCamera, syntheticPhoto } from '../render/synthetic.js';
import { MemoryStore } from '../store.js';
import { ScriptedProvider, jpeg, testConfig } from '../testing.js';
import type { PhotoCheckResponse, ProjectRecordsResponse } from './route.js';
import { boxOfUnit, tableCamera, tabletopPhoto } from './tabletop.js';

process.env.NODE_ENV = 'test';

const SESSION = 'session-aaaaaaaaaaaaaaaa';
const OTHER = 'session-bbbbbbbbbbbbbbbb';
const project = demoProject();
const built = applyDefects(project.elements, DEMO_DEFECTS);

/** A site photo from P1's standing position, one with no sheet in it, and one from too far back. */
let good: Buffer;
let noSheet: Buffer;
let tooFar: Buffer;
beforeAll(async () => {
  const p1 = project.anchors[0];
  if (!p1?.stand) throw new Error('no anchor');
  const camera = standCamera(p1, 1600, 1200);
  good = (await syntheticPhoto({ project, built, camera })).jpeg;
  noSheet = (await syntheticPhoto({ project, built, camera, sheets: [] })).jpeg;
  const { out } = sheetAxes(p1);
  const back = lookAt([p1.stand.eye[0] + out[0] * 1.6, p1.stand.eye[1], p1.stand.eye[2] + out[2] * 1.6], p1.stand.target, 1248, 1600, 1200);
  tooFar = (await syntheticPhoto({ project, built, camera: back })).jpeg;
}, 60_000);

const agreeable = () => new ScriptedProvider({ look: (targets) => ({ findings: targets.map((t) => ({ mark: t.mark.n, status: 'as_designed', confidence: 0.9, note: 'Present.' })) }) });

async function build(env: Record<string, string> = {}, provider: Provider = agreeable()) {
  const store = new MemoryStore();
  const app = await buildApp({ config: testConfig(env), store, provider });
  return { app, store, provider };
}

interface Upload {
  photo?: Buffer;
  meta?: unknown;
  session?: string | null;
  /** The form field the picture is sent in. */
  field?: string;
}

async function post(app: FastifyInstance, upload: Upload = {}) {
  const form = new FormData();
  if (upload.meta !== null) form.set('meta', typeof upload.meta === 'string' ? upload.meta : JSON.stringify(upload.meta ?? { projectId: project.id }));
  if (upload.photo !== undefined) form.set(upload.field ?? 'photo', new Blob([new Uint8Array(upload.photo)], { type: 'image/jpeg' }), 'site.jpg');
  const request = new Request('http://x/', { method: 'POST', body: form });
  const headers: Record<string, string> = { 'content-type': request.headers.get('content-type') ?? '' };
  if (upload.session !== null) headers['x-session'] = upload.session ?? SESSION;
  return app.inject({ method: 'POST', url: '/api/photo-checks', payload: Buffer.from(await request.arrayBuffer()), headers });
}

/** A check the browser's way, to see that both routes draw on one allowance. */
async function postBrowserCheck(app: FastifyInstance) {
  const box = [0.3, 0.4, 0.36, 0.9];
  const meta = { projectId: project.id, anchorId: 'P1', source: 'virtual', width: 640, height: 480, marks: [{ n: 1, elementId: 'COL-S0-C2', box, area: 0.03, hull: [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]] }] };
  const form = new FormData();
  const picture = await jpeg();
  form.set('meta', JSON.stringify(meta));
  for (const name of ['photo', 'design']) form.set(name, new Blob([new Uint8Array(picture)], { type: 'image/jpeg' }), `${name}.jpg`);
  const request = new Request('http://x/', { method: 'POST', body: form });
  return app.inject({ method: 'POST', url: '/api/checks', payload: Buffer.from(await request.arrayBuffer()), headers: { 'content-type': request.headers.get('content-type') ?? '', 'x-session': SESSION } });
}

describe('POST /api/photo-checks', () => {
  it('runs a check from one photograph and returns the run with the pose it rests on', async () => {
    const { app, store, provider } = await build();
    const res = await post(app, { photo: good });
    expect(res.statusCode).toBe(201);
    const { run, pose } = res.json() as PhotoCheckResponse;
    expect(run).toMatchObject({ projectId: project.id, anchorId: 'P1', source: 'upload', width: 1600, height: 1200, mode: 'live' });
    expect(run.marks.length).toBeGreaterThan(55);
    expect(run.findings).toHaveLength(run.marks.length);
    expect(pose).toMatchObject({ anchorId: 'P1', focalSource: 'default', cornersRefined: true });
    expect(pose.distanceM).toBeCloseTo(1.643, 2);
    expect(pose.reprojectionErrorPx).toBeLessThan(0.1);
    expect(pose.note).toMatch(/approximate/);
    expect(run.warnings).toContain(pose.note);
    expect((provider as ScriptedProvider).strips).toHaveLength(run.marks.length);
    // One check was counted, as for a check made in the browser.
    expect(await store.used('checks', indiaDay())).toBe(1);
    expect(res.headers['content-security-policy']).toMatch(/default-src 'self'/);
  }, 30_000);

  it('stores the run and its two pictures under the caller’s session only', async () => {
    const { app } = await build();
    const { run } = (await post(app, { photo: good })).json() as PhotoCheckResponse;
    const mine = (await app.inject({ url: '/api/checks', headers: { 'x-session': SESSION } })).json().checks as CheckRun[];
    expect(mine.map((r) => r.id)).toEqual([run.id]);
    expect((await app.inject({ url: `/api/checks/${run.id}`, headers: { 'x-session': SESSION } })).json().anchorId).toBe('P1');
    for (const name of ['photo', 'design']) {
      const image = await app.inject({ url: `/api/checks/${run.id}/image/${name}`, headers: { 'x-session': SESSION } });
      expect(image.statusCode).toBe(200);
      expect(image.headers['content-type']).toBe('image/jpeg');
      const meta = await sharp(image.rawPayload).metadata();
      expect([meta.width, meta.height]).toEqual([1600, 1200]);
    }
    expect((await app.inject({ url: '/api/checks', headers: { 'x-session': OTHER } })).json().checks).toHaveLength(0);
    expect((await app.inject({ url: `/api/checks/${run.id}`, headers: { 'x-session': OTHER } })).statusCode).toBe(404);
    expect((await app.inject({ url: `/api/checks/${run.id}/image/photo`, headers: { 'x-session': OTHER } })).statusCode).toBe(404);
    // A second caller's check lands in their own session, not this one.
    const theirs = (await post(app, { photo: good, session: OTHER })).json() as PhotoCheckResponse;
    expect(((await app.inject({ url: '/api/checks', headers: { 'x-session': OTHER } })).json().checks as CheckRun[]).map((r) => r.id)).toEqual([theirs.run.id]);
    expect((await app.inject({ url: '/api/checks', headers: { 'x-session': SESSION } })).json().checks).toHaveLength(1);
  }, 30_000);

  it('answers a photo it cannot use with the reason and what to do, and spends no quota on it', async () => {
    const { app, store, provider } = await build({ CHECKS_PER_IP_PER_HOUR: '1', CHECKS_PER_DAY: '1' });
    const none = await post(app, { photo: noSheet });
    expect(none.statusCode).toBe(422);
    expect(none.json()).toMatchObject({ error: 'no_code' });
    expect(none.json().message).toMatch(/No QR sheet was found/);
    const far = await post(app, { photo: tooFar });
    expect(far.statusCode).toBe(422);
    expect(far.json()).toMatchObject({ error: 'pose_unreliable', detail: 'too_uncertain' });
    expect(far.json().message).toMatch(/Stand closer to the sheet/);
    const wrong = await post(app, { photo: good, meta: { projectId: project.id, anchorId: 'P3' } });
    expect(wrong.statusCode).toBe(422);
    expect(wrong.json()).toMatchObject({ error: 'other_anchor' });
    // Nothing was counted, nothing was asked of the model, nothing was stored.
    expect(await store.used('checks', indiaDay())).toBe(0);
    expect((await app.inject({ url: '/api/limits' })).json().checksLeftToday).toBe(1);
    expect((provider as ScriptedProvider).looks).toHaveLength(0);
    expect((await app.inject({ url: '/api/checks', headers: { 'x-session': SESSION } })).json().checks).toHaveLength(0);
    // So the one check this network and this day allow is still there to be made.
    expect((await post(app, { photo: good })).statusCode).toBe(201);
    expect(await store.used('checks', indiaDay())).toBe(1);
  }, 30_000);

  it('draws on the same hourly and daily allowance as checks made in the browser', async () => {
    const hourly = await build({ CHECKS_PER_IP_PER_HOUR: '2' });
    expect((await post(hourly.app, { photo: good })).statusCode).toBe(201);
    expect((await postBrowserCheck(hourly.app)).statusCode).toBe(201);
    const third = await post(hourly.app, { photo: good });
    expect(third.statusCode).toBe(429);
    expect(third.json()).toMatchObject({ error: 'too_many' });
    expect(Number(third.headers['retry-after'])).toBeGreaterThan(0);
    expect((await postBrowserCheck(hourly.app)).statusCode).toBe(429);

    const daily = await build({ CHECKS_PER_DAY: '2' });
    expect((await postBrowserCheck(daily.app)).statusCode).toBe(201);
    expect((await post(daily.app, { photo: good })).statusCode).toBe(201);
    const over = await post(daily.app, { photo: good });
    expect(over.statusCode).toBe(429);
    expect(over.json()).toMatchObject({ error: 'daily_cap' });
    expect((await postBrowserCheck(daily.app)).json().error).toBe('daily_cap');
    // A photo that would be refused anyway is still told why, not that the day is used up.
    expect((await post(daily.app, { photo: noSheet })).json().error).toBe('no_code');
  }, 30_000);

  it('limits how many photos one network may have looked at in an hour', async () => {
    const { app } = await build({ CHECKS_PER_IP_PER_HOUR: '1' });
    for (let i = 0; i < 4; i++) expect((await post(app, { photo: noSheet })).statusCode).toBe(422);
    const fifth = await post(app, { photo: noSheet });
    expect(fifth.statusCode).toBe(429);
    expect(fifth.json()).toMatchObject({ error: 'too_many' });
    expect(Number(fifth.headers['retry-after'])).toBeGreaterThan(0);
  }, 30_000);

  it('refuses a bad upload with a 400 and a plain message', async () => {
    const { app, store } = await build();
    const cases: [Upload, number, string, RegExp][] = [
      [{ photo: Buffer.from('this is not a picture') }, 400, 'bad_photo', /not a picture we can read/],
      [{ photo: Buffer.alloc(0) }, 400, 'bad_photo', /empty/],
      [{}, 400, 'bad_request', /needs a picture in the “photo” field/],
      [{ photo: good, field: 'picture' }, 400, 'bad_request', /needs a picture in the “photo” field/],
      [{ photo: good, meta: null }, 400, 'bad_request', /details as JSON in the “meta” field/],
      [{ photo: good, meta: 'not json' }, 400, 'bad_request', /not valid JSON/],
      [{ photo: good, meta: {} }, 400, 'bad_request', /projectId/],
      [{ photo: good, meta: { projectId: project.id, storey: 'top' } }, 400, 'bad_request', /storey/],
      [{ photo: good, meta: { projectId: project.id, horizontalFovDeg: 400 } }, 400, 'bad_request', /horizontalFovDeg/],
      [{ photo: good, meta: { projectId: project.id, scope: 'everything' } }, 400, 'bad_request', /no scope/],
      [{ photo: good, meta: { projectId: 'nope' } }, 404, 'no_project', /No project with this id/],
      [{ photo: good, session: null }, 401, 'no_session', /no session id/],
      [{ photo: good, session: 'short' }, 401, 'no_session', /no session id/],
    ];
    for (const [upload, status, error, message] of cases) {
      const res = await post(app, upload);
      expect(res.statusCode, JSON.stringify({ ...upload, photo: undefined })).toBe(status);
      expect(res.json()).toMatchObject({ error });
      expect(res.json().message).toMatch(message);
    }
    const plain = await app.inject({ method: 'POST', url: '/api/photo-checks', headers: { 'x-session': SESSION }, payload: { projectId: project.id } });
    expect(plain.statusCode).toBe(415);
    expect(plain.json().message).toMatch(/multipart/);
    expect(await store.used('checks', indiaDay())).toBe(0);
  }, 30_000);

  it('takes a phone-sized file, larger than the browser route allows, and refuses one over 16 MB', async () => {
    const { app } = await build();
    // Noise compresses badly: a 4-megapixel picture of it is well over the browser route's 4 MB.
    const noise = Buffer.alloc(2400 * 1800 * 3);
    let s = 1;
    for (let i = 0; i < noise.length; i++) {
      s = (s * 1664525 + 1013904223) >>> 0;
      noise[i] = s >>> 24;
    }
    const large = await sharp(noise, { raw: { width: 2400, height: 1800, channels: 3 } }).jpeg({ quality: 100 }).toBuffer();
    expect(large.length).toBeGreaterThan(5 * 1024 * 1024);
    expect(large.length).toBeLessThan(16 * 1024 * 1024);
    const accepted = await post(app, { photo: large });
    expect(accepted.statusCode).toBe(422);
    expect(accepted.json()).toMatchObject({ error: 'no_code' });

    const res = await post(app, { photo: Buffer.alloc(16 * 1024 * 1024 + 2, 7) });
    expect(res.statusCode).toBe(413);
    expect(res.json()).toMatchObject({ error: 'too_large' });
    expect(res.json().message).toMatch(/16 MB or smaller/);
  }, 30_000);

  it('takes one picture at a time', async () => {
    const { app } = await build();
    const form = new FormData();
    form.set('meta', JSON.stringify({ projectId: project.id }));
    for (const name of ['photo', 'design']) form.set(name, new Blob([new Uint8Array(good)], { type: 'image/jpeg' }), `${name}.jpg`);
    const request = new Request('http://x/', { method: 'POST', body: form });
    const res = await app.inject({ method: 'POST', url: '/api/photo-checks', payload: Buffer.from(await request.arrayBuffer()), headers: { 'content-type': request.headers.get('content-type') ?? '', 'x-session': SESSION } });
    expect(res.statusCode).toBe(400);
    expect(res.json().message).toMatch(/one photo at a time/);
  });

  it('says the model is busy, and keeps nothing, when no look is answered', async () => {
    const { app } = await build({}, new ScriptedProvider({ look: () => new ProviderBusyError('busy') }));
    const res = await post(app, { photo: good });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toMatchObject({ error: 'model_busy' });
    expect((await app.inject({ url: '/api/checks', headers: { 'x-session': SESSION } })).json().checks).toHaveLength(0);
  }, 30_000);

  it('leaves the other API routes as they were', async () => {
    const { app } = await build();
    expect((await app.inject({ url: '/api/nope' })).json().error).toBe('not_found');
    expect((await app.inject({ url: '/api/photo-checks' })).statusCode).toBe(404);
    expect((await app.inject({ url: '/api/health' })).json().ok).toBe(true);
  });

  it('returns the sample job\'s records with the link report', async () => {
    const { app } = await build();
    const res = await app.inject({ url: '/api/projects/plant-sample/records' });
    expect(res.statusCode).toBe(200);
    const body = res.json() as ProjectRecordsResponse;
    expect(body.sample).toBe(true);
    expect(body.source).toBe('examples/plant-building/job.json');
    expect(body.report.orderLines).toBe(6);
    expect(body.report.linkedToDelivery).toBe(6);
    expect(body.report.unitsWithoutSubmittal).toEqual(['AH-02', 'TX-01']);
    const none = await app.inject({ url: '/api/projects/shanti-a/records' });
    expect(none.statusCode).toBe(404);
    expect(none.json().error).toBe('no_records');
    const missing = await app.inject({ url: '/api/projects/nope/records' });
    expect(missing.statusCode).toBe(404);
    expect(missing.json().error).toBe('no_project');
    const project = await app.inject({ url: '/api/projects/plant-sample' });
    expect(project.statusCode).toBe(200);
    expect(project.json().sample).toBe(true);
  });
});

describe('POST /api/place', () => {
  const job = jobProject(SAMPLE_JOB);
  const f3 = job.anchors.find((a) => a.id === 'F3') as Anchor;
  const pad = job.equipment?.pads.find((p) => p.id === 'P-1');
  if (!f3 || !job.equipment || !pad) throw new Error('the sample job has no floor sheet F3 or no pad P-1');
  const camera = tableCamera(job, f3, { target: [f3.position[0] - 2, f3.position[2] - 1], onTableM: 0.6, elevationDeg: 60, azimuthDeg: 0, width: 1600, height: 1200 });
  // The mark is on the top of the unit: the centre of its top face, 2.0 m over the table.
  const at = projectPoint(camera, [pad.x, f3.position[1] + 2.0, pad.z]) as [number, number];
  const aim = [at[0] / camera.width, at[1] / camera.height];
  // The same pad with the mark on the bare floor of it.
  const onFloor = projectPoint(camera, [pad.x, f3.position[1], pad.z]) as [number, number];
  const aimOnPad = [onFloor[0] / camera.width, onFloor[1] / camera.height];
  let table: Buffer;
  let bare: Buffer;
  beforeAll(async () => {
    table = (await tabletopPhoto({ project: job, anchor: f3, camera, boxes: [boxOfUnit(job.equipment as NonNullable<typeof job.equipment>, 'CH-02', 'P-1')] })).jpeg;
    bare = (await tabletopPhoto({ project: job, anchor: f3, camera, noSheet: true })).jpeg;
  }, 120_000);

  async function place(app: FastifyInstance, upload: { photo?: Buffer; meta?: unknown; session?: string | null } = {}) {
    const form = new FormData();
    form.set('meta', JSON.stringify(upload.meta ?? { projectId: 'plant-sample', aim }));
    if (upload.photo !== undefined) form.set('photo', new Blob([new Uint8Array(upload.photo)], { type: 'image/jpeg' }), 'table.jpg');
    const request = new Request('http://x/', { method: 'POST', body: form });
    const headers: Record<string, string> = { 'content-type': request.headers.get('content-type') ?? '' };
    if (upload.session !== null) headers['x-session'] = upload.session ?? SESSION;
    return app.inject({ method: 'POST', url: '/api/place', payload: Buffer.from(await request.arrayBuffer()), headers });
  }

  it('places from one photograph over HTTP, with no model and no check quota', async () => {
    const { app, store, provider } = await build();
    const res = await place(app, { photo: table });
    expect(res.statusCode).toBe(200);
    const answer = res.json() as PlaceAnswer;
    expect(answer).toMatchObject({ projectId: 'plant-sample', sample: true, modelCalls: 0, place: { status: 'placed', level: 3, pad: { id: 'P-1' } }, planned: { unit: { tag: 'CH-01' } } });
    const stated = answer.place as Placed;
    expect(Math.hypot((stated.spot?.x ?? 99) - pad.x, (stated.spot?.z ?? 99) - pad.z)).toBeLessThan(0.05 + (stated.margin?.m ?? 0));
    expect(typeof stated.margin?.m).toBe('number');
    expect(stated.margin?.m).toBeGreaterThan(0);

    // A body that says the mark is on the bare pad is accepted, and the answer says so.
    const onPad = await place(app, { photo: table, meta: { projectId: 'plant-sample', aim: aimOnPad, aimAt: 'pad' } });
    expect(onPad.statusCode).toBe(200);
    expect((onPad.json() as PlaceAnswer).place).toMatchObject({ status: 'placed', aimAt: 'pad', pad: { id: 'P-1' } });
    expect((provider as ScriptedProvider).looks).toHaveLength(0);
    expect((provider as ScriptedProvider).strips).toHaveLength(0);
    expect(await store.used('checks', indiaDay())).toBe(0);
    // Nothing of the call is kept for the session.
    expect((await app.inject({ url: '/api/checks', headers: { 'x-session': SESSION } })).json().checks).toHaveLength(0);

    expect((await place(app, { photo: table, session: null })).statusCode).toBe(401);
    const bad = await place(app, { photo: table, meta: { projectId: 'plant-sample', records: { purchase_orders: 'x' } } });
    expect(bad.statusCode).toBe(400);
    expect(bad.json()).toMatchObject({ error: 'bad_records' });
    expect(bad.json().problems.length).toBeGreaterThan(0);
    expect(bad.json().message).toBe(bad.json().problems[0].message);

    // No sheet in the picture is an answer, not an error status.
    const none = await place(app, { photo: bare });
    expect(none.statusCode).toBe(200);
    expect(none.json()).toMatchObject({ modelCalls: 0, place: { status: 'cannot_place', reason: 'no_sheet_in_view', detail: 'no_code' } });
    expect(await store.used('checks', indiaDay())).toBe(0);
  }, 60_000);

  it('answers a project it cannot place in with the reason', async () => {
    const { app } = await build();
    const none = await place(app, { photo: table, meta: { projectId: 'shanti-a' } });
    expect(none.statusCode).toBe(422);
    expect(none.json()).toMatchObject({ error: 'no_floor_sheet_in_project', message: 'This project has no floor sheet, so nothing can be placed by position.' });
    expect((await place(app, { photo: table, meta: { projectId: 'nope' } })).statusCode).toBe(404);
  });

  it('answers 415 not_multipart to a call with the session header and no body, never 404', async () => {
    const { app } = await build();
    const res = await app.inject({ method: 'POST', url: '/api/place', headers: { 'x-session': SESSION } });
    expect(res.statusCode).toBe(415);
    expect(res.json()).toMatchObject({ error: 'not_multipart' });
  });
});
