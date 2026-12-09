/**
 * Every CSS selector a test uses, under a plain name. A test file writes `page.locator(SEL.row)`, never a selector of its own,
 * so that `static-check.ts` can prove each class and attribute named here exists in the finished source.
 * `probes.ts` runs inside the page and cannot import; its class names are listed in its `PROBE_CLASSES` and checked the same way.
 *
 * The screen, not the paper. A page of one check (`/checks/:id`) and the sheets page keep a second copy of themselves for the
 * printer in `.pr-print`, which is `display: none` on the screen. The printed record of a check holds a rest line, the limit
 * lines, a quiet line, plates and a picture with its ring plates, as the screen does. Each selector here that the record also
 * matches ends with `:not(.pr-print *)`, so that it reads the screen alone; `proof.e2e.ts` reads the paper on purpose and has
 * plain selectors of its own in `pins/proof.ts`.
 */
export const SEL = {
  // the frame and the shell
  phone: '.phone',
  wide: '.wide',
  header: 'header.hdr',
  headerRow: 'header.hdr-row',
  projectLink: '.hdr-proj a',
  place: '.hdr-place',
  lang: 'nav.lang',
  langEn: 'nav.lang a[lang="en"]',
  langHi: 'nav.lang a[lang="hi"]',
  main: 'main#main',
  skip: 'a.skip',
  foot: 'footer.foot',
  footAsk: '.foot-ask',
  footTwo: '.foot-two',
  footStack: '.foot-stack',
  footAfter: '.foot-after',

  // controls
  mainButton: '.btn:not(.btn--alt)',
  altButton: '.btn.btn--alt',
  paperButton: '.btn2',
  textButton: '.btn-text',

  // the states, the answer line, the limits
  state: 'section.state',
  // the sentence of a state: an h1 on a page that holds only the state, an h2 inside a page with its own heading
  stateWhat: '.state-what',
  answer: 'h1.answer',
  rest: 'p.rest:not(.pr-print *)',
  limits: 'ul.capband > li:not(.pr-print *)',
  quiet: 'p.quiet:not(.pr-print *)',

  // lists and parts
  listHead: '.list-head',
  row: 'a.row',
  rowOut: '.row-out',
  rowConf: '.row-conf',
  switchButton: '.switch button',
  said: 'p.said',
  saidWho: '.said-who',
  notice: 'p.notice',
  more: 'details.more',
  message: '.msg',
  messageText: '.msg-text',

  // plates and pictures
  plate: '.plate:not(.pr-print *)',
  plateCannot: '.plate--cannot:not(.pr-print *)',
  platePlain: '.plate--plain',
  widePic: '.wide-pic',
  wideSide: '.wide-side',
  wideAct: '.wide-act',
  pic: '.pic:not(.pr-print *)',
  ringPlate: 'a.pu-plate[data-n]:not(.pr-print *)',
  design: '.pu-design',
  scaleBar: '.scalebar',
  chain: 'svg.chain[data-state]',

  // the result on a phone, and one finding
  resultPage: '.rg-page',
  resultNone: '.rg-page--none',
  resultNoModel: '.rg-page--no-model',
  group: '.rg-group',
  score: '.rg-score',
  findingTop: '.f-top[data-outcome]',
  decided: '.f-decided[data-decided]',
  back: '.f-back',

  // the result and the list of checks on a laptop
  wideResult: '.wx-result',
  wideFinding: '.wx-find[data-outcome]',
  wideActs: '.wx-act',
  wideJson: '.wx-json pre',
  wideScore: '.wx-score',
  wideRecord: '.wx-record',
  checkRow: '.cl-row',
  checksSum: '.cl-sum',
  wideListPicked: '.wx-checks tr[aria-selected="true"]',
} as const;

/** Selectors and attributes of the old look. No test file other than this one, words.ts, env.ts and the static check may contain one. */
export const GONE = [
  '.topbar',
  '.site-foot',
  '.finding',
  '.run-card',
  '.run-pictures',
  '.result-summary',
  '.stats',
  '.meter',
  '.status-word',
  '.severity-word',
  '.handoff-block',
  '.next-step',
  '.facts-panel',
  '.ledger',
  '.marker-layer',
  '.numbers-legend',
  '.sheet-panel',
  '.hero-model',
  'data-contrast',
  'pramaan.',
] as const;
