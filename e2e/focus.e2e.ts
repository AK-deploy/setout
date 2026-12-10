import { expect, type Page, test } from '@playwright/test';
import sharp from 'sharp';
import type { Lang } from './helpers';
import { PLANT } from './env';
import { S } from './pins/focus';
import { SCREENS } from './screens';
import { SEL } from './selectors';
import { said, W } from './words';

/**
 * K41, docs/DESIGN.md and the drawing sheet's title block. Written by reading the finished code (`web/src/styles/system.css`,
 * `web/src/ui/kit/LanguageBlock.tsx`, `web/src/ui/draw/`) and not run.
 *  1. Tabbing through each phone screen never leaves the focused control under the title block (`footer.tb` is sticky and
 *     `html { scroll-padding-bottom: var(--foot) }` keeps a focused control above it), nor under anything else fixed or sticky.
 *  2. The ring is a line of 2.5 px (4 px on a figure, which sits on the heavy weight), solid, in ink or in paper. On a control that
 *     stands free it is drawn outside, with a paper gap; on a control that touches the sheet's edge or sits in a strip (the title
 *     block, a cut, a staff, a row of cells, the language block) it is drawn inside, in the control's own text colour. A picture
 *     that is a link has an inside line, a paper one beside an ink one; a plate on a picture fills its hit area with ink and a
 *     paper edge. A photograph has no one colour, so a ring over one is held against the pixels beside it.
 *  3. The language block holds the focus: its two words are reached by Tab and by the arrow keys and the page behind is inert.
 *  The floor on the number of stops is per screen: one at least everywhere, three at least except on the wait (one key, Stop: the
 *  staff is inert while a check runs), the language block (two words), the pages that hold a state and the measured page (a way back).
 */

const LANGS: readonly Lang[] = ['en', 'hi'];
/** The ring's least contrast against its ground (WCAG 1.4.11). */
const MIN_RING = 3;
/** The screens that have fewer than three stops by design, with the least each must have. */
const FEW_STOPS: ReadonlySet<string> = new Set(['wait', 'language', 'measured', 'state-none', 'state-offline', 'state-server', 'state-not-found', 'result-no-model']);

test.use({ viewport: { width: 360, height: 800 }, hasTouch: true });

/** The selectors the page-side reader needs, from the pins. */
interface Sel {
  plate: string;
  hit: string;
  pic: string;
  tb: string;
  strips: string;
  block: string;
}
const SELECTORS: Sel = { plate: S.picturePlate, hit: SEL.ringHit, pic: SEL.pic, tb: SEL.titleBlock, strips: S.strips, block: SEL.langBlock };

interface Probe {
  /** The ring's box in the screen's own pixels. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** `outline-offset`: how far the ring stands from that box (negative: inside it). */
  offset: number;
  /** The ring's relative luminance. */
  ringLum: number;
}

type Stop = {
  label: string;
  /** Why the focused control is not seen, or empty. */
  hidden: string;
  /** What is wrong with the ring, or empty. */
  fault: string;
  ground: 'paper' | 'ink' | 'board' | 'picture' | 'unknown';
  /** On paper and on ink, the ring's contrast with its ground; on a picture, set from the pixels (`probe`). */
  ringContrast: number;
  /** A number plate drawn on a picture. */
  plate: boolean;
  /** Set when the ground is a picture: the box to read the pixels beside the ring from. */
  probe?: Probe;
};

