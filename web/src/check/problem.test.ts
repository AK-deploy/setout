import { describe, expect, it } from 'vitest';
import { ApiFailure } from '../lib/api';
import { CameraRefused, CheckStopped, EncodeError, MODEL_CODES, cameraRefusal, problemOf } from './problem';

describe('problemOf', () => {
  it('stopped', () => {
    expect(problemOf(new CheckStopped())).toEqual({ kind: 'stopped' });
  });

  it('nothing left the phone', () => {
    expect(problemOf(new EncodeError())).toEqual({ kind: 'unsent', reason: 'cannot_encode' });
  });

  it('no answer came back', () => {
    expect(problemOf(new ApiFailure('x', 0, 'offline'))).toEqual({ kind: 'lost' });
  });

  it('a limit', () => {
    const hourly = new ApiFailure('Too many checks from this network in the last hour.', 429, 'too_many', 1200);
    expect(problemOf(hourly)).toEqual({ kind: 'limit', code: 'too_many', message: hourly.message, retryAfterSeconds: 1200 });
    const daily = new ApiFailure('The daily allowance is used.', 429, 'daily_cap');
    const got = problemOf(daily);
    expect(got).toEqual({ kind: 'limit', code: 'daily_cap', message: daily.message });
    expect('retryAfterSeconds' in got).toBe(false);
  });

  it('the model', () => {
    const status: Record<string, number> = { model_busy: 503, model_timeout: 504, budget_reached: 503, model_refused: 422, model_billing: 502, model_auth: 500, model_invalid: 502, model_incomplete: 502, no_model: 503 };
    for (const code of MODEL_CODES) {
      const got = problemOf(new ApiFailure('m', status[code] ?? 503, code));
      expect(got).toEqual({ kind: 'model', code, message: 'm' });
    }
    expect(problemOf(new ApiFailure('m', 422, 'model_refused')).kind).toBe('model');
  });

  it('a refused photo', () => {
    const message = 'No QR sheet was found in the photo. Take it again…';
    expect(problemOf(new ApiFailure(message, 422, 'no_code'))).toEqual({ kind: 'refused', code: 'no_code', message });
    expect(problemOf(new ApiFailure('big', 413, 'too_large')).kind).toBe('refused');
    expect(problemOf(new ApiFailure('none', 404, 'no_project')).kind).toBe('refused');
  });

  it('the server', () => {
    expect(problemOf(new ApiFailure('Something broke.', 500, 'error'))).toEqual({ kind: 'server', status: 500, message: 'Something broke.' });
  });

  it('anything else is shown, not hidden', () => {
    expect(problemOf(new Error('boom'))).toEqual({ kind: 'failed', message: 'boom' });
    expect(problemOf('x')).toEqual({ kind: 'failed' });
  });
});

describe('cameraRefusal', () => {
  it('tells the cases apart', () => {
    expect(cameraRefusal(new CameraRefused('no_picture'))).toBe('no_picture');
    expect(cameraRefusal({ name: 'NotAllowedError' })).toBe('not_allowed');
    expect(cameraRefusal({ name: 'NotFoundError' })).toBe('no_camera');
    expect(cameraRefusal(new Error('x'))).toBe('failed');
  });
});
