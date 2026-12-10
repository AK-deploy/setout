import type { Pin } from '../words';

/** Words and selectors of the shell test (shell.e2e.ts), kept here so that the shared files stay as BT-04 left them. */

export const W = {
  notFound: { en: 'Page not found', hi: 'पेज नहीं मिला', in: 'shared/words.ts' },
  /** The accessible name of the first landing's block: both languages in one line, each in its own script. */
  blockName: { en: 'Language, भाषा', hi: 'Language, भाषा', in: 'web/src/ui/kit/LanguageBlock.tsx' },
  /** The virtual site's job line: the sample project's name, as the title block writes it (`plain`, with no middle dot), in both languages. */
  siteProject: { en: 'Shanti Residency · Block A', hi: 'Shanti Residency · Block A', in: 'shared/demo.ts' },
  /** The virtual site's mark cell: the first view's id. */
  siteMark: { en: 'P1', hi: 'P1', in: 'shared/demo.ts' },
  /** A string that only the parts page (web/src/ui/Design.tsx) has: the name of its mark cell. */
  designTitle: { en: '37 pictograms', hi: '37 पिक्टोग्राम', in: 'web/src/ui/Design.tsx' },
} as const satisfies Record<string, Pin>;

export const S = {
  /** The kit's loading state: the page is not ready while this is on it. */
  busy: 'section.state[aria-busy="true"]',
  /** Every footer element of the page; the only one allowed is the title block. */
  anyFooter: 'footer',
  /** The product's name as drawn (web/src/ui/start/Wordmark.tsx): the start page's heading on a first visit. */
  wordmark: '.wm',
  /** One link for each stored check in the list of checks (web/src/ui/start/RevisionTable.tsx). */
  checkLink: 'a.rev-go',
} as const;