/** One focus stop, read inside the page. Self-contained: it runs through page.evaluate. `sel` holds the selectors the pins name. */
function readStop(sel: Sel): Stop | null {
  const el = document.activeElement as HTMLElement | null;
  if (!el || el === document.body || el === document.documentElement) return null;
  type Rgb = { r: number; g: number; b: number };
  const parse = (c: string) => {
    const m = /rgba?\(([^)]+)\)/.exec(c);
    if (!m) return null;
    const [r = 0, g = 0, b = 0, a = 1] = m[1]!.split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r, g, b, a };
  };
  const lum = (c: Rgb) => {
    const f = (v: number) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const ratio = (a: Rgb, b: Rgb) => {
    const x = lum(a);
    const y = lum(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  const same = (a: Rgb | null, b: Rgb | null) => !!a && !!b && Math.round(a.r) === Math.round(b.r) && Math.round(a.g) === Math.round(b.g) && Math.round(a.b) === Math.round(b.b);
  // the five tokens of the sheet (tokens.css): paper, ink, the board; the pen and the magenta are never a ring
  const PAPER: Rgb = { r: 255, g: 255, b: 255 };
  const INK: Rgb = { r: 17, g: 17, b: 17 };
  const BOARD: Rgb = { r: 232, g: 228, b: 218 };
  const klass = typeof el.className === 'string' ? el.className : '';
  const name = `${el.tagName.toLowerCase()}${klass ? `.${klass.split(' ')[0]}` : ''} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 28)}"`;
  const plate = el.matches(sel.plate);

  // 1. Is it covered? The topmost element at three points of the part of the box that is inside the screen, and the box against the title block's.
  const r = el.getBoundingClientRect();
  const vw = document.documentElement.clientWidth;
  const vh = document.documentElement.clientHeight;
  const top = Math.max(r.top, 0);
  const bottom = Math.min(r.bottom, vh);
  let hidden = '';
  if (r.width > 0 && r.height > 0) {
    if (bottom - top < Math.min(r.height, 12) - 0.5) hidden = `only ${Math.round(bottom - top)}px of ${Math.round(r.height)}px is inside the screen`;
    // The title block: a control that is not in it must not meet it. The language block stands in its place and hides it, so it is not measured then.
    const tb = document.querySelector<HTMLElement>(sel.tb);
    if (!hidden && tb && !tb.contains(el) && !el.closest(sel.block) && tb.checkVisibility({ checkVisibilityCSS: true })) {
      const b = tb.getBoundingClientRect();
      const w = Math.min(r.right, b.right) - Math.max(r.left, b.left);
      const h = Math.min(bottom, b.bottom) - Math.max(top, b.top);
      if (w > 1 && h > 1) hidden = `meets the title block by ${Math.round(h)}px`;
    }
    // Something fixed or sticky (the title block, a sheet) that is not the element's own container.
    const fixedAbove = (hit: Element) => {
      for (let n: Element | null = hit; n && n !== document.body; n = n.parentElement) {
        const pos = getComputedStyle(n).position;
        if ((pos === 'fixed' || pos === 'sticky') && !n.contains(el)) return n;
      }
      return null;
    };
    const cx = Math.min(Math.max(r.left + r.width / 2, 1), vw - 1);
    // A shape drawn in a picture is stacked by the drawing, so only its centre is looked at; a control is looked at top, middle and bottom.
    const ys = el instanceof SVGElement ? [(top + bottom) / 2] : [top + 2, (top + bottom) / 2, bottom - 2];
    for (const y of ys) {
      if (hidden) break;
      if (y < 0 || y >= vh) continue;
      const hit = document.elementFromPoint(cx, y);
      const cover = hit ? fixedAbove(hit) : null;
      if (cover) {
        hidden = `covered at y=${Math.round(y)} by ${cover.tagName.toLowerCase()}.${String(cover.className).split(' ')[0]}`;
        break;
      }
    }
  }

  // 2a. A plate on a picture draws no outline: its hit area fills ink with a paper edge (rings.css).
  if (plate) {
    const hit = el.querySelector(sel.hit);
    const hs = hit ? getComputedStyle(hit) : null;
    if (!hs || !same(parse(hs.fill), INK) || !same(parse(hs.stroke), PAPER)) return { label: name, hidden, fault: 'the plate on the picture does not fill its hit area with ink and a paper edge', ground: 'picture', ringContrast: 0, plate };
    return { label: name, hidden, fault: '', ground: 'picture', ringContrast: ratio(INK, PAPER), plate };
  }
  // 2b. A picture that is a link draws an inside line: a paper line beside an ink one (system.css, `.pic:focus-visible::after`).
  if (el.matches(sel.pic)) {
    const after = getComputedStyle(el, '::after');
    const line = Number.parseFloat(after.outlineWidth) >= 2.45 && after.outlineStyle === 'solid' && same(parse(after.outlineColor), INK) && Number.parseFloat(after.borderTopWidth) >= 2.45 && same(parse(after.borderTopColor), PAPER);
    if (after.content === 'none' || !line) return { label: name, hidden, fault: 'the picture that is a link has no inside line', ground: 'picture', ringContrast: 0, plate };
    return { label: name, hidden, fault: '', ground: 'picture', ringContrast: ratio(INK, PAPER), plate };
  }

  // 2c. The ring. The control draws it, or (a switch, a date field with a hidden input) the box beside it that the control sits in.
  const hasRing = (n: HTMLElement) => {
    const s = getComputedStyle(n);
    return s.outlineStyle !== 'none' && Number.parseFloat(s.outlineWidth) >= 2.45;
  };
  let owner: HTMLElement | null = el;
  if (!hasRing(el)) {
    const near = [el.parentElement, el.parentElement?.parentElement, el.closest('label')] as (HTMLElement | null)[];
    const beside = [...(el.parentElement?.children ?? [])].filter((n) => n !== el) as HTMLElement[];
    owner = [...near, ...beside].find((n) => n && hasRing(n)) ?? null;
  }
  if (!owner) return { label: name, hidden, fault: 'no focus ring', ground: 'unknown', ringContrast: 0, plate };
  const os = getComputedStyle(owner);
  const width = Number.parseFloat(os.outlineWidth);
  // the medium line (2.5 px), or the heavy one (4 px) that a figure's ring sits on
  if (os.outlineStyle !== 'solid' || !(Math.abs(width - 2.5) < 0.06 || Math.abs(width - 4) < 0.06)) return { label: name, hidden, fault: `outline is ${os.outlineStyle} ${os.outlineWidth}`, ground: 'unknown', ringContrast: 0, plate };
  const ring = parse(os.outlineColor)!;
  const offset = Number.parseFloat(os.outlineOffset);
  if (el.closest(sel.strips)) {
    // flush with the sheet's edge or a cell in a strip: inside, in the control's own text colour
    if (offset >= 0) return { label: name, hidden, fault: `the ring of a control in a strip stands outside it (offset ${offset}px)`, ground: 'unknown', ringContrast: 0, plate };
    if (!same(ring, parse(getComputedStyle(el).color))) return { label: name, hidden, fault: `the ring of a control in a strip is ${os.outlineColor}, not the control's own text colour ${getComputedStyle(el).color}`, ground: 'unknown', ringContrast: 0, plate };
  } else if (!same(ring, INK) && !same(ring, PAPER)) {
    return { label: name, hidden, fault: `the ring is ${os.outlineColor}, neither ink nor paper`, ground: 'unknown', ringContrast: 0, plate };
  }

  // The ground behind the ring: the box's own fill when the ring is drawn inside it; outside, the shadow that covers the ring's whole width
  // (an inked key sits on a 6 px ink shadow), else the nearest opaque ancestor.
  const inside = offset < 0;
  let ground: Rgb = PAPER;
  const shadow = inside ? null : /(rgba?\([^)]+\))\s+-?[\d.]+px\s+-?[\d.]+px\s+([\d.]+)px\s+([\d.]+)px/.exec(os.boxShadow);
  const shadowGround = shadow && Number.parseFloat(shadow[2]!) === 0 && Number.parseFloat(shadow[3]!) >= offset + width - 0.01 ? parse(shadow[1]!) : null;
  // On a picture: a canvas, image or video lies under the ring (a point just outside the box) or is the box's own content.
  const box = owner.getBoundingClientRect();
  const under = document.elementsFromPoint(Math.max(box.left - 3, 0.5), box.top + box.height / 2).concat(document.elementsFromPoint(box.left + box.width / 2, Math.max(box.top - 3, 0.5)));
  let picture = under.some((n) => n.matches('canvas, img, video')) || !!owner.querySelector(':scope > canvas, :scope > img, :scope > video');
  if (shadowGround && shadowGround.a > 0.95) {
    ground = shadowGround;
  } else {
    for (let n: HTMLElement | null = inside ? owner : owner.parentElement; n; n = n.parentElement) {
      const s = getComputedStyle(n);
      const bg = parse(s.backgroundColor);
      if (s.backgroundImage !== 'none' && !s.backgroundImage.includes('gradient')) picture = true;
      if (bg && bg.a > 0.95) {
        ground = bg;
        break;
      }
    }
  }
  const kind: Stop['ground'] = lum(ground) < 0.1 ? 'ink' : same(ground, BOARD) ? 'board' : 'paper';
  if (picture) {
    // A photograph is not one colour: the ring is held against the pixels beside it, by the test, from a screenshot.
    const probe: Probe = { x: box.left, y: box.top, w: box.width, h: box.height, offset, ringLum: lum(ring) };
    return { label: name, hidden, fault: '', ground: 'picture', ringContrast: -1, plate, probe };
  }
  return { label: name, hidden, fault: '', ground: kind, ringContrast: ratio(ring, ground), plate };
}

/**
 * The ring's contrast against the picture beside it. A ring that covers the distances `offset` to `offset + 3` from the box's
 * edge (outward is positive) has the picture just outside it at `offset + 4` to `offset + 8`; the mean light of those pixels is
 * the ground. A screenshot of the box and that margin is read.
 */
async function ringOnPicture(page: Page, probe: Probe): Promise<number> {
  const vw = page.viewportSize()?.width ?? 360;
  const vh = page.viewportSize()?.height ?? 800;
  const pad = Math.max(0, probe.offset + 8);
  const x = Math.max(0, Math.floor(probe.x - pad));
  const y = Math.max(0, Math.floor(probe.y - pad));
  const width = Math.min(vw, Math.ceil(probe.x + probe.w + pad)) - x;
  const height = Math.min(vh, Math.ceil(probe.y + probe.h + pad)) - y;
  if (width < 2 || height < 2) return 0;
  const { data, info } = await sharp(await page.screenshot({ clip: { x, y, width, height } }))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const scale = info.width / width;
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const near = probe.offset + 4;
  const far = probe.offset + 8;
  let sum = 0;
  let count = 0;
  for (let py = 0; py < info.height; py++) {
    for (let px = 0; px < info.width; px++) {
      const cx = x + (px + 0.5) / scale;
      const cy = y + (py + 0.5) / scale;
      const dx = Math.max(probe.x - cx, cx - (probe.x + probe.w), 0);
      const dy = Math.max(probe.y - cy, cy - (probe.y + probe.h), 0);
      // outward from the box's edge is positive, inward negative
      const s = dx > 0 || dy > 0 ? Math.max(dx, dy) : -Math.min(cx - probe.x, probe.x + probe.w - cx, cy - probe.y, probe.y + probe.h - cy);
      if (s < near || s > far) continue;
      const i = (py * info.width + px) * info.channels;
      sum += 0.2126 * lin(data[i]!) + 0.7152 * lin(data[i + 1]!) + 0.0722 * lin(data[i + 2]!);
      count += 1;
    }
  }
  if (count === 0) return 0;
  const ground = sum / count;
  return (Math.max(probe.ringLum, ground) + 0.05) / (Math.min(probe.ringLum, ground) + 0.05);
}

async function tabThrough(page: Page, where: string, minStops: number, maxStops = 260) {
  const problems: string[] = [];
  const grounds: Record<string, number> = { paper: 0, ink: 0, board: 0, picture: 0 };
  let plates = 0;
  // Start from the top of the page: blur, scroll up and move the sequential-focus starting point (a click on a link
  // that has since left the page would otherwise leave it near the footer).
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    window.scrollTo(0, 0);
    document.getSelection()?.setPosition(document.body, 0);
  });
  const seen = new Set<string>();
  let stops = 0;
  // A page that has put the focus on its last control (the settings page, once "Erase my checks and issues" is pressed, puts it
  // on "Keep", the safe answer) keeps the browser's starting point there after the blur: the first Tab then leaves the page, and
  // the next one comes in at the top. Up to two such empty stops are let pass before the first real one; after a real stop an
  // empty one is the end of the walk.
  let empty = 0;
  for (let i = 0; i < maxStops; i++) {
    await page.keyboard.press('Tab');
    const id = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return '';
      const path: string[] = [];
      for (let n: HTMLElement | null = el; n && n !== document.body; n = n.parentElement) path.push(`${n.tagName}:${[...(n.parentElement?.children ?? [])].indexOf(n)}`);
      return path.join('/');
    });
    if (!id && stops === 0 && empty < 2) {
      empty++;
      continue;
    }
    if (!id || seen.has(id)) break;
    seen.add(id);
    stops++;
    await page.waitForTimeout(40);
    const stop = await page.evaluate(readStop, SELECTORS);
    if (!stop) continue;
    if (stop.hidden) problems.push(`${where}: ${stop.label} is ${stop.hidden}`);
    if (stop.probe) stop.ringContrast = await ringOnPicture(page, stop.probe);
    if (stop.fault) problems.push(`${where}: ${stop.label}: ${stop.fault}`);
    else if (stop.ringContrast < MIN_RING) problems.push(`${where}: ${stop.label}: the focus ring is ${stop.ringContrast.toFixed(2)}:1 against its ${stop.ground} ground (needs ${MIN_RING}:1)`);
    if (stop.ground in grounds) grounds[stop.ground] = (grounds[stop.ground] ?? 0) + 1;
    if (stop.plate) plates++;
  }
  if (stops < minStops) problems.push(`${where} has ${stops} focusable things, expected at least ${minStops}`);
  return { problems, grounds, plates, stops };
}

