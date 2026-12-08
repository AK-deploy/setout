import { useSyncExternalStore } from 'react';
import { forget, recall, remember } from './session';

/**
 * Sun mode (docs/DESIGN.md 6.9): a high-contrast set of token values, switched on by the person and by nothing else.
 * It is `data-contrast="high"` on <html>, kept in this browser's local storage so it survives a reload. Nothing here
 * reads ambient light, and `prefers-contrast: more` only shows a suggestion (SunHint); it never switches the mode.
 *
 * The store is module-level so the switch in the top bar, the hint and the design page agree without a provider.
 * The saved choice is applied when this module is first imported, before React paints.
 */
const KEY = 'contrast';
const listeners = new Set<() => void>();

function readStored(): boolean {
  return recall<string>(KEY) === 'high';
}

let on = typeof window !== 'undefined' ? readStored() : false;

function apply() {
  if (typeof document === 'undefined') return;
  if (on) document.documentElement.setAttribute('data-contrast', 'high');
  else document.documentElement.removeAttribute('data-contrast');
}
apply();

export function isSun(): boolean {
  return on;
}

export function setSun(next: boolean) {
  if (next === on) return;
  on = next;
  if (next) remember(KEY, 'high');
  else forget(KEY);
  apply();
  for (const l of listeners) l();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSun(): [boolean, (next: boolean) => void] {
  const value = useSyncExternalStore(subscribe, isSun, () => false);
  return [value, setSun];
}
