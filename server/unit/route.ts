import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { ApiError } from '../../shared/api.js';
import { type BuyerRecords, validateRecords } from '../../shared/records.js';
import type { UnitCheck } from '../../shared/unit/types.js';
import type { Provider } from '../ai/provider.js';
import { CheckError } from '../check.js';
import type { Config } from '../config.js';
import { HourlyLimiter, STORED_CAP_MESSAGE, indiaDay, takeStored } from '../limits.js';
import { MAX_PHOTO_BYTES } from '../photo/check.js';
import type { RefusalReason } from '../photo/locate.js';
import type { Store } from '../store.js';
import { decideProposal, settled, startUnitCheck } from './check.js';
import { readOrigins, unitCheckView } from './view.js';

/**
 * `POST /api/unit-checks`: the check of one unit from one photograph of a floor sheet lying on a
 * table with the unit's plate in view. The place is stated first; the plate is read afterwards.
 * The body is multipart form data with the picture as `photo` and a JSON `meta` field:
 *
 *   curl -H 'x-session: any-16-letters-or-more' \
 *        -F photo=@table.jpg -F 'meta={"projectId":"plant-sample","wait":true}' <origin>/api/unit-checks
 *
 * `meta` may also carry `anchorId`, `aim` (two fractions of the picture), `aimAt` ('unit' or
 * 'pad'), `horizontalFovDeg`, `records`, `carry` and `wait`. Without `wait` the reply is the
 * record as it stands once the place is known (its plate part says 'reading'); read it again
 * with `GET /api/unit-checks/:id`. A place that cannot be made, a plate that cannot be read and
 * a model that gave no answer are parts of a 201 record, never an error status. A check costs
 * one of the day's checks only when the model is asked. One that asks no model (a pad was asked
 * about, or no model is connected) is still stored, and counts against the day's shared cap for
 * records stored without a model (STORED_PER_DAY); when that cap is reached the answer is 429
 * `daily_cap` and nothing is stored.
 *
 *   GET    /api/unit-checks                       the session's checks, newest first
 *   GET    /api/unit-checks/:id                   one check
 *   GET    /api/unit-checks/:id/image/:name       'photo' or 'plate', as image/jpeg
 *   GET    /api/unit-checks/:id/tool-result       the answer exactly as the tool `check_unit_here` returns it
 *   POST   /api/unit-checks/:id/decision          { verdict: 'confirmed' | 'dismissed', about?: 'answer' | 'drop_off_not_free' }
 *   DELETE /api/unit-checks/:id/decision?about=…  takes the decision off
 */
export interface UnitRouteOptions {
  config: Config;
  store: Store;
  provider: Provider;
  now?: () => Date;
  /** The same limiter `/api/checks` uses, so the routes share one hourly allowance. */
  checkLimiter: HourlyLimiter;
}

const SESSION = /^[A-Za-z0-9_-]{16,64}$/;

const fraction = z.number().min(0).max(1);

const MetaSchema = z.object({
  projectId: z.string().min(1).max(64),
  anchorId: z.string().min(1).max(32).optional(),
  aim: z.tuple([fraction, fraction]).optional(),
  aimAt: z.enum(['unit', 'pad']).optional(),
  horizontalFovDeg: z.number().min(10).max(140).optional(),
  records: z.unknown().optional(),
  carry: z.string().max(4000).optional(),
  wait: z.boolean().optional(),
});

const DecisionBody = z.object({
  verdict: z.enum(['confirmed', 'dismissed']),
  about: z.enum(['answer', 'drop_off_not_free']).optional(),
});

const AboutQuery = z.object({ about: z.enum(['answer', 'drop_off_not_free']).optional() });

/** A refusal is the caller's to fix, except a project that does not exist. */
const STATUS: Record<RefusalReason | 'no_records', number> = {
  bad_request: 400,
  bad_photo: 400,
  no_project: 404,
  no_floor_sheet_in_project: 422,
  no_records: 422,
  no_code: 422,
  not_a_sheet: 422,
  other_project: 422,
  other_anchor: 422,
  unknown_anchor: 422,
  desk_sheet: 422,
  floor_sheet: 422,
  not_a_floor_sheet: 422,
  pose_unreliable: 422,
  nothing_in_view: 422,
};

