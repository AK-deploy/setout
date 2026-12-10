import type { Page } from '@playwright/test';

/**
 * Page probes for the accessibility and layout proof tests. Each function runs inside the page through
 * page.evaluate, so each one is self-contained: it may not use anything declared outside its own body, and so it names its own
 * selectors. They report strings, one per problem, and an empty list means the page is clean.
 */

/**
 * Every class the probes below name. `static-check.ts` proves each one is in `web/src`, so a probe cannot go on testing for a
 * class the product has dropped.
 */
export const PROBE_CLASSES: readonly string[] = [
  'page', // the frame of every screen: it and `.sheet` clip on purpose
  'sheet', // the bordered sheet inside the page
  'tb', // the title block (`footer.tb`), the sticky foot of the sheet
  'tb-act', // the row of keys in the title block
  'key', // a key: the one control that acts
  'skip', // the skip link
  'a4', // a sheet of paper: not measured as a screen
  'pr-print', // the printed pages the screen keeps for the printer
  'keyplan', // the key plan: its lettering is measured at its rendered size like any other
  'fix', // a mark drawn over a picture, scaled by `--k` so it keeps its size on the screen
  'pu-hit', // a plate's hit area
  'sr', // text for a screen reader, clipped to a pixel
  'strip', // the strip of plates, which scrolls sideways by design
  'pic', // a picture: its marks are placed by the drawing
  'cam', // the live camera view
  'panel', // the panel of a sheet, which scrolls on a laptop
  'frame', // the frame inside the page
];

/**
 * Rendered text nodes under the floor: one floor, 16 px (`--s-min`, SPEC section 2), in both languages and at every width.
 * Text inside an `svg` is measured as it is rendered: its computed `font-size` times the scale the element is drawn at
 * (`getScreenCTM`), so a 16 px label in a drawing drawn at 0.9 fails and one inside a `.fix` group, which keeps its size on
 * the screen, passes. The key plan and the dimension chain have no exception. The printed sheets are paper and are skipped.
 */
export function textUnderFloor(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const floor = 16;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = (n.textContent ?? '').trim();
      const el = n.parentElement;
      if (!text || !el) continue;
      if (el.closest('script, style, noscript, .a4, .pr-print, [hidden], .sr')) continue;
      const s = getComputedStyle(el);
      if (!el.checkVisibility({ checkVisibilityCSS: true, contentVisibilityAuto: true }) || s.display === 'none' || s.visibility === 'hidden') continue;
      // Text clipped to a pixel on purpose (a file input's name, a link's description for a screen reader) is not on screen.
      let pixel = false;
      for (let a: Element | null = el; a && a !== document.body; a = a.parentElement) {
        const ar = a.getBoundingClientRect();
        if (ar.width <= 2 && ar.height <= 2) pixel = true;
      }
      if (pixel) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      if (r.width <= 1.5 || r.height <= 1.5) continue;
      let px = Number.parseFloat(s.fontSize);
      // Text inside a drawing is scaled with it; what a person sees is the size times the scale it is drawn at.
      if (el.closest('svg')) {
        const m = (el as unknown as SVGGraphicsElement).getScreenCTM();
        px *= m ? Math.hypot(m.a, m.b) : 1;
      }
      if (px < floor - 0.05) out.push(`${el.tagName.toLowerCase()}.${String(el.getAttribute('class') ?? '').split(' ')[0]} ${px.toFixed(1)}px under ${floor}px "${text.slice(0, 30)}"`);
    }
    return out;
  });
}

