import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { ApiError, CheckRun } from '../../shared/api.js';
import type { PlaceAnswer } from '../../shared/place/place.js';
import { type BuyerRecords, type LinkReport, linkReport, validateRecords } from '../../shared/records.js';
import type { Provider } from '../ai/provider.js';
import { CheckError } from '../check.js';
import type { Config } from '../config.js';
import { HourlyLimiter, indiaDay } from '../limits.js';
import { SAMPLE_JOB_SOURCE, jobRecords, loadProject } from '../projects.js';
import type { Store } from '../store.js';
import { MAX_PHOTO_BYTES, type PoseReport, type RefusalReason, judgePrepared, prepareSitePhoto } from './check.js';
import { placeFromPhoto } from './place.js';

/**
 * `POST /api/photo-checks`: a check from one photograph, for callers with no browser. The body
 * is multipart form data with the picture as `photo` and a JSON `meta` field:
 *
 *   curl -H 'x-session: any-16-letters-or-more' \
 *        -F photo=@site.jpg -F 'meta={"projectId":"shanti-a"}' <origin>/api/photo-checks
 *
 * `meta` may also carry `anchorId`, `scope`, `storey` and `horizontalFovDeg`. A photo that
 * cannot be used is answered with a reason and what to do about it, and costs no check quota.
 *
 * `POST /api/place`: where a phone is aimed, from one photograph of a floor sheet lying on a
 * table, and what the buyer's records plan there. No model is asked and no check quota is taken.
 *
 *   curl -H 'x-session: any-16-letters-or-more' \
 *        -F photo=@table.jpg -F 'meta={"projectId":"plant-sample"}' <origin>/api/place
 *
 * `meta` may also carry `anchorId`, `aim` (two fractions of the picture), `aimAt` ('unit' or
 * 'pad'), `horizontalFovDeg`, `records` and `carry`. A sheet that is not in the picture, or a
 * camera position that cannot be trusted, is a 200 answer with status "cannot_place".
 */
export interface PhotoRouteOptions {
  config: Config;
  store: Store;
  provider: Provider;
  now?: () => Date;
  /** The same limiter `/api/checks` uses, so the two routes share one hourly allowance. */
  checkLimiter: HourlyLimiter;
}

export interface PhotoCheckResponse {
  run: CheckRun;
  pose: PoseReport;
}

/** `GET /api/projects/:id/records`: the buyer's records of a project, with the link report made by code. */
export interface ProjectRecordsResponse {
  projectId: string;
  sample: boolean;
  source: string;
  records: BuyerRecords;
  report: LinkReport;
}

const SESSION = /^[A-Za-z0-9_-]{16,64}$/;

const fraction = z.number().min(0).max(1);

const PlaceMetaSchema = z.object({
  projectId: z.string().min(1).max(64),
  anchorId: z.string().min(1).max(32).optional(),
  aim: z.tuple([fraction, fraction]).optional(),
  aimAt: z.enum(['unit', 'pad']).optional(),
  horizontalFovDeg: z.number().min(10).max(140).optional(),
  records: z.unknown().optional(),
  carry: z.string().max(4000).optional(),
});

const MetaSchema = z.object({
  projectId: z.string().min(1).max(64),
  anchorId: z.string().min(1).max(32).optional(),
  scope: z.string().min(1).max(32).optional(),
  storey: z.union([z.number().int().min(0).max(64), z.literal('all')]).optional(),
  horizontalFovDeg: z.number().min(10).max(140).optional(),
});

