/**
 * Every CSS selector a test uses, under a plain name. A test file writes `page.locator(SEL.row)`, never a selector of its own,
 * so that `static-check.ts` can prove each class and attribute named here exists in the finished source.
 * `probes.ts` runs inside the page and cannot import; its class names are listed in its `PROBE_CLASSES` and checked the same way.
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
  stateWhat: 'h2.state-what',
  answer: 'h1.answer',
  rest: 'p.rest',
  limits: 'ul.capband > li',
  quiet: 'p.quiet',

  // lists and parts
  listHead: '.list-head',
  row: 'a.row',
  rowWhat: '.row-what',
  rowOut: '.row-out',
  rowConf: '.row-conf',
  strip: 'nav.strip a',
  switchButton: '.switch button',
  said: 'p.said',
  saidWho: '.said-who',
  notice: 'p.notice',
  more: 'details.more',
  message: '.msg',
  messageText: '.msg-text',

  // plates and pictures
  plate: '.plate',
  plateCannot: '.plate--cannot',
  platePlain: '.plate--plain',
  widePic: '.wide-pic',
  wideSide: '.wide-side',
  wideAct: '.wide-act',
  pic: '.pic',
  picToggle: '.pic-toggle',
  ringPlate: 'a.pu-plate[data-n]',
  design: '.pu-design',
  scaleBar: '.scalebar',
  keyPlan: 'svg.keyplan',
  chain: 'svg.chain[data-state]',

  // the result on a phone, and one finding
  resultPage: '.rg-page',
  resultNone: '.rg-page--none',
  resultNoModel: '.rg-page--no-model',
  notAssessed: '.rg-na',
  group: '.rg-group',
  score: '.rg-score',
  findingPage: '.f-page',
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