/** Text drawn outside the box that is meant to hold it: an ancestor that clips cuts it off. */
export function clippedText(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const seen = new Set<Element>();
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = (n.textContent ?? '').trim();
      const el = n.parentElement;
      if (!text || !el || seen.has(el)) continue;
      if (el.closest('script, style, noscript, .a4, .pr-print, svg, canvas, [hidden]')) continue;
      const s = getComputedStyle(el);
      if (!el.checkVisibility({ checkVisibilityCSS: true, contentVisibilityAuto: true }) || s.display === 'none' || s.visibility === 'hidden') continue;
      // Text clipped to a pixel on purpose is not on screen.
      let pixel = false;
      for (let a: Element | null = el; a && a !== document.body; a = a.parentElement) {
        const ar = a.getBoundingClientRect();
        if (ar.width <= 2 && ar.height <= 2) pixel = true;
      }
      if (pixel) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const rects = Array.from(range.getClientRects()).filter((r) => r.width > 1.5 && r.height > 1.5);
      if (rects.length === 0) continue;
      seen.add(el);
      const tr = { l: Math.min(...rects.map((r) => r.left)), t: Math.min(...rects.map((r) => r.top)), r: Math.max(...rects.map((r) => r.right)), b: Math.max(...rects.map((r) => r.bottom)) };
      const label = `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} "${text.slice(0, 30)}"`;
      if (s.textOverflow === 'ellipsis') out.push(`${label} uses an ellipsis`);
      for (let a: Element | null = el; a && a !== document.documentElement; a = a.parentElement) {
        const as = getComputedStyle(a);
        const clipsX = as.overflowX !== 'visible';
        const clipsY = as.overflowY !== 'visible';
        if (!clipsX && !clipsY) continue;
        // A box that scrolls on purpose (a table, a list in a sheet) shows its overflow by scrolling.
        const scrollsX = as.overflowX === 'auto' || as.overflowX === 'scroll';
        const scrollsY = as.overflowY === 'auto' || as.overflowY === 'scroll';
        const box = a.getBoundingClientRect();
        const bw = Number.parseFloat(as.borderLeftWidth) || 0;
        const bt = Number.parseFloat(as.borderTopWidth) || 0;
        const br = Number.parseFloat(as.borderRightWidth) || 0;
        const bb = Number.parseFloat(as.borderBottomWidth) || 0;
        const inner = { l: box.left + bw, t: box.top + bt, r: box.right - br, b: box.bottom - bb };
        const tol = 1.5;
        if (clipsX && !scrollsX && (tr.l < inner.l - tol || tr.r > inner.r + tol)) out.push(`${label} is cut at the side by ${a.tagName.toLowerCase()}.${String(a.className).split(' ')[0]}`);
        if (clipsY && !scrollsY && (tr.t < inner.t - tol || tr.b > inner.b + tol)) out.push(`${label} is cut at the top or bottom by ${a.tagName.toLowerCase()}.${String(a.className).split(' ')[0]}`);
      }
    }
    return out;
  });
}

/** Two different pieces of text drawn on top of each other. */
export function overlappingText(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    type Item = { el: Element; label: string; l: number; t: number; r: number; b: number };
    const items: Item[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = (n.textContent ?? '').trim();
      const el = n.parentElement;
      if (!text || !el) continue;
      // Text in a picture is placed by the drawing (plates, numbers); it is checked by eye in the proof shots.
      if (el.closest('script, style, noscript, .a4, .pr-print, svg, canvas, [hidden], .pic, .cam')) continue;
      const s = getComputedStyle(el);
      if (!el.checkVisibility({ checkVisibilityCSS: true, contentVisibilityAuto: true }) || s.display === 'none' || s.visibility === 'hidden') continue;
      // The title block sits over the page on purpose; whether it hides the focused element is the focus test.
      let floats = false;
      for (let a: Element | null = el; a; a = a.parentElement) {
        const pos = getComputedStyle(a).position;
        if (pos === 'fixed' || pos === 'sticky') floats = true;
      }
      if (floats) continue;
      // Text clipped to a pixel on purpose is not on screen.
      let pixel = false;
      for (let a: Element | null = el; a && a !== document.body; a = a.parentElement) {
        const ar = a.getBoundingClientRect();
        if (ar.width <= 2 && ar.height <= 2) pixel = true;
      }
      if (pixel) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of Array.from(range.getClientRects())) {
        if (r.width < 2 || r.height < 2) continue;
        items.push({ el, label: `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} "${text.slice(0, 24)}"`, l: r.left, t: r.top, r: r.right, b: r.bottom });
      }
    }
    items.sort((a, b) => a.t - b.t);
    const out: string[] = [];
    for (let i = 0; i < items.length; i++) {
      const a = items[i]!;
      for (let j = i + 1; j < items.length; j++) {
        const b = items[j]!;
        if (b.t >= a.b) break;
        if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const w = Math.min(a.r, b.r) - Math.max(a.l, b.l);
        const h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
        // Line boxes of tight type touch by a pixel or two; a real collision shares a good part of a line.
        if (w > 3 && h > 5) out.push(`${a.label} overlaps ${b.label} (${w.toFixed(0)}x${h.toFixed(0)})`);
      }
    }
    return [...new Set(out)];
  });
}

