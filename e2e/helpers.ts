import { randomUUID } from 'node:crypto';
import { expect, type Locator, type Page } from '@playwright/test';
import { PROOF_DIR, STORAGE } from './env';
import { GONE, SEL } from './selectors';
import { type Lang, type Pin, W, said } from './words';

/** Shared by the tests. Not a test file: playwright.config.ts only runs *.e2e.ts and *.setup.ts. */

export type { Lang } from './words';

/**
 * Where the review screenshots are written: PROOF_DIR of the environment, or test-results/proof (in .gitignore). They are
 * for a person to look at and are not committed.
 */
export { PROOF_DIR };

/** The address of a stored check: its id is 20 hexadecimal characters (`server/check.ts`). */
export const CHECK_URL = /\/checks\/[0-9a-f]{20}(\?|$)/;

/** A session id as the product accepts one: 16 to 64 characters of letters, digits, underscore and hyphen (`server/ids.ts`). This one is 40. */
export function newSession(): string {
  return `e2e-${randomUUID()}`;
}

/**
 * Puts a session in the page before any script of the page runs, under the key the product reads. The product keeps it as a
 * plain string (`web/src/lib/session.ts`), not as JSON. Returns the id, so a test can send it as `x-session` or read the store.
 */
export async function useSession(page: Page, id: string = newSession()): Promise<string> {
  await page.addInitScript(
    ([key, value]) => {
      try {
        localStorage.setItem(key as string, value as string);
      } catch {
        /* private mode: the page then makes a session of its own and a seeded check is not in it */
      }
    },
    [STORAGE.session, id],
  );
  return id;
}

/**
 * Chooses the interface language the way the product remembers it: under `setout.lang`, as JSON, only when nothing is stored yet,
 * so a later switch made in the page is kept across reloads.
 */
export async function chooseLang(page: Page, lang: Lang): Promise<void> {
  await page.addInitScript(
    ([key, value]) => {
      try {
        if (!localStorage.getItem(key as string)) localStorage.setItem(key as string, JSON.stringify(value));
      } catch {
        /* private mode */
      }
    },
    [STORAGE.lang, lang],
  );
}

/** Switches the language with the two links of the header, and waits for the page to follow. */
export async function switchLang(page: Page, to: Lang): Promise<void> {
  await page.locator(to === 'hi' ? SEL.langHi : SEL.langEn).first().click();
  await expect(page.locator('html')).toHaveAttribute('lang', to);
}

/**
 * A control found by its words, whether the product draws it as a link or as a button. The name is the whole accessible name,
 * so a control that carries a second line (a button's small reason) is found with its own pattern, not with this.
 */
export function act(scope: Page | Locator, pin: Pin, lang: Lang, vars?: Record<string, string | number>): Locator {
  const name = said(pin, lang, vars);
  return scope.getByRole('link', { name, exact: true }).or(scope.getByRole('button', { name, exact: true }));
}

/** The ink band at the foot of a phone screen. */
export function foot(page: Page): Locator {
  return page.locator(SEL.foot);
}

/**
 * What every screen has: the language on `html`, one main landmark, the header, the labelled language switch with the current
 * language marked, the frame, the title that ends with the name and its line, and none of what the design removed.
 * A wide page may carry the header in its side with a class of its own, and a finding's header is the one-row `hdr-row`, so the
 * header is required on a phone page only, in either form.
 */
export async function expectShell(page: Page, lang: Lang, frame: 'phone' | 'wide'): Promise<void> {
  const other: Lang = lang === 'en' ? 'hi' : 'en';
  await expect(page.locator('html'), 'html carries the language').toHaveAttribute('lang', lang);

  await expect(page.locator(SEL.main), 'exactly one main landmark').toHaveCount(1);
  await expect(page.locator(SEL.main)).toBeVisible();

  if (frame === 'phone') {
    await expect(page.locator(SEL.header).or(page.locator(SEL.headerRow)), 'one header on a phone page').toHaveCount(1);
    await expect(page.locator(SEL.header).or(page.locator(SEL.headerRow))).toBeVisible();
  }

  const nav = page.locator(SEL.lang);
  await expect(nav, 'one language switch').toHaveCount(1);
  await expect(nav).toHaveAccessibleName(said(W.language, lang));
  await expect(page.locator(SEL.lang + ` a[lang="${lang}"]`), 'the current language is marked').toHaveAttribute('aria-current', 'true');
  await expect(page.locator(SEL.lang + ` a[lang="${other}"]`), 'the other language is not marked').not.toHaveAttribute('aria-current', /.*/);

  await expect(page.locator(frame === 'phone' ? SEL.phone : SEL.wide), `the page is in the ${frame} frame`).toHaveCount(1);
  await expect(page.locator(frame === 'phone' ? SEL.wide : SEL.phone), `the page is not in the ${frame === 'phone' ? 'wide' : 'phone'} frame`).toHaveCount(0);

  await expect(page, 'the title ends with the name and its line').toHaveTitle(new RegExp(`${escapeRe(`${said(W.name, lang)}: ${said(W.line, lang)}`)}$`));

  // The Sun switch is gone: no control, and no contrast attribute on the page.
  for (const role of ['button', 'link', 'switch', 'checkbox'] as const) {
    await expect(page.getByRole(role, { name: /sun mode|धूप/i }), `no ${role} for Sun mode`).toHaveCount(0);
  }
  // Nothing of the old look: a class of GONE must match nothing; an attribute of GONE is not on `html`.
  for (const old of GONE) {
    if (old.startsWith('.')) await expect(page.locator(old), `nothing matches the old ${old}`).toHaveCount(0);
    else if (!old.endsWith('.')) await expect(page.locator('html'), `html has no ${old}`).not.toHaveAttribute(old, /.*/);
  }
}

