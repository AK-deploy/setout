import type { Pin } from '../words';

/** Words and selectors of the shell test (shell.e2e.ts), kept here so that the shared files stay as BT-04 left them. */

export const W = {
  /** The one sentence of the start page's h1, read against the finished page. */
  job: { en: 'Check what is built against the drawing, on site.', hi: 'जो बना है उसे ड्रॉइंग से मिलाएँ, साइट पर ही।', in: 'web/src/ui/Home.tsx' },
  notFound: { en: 'Page not found', hi: 'पेज नहीं मिला', in: 'shared/words.ts' },
  /** Two strings that only the parts page (web/src/ui/Design.tsx) has: its title and the class of each of its parts. */
  designTitle: { en: 'Shared parts', hi: 'Shared parts', in: 'web/src/ui/Design.tsx' },
  designPart: { en: 'pt-part', hi: 'pt-part', in: 'web/src/ui/Design.tsx' },
} as const satisfies Record<string, Pin>;

export const S = {
  /** The kit's loading state: the page is not ready while this is on it. */
  busy: 'section.state[aria-busy="true"]',
  /** Every footer element of the page; the only one allowed is the foot band. */
  anyFooter: 'footer',
} as const;
