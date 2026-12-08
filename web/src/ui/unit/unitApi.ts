import type { ApiError } from '../../../../shared/api';
import type { AimAt } from '../../../../shared/place/place';
import type { BuyerRecords, LinkReport } from '../../../../shared/records';
import type { UnitCheck } from '../../../../shared/unit/types';
import type { Result } from '../../../../server/mcp/schemas';
import { ApiFailure } from '../../lib/api';
import { sessionId } from '../../lib/session';

/** What a unit check is asked about: the project, the sheet if one is named, the aim point, what it is aimed at, the place carried from a photo before. */
export interface UnitMeta {
  projectId: string;
  anchorId?: string;
  aim?: [number, number];
  aimAt?: AimAt;
  carry?: string;
}

/** The answer of one stored unit check exactly as the tool `check_unit_here` returns it. */
export type UnitToolResult = Result<'check_unit_here'>;

/** `GET /api/projects/:id/records`. The same shape as server/photo/route.ts's ProjectRecordsResponse, from the shared types so the page need not load the server's files. */
export interface ProjectRecordsResponse {
  projectId: string;
  sample: boolean;
  source: string;
  records: BuyerRecords;
  report: LinkReport;
}

export type DecisionAbout = 'answer' | 'drop_off_not_free';

/** The behaviour of web/src/lib/api.ts's own call: the session header, the server's message on a refusal, a typed failure when the network is down. */
async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { ...init, headers: { 'x-session': sessionId(), ...(init.headers ?? {}) } });
  } catch {
    throw new ApiFailure('No connection. Check the network and try again.', 0, 'offline');
  }
  if (!res.ok) {
    let body: Partial<ApiError> = {};
    try {
      body = (await res.json()) as ApiError;
    } catch {
      // A proxy error page, not our JSON.
    }
    throw new ApiFailure(body.message ?? `The server answered ${res.status}.`, res.status, body.error ?? 'error', body.retryAfterSeconds);
  }
  return (await res.json()) as T;
}

const enc = encodeURIComponent;

/** A picture stored with a unit check: 'photo' or 'plate'. */
export const unitImagePath = (id: string, name: 'photo' | 'plate'): string => `/api/unit-checks/${enc(id)}/image/${name}`;

export const unitApi = {
  check(photo: Blob, meta: UnitMeta, signal?: AbortSignal) {
    const form = new FormData();
    form.set('photo', photo, 'photo.jpg');
    form.set('meta', JSON.stringify(meta));
    return call<UnitCheck>('/api/unit-checks', { method: 'POST', body: form, ...(signal ? { signal } : {}) });
  },
  get: (id: string) => call<UnitCheck>(`/api/unit-checks/${enc(id)}`),
  list: () => call<{ checks: UnitCheck[] }>('/api/unit-checks').then((r) => r.checks),
  toolResult: (id: string) => call<UnitToolResult>(`/api/unit-checks/${enc(id)}/tool-result`),
  decide: (id: string, verdict: 'confirmed' | 'dismissed', about: DecisionAbout = 'answer') =>
    call<UnitCheck>(`/api/unit-checks/${enc(id)}/decision`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ verdict, about }) }),
  undo: (id: string, about: DecisionAbout = 'answer') => call<UnitCheck>(`/api/unit-checks/${enc(id)}/decision?about=${enc(about)}`, { method: 'DELETE' }),
  records: (projectId: string) => call<ProjectRecordsResponse>(`/api/projects/${enc(projectId)}/records`),
};