function escapeRe(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * The two buttons of the foot band in the order of the settled point 4: the outlined one first and on the left, the main one
 * second and on the right, where the thumb is.
 */
export async function expectFootOrder(page: Page): Promise<void> {
  const two = page.locator(SEL.footTwo);
  const controls = two.getByRole('link').or(two.getByRole('button'));
  await expect(controls, 'two controls in the foot band').toHaveCount(2);
  await expect(controls.nth(0), 'the first control is the outlined one').toHaveClass(/(^|\s)btn--alt(\s|$)/);
  await expect(controls.nth(1), 'the second control is the main one').not.toHaveClass(/(^|\s)btn--alt(\s|$)/);
  const first = await controls.nth(0).boundingBox();
  const second = await controls.nth(1).boundingBox();
  expect(first, 'the first control has a box').not.toBeNull();
  expect(second, 'the second control has a box').not.toBeNull();
  expect(second!.x, 'the main control is to the right of the outlined one').toBeGreaterThan(first!.x);
}

/** After scrolling to it, the thing ends at or above the top of the foot band (settled point 2): nothing is read from under the band. */
export async function aboveFoot(page: Page, locator: Locator, what: string): Promise<void> {
  await locator.first().scrollIntoViewIfNeeded();
  const box = await locator.first().boundingBox();
  const band = await foot(page).boundingBox();
  expect(box, `${what} has a box`).not.toBeNull();
  expect(band, 'the foot band has a box').not.toBeNull();
  expect(box!.y + box!.height, `${what} ends above the foot band`).toBeLessThanOrEqual(band!.y + 0.5);
}

/** The text is on the screen: rendered, with a box, inside the width, and not removed from view by a hidden or faded ancestor or a closed `<details>`. */
export async function onScreen(loc: Locator, what: string, width: number): Promise<void> {
  await expect(loc.first(), `${what} is visible`).toBeVisible();
  const box = await loc.first().boundingBox();
  expect(box, `${what} has a box`).not.toBeNull();
  expect(box!.x, `${what} starts inside the screen`).toBeGreaterThanOrEqual(-0.5);
  expect(box!.x + box!.width, `${what} ends inside the screen`).toBeLessThanOrEqual(width + 0.5);
  const hidden = await loc.first().evaluate((el) => {
    for (let n: Element | null = el; n; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) < 1) return `${n.tagName}.${n.className} ${s.visibility} ${s.display} ${s.opacity}`;
      if (n.tagName === 'DETAILS' && !(n as HTMLDetailsElement).open && n !== el && !el.closest('summary')) return 'inside a closed <details>';
    }
    return '';
  });
  expect(hidden, `${what} is not hidden`).toBe('');
}

/**
 * The words are in the flow of the page: never a toast, a tooltip, a dialog or a `title`. A status or an alert region is not
 * allowed either, except the kit's own state message (`section.state`), which is in the flow and is announced on purpose.
 */
export async function inFlow(loc: Locator, what: string): Promise<void> {
  const holder = await loc.first().evaluate(
    (el, state) => {
      const announced = '[role="status"], [role="alert"]';
      const other = '[role="tooltip"], [role="dialog"], dialog, .toast, .snackbar, .tooltip, [title]';
      for (let n: Element | null = el; n; n = n.parentElement) {
        if (n.matches(other)) return `${n.tagName}.${n.className}`;
        if (n.matches(announced) && !n.matches(state)) return `${n.tagName}.${n.className}`;
      }
      return '';
    },
    SEL.state,
  );
  expect(holder, `${what} must be in the page flow`).toBe('');
}

/**
 * Makes one check on the virtual site in the language given, and returns the id of the stored check. With no model connected the
 * check is stored with no findings; the page ends on its result.
 */
export async function runSiteCheck(page: Page, lang: Lang): Promise<string> {
  await page.goto('/site');
  await act(page, W.check, lang).click();
  await expect(page).toHaveURL(CHECK_URL, { timeout: 45_000 });
  const id = /\/checks\/([0-9a-f]{20})/.exec(new URL(page.url()).pathname)?.[1];
  if (!id) throw new Error(`The address ${page.url()} holds no check id.`);
  return id;
}

/** Opens a stored check, with an optional query such as `?n=3`, and waits for the page's main landmark. */
export async function openCheck(page: Page, id: string, query = ''): Promise<void> {
  await page.goto(`/checks/${id}${query}`);
  await expect(page.locator(SEL.main)).toBeVisible();
}
