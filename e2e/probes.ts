import type { Page } from '@playwright/test';

/**
 * Page probes for the accessibility and layout proof tests. Each function runs inside the page through
 * page.evaluate, so each one is self-contained: it may not use anything declared outside its own body.
 * They report strings, one per problem, and an empty list means the page is clean.
 */

/** Rendered text nodes whose computed size is under 14 px (docs/DESIGN.md 3.2: 14 px is the floor). */
export function textUnder14(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = (n.textContent ?? '').trim();
      const el = n.parentElement;
      if (!text || !el) continue;
      if (el.closest('script, style, noscript, .sheet, [hidden]')) continue;
      const s = getComputedStyle(el);
      if (!el.checkVisibility({ checkVisibilityCSS: true, contentVisibilityAuto: true }) || s.display === 'none' || s.visibility === 'hidden') continue;
      // Text for screen readers only, clipped to a pixel on purpose (Home keeps its link descriptions that way on a phone).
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
      // The visually hidden text for screen readers is not on screen.
      if (el.closest('.sr-only')) continue;
      // Text inside a figure's SVG is scaled with the drawing; its rendered height is what a person sees.
      const svg = el.closest('svg');
      const px = svg ? r.height / 1.2 : Number.parseFloat(s.fontSize);
      if (px < 13.95) out.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} ${px.toFixed(1)}px "${text.slice(0, 30)}"`);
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
      if (el.closest('script, style, noscript, .sheet, svg, canvas, .sr-only, [hidden]')) continue;
      const s = getComputedStyle(el);
      if (!el.checkVisibility({ checkVisibilityCSS: true, contentVisibilityAuto: true }) || s.display === 'none' || s.visibility === 'hidden') continue;
      // Text for screen readers only, clipped to a pixel on purpose (Home keeps its link descriptions that way on a phone).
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
      // Text in a picture is placed by the drawing (marker numbers, plates); it is checked by eye in the proof shots.
      if (el.closest('script, style, noscript, .sheet, svg, canvas, .sr-only, [hidden], .vsite-view, .figure-frame, .hero-model, .live-stage')) continue;
      const s = getComputedStyle(el);
      if (!el.checkVisibility({ checkVisibilityCSS: true, contentVisibilityAuto: true }) || s.display === 'none' || s.visibility === 'hidden') continue;
      // A fixed bar or a bottom sheet sits over the page on purpose; whether it hides the focused element is the focus test.
      let floats = false;
      for (let a: Element | null = el; a; a = a.parentElement) {
        const pos = getComputedStyle(a).position;
        if (pos === 'fixed' || pos === 'sticky') floats = true;
      }
      if (floats) continue;
      // Text for screen readers only, clipped to a pixel on purpose (Home keeps its link descriptions that way on a phone).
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

/** Sideways scroll, and any visible box that sticks out of the right edge of the screen. */
export function sidewaysOverflow(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const root = document.documentElement;
    const vw = root.clientWidth;
    if (root.scrollWidth - vw > 1) out.push(`the page is ${root.scrollWidth}px wide in a ${vw}px screen`);
    for (const el of document.querySelectorAll<HTMLElement>('#main *, .topbar *, footer *')) {
      if (el.closest('.sheet, svg, canvas, [hidden]')) continue;
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden' || s.position === 'fixed') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      // A box inside a container that scrolls on purpose may be wider than the screen.
      let scrolls = false;
      for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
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
 * Targets on screen that are too small for a thumb (docs/DESIGN.md 3.5): 48 px each way, 56 px high for a primary
 * button (a filled accent button), and 44 px for a marker's hit area. A link in the middle of a sentence is exempt, as
 * in WCAG 2.5.8. Returns one line per problem.
 */
export function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const sel = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=switch], [tabindex]:not([tabindex="-1"])';
    const seen = new Set<Element>();
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      if (el.closest('.sheet, [hidden], .sr-only, .visually-hidden') || el.matches('.visually-hidden, .skip-link, a[href="#main"]')) continue;
      if (!el.checkVisibility({ checkVisibilityCSS: true })) continue;
      // A native checkbox or radio is a small box inside a label; the label is what a thumb meets.
      const target: HTMLElement = el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio') ? (el.closest('label') ?? el) : el;
      if (seen.has(target)) continue;
      seen.add(target);
      const cs = getComputedStyle(target);
      // A link inside running text.
      if (target.tagName === 'A' && cs.display === 'inline') continue;
      // A box that is only there to hold the picture's focus (the drawing view) is not a button.
      if (target.matches('.vsite-view, .inspector, .model-view') || target.closest('svg')?.contains(target)) {
        if (!target.matches('.marker, [class*="marker"]')) continue;
      }
      const r = target.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const bg = cs.backgroundColor;
      const primary = bg === 'rgb(168, 55, 10)' || bg === 'rgb(143, 45, 8)';
      const minH = target.matches('.marker, [class*="marker"]') ? 44 : primary ? 56 : 48;
      const minW = target.matches('.marker, [class*="marker"]') ? 44 : 48;
      if (r.height < minH - 0.5 || r.width < minW - 0.5) {
        out.push(`${target.tagName.toLowerCase()}.${String(target.className).split(' ')[0]} "${(target.getAttribute('aria-label') ?? target.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 26)}" ${Math.round(r.width)}x${Math.round(r.height)} (needs ${minW}x${minH})`);
      }
    }
    return out;
  });
}

/**
 * Hindi running text whose line height is under 1.6 times its size (docs/DESIGN.md section 6 rule 6). Running text is a
 * paragraph, list item, definition, caption or any other text that wraps onto a second line. Headings (1.3 to 1.35 so
 * that matras are not clipped), claim lines (1.5) and one-line labels such as the eyebrow (1.4) are set tighter on
 * purpose in section 3.2; buttons and segmented cells are measured by the clipping probes.
 */
export function tightHindi(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const seen = new Set<Element>();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      const text = (n.textContent ?? '').trim();
      if (!el || !text || seen.has(el) || !/[\u0900-\u097F]/.test(text)) continue;
      seen.add(el);
      if (el.closest('.sheet, svg, canvas, [hidden], .sr-only, h1, h2, h3, h4, legend, button, .btn, .seg, summary, .status, .severity, .marker, .disc, .eyebrow, .claim, .ledger-empty-line, .blank-word')) continue;
      if (!el.checkVisibility({ checkVisibilityCSS: true })) continue;
      const s = getComputedStyle(el);
      const lh = Number.parseFloat(s.lineHeight);
      const fs = Number.parseFloat(s.fontSize);
      if (Number.isNaN(lh)) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const tops = new Set(Array.from(range.getClientRects()).map((r) => Math.round(r.top / 4)));
      const running = el.matches('p, li, dd, dt, figcaption, td, blockquote') || tops.size > 1;
      if (running && lh / fs < 1.595) out.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} line-height ${(lh / fs).toFixed(2)} "${text.slice(0, 24)}"`);
    }
    return out;
  });
}
