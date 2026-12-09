import { MAX_MARKS } from '../../../../shared/api';
import { isRealDay } from '../../../../shared/day';
import { paths, withQuery } from '../../lib/router';

/** The addresses of the issue, the sent state and the day report. They are states of the two check routes, read with useQuery() by the screen that owns the route. */
export const sendingLinks = {
  issue: (runId: string, n: number) => withQuery(paths.check(runId), { n, issue: 1 }),
  sent: (runId: string, n: number) => withQuery(paths.check(runId), { n, sent: 1 }),
  finding: (runId: string, n: number) => withQuery(paths.check(runId), { n }),
  report: (projectId: string, day?: string) => withQuery(paths.checks, { report: projectId, day }),
} as const;

export interface CheckSending {
  view: 'issue' | 'sent';
  n: number;
}

/** Which of the two pages of one finding the address asks for, or undefined when it asks for neither. */
export function checkSending(query: URLSearchParams): CheckSending | undefined {
  const n = Number(query.get('n'));
  if (!Number.isInteger(n) || n < 1 || n > MAX_MARKS) return undefined;
  if (query.get('sent') === '1') return { view: 'sent', n };
  if (query.get('issue') === '1') return { view: 'issue', n };
  return undefined;
}

/** The day report the address asks for, or undefined. The day is passed on only when it is a real calendar day; otherwise the page uses today. */
export function reportAsked(query: URLSearchParams): { projectId: string; day?: string } | undefined {
  const projectId = query.get('report');
  if (projectId === null || !/^[A-Za-z0-9_-]{1,64}$/.test(projectId)) return undefined;
  const day = query.get('day');
  return day !== null && isRealDay(day) ? { projectId, day } : { projectId };
}
