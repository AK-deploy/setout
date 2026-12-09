import { expect, type Page, test } from '@playwright/test';
import sharp from 'sharp';
import type { Lang } from './helpers';
import { S } from './pins/focus';
import { SCREENS } from './screens';

/**
 * K41, docs/DESIGN.md and the foot band. Written by reading the finished code (`web/src/styles/system.css`, `web/src/ui/draw/`)
 * and not run.
 *  1. Tabbing through each phone screen never leaves the focused control under the foot band (`footer.foot` is `position: sticky`
 *     and `html { scroll-padding-bottom: var(--foot-h) }` keeps a focused control above it), nor under anything else fixed or sticky.
 *  2. The focus ring is `outline: 3px solid`: ink on paper (`:focus-visible`) and paper on ink (`.foot`, `.capband`), and it
 *     differs from its ground by at least 3:1. A number plate on a picture (`a.pu-plate`) takes the same ink ring; a photograph has
 *     no one colour, so its ring is held against the pixels beside it.
 */

const LANGS: readonly Lang[] = ['en', 'hi'];
/** The ring's least contrast against its ground (WCAG 1.4.11). */
const MIN_RING = 3;

test.use({ viewport: { width: 360, height: 800 }, hasTouch: true });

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
  ground: 'paper' | 'ink' | 'picture' | 'unknown';
  /** On paper and on ink, the ring's contrast with its ground; on a picture, set from the pixels (`probe`). */
  ringContrast: number;
  /** A number plate drawn on a picture. */
  plate: boolean;
  /** Set when the ground is a picture: the box to read the pixels beside the ring from. */
  probe?: Probe;
};

