/**
 * The start page (first visit and returning phone), Settings with erasing, the measured page, the empty list of checks and the one
 * message pattern of the states: no connection, a server that cannot be reached, a bad address, an answer the server did give,
 * and loading. Written by reading the finished code (`web/src/ui/Home.tsx`, `start/*`, `Privacy.tsx`, `kit/State.tsx`,
 * `Checks.tsx`, `server/app.ts`) and not run.
 *
 * Every count is worked out from what the server holds (`GET /api/checks`, `/api/issues`, `/api/health`), never typed.
 * Where the finished code differs from the task as first written, the code is followed; `e2e/pins/start.ts` lists each case.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { CheckRun, Health, Issue } from '../shared/api';
import { FRAME, PLANT, STORAGE } from './env';
import { MEASURED } from './fixtures/measured';
import { act, chooseLang, expectKeyOrder, expectShell, titleBlock, useSession, type Lang } from './helpers';
import { PROJECT_BODY, S, W as P } from './pins/start';
import { seedPhotoCheck } from './seed';
import { SEL } from './selectors';
import { RETIRED, said, W, type Pin } from './words';

test.use({ viewport: { width: 360, height: 800 }, hasTouch: true });

const LANGS: readonly Lang[] = ['en', 'hi'];

/** A key that is inked (the main one). */
const INK = /(^|\s)key--ink(\s|$)/;
/** A sentence ends in one of these: a full stop, a danda, a question mark or an exclamation mark. The start page and Settings hold none. */
const SENTENCE = /[.।?!]/;

/** A count said as the settings screen says it: "1 check", "3 checks", "1 issue", "0 issues" (Hindi "1 जाँच", "3 जाँचें", "1 इश्यू", "0 इश्यू"). */
function counted(n: number, what: 'check' | 'issue', lang: Lang): string {
  if (what === 'check') return lang === 'en' ? `${n} check${n === 1 ? '' : 's'}` : n === 1 ? '1 जाँच' : `${n} जाँचें`;
  return lang === 'en' ? `${n} issue${n === 1 ? '' : 's'}` : `${n} इश्यू`;
}

/** Collects what the page reports as an error, so a test can say that it reported none. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console error: ${m.text()}`);
  });
  return errors;
}

/** What the server holds for a session. */
async function held(page: Page, session: string): Promise<{ checks: CheckRun[]; issues: Issue[]; health: Health }> {
  const headers = { 'x-session': session };
  const checks = await page.request.get('/api/checks', { headers });
  expect(checks.status(), 'GET /api/checks').toBe(200);
  const issues = await page.request.get('/api/issues', { headers });
  expect(issues.status(), 'GET /api/issues').toBe(200);
  const health = await page.request.get('/api/health');
  expect(health.status(), 'GET /api/health').toBe(200);
  return {
    checks: ((await checks.json()) as { checks: CheckRun[] }).checks,
    issues: ((await issues.json()) as { issues: Issue[] }).issues,
    health: (await health.json()) as Health,
  };
}

/** The state message of the kit, on a page that stands on the sheet, with its sentence, what to do, and its one key. */
async function expectState(page: Page, lang: Lang, parts: { what: Pin; todo?: Pin; button?: Pin }): Promise<Locator> {
  await expectShell(page, lang);
  const state = page.locator(SEL.statePage).locator(SEL.state);
  await expect(state, 'one state message').toHaveCount(1);
  await expect(state.locator(SEL.stateWhat)).toHaveText(said(parts.what, lang));
  if (parts.todo) await expect(state.getByText(said(parts.todo, lang), { exact: true })).toBeVisible();
  if (parts.button) {
    await expect(state.locator(SEL.key), 'one key').toHaveCount(1);
    await expect(act(state, parts.button, lang), `the key "${said(parts.button, lang)}"`).toBeVisible();
  }
  return state;
}

