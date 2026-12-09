import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { MEASURED } from './fixtures/measured';
import { OLD_STORAGE, STORAGE } from './env';
import { chooseLang, expectShell, newSession, onScreen, switchLang, useSession } from './helpers';
import { S, W as SHELL } from './pins/shell';
import { landmarks } from './probes';
import { GONE, SEL } from './selectors';
import { seedPhotoCheck } from './seed';
import { type Lang, W, said } from './words';

/**
 * What every screen shares: the name and the line after it, the language switch (two links), the skip link, no Sun mode, none of
 * the old chrome, values saved under the old storage keys, the server's headers, and no parts page in the production build.
 * Written by reading the finished code and not run.
 */

const PAGES = ['/', '/site', '/model/shanti-a', '/checks', '/new', '/sheets/shanti-a', '/a/shanti-a/P1', '/privacy', '/records/plant-sample', '/units/plant-sample/F3', '/scoreboard', '/nowhere'];
const LANGS: readonly Lang[] = ['en', 'hi'];

/** The pages that are one phone column at any width: a plain phone page, a state, or the camera screens. */
const PHONE_ALWAYS = new Set(['/checks', '/a/shanti-a/P1', '/privacy', '/units/plant-sample/F3', '/nowhere']);
/** The scoreboard is drawn in the wide frame at any width. */
const WIDE_ALWAYS = new Set(['/scoreboard']);
/** Pages whose finished code has no h1 in the state a fresh visitor sees (the model before an element is picked, the drawing reader before a drawing, a state page). */
const NO_H1 = new Set(['/model/shanti-a', '/new', '/nowhere']);

function frameOf(route: string, width: number): 'phone' | 'wide' {
  if (WIDE_ALWAYS.has(route)) return 'wide';
  if (PHONE_ALWAYS.has(route)) return 'phone';
  return width >= 1024 ? 'wide' : 'phone';
}

/** Opens a page in a language and waits until it has left its loading state. */
async function open(page: import('@playwright/test').Page, route: string, lang: Lang): Promise<void> {
  await chooseLang(page, lang);
  await page.goto(route);
  await expect(page.locator(SEL.main)).toBeVisible();
  await expect(page.locator(S.busy)).toHaveCount(0);
  await page.waitForLoadState('networkidle');
}

const oldName = /pramaan|प्रमाण/i;
const nameAndLine = (lang: Lang): string => `${said(W.name, lang)}: ${said(W.line, lang)}`;

for (const lang of LANGS) {
  for (const route of PAGES) {
    test(`every page carries the shell: ${route} (${lang})`, async ({ page }) => {
      await open(page, route, lang);
      const width = page.viewportSize()?.width;
      if (width === undefined) throw new Error('The page has no viewport size.');
      await expectShell(page, lang, frameOf(route, width));
      const problems = (await landmarks(page)).filter((p) => !(NO_H1.has(route) && /^0 h1 headings/.test(p)));
      expect(problems, `landmarks of ${route}`).toEqual([]);
    });
  }
}

for (const lang of LANGS) {
  test(`the name is Setout, followed by the job (${lang})`, async ({ page }) => {
    await open(page, '/', lang);
    // The start page puts the name and its line in the first line of the header; every other page has the project's name there, or the name alone.
    const first = page.locator(SEL.projectLink).first();
    await expect(first).toHaveText(nameAndLine(lang));
    await expect(first).toHaveAttribute('href', '/');
    await expect(page).toHaveTitle(nameAndLine(lang));

    await open(page, '/nowhere', lang);
    const alone = page.locator(SEL.projectLink).first();
    await expect(alone).toHaveText(said(W.name, lang));
    await expect(alone).toHaveAttribute('href', '/');
  });
}