/** Every screen and state the browser tests can open at the phone's size, except those that need a camera (`e2e/screens.ts`). */
const VISIT = SCREENS.filter((s) => s.needs === undefined);

for (const lang of LANGS) {
  test(`tabbing never leaves the focused control under the title block, and the ring shows on paper, on ink, on the board and on a picture (${lang})`, async ({ context }) => {
    // each screen is its own page, so that the routes and the language of one screen are not left in the next
    test.setTimeout(1_800_000);
    const problems: string[] = [];
    const grounds: Record<string, number> = { paper: 0, ink: 0, board: 0, picture: 0 };
    let plates = 0;
    for (const screen of VISIT) {
      const page = await context.newPage();
      try {
        await screen.open(page, lang);
        const r = await tabThrough(page, `${screen.name} (${lang})`, FEW_STOPS.has(screen.name) ? 1 : 3);
        problems.push(...r.problems);
        for (const k of Object.keys(grounds)) grounds[k] = (grounds[k] ?? 0) + (r.grounds[k] ?? 0);
        plates += r.plates;
      } finally {
        await page.close();
      }
    }
    expect(problems).toEqual([]);
    // The proof is only worth something if each ground was met. The board is the desk round a laptop sheet; at a phone's size it is seen only where a picture waits.
    expect(grounds.paper, 'focus stops on paper').toBeGreaterThan(10);
    expect(grounds.ink, 'focus stops on ink (an inked key of the title block)').toBeGreaterThan(0);
    expect(grounds.picture, 'focus stops on a picture').toBeGreaterThan(0);
    expect(plates, 'focus stops on a number plate on a picture').toBeGreaterThan(0);
  });
}