for (const lang of LANGS) {
  test(`the start page on a first visit: the picture, the name, the sample job, six places, two keys, and no sentence (${lang})`, async ({ page }) => {
    await chooseLang(page, lang);
    const errors = watchErrors(page);
    await page.goto('/');
    await expect(page.locator(SEL.main)).toBeVisible();
    await expectShell(page, lang);

    // The picture is one link to the virtual site, and the picture inside it names itself.
    const picture = page.getByRole('link', { name: said(P.heroLink, lang), exact: true });
    await expect(picture, 'one link named for the picture').toHaveCount(1);
    await expect(picture).toHaveAttribute('href', '/site');
    await expect(page.locator(S.hero), 'one start picture').toHaveCount(1);
    await expect(picture.getByRole('img', { name: said(P.heroImage, lang), exact: true }), 'the picture is named with its description').toHaveCount(1);

    // The name is the page's one heading.
    await expect(page.getByRole('heading', { level: 1 }), 'one h1').toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1, name: said(W.name, lang), exact: true })).toHaveCount(1);
    await expect(page.locator(S.wordmark)).toHaveCount(1);

    // The sample job: its name and the key that checks a unit on its floor sheet.
    const job = page.locator(S.job);
    await expect(job, 'one job block').toHaveCount(1);
    await expect(job).toContainText(said(P.plant, lang));
    await expect(job.locator(S.jobGo)).toHaveCount(1);
    await expect(act(job, P.checkUnit, lang)).toHaveAttribute('href', `/units/${PLANT.project}/${PLANT.sheet}?from=home`);

    // Six places: the job's three, then the application's three.
    const own = page.getByRole('navigation', { name: said(P.thisJob, lang), exact: true });
    const app = page.getByRole('navigation', { name: said(P.places, lang), exact: true });
    await expect(own.getByRole('link')).toHaveText([said(P.qrSheets, lang), said(P.units, lang), said(P.records, lang)]);
    await expect(app.getByRole('link')).toHaveText([said(P.checks, lang), said(P.model, lang), said(P.settings, lang)]);
    const addresses = [
      [own, ['/sheets/' + PLANT.project, `/units/${PLANT.project}/${PLANT.sheet}?from=home`, '/records/' + PLANT.project]],
      [app, ['/checks', '/model/shanti-a', '/privacy']],
    ] as const;
    for (const [row, hrefs] of addresses) {
      for (const [i, href] of hrefs.entries()) await expect(row.getByRole('link').nth(i)).toHaveAttribute('href', href);
    }
    const ownBox = await own.boundingBox();
    const appBox = await app.boundingBox();
    expect(ownBox, 'the job row has a box').not.toBeNull();
    expect(appBox, 'the application row has a box').not.toBeNull();
    expect(ownBox!.y + ownBox!.height, 'the job row is above the application row').toBeLessThanOrEqual(appBox!.y + 0.5);

    // The title block holds two keys: a new project (paper) and the virtual site (inked, last).
    const block = titleBlock(page);
    await expect(block.locator(SEL.key), 'two keys in the title block').toHaveCount(2);
    await expect(block.locator(SEL.key)).toHaveText([said(P.newProject, lang), said(P.virtualSite, lang)]);
    await expect(act(block, P.newProject, lang)).toHaveAttribute('href', '/new');
    await expect(act(block, P.newProject, lang)).not.toHaveClass(INK);
    await expect(act(block, P.virtualSite, lang)).toHaveAttribute('href', '/site');
    await expect(act(block, P.virtualSite, lang)).toHaveClass(INK);
    await expectKeyOrder(page);

    // No sentence: no full stop, danda, question mark or exclamation mark anywhere on the page, and none of the retired words.
    await expect(page.locator(SEL.notice), 'no notice on the start page').toHaveCount(0);
    const text = await page.locator('body').innerText();
    expect(text, 'the start page holds no sentence').not.toMatch(SENTENCE);
    for (const word of RETIRED) expect(text, `the start page does not say "${word}"`).not.toContain(word);

    await page.waitForLoadState('networkidle');
    expect(errors, 'the start page reports no error').toEqual([]);
  });
}

