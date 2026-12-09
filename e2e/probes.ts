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
  'wide', // the wide frame: its own text floor (16) and target floor (24)
  'a4', // a sheet of paper: not measured as a screen
  'pr-print', // the printed pages the screen keeps for the printer
  'keyplan', // the key plan's letters (15 px, a drawn lettering)
  'chain', // the dimension chain's figures (16 px, a drawn lettering)
  'pic', // a picture: its marks are placed by the drawing
  'cap-stage', // the live camera view
  'cap-site-pic', // the virtual site's view
  'skip', // the skip link
  'btn', // the main button
  'pu-hit', // a plate's hit area
  'pj-hit', // a column's hit area on the plan of bays
  'hdr', // the header
  'hdr-row', // the header of a finding
  'foot', // the foot band
  'run', // running text
  'answer', // the answer line
  'outcome', // the outcome line
  'phone', // the phone frame
];

/**
 * Rendered text nodes under the floor (tokens.css and the design lint): 17 px on a phone, 18 px for Devanagari, 16 px inside
 * `.wide`. Text inside an `svg` is measured by its rendered height; the two drawn letterings the lint names are allowed down to
 * their own sizes (`.keyplan text` 15 px, `.chain text` 16 px). The printed sheets are paper and are skipped.
 */
export function textUnderFloor(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = (n.textContent ?? '').trim();
      const el = n.parentElement;
      if (!text || !el) continue;
      if (el.closest('script, style, noscript, .a4, .pr-print, [hidden]')) continue;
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
      // Text inside a figure's SVG is scaled with the drawing; its rendered height is what a person sees.
      const svg = el.closest('svg');
      const px = svg ? r.height / 1.2 : Number.parseFloat(s.fontSize);
      let floor = el.closest('.wide') ? 16 : /[ऀ-ॿ]/.test(text) ? 18 : 17;
      if (el.closest('.keyplan')) floor = 15;
      else if (el.closest('.chain')) floor = 16;
      if (px < floor - 0.05) out.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} ${px.toFixed(1)}px under ${floor}px "${text.slice(0, 30)}"`);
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
      if (el.closest('script, style, noscript, .a4, .pr-print, svg, canvas, [hidden], .pic, .cap-stage, .cap-site-pic')) continue;
      const s = getComputedStyle(el);
      if (!el.checkVisibility({ checkVisibilityCSS: true, contentVisibilityAuto: true }) || s.display === 'none' || s.visibility === 'hidden') continue;
      // The foot band sits over the page on purpose; whether it hides the focused element is the focus test.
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
 * Sideways scroll, and any visible box that sticks out of the sides of the screen. The roots are the main landmark, the header
 * (both forms of it) and the foot band; an svg, a canvas, a hidden box, the printed sheets and a box inside a container that
 * scrolls on purpose are exempt. The frame itself (`.phone`, `.wide`) clips with `overflow: hidden`, which hides a box that
 * sticks out, so it is not taken for a container that scrolls.
 */
export function sidewaysOverflow(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const root = document.documentElement;
    const vw = root.clientWidth;
    if (root.scrollWidth - vw > 1) out.push(`the page is ${root.scrollWidth}px wide in a ${vw}px screen`);
    for (const el of document.querySelectorAll<HTMLElement>('#main *, header.hdr *, header.hdr-row *, footer.foot *')) {
      if (el.closest('.a4, .pr-print, svg, canvas, [hidden]')) continue;
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden' || s.position === 'fixed') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      // A box inside a container that scrolls on purpose may be wider than the screen.
      let scrolls = false;
      for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
        if (a.matches('.phone, .wide')) continue;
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
 * Targets on screen that are too small. On a phone every control is 48 px each way and the main button (`.btn`) is 64 px high;
 * a plate on a picture is measured by its hit area (`.pu-hit`, 48 px), a column of the plan of bays by `.pj-hit`, and a link
 * whose hit area is drawn by its ::after (the project line of the header) by that. Inside `.wide` the floor is 24 px (WCAG 2.5.8),
 * because the design sets 48 px for a phone only. The skip link is exempt while it is off the screen, and a link inside running
 * text is exempt. Returns one line per problem.
 */
export function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const sel = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=switch], [tabindex]:not([tabindex="-1"])';
    const seen = new Set<Element>();
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      if (el.closest('.a4, .pr-print, [hidden]')) continue;
      if (!el.checkVisibility({ checkVisibilityCSS: true })) continue;
      // A native checkbox or radio is a small box inside a label; the label is what a thumb meets.
      const target: HTMLElement = el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio') ? (el.closest('label') ?? el) : el;
      if (seen.has(target)) continue;
      seen.add(target);
      const cs = getComputedStyle(target);
      // A link inside running text.
      if (target.tagName === 'A' && cs.display === 'inline') continue;
      // A box that only holds the picture's focus and keys (the drawing view, the model view) is not a button.
      if (target.matches('[role=application]')) continue;
      let r = target.getBoundingClientRect();
      // The skip link waits above the screen until it is focused.
      if (target.matches('.skip') && r.bottom <= 0) continue;
      // A control clipped to a pixel (a file input behind its label) is not on screen.
      if (r.width <= 2 && r.height <= 2) continue;
      let width = r.width;
      let height = r.height;
      // In a drawing, the hit area is the child that is drawn for it.
      const hit = target.closest('svg') ? target.querySelector('.pu-hit, .pj-hit') : null;
      if (hit) {
        r = hit.getBoundingClientRect();
        width = r.width;
        height = r.height;
      }
      // A link that draws a bigger hit area with ::after (the project line) is measured by it.
      const after = getComputedStyle(target, '::after');
      if (after.position === 'absolute' && after.content !== 'none' && after.content !== 'normal') {
        height = Math.max(height, Number.parseFloat(after.height) || 0);
        width = Math.max(width, Number.parseFloat(after.width) || 0);
      }
      if (width === 0 || height === 0) continue;
      const wide = target.closest('.wide') !== null;
      const main = !wide && target.matches('.btn');
      const minW = wide ? 24 : 48;
      const minH = wide ? 24 : main ? 64 : 48;
      if (height < minH - 0.5 || width < minW - 0.5) {
        out.push(`${target.tagName.toLowerCase()}.${String(target.getAttribute('class') ?? '').split(' ')[0]} "${(target.getAttribute('aria-label') ?? target.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 26)}" ${Math.round(width)}x${Math.round(height)} (needs ${minW}x${minH})`);
      }
    }
    return out;
  });
}

/**
 * Hindi text whose line height is too tight. The floors are the ones the design states, not more:
 *  - running text (an element with class `run`): 1.6 (FINAL-DIRECTION section 3, "1.6 running Hindi");
 *  - the answer line (`h1.answer`) and an outcome line (`.outcome`) on a phone: 1.3, the reference sheet's own figure
 *    (`:lang(hi) .answer, :lang(hi) .outcome { line-height: 1.3; }`);
 *  - any other Devanagari text, on a phone and inside the wide frame: 1.2, the tightest line the design states
 *    (FINAL-DIRECTION, "1.2 headings"; the reference notes say the row lines are 1.2 to 1.3 so that two whole rows stand
 *    above the foot band, REVISION-1 R4). No screen may draw Hindi tighter than that, and the wide frame is no exception.
 * This probe first asked for 1.4 on the answer and 1.3 on everything else, from the token table of docs/DESIGN.md; the design
 * overrules that table and never promised those figures.
 */
export function tightHindi(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const seen = new Set<Element>();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      const text = (n.textContent ?? '').trim();
      if (!el || !text || seen.has(el) || !/[ऀ-ॿ]/.test(text)) continue;
      seen.add(el);
      if (el.closest('.a4, .pr-print, svg, canvas, [hidden]')) continue;
      if (!el.checkVisibility({ checkVisibilityCSS: true })) continue;
      const s = getComputedStyle(el);
      const lh = Number.parseFloat(s.lineHeight);
      const fs = Number.parseFloat(s.fontSize);
      if (Number.isNaN(lh)) continue;
      // The class says what the text is: the nearest of these around the text decides the floor.
      const holder = el.closest('.run, h1.answer, .outcome');
      const need = holder?.matches('.run') ? 1.6 : holder && !el.closest('.wide') ? 1.3 : 1.2;
      if (lh / fs < need - 0.005) out.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} line-height ${(lh / fs).toFixed(2)} under ${need} "${text.slice(0, 24)}"`);
    }
    return out;
  });
}

