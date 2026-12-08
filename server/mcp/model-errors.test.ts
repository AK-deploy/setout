import { afterEach, describe, expect, it } from 'vitest';
import { MODEL_OUTCOMES, type ModelOutcome } from '../../shared/api.js';
import { ModelCallError } from '../ai/provider.js';
import { ERROR_CODES, ErrorSchema } from './schemas.js';
import { type Rig, call, rig, scripted, firstAnswers } from './testing.js';

process.env.NODE_ENV = 'test';

let open: Rig | undefined;
afterEach(async () => {
  await open?.close();
  open = undefined;
});

const CODES: Record<ModelOutcome, string> = {
  busy: 'model_busy',
  timeout: 'model_timeout',
  budget_reached: 'budget_reached',
  refused: 'model_refused',
  billing: 'model_billing',
  auth: 'model_auth',
  invalid: 'model_invalid',
  incomplete: 'model_incomplete',
};

const ASK = { project_id: 'shanti-a', element_id: 'COL-S0-C2', question: 'What concrete grade?' };

describe('typed model failures leave a tool as a code', () => {
  it.each(MODEL_OUTCOMES)('%s', async (outcome) => {
    open = await rig({ provider: scripted(firstAnswers(), () => new ModelCallError(outcome, `message of ${outcome}`)) });
    const { isError, data } = await call(open.client, 'ask_element', ASK);
    expect(isError).toBe(true);
    if (outcome === 'busy') {
      expect(data.error).toEqual({ code: 'model_busy', message: 'The AI model is busy. Try again in a minute.', retry_after_seconds: 60 });
    } else {
      expect(data.error).toEqual({ code: CODES[outcome], message: `message of ${outcome}` });
      expect('retry_after_seconds' in data.error).toBe(false);
    }
  });

  it('a thrown plain Error is still server_error', async () => {
    open = await rig({ provider: scripted(firstAnswers(), () => new Error('boom')) });
    const { isError, data } = await call(open.client, 'ask_element', ASK);
    expect(isError).toBe(true);
    expect(data.error.code).toBe('server_error');
  });

  it('the wire schema lists every new code', () => {
    for (const code of Object.values(CODES)) {
      expect(ERROR_CODES).toContain(code);
      expect(ErrorSchema.parse({ code, message: 'x' }).code).toBe(code);
    }
  });
});
