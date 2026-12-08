// A measured cell and the list of cases outside the counts, written as text in either language.
// The scoreboard page and the text command both read this, so the two say the same thing. Every sentence is a pair of
// BOARD_WORDS or of shared/words.ts. Pure code, safe in a browser: no `node:` import, nothing from the web kit; the caller
// passes the rupee formatter.
import { WORDS, say, type Lang } from '../../shared/words.js';
import type { Cell, Listed } from './board.js';
import type { Range } from './stats.js';
import { INSIDE_SECONDS } from './structure.js';
import { BOARD_WORDS } from './words.js';

export interface CellFormat {
  rupees(value: number): string;
}

/** More ids than this of one build, set and reason in a row are written as a run. */
const RUN_FROM = 12;

function rangeLine(range: Range, lang: Lang): string {
  switch (range.kind) {
    case 'none':
      return say(BOARD_WORDS.rangeNone, lang);
    case 'at_most':
      return say(BOARD_WORDS.rangeAtMost, lang, { percent: range.percent });
    case 'between':
      return say(BOARD_WORDS.rangeBetween, lang, { low: range.low, high: range.high });
  }
}

const COUNT_WORDS = {
  answered: BOARD_WORDS.countAnswered,
  cases: BOARD_WORDS.countCases,
  planted: BOARD_WORDS.countPlanted,
  sound: BOARD_WORDS.countSound,
} as const;

/**
 * The lines of a measured cell. The three kinds without a number (not measured, could not be asked, not planned) give no
 * line: the caller writes notMeasured, couldNotBeAsked or notRun.
 */
export function cellLines(cell: Cell, lang: Lang, format: CellFormat): string[] {
  switch (cell.kind) {
    case 'not_measured':
    case 'could_not_be_asked':
    case 'not_planned':
      return [];
    case 'count':
      return [say(COUNT_WORDS[cell.of], lang, { k: cell.k, n: cell.n, range: rangeLine(cell.range, lang) })];
    case 'distance':
      return [say(BOARD_WORDS.distance, lang, { median: cell.medianMm.toFixed(1), p95: cell.p95Mm.toFixed(1), n: cell.n })];
    case 'others': {
      const parts: string[] = [];
      // A build with no repaired pass has no answer "not checked".
      if (cell.presenceClaims > 0) parts.push(say(BOARD_WORDS.othersNotChecked, lang, { n: cell.notChecked }));
      parts.push(say(BOARD_WORDS.othersCaught, lang, { n: cell.caught }));
      parts.push(say(BOARD_WORDS.othersHanded, lang, { n: cell.handed }));
      parts.push(say(WORDS.notAssessed, lang, { n: cell.notAssessed }));
      return [parts.join(', ')];
    }
    case 'time':
      return [
        say(BOARD_WORDS.timeInside, lang, { k: cell.inside, n: cell.views.length, s: INSIDE_SECONDS }),
        ...cell.views.map((v) => `${v.id}: ${Math.round(v.seconds)} s, ${format.rupees(v.costInr)}`),
      ];
    case 'plates':
      return [
        say(BOARD_WORDS.plates, lang, { right: cell.right, wrong: cell.wrong, refused: cell.refused, noAnswer: cell.noAnswer, n: cell.n }),
      ];
  }
}

const WHY_WORDS = {
  broke: BOARD_WORDS.whyBroke,
  seen_early: BOARD_WORDS.whySeenEarly,
  not_run: BOARD_WORDS.whyNotRun,
} as const;

/** `S3-019 (final, broke)`, joined with a comma and a space; a long run of one build, set and reason is written once. */
export function listedText(listed: readonly Listed[], lang: Lang): string {
  if (listed.length === 0) return say(BOARD_WORDS.listedNone, lang);
  const parts: string[] = [];
  let at = 0;
  while (at < listed.length) {
    const first = listed[at]!;
    let end = at + 1;
    while (end < listed.length && listed[end]!.build === first.build && listed[end]!.set === first.set && listed[end]!.why === first.why) end += 1;
    const run = listed.slice(at, end);
    const tail = `(${first.build}, ${say(WHY_WORDS[first.why], lang)})`;
    if (run.length > RUN_FROM) {
      parts.push(`${say(BOARD_WORDS.listedRun, lang, { first: first.id, last: run[run.length - 1]!.id, n: run.length })} ${tail}`);
    } else {
      for (const entry of run) parts.push(`${entry.id} ${tail}`);
    }
    at = end;
  }
  return parts.join(', ');
}
