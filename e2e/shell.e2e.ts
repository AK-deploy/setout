import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { MEASURED } from './fixtures/measured';
import { OLD_STORAGE, STORAGE } from './env';
import { chooseLang, expectShell, newSession, onScreen, shownName, useSession } from './helpers';
import { S, W as SHELL } from './pins/shell';
import { landmarks } from './probes';
import { GONE, SEL } from './selectors';
import { seedPhotoCheck } from './seed';
import { type Lang, W, said } from './words';

/**
 * What every screen shares: it is a sheet in the stored language, the name (the wordmark on the start page, the job in a sheet's
 * title block), the language asked once on a first landing and then only in Settings (there is no switch on a screen), the skip
 * link, no Sun mode, none of the old chrome, values saved under the old storage keys, the server's headers, and no parts page in
 * the production build. Written by reading the finished code and not run.
 */

const PAGES = ['/', '/site', '/model/shanti-a', '/checks', '/new', '/sheets/shanti-a', '/a/shanti-a/P1', '/privacy', '/records/plant-sample', '/units/plant-sample/F3', '/scoreboard', '/nowhere'];
const LANGS: readonly Lang[] = ['en', 'hi'];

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
      await expectShell(page, lang);
      // every route has one h1, with no exception: a page with none gives a screen reader no top heading
      expect(await landmarks(page), `landmarks of ${route}`).toEqual([]);
    });
  }
}

for (const lang of LANGS) {
  test(`the name is Setout on the start page, and a sheet names its job in its title block (${lang})`, async ({ page }) => {
    await open(page, '/', lang);
    // A first visit: the wordmark is the page's name, drawn, and named for a screen reader.
    const mark = page.locator(S.wordmark).first();
    await expect(mark).toBeVisible();
    await expect(mark).toHaveAccessibleName(said(W.name, lang));

    // A sheet: line 1 of its title block is the sheet, line 2 its job (the sample project, as its record writes the name), the mark cell the view.
    await open(page, '/site', lang);
    await expect(page.locator(SEL.tbSub).first()).toHaveText(shownName(said(SHELL.siteProject, lang)));
    await expect(page.locator(SEL.tbMark).first()).toHaveText(said(SHELL.siteMark, lang));
  });
}