const NO_CHECK: ApiError = { error: 'no_check', message: 'No check with this id in this browser’s session.' };

const tooMany = (reply: FastifyReply, body: ApiError) => {
  if (body.retryAfterSeconds) reply.header('Retry-After', String(body.retryAfterSeconds));
  return reply.status(429).send(body);
};

/** Thrown from inside the check, at the one moment the model is about to be asked, when no check may be spent. */
class NoAllowance extends Error {
  constructor(readonly body: ApiError) {
    super(body.message);
  }
}

/** The session header every unit route asks for. */
function sessionOf(req: FastifyRequest): string {
  const session = req.headers['x-session'];
  if (typeof session !== 'string' || !SESSION.test(session)) throw new CheckError('no_session', 'This request has no session id.', 401);
  return session;
}

/** The multipart body: the picture as `photo` and the JSON of `meta`, with the limits of one 16 MB photo. */
async function readUpload(req: FastifyRequest): Promise<{ photo: Buffer; metaJson: unknown }> {
  if (!req.isMultipart()) throw new CheckError('not_multipart', 'Send the photo as multipart form data.', 415);
  let photo: Buffer | undefined;
  let metaText: string | undefined;
  try {
    for await (const part of req.parts({ limits: { fileSize: MAX_PHOTO_BYTES + 1, files: 1 } })) {
      if (part.type === 'file') {
        const bytes = await part.toBuffer();
        if (part.fieldname === 'photo') photo = bytes;
      } else if (part.fieldname === 'meta' && typeof part.value === 'string') {
        metaText = part.value;
      }
    }
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === 'FST_REQ_FILE_TOO_LARGE') throw new CheckError('too_large', 'The photo must be 16 MB or smaller.', 413);
    if (code === 'FST_FILES_LIMIT') throw new CheckError('bad_request', 'Send one photo at a time.');
    throw err;
  }
  if (!photo || !metaText) throw new CheckError('bad_request', 'A unit check needs a picture in the “photo” field and its details as JSON in the “meta” field.');
  try {
    return { photo, metaJson: JSON.parse(metaText) };
  } catch {
    throw new CheckError('bad_request', 'The check details were not valid JSON.');
  }
}

