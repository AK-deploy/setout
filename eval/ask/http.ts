// Ask a build over HTTP. Nothing is retried here: a stop goes back to the runner.
import { randomUUID } from 'node:crypto';
import type { CheckRun } from '../../shared/api.js';
import { DEMO_PROJECT_ID } from '../../shared/demo.js';
import { PLANT_PROJECT_ID } from '../../shared/place/sample.js';
import { readPlaceAnswer } from '../core/place.js';
import type { Session } from '../core/result.js';
import { ASK_TIMEOUT_MS, classify, type Asked, type Can, type HttpAsker, type Stop } from './asker.js';

type Sent =
  | { kind: 'reply'; status: number; body: unknown; seconds: number }
  | { kind: 'timeout'; seconds: number }
  | Stop;

// Wall clock to a tenth of a second; a request that was sent took some time, so never 0.
const oneDecimal = (ms: number) => Math.max(0.1, Math.round(ms / 100) / 10);

function isTimeout(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { name?: unknown }).name === 'TimeoutError';
}

function asRecord(body: unknown): { error?: string; message?: string; retryAfterSeconds?: number } {
  return typeof body === 'object' && body !== null ? (body as Record<string, never>) : {};
}

export function httpAsker(url: string, options: { timeoutMs?: number; fetch?: typeof fetch } = {}): HttpAsker {
  const doFetch = options.fetch ?? fetch;
  const timeoutMs = options.timeoutMs ?? ASK_TIMEOUT_MS;

  // One request, a new session each time, so no case sees another's data.
  async function send(path: string, init: { method: 'GET' | 'POST'; body?: FormData }): Promise<Sent> {
    const started = performance.now();
    try {
      const res = await doFetch(`${url}${path}`, {
        method: init.method,
        ...(init.body ? { body: init.body } : {}),
        headers: { 'x-session': randomUUID() },
        signal: AbortSignal.timeout(timeoutMs),
      });
      const text = await res.text();
      let body: unknown;
      try {
        body = text === '' ? undefined : JSON.parse(text);
      } catch {
        body = undefined;
      }
      return { kind: 'reply', status: res.status, body, seconds: oneDecimal(performance.now() - started) };
    } catch (err) {
      const seconds = oneDecimal(performance.now() - started);
      if (isTimeout(err)) return { kind: 'timeout', seconds };
      return { kind: 'stop', why: 'unreachable', message: `The server at ${url} cannot be reached.` };
    }
  }

  function form(picture: Buffer, meta: unknown): FormData {
    const f = new FormData();
    f.set('photo', new Blob([new Uint8Array(picture)], { type: 'image/jpeg' }), 'photo.jpg');
    f.set('meta', JSON.stringify(meta));
    return f;
  }

  async function ask<T>(path: string, body: FormData, read: (body: unknown) => T | undefined, shape: string): Promise<Asked<T>> {
    const sent = await send(path, { method: 'POST', body });
    if (sent.kind === 'stop') return sent;
    if (sent.kind === 'timeout') return { kind: 'broke', seconds: sent.seconds, message: `No answer in ${sent.seconds} s.` };
    if (sent.status >= 200 && sent.status < 300) {
      const value = read(sent.body);
      if (value === undefined) return { kind: 'broke', seconds: sent.seconds, httpStatus: sent.status, message: shape };
      return { kind: 'answer', value, raw: sent.body, seconds: sent.seconds };
    }
    const sorted = classify(sent.status, asRecord(sent.body));
    if (sorted.kind === 'stop') return sorted;
    return { ...sorted, seconds: sent.seconds };
  }

  return {
    async health() {
      const sent = await send('/api/health', { method: 'GET' });
      if (sent.kind === 'stop') return sent;
      if (sent.kind === 'timeout') return { kind: 'stop', why: 'unreachable', message: `The server at ${url} gave no health in ${sent.seconds} s.` };
      const b = asRecord(sent.body) as Record<string, unknown>;
      if (sent.status < 200 || sent.status >= 300 || typeof b.version !== 'string' || typeof b.mode !== 'string' || typeof b.model !== 'string') {
        return { kind: 'stop', why: 'unreachable', message: `The server at ${url} did not give a health the way a build does (status ${sent.status}).` };
      }
      // The commit is given as the server gave it: null when the key is absent (an older build).
      const given: Session['health'] & { commit: string | null } = {
        version: b.version,
        commit: typeof b.commit === 'string' ? b.commit : null,
        mode: b.mode,
        model: b.model,
        ...(typeof b.provider === 'string' ? { provider: b.provider } : {}),
      };
      return given;
    },

    async canAskPlace(): Promise<Can> {
      const sent = await send('/api/place', { method: 'POST' });
      if (sent.kind === 'stop') return sent;
      if (sent.kind === 'timeout') return { kind: 'stop', why: 'unreachable', message: `The server at ${url} gave no answer in ${sent.seconds} s.` };
      const sorted = classify(sent.status, asRecord(sent.body));
      if (sorted.kind === 'stop') return sorted;
      if (sent.status === 404 && sorted.error === 'not_found') return { can: false, why: 'This build has no POST /api/place.' };
      // A build that has the route refuses the empty request with another code.
      return { can: true };
    },

    structure(picture) {
      return ask(
        '/api/photo-checks',
        form(picture, { projectId: DEMO_PROJECT_ID }),
        (body) => {
          const r = typeof body === 'object' && body !== null ? (body as { run?: unknown }).run : undefined;
          if (typeof r !== 'object' || r === null) return undefined;
          const x = r as { findings?: unknown; model?: unknown };
          return Array.isArray(x.findings) && typeof x.model === 'string' ? (r as CheckRun) : undefined;
        },
        'The answer has not the shape of a check.',
      );
    },

    place(picture, aim) {
      return ask(
        '/api/place',
        form(picture, { projectId: PLANT_PROJECT_ID, ...(aim ? { aim } : {}) }),
        readPlaceAnswer,
        'The answer has not the shape of a place.',
      );
    },
  };
}
