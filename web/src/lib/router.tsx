import { type AnchorHTMLAttributes, type MouseEvent, useEffect, useMemo, useState, useSyncExternalStore } from 'react';

export type Route =
  | { page: 'home' }
  | { page: 'site' }
  | { page: 'live'; project: string; anchor: string }
  | { page: 'model'; project: string }
  | { page: 'checks' }
  | { page: 'check'; id: string }
  | { page: 'new' }
  | { page: 'sheets'; project: string }
  | { page: 'privacy' }
  | { page: 'units'; project: string; anchor: string }
  | { page: 'unit'; id: string }
  | { page: 'records'; project: string }
  | { page: 'scoreboard' }
  | { page: 'design' }
  | { page: 'lost' };

const SLUG = /^[A-Za-z0-9_-]{1,64}$/;

export function parseRoute(pathname: string): Route {
  const parts = pathname.split('/').filter(Boolean).map(decodeURIComponent);
  const ok = (...values: (string | undefined)[]) => values.every((v) => v !== undefined && SLUG.test(v));
  const [a, b, c] = parts;
  if (parts.length === 0) return { page: 'home' };
  if (a === 'site' && parts.length === 1) return { page: 'site' };
  if (a === 'a' && parts.length === 3 && ok(b, c)) return { page: 'live', project: b as string, anchor: c as string };
  if (a === 'model' && parts.length === 2 && ok(b)) return { page: 'model', project: b as string };
  if (a === 'checks' && parts.length === 1) return { page: 'checks' };
  if (a === 'checks' && parts.length === 2 && ok(b)) return { page: 'check', id: b as string };
  if (a === 'new' && parts.length === 1) return { page: 'new' };
  if (a === 'sheets' && parts.length === 2 && ok(b)) return { page: 'sheets', project: b as string };
  if (a === 'privacy' && parts.length === 1) return { page: 'privacy' };
  if (a === 'units' && parts.length === 3 && ok(b, c)) return { page: 'units', project: b as string, anchor: c as string };
  if (a === 'unit' && parts.length === 2 && ok(b)) return { page: 'unit', id: b as string };
  if (a === 'records' && parts.length === 2 && ok(b)) return { page: 'records', project: b as string };
  if (a === 'scoreboard' && parts.length === 1) return { page: 'scoreboard' };
  // The design preview exists in development only. In a production build this condition is the constant false, the
  // branch is removed and the page has no route (docs/DESIGN.md section 8).
  if (import.meta.env.DEV && a === 'design' && parts.length === 1) return { page: 'design' };
  return { page: 'lost' };
}

const listeners = new Set<() => void>();

/** Every path a screen links to, built in one place. Arguments are passed through encodeURIComponent. */
export const paths = {
  home: '/',
  site: '/site',
  live: (project: string, anchor: string) => `/a/${encodeURIComponent(project)}/${encodeURIComponent(anchor)}`,
  model: (project: string) => `/model/${encodeURIComponent(project)}`,
  checks: '/checks',
  check: (id: string) => `/checks/${encodeURIComponent(id)}`,
  newProject: '/new',
  sheets: (project: string) => `/sheets/${encodeURIComponent(project)}`,
  settings: '/privacy',
  units: (project: string, anchor: string) => `/units/${encodeURIComponent(project)}/${encodeURIComponent(anchor)}`,
  unit: (id: string) => `/unit/${encodeURIComponent(id)}`,
  records: (project: string) => `/records/${encodeURIComponent(project)}`,
  scoreboard: '/scoreboard',
} as const;

/** The path with the defined parameters as a query string, in the order given; unchanged when none is defined. */
export function withQuery(path: string, params: Readonly<Record<string, string | number | undefined>>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) query.append(key, String(value));
  }
  const text = query.toString();
  return text === '' ? path : `${path}?${text}`;
}

export function navigate(to: string, replace = false, keepScroll = false) {
  if (replace) history.replaceState(null, '', to);
  else history.pushState(null, '', to);
  for (const l of listeners) l();
  if (!keepScroll) window.scrollTo(0, 0);
}

function subscribeToAddress(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener('popstate', onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener('popstate', onChange);
  };
}

/** The query of the address, for a state that belongs in the address (for example ?n=19, the open finding). */
export function useQuery(): URLSearchParams {
  const search = useSyncExternalStore(subscribeToAddress, () => location.search);
  return useMemo(() => new URLSearchParams(search), [search]);
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(location.pathname));
  useEffect(() => {
    const update = () => setRoute(parseRoute(location.pathname));
    listeners.add(update);
    window.addEventListener('popstate', update);
    return () => {
      listeners.delete(update);
      window.removeEventListener('popstate', update);
    };
  }, []);
  return route;
}

/** A real link that the app handles itself for plain left clicks. */
export function Link({ to, onClick, ...rest }: { to: string } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  const click = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(to);
  };
  return <a href={to} onClick={click} {...rest} />;
}
