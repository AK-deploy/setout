import type { Answer, ApiError, CheckMeta, CheckRun, Health, Issue, IssueFields, Limits, ModelFailure, ProjectCreate, Report } from '../../../shared/api';
import type { Decision } from '../../../shared/findings';
import type { DrawingReading } from '../../../shared/reading';
import type { Project } from '../../../shared/types';
import { sessionId } from './session';

/** A request the server refused, or that never reached it. `message` is ready to show. */
export class ApiFailure extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
  }
}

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

const json = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export const api = {
  health: () => call<Health>('/api/health'),
  limits: () => call<Limits>('/api/limits'),
  project: (id: string) => call<Project>(`/api/projects/${encodeURIComponent(id)}`),
  createProject: (input: ProjectCreate) => call<Project>('/api/projects', json(input)),
  readDrawing(file: Blob) {
    const form = new FormData();
    form.set('drawing', file, 'drawing');
    return call<{ reading: DrawingReading; model: string; seconds: number; costInr: number }>('/api/drawings/read', { method: 'POST', body: form });
  },
  check(meta: CheckMeta, pictures: { photo: Blob; design: Blob }, signal?: AbortSignal) {
    const form = new FormData();
    form.set('meta', JSON.stringify(meta));
    form.set('photo', pictures.photo, 'photo.jpg');
    form.set('design', pictures.design, 'design.jpg');
    return call<CheckRun>('/api/checks', { method: 'POST', body: form, ...(signal ? { signal } : {}) });
  },
  checks: () => call<{ checks: CheckRun[] }>('/api/checks').then((r) => r.checks),
  run: (id: string) => call<CheckRun>(`/api/checks/${encodeURIComponent(id)}`),
  record: (id: string, n: number) => call<Record<string, unknown>>(`/api/checks/${encodeURIComponent(id)}/findings/${n}/record`),
  decide: (id: string, n: number, verdict: Decision['verdict'], note?: string) =>
    call<CheckRun>(`/api/checks/${encodeURIComponent(id)}/findings/${n}/decision`, json({ verdict, ...(note ? { note } : {}) })),
  undoDecision: (id: string, n: number) => call<CheckRun>(`/api/checks/${encodeURIComponent(id)}/findings/${n}/decision`, { method: 'DELETE' }),
  photoCheck(meta: { projectId: string; anchorId?: string; scope?: string; storey?: number | 'all'; horizontalFovDeg?: number }, photo: Blob, signal?: AbortSignal) {
    const form = new FormData();
    form.set('meta', JSON.stringify(meta));
    form.set('photo', photo, 'photo.jpg');
    return call<{ run: CheckRun }>('/api/photo-checks', { method: 'POST', body: form, ...(signal ? { signal } : {}) });
  },
  draftIssue: (runId: string, n: number, language: string) =>
    call<{ draft: IssueFields; by: 'model' | 'template'; model: string; language: string; failure?: ModelFailure }>('/api/issues/draft', json({ runId, n, language })),
  saveIssue: (body: IssueFields & { runId: string; n: number; language: string; assignee?: string }) => call<Issue>('/api/issues', json(body)),
  issues: () => call<{ issues: Issue[] }>('/api/issues').then((r) => r.issues),
  report: (body: { projectId: string; language: string; day: string; tzOffsetMinutes: number; weather?: string; labour?: string }) =>
    call<{
      report: Report;
      by: 'model' | 'template';
      model: string;
      facts: { checks: number; elements: number; matched: number; unsure: number; needPerson: number; notAssessed: number; noDifference: number; virtualChecks: number };
      project: string;
      day: string;
      language: string;
      withoutModel: number;
      failure?: ModelFailure;
    }>(
      '/api/report',
      json(body),
    ),
  ask: (projectId: string, elementId: string, question: string, language: string) =>
    call<Answer & { by: string; model: string }>('/api/ask', json({ projectId, elementId, question, language })),
  erase: () => call<{ erased: number; checks: number; issues: number }>('/api/session', { method: 'DELETE' }),
  /** A stored picture, fetched with the session header and handed back as an object URL. */
  async image(path: string): Promise<string> {
    const res = await fetch(path, { headers: { 'x-session': sessionId() } });
    if (!res.ok) throw new ApiFailure('The picture could not be loaded.', res.status, 'no_image');
    return URL.createObjectURL(await res.blob());
  },
};
