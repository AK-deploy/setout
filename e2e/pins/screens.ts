import type { Pin } from '../words';

/**
 * The words and selectors that only the list of screens and its accessibility tests need (screens.ts, a11y.e2e.ts). Every other
 * word a screen is opened by (a button, a heading) is the one the test of that screen already pins in its own file under e2e/pins/.
 *
 * No word is new here: the list names no sentence of its own. `W` is empty on purpose, so that nothing in this file can drift from
 * the pins of the screens it opens.
 */
export const W = {} as const satisfies Record<string, Pin>;

export const S = {
  /** The kit's state message announced as an alert: the offline state, the server state and a refused photograph (web/src/ui/kit/State.tsx, web/src/ui/capture/ProblemBody.tsx). */
  alert: 'section.state[role="alert"]',
  /** The kit's loading state: busy while the page is not ready. */
  busy: 'section.state[aria-busy="true"]',
  /** The status element of the virtual site's wait: a screen reader's line, no visible word (web/src/ui/capture/PlumbWait.tsx). */
  waitStatus: '.wait[role="status"]',
  /** The one heading of the repair page of the scoreboard (web/src/ui/Scoreboard.tsx). */
  repairLead: 'h1.sb-lead',
} as const;