export const unitChecks: FastifyPluginAsync<UnitRouteOptions> = async (app, options) => {
  const { config, store, provider, checkLimiter } = options;
  const now = options.now ?? (() => new Date());
  const deps = { store, provider, config, now };
  // Looking for a code and drawing the design costs processor time even when the photo is
  // refused, so attempts have an allowance of their own, wider than the one for checks.
  const attempts = new HourlyLimiter(config.checksPerIpPerHour * 4);

  app.post('/api/unit-checks', async (req, reply) => {
    const session = sessionOf(req);
    const { photo, metaJson } = await readUpload(req);
    const meta = MetaSchema.parse(metaJson);

    let records: BuyerRecords | undefined;
    if (meta.records !== undefined) {
      const checked = validateRecords(meta.records);
      if (!checked.ok) {
        return reply.status(400).send({ error: 'bad_records', message: checked.problems[0]?.message ?? 'The records could not be read.', problems: checked.problems });
      }
      records = checked.records;
    }

    const slow = attempts.take(req.ip);
    if (slow) return tooMany(reply, { error: 'too_many', message: 'Too many photos from this network in the last hour.', retryAfterSeconds: slow });

    // Spent only when the model is about to be asked; everything that can be refused for free is refused before.
    const spend = async () => {
      const wait = checkLimiter.take(req.ip);
      if (wait) throw new NoAllowance({ error: 'too_many', message: 'Too many checks from this network in the last hour.', retryAfterSeconds: wait });
      if (!(await store.take('checks', indiaDay(now()), config.checksPerDay))) {
        throw new NoAllowance({ error: 'daily_cap', message: 'Today’s shared limit for checks is used up. It resets at midnight IST.' });
      }
    };

    // A check that asks no model is stored all the same, so it counts against the day's shared cap for such records.
    const keep = async () => {
      if (!(await takeStored(store, now(), config.storedPerDay))) throw new NoAllowance({ error: 'daily_cap', message: STORED_CAP_MESSAGE });
    };

    let started: Awaited<ReturnType<typeof startUnitCheck>>;
    try {
      started = await startUnitCheck(deps, {
        session,
        projectId: meta.projectId,
        photo,
        spend,
        keep,
        ...(meta.anchorId !== undefined ? { anchorId: meta.anchorId } : {}),
        ...(meta.aim !== undefined ? { aim: meta.aim } : {}),
        ...(meta.aimAt !== undefined ? { aimAt: meta.aimAt } : {}),
        ...(meta.horizontalFovDeg !== undefined ? { horizontalFovDeg: meta.horizontalFovDeg } : {}),
        ...(records ? { records } : {}),
        ...(meta.carry !== undefined ? { carry: meta.carry } : {}),
      });
    } catch (err) {
      if (err instanceof NoAllowance) return tooMany(reply, err.body);
      throw err;
    }
    if (!started.ok) {
      return reply.status(STATUS[started.reason]).send({ error: started.reason, message: started.message, ...(started.detail ? { detail: started.detail } : {}) });
    }
    const record: UnitCheck = meta.wait === true ? await started.done : started.check;
    return reply.status(201).send(record);
  });

  app.get('/api/unit-checks', async (req) => {
    const session = sessionOf(req);
    const checks: UnitCheck[] = [];
    for (const stored of await store.listUnitChecks(session)) {
      const check = await settled(deps, session, stored);
      if (check) checks.push(check);
    }
    return { checks };
  });

  app.get<{ Params: { id: string } }>('/api/unit-checks/:id', async (req, reply) => {
    const session = sessionOf(req);
    const stored = await store.getUnitCheck(session, req.params.id);
    const check = stored ? await settled(deps, session, stored) : undefined;
    if (!check) return reply.status(404).send(NO_CHECK);
    return check;
  });

  app.get<{ Params: { id: string; name: string } }>('/api/unit-checks/:id/image/:name', async (req, reply) => {
    const session = sessionOf(req);
    const { id, name } = req.params;
    const bytes = name === 'photo' || name === 'plate' ? await store.getUnitImage(session, id, name) : undefined;
    if (!bytes) return reply.status(404).send({ error: 'no_image', message: 'No such picture.' } satisfies ApiError);
    return reply.header('Content-Type', 'image/jpeg').header('Cache-Control', 'private, max-age=3600').send(bytes);
  });

  // The answer as an agent receives it, for the screen that shows what an agent gets.
  app.get<{ Params: { id: string } }>('/api/unit-checks/:id/tool-result', async (req, reply) => {
    const session = sessionOf(req);
    const stored = await store.getUnitCheck(session, req.params.id);
    const check = stored ? await settled(deps, session, stored) : undefined;
    if (!check) return reply.status(404).send(NO_CHECK);
    return unitCheckView(check, { publicUrl: config.publicUrl }, await readOrigins(check, (id) => store.getUnitCheck(session, id)));
  });

  /** A person's decision on a proposal of a check, or its undoing. A check that is not the session's is not there. */
  async function decide(req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply, about: 'answer' | 'drop_off_not_free', verdict: 'confirmed' | 'dismissed' | 'undo') {
    const session = sessionOf(req);
    if (!(await store.getUnitCheck(session, req.params.id))) return reply.status(404).send(NO_CHECK);
    const check = await decideProposal({ store, now }, session, req.params.id, about, verdict);
    if (!check) return reply.status(400).send({ error: 'nothing_to_decide', message: 'This check has no proposal to decide.' } satisfies ApiError);
    return check;
  }

  app.post<{ Params: { id: string } }>('/api/unit-checks/:id/decision', async (req, reply) => {
    sessionOf(req);
    const body = DecisionBody.parse(req.body);
    return decide(req, reply, body.about ?? 'answer', body.verdict);
  });

  app.delete<{ Params: { id: string }; Querystring: { about?: string } }>('/api/unit-checks/:id/decision', async (req, reply) => {
    sessionOf(req);
    const query = AboutQuery.parse(req.query);
    return decide(req, reply, query.about ?? 'answer', 'undo');
  });
};
