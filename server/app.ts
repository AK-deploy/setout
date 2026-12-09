import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { AnchorError } from '../shared/anchors.js';
import {
  type ApiError,
  AskRequestSchema,
  CheckMetaSchema,
  DecisionSchema,
  type Health,
  type Issue,
  IssueDraftRequestSchema,
  IssueSaveSchema,
  type Limits,
  ProjectCreateSchema,
  ReportRequestSchema,
} from '../shared/api.js';
import { NO_MODEL, isDeviation, shownRun } from '../shared/findings.js';
import { SpecError } from '../shared/frame.js';
import { ModelCallError, type Provider } from './ai/provider.js';
import { toInr } from './ai/prices.js';
import type { ModelOutcome } from '../shared/api.js';
import { CheckError, type Pictures, costUsd, matchMarks, runCheck } from './check.js';
import { MAX_DRAWING_BYTES, prepareDrawing, readDrawingFile } from './drawing.js';
import type { Config } from './config.js';
import { SESSION } from './ids.js';
import { ImageError, readPicture } from './images.js';
import { HourlyLimiter, STORED_CAP_MESSAGE, indiaDay, takeStored } from './limits.js';
import { mcpHttp } from './mcp/http.js';
import { assessed, findingView } from './mcp/views.js';
import { photoChecks } from './photo/route.js';
import { createProject, loadProject } from './projects.js';
import { IMAGE_NAME, type Store } from './store.js';
import { ask, draftIssue, draftReport } from './text.js';
import { unitChecks } from './unit/route.js';

export interface AppDeps {
  config: Config;
  store: Store;
  provider: Provider;
  now?: () => Date;
}

/** The status and the code a program branches on for each typed failure of a model call. */
const OUTCOME_ANSWERS: Record<ModelOutcome, { status: number; error: string }> = {
  busy: { status: 503, error: 'model_busy' },
  timeout: { status: 504, error: 'model_timeout' },
  budget_reached: { status: 503, error: 'budget_reached' },
  refused: { status: 422, error: 'model_refused' },
  billing: { status: 503, error: 'model_billing' },
  auth: { status: 503, error: 'model_auth' },
  invalid: { status: 500, error: 'model_invalid' },
  incomplete: { status: 502, error: 'model_incomplete' },
};

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
  }
}


const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "connect-src 'self'",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

/**
 * Which addresses of a request are believed. Only the sender of the connection itself (hop 0) is
 * trusted to have added an entry to `X-Forwarded-For`, so `req.ip` is the last entry of that
 * header: on Cloud Run that is the address Google's front end saw, whatever the caller wrote
 * before it. With no proxy in front there is no such header and `req.ip` is the address of the
 * connection. Not `true` (that believes the first entry, which the caller writes) and not a
 * number (this Fastify believes nothing then, and every caller would share one address).
 */
