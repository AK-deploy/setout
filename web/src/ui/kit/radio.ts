import type { KeyboardEvent } from 'react';

/** Where a radio group goes for a key: ArrowRight and ArrowDown to the next cell, ArrowLeft and ArrowUp to the one before, round the ends; Home to the first, End to the last; undefined for any other key. */
export function radioStep(index: number, count: number, key: string): number | undefined {
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return (index + 1) % count;
    case 'ArrowLeft':
    case 'ArrowUp':
      return (index - 1 + count) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return undefined;
  }
}

/** The key handler of a radio group: the arrow keys, Home and End choose the cell they reach and move the focus to it. A value that is none of the values (nothing chosen yet) is entered at the first cell going forward and the last going back. */
export function radioKeys<V>(values: readonly V[], value: V, onChange: (value: V) => void): (e: KeyboardEvent<HTMLElement>) => void {
  return (e) => {
    if (values.length === 0) return;
    const at = values.indexOf(value);
    let next: number | undefined;
    if (at === -1) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'Home') next = 0;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'End') next = values.length - 1;
    } else {
      next = radioStep(at, values.length, e.key);
    }
    if (next === undefined) return;
    e.preventDefault();
    onChange(values[next] as V);
    e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
  };
}
