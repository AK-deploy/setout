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
 * so a later choice made in Settings is kept across reloads. With a stored language the first-landing block (S0) does not show:
 * a test of S0 itself must NOT call this.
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

/**
 * A project's name as a screen writes it. The record keeps "Shanti Residency · Block A"; no screen joins two facts with a middle
 * dot (the brief's rule), so the product's `plain()` writes a space in its place, and so does this.
 */
export function shownName(name: string): string {
  return name.replace(/\s*·\s*/g, ' ');
}

/** Changes the language where the product keeps its one place for it: the language row of Settings. Waits for the page to follow. */
export async function setLanguageInSettings(page: Page, to: Lang): Promise<void> {
  await page.goto('/privacy');
  await page.getByRole('radio', { name: to === 'hi' ? 'हिन्दी' : 'English', exact: true }).click();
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

/** The title block at the foot of the sheet, where a person acts. */
export function titleBlock(page: Page): Locator {
  return page.locator(SEL.titleBlock);
}

/**
 * What every screen has: the language on `html`, one main landmark, one sheet page, one title block (or, on a page that holds only
 * a state, one state page), no language switch and no first-landing block (a language is stored), the title that ends with the
 * name and its line, and none of what the design removed. One markup serves the phone and the laptop, so there is no frame.
 */
export async function expectShell(page: Page, lang: Lang): Promise<void> {
  const other: Lang = lang === 'en' ? 'hi' : 'en';
  await expect(page.locator('html'), 'html carries the language').toHaveAttribute('lang', lang);

  await expect(page.locator(SEL.main), 'exactly one main landmark').toHaveCount(1);
  await expect(page.locator(SEL.main)).toBeVisible();
  await expect(page.locator(SEL.page), 'exactly one sheet page').toHaveCount(1);

  if ((await page.locator(SEL.titleBlock).count()) === 0) {
    await expect(page.locator(SEL.statePage), 'a page with no title block holds only a state').toHaveCount(1);
  } else {
    await expect(page.locator(SEL.titleBlock), 'exactly one title block').toHaveCount(1);
  }

  // The language is chosen once; there is no switch on a screen.
  await expect(page.getByRole('navigation', { name: said(W.language, lang) }), 'no language switch').toHaveCount(0);
  await expect(page.getByRole('link', { name: other === 'hi' ? 'हिन्दी' : 'English', exact: true }), 'no link to the other language').toHaveCount(0);
  await expect(page.locator(SEL.langBlock), 'no first-landing block: a language is stored').toHaveCount(0);

  // The title is the page's own words, then the name and its line (`pageTitle` of web/src/ui/kit/Page.tsx).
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
 * The keys of the title block's action area: when there are two, the main one is inked and last, on the right where the thumb is,
 * and the first is not inked (SPEC section 2). With one key nothing is asserted about ink.
 */
export async function expectKeyOrder(page: Page): Promise<void> {
  const keys = page.locator(SEL.tbAct).first().locator(SEL.key);
  const n = await keys.count();
  if (n !== 2) return;
  await expect(keys.nth(0), 'the first key is not inked').not.toHaveClass(/(^|\s)key--ink(\s|$)/);
  await expect(keys.nth(1), 'the last key is the inked, main one').toHaveClass(/(^|\s)key--ink(\s|$)/);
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
 * Makes one check on the virtual site in the language given, and returns the id of the stored check. The wait may show first (the
 * sheet changes when the string closes); the page ends on its result.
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

/**
 * Stores the camera's measure before the page loads, as the product keeps it (`remember('focal', f0 / long)` in
 * web/src/ui/capture/session.ts: the focal length as a fraction of the long side, as JSON under `setout.focal`), so that a camera
 * test starts measured. The measuring step needs the code seen from both stations, which a still camera never gives.
 */
export async function storeFocal(page: Page, value: number): Promise<void> {
  await page.addInitScript(
    ([key, v]) => {
      try {
        localStorage.setItem(key as string, JSON.stringify(v));
      } catch {
        /* private mode */
      }
    },
    [STORAGE.focal, value],
  );
}