/**
 * Sideways scroll, and any visible box that sticks out of the sides of the screen. The roots are the main landmark, the head
 * of the sheet and the title block; an svg, a canvas, a hidden box, the printed sheets and a box inside a container that
 * scrolls on purpose are exempt. The frame itself (`.page`, `.sheet`) clips with `overflow: hidden`, which hides a box that
 * sticks out, so it is not taken for a container that scrolls. The strip of plates (`nav.strip`) scrolls sideways by design
 * (SPEC S4 item 1), so what is in it may be wider than the screen.
 */
export function sidewaysOverflow(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const root = document.documentElement;
    const vw = root.clientWidth;
    if (root.scrollWidth - vw > 1) out.push(`the page is ${root.scrollWidth}px wide in a ${vw}px screen`);
    for (const el of document.querySelectorAll<HTMLElement>('#main *, header.head *, footer.tb *')) {
      if (el.closest('.a4, .pr-print, svg, canvas, [hidden]')) continue;
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden' || s.position === 'fixed') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      // A box inside a container that scrolls on purpose may be wider than the screen.
      let scrolls = false;
      for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
        if (a.matches('.page, .sheet')) continue;
        if (a.matches('nav.strip')) {
          scrolls = true;
          break;
        }
        const as = getComputedStyle(a);
        if (as.overflowX === 'auto' || as.overflowX === 'scroll' || as.overflowX === 'hidden' || as.overflowX === 'clip') {
          scrolls = true;
          break;
        }
      }
      if (scrolls) continue;
      if (r.right > vw + 1 || r.left < -1) out.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} spans ${Math.round(r.left)} to ${Math.round(r.right)} in a ${vw}px screen`);
    }
    return out.slice(0, 12);
  });
}

/** The WCAG 1.4.12 text-spacing override: line 1.5, paragraphs 2x, letters 0.12em, words 0.16em. */
export const TEXT_SPACING_CSS = `
  * { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }
  p { margin-bottom: 2em !important; }