for (const route of PAGES) {
  test(`the title of ${route} ends with the job and the old name is nowhere`, async ({ page }) => {
    for (const lang of LANGS) {
      await open(page, route, lang);
      await expect(page).toHaveTitle(new RegExp(`${nameAndLine(lang).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
      expect(await page.title(), `the title of ${route} (${lang})`).not.toMatch(oldName);
      expect(await page.locator('body').innerText(), `the text of ${route} (${lang})`).not.toMatch(oldName);
    }
  });
}

test('the manifest names the product and not the old name', async ({ request }) => {
  const res = await request.get('/manifest.webmanifest');
  expect(res.status()).toBe(200);
  const text = await res.text();
  expect(text).toContain(said(W.name, 'en'));
  expect(text).not.toMatch(oldName);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });

  test('the language switch is two links and the choice is remembered', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator(SEL.main)).toBeVisible();
    const nav = page.locator(SEL.lang);
    await expect(nav).toHaveAccessibleName(said(W.language, 'en'));
    await expect(nav.getByRole('link')).toHaveCount(2);
    await expect(page.locator(SEL.langEn)).toHaveText(said(W.english, 'en'));
    await expect(page.locator(SEL.langHi)).toHaveText(said(W.hindi, 'en'));
    await expect(page.locator(SEL.langEn)).toHaveAttribute('aria-current', 'true');
    await expect(page.locator(SEL.langHi)).not.toHaveAttribute('aria-current', /.*/);
    for (const old of ['EN', 'हिं']) {
      await expect(page.getByRole('link', { name: old, exact: true }), `no link named ${old}`).toHaveCount(0);
      await expect(page.getByRole('button', { name: old, exact: true }), `no button named ${old}`).toHaveCount(0);
    }

    await switchLang(page, 'hi');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(said(SHELL.job, 'hi'));
    await expect(page.locator(SEL.langHi)).toHaveAttribute('aria-current', 'true');
    await expect(page.locator(SEL.langEn)).not.toHaveAttribute('aria-current', /.*/);
    await expect(nav).toHaveAccessibleName(said(W.language, 'hi'));

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
    expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE.lang)).toBe(JSON.stringify('hi'));

    await switchLang(page, 'en');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(said(SHELL.job, 'en'));
    await expect(page.locator(SEL.langEn)).toHaveAttribute('aria-current', 'true');
    await expect(nav).toHaveAccessibleName(said(W.language, 'en'));
  });

  test('?lang=hi in the address is honoured and remembered, and the switch keeps the rest of the address', async ({ page }) => {
    await page.goto('/privacy?lang=hi');
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
    await expect(page.locator(SEL.lang)).toHaveAccessibleName(said(W.language, 'hi'));
    await page.goto('/privacy');
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
    expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE.lang)).toBe(JSON.stringify('hi'));

    // A fresh address, in English: the Hindi link carries what the address already holds, and its own language.
    await switchLang(page, 'en');
    await page.goto('/checks?sel=abc');
    await expect(page.locator(SEL.main)).toBeVisible();
    const href = page.locator(SEL.langHi);
    await expect(href).toHaveAttribute('href', /sel=abc/);
    await expect(href).toHaveAttribute('href', /lang=hi/);
  });

  test('each language link is a 48 px target and the Devanagari one is never under 18 px', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator(SEL.main)).toBeVisible();
    for (const link of [SEL.langEn, SEL.langHi]) {
      const box = await page.locator(link).boundingBox();
      expect(box, `${link} has a box`).not.toBeNull();
      expect(box!.height, `${link} is at least 48 px high`).toBeGreaterThanOrEqual(48);
    }
    const size = await page.locator(SEL.langHi).evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(size, 'the Devanagari link on the English page').toBeGreaterThanOrEqual(18);
  });

  test('the skip link is the first stop and leads to the content', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator(SEL.main)).toBeVisible();
    await page.keyboard.press('Tab');
    const skip = page.locator(SEL.skip);
    await expect(skip).toBeFocused();
    await expect(skip).toHaveText(said(W.skip, 'en'));
    await onScreen(skip, 'the skip link', 360);
    const box = await skip.boundingBox();
    expect(box!.height, 'the skip link is at least 48 px high').toBeGreaterThanOrEqual(48);
    await page.keyboard.press('Enter');
    await expect(page.locator(SEL.main)).toBeFocused();
  });

  test('a language and a session saved under the old keys are carried over', async ({ page, context }) => {
    // Seed from a page of its own: it never opens a document, so it leaves nothing in the browser's storage.
    const seeder = await context.newPage();
    const { session } = await seedPhotoCheck(seeder, MEASURED, newSession());
    await seeder.close();

    await page.addInitScript(
      ([newLang, newSession, oldLang, oldSession, id]) => {
        try {
          if (localStorage.getItem(newLang as string) === null && localStorage.getItem(newSession as string) === null) {
            localStorage.setItem(oldLang as string, JSON.stringify('hi'));
            localStorage.setItem(oldSession as string, id as string);
          }
        } catch {
          /* private mode */
        }
      },
      [STORAGE.lang, STORAGE.session, OLD_STORAGE.lang, OLD_STORAGE.session, session],
    );
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
    await page.goto('/checks');
    await expect(page.locator(SEL.checkRow)).toHaveCount(1);
    expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE.lang)).toBe(JSON.stringify('hi'));
    expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE.session)).toBe(session);
    expect(await page.evaluate((key) => localStorage.getItem(key), OLD_STORAGE.session), 'the old key is moved, not copied').toBeNull();
  });
});

test.describe('a device that asks for more contrast', () => {
  test.use({ contrast: 'more' });

  for (const lang of LANGS) {
    test(`there is no Sun mode (${lang})`, async ({ page }) => {
      // The two keys the old switch could have left: the old name's and the new name's, both set to "high".
      const keys = [OLD_STORAGE.lang, STORAGE.lang].map((k) => k.replace('lang', 'contrast'));
      await page.addInitScript((names) => {
        try {
          for (const name of names) localStorage.setItem(name, JSON.stringify('high'));
        } catch {
          /* private mode */
        }
      }, keys);
      await open(page, '/', lang);
      for (const role of ['button', 'link', 'switch', 'checkbox'] as const) {
        await expect(page.getByRole(role, { name: /sun mode|धूप/i }), `no ${role} for Sun mode`).toHaveCount(0);
      }
      // Every attribute of the old look (not a class, not a storage prefix) is absent from `html`.
      for (const old of GONE.filter((g) => !g.startsWith('.') && !g.endsWith('.'))) {
        await expect(page.locator('html'), `html has no ${old}`).not.toHaveAttribute(old, /.*/);
      }
      await expect(page.getByText('Your device asks for more contrast.')).toHaveCount(0);
    });
  }
});

for (const route of PAGES) {
  test(`the old chrome is gone: ${route}`, async ({ page }) => {
    await open(page, route, 'en');
    for (const old of GONE.filter((g) => g.startsWith('.'))) {
      await expect(page.locator(old), `nothing matches the old ${old}`).toHaveCount(0);
    }
    // The only footer on a page is the foot band, and a page has at most one.
    await expect(page.locator(S.anyFooter)).toHaveCount(await page.locator(SEL.foot).count());
    expect(await page.locator(SEL.foot).count()).toBeLessThanOrEqual(1);
  });
}

test('the server sends its security headers on pages and on the API', async ({ page }) => {
  const res = await page.goto('/');
  const headers = res?.headers() ?? {};
  expect(headers['content-security-policy']).toContain("default-src 'self'");
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(headers['x-content-type-options']).toBe('nosniff');
  const api = await page.request.get('/api/health');
  expect(api.headers()['content-security-policy']).toContain("default-src 'self'");
  expect(api.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(api.headers()['x-content-type-options']).toBe('nosniff');

  // Nothing on any page may be blocked by that policy: the two Anek faces are served by the product itself, so nothing is fetched from another host.
  const blocked: string[] = [];
  page.on('console', (m) => /Content Security Policy/i.test(m.text()) && blocked.push(m.text()));
  for (const route of PAGES) {
    await page.goto(route);
    await page.waitForLoadState('networkidle');
  }
  expect(blocked).toEqual([]);
});

test('the parts page does not exist in the production build', async ({ page }) => {
  await useSession(page);
  await page.goto('/design');
  await expect(page.locator(SEL.stateWhat)).toHaveText(said(SHELL.notFound, 'en'));
  const dir = path.resolve('dist/web/assets');
  expect(existsSync(dir), 'the production build is in dist/web/assets').toBe(true);
  const text = readdirSync(dir)
    .filter((f) => f.endsWith('.js'))
    .map((f) => readFileSync(path.join(dir, f), 'utf8'))
    .join('\n');
  expect(text).not.toContain(SHELL.designTitle.en);
  expect(text).not.toContain(SHELL.designPart.en);
});