test('the language block holds the focus and its two words are reached by Tab and by the arrow keys', async ({ page }) => {
  // a fresh context: no language is stored, so the block asks over the page the person came to
  await page.goto(`/units/${PLANT.project}/${PLANT.sheet}`);
  const block = page.locator(SEL.langBlock);
  await expect(block).toBeVisible();
  await expect(block, 'the block is a modal dialog').toHaveAttribute('role', 'dialog');
  await expect(block).toHaveAttribute('aria-modal', 'true');
  await expect(block, 'the block itself holds the focus, no word does').toBeFocused();
  await expect(page.locator(S.behindBlock), 'the page behind is inert').toHaveCount(1);

  const english = block.getByRole('button', { name: said(W.english, 'en'), exact: true });
  const hindi = block.getByRole('button', { name: said(W.hindi, 'en'), exact: true });
  await page.keyboard.press('Tab');
  await expect(english, 'Tab focuses English').toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(hindi, 'ArrowRight focuses the Hindi word').toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(english, 'ArrowLeft goes back to English').toBeFocused();

  // Tab never reaches a control of the page behind: it stays in the block, or leaves the page altogether
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    const where = await page.evaluate((blockSelector) => {
      const el = document.activeElement;
      return !el || el === document.body || el === document.documentElement || el.closest(blockSelector) ? '' : `${el.tagName.toLowerCase()}.${String(el.getAttribute('class') ?? '').split(' ')[0]}`;
    }, SEL.langBlock);
    expect(where, `Tab number ${i + 1} is still in the block or out of the page`).toBe('');
  }

  // Enter on the Hindi word chooses it
  await hindi.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await expect(block, 'the block drops away once the word is chosen').toHaveCount(0, { timeout: 10_000 });
});
