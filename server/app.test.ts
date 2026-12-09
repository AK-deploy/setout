import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';
import type { CheckRun, Issue } from '../shared/api.js';
import { DEMO_SPEC } from '../shared/demo.js';
import { ModelCallError, type Provider, ProviderBusyError } from './ai/provider.js';
import { buildApp, trustOneProxy } from './app.js';
import { STORED, indiaDay } from './limits.js';
import { MemoryStore } from './store.js';
import { call, rig } from './mcp/testing.js';
import { ScriptedProvider, jpeg, testConfig } from './testing.js';

process.env.NODE_ENV = 'test';

const SESSION = 'session-aaaaaaaaaaaaaaaa';
const OTHER = 'session-bbbbbbbbbbbbbbbb';

const hull = (box: number[]) => [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]];
const marks = [
  { n: 1, elementId: 'COL-S0-C2', box: [0.3, 0.4, 0.36, 0.9], area: 0.03 },
  { n: 2, elementId: 'GRD-S1-C1-C2', box: [0.1, 0.3, 0.4, 0.36], area: 0.004 },
  { n: 3, elementId: 'WAL-S0-A2-A3', box: [0.5, 0.5, 0.8, 0.9], area: 0.12 },
].map((m) => ({ ...m, hull: hull(m.box) }));
const meta = { projectId: 'shanti-a', anchorId: 'P1', source: 'virtual', marks, width: 640, height: 480 };

async function checkBody(overrides: { meta?: unknown; photo?: Buffer; design?: Buffer; skip?: string } = {}) {
  const form = new FormData();
  const picture = await jpeg();
  form.set('meta', typeof overrides.meta === 'string' ? overrides.meta : JSON.stringify(overrides.meta ?? meta));
  for (const name of ['photo', 'design'] as const) {
    if (overrides.skip === name) continue;
    form.set(name, new Blob([new Uint8Array(overrides[name] ?? picture)], { type: 'image/jpeg' }), `${name}.jpg`);
  }
  const request = new Request('http://x/', { method: 'POST', body: form });
  return { payload: Buffer.from(await request.arrayBuffer()), headers: { 'content-type': request.headers.get('content-type') ?? '' } };
}

async function postCheck(app: FastifyInstance, session = SESSION, overrides: Parameters<typeof checkBody>[0] = {}) {
  const { payload, headers } = await checkBody(overrides);
  return app.inject({ method: 'POST', url: '/api/checks', payload, headers: { ...headers, 'x-session': session } });
}

/** No model is connected: every call fails, so a test that reaches the model shows it. */
const noModel: Provider = {
  mode: 'standin',
  model: 'none',
  look: async () => {
    throw new Error('no model');
  },
  text: async () => {
    throw new Error('no model');
  },
  read: async () => {
    throw new Error('no model');
  },
};

/** First look: 1 missing, 2 missing, 3 fine. Second look: agrees on 1, is unsure about 2. */
function scripted(text: ConstructorParameters<typeof ScriptedProvider>[0]['text'] = () => ({ title: 'Column C2 · ground floor: out of position', location: 'Column C2 · ground floor', description: 'Scripted description.', action: 'Scripted action.' })) {
  return new ScriptedProvider({
    look: (targets, again) => ({
      findings: [
        ...targets.map((t) => {
          const n = t.mark.n;
          if (!again) {
            if (n === 1) return { mark: 1, status: 'missing', confidence: 0.8, note: 'No column inside the outline.' };
            if (n === 2) return { mark: 2, status: 'missing', confidence: 0.9, note: 'No rail.' };
            return { mark: n, status: 'as_designed', confidence: 0.95, note: 'Present.' };
          }
          return n === 1 ? { mark: 1, status: 'missing', confidence: 0.9, note: 'Wide view.' } : { mark: n, status: 'as_designed', confidence: 0.6, note: 'Wide view.' };
        }),
        { mark: 77, status: 'missing', confidence: 1, note: 'Not asked.' },
      ],
    }),
    text,
  });
}

