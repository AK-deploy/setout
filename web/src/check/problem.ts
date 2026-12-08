import { ApiFailure } from '../lib/api';

/** The person stopped waiting for a check that was already sent. The server may still finish it. */
export class CheckStopped extends Error {
  constructor() {
    super('Stopped waiting.');
    this.name = 'CheckStopped';
  }
}

/** The browser could not turn a canvas into a JPEG, so nothing was sent. */
export class EncodeError extends Error {
  constructor() {
    super('This browser could not encode the picture.');
    this.name = 'EncodeError';
  }
}

export type CameraRefusal = 'not_allowed' | 'no_camera' | 'unsupported' | 'no_picture' | 'failed';

/** The camera would not start, or started and gave no picture. */
export class CameraRefused extends Error {
  constructor(readonly reason: CameraRefusal) {
    super(reason);
    this.name = 'CameraRefused';
  }
}

export function cameraRefusal(error: unknown): CameraRefusal {
  if (error instanceof CameraRefused) return error.reason;
  const name = typeof error === 'object' && error !== null ? (error as { name?: unknown }).name : undefined;
  if (name === 'NotAllowedError') return 'not_allowed';
  if (name === 'NotFoundError') return 'no_camera';
  return 'failed';
}

export type Unsent = 'not_locked' | 'nothing_in_view' | 'cannot_encode';

/** The `error` codes the server gives when the model could not answer. */
export const MODEL_CODES = ['model_busy', 'model_timeout', 'budget_reached', 'model_refused', 'model_billing', 'model_auth', 'model_invalid', 'model_incomplete', 'no_model'] as const;

/**
 * Everything that can keep a check from giving a result.
 * - unsent: nothing left the phone.
 * - stopped: the person stopped waiting and the server may still finish.
 * - lost: no answer came back (the request may have left).
 * - refused: the server answered and will not use this photo or request (a 4xx).
 * - limit: the hourly or daily allowance (429).
 * - model: the model could not answer (typed by the provider).
 * - server: any other 5xx.
 * - failed: anything else, shown with its own sentence.
 */
export type CheckProblem =
  | { kind: 'unsent'; reason: Unsent }
  | { kind: 'stopped' }
  | { kind: 'lost' }
  | { kind: 'refused'; code: string; message: string }
  | { kind: 'limit'; code: string; message: string; retryAfterSeconds?: number }
  | { kind: 'model'; code: string; message: string }
  | { kind: 'server'; status: number; message: string }
  | { kind: 'failed'; message?: string };

const modelCodes: readonly string[] = MODEL_CODES;

export function problemOf(error: unknown): CheckProblem {
  if (error instanceof CheckStopped) return { kind: 'stopped' };
  if (error instanceof EncodeError) return { kind: 'unsent', reason: 'cannot_encode' };
  if (error instanceof ApiFailure) {
    if (error.status === 0 || error.code === 'offline') return { kind: 'lost' };
    if (error.status === 429) {
      return error.retryAfterSeconds === undefined
        ? { kind: 'limit', code: error.code, message: error.message }
        : { kind: 'limit', code: error.code, message: error.message, retryAfterSeconds: error.retryAfterSeconds };
    }
    if (modelCodes.includes(error.code)) return { kind: 'model', code: error.code, message: error.message };
    if (error.status >= 400 && error.status <= 499) return { kind: 'refused', code: error.code, message: error.message };
    return { kind: 'server', status: error.status, message: error.message };
  }
  if (error instanceof Error) return { kind: 'failed', message: error.message };
  return { kind: 'failed' };
}