export const trustOneProxy = (_address: string, hop: number): boolean => hop === 0;

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const { config, store, provider } = deps;
  const now = deps.now ?? (() => new Date());
  const app = Fastify({ logger: process.env.NODE_ENV === 'test' ? false : { level: 'info' }, trustProxy: trustOneProxy, bodyLimit: 256 * 1024 });
  await app.register(multipart, { limits: { fileSize: MAX_DRAWING_BYTES + 1, files: 2, fields: 4, fieldSize: 256 * 1024 } });

  const checkLimiter = new HourlyLimiter(config.checksPerIpPerHour);
  const textLimiter = new HourlyLimiter(config.checksPerIpPerHour * 4);
  const projectLimiter = new HourlyLimiter(20);
  // Saving an issue asks no model, so it has an allowance of its own per network, as wide as the one for drafts and questions.
  const issueLimiter = new HourlyLimiter(config.checksPerIpPerHour * 4);

  app.addHook('onSend', async (_req, reply) => {
    reply.header('Content-Security-Policy', CSP);
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('Permissions-Policy', 'camera=(self), accelerometer=(self), gyroscope=(self), magnetometer=(), microphone=(), geolocation=()');
    reply.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    reply.header('Cross-Origin-Opener-Policy', 'same-origin');
  });

  app.setErrorHandler((err: unknown, req, reply) => {
    const send = (status: number, body: ApiError) => {
      if (body.retryAfterSeconds) reply.header('Retry-After', String(body.retryAfterSeconds));
      return reply.status(status).send(body);
    };
    if (err instanceof HttpError) return send(err.status, { error: err.code, message: err.message, retryAfterSeconds: err.retryAfterSeconds });
    if (err instanceof CheckError) return send(err.status, { error: err.code, message: err.message });
    if (err instanceof ImageError) return send(400, { error: 'bad_image', message: err.message });
    if (err instanceof SpecError || err instanceof AnchorError) return send(400, { error: 'bad_project', message: err.message });
    if (err instanceof z.ZodError) {
      const first = err.issues[0];
      return send(400, { error: 'bad_request', message: first ? `${first.path.join('.') || 'request'}: ${first.message}` : 'The request was not valid.' });
    }
    if (err instanceof ModelCallError) {
      const { status, error } = OUTCOME_ANSWERS[err.outcome];
      if (err.outcome === 'busy') return send(status, { error, message: 'The AI model is busy. Try again in a minute.', outcome: err.outcome, retryAfterSeconds: err.detail.retryAfterSeconds ?? 60 });
      return send(status, { error, message: err.message, outcome: err.outcome, retryAfterSeconds: err.detail.retryAfterSeconds });
    }
    const fe = err as { statusCode?: number; code?: string; message?: string };
    if (fe.code === 'FST_REQ_FILE_TOO_LARGE') return send(413, { error: 'too_large', message: 'The file is too large: 4 MB for a check picture, 10 MB for a drawing.' });
    if (fe.statusCode && fe.statusCode >= 400 && fe.statusCode < 500) return send(fe.statusCode, { error: 'bad_request', message: fe.message ?? 'The request was not valid.' });
    req.log.error({ err }, 'unhandled error');
    return send(500, { error: 'server_error', message: 'Something went wrong on our side. Try again.' });
  });

  const sessionOf = (req: FastifyRequest): string => {
    const value = req.headers['x-session'];
    if (typeof value !== 'string' || !SESSION.test(value)) throw new HttpError(401, 'no_session', 'This request has no session id.');
    return value;
  };

  const projectOr404 = async (id: string) => {
    const project = await loadProject(store, id);
    if (!project) throw new HttpError(404, 'no_project', 'No project with this id. The link may be mistyped.');
    return project;
  };

  const spendText = async (req: FastifyRequest) => {
    const wait = textLimiter.take(req.ip);
    if (wait) throw new HttpError(429, 'too_many', 'Too many requests from this network. Try again later.', wait);
    if (!(await store.take('text', indiaDay(now()), config.textPerDay))) {
      throw new HttpError(429, 'daily_cap', 'Today’s shared limit for drafts and questions is used up. It resets at midnight IST.');
    }
  };

  app.get('/api/health', async (): Promise<Health> => ({
    ok: true,
    version: config.appVersion,
    commit: config.appCommit ?? null,
    // The provider's own word for "no model" stays inside the server and in stored checks; the report says it plainly.
    mode: provider.mode === 'live' ? 'live' : 'no_model',
    model: provider.model,
    store: store.kind,
    region: config.region,
    retentionDays: config.retentionDays,
    provider: config.provider,
  }));

  app.get('/api/limits', async (): Promise<Limits> => {
    const day = indiaDay(now());
    return {
      checksLeftToday: Math.max(0, config.checksPerDay - (await store.used('checks', day))),
      textLeftToday: Math.max(0, config.textPerDay - (await store.used('text', day))),
    };
  });

  app.get<{ Params: { id: string } }>('/api/projects/:id', async (req) => projectOr404(req.params.id));

  app.post('/api/projects', async (req, reply) => {
    sessionOf(req);
    const wait = projectLimiter.take(req.ip);
    if (wait) throw new HttpError(429, 'too_many', 'Too many projects created from this network. Try again later.', wait);
    const input = ProjectCreateSchema.parse(req.body);
    // A project is stored without asking a model, so it counts against the day's shared cap for such records:
    // asked only once the numbers are known to make a building, so a refused project costs nothing.
    const project = await createProject(store, input, now(), async () => {
      if (!(await takeStored(store, now(), config.storedPerDay))) throw new HttpError(429, 'daily_cap', STORED_CAP_MESSAGE);
    });
    return reply.status(201).send(project);
  });

  // Read a 2D drawing into the fields of the project form. Nothing is saved: the person
  // checks what was read, corrects it, and only then creates the project.
  app.post('/api/drawings/read', async (req) => {
    sessionOf(req);
    if (!req.isMultipart()) throw new HttpError(415, 'not_multipart', 'Send the drawing as multipart form data.');
    let bytes: Buffer | undefined;
    for await (const part of req.parts()) {
      if (part.type === 'file' && part.fieldname === 'drawing') bytes = await part.toBuffer();
      else if (part.type === 'file') await part.toBuffer();
    }
    if (!bytes) throw new HttpError(400, 'bad_request', 'Attach the drawing as a PDF or a picture.');
    await prepareDrawing(bytes);
    if (provider.mode !== 'live') {
      throw new HttpError(503, 'no_model', 'No AI model is connected: type the values in.');
    }
    await spendText(req);
    const result = await readDrawingFile(provider, bytes, AbortSignal.timeout(100000));
    const usd = result.usage.costUsd ?? costUsd(result.usage, config);
    return { reading: result.reading, model: result.model, seconds: Math.round(result.seconds * 10) / 10, costInr: toInr(usd, config.usdInr) };
  });

  app.post('/api/checks', async (req, reply) => {
    const session = sessionOf(req);
    if (!req.isMultipart()) throw new HttpError(415, 'not_multipart', 'Send the check as multipart form data.');
    const files = new Map<string, Buffer>();
    let metaText: string | undefined;
    for await (const part of req.parts()) {
      if (part.type === 'file') {
        const bytes = await part.toBuffer();
        if (IMAGE_NAME.test(part.fieldname)) files.set(part.fieldname, bytes);
      } else if (part.fieldname === 'meta' && typeof part.value === 'string') {
        metaText = part.value;
      }
    }
    const photoBytes = files.get('photo');
    const designBytes = files.get('design');
    if (!metaText || !photoBytes || !designBytes) throw new HttpError(400, 'bad_request', 'A check needs its details and two pictures: the site photo and the design from the same position.');
    let metaJson: unknown;
    try {
      metaJson = JSON.parse(metaText);
    } catch {
      throw new HttpError(400, 'bad_request', 'The check details were not valid JSON.');
    }
    const meta = CheckMetaSchema.parse(metaJson);
    const project = await projectOr404(meta.projectId);
    if (!project.anchors.some((a) => a.id === meta.anchorId)) throw new HttpError(400, 'bad_request', 'This project has no such QR sheet.');
    matchMarks(project, meta);
    const pictures: Pictures = { photo: await readPicture(photoBytes, 'site photo'), design: await readPicture(designBytes, 'design picture') };
    if (pictures.photo.width !== pictures.design.width || pictures.photo.height !== pictures.design.height) {
      throw new HttpError(400, 'bad_request', 'The site photo and the design picture must be the same size.');
    }

    // Everything that can be refused for free is refused above; only now is quota spent.
    const wait = checkLimiter.take(req.ip);
    if (wait) throw new HttpError(429, 'too_many', 'Too many checks from this network in the last hour.', wait);
    if (!(await store.take('checks', indiaDay(now()), config.checksPerDay))) {
      throw new HttpError(429, 'daily_cap', 'Today’s shared limit for checks is used up. It resets at midnight IST.');
    }

    const run = await runCheck({ provider, config, now }, project, meta, pictures);
    await store.saveRun(session, run, { photo: pictures.photo.jpeg, design: pictures.design.jpeg });
    return reply.status(201).send(shownRun(run));
  });

  app.get('/api/checks', async (req) => ({ checks: (await store.listRuns(sessionOf(req))).map(shownRun) }));

  app.get<{ Params: { id: string } }>('/api/checks/:id', async (req) => {
    const run = await store.getRun(sessionOf(req), req.params.id).catch(() => undefined);
    if (!run) throw new HttpError(404, 'no_check', 'No check with this id in this browser’s session.');
    return shownRun(run);
  });

  /** One finding exactly as the tools return it: the same object `get_check` gives an agent for that finding. */
  app.get<{ Params: { id: string; n: string } }>('/api/checks/:id/findings/:n/record', async (req) => {
    const session = sessionOf(req);
    const n = Number(req.params.n);
    if (!Number.isInteger(n)) throw new HttpError(400, 'bad_request', 'The finding number is not valid.');
    const run = await store.getRun(session, req.params.id).catch(() => undefined);
    const finding = run ? assessed(run).find((f) => f.n === n) : undefined;
    if (!run || !finding) throw new HttpError(404, 'no_check', 'No such finding in this browser’s session.');
    return findingView(run, finding, await loadProject(store, run.projectId), { publicUrl: config.publicUrl });
  });

  app.get<{ Params: { id: string; name: string } }>('/api/checks/:id/image/:name', async (req, reply) => {
    const { id, name } = req.params;
    if (!IMAGE_NAME.test(name)) throw new HttpError(404, 'no_image', 'No such picture.');
    const image = await store.getImage(sessionOf(req), id, name).catch(() => undefined);
    if (!image) throw new HttpError(404, 'no_image', 'No such picture.');
    return reply.header('Content-Type', 'image/jpeg').header('Cache-Control', 'private, max-age=3600').send(image);
  });

  app.post<{ Params: { id: string; n: string } }>('/api/checks/:id/findings/:n/decision', async (req) => {
    const session = sessionOf(req);
    const n = Number(req.params.n);
    const body = DecisionSchema.parse(req.body);
    if (!Number.isInteger(n)) throw new HttpError(400, 'bad_request', 'The finding number is not valid.');
    const decision = { verdict: body.verdict, at: now().toISOString(), ...(body.note ? { note: body.note } : {}) };
    const stored = await store.getRun(session, req.params.id).catch(() => undefined);
    const target = stored ? shownRun(stored).findings.find((f) => f.n === n) : undefined;
    if (!stored || !target) throw new HttpError(404, 'no_check', 'No such finding in this browser’s session.');
    if (target.status === 'as_designed' || target.status === 'not_assessed') {
      throw new HttpError(400, 'nothing_to_decide', 'This element takes no decision.');
    }
    if (target.status === 'cannot_judge' && body.verdict === 'dismissed') {
      throw new HttpError(400, 'nothing_to_decide', 'A finding that cannot be judged can be confirmed on site. It cannot be marked a false alarm.');
    }
    const run = await store.setDecision(session, req.params.id, n, decision).catch(() => undefined);
    if (!run) throw new HttpError(404, 'no_check', 'No such finding in this browser’s session.');
    return shownRun(run);
  });

  app.delete<{ Params: { id: string; n: string } }>('/api/checks/:id/findings/:n/decision', async (req) => {
    const session = sessionOf(req);
    const n = Number(req.params.n);
    if (!Number.isInteger(n)) throw new HttpError(400, 'bad_request', 'The finding number is not valid.');
    const stored = await store.getRun(session, req.params.id).catch(() => undefined);
    if (!stored || !shownRun(stored).findings.some((f) => f.n === n)) throw new HttpError(404, 'no_check', 'No such finding in this browser’s session.');
    const run = await store.clearDecision(session, req.params.id, n).catch(() => undefined);
    if (!run) throw new HttpError(404, 'no_check', 'No such finding in this browser’s session.');
    return shownRun(run);
  });

  app.post('/api/issues/draft', async (req) => {
    const session = sessionOf(req);
    const body = IssueDraftRequestSchema.parse(req.body);
    const stored = await store.getRun(session, body.runId).catch(() => undefined);
    const run = stored ? shownRun(stored) : undefined;
    const finding = run?.findings.find((f) => f.n === body.n);
    if (!run || !finding) throw new HttpError(404, 'no_check', 'No such finding in this browser’s session.');
    if (finding.status === 'not_assessed') {
      throw new HttpError(400, 'nothing_to_report', 'No model assessed this element, so there is nothing to draft an issue from. Look at it on site, or run the check again.');
    }
    if (!isDeviation(finding.status) && finding.status !== 'cannot_judge') {
      throw new HttpError(400, 'nothing_to_report', 'No difference was seen on this element, so there is no issue to draft.');
    }
    if (finding.decision?.verdict === 'dismissed') {
      throw new HttpError(400, 'nothing_to_report', 'This finding was marked a false alarm, so there is no issue to draft.');
    }
    if (provider.mode === 'live') await spendText(req);
    const draft = await draftIssue(provider, finding, body.language, AbortSignal.timeout(30000));
    return { draft: draft.value, by: draft.by, model: draft.model, language: body.language, ...(draft.failure ? { failure: draft.failure } : {}) };
  });

  app.post('/api/issues', async (req, reply) => {
    const session = sessionOf(req);
    const body = IssueSaveSchema.parse(req.body);
    const stored = await store.getRun(session, body.runId).catch(() => undefined);
    const run = stored ? shownRun(stored) : undefined;
    const finding = run?.findings.find((f) => f.n === body.n);
    if (!run || !finding) throw new HttpError(404, 'no_check', 'No such finding in this browser’s session.');
    // Everything that can be refused for free is refused above; only a request that would be stored is counted.
    const wait = issueLimiter.take(req.ip);
    if (wait) throw new HttpError(429, 'too_many', 'Too many issues saved from this network in the last hour.', wait);
    const issue: Issue = {
      id: randomUUID().replace(/-/g, '').slice(0, 16),
      createdAt: now().toISOString(),
      runId: run.id,
      n: finding.n,
      elementId: finding.elementId,
      elementLabel: finding.label,
      severity: finding.severity,
      language: body.language,
      title: body.title,
      location: body.location,
      description: body.description,
      action: body.action,
      drafted: true,
      ...(body.assignee ? { assignee: body.assignee } : {}),
    };
    await store.saveIssue(session, issue);
    return reply.status(201).send(issue);
  });

  app.get('/api/issues', async (req) => ({ issues: await store.listIssues(sessionOf(req)) }));

  app.post('/api/report', async (req) => {
    const session = sessionOf(req);
    const body = ReportRequestSchema.parse(req.body);
    const project = await projectOr404(body.projectId);
    const localDay = (iso: string) => new Date(Date.parse(iso) - body.tzOffsetMinutes * 60000).toISOString().slice(0, 10);
    const all = (await store.listRuns(session)).filter((r) => r.projectId === project.id && localDay(r.createdAt) === body.day);
    const runs = all.filter((r) => r.mode === 'live').map(shownRun);
    const withoutModel = all.length - runs.length;
    if (runs.length > 0 && provider.mode === 'live') await spendText(req);
    const draft = await draftReport(
      provider,
      runs,
      { language: body.language, project: project.name, day: body.day, ...(body.weather ? { weather: body.weather } : {}), ...(body.labour ? { labour: body.labour } : {}) },
      AbortSignal.timeout(45000),
    );
    return { report: draft.value, by: draft.by, model: draft.model, facts: {
        checks: draft.facts.checks,
        elements: draft.facts.elements,
        matched: draft.facts.matched,
        unsure: draft.facts.unsure,
        needPerson: draft.facts.needPerson,
        notAssessed: draft.facts.notAssessed,
        noDifference: draft.facts.noDifference,
        virtualChecks: draft.facts.virtualChecks,
      },
      project: project.name,
      day: body.day,
      language: body.language,
      withoutModel,
      ...(draft.failure ? { failure: draft.failure } : {}),
    };
  });

  app.post('/api/ask', async (req) => {
    sessionOf(req);
    const body = AskRequestSchema.parse(req.body);
    const project = await projectOr404(body.projectId);
    const element = project.elements.find((e) => e.id === body.elementId);
    if (!element) throw new HttpError(404, 'no_element', 'This project has no such element.');
    if (provider.mode !== 'live') throw new HttpError(503, 'no_model', NO_MODEL.head);
    await spendText(req);
    const reply = await ask(provider, element, body.question, body.language, AbortSignal.timeout(30000));
    return { ...reply.value, by: reply.by, model: reply.model };
  });

  app.delete('/api/session', async (req) => store.eraseSession(sessionOf(req)));
  await app.register(mcpHttp, deps);

  await app.register(photoChecks, { config, store, provider, now, checkLimiter });
  await app.register(unitChecks, { config, store, provider, now, checkLimiter });
  app.all('/api/*', async () => {
    throw new HttpError(404, 'not_found', 'No such API route.');
  });

  // The web app, when it has been built. Unknown paths get the app shell so deep links work.
  const webDir = path.resolve(config.webDir);
  if (existsSync(path.join(webDir, 'index.html'))) {
    await app.register(fastifyStatic, {
      root: webDir,
      wildcard: false,
      setHeaders(res, file) {
        if (file.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        else res.setHeader('Cache-Control', 'no-cache');
      },
    });
    const shell = await readFile(path.join(webDir, 'index.html'));
    app.setNotFoundHandler((req: FastifyRequest, reply: FastifyReply) => {
      if (req.method !== 'GET' || path.extname(req.url.split('?')[0] ?? '') !== '') {
        return reply.status(404).send({ error: 'not_found', message: 'Not found.' } satisfies ApiError);
      }
      return reply.header('Content-Type', 'text/html; charset=utf-8').header('Cache-Control', 'no-cache').send(shell);
    });
  }

  return app;
}
