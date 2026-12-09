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
  /** The kit's state message announced as an alert: the offline state and the server state (web/src/ui/kit/State.tsx). */
  alert: 'section.state[role="alert"]',
  /** The kit's loading state: busy while the page is not ready. */
  busy: 'section.state[aria-busy="true"]',
  /** What a check in progress says, announced as a status (web/src/ui/capture/WaitBand.tsx). */
  waitStatus: 'p.cap-wait[role="status"]',
  /** The one heading of the repair page of the scoreboard (web/src/ui/Scoreboard.tsx). */
  repairLead: 'h1.sb-lead',
  /** The heading of one finding on a phone: the name of the element (web/src/ui/result/FindingBody.tsx). */
  findingName: '.f-top h1.name',
} as const;