`;

/**
 * Targets on screen that are too small: every visible link, button, field, summary, radio, button role and tab stop is 48 by
 * 48 CSS px at every width (SPEC 6.14; a laptop gets no relaxation). A control is measured by its own box; inside an `svg` a
 * plate is measured by its hit area (`.pu-hit`) when it has one. Exempt: the skip link while it is off the screen, anything
 * inside the printed sheets or a hidden box, a link that is a run of text inside a line, and the element with
 * `role="application"` (the model and the virtual site: their parts are picked by the nearest-within-28 px rule, so the
 * view itself is not a button). Returns one line per problem.
 */
export function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const sel = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role="radio"], [role="button"], [tabindex="0"]';
    const seen = new Set<Element>();
    const min = 48;
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      if (el.closest('.a4, .pr-print, [hidden]')) continue;
      if (!el.checkVisibility({ checkVisibilityCSS: true })) continue;
      // A native checkbox or radio is a small box inside a label; the label is what a thumb meets.
      const target: HTMLElement = el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio') ? (el.closest('label') ?? el) : el;
      if (seen.has(target)) continue;
      seen.add(target);
      // The view that only holds the picture's focus and keys is not a button.
      if (target.matches('[role="application"]')) continue;
      // A link that is a run of text inside a line.
      if (target.tagName === 'A' && getComputedStyle(target).display === 'inline') continue;
      let r = target.getBoundingClientRect();
      // The skip link waits above the screen until it is focused.
      if (target.matches('.skip') && r.bottom <= 0) continue;
      // A control clipped to a pixel (a file input behind its label) is not on screen.
      if (r.width <= 2 && r.height <= 2) continue;
      // In a drawing, the hit area is the child that is drawn for it.
      const hit = target.closest('svg') ? target.querySelector('.pu-hit') : null;
      if (hit) r = hit.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.height < min - 0.5 || r.width < min - 0.5) {
        out.push(`${target.tagName.toLowerCase()}.${String(target.getAttribute('class') ?? '').split(' ')[0]} "${(target.getAttribute('aria-label') ?? target.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 26)}" ${Math.round(r.width)}x${Math.round(r.height)} (needs ${min}x${min})`);
      }
    }
    return out;
  });
}

/**
 * Hindi text whose line height is too tight. Two faces, two floors (SPEC section 2: Hindi changes only the line height):
 *  - text in the text face (Hind): at least 1.5; the token `--lh-text` is 1.56 on a Hindi page;
 *  - text in the heading face (Khand): at least 1.2; `--lh-head` is 1.26 on a Hindi page, the ruled cells 1.3.
 * The two tokens are read from the page and must themselves stand at or over their floors. The face is told by the first
 * family of the computed `font-family` (Hind or Khand); the lettering face (National Park) is not Devanagari and is not
 * measured. Text inside a drawing and the printed sheets are left out.
 */
export function tightHindi(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const floors = { text: 1.5, head: 1.2 };
    const rootStyle = getComputedStyle(document.documentElement);
    const tokenText = Number.parseFloat(rootStyle.getPropertyValue('--lh-text'));
    const tokenHead = Number.parseFloat(rootStyle.getPropertyValue('--lh-head'));
    if (document.documentElement.lang === 'hi') {
      if (!(tokenText >= floors.text)) out.push(`--lh-text is ${rootStyle.getPropertyValue('--lh-text').trim() || 'not set'} on a Hindi page, under ${floors.text}`);
      if (!(tokenHead >= floors.head)) out.push(`--lh-head is ${rootStyle.getPropertyValue('--lh-head').trim() || 'not set'} on a Hindi page, under ${floors.head}`);
    }
    const seen = new Set<Element>();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      const text = (n.textContent ?? '').trim();
      if (!el || !text || seen.has(el) || !/[ऀ-ॿ]/.test(text)) continue;
      seen.add(el);
      if (el.closest('.a4, .pr-print, .sr, svg, canvas, [hidden]')) continue;
      if (!el.checkVisibility({ checkVisibilityCSS: true })) continue;
      const s = getComputedStyle(el);
      const lh = Number.parseFloat(s.lineHeight);
      const fs = Number.parseFloat(s.fontSize);
      if (Number.isNaN(lh)) continue;
      const family = (s.fontFamily.split(',')[0] ?? '').replace(/["']/g, '').trim();
      const kind = family.startsWith('Khand') ? 'head' : family.startsWith('Hind') ? 'text' : null;
      if (!kind) continue;
      const need = floors[kind];
      if (lh / fs < need - 0.005) out.push(`${el.tagName.toLowerCase()}.${String(el.getAttribute('class') ?? '').split(' ')[0]} line-height ${(lh / fs).toFixed(2)} under ${need} "${text.slice(0, 24)}"`);
    }
    return out;
  });
}

/**
 * The landmarks and names of the page, one line per problem: exactly one `main` with id `main`, exactly one `h1`, every `nav`
 * named, at most one `header` and at most one `footer` outside the printed pages, every `img` with an `alt` (empty is a decision, absent is not), every `svg[role="img"]` labelled.
 * Only an `h1` that is rendered is counted. A page of one check keeps a second copy of itself for the printer (`.pr-print`,
 * `display: none` on the screen), and its `h1` is not in the accessibility tree: a screen reader meets one heading, and so does
 * the count. A heading clipped to a pixel for a screen reader is rendered, and is counted.
 */
export function landmarks(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const mains = document.querySelectorAll('main');
    if (mains.length !== 1) out.push(`${mains.length} main landmarks, expected 1`);
    else if (mains[0]!.id !== 'main') out.push(`the main landmark has id "${mains[0]!.id}", expected "main"`);
    const h1 = Array.from(document.querySelectorAll('h1')).filter((h) => h.checkVisibility({ checkVisibilityCSS: true })).length;
    if (h1 !== 1) out.push(`${h1} h1 headings, expected 1`);
    const named = (el: Element): boolean => {
      if ((el.getAttribute('aria-label') ?? '').trim()) return true;
      const ids = (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean);
      return ids.some((id) => (document.getElementById(id)?.textContent ?? '').trim() !== '');
    };
    for (const nav of document.querySelectorAll('nav')) {
      if (!named(nav)) out.push(`a nav with no accessible name: nav.${String(nav.className).split(' ')[0]}`);
    }
    const heads = Array.from(document.querySelectorAll('header')).filter((h) => !h.closest('.pr-print')).length;
    if (heads > 1) out.push(`${heads} header landmarks, expected at most 1`);
    const foots = Array.from(document.querySelectorAll('footer')).filter((f) => !f.closest('.pr-print')).length;
    if (foots > 1) out.push(`${foots} footer landmarks, expected at most 1`);
    for (const img of document.querySelectorAll('img')) {
      if (!img.hasAttribute('alt')) out.push(`an img with no alt: ${(img.getAttribute('src') ?? '').slice(0, 40)}`);
    }
    for (const svg of document.querySelectorAll('svg[role="img"]')) {
      const titled = Array.from(svg.children).some((c) => c.tagName.toLowerCase() === 'title' && (c.textContent ?? '').trim() !== '');
      if (!named(svg) && !titled) out.push(`an svg with role img and no label: svg.${String(svg.getAttribute('class') ?? '').split(' ')[0]}`);
    }
    return out;
  });
}

/**
 * On a phone-width page, scrolls the page to its end and reports anything of the sheet that lies under the title block: a box
 * that holds text, a picture or a control, inside the screen, whose box meets the block's. Then the token `--foot`, which the
 * page's scroll padding is made from, must be at least the block's height, so a focused element is kept clear of it. On the
 * laptop composition the title block is the foot of the right-hand strip and covers nothing, so nothing is measured.
 * A box is measured by the part of it a person can see: what an ancestor that clips cuts off is not on the screen. An evidence
 * picture is the whole photograph placed inside a cell with `overflow: hidden`; the part of it the cell hides is not
 * under the block (settled point 2 is about what is seen).
 */
export function underFoot(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const out: string[] = [];
    const root = document.documentElement;
    if (window.matchMedia('(min-width: 960px), (orientation: landscape) and (max-height: 540px)').matches) return out;
    // The window and every box that scrolls inside the sheet go to their end.
    window.scrollTo(0, root.scrollHeight);
    for (const el of document.querySelectorAll<HTMLElement>('.page, .page *')) {
      const s = getComputedStyle(el);
      if ((s.overflowY === 'auto' || s.overflowY === 'scroll') && el.scrollHeight > el.clientHeight) el.scrollTop = el.scrollHeight;
    }
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const bands = Array.from(document.querySelectorAll<HTMLElement>('footer.tb')).filter((f) => !f.closest('.pr-print') && f.checkVisibility({ checkVisibilityCSS: true }));
    if (bands.length === 0) return out;
    const vh = root.clientHeight;
    const own = (el: Element): boolean => Array.from(el.childNodes).some((c) => c.nodeType === Node.TEXT_NODE && (c.textContent ?? '').trim() !== '');
    const holds = (el: Element): boolean => own(el) || /^(img|svg|canvas|input|button|select|textarea|video)$/i.test(el.tagName) || el.matches('a[href], summary');
    for (const band of bands) {
      const b = band.getBoundingClientRect();
      for (const el of document.querySelectorAll<HTMLElement>('.page *')) {
        if (bands.some((x) => x.contains(el)) || el.closest('[hidden], .sr, .pr-print')) continue;
        if (el.parentElement?.closest('svg')) continue;
        if (!holds(el)) continue;
        const s = getComputedStyle(el);
        if (s.display === 'none' || s.visibility === 'hidden' || s.position === 'fixed' || s.position === 'sticky') continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        // Only the part that is inside the screen, and inside every ancestor that clips, can be under the block.
        let top = Math.max(r.top, 0);
        let bottom = Math.min(r.bottom, vh);
        let left = r.left;
        let right = r.right;
        for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
          const as = getComputedStyle(a);
          if (as.overflowX === 'visible' && as.overflowY === 'visible') continue;
          const ar = a.getBoundingClientRect();
          top = Math.max(top, ar.top);
          bottom = Math.min(bottom, ar.bottom);
          left = Math.max(left, ar.left);
          right = Math.min(right, ar.right);
        }
        if (bottom <= top || right <= left) continue;
        const w = Math.min(right, b.right) - Math.max(left, b.left);
        const h = Math.min(bottom, b.bottom) - Math.max(top, b.top);
        if (w > 1 && h > 1) out.push(`${el.tagName.toLowerCase()}.${String(el.getAttribute('class') ?? '').split(' ')[0]} "${(el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 24)}" is under the title block by ${Math.round(h)}px`);
      }
    }
    // `--foot` is a calc() of other tokens, which a custom property returns unevaluated: a probe element with that height says what it comes to.
    const page = document.querySelector<HTMLElement>('.page');
    if (page) {
      const gauge = document.createElement('div');
      gauge.style.cssText = 'position:absolute;visibility:hidden;width:1px;height:var(--foot)';
      page.appendChild(gauge);
      const foot = gauge.offsetHeight;
      gauge.remove();
      const tallest = Math.max(...bands.map((x) => x.offsetHeight));
      if (foot < tallest) out.push(`--foot is ${foot}px, the title block is ${tallest}px high`);
    }
    return [...new Set(out)].slice(0, 12);
  });
}