/** One focus stop, read inside the page. Self-contained: it runs through page.evaluate. `plateSelector` is the plate on a picture. */
function readStop(plateSelector: string): Stop | null {
  const el = document.activeElement as HTMLElement | null;
  if (!el || el === document.body || el === document.documentElement) return null;
  const parse = (c: string) => {
    const m = /rgba?\(([^)]+)\)/.exec(c);
    if (!m) return null;
    const [r = 0, g = 0, b = 0, a = 1] = m[1]!.split(/[ ,/]+/).filter(Boolean).map(Number);
    return { r, g, b, a };
  };
  const lum = (c: { r: number; g: number; b: number }) => {
    const f = (v: number) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const ratio = (a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }) => {
    const x = lum(a);
    const y = lum(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  const klass = typeof el.className === 'string' ? el.className : '';
  const name = `${el.tagName.toLowerCase()}${klass ? `.${klass.split(' ')[0]}` : ''} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 28)}"`;
  const plate = el.matches(plateSelector);

  // 1. Is it covered? The topmost element at three points of the part of the box that is inside the screen.
  const r = el.getBoundingClientRect();
  const vw = document.documentElement.clientWidth;
  const vh = document.documentElement.clientHeight;
  const top = Math.max(r.top, 0);
  const bottom = Math.min(r.bottom, vh);
  let hidden = '';
  if (r.width > 0 && r.height > 0) {
    if (bottom - top < Math.min(r.height, 12) - 0.5) hidden = `only ${Math.round(bottom - top)}px of ${Math.round(r.height)}px is inside the screen`;
    // Something fixed or sticky (the foot band, a sheet) that is not the element's own container.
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
      if (y < 0 || y >= vh) continue;
      const hit = document.elementFromPoint(cx, y);
      const cover = hit ? fixedAbove(hit) : null;
      if (cover) {
        hidden = `covered at y=${Math.round(y)} by ${cover.tagName.toLowerCase()}.${String(cover.className).split(' ')[0]}`;
        break;
      }
    }
  }

  // 2. The ring. The control draws it, or (a switch, a date field with a hidden input) the box beside it that the control sits in.
  const hasRing = (n: HTMLElement) => {
    const s = getComputedStyle(n);
    return s.outlineStyle !== 'none' && Number.parseFloat(s.outlineWidth) >= 2.5;
  };
  let owner: HTMLElement | null = el;
  if (!hasRing(el)) {
    const near = [el.parentElement, el.parentElement?.parentElement, el.closest('label')] as (HTMLElement | null)[];
    const beside = [...(el.parentElement?.children ?? [])].filter((n) => n !== el) as HTMLElement[];
    owner = [...near, ...beside].find((n) => n && hasRing(n)) ?? null;
  }
  if (!owner) return { label: name, hidden, fault: 'no focus ring', ground: 'unknown', ringContrast: 0, plate };
  const os = getComputedStyle(owner);
  if (os.outlineStyle !== 'solid' || Number.parseFloat(os.outlineWidth) < 2.95) return { label: name, hidden, fault: `outline is ${os.outlineStyle} ${os.outlineWidth}`, ground: 'unknown', ringContrast: 0, plate };
  const ring = parse(os.outlineColor)!;

  // The ground behind the ring: the box's own fill when the ring is drawn inside it, else the nearest opaque ancestor. Paper is white.
  const inside = Number.parseFloat(os.outlineOffset) < 0;
  let ground = { r: 255, g: 255, b: 255 };
  let kind: Stop['ground'] = 'paper';
  // On a picture: a plate drawn in the picture, or a canvas, image or video lies under the ring (a point just outside the box) or is the box's own content.
  const box = owner.getBoundingClientRect();
  const under = document.elementsFromPoint(Math.max(box.left - 3, 0.5), box.top + box.height / 2).concat(document.elementsFromPoint(box.left + box.width / 2, Math.max(box.top - 3, 0.5)));
  let picture = plate || under.some((n) => n.matches('canvas, img, video')) || !!owner.querySelector(':scope > canvas, :scope > img, :scope > video');
  for (let n: HTMLElement | null = inside ? owner : owner.parentElement; n; n = n.parentElement) {
    const s = getComputedStyle(n);
    const bg = parse(s.backgroundColor);
    if (s.backgroundImage !== 'none' && !s.backgroundImage.includes('gradient')) picture = true;
    if (bg && bg.a > 0.95) {
      ground = bg;
      break;
    }
  }
  if (lum(ground) < 0.1) kind = 'ink';
  if (picture) {
    // A photograph is not one colour: the ring is held against the pixels beside it, by the test, from a screenshot.
    const probe: Probe = { x: box.left, y: box.top, w: box.width, h: box.height, offset: Number.parseFloat(os.outlineOffset), ringLum: lum(ring) };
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

async function tabThrough(page: Page, where: string, maxStops = 260) {
  const problems: string[] = [];
  const grounds: Record<string, number> = { paper: 0, ink: 0, picture: 0 };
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
    const stop = await page.evaluate(readStop, S.picturePlate);
    if (!stop) continue;
    if (stop.hidden) problems.push(`${where}: ${stop.label} is ${stop.hidden}`);
    if (stop.probe) stop.ringContrast = await ringOnPicture(page, stop.probe);
    if (stop.fault) problems.push(`${where}: ${stop.label}: ${stop.fault}`);
    else if (stop.ringContrast < MIN_RING) problems.push(`${where}: ${stop.label}: the focus ring is ${stop.ringContrast.toFixed(2)}:1 against its ${stop.ground} ground (needs ${MIN_RING}:1)`);
    if (stop.ground in grounds) grounds[stop.ground] = (grounds[stop.ground] ?? 0) + 1;
    if (stop.plate) plates++;
  }
  expect(stops, `${where} has focusable things`).toBeGreaterThan(3);
  return { problems, grounds, plates, stops };
}

/** Every phone screen and state the browser tests can open, except those that need a camera (`e2e/screens.ts`). */
const VISIT = SCREENS.filter((s) => s.frame === 'phone' && s.needs === undefined);

for (const lang of LANGS) {
  test(`tabbing never leaves the focused control under the foot band, and the ring shows on paper, on ink and on a picture (${lang})`, async ({ context }) => {
    // each screen is its own page, so that the routes and the language of one screen are not left in the next
    test.setTimeout(1_800_000);
    const problems: string[] = [];
    const grounds: Record<string, number> = { paper: 0, ink: 0, picture: 0 };
    let plates = 0;
    for (const screen of VISIT) {
      const page = await context.newPage();
      try {
        await screen.open(page, lang);
        const r = await tabThrough(page, `${screen.name} (${lang})`);
        problems.push(...r.problems);
        for (const k of Object.keys(grounds)) grounds[k] = (grounds[k] ?? 0) + (r.grounds[k] ?? 0);
        plates += r.plates;
      } finally {
        await page.close();
      }
    }
    expect(problems).toEqual([]);
    // The proof is only worth something if each ground was met.
    expect(grounds.paper, 'focus stops on paper').toBeGreaterThan(10);
    expect(grounds.ink, 'focus stops on ink (the foot band)').toBeGreaterThan(0);
    expect(grounds.picture, 'focus stops on a picture').toBeGreaterThan(0);
    expect(plates, 'focus stops on a number plate on a picture').toBeGreaterThan(0);
  });
}