/** A refusal is the caller's to fix, except a project that does not exist. */
const STATUS: Record<RefusalReason, number> = {
  bad_request: 400,
  bad_photo: 400,
  no_project: 404,
  no_floor_sheet_in_project: 422,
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

const tooMany = (reply: FastifyReply, body: ApiError) => {
  if (body.retryAfterSeconds) reply.header('Retry-After', String(body.retryAfterSeconds));
  return reply.status(429).send(body);
};

/** The session header every photo route asks for. */
function sessionOf(req: FastifyRequest): string {
  const session = req.headers['x-session'];
  if (typeof session !== 'string' || !SESSION.test(session)) throw new CheckError('no_session', 'This request has no session id.', 401);
  return session;
}

/** The multipart body of a photo route: the picture as `photo` and the JSON of `meta`, with the limits of one 16 MB photo. */
async function readUpload(req: FastifyRequest, missing: string, notJson: string): Promise<{ photo: Buffer; metaJson: unknown }> {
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
  if (!photo || !metaText) throw new CheckError('bad_request', missing);
  try {
    return { photo, metaJson: JSON.parse(metaText) };
  } catch {
    throw new CheckError('bad_request', notJson);
  }
}

export const photoChecks: FastifyPluginAsync<PhotoRouteOptions> = async (app, options) => {
  const { config, store, provider, checkLimiter } = options;
  const now = options.now ?? (() => new Date());
  // Looking for a code and drawing the design costs processor time even when the photo is
  // refused, so attempts have an allowance of their own, wider than the one for checks.
  const attempts = new HourlyLimiter(config.checksPerIpPerHour * 4);

  app.get<{ Params: { id: string } }>('/api/projects/:id/records', async (req, reply) => {
    const project = await loadProject(store, req.params.id);
    if (!project) return reply.status(404).send({ error: 'no_project', message: 'No project with this id. The link may be mistyped.' } satisfies ApiError);
    const records = jobRecords(project.id);
    if (!records) return reply.status(404).send({ error: 'no_records', message: 'This project carries no records. Send them with the question.' } satisfies ApiError);
    const body: ProjectRecordsResponse = {
      projectId: project.id,
      sample: project.sample === true,
      source: SAMPLE_JOB_SOURCE,
      records,
      report: linkReport(records, project.equipment),
    };
    return body;
  });

  app.post('/api/photo-checks', async (req, reply) => {
    const session = sessionOf(req);
    const { photo, metaJson } = await readUpload(req, 'A photo check needs a picture in the “photo” field and its details as JSON in the “meta” field.', 'The check details were not valid JSON.');
    const meta = MetaSchema.parse(metaJson);

    const slow = attempts.take(req.ip);
    if (slow) return tooMany(reply, { error: 'too_many', message: 'Too many photos from this network in the last hour.', retryAfterSeconds: slow });

    const ready = await prepareSitePhoto({ store }, { projectId: meta.projectId, photo, anchorId: meta.anchorId, scope: meta.scope, storey: meta.storey, horizontalFovDeg: meta.horizontalFovDeg });
    if (!ready.ok) {
      return reply.status(STATUS[ready.reason]).send({ error: ready.reason, message: ready.message, ...(ready.detail ? { detail: ready.detail } : {}) });
    }

    // Everything that can be refused for free is refused above; only now is quota spent.
    const wait = checkLimiter.take(req.ip);
    if (wait) return tooMany(reply, { error: 'too_many', message: 'Too many checks from this network in the last hour.', retryAfterSeconds: wait });
    if (!(await store.take('checks', indiaDay(now()), config.checksPerDay))) {
      return tooMany(reply, { error: 'daily_cap', message: 'Today’s shared limit for checks is used up. It resets at midnight IST.' });
    }

    const { prepared } = ready;
    const run = await judgePrepared({ provider, config, now }, prepared);
    await store.saveRun(session, run, { photo: prepared.pictures.photo.jpeg, design: prepared.pictures.design.jpeg });
    return reply.status(201).send({ run, pose: prepared.pose } satisfies PhotoCheckResponse);
  });

  app.post('/api/place', async (req, reply) => {
    sessionOf(req);
    const { photo, metaJson } = await readUpload(req, 'A place needs a picture in the “photo” field and its details as JSON in the “meta” field.', 'The place details were not valid JSON.');
    const meta = PlaceMetaSchema.parse(metaJson);

    let records: BuyerRecords | undefined;
    if (meta.records !== undefined) {
      const checked = validateRecords(meta.records);
      if (!checked.ok) {
        return reply.status(400).send({ error: 'bad_records', message: checked.problems[0]?.message ?? 'The records could not be read.', problems: checked.problems });
      }
      records = checked.records;
    }

    // Looking for a code costs processor time even when nothing is found: one attempt a call. No model is asked, so no check quota.
    const slow = attempts.take(req.ip);
    if (slow) return tooMany(reply, { error: 'too_many', message: 'Too many photos from this network in the last hour.', retryAfterSeconds: slow });

    const result = await placeFromPhoto({ store, now }, { projectId: meta.projectId, photo, anchorId: meta.anchorId, aim: meta.aim, aimAt: meta.aimAt, horizontalFovDeg: meta.horizontalFovDeg, records, carry: meta.carry });
    if (!result.ok) return reply.status(STATUS[result.reason]).send({ error: result.reason, message: result.message });
    return result.answer satisfies PlaceAnswer;
  });
};
