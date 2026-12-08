// What it means to ask a build one question: an answer, a broken case with its reason, or a stop.
// Types and the rule that sorts a refusal. No `node:` import, no request is sent from here.
import type { CheckRun } from '../../shared/api.js';
import type { PlaceAnswer } from '../../shared/place/place.js';
import type { PlateAnswer } from '../core/plate.js';
import type { Session, StopWhy } from '../core/result.js';

/** The build cannot be asked now. The case is not recorded and is run when the same command is given again. */
export type Stop = {
  kind: 'stop';
  why: Exclude<StopWhy, 'done' | 'limit'>;
  message: string;
  retryAfterSeconds?: number;
};

export type Asked<T> =
  | { kind: 'answer'; value: T; raw: unknown; seconds: number }
  | { kind: 'broke'; seconds: number; httpStatus?: number; error?: string; message: string }
  | Stop;

export type Can = { can: true } | { can: false; why: string } | Stop;

export interface Asker {
  health(): Promise<Session['health'] | Stop>;
  canAskPlace(): Promise<Can>;
  canAskPlate(): Promise<Can>;
  structure(picture: Buffer): Promise<Asked<CheckRun>>;
  place(picture: Buffer, aim?: [number, number]): Promise<Asked<PlaceAnswer>>;
  plate(picture: Buffer): Promise<Asked<PlateAnswer>>;
  close(): Promise<void>;
}

/** Seconds a build is given for one answer. */
export const ASK_TIMEOUT_MS = 300_000;

/** The two roads are written in two files and joined by the asker of the next task. */
export type HttpAsker = Pick<Asker, 'health' | 'canAskPlace' | 'structure' | 'place'>;
export type PlateAsker = Pick<Asker, 'canAskPlate' | 'plate' | 'close'>;

// A body whose `error` is one of these says the build could not be asked, not that it failed on the case.
const STOPS: Record<string, Stop['why']> = {
  model_busy: 'model_busy',
  budget_reached: 'budget_reached',
  model_billing: 'model_billing',
  model_auth: 'model_auth',
  no_model: 'no_model',
  too_many: 'too_many',
  daily_cap: 'daily_cap',
  no_session: 'no_session',
};

/**
 * Sort a refusal. A stop: the build could not be asked now. Broke: the build failed on this case
 * (model_timeout, model_refused, model_invalid, model_incomplete, bad_photo, no_code, pose_unreliable,
 * server_error and the rest), which is recorded and never asked twice.
 */
export function classify(
  status: number,
  body: { error?: string; message?: string; retryAfterSeconds?: number },
): Stop | { kind: 'broke'; httpStatus: number; error?: string; message: string } {
  const error = typeof body.error === 'string' && body.error !== '' ? body.error : undefined;
  const message =
    typeof body.message === 'string' && body.message !== ''
      ? body.message
      : `The server answered ${status}${error ? ` ${error}` : ''}.`;
  const why = error !== undefined && Object.hasOwn(STOPS, error) ? STOPS[error] : undefined;
  if (why !== undefined) {
    const retry = typeof body.retryAfterSeconds === 'number' ? { retryAfterSeconds: body.retryAfterSeconds } : {};
    return { kind: 'stop', why, message, ...retry };
  }
  if (error === undefined && (status === 502 || status === 503 || status === 504)) {
    return { kind: 'stop', why: 'unreachable', message: `The server answered ${status} and no reason; it may still be starting.` };
  }
  return { kind: 'broke', httpStatus: status, ...(error !== undefined ? { error } : {}), message };
}