test('a phone that holds a job gets it as a title block, with one inked key', async ({ page }) => {
  const session = await useSession(page);
  await chooseLang(page, 'en');
  const made = await page.request.post('/api/projects', { headers: { 'x-session': session }, data: PROJECT_BODY });
  expect(made.status(), 'POST /api/projects').toBe(201);
  const project = (await made.json()) as { id: string; name: string };
  // What opening a job leaves in the browser: the id and the name, newest first (`rememberJob` in web/src/lib/project.ts).
  await page.addInitScript(
    ([key, id, name]) => {
      try {
        localStorage.setItem(key as string, JSON.stringify([{ id, name }]));
      } catch {
        /* private mode: the page then offers the first visit */
      }
    },
    [STORAGE.jobs, project.id, project.name],
  );
  await page.goto('/');
  await expect(page.locator(SEL.main)).toBeVisible();
  await expectShell(page, 'en');

  // The first visit's picture is gone; the job leads, as a title block with its name.
  await expect(page.locator(S.hero), 'a returning phone has no start picture').toHaveCount(0);
  await expect(page.locator(S.job).first()).toContainText(project.name);

  // One inked key on the page: the lead job's check. The title block holds one key, a new project.
  await expect(page.locator(SEL.inkKey), 'one inked key').toHaveCount(1);
  await expect(page.locator(S.job).first().locator(SEL.inkKey)).toHaveCount(1);
  await expect(page.locator(S.job).first().locator(S.jobGo)).toHaveClass(INK);
  const block = titleBlock(page);
  await expect(block.locator(SEL.key), 'one key in the title block').toHaveCount(1);
  await expect(act(block, P.newProject, 'en')).toHaveAttribute('href', '/new');
  await expect(act(block, P.newProject, 'en')).not.toHaveClass(INK);

  // The places follow the job: the model link opens their project.
  await expect(act(page.locator(SEL.main), P.model, 'en')).toHaveAttribute('href', `/model/${project.id}`);
  await expect(act(page.locator(SEL.panel), P.checks, 'en')).toHaveAttribute('href', '/checks');
});

test.describe('on a laptop', () => {
  test.use({ viewport: { width: FRAME.width, height: FRAME.height }, hasTouch: false });

  test('the start page on a laptop: the picture fills the left of the sheet, the strip holds the name, the job and the title block, and nothing scrolls at 1280 by 720', async ({ page }) => {
    await chooseLang(page, 'en');
    await page.goto('/');
    await expect(page.locator(SEL.main)).toBeVisible();
    await expectShell(page, 'en');

    const hero = page.locator(S.hero);
    await expect(hero).toHaveCount(1);
    const strip = page.locator(SEL.panel);
    await expect(strip, 'one strip').toHaveCount(1);
    const heroBox = await hero.boundingBox();
    const stripBox = await strip.boundingBox();
    expect(heroBox, 'the picture has a box').not.toBeNull();
    expect(stripBox, 'the strip has a box').not.toBeNull();
    expect(heroBox!.x, 'the picture is left of the strip').toBeLessThan(stripBox!.x);
    expect(heroBox!.x + heroBox!.width, 'the picture ends where the strip starts').toBeLessThanOrEqual(stripBox!.x + 0.5);

    // The strip holds the name, the job, and (at its foot, in the same column) the title block with its two keys.
    const block = titleBlock(page);
    for (const [name, loc] of [
      ['the name', page.locator(S.wordmark)],
      ['the job', page.locator(S.job)],
      ['the title block', block],
    ] as const) {
      const box = await loc.boundingBox();
      expect(box, `${name} has a box`).not.toBeNull();
      expect(box!.x, `${name} is in the strip`).toBeGreaterThanOrEqual(stripBox!.x - 0.5);
      expect(box!.x + box!.width, `${name} ends inside the strip`).toBeLessThanOrEqual(stripBox!.x + stripBox!.width + 0.5);
    }
    await expect(block.locator(SEL.key)).toHaveCount(2);
    await expect(act(block, P.newProject, 'en')).toHaveAttribute('href', '/new');
    await expect(act(block, P.virtualSite, 'en')).toHaveAttribute('href', '/site');

    await page.waitForLoadState('networkidle');
    const size = await page.evaluate(() => {
      const el = document.scrollingElement ?? document.documentElement;
      return { scrollHeight: el.scrollHeight, scrollWidth: el.scrollWidth, height: window.innerHeight, width: window.innerWidth };
    });
    expect(size.scrollHeight, 'the page does not scroll down').toBeLessThanOrEqual(size.height);
    expect(size.scrollWidth, 'the page does not scroll sideways').toBeLessThanOrEqual(size.width);
  });
});

