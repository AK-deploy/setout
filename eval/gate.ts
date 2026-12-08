// The Friday gate line (measurement.md, section 7), worked out from one result file of r2-start on the open table stills.
// Pure text: nothing is read or written here. The decision is typed by the coder after the owner has spoken.
import type { ResultFile } from './core/result.js';
import { tallyPlacement } from './core/tally.js';

export interface Gate {
  /** One line for eval/GATE.md. It ends in "Decision: " and the coder finishes it with the owner's words. */
  line: string;
  /** Right pad in at least 9 of 10 answered. False when nothing was answered. */
  met: boolean;
  /** What the coder says to the owner when the gate is missed. */
  ask?: string;
}

/** Only the cases whose true place is a pad count, because the first version always names the nearest pad. */
export function gateLine(file: ResultFile, day: string): Gate {
  const t = tallyPlacement(file.cases, 'pads');
  const met = t.answered > 0 && t.right * 10 >= t.answered * 9;
  const line =
    `${day}: r2-start on the open table stills whose true place is a pad: ` +
    `right pad ${t.right} of ${t.answered} answered; Cannot place ${t.cannotPlace} of ${t.cases} cases. ` +
    `Gate, 9 of 10 answered: ${met ? 'met' : 'missed'}. Decision: `;
  if (met) return { line, met };
  return {
    line,
    met,
    ask: `The open stills gave the right pad in ${t.right} of ${t.answered} answered. That is below the gate. Do we continue with place by position, or run the scoreboard-only plan on the same photographs?`,
  };
}
