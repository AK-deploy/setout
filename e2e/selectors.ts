/**
 * Every CSS selector a test uses, under a plain name. A test file writes `page.locator(SEL.key)`, never a selector of its own,
 * so that `static-check.ts` can prove each class and attribute named here exists in the finished source.
 * `probes.ts` runs inside the page and cannot import; its class names are listed in its `PROBE_CLASSES` and checked the same way.
 *
 * The screen, not the paper. A page of one check (`/checks/:id`) and the sheets page keep a second copy of themselves for the
 * printer in `.pr-print`, which is `display: none` on the screen. The printed record holds plates, tags and a picture with its
 * ring plates, as the screen does. Each selector here that the record also matches ends with `:not(.pr-print *)`, so that it
 * reads the screen alone; `proof.e2e.ts` reads the paper on purpose and has plain selectors of its own in `pins/proof.ts`.
 *
 * Where a name is the drawing sheet's: `.page` holds one `.frame.sheet` (the border, the zone numbers and letters), a
 * `header.head`, the `main#main` field, a `section.panel` and the title block `footer.tb`.
 */
export const SEL = {
  // the sheet and its shell
  page: '.page',
  sheet: '.frame.sheet',
  main: 'main#main',
  head: 'header.head',
  panel: 'section.panel',
  skip: 'a.skip',
  titleBlock: 'footer.tb',
  tbBack: '.tb-back',
  tbTitle: '.tb-title .t1',
  tbSub: '.tb-title .t2',
  tbMark: '.tb-mark',
  tbAct: '.tb-act',
  // the first landing's language block, on a first landing only
  langBlock: '.s0-block',
  langVeil: '.s0-veil',

  // controls
  key: '.key',
  inkKey: '.key.key--ink',
  paperKey: '.key:not(.key--ink)',
  hatchedKey: '.key[aria-disabled="true"]',
  cut: '.cut',
  cutCell: '.cut [role="radio"]',
  staff: '.staff',
  staffCell: '.staff [role="radio"]',
  field: '.fld',
  figure: '.figf',
  fold: '.fold',
  foldHead: '.fold-head',

  // the states and the messages
  state: 'section.state',
  // the sentence of a state: an h1 on a page that holds only the state, an h2 inside a page with its own heading
  stateWhat: '.state-what',
  statePage: '.state-page',
  notice: '.notice',
  message: '.msg',
  messageText: '.msg-text',

  // marks and pictures
  plate: '.plate:not(.pr-print *)',
  plateNb: '.plate--nb:not(.pr-print *)',
  plateCj: '.plate--cj:not(.pr-print *)',
  plateOk: '.plate--ok:not(.pr-print *)',
  tag: '.tag',
  stamp: '.stamp',
  pictogram: '.pg',
  rows: '.rows',
  pic: '.pic:not(.pr-print *)',
  ringPlate: 'a.pu-plate:not(.pr-print *)',
  ringHit: '.pu-hit',
  design: '.pu-design',
  scaleBar: '.mk-scale',
  chain: 'svg.chain',
  keyPlan: '.keyplan',
  strip: 'nav.strip',
  stripCurrent: 'nav.strip a[aria-current]',
  severity: 'p.sev',
  why: '.why',

  // the three sheets of a check: the result, one finding, the details
  resultPage: '.page.s3',
  findingPage: '.page.s4',
  detailsPage: '.page.rec',
  count: '.count',
  seenRow: '.seenrow',
  findingRow: '.frow',
  groupHead: '.gh',
  detailsRow: '.recrow',
  pair: '.pair.evs',
  evCell: '.evs .ev',
  evTab: '.evs .ev-tab',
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
  // the old screens, each gone from web/src
  '.rg-page',
  '.wx-result',
  '.cl-row',
  '.rd-row',
  '.pj-sheet',
  '.sh-seg',
  '.un-page',
  '.cap-wait',
  '.cap-word',
  // the old kit's own classes, gone with the kit
  '.hdr',
  '.hdr-row',
  '.capband',
  '.btn2',
  '.btn-text',
  '.foot-ask',
  '.foot-two',
  '.list-head',
  '.row-conf',
  '.said-who',
  '.quiet',
  '.wide-pic',
  '.wide-side',
] as const;