describe('API', () => {
  let app: FastifyInstance;
  let store: MemoryStore;
  let provider: Provider;
  const build = async (p: Provider = scripted(), env: Record<string, string> = {}) => {
    provider = p;
    store = new MemoryStore();
    app = await buildApp({ config: testConfig(env), store, provider });
  };
  beforeEach(() => build());

  it('reports health and sets security headers', async () => {
    const res = await app.inject({ url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ ok: true, mode: 'live', model: 'scripted', store: 'memory', retentionDays: 30, provider: 'none' });
    expect(res.headers['content-security-policy']).toMatch(/default-src 'self'/);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it('says which commit it was started from, and null when it was not told', async () => {
    expect((await app.inject({ url: '/api/health' })).json().commit).toBeNull();
    const commit = '0123456789abcdef0123456789abcdef01234567';
    await build(scripted(), { APP_COMMIT: commit });
    expect((await app.inject({ url: '/api/health' })).json().commit).toBe(commit);
  });

  it('serves the demo project and 404s on others', async () => {
    const res = await app.inject({ url: '/api/projects/shanti-a' });
    expect(res.json().elements.length).toBeGreaterThan(100);
    expect((await app.inject({ url: '/api/projects/nope' })).statusCode).toBe(404);
    expect((await app.inject({ url: '/api/projects/..%2F..%2Fetc' })).statusCode).toBe(404);
  });

  it('runs a check: a close look at every element, a second look at each flag, severity from code', async () => {
    const res = await postCheck(app);
    expect(res.statusCode).toBe(201);
    const run = res.json() as CheckRun;
    expect(run.findings.map((f) => f.status)).toEqual(['missing', 'cannot_judge', 'as_designed']);
    // Mark 1: both looks see it missing. Mark 2: the second look saw nothing wrong, so the looks disagree.
    expect(run.findings[0]).toMatchObject({ secondLook: 'agreed', severity: 'high', box: [0.3, 0.4, 0.36, 0.9] });
    expect(run.findings[0]?.confidence).toBeCloseTo(0.85);
    expect(run.findings[1]).toMatchObject({ secondLook: 'disagreed', severity: 'medium' });
    expect(run.findings[2]).toMatchObject({ secondLook: 'none', severity: 'none' });
    expect(run.warnings.join(' ')).toMatch(/mark 77/);
    const p = provider as ScriptedProvider;
    // One call for the three close looks, then one call for the two second looks.
    expect(p.looks).toEqual([[1, 2, 3], [2, 1]]);
    expect(run.usage).toEqual({ calls: 2, inputTokens: 5000, outputTokens: 500 });
    expect(run.costUsd).toBeCloseTo((5000 * 0.3 + 500 * 2.5) / 1e6, 5);
    expect(run.costInr).toBeGreaterThan(0);
    expect(run.hashes.photo).toMatch(/^[0-9a-f]{64}$/);
    expect(run.images).toEqual({ photo: `/api/checks/${run.id}/image/photo`, design: `/api/checks/${run.id}/image/design` });
  });

  it('sends the model one strip per element: three square views side by side', async () => {
    await postCheck(app);
    const strips = (provider as ScriptedProvider).strips;
    expect(strips).toHaveLength(5);
    for (const strip of strips) {
      const meta = await sharp(strip).metadata();
      expect([meta.format, meta.width, meta.height]).toEqual(['jpeg', 384 * 3 + 16, 384]);
    }
    // The outline is drawn on the middle and right views only: the left view is the bare site.
    const { data, info } = await sharp(strips[0] as Buffer).raw().toBuffer({ resolveWithObject: true });
    const pink = (x0: number, x1: number) => {
      let n = 0;
      for (let y = 0; y < info.height; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * info.width + x) * info.channels;
          if ((data[i] ?? 0) > 180 && (data[i + 1] ?? 255) < 90 && (data[i + 2] ?? 0) > 90) n++;
        }
      }
      return n;
    };
    expect(pink(0, 384)).toBe(0);
    expect(pink(392, 776)).toBeGreaterThan(100);
    expect(pink(784, 1168)).toBeGreaterThan(100);
  });

  it('judges a wide view in several calls and keeps what it got when one fails', async () => {
    const elements = (await app.inject({ url: '/api/projects/shanti-a' })).json().elements as { id: string }[];
    const many = elements.slice(0, 20).map((e, i) => ({ n: i + 1, elementId: e.id, box: [0.1, 0.1, 0.2, 0.3], area: 0.02, hull: hull([0.1, 0.1, 0.2, 0.3]) }));
    // The calls run side by side, so their order is not fixed: the call that fails is named by what it holds
    // (mark 9 is in the second group of eight), not by when it arrives.
    await build(
      new ScriptedProvider({
        look: (targets) => (targets.some((t) => t.mark.n === 9) ? new ProviderBusyError('upstream 503') : { findings: targets.map((t) => ({ mark: t.mark.n, status: 'as_designed', confidence: 0.9, note: '' })) }),
      }),
    );
    const res = await postCheck(app, SESSION, { meta: { ...meta, marks: many } });
    expect(res.statusCode).toBe(201);
    const run = res.json() as CheckRun;
    expect((provider as ScriptedProvider).looks.map((l) => l.length).sort((a, b) => b - a)).toEqual([8, 8, 4]);
    expect(run.findings.filter((f) => f.status === 'as_designed')).toHaveLength(12);
    expect(run.findings.filter((f) => f.status === 'not_assessed')).toHaveLength(8);
    expect(run.warnings.join(' ')).toMatch(/did not answer 1 of 3 calls/);
    expect(run.modelFailures).toEqual([expect.objectContaining({ outcome: 'busy', calls: 1 })]);
  });

  it('fails the check, and says the model is busy, when no call is answered', async () => {
    await build(new ScriptedProvider({ look: () => new ProviderBusyError('busy') }));
    const res = await postCheck(app);
    expect(res.statusCode).toBe(503);
    expect(res.json()).toMatchObject({ error: 'model_busy', retryAfterSeconds: 60 });
    expect((await app.inject({ url: '/api/checks', headers: { 'x-session': SESSION } })).json().checks).toHaveLength(0);
  });

  it.each([
    ['refused', 'The model declined to answer.', 422, 'model_refused'],
    ['billing', 'The AI model’s account has a billing problem.', 503, 'model_billing'],
  ] as const)('answers a %s model failure with its code, its outcome and its sentence, and stores nothing', async (outcome, message, status, error) => {
    const { ModelCallError } = await import('./ai/provider.js');
    await build(new ScriptedProvider({ look: () => new ModelCallError(outcome, message) }));
    const res = await postCheck(app);
    expect(res.statusCode).toBe(status);
    expect(res.json()).toEqual({ error, message, outcome });
    expect((await app.inject({ url: '/api/checks', headers: { 'x-session': SESSION } })).json().checks).toHaveLength(0);
  });

  it.each([
    ['budget_reached', 'The spending limit for the AI model is reached.'],
    ['timeout', 'The model did not answer in time.'],
  ] as const)('keeps a check whose every call ends %s, with each element not assessed and the reason', async (outcome, message) => {
    const { ModelCallError } = await import('./ai/provider.js');
    await build(new ScriptedProvider({ look: () => new ModelCallError(outcome, message) }));
    const res = await postCheck(app);
    expect(res.statusCode).toBe(201);
    const run = res.json() as CheckRun;
    expect(run.findings).toHaveLength(3);
    expect(run.findings.every((f) => f.status === 'not_assessed')).toBe(true);
    expect(run.modelFailures).toEqual([expect.objectContaining({ outcome, message, calls: 1, elements: 3 })]);
    expect(run.firstLooks).toEqual({ calls: 1, failed: 1 });
    expect((await app.inject({ url: '/api/checks', headers: { 'x-session': SESSION } })).json().checks).toHaveLength(1);
  });

  it('serves the unit-check routes', async () => {
    const listed = await app.inject({ url: '/api/unit-checks', headers: { 'x-session': SESSION } });
    expect(listed.statusCode).toBe(200);
    expect(listed.json()).toEqual({ checks: [] });
    const bare = await app.inject({ url: '/api/unit-checks' });
    expect(bare.statusCode).toBe(401);
    expect(bare.json().error).toBe('no_session');
  });

  it('keeps each session’s checks to itself', async () => {
    const run = (await postCheck(app)).json() as CheckRun;
    const mine = await app.inject({ url: '/api/checks', headers: { 'x-session': SESSION } });
    expect(mine.json().checks).toHaveLength(1);
    const theirs = await app.inject({ url: '/api/checks', headers: { 'x-session': OTHER } });
    expect(theirs.json().checks).toHaveLength(0);
    expect((await app.inject({ url: `/api/checks/${run.id}`, headers: { 'x-session': OTHER } })).statusCode).toBe(404);
    expect((await app.inject({ url: `/api/checks/${run.id}/image/photo`, headers: { 'x-session': OTHER } })).statusCode).toBe(404);
    const image = await app.inject({ url: `/api/checks/${run.id}/image/photo`, headers: { 'x-session': SESSION } });
    expect((await app.inject({ url: `/api/checks/${run.id}/image/design`, headers: { 'x-session': SESSION } })).statusCode).toBe(200);
    expect((await app.inject({ url: `/api/checks/${run.id}/image/outline`, headers: { 'x-session': SESSION } })).statusCode).toBe(404);
    expect(image.headers['content-type']).toBe('image/jpeg');
    expect((await app.inject({ url: '/api/checks' })).statusCode).toBe(401);
  });

  it('refuses bad requests before spending any quota', async () => {
    const cases: [Parameters<typeof checkBody>[0], number, RegExp][] = [
      [{ meta: 'not json' }, 400, /JSON/],
      [{ meta: { ...meta, marks: [] } }, 400, /marks/],
      [{ meta: { ...meta, projectId: 'nope' } }, 404, /No project/],
      [{ meta: { ...meta, anchorId: 'P9' } }, 400, /QR sheet/],
      [{ skip: 'design' }, 400, /two pictures/],
      [{ meta: { ...meta, marks: [{ ...marks[0], hull: [[0, 0]] }] } }, 400, /hull/],
      [{ photo: Buffer.from('this is not a picture') }, 400, /not a picture/],
      [{ design: await jpeg(320, 240) }, 400, /same size/],
      [{ meta: { ...meta, marks: [{ ...marks[0], elementId: 'COL-S9-Z9' }] } }, 400, /not in this project/],
      [{ meta: { ...meta, marks: [marks[0], { ...marks[1], n: 1 }] } }, 400, /once/],
    ];
    for (const [overrides, status, message] of cases) {
      const res = await postCheck(app, SESSION, overrides);
      expect(res.statusCode, JSON.stringify(overrides).slice(0, 60)).toBe(status);
      expect(res.json().message).toMatch(message);
    }
    expect(await store.used('checks', new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10))).toBe(0);
  });

  it('enforces the hourly limit per network and the daily cap', async () => {
    await build(scripted(), { CHECKS_PER_IP_PER_HOUR: '2' });
    expect((await postCheck(app)).statusCode).toBe(201);
    expect((await postCheck(app)).statusCode).toBe(201);
    const third = await postCheck(app);
    expect(third.statusCode).toBe(429);
    expect(third.json().error).toBe('too_many');
    expect(Number(third.headers['retry-after'])).toBeGreaterThan(0);

    await build(scripted(), { CHECKS_PER_DAY: '1' });
    expect((await postCheck(app)).statusCode).toBe(201);
    expect((await postCheck(app)).json().error).toBe('daily_cap');
    expect((await app.inject({ url: '/api/limits' })).json().checksLeftToday).toBe(0);
  });

  it('counts a caller by the address the front end added, not by one the caller wrote', async () => {
    await build(scripted(), { CHECKS_PER_IP_PER_HOUR: '1' });
    // As on Cloud Run: the connection comes from the front end, which appends the caller's real address to whatever the caller sent.
    const from = async (forwarded: string | undefined, remoteAddress = '169.254.1.1') => {
      const { payload, headers } = await checkBody();
      return app.inject({ method: 'POST', url: '/api/checks', payload, remoteAddress, headers: { ...headers, 'x-session': SESSION, ...(forwarded ? { 'x-forwarded-for': forwarded } : {}) } });
    };
    expect((await from('203.0.113.9')).statusCode).toBe(201);
    // The same caller, with a made-up address written in front: still the same caller.
    const spoofed = await from('6.6.6.6, 203.0.113.9');
    expect(spoofed.statusCode).toBe(429);
    expect(spoofed.json().error).toBe('too_many');
    expect((await from('1.2.3.4, 5.6.7.8, 203.0.113.9')).statusCode).toBe(429);
    // Another caller behind the same front end has an allowance of its own.
    expect((await from('203.0.113.9, 198.51.100.7')).statusCode).toBe(201);
    // With no proxy in front there is no header: the address is the connection's own.
    expect((await from(undefined, '192.0.2.44')).statusCode).toBe(201);
    expect((await from(undefined, '192.0.2.44')).statusCode).toBe(429);
  });

  it('believes one hop only: the last forwarded entry, or the connection when there is none', () => {
    expect(trustOneProxy('169.254.1.1', 0)).toBe(true);
    expect(trustOneProxy('203.0.113.9', 1)).toBe(false);
    expect(trustOneProxy('6.6.6.6', 2)).toBe(false);
  });

  it('records a person’s decision with the server’s time', async () => {
    const run = (await postCheck(app)).json() as CheckRun;
    const res = await app.inject({ method: 'POST', url: `/api/checks/${run.id}/findings/1/decision`, headers: { 'x-session': SESSION }, payload: { verdict: 'confirmed', note: 'Measured on site.' } });
    expect(res.statusCode).toBe(200);
    const decided = (res.json() as CheckRun).findings[0]?.decision;
    expect(decided).toMatchObject({ verdict: 'confirmed', note: 'Measured on site.' });
    expect(Date.parse(decided?.at ?? '')).toBeGreaterThan(Date.now() - 5000);
    expect((await app.inject({ method: 'POST', url: `/api/checks/${run.id}/findings/1/decision`, headers: { 'x-session': OTHER }, payload: { verdict: 'dismissed' } })).statusCode).toBe(404);
    expect((await app.inject({ method: 'POST', url: `/api/checks/${run.id}/findings/1/decision`, headers: { 'x-session': SESSION }, payload: { verdict: 'maybe' } })).statusCode).toBe(400);
  });

  it('stores a decision only on a finding that takes one', async () => {
    const run = (await postCheck(app)).json() as CheckRun;
    const h = { 'x-session': SESSION };
    const decide = (n: number, verdict: string) => app.inject({ method: 'POST', url: `/api/checks/${run.id}/findings/${n}/decision`, headers: h, payload: { verdict } });
    const pass = run.findings.find((f) => f.status === 'as_designed');
    expect(pass).toBeDefined();
    for (const verdict of ['dismissed', 'confirmed']) {
      const res = await decide(pass!.n, verdict);
      expect(res.statusCode).toBe(400);
      expect(res.json().error).toBe('nothing_to_decide');
      expect(res.json().message).toBe('This element takes no decision.');
    }
    const cannot = run.findings.find((f) => f.status === 'cannot_judge');
    expect(cannot).toBeDefined();
    const refused = await decide(cannot!.n, 'dismissed');
    expect(refused.statusCode).toBe(400);
    expect(refused.json().error).toBe('nothing_to_decide');
    expect(refused.json().message).toBe('A finding that cannot be judged can be confirmed on site. It cannot be marked a false alarm.');
    const stored = (await app.inject({ url: `/api/checks/${run.id}`, headers: h })).json() as CheckRun;
    expect(stored.findings.find((f) => f.n === pass!.n)?.decision).toBeUndefined();
    expect(stored.findings.find((f) => f.n === cannot!.n)?.decision).toBeUndefined();
    expect((await decide(cannot!.n, 'confirmed')).statusCode).toBe(200);
    const missing = run.findings.find((f) => f.status === 'missing');
    expect(missing).toBeDefined();
    expect((await decide(missing!.n, 'confirmed')).statusCode).toBe(200);
    expect((await decide(missing!.n, 'dismissed')).statusCode).toBe(200);
  });

  it('takes no decision on an element that was not assessed', async () => {
    const { ModelCallError } = await import('./ai/provider.js');
    await build(new ScriptedProvider({ look: () => new ModelCallError('timeout', 'The model did not answer in time.') }));
    const run = (await postCheck(app)).json() as CheckRun;
    expect(run.findings.every((f) => f.status === 'not_assessed')).toBe(true);
    for (const verdict of ['dismissed', 'confirmed']) {
      const res = await app.inject({ method: 'POST', url: `/api/checks/${run.id}/findings/1/decision`, headers: { 'x-session': SESSION }, payload: { verdict } });
      expect(res.statusCode).toBe(400);
      expect(res.json().error).toBe('nothing_to_decide');
    }
    const stored = (await app.inject({ url: `/api/checks/${run.id}`, headers: { 'x-session': SESSION } })).json() as CheckRun;
    expect(stored.findings[0]?.decision).toBeUndefined();
  });

  it('gives no issue draft for a false alarm until the decision is cleared', async () => {
    const run = (await postCheck(app)).json() as CheckRun;
    const h = { 'x-session': SESSION };
    const url = `/api/checks/${run.id}/findings/1/decision`;
    const draft = () => app.inject({ method: 'POST', url: '/api/issues/draft', headers: h, payload: { runId: run.id, n: 1, language: 'en' } });
    expect((await app.inject({ method: 'POST', url, headers: h, payload: { verdict: 'dismissed' } })).statusCode).toBe(200);
    const refused = await draft();
    expect(refused.statusCode).toBe(400);
    expect(refused.json().error).toBe('nothing_to_report');
    expect(refused.json().message).toBe('This finding was marked a false alarm, so there is no issue to draft.');
    expect((await app.inject({ method: 'DELETE', url, headers: h })).statusCode).toBe(200);
    expect((await draft()).statusCode).toBe(200);
  });

  it('clears a person’s decision, and a new one can be recorded after', async () => {
    const run = (await postCheck(app)).json() as CheckRun;
    const url = `/api/checks/${run.id}/findings/1/decision`;
    const h = { 'x-session': SESSION };
    await app.inject({ method: 'POST', url, headers: h, payload: { verdict: 'confirmed' } });
    const cleared = await app.inject({ method: 'DELETE', url, headers: h });
    expect(cleared.statusCode).toBe(200);
    expect((cleared.json() as CheckRun).findings[0]?.decision).toBeUndefined();
    expect(((await app.inject({ url: `/api/checks/${run.id}`, headers: h })).json() as CheckRun).findings[0]?.decision).toBeUndefined();
    const again = await app.inject({ method: 'DELETE', url, headers: h });
    expect(again.statusCode).toBe(200);
    expect((again.json() as CheckRun).findings[0]?.decision).toBeUndefined();
    expect((await app.inject({ method: 'DELETE', url, headers: { 'x-session': OTHER } })).json().error).toBe('no_check');
    expect((await app.inject({ method: 'DELETE', url, headers: { 'x-session': OTHER } })).statusCode).toBe(404);
    expect((await app.inject({ method: 'DELETE', url: `/api/checks/${run.id}/findings/abc/decision`, headers: h })).statusCode).toBe(400);
    expect((await app.inject({ method: 'DELETE', url: '/api/checks/nope/findings/1/decision', headers: h })).statusCode).toBe(404);
    expect((await app.inject({ method: 'DELETE', url })).statusCode).toBe(401);
    const next = await app.inject({ method: 'POST', url, headers: h, payload: { verdict: 'dismissed' } });
    expect((next.json() as CheckRun).findings[0]?.decision).toMatchObject({ verdict: 'dismissed' });
  });

  it('drafts, saves and lists an issue', async () => {
    const run = (await postCheck(app)).json() as CheckRun;
    const draft = await app.inject({ method: 'POST', url: '/api/issues/draft', headers: { 'x-session': SESSION }, payload: { runId: run.id, n: 1, language: 'hi' } });
    expect(draft.statusCode).toBe(200);
    expect(draft.json().draft.title).toBe('कॉलम C2, भूतल: नहीं बना');
    const none = await app.inject({ method: 'POST', url: '/api/issues/draft', headers: { 'x-session': SESSION }, payload: { runId: run.id, n: 3 } });
    expect(none.json().error).toBe('nothing_to_report');
    expect(none.json().message).toBe('No difference was seen on this element, so there is no issue to draft.');
    const saved = await app.inject({ method: 'POST', url: '/api/issues', headers: { 'x-session': SESSION }, payload: { runId: run.id, n: 1, language: 'hi', ...draft.json().draft, assignee: 'Ramesh' } });
    expect(saved.statusCode).toBe(201);
    expect(saved.json() as Issue).toMatchObject({ elementId: 'COL-S0-C2', severity: 'high', assignee: 'Ramesh' });
    expect((await app.inject({ url: '/api/issues', headers: { 'x-session': SESSION } })).json().issues).toHaveLength(1);
    expect((await app.inject({ url: '/api/issues', headers: { 'x-session': OTHER } })).json().issues).toHaveLength(0);
  });

  it('writes the day’s report from that day’s checks only', async () => {
    await postCheck(app);
    const day = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
    const res = await app.inject({ method: 'POST', url: '/api/report', headers: { 'x-session': SESSION }, payload: { projectId: 'shanti-a', day, tzOffsetMinutes: -330 } });
    expect(res.statusCode).toBe(200);
    expect(res.json().facts).toMatchObject({ checks: 1, elements: 3, matched: 1, unsure: 1, needPerson: 2, notAssessed: 0, noDifference: 1, virtualChecks: 1 });
    expect(res.json().report.deviations.join(' ')).toMatch(/Column C2/);
    const empty = await app.inject({ method: 'POST', url: '/api/report', headers: { 'x-session': SESSION }, payload: { projectId: 'shanti-a', day: '2020-01-01' } });
    expect(empty.json().report.headline).toMatch(/0 elements checked/);
  });

  it('says why a model did not write, on the issue draft and on the day report', async () => {
    await build(scripted(() => new ModelCallError('busy', 'The model is busy.')));
    const run = (await postCheck(app)).json() as CheckRun;
    const draft = await app.inject({ method: 'POST', url: '/api/issues/draft', headers: { 'x-session': SESSION }, payload: { runId: run.id, n: 1, language: 'en' } });
    expect(draft.statusCode).toBe(200);
    expect(draft.json().by).toBe('template');
    expect(draft.json().failure.outcome).toBe('busy');
    const day = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
    const report = await app.inject({ method: 'POST', url: '/api/report', headers: { 'x-session': SESSION }, payload: { projectId: 'shanti-a', day, tzOffsetMinutes: -330 } });
    expect(report.statusCode).toBe(200);
    expect(report.json().by).toBe('template');
    expect(report.json().failure.outcome).toBe('busy');
    expect(report.json().facts.virtualChecks).toBe(1);
  });

  it('answers questions only from the element’s own fields', async () => {
    const ask = (p: Provider) => build(p).then(() => app.inject({ method: 'POST', url: '/api/ask', headers: { 'x-session': SESSION }, payload: { projectId: 'shanti-a', elementId: 'COL-S0-C2', question: 'What concrete grade?' } }));
    const grounded = await ask(new ScriptedProvider({ look: () => ({}), text: () => ({ answer: 'M25.', cited: ['Concrete', 'Invented field'], unknown: false }) }));
    expect(grounded.json()).toMatchObject({ answer: 'M25.', cited: ['Concrete'], unknown: false });
    const ungrounded = await ask(new ScriptedProvider({ look: () => ({}), text: () => ({ answer: 'Probably M40.', cited: ['Made up'], unknown: false }) }));
    expect(ungrounded.statusCode).toBe(500);
    expect(ungrounded.json().error).toBe('model_invalid');
    expect(JSON.stringify(ungrounded.json())).not.toMatch(/M40/);
    const missing = await app.inject({ method: 'POST', url: '/api/ask', headers: { 'x-session': SESSION }, payload: { projectId: 'shanti-a', elementId: 'nope', question: 'What?' } });
    expect(missing.statusCode).toBe(404);
  });

  it('reads a drawing: the model reports, code decides, nothing is saved', async () => {
    const v = (value: unknown, read_as: string) => ({ value, read_as, confidence: 0.9 });
    const answer = {
      title: 'Block A',
      units: 'mm',
      bays_along_numbers: [v(3600, '3600'), v(4200, '4200'), v(3600, '3600')],
      bays_along_letters: [v(4000, '4000'), v(5500, '4500')],
      overall_along_numbers: v(11400, '11400'),
      overall_along_letters: v(8500, '8500'),
      concrete_grade: v('M40', 'M25'),
      could_not_read: ['slab thickness'],
    };
    const p = new ScriptedProvider({ look: () => ({}), read: () => answer });
    await build(p);
    const post = async (file: Buffer, name = 'drawing', type = 'image/png') => {
      const form = new FormData();
      form.set(name, new Blob([new Uint8Array(file)], { type }), 'sheet');
      const request = new Request('http://x/', { method: 'POST', body: form });
      return app.inject({ method: 'POST', url: '/api/drawings/read', payload: Buffer.from(await request.arrayBuffer()), headers: { 'content-type': request.headers.get('content-type') ?? '', 'x-session': SESSION } });
    };
    const res = await post(await sharp({ create: { width: 800, height: 600, channels: 3, background: '#ffffff' } }).png().toBuffer());
    expect(res.statusCode).toBe(200);
    const { reading } = res.json();
    const field = (key: string) => reading.fields.find((f: { key: string }) => f.key === key);
    expect(field('baysX')).toMatchObject({ value: '3600, 4200, 3600', trust: 'checked' });
    // The model said 5500 where the sheet says 4500: the sheet's text is used, and flagged.
    expect(field('baysZ')).toMatchObject({ value: '4000, 4500', trust: 'unsure' });
    expect(field('concreteGrade')).toMatchObject({ value: 'M25', trust: 'unsure' });
    expect(reading.missing).toContain('slab');
    expect(reading.needsReview).toBe(true);
    // The picture was re-encoded before it left the server.
    expect(p.documents[0]?.file.mimeType).toBe('image/jpeg');
    const pdf = await post(Buffer.from('%PDF-1.7 pretend'), 'drawing', 'application/pdf');
    expect(pdf.statusCode).toBe(200);
    expect(p.documents[1]?.file.mimeType).toBe('application/pdf');
    expect((await post(Buffer.from('not a drawing'))).statusCode).toBe(400);
    expect((await post(Buffer.from('%PDF-1.7'), 'other')).json().message).toMatch(/Attach the drawing/);
    await build(noModel);
    const none = await post(Buffer.from('%PDF-1.7 pretend'));
    expect(none.statusCode).toBe(503);
    expect(none.json().error).toBe('no_model');
    expect(none.json().message).toBe('No AI model is connected: type the values in.');
  });

  it('creates a project from a grid and places its sheets on columns', async () => {
    const payload = { name: 'Test block', place: 'Indore', spec: DEMO_SPEC, anchors: [{ node: 'B2', face: 'south', height: 1.2 }] };
    const res = await app.inject({ method: 'POST', url: '/api/projects', headers: { 'x-session': SESSION }, payload });
    expect(res.statusCode).toBe(201);
    const project = res.json();
    expect(project.id).toMatch(/^[a-z0-9]{8}$/);
    expect(project.anchors.map((a: { id: string }) => a.id)).toEqual(['P1', 'D1']);
    expect(project.anchors[0].position).toEqual([3.6, 1.65, 4 + 0.225 + 0.003]);
    const again = await app.inject({ url: `/api/projects/${project.id}` });
    expect(again.json().elements).toHaveLength(project.elements.length);
    const bad = await app.inject({ method: 'POST', url: '/api/projects', headers: { 'x-session': SESSION }, payload: { ...payload, anchors: [{ node: 'Z9', face: 'south', height: 1.2 }] } });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().message).toMatch(/no column Z9/);
    const impossible = await app.inject({ method: 'POST', url: '/api/projects', headers: { 'x-session': SESSION }, payload: { ...payload, spec: { ...DEMO_SPEC, baysX: [50] } } });
    expect(impossible.json().message).toMatch(/Bay width/);
  });

  it('counts each new project against the day’s shared cap for records stored without a model, and refuses for free first', async () => {
    await build(scripted(), { STORED_PER_DAY: '2' });
    const day = indiaDay(new Date());
    const payload = { name: 'Test block', place: 'Indore', spec: DEMO_SPEC, anchors: [{ node: 'B2', face: 'south', height: 1.2 }] };
    const make = (body: unknown = payload) => app.inject({ method: 'POST', url: '/api/projects', headers: { 'x-session': SESSION }, payload: body as object });
    // A project that cannot be built is refused before anything is counted.
    expect((await make({ ...payload, anchors: [{ node: 'Z9', face: 'south', height: 1.2 }] })).statusCode).toBe(400);
    expect(await store.used(STORED, day)).toBe(0);
    expect((await make()).statusCode).toBe(201);
    expect((await make()).statusCode).toBe(201);
    expect(await store.used(STORED, day)).toBe(2);
    const third = await make();
    expect(third.statusCode).toBe(429);
    expect(third.json()).toEqual({ error: 'daily_cap', message: 'Today’s shared limit for saved checks and projects is used up. It resets at midnight IST.' });
    expect(await store.listProjects()).toHaveLength(2);
    // The day's checks are another allowance: a check is still made.
    expect((await postCheck(app)).statusCode).toBe(201);
    expect((await app.inject({ url: '/api/limits' })).json().checksLeftToday).toBe(299);
  });

  it('limits how many issues one network may save in an hour, after refusing for free', async () => {
    await build(scripted(), { CHECKS_PER_IP_PER_HOUR: '1' });
    const run = (await postCheck(app)).json() as CheckRun;
    const fields = { language: 'en', title: 't', location: 'l', description: 'd', action: 'a' };
    const save = (body: object) => app.inject({ method: 'POST', url: '/api/issues', headers: { 'x-session': SESSION }, payload: body });
    // No such check: refused, and not counted.
    for (let i = 0; i < 6; i++) expect((await save({ runId: 'nosuchcheck', n: 1, ...fields })).statusCode).toBe(404);
    // Four an hour with one check an hour allowed.
    for (let i = 0; i < 4; i++) expect((await save({ runId: run.id, n: 1, ...fields })).statusCode).toBe(201);
    const fifth = await save({ runId: run.id, n: 1, ...fields });
    expect(fifth.statusCode).toBe(429);
    expect(fifth.json()).toMatchObject({ error: 'too_many', message: 'Too many issues saved from this network in the last hour.' });
    expect(Number(fifth.headers['retry-after'])).toBeGreaterThan(0);
    expect((await app.inject({ url: '/api/issues', headers: { 'x-session': SESSION } })).json().issues).toHaveLength(4);
  });

  it('erases a session’s data on request', async () => {
    await postCheck(app);
    const res = await app.inject({ method: 'DELETE', url: '/api/session', headers: { 'x-session': SESSION } });
    expect(res.json()).toEqual({ erased: 1, checks: 1, issues: 0 });
    expect((await app.inject({ url: '/api/checks', headers: { 'x-session': SESSION } })).json().checks).toHaveLength(0);
  });

  it('says how many checks and issues an erase removed', async () => {
    const run = (await postCheck(app)).json() as CheckRun;
    await postCheck(app);
    const draft = await app.inject({ method: 'POST', url: '/api/issues/draft', headers: { 'x-session': SESSION }, payload: { runId: run.id, n: 1, language: 'en' } });
    await app.inject({ method: 'POST', url: '/api/issues', headers: { 'x-session': SESSION }, payload: { runId: run.id, n: 1, language: 'en', ...draft.json().draft } });
    const res = await app.inject({ method: 'DELETE', url: '/api/session', headers: { 'x-session': SESSION } });
    expect(res.json()).toEqual({ erased: 3, checks: 2, issues: 1 });
  });

  it('with no model connected a check keeps its two pictures and holds no findings', async () => {
    await build(noModel);
    const res = await postCheck(app);
    expect(res.statusCode).toBe(201);
    const run = res.json() as CheckRun;
    expect(run).toMatchObject({ mode: 'standin', findings: [], usage: { calls: 0, inputTokens: 0, outputTokens: 0 }, costUsd: 0 });
    for (const name of ['photo', 'design']) expect((await app.inject({ url: `/api/checks/${run.id}/image/${name}`, headers: { 'x-session': SESSION } })).statusCode).toBe(200);
    // The stored check keeps the stored word; the health report says it plainly.
    expect((await app.inject({ url: '/api/health' })).json()).toMatchObject({ mode: 'no_model', model: 'none', provider: 'none' });
  });

  /** A copy of a live check, saved as an earlier build stored a check made with no model: placeholder findings, mode 'standin'. */
  async function saveStandInCopy(run: CheckRun, id = 'standin000000001'): Promise<CheckRun> {
    const photo = await store.getImage(SESSION, run.id, 'photo');
    const design = await store.getImage(SESSION, run.id, 'design');
    const copy: CheckRun = { ...run, id, mode: 'standin', model: 'none', images: { photo: `/api/checks/${id}/image/photo`, design: `/api/checks/${id}/image/design` } };
    await store.saveRun(SESSION, copy, { photo: photo as Buffer, design: design as Buffer });
    return copy;
  }

  it('never shows the placeholder findings of a check stored by an earlier build', async () => {
    const live = (await postCheck(app)).json() as CheckRun;
    expect(live.warnings.length).toBeGreaterThan(0);
    const copy = await saveStandInCopy(live);
    const h = { 'x-session': SESSION };
    const got = (await app.inject({ url: `/api/checks/${copy.id}`, headers: h })).json() as CheckRun;
    expect(got).toMatchObject({ mode: 'standin', findings: [], warnings: [] });
    const listed = ((await app.inject({ url: '/api/checks', headers: h })).json() as { checks: CheckRun[] }).checks.find((c) => c.id === copy.id);
    expect(listed).toMatchObject({ findings: [], warnings: [] });
    expect((await app.inject({ method: 'POST', url: `/api/checks/${copy.id}/findings/1/decision`, headers: h, payload: { verdict: 'confirmed' } })).statusCode).toBe(404);
    expect((await app.inject({ method: 'DELETE', url: `/api/checks/${copy.id}/findings/1/decision`, headers: h })).statusCode).toBe(404);
    expect((await app.inject({ method: 'POST', url: '/api/issues/draft', headers: h, payload: { runId: copy.id, n: 1, language: 'en' } })).statusCode).toBe(404);
    expect((await app.inject({ method: 'POST', url: '/api/issues', headers: h, payload: { runId: copy.id, n: 1, language: 'en', title: 'T', location: 'L', description: 'D', action: 'A' } })).statusCode).toBe(404);
    for (const name of ['photo', 'design']) expect((await app.inject({ url: `/api/checks/${copy.id}/image/${name}`, headers: h })).statusCode).toBe(200);
    // The stored file is not rewritten.
    expect((await store.getRun(SESSION, copy.id))?.findings.length).toBe(live.findings.length);
  });

  it('gives a finding as the tools give it', async () => {
    const r = await rig({ provider: scripted(), env: { PUBLIC_URL: 'https://setout.example' } });
    try {
      const run = (await postCheck(r.app)).json() as CheckRun;
      const h = { 'x-session': SESSION };
      const got = await r.app.inject({ url: `/api/checks/${run.id}/findings/1/record`, headers: h });
      expect(got.statusCode).toBe(200);
      const tool = await call(r.client, 'get_check', { session_id: SESSION, check_id: run.id });
      const inTool = (tool.data.findings as { finding_n: number }[]).find((f) => f.finding_n === 1);
      expect(inTool).toBeDefined();
      expect(got.json()).toEqual(inTool);
    } finally {
      await r.close();
    }
  });

  it('refuses a finding record that is not this session’s, not there, or not a number', async () => {
    const run = (await postCheck(app)).json() as CheckRun;
    const copy = await saveStandInCopy(run);
    const h = { 'x-session': SESSION };
    for (const url of [`/api/checks/nosuchcheck0001/findings/1/record`, `/api/checks/${run.id}/findings/99/record`, `/api/checks/${copy.id}/findings/1/record`]) {
      const res = await app.inject({ url, headers: h });
      expect(res.statusCode).toBe(404);
      expect(res.json()).toMatchObject({ error: 'no_check' });
    }
    expect((await app.inject({ url: `/api/checks/${run.id}/findings/1/record`, headers: { 'x-session': OTHER } })).statusCode).toBe(404);
    const bad = await app.inject({ url: `/api/checks/${run.id}/findings/abc/record`, headers: h });
    expect(bad.statusCode).toBe(400);
    expect(bad.json()).toMatchObject({ error: 'bad_request' });
    expect((await app.inject({ url: `/api/checks/${run.id}/findings/1/record` })).statusCode).toBe(401);
  });

  it('refuses a question when no model is connected and spends nothing', async () => {
    await build(noModel);
    const res = await app.inject({ method: 'POST', url: '/api/ask', headers: { 'x-session': SESSION }, payload: { projectId: 'shanti-a', elementId: 'COL-S0-C2', question: 'What concrete grade?' } });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toMatchObject({ error: 'no_model', message: 'No AI model is connected.' });
    expect(await store.used('text', new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10))).toBe(0);
  });

  it('leaves a check with no model out of the day report and says how many', async () => {
    const live = (await postCheck(app)).json() as CheckRun;
    await saveStandInCopy(live);
    const day = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
    const res = await app.inject({ method: 'POST', url: '/api/report', headers: { 'x-session': SESSION }, payload: { projectId: 'shanti-a', day, tzOffsetMinutes: -330 } });
    expect(res.statusCode).toBe(200);
    expect(res.json().facts.checks).toBe(1);
    expect(res.json().withoutModel).toBe(1);
  });

  it('returns JSON 404s for unknown API routes', async () => {
    const res = await app.inject({ url: '/api/nope' });
    expect(res.statusCode).toBe(404);
    expect(res.json().error).toBe('not_found');
  });
});