test('settings: three rows, and erasing asks first', async ({ page }) => {
  test.setTimeout(120_000);
  const session = await useSession(page);
  await chooseLang(page, 'en');
  await page.goto('/privacy');
  await expect(page.locator(SEL.main)).toBeVisible();
  await expectShell(page, 'en');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(said(P.settings, 'en'));

  // Exactly three rows: the language, what was measured, and the checks and issues with their key.
  const rows = page.locator(S.settingsRows);
  await expect(rows).toHaveCount(3);
  const language = rows.nth(0).getByRole('radiogroup', { name: said(W.language, 'en'), exact: true });
  await expect(language.getByRole('radio'), 'two languages').toHaveText([said(W.english, 'en'), said(W.hindi, 'en')]);
  await expect(language.getByRole('radio', { name: said(W.english, 'en'), exact: true })).toHaveAttribute('aria-checked', 'true');
  await expect(language.getByRole('radio', { name: said(W.hindi, 'en'), exact: true })).toHaveAttribute('aria-checked', 'false');
  await expect(rows.nth(1).getByRole('link')).toHaveCount(1);
  await expect(rows.nth(1).locator(S.measuredGo)).toHaveAttribute('href', '/privacy?view=measured');
  await expect(act(rows.nth(1), P.whatMeasured, 'en')).toBeVisible();
  await expect(rows.nth(2)).toContainText(said(P.checksAndIssues, 'en'));
  await expect(act(rows.nth(2), P.erase, 'en')).toBeVisible();

  // The mark cell holds the build number the server reports; no sentence stands on the page; no key in the title block yet.
  const { health } = await held(page, session);
  await expect(page.locator(SEL.tbMark)).toHaveText(health.version);
  for (const area of [SEL.main, SEL.panel]) expect(await page.locator(area).innerText(), `no sentence in ${area}`).not.toMatch(SENTENCE);
  await expect(titleBlock(page).locator(SEL.key), 'no key before anything is asked').toHaveCount(0);

  // The language: pressing the other cell changes the page, and pressing back returns it.
  await language.getByRole('radio', { name: said(W.hindi, 'en'), exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(said(P.settings, 'hi'));
  await expect(rows).toHaveCount(3);
  await rows.nth(0).getByRole('radio', { name: said(W.english, 'hi'), exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(said(P.settings, 'en'));

  // One check in the session; the page is reloaded so that it counts it.
  await seedPhotoCheck(page, MEASURED, session);
  const now = await held(page, session);
  const c = counted(now.checks.length, 'check', 'en');
  const i = counted(now.issues.length, 'issue', 'en');
  await page.reload();
  await expect(page.locator(SEL.main)).toBeVisible();
  await expect(rows).toHaveCount(3);

  // Pressing Erase asks first: the row shows the two counts, the title block holds Erase now and Keep (inked, last, with the focus).
  const erase = act(rows.nth(2), P.erase, 'en');
  await expect(erase, 'Erase waits for the counts').not.toHaveAttribute('aria-disabled', 'true');
  await erase.click();
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(2)).toHaveText(`${c}, ${i}`);
  await expect(act(rows.nth(2), P.erase, 'en'), 'the eraser key leaves the row while it asks').toHaveCount(0);
  const block = titleBlock(page);
  await expect(block.locator(SEL.key)).toHaveText([said(P.eraseNow, 'en'), said(P.keep, 'en')]);
  await expectKeyOrder(page);
  await expect(act(block, P.keep, 'en')).toBeFocused();
  await expect(act(block, P.keep, 'en')).toHaveClass(INK);

  // Keep: three rows again, the key is back, and the check is still listed.
  await act(block, P.keep, 'en').click();
  await expect(rows).toHaveCount(3);
  await expect(act(rows.nth(2), P.erase, 'en')).toBeVisible();
  await expect(block.locator(SEL.key)).toHaveCount(0);
  expect((await held(page, session)).checks, 'Keep erased nothing').toHaveLength(now.checks.length);
  await page.goto('/checks');
  await expect(page.locator(S.realRow)).toHaveCount(now.checks.length);

  // Again, and this time Erase now: a status says what was erased, and nothing is left.
  await page.goto('/privacy');
  await expect(rows).toHaveCount(3);
  const again = act(rows.nth(2), P.erase, 'en');
  await expect(again).not.toHaveAttribute('aria-disabled', 'true');
  await again.click();
  await expect(rows.nth(2)).toHaveText(`${c}, ${i}`);
  await act(titleBlock(page), P.eraseNow, 'en').click();
  await expect(page.locator(S.erasedNotice)).toHaveText(said(P.erased, 'en', { c, i }));
  await expect(titleBlock(page).locator(SEL.key), 'no key once it is done').toHaveCount(0);
  await expect(rows).toHaveCount(3);
  await expect(act(rows.nth(2), P.erase, 'en'), 'the eraser key is gone once it is done').toHaveCount(0);
  expect((await held(page, session)).checks, 'the server holds no check of this browser').toEqual([]);
  await page.goto('/checks');
  await expect(page.locator(S.ghostRow).first()).toBeAttached();
  await expect(page.locator(S.realRow), 'the list of checks is empty').toHaveCount(0);
});

test('settings: the ask is said in Hindi with the counts in Hindi', async ({ page }) => {
  test.setTimeout(120_000);
  await chooseLang(page, 'hi');
  const session = await useSession(page);
  await seedPhotoCheck(page, MEASURED, session);
  const now = await held(page, session);
  await page.goto('/privacy');
  await expect(page.locator(SEL.main)).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  const rows = page.locator(S.settingsRows);
  await expect(rows).toHaveCount(3);
  const erase = act(rows.nth(2), P.erase, 'hi');
  await expect(erase).not.toHaveAttribute('aria-disabled', 'true');
  await erase.click();
  await expect(rows.nth(2)).toHaveText(`${counted(now.checks.length, 'check', 'hi')}, ${counted(now.issues.length, 'issue', 'hi')}`);
  await expect(titleBlock(page).locator(SEL.key)).toHaveText([said(P.eraseNow, 'hi'), said(P.keep, 'hi')]);
  await expectKeyOrder(page);
  await expect(act(titleBlock(page), P.keep, 'hi')).toBeFocused();

  // The language row still changes the page while the question stands, and the counts follow it.
  await rows.nth(0).getByRole('radio', { name: said(W.english, 'hi'), exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(rows.nth(2)).toHaveText(`${counted(now.checks.length, 'check', 'en')}, ${counted(now.issues.length, 'issue', 'en')}`);
  await expect(titleBlock(page).locator(SEL.key)).toHaveText([said(P.eraseNow, 'en'), said(P.keep, 'en')]);
});

for (const lang of LANGS) {
  test(`the measured page holds the sentences Settings lost (${lang})`, async ({ page }) => {
    await chooseLang(page, lang);
    await page.goto('/privacy?view=measured');
    await expect(page.locator(SEL.main)).toBeVisible();
    await expectShell(page, lang);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(said(P.whatMeasured, lang));

    // Four titles, in this order; the notes are numbered under them.
    await expect(page.locator(S.notesTitle)).toHaveText([P.titleLimits, P.titleKept, P.titleNotKept, P.titleSentOn].map((pin) => said(pin, lang)));
    const notes = page.locator(S.notes);
    expect(await notes.count(), 'notes under the four titles').toBeGreaterThanOrEqual(4);

    // Two of the notes, the days from what the server reports.
    const health = await page.request.get('/api/health');
    expect(health.status(), 'GET /api/health').toBe(200);
    const { retentionDays } = (await health.json()) as Health;
    await expect(notes.filter({ hasText: said(P.noteNoAccount, lang) })).toHaveCount(1);
    await expect(notes.filter({ hasText: said(P.noteDays, lang, { days: retentionDays }) })).toHaveCount(1);

    // The way back leads to Settings.
    await expect(page.locator(SEL.tbBack)).toHaveAttribute('href', '/privacy');
    await page.locator(SEL.tbBack).click();
    await expect(page).toHaveURL(/\/privacy$/);
    await expect(page.locator(S.settingsRows)).toHaveCount(3);
  });
}

for (const lang of LANGS) {
  test(`with no check, Checks is the empty ruled table and one key to the virtual site (${lang})`, async ({ page }) => {
    await chooseLang(page, lang);
    await useSession(page);
    await page.goto('/checks');
    await expect(page.locator(SEL.main)).toBeVisible();
    await expectShell(page, lang);

    // The table with its head and ruled rows that hold nothing; no real row and no state message.
    const table = page.getByRole('table', { name: said(P.checks, lang), exact: true });
    await expect(table).toHaveCount(1);
    for (const pin of [P.when, P.view, P.result]) await expect(table.getByRole('columnheader', { name: said(pin, lang), exact: true })).toHaveCount(1);
    expect(await page.locator(S.ghostRow).count(), 'ruled empty rows').toBeGreaterThanOrEqual(1);
    await expect(page.locator(S.realRow)).toHaveCount(0);
    await expect(page.locator(SEL.state), 'an empty list is a table, not a state message').toHaveCount(0);
    expect(await page.locator(SEL.main).innerText(), 'no sentence on the empty list').not.toMatch(SENTENCE);

    // One key, to the virtual site; the mark cell counts none.
    const block = titleBlock(page);
    await expect(block.locator(SEL.key)).toHaveCount(1);
    await expect(act(block, P.virtualSite, lang)).toHaveAttribute('href', '/site');
    await expect(act(block, P.virtualSite, lang)).toHaveClass(INK);
    await expect(page.locator(SEL.tbMark)).toHaveText('0');
  });
}

for (const lang of LANGS) {
  test(`no connection says nothing was sent, and Try again loads the page (${lang})`, async ({ page }) => {
    await chooseLang(page, lang);
    await useSession(page);
    // Only this one request fails: the page itself loads.
    await page.route('**/api/checks', (route) => route.abort('internetdisconnected'));
    await page.goto('/checks');
    const state = await expectState(page, lang, { what: P.offlineWhat, todo: P.offlineDo, button: P.tryAgain });
    await expect(state, 'the failure is announced').toHaveAttribute('role', 'alert');
    await expect(page.locator(S.alert)).toHaveCount(1);
    await expect(state.getByRole('button')).toHaveCount(1);
    await expect(state.getByRole('link')).toHaveCount(0);

    // The route is removed before pressing the button, so the second request reaches the server.
    await page.unroute('**/api/checks');
    await act(state, P.tryAgain, lang).click();
    // The list is empty, so the page ends on the ruled table: no state message is left.
    await expect(page.locator(S.ghostRow).first()).toBeAttached();
    await expect(page.locator(SEL.state)).toHaveCount(0);
    await expect(page.locator(S.alert)).toHaveCount(0);
  });
}

for (const lang of LANGS) {
  test(`a server that cannot be reached is said as that (${lang})`, async ({ page }) => {
    await chooseLang(page, lang);
    await useSession(page);
    // A 503 with no body of the server's own, as a proxy sends it: the page cannot tell that it came from the product.
    await page.route('**/api/checks', (route) => route.fulfill({ status: 503, contentType: 'text/html', body: '<h1>Service Unavailable</h1>' }));
    await page.goto('/checks');
    const state = await expectState(page, lang, { what: P.serverWhat, todo: P.serverDo, button: P.tryAgain });
    await expect(state).toHaveAttribute('role', 'alert');
    await expect(page.getByText(said(P.offlineWhat, lang), { exact: true }), 'it is not said as no connection').toHaveCount(0);

    await page.unroute('**/api/checks');
    await act(state, P.tryAgain, lang).click();
    await expect(page.locator(S.ghostRow).first()).toBeAttached();
    await expect(page.locator(SEL.state)).toHaveCount(0);
  });
}

test('an answer the server did give is sent in its own words', async ({ page }) => {
  const session = await useSession(page);

  // The server's sentences, as they are sent.
  const api = async (path: string, headers: Record<string, string> = {}) => {
    const res = await page.request.get(path, { headers });
    return { status: res.status(), body: (await res.json()) as { error: string; message: string } };
  };
  const nope = await api('/api/nope');
  expect(nope.status).toBe(404);
  expect(nope.body.error).toBe('not_found');
  expect(nope.body.message).toBe(said(P.serverNoRoute, 'en'));
  const noCheck = await api('/api/checks/0123456789abcdef0123', { 'x-session': session });
  expect(noCheck.status).toBe(404);
  expect(noCheck.body.error).toBe('no_check');
  expect(noCheck.body.message).toBe(said(P.serverNoCheck, 'en'));
  const noProject = await api('/api/projects/notaproject', { 'x-session': session });
  expect(noProject.status).toBe(404);
  expect(noProject.body.error).toBe('no_project');
  expect(noProject.body.message).toBe(said(P.serverNoProject, 'en'));
});

// One test for each language, each on a page of its own: `chooseLang` writes the language only where none is stored yet, so a
// second language chosen on the same page would never be shown.
for (const lang of LANGS) {
  test(`an answer the server did give is shown in its own words, not as a server that cannot be reached (${lang})`, async ({ page }) => {
    await useSession(page);
    await chooseLang(page, lang);

    // The state of every page below stands inside the sheet's state page, with one key.
    const state = page.locator(SEL.statePage).locator(SEL.state);

    // A check this browser does not own: the screen turns the 404 into its own "Page not found" and says why.
    await page.goto('/checks/0123456789abcdef0123');
    await expectShell(page, lang);
    await expect(state.locator(SEL.stateWhat)).toHaveText(said(P.notFound, lang));
    await expect(state.getByText(said(P.onlyThisBrowser, lang), { exact: true })).toBeVisible();
    await expect(state.locator(SEL.key), 'one key').toHaveCount(1);
    await expect(act(state, P.goToStart, lang)).toHaveAttribute('href', '/');
    await expect(page.getByText(said(P.serverWhat, lang), { exact: true })).toHaveCount(0);
    await expect(state.getByRole('button'), 'asking again would not make the check exist').toHaveCount(0);

    // An unknown project on the camera page and on the planned-units page: the server's sentence, as it is, marked as English.
    for (const route of ['/a/notaproject/P1', `/units/notaproject/${PLANT.sheet}`]) {
      await page.goto(route);
      await expectShell(page, lang);
      const what = state.locator(SEL.stateWhat);
      await expect(what, `${route} shows the server's sentence`).toHaveText(said(P.serverNoProject, 'en'));
      await expect(what).toHaveAttribute('lang', 'en');
      await expect(state).toHaveAttribute('role', 'alert');
      await expect(page.getByText(said(P.serverWhat, lang), { exact: true })).toHaveCount(0);
      await expect(act(state, P.goToStart, lang)).toHaveAttribute('href', '/');
    }

    // The model and the sheets of a project that does not exist end on the kit's "Page not found".
    for (const route of ['/model/notaproject', '/sheets/notaproject']) {
      await page.goto(route);
      await expectShell(page, lang);
      await expect(state.locator(SEL.stateWhat), `${route} ends on Page not found`).toHaveText(said(P.notFound, lang));
      await expect(page.getByText(said(P.serverWhat, lang), { exact: true })).toHaveCount(0);
    }

    // A sheet that the project does not have is said in the page's language, with the way to its sheets.
    await page.goto('/a/shanti-a/P9');
    await expectShell(page, lang);
    await expect(state.locator(SEL.stateWhat)).toHaveText(said(P.noSheet, lang, { id: 'P9' }));
    await expect(act(state, P.seeSheets, lang)).toHaveAttribute('href', '/sheets/shanti-a');
    await expect(page.getByText(said(P.serverWhat, lang), { exact: true })).toHaveCount(0);
  });
}

for (const lang of LANGS) {
  test(`a bad address ends on Page not found (${lang})`, async ({ page }) => {
    await chooseLang(page, lang);
    for (const route of ['/nowhere', '/unit/bad!id']) {
      await page.goto(route);
      const state = await expectState(page, lang, { what: P.notFound, todo: P.notFoundDo, button: P.goToStart });
      await expect(state.getByRole('link'), 'one button').toHaveCount(1);
      await expect(act(state, P.goToStart, lang)).toHaveAttribute('href', '/');
    }
    await act(page.locator(SEL.state), P.goToStart, lang).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { level: 1, name: said(W.name, lang), exact: true })).toBeVisible();
  });
}

for (const lang of LANGS) {
  test(`loading is one word and nothing moves (${lang})`, async ({ page }) => {
    await chooseLang(page, lang);
    await useSession(page);
    // The list is held for a second, so the loading state is on the page for that long.
    await page.route('**/api/checks', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      await route.continue().catch(() => undefined);
    });
    await page.goto('/checks', { waitUntil: 'commit' });
    const busy = page.locator(S.busy);
    await expect(busy).toHaveCount(1);
    await expectShell(page, lang);
    await expect(busy.locator(SEL.stateWhat)).toHaveText(said(P.loading, lang));
    await expect(busy.getByRole('button'), 'no button while loading').toHaveCount(0);
    await expect(busy.getByRole('link'), 'no link while loading').toHaveCount(0);
    expect(await page.evaluate(() => document.getAnimations().length), 'nothing is animated while loading').toBe(0);

    // The list follows once the answer has come.
    await expect(page.locator(S.ghostRow).first()).toBeAttached({ timeout: 15_000 });
    await expect(page.locator(S.busy)).toHaveCount(0);
  });
}
