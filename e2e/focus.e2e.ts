import { expect, type Page, test } from '@playwright/test';
import { CHECK_BUTTON, type Lang, openFirstCheck } from './helpers';

/**
 * K41, docs/DESIGN.md 3.1, 3.5 and section 6 rule 7.
 *  1. Tabbing through each screen on a phone never leaves the focused element under the fixed bar, the top bar or a
 *     bottom sheet: the topmost thing at the focused element's centre, and at its top and bottom edge inside the
 *     screen, is the element itself or part of it.
 *  2. The focus ring is a 3 px solid line that differs from its ground by at least 3:1, on paper (accent), on ink
 *     (amber) and on a picture (ink with a white line, so it reads on any picture).
 */

test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });

type Stop = {
  label: string;
  hidden: string;
  ring: string;
  ground: 'paper' | 'ink' | 'picture' | 'unknown';
  ringContrast: number;
};

/** One focus stop, read inside the page. Self-contained: it runs through page.evaluate. */
function readStop(): Stop | null {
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
  const name = `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? `.${el.className.split(' ')[0]}` : ''} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 28)}"`;

  // 1. Is it covered? The topmost element at three points of the part of the box that is inside the screen.
  const r = el.getBoundingClientRect();
  const vw = document.documentElement.clientWidth;
  const vh = document.documentElement.clientHeight;
  const top = Math.max(r.top, 0);
  const bottom = Math.min(r.bottom, vh);
  let hidden = '';
  if (r.width > 0 && r.height > 0) {
    if (bottom - top < Math.min(r.height, 12) - 0.5) hidden = `only ${Math.round(bottom - top)}px of ${Math.round(r.height)}px is inside the screen`;
    // Something fixed or sticky (the action bar, a bottom sheet, the top bar) that is not the element's own container.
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

  // 2. The ring. A marker in a picture draws its ring on a child (halo); a switch draws it on its label.
  let owner: HTMLElement | null = el;
  if (el.matches('.marker, [class*="marker"]') && el.querySelector('.halo')) {
    const halo = getComputedStyle(el.querySelector('.halo') as Element);
    const stroke = parse(halo.stroke);
    const ok = stroke && stroke.r < 40 && Number.parseFloat(halo.strokeWidth) >= 3;
    return { label: name, hidden, ring: ok ? 'marker halo, 3 px ink stroke on a white fill' : `marker halo is ${halo.stroke} ${halo.strokeWidth}`, ground: 'picture', ringContrast: ok ? 21 : 0 };
  }
  const hasRing = (n: HTMLElement) => {
    const s = getComputedStyle(n);
    return s.outlineStyle !== 'none' && Number.parseFloat(s.outlineWidth) >= 2.5;
  };
  if (!hasRing(el)) owner = ([el.parentElement, el.parentElement?.parentElement, el.closest('label')].find((n) => n && hasRing(n as HTMLElement)) as HTMLElement | undefined) ?? null;
  if (!owner) return { label: name, hidden, ring: 'no focus ring', ground: 'unknown', ringContrast: 0 };
  const os = getComputedStyle(owner);
  if (os.outlineStyle !== 'solid' || Number.parseFloat(os.outlineWidth) < 2.95) return { label: name, hidden, ring: `outline is ${os.outlineStyle} ${os.outlineWidth}`, ground: 'unknown', ringContrast: 0 };
  const ring = parse(os.outlineColor)!;

  // The ground behind the ring: the box's own fill when the ring is drawn inside it, else the nearest opaque ancestor.
  const inside = Number.parseFloat(os.outlineOffset) < 0;
  let ground = { r: 243, g: 239, b: 230 };
  let kind: Stop['ground'] = 'paper';
  // On a picture: a canvas, image or video lies under the ring (a point just outside the box) or is the box's own content.
  const probe = owner.getBoundingClientRect();
  const under = document.elementsFromPoint(Math.max(probe.left - 3, 0.5), probe.top + probe.height / 2).concat(document.elementsFromPoint(probe.left + probe.width / 2, Math.max(probe.top - 3, 0.5)));
  let picture = under.some((n) => n.matches('canvas, img, video')) || !!owner.querySelector(':scope > canvas, :scope > img, :scope > video');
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
    // On a picture the ring is ink, and the 2 px white line outside it (border) keeps it readable on any pixels.
    // The white line is the box's own border (a picture frame) or a 2 px pseudo-element drawn round a control.
    const line = (cs: CSSStyleDeclaration) => {
      const c = parse(cs.borderTopColor);
      return !!c && c.r > 250 && c.g > 250 && c.b > 250 && Number.parseFloat(cs.borderTopWidth) >= 2 && cs.borderTopStyle === 'solid';
    };
    const white = line(os) || line(getComputedStyle(owner, '::after'));
    const inkRing = ratio(ring, { r: 255, g: 255, b: 255 });
    return { label: name, hidden, ring: white ? 'ink ring with a white line' : `picture ring has no white line (${os.outlineColor} ring, border ${os.borderTopColor} ${os.borderTopWidth})`, ground: 'picture', ringContrast: white ? inkRing : 0 };
  }
  return { label: name, hidden, ring: os.outlineColor, ground: kind, ringContrast: ratio(ring, ground) };
}

