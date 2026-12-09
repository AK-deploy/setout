/**
 * The words and selectors of the result of a check on the phone (`/checks/:id`, under 1024 px) that the shared pins do not hold.
 * Where the finished code differs from the task as first written, the code is followed: the not-assessed line says "{n} not
 * assessed." with "Check again" as an underlined text control, the list behind it is headed "The {n}, by element", the list head
 * says "Worst first, by severity", and the picture has no scale bar (revision 1.1, point 2).
 */
import type { Pin } from '../words';

export const W = {
  needOne: { en: '1 of {total} needs a person', hi: '{total} में से 1 को इंसान देखे', in: 'shared/words.ts' },
  startWorst: { en: 'Start with {n}, the worst', hi: '{n} से शुरू करें, सबसे गंभीर', in: 'shared/words.ts' },
  worstFirst: { en: 'Worst first, by severity', hi: 'सबसे गंभीर पहले', in: 'shared/words.ts' },
  secondLook: { en: 'Second look', hi: 'दूसरी जाँच', in: 'shared/words.ts' },
  agree: { en: 'agree', hi: 'सहमत', in: 'shared/words.ts' },
  restRepairedShort: { en: '{n} seen built', hi: '{n} बने दिखे', in: 'shared/words.ts' },
  notAssessedStop: { en: '{n} not assessed.', hi: '{n} जाँचे नहीं गए।', in: 'shared/words.ts' },
  notAssessedCalls: { en: 'The model did not answer {f} of {c} calls.', hi: 'मॉडल ने {c} में से {f} बार जवाब नहीं दिया।', in: 'shared/words.ts' },
  notAssessedWhich: { en: 'The {n}, by element', hi: 'ये {n}, नाम के अनुसार', in: 'shared/words.ts' },
  checkAgain: { en: 'Check again', hi: 'फिर से जाँचें', in: 'shared/words.ts' },
  limitRepaired: { en: 'Checks whether each element is there, not where or how big.', hi: 'हर एलिमेंट है या नहीं, यह जाँचता है; कहाँ या कितना बड़ा, यह नहीं।', in: 'shared/words.ts' },
  whereP1: { en: 'front, left corner', hi: 'सामने, बायाँ कोना', in: 'shared/words.ts' },
  showDrawing: { en: 'Show the drawing', hi: 'ड्रॉइंग दिखाएँ', in: 'web/src/ui/result/parts.tsx' },
  hideDrawing: { en: 'Hide the drawing', hi: 'ड्रॉइंग छिपाएँ', in: 'web/src/ui/result/parts.tsx' },
  checkAnother: { en: 'Check another view', hi: 'दूसरा दृश्य जाँचें', in: 'web/src/ui/result/text.ts' },
} as const satisfies Record<string, Pin>;

export const S = {
  /** The three sentences of the rest line, each in its own span. */
  restSpan: 'p.rest > span',
  /** The model, the seconds and the rupees, one span each (no mark between them). */
  quietItem: 'p.quiet > span:not(.pr-print *)',
  /** The one line that says what was not assessed, with its way to check again. */
  line: '.rg-line',
  lineText: '.rg-line > p',
  /** The underlined text control (a link or a button) at the end of a quiet line. */
  control: '.ctl',
  /** The closed list behind "The 39, by element"; the kinds inside the passes also wear `rg-na`, and are left out. */
  naList: 'details.rg-na:not(.rg-kind)',
  naSummary: 'details.rg-na:not(.rg-kind) > summary',
  naLink: 'details.rg-na:not(.rg-kind) ul a',
  naNote: 'details.rg-na:not(.rg-kind) p.q',
  /** The one closed line that holds the passes, by kind. */
  passes: 'main#main > details.more:not(.rg-na)',
  passesSummary: 'main#main > details.more:not(.rg-na) > summary',
  /** The heading of a group of the list, and its count. */
  groupCount: '.rg-group > span',
  /** The row of the list, with its number, outcome and second-look word. */
  rowDashed: 'a.row .plate--cannot',
  /** A ring plate on the picture that says "Cannot judge" (dashed). */
  ringCannot: 'a.pu-plate[data-cannot]:not(.pr-print *)',
} as const;
