import multipart from '@fastify/multipart';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { ASK_TIMEOUT_MS, classify } from './asker.js';
import { httpAsker } from './http.js';

// The servers here are stubs: they answer what each test sets and know nothing of the product.
type Seen = { session?: string; headers: string[]; parts: string[]; meta?: unknown };
const servers: FastifyInstance[] = [];
const picture = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);

type Handler = (req: FastifyRequest, reply: FastifyReply) => unknown;

async function stub(routes: Record<string, Handler>): Promise<{ url: string; seen: Seen[] }> {
  const app = Fastify();
  await app.register(multipart);
  servers.push(app);
  const seen: Seen[] = [];
  app.addHook('preHandler', async (req) => {
    const entry: Seen = { session: req.headers['x-session'] as string | undefined, headers: Object.keys(req.headers), parts: [] };
    if (req.isMultipart()) {
      for await (const part of req.parts()) {
        entry.parts.push(part.fieldname);
        if (part.type === 'field' && part.fieldname === 'meta') entry.meta = JSON.parse(String(part.value));
        if (part.type === 'file') await part.toBuffer();
      }
    }
    seen.push(entry);
  });
  for (const [key, handler] of Object.entries(routes)) {
    const [method, path] = key.split(' ');
    app.route({ method: method as 'GET' | 'POST', url: path!, handler: handler as never });
  }
  await app.listen({ port: 0, host: '127.0.0.1' });
  const address = app.server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  return { url: `http://127.0.0.1:${port}`, seen };
}

afterEach(async () => {
  while (servers.length) await servers.pop()!.close();
});

const answers = (status: number, body: unknown): Handler => (_req, reply) => reply.status(status).send(body);
const check = { run: { id: 'k1', model: 'm', findings: [], warnings: [] }, pose: {} };
const place = { projectId: 'plant-sample', projectName: 'Plant', sample: true, place: { status: 'cannot_place', reason: 'no_sheet' }, modelCalls: 0 };

describe('the asker over HTTP', () => {
  it('reads the health of a build', async () => {
    const { url } = await stub({ 'GET /api/health': answers(200, { version: '0.1.0', mode: 'live', model: 'gemini-3.5-flash' }) });
    const health = await httpAsker(url).health();
    expect(health).toEqual({ version: '0.1.0', commit: null, mode: 'live', model: 'gemini-3.5-flash' });
    expect('provider' in health).toBe(false);
  });

  it('knows a build that has no place route', async () => {
    const none = await stub({ 'POST /api/place': answers(404, { error: 'not_found', message: 'No such API route.' }) });
    expect(await httpAsker(none.url).canAskPlace()).toEqual({ can: false, why: 'This build has no POST /api/place.' });
    const has = await stub({ 'POST /api/place': answers(415, { error: 'not_multipart', message: 'Send multipart.' }) });
    expect(await httpAsker(has.url).canAskPlace()).toEqual({ can: true });
  });

  it('returns a check as an answer', async () => {
    const { url, seen } = await stub({ 'POST /api/photo-checks': answers(201, check) });
    const got = await httpAsker(url).structure(picture);
    expect(got.kind).toBe('answer');
    if (got.kind !== 'answer') return;
    expect(got.value.id).toBe('k1');
    expect(got.raw).toEqual(check);
    expect(got.seconds).toBeGreaterThan(0);
    expect(seen[0]!.session!.length).toBeGreaterThanOrEqual(16);
    expect(seen[0]!.parts).toContain('photo');
    expect(seen[0]!.meta).toEqual({ projectId: 'shanti-a' });
  });

  it('sends a new session each time', async () => {
    const { url, seen } = await stub({ 'POST /api/photo-checks': answers(201, check) });
    const asker = httpAsker(url);
    await asker.structure(picture);
    await asker.structure(picture);
    expect(seen[0]!.session).not.toBe(seen[1]!.session);
  });

  it('returns a place as an answer, with the aim when given', async () => {
    const { url, seen } = await stub({ 'POST /api/place': answers(200, place) });
    const asker = httpAsker(url);
    const first = await asker.place(picture);
    expect(first.kind).toBe('answer');
    expect(seen[0]!.meta).toEqual({ projectId: 'plant-sample' });
    await asker.place(picture, [0.4, 0.6]);
    expect(seen[1]!.meta).toEqual({ projectId: 'plant-sample', aim: [0.4, 0.6] });
  });

  it('files a refusal of the picture as a broken case', async () => {
    for (const [status, error] of [[422, 'pose_unreliable'], [500, 'server_error'], [504, 'model_timeout']] as const) {
      const { url } = await stub({ 'POST /api/photo-checks': answers(status, { error, message: `The sentence of ${error}.` }) });
      const got = await httpAsker(url).structure(picture);
      expect(got).toMatchObject({ kind: 'broke', httpStatus: status, error, message: `The sentence of ${error}.` });
    }
  });

  it('stops when the build cannot be asked now', async () => {
    const cases: [number, string][] = [[503, 'model_busy'], [503, 'budget_reached'], [429, 'daily_cap'], [429, 'too_many'], [401, 'no_session']];
    for (const [status, error] of cases) {
      const { url } = await stub({ 'POST /api/photo-checks': answers(status, { error, message: 'Not now.' }) });
      expect(await httpAsker(url).structure(picture)).toMatchObject({ kind: 'stop', why: error, message: 'Not now.' });
    }
    const html = await stub({ 'POST /api/photo-checks': (_req, reply) => reply.status(503).type('text/html').send('<html>Service Unavailable</html>') });
    expect(await httpAsker(html.url).structure(picture)).toMatchObject({ kind: 'stop', why: 'unreachable' });
    const closed = await stub({});
    const url = closed.url;
    await servers.pop()!.close();
    expect(await httpAsker(url).structure(picture)).toMatchObject({ kind: 'stop', why: 'unreachable' });
    expect(await httpAsker(url).health()).toMatchObject({ kind: 'stop', why: 'unreachable' });
  });

  it('files a time-out as a broken case', async () => {
    const { url } = await stub({ 'POST /api/photo-checks': () => new Promise(() => {}) });
    const got = await httpAsker(url, { timeoutMs: 50 }).structure(picture);
    expect(got.kind).toBe('broke');
    if (got.kind === 'broke') expect(got.message).toContain('No answer in');
  });

  it('a 2xx body of the wrong shape is a broken case', async () => {
    const { url } = await stub({ 'POST /api/photo-checks': answers(200, {}), 'POST /api/place': answers(200, {}) });
    const asker = httpAsker(url);
    expect(await asker.structure(picture)).toMatchObject({ kind: 'broke', message: 'The answer has not the shape of a check.' });
    expect(await asker.place(picture)).toMatchObject({ kind: 'broke', message: 'The answer has not the shape of a place.' });
  });
});

describe('classify', () => {
  it('keeps the retry time of a stop and the sentence of the server', () => {
    expect(classify(503, { error: 'model_busy', message: 'Busy.', retryAfterSeconds: 60 })).toEqual({ kind: 'stop', why: 'model_busy', message: 'Busy.', retryAfterSeconds: 60 });
  });
  it('is a broken case for a status with a reason that is not a stop', () => {
    expect(classify(503, { error: 'model_incomplete', message: 'Cut off.' })).toEqual({ kind: 'broke', httpStatus: 503, error: 'model_incomplete', message: 'Cut off.' });
  });
  it('gives five minutes to an answer', () => {
    expect(ASK_TIMEOUT_MS).toBe(300_000);
  });
});