/**
 * The landmarks and names of the page, one line per problem: exactly one `main` with id `main`, exactly one `h1`, every `nav`
 * named, at most one foot band, every `img` with an `alt` (empty is a decision, absent is not), every `svg[role="img"]` labelled.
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
    const foots = document.querySelectorAll('footer.foot').length;
    if (foots > 1) out.push(`${foots} foot bands, expected at most 1`);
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
 * Scrolls the page to its end and reports anything of the main landmark that lies under the foot band: a box that holds text,
 * a picture or a control, inside the screen, whose box meets the band's. Then the band's height must be what `--foot-h` on `html`
 * says, to the pixel, because the page's bottom padding and its scroll padding are made from it. A page with no band must not
 * have `--foot-h` set.
 * A box is measured by the part of it a person can see: what an ancestor that clips cuts off is not on the screen. An evidence
 * picture is the whole photograph placed inside a 150 px cell with `overflow: hidden`; the part of it the cell hides is not
 * under the band (settled point 2 is about what is seen).
 */
export function underFoot(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const out: string[] = [];
    const root = document.documentElement;
    // The window and every box that scrolls inside the main landmark go to their end.
    window.scrollTo(0, root.scrollHeight);
    for (const el of document.querySelectorAll<HTMLElement>('#main, #main *, .wide-side, .wide-pic')) {
      const s = getComputedStyle(el);
      if ((s.overflowY === 'auto' || s.overflowY === 'scroll') && el.scrollHeight > el.clientHeight) el.scrollTop = el.scrollHeight;
    }
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const band = document.querySelector<HTMLElement>('footer.foot');
    const declared = getComputedStyle(root).getPropertyValue('--foot-h').trim();
    if (!band) {
      if (declared !== '') out.push(`--foot-h is ${declared} and there is no foot band`);
      return out;
    }
    const b = band.getBoundingClientRect();
    const vh = root.clientHeight;
    const own = (el: Element): boolean => Array.from(el.childNodes).some((c) => c.nodeType === Node.TEXT_NODE && (c.textContent ?? '').trim() !== '');
    const holds = (el: Element): boolean => own(el) || /^(img|svg|canvas|input|button|select|textarea|video)$/i.test(el.tagName) || el.matches('a[href], summary');
    for (const el of document.querySelectorAll<HTMLElement>('#main *')) {
      if (band.contains(el) || el.closest('[hidden]')) continue;
      if (el.parentElement?.closest('svg')) continue;
      if (!holds(el)) continue;
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden' || s.position === 'fixed' || s.position === 'sticky') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      // Only the part that is inside the screen, and inside every ancestor that clips, can be under the band.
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
      if (w > 1 && h > 1) out.push(`${el.tagName.toLowerCase()}.${String(el.getAttribute('class') ?? '').split(' ')[0]} "${(el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 24)}" is under the foot band by ${Math.round(h)}px`);
    }
    const height = band.offsetHeight;
    if (declared !== `${height}px`) out.push(`--foot-h is "${declared}", the foot band is ${height}px high`);
    return [...new Set(out)].slice(0, 12);
  });
}
