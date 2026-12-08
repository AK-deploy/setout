import { type AnchorHTMLAttributes, type MouseEvent, useEffect, useState } from 'react';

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
  // The design preview exists in development only. In a production build this condition is the constant false, the
  // branch is removed and the page has no route (docs/DESIGN.md section 8).
  if (import.meta.env.DEV && a === 'design' && parts.length === 1) return { page: 'design' };
  return { page: 'lost' };
}

const listeners = new Set<() => void>();

export function navigate(to: string, replace = false) {
  if (replace) history.replaceState(null, '', to);
  else history.pushState(null, '', to);
  for (const l of listeners) l();
  window.scrollTo(0, 0);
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