async function tabThrough(page: Page, where: string, maxStops = 260) {
  const problems: string[] = [];
  const grounds: Record<string, number> = { paper: 0, ink: 0, picture: 0 };
  // Start from the top of the page: blur, scroll up and move the sequential-focus starting point (a click on a link
  // that has since left the page would otherwise leave it near the footer).
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    window.scrollTo(0, 0);
    document.getSelection()?.setPosition(document.body, 0);
  });
  const seen = new Set<string>();
  let stops = 0;
  for (let i = 0; i < maxStops; i++) {
    await page.keyboard.press('Tab');
    const id = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return '';
      const path: string[] = [];
      for (let n: HTMLElement | null = el; n && n !== document.body; n = n.parentElement) path.push(`${n.tagName}:${[...(n.parentElement?.children ?? [])].indexOf(n)}`);
      return path.join('/');
    });
    if (!id || seen.has(id)) break;
    seen.add(id);
    stops++;
    await page.waitForTimeout(40);
    const stop = await page.evaluate(readStop);
    if (!stop) continue;
    if (stop.hidden) problems.push(`${where}: ${stop.label} is ${stop.hidden}`);
    if (stop.ring === 'no focus ring' || stop.ring.startsWith('outline is') || stop.ring.startsWith('marker halo is') || stop.ring.startsWith('picture ring')) problems.push(`${where}: ${stop.label}: ${stop.ring}`);
    else if (stop.ringContrast < 3) problems.push(`${where}: ${stop.label}: focus ring ${stop.ring} is ${stop.ringContrast.toFixed(2)}:1 against its ground (needs 3:1)`);
    if (stop.ground in grounds) grounds[stop.ground] = (grounds[stop.ground] ?? 0) + 1;
  }
  expect(stops, `${where} has focusable things`).toBeGreaterThan(3);
  return { problems, grounds, stops };
}

async function runCheck(page: Page, lang: Lang) {
  await page.goto('/site');
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: CHECK_BUTTON[lang] }).click();
  await expect(page.locator('.finding').first()).toBeVisible({ timeout: 45_000 });
  await page.waitForLoadState('networkidle');
}

for (const lang of ['en', 'hi'] as const) {
  test(`tabbing never leaves the focused element under a fixed bar, and the ring shows on paper, ink and a picture (${lang})`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.addInitScript((l) => {
      if (!localStorage.getItem('pramaan.lang')) localStorage.setItem('pramaan.lang', JSON.stringify(l));
    }, lang);
    const problems: string[] = [];
    const grounds: Record<string, number> = { paper: 0, ink: 0, picture: 0 };
    const visit = async (name: string, open: () => Promise<void>) => {
      await open();
      const r = await tabThrough(page, `${name} (${lang})`);
      problems.push(...r.problems);
      for (const k of Object.keys(grounds)) grounds[k] = (grounds[k] ?? 0) + (r.grounds[k] ?? 0);
    };
    await visit('home', async () => {
      await page.goto('/');
      await page.waitForLoadState('networkidle');
    });
    await visit('site', async () => {
      await page.goto('/site');
      await page.waitForLoadState('networkidle');
    });
    await visit('site with a result', () => runCheck(page, lang));
    await visit('check detail', async () => {
      await openFirstCheck(page);
      // A fresh load, so that the keyboard starts at the top rather than where the click on the list was.
      await page.goto(page.url());
      await page.waitForLoadState('networkidle');
    });
    await visit('checks', async () => {
      await page.goto('/checks');
      await page.waitForLoadState('networkidle');
    });
    await visit('new project', async () => {
      await page.goto('/new');
      await page.waitForLoadState('networkidle');
    });
    await visit('model', async () => {
      await page.goto('/model/shanti-a');
      await page.waitForLoadState('networkidle');
    });
    await visit('privacy', async () => {
      await page.goto('/privacy');
      await page.waitForLoadState('networkidle');
    });
    expect(problems).toEqual([]);
    // The proof is only worth something if each ground was met.
    expect(grounds.paper, 'focus stops on paper').toBeGreaterThan(10);
    expect(grounds.ink, 'focus stops on ink').toBeGreaterThan(0);
    expect(grounds.picture, 'focus stops on a picture').toBeGreaterThan(0);
  });
}
