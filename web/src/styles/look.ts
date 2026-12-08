import { useSyncExternalStore } from 'react';

/**
 * The look gate. Two stylesheets travel in the bundle, the old one and the new one, and exactly one of them is
 * switched on at a time. A page that renders a kit page (PhonePage or WidePage) claims the new look while it is
 * mounted; every other page gets the old one. Deleted with the old sheet in task F19.
 */
export type Look = 'old' | 'new';

let claims = 0;
let oldStyle: HTMLStyleElement | null = null;
let newStyle: HTMLStyleElement | null = null;
const listeners = new Set<() => void>();

export function getLook(): Look {
  return claims > 0 ? 'new' : 'old';
}

function apply(): void {
  if (typeof document === 'undefined') return;
  const look = getLook();
  if (oldStyle) oldStyle.media = look === 'old' ? 'all' : 'not all';
  if (newStyle) newStyle.media = look === 'new' ? 'all' : 'not all';
  document.documentElement.dataset.look = look;
}

function changed(): void {
  apply();
  for (const listener of [...listeners]) listener();
}

/**
 * Makes the two style elements once and switches the right one on. They go at the start of the head, old first,
 * with prepend and not append: every area sheet, whether it is in the entry stylesheet or loaded later with its
 * page, must come after system.css in the cascade, as it does in the reference pages and as it will after F19
 * imports system.css first.
 */
export function mountLooks(sheets: { old: string; next: string }): void {
  if (typeof document === 'undefined') return;
  if (oldStyle || newStyle) return;
  oldStyle = document.createElement('style');
  oldStyle.dataset.look = 'old';
  oldStyle.textContent = sheets.old;
  newStyle = document.createElement('style');
  newStyle.dataset.look = 'new';
  newStyle.textContent = sheets.next;
  document.head.prepend(oldStyle, newStyle);
  apply();
}

/** Counts one mounted kit page. The returned release counts only the first time it is called. */
export function claimNewLook(): () => void {
  claims += 1;
  changed();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    claims -= 1;
    changed();
  };
}

export function subscribeLook(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useLook(): Look {
  return useSyncExternalStore(subscribeLook, getLook, () => 'old');
}
