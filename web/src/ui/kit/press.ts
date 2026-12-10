/**
 * The pressed look of a key.
 *
 * A press swaps ink and paper in ONE step (`.key:active, .key.is-down` in system.css). There is no transition:
 * a fade would pass through grey. A real press is shorter than a frame on a fast phone, so the class `is-down`
 * keeps the pressed look for PRESS_HOLD_MS and a short touch is seen. One listener serves every `.key` of the
 * page, also one a screen writes by hand; it only adds and removes a class. It is the design's own behaviour
 * (mocks/mock.js, 'a pressed key answers at once'). App installs it once (F-21); a screen does not add another.
 */

/** How long a pressed key keeps its pressed look, so that a short touch is seen (SPEC section 5, M12). */
export const PRESS_HOLD_MS = 140;

/** The key under a press: the nearest `.key` of the event's target, or null. */
export function pressedKey(target: unknown): Element | null {
  const el = target as { closest?: (selector: string) => Element | null } | null;
  return el && typeof el.closest === 'function' ? el.closest('.key') : null;
}

/**
 * One listener for a whole document: a pressed key takes the class `is-down` at once and keeps it for
 * PRESS_HOLD_MS. Returns the function that removes the listener.
 */
export function holdPress(
  doc: Pick<Document, 'addEventListener' | 'removeEventListener'> = document,
  wait: (fn: () => void, ms: number) => unknown = setTimeout,
): () => void {
  const down = (e: Event) => {
    const key = pressedKey(e.target);
    if (!key) return;
    key.classList.add('is-down');
    wait(() => key.classList.remove('is-down'), PRESS_HOLD_MS);
  };
  doc.addEventListener('pointerdown', down);
  return () => doc.removeEventListener('pointerdown', down);
}