// One test for each language, each on a page of its own: `chooseLang` writes the language only where none is stored yet, so a
// second language chosen on the same page would never be shown.
for (const lang of LANGS) {
  for (const route of PAGES) {
    test(`the title of ${route} ends with the job and the old name is nowhere (${lang})`, async ({ page }) => {
      await open(page, route, lang);
      await expect(page).toHaveTitle(new RegExp(`${nameAndLine(lang).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
      expect(await page.title(), `the title of ${route} (${lang})`).not.toMatch(oldName);
      expect(await page.locator('body').innerText(), `the text of ${route} (${lang})`).not.toMatch(oldName);
    });
  }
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

  test('a first landing asks for the language once, and the choice is remembered', async ({ page }) => {
    // Nothing is stored in a fresh context, so the page the person came to is shown with the block over it.
    await page.goto('/units/plant-sample/F3');
    const block = page.locator(SEL.langBlock);
    await expect(block).toBeVisible();
    await expect(block).toHaveAttribute('role', 'dialog');
    await expect(block).toHaveAccessibleName(said(SHELL.blockName, 'en'));
    // exactly two words, each in its own script, and nothing else to press or read
    await expect(block.getByRole('button')).toHaveCount(2);
    await expect(block.getByRole('link')).toHaveCount(0);
    await expect(block.getByRole('button', { name: said(W.english, 'en'), exact: true })).toHaveAttribute('lang', 'en');
    await expect(block.getByRole('button', { name: said(W.hindi, 'en'), exact: true })).toHaveAttribute('lang', 'hi');
    const spoken = (await block.innerText()).split(/\s+/).filter((word) => word !== '');
    expect(spoken, 'the block holds the two words and no sentence').toEqual([said(W.english, 'en'), said(W.hindi, 'en')]);

    // the sheet behind stands inert, and Tab never leaves the block
    expect(await page.locator(SEL.main).evaluate((el) => el.closest('[inert]') !== null), 'the sheet behind is inert').toBe(true);
    for (let press = 1; press <= 3; press++) {
      await page.keyboard.press('Tab');
      const outside = await page.evaluate((blockSelector) => {
        const now = document.activeElement;
        return now !== null && now !== document.body && now.closest(blockSelector) === null;
      }, SEL.langBlock);
      expect(outside, `Tab ${press} stays in the block`).toBe(false);
    }

    // a press changes the page at once, the block goes, and the title block's key is said in the chosen language
    await block.getByRole('button', { name: said(W.hindi, 'en'), exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
    await expect(block).toHaveCount(0, { timeout: 2000 });
    await expect(page.locator(SEL.titleBlock).locator(SEL.key).first()).toHaveText(said(W.startCamera, 'hi'));
    expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE.lang)).toBe(JSON.stringify('hi'));

    // asked once: the next landing has no block and the language stays
    await page.reload();
    await expect(page.locator(SEL.main)).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
    await expect(page.locator(SEL.langBlock)).toHaveCount(0);
    expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE.lang)).toBe(JSON.stringify('hi'));
  });

  test('?lang=hi in the address sets the language silently: no block, and it is remembered', async ({ page }) => {
    await page.goto('/site?lang=hi');
    await expect(page.locator(SEL.main)).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
    await expect(page.locator(SEL.langBlock), 'no block when the address names the language').toHaveCount(0);
    await page.goto('/');
    await expect(page.locator(SEL.main)).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
    await expect(page.locator(SEL.langBlock)).toHaveCount(0);
    expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE.lang)).toBe(JSON.stringify('hi'));
  });

  test('the two words of the language block are equal: the same size and weight, each at least 48 px', async ({ page }) => {
    await page.goto('/');
    const block = page.locator(SEL.langBlock);
    await expect(block).toBeVisible();
    const words = block.getByRole('button');
    await expect(words).toHaveCount(2);
    const looks: { size: string; weight: string }[] = [];
    for (let i = 0; i < 2; i++) {
      const word = words.nth(i);
      const box = await word.boundingBox();
      expect(box, `word ${i + 1} has a box`).not.toBeNull();
      expect(box!.height, `word ${i + 1} is at least 128 px high`).toBeGreaterThanOrEqual(128);
      expect(box!.width, `word ${i + 1} is at least 48 px wide`).toBeGreaterThanOrEqual(48);
      looks.push(await word.evaluate((el) => ({ size: getComputedStyle(el).fontSize, weight: getComputedStyle(el).fontWeight })));
      // neither word is the focused one before a key is pressed
      expect(await word.evaluate((el) => el.matches(':focus-visible')), `word ${i + 1} shows no focus ring`).toBe(false);
    }
    expect(looks[0]!.size, 'the size of the two words').toBe('38px');
    expect(looks[1], 'the two words look alike').toEqual(looks[0]);
    // the block itself holds the focus, so a first key press has somewhere to go from
    await expect(block).toBeFocused();
  });

  test('the language lives in Settings as one row, and nowhere else', async ({ page }) => {
    await chooseLang(page, 'en');
    for (const route of ['/', '/site', '/checks', '/new']) {
      await page.goto(route);
      await expect(page.locator(SEL.main)).toBeVisible();
      for (const role of ['button', 'link', 'radio'] as const) {
        await expect(page.getByRole(role, { name: said(W.hindi, 'en'), exact: true }), `${route} has no ${role} named ${said(W.hindi, 'en')}`).toHaveCount(0);
      }
    }
    await page.goto('/privacy');
    const group = page.getByRole('radiogroup', { name: said(W.language, 'en') });
    await expect(group).toHaveCount(1);
    await expect(group.getByRole('radio')).toHaveCount(2);
    await group.getByRole('radio', { name: said(W.hindi, 'en'), exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
    expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE.lang)).toBe(JSON.stringify('hi'));
  });

  test('the skip link is the first stop and leads to the content', async ({ page }) => {
    // a language is stored, so the first landing's block does not stand over the page
    await chooseLang(page, 'en');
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
    await expect(page.locator(SEL.langBlock), 'an old stored language counts as chosen: no block').toHaveCount(0);
    await page.goto('/checks');
    await expect(page.locator(S.checkLink)).toHaveCount(1);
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
    // The only footer on a page is its title block, and a page has at most one (a page that holds only a state has none).
    await expect(page.locator(S.anyFooter)).toHaveCount(await page.locator(SEL.titleBlock).count());
    expect(await page.locator(SEL.titleBlock).count()).toBeLessThanOrEqual(1);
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

  // Nothing on any page may be blocked by that policy: the three faces of the design are served by the product itself, so nothing is fetched from another host.
  const blocked: string[] = [];
  page.on('console', (m) => /Content Security Policy/i.test(m.text()) && blocked.push(m.text()));
  for (const route of PAGES) {
    await page.goto(route);
    await page.waitForLoadState('networkidle');
  }
  expect(blocked).toEqual([]);
});

// The parts page is the specimen sheet of the new kit (web/src/ui/Design.tsx): every key, cell, row, tag and pictogram once. It is for development only.
test('the parts page does not exist in the production build', async ({ page }) => {
  await chooseLang(page, 'en');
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
});
