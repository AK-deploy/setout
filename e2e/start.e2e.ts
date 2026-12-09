/**
 * The start page, the settings screen with erasing, and the one message pattern of the states: the empty list, no connection,
 * a server that cannot be reached, a bad address, an answer the server did give, and loading. Written by reading the finished
 * code (`web/src/ui/Home.tsx`, `Privacy.tsx`, `kit/State.tsx`, `Checks.tsx`, `server/app.ts`) and not run.
 *
 * Every count is worked out from what the server holds (`GET /api/checks`, `/api/issues`, `/api/health`), never typed.
 * Where the finished code differs from the task as first written, the code is followed; `e2e/pins/start.ts` lists each case.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { CheckRun, Health, Issue } from '../shared/api';
import { FRAME, PLANT } from './env';
import { MEASURED } from './fixtures/measured';
import { act, chooseLang, expectFootOrder, expectShell, foot, switchLang, useSession, type Lang } from './helpers';
import { PROJECT_BODY, PROJECTS_KEY, S, W as P } from './pins/start';
import { seedPhotoCheck } from './seed';
import { SEL } from './selectors';
import { like, RETIRED, said, W, type Pin } from './words';

test.use({ viewport: { width: 360, height: 800 }, hasTouch: true });

const LANGS: readonly Lang[] = ['en', 'hi'];

/** A count said as the settings screen says it: "1 check", "3 checks", "1 issue", "0 issues" (Hindi "1 जाँच", "3 जाँचें", "1 इश्यू", "0 इश्यू"). */
function counted(n: number, what: 'check' | 'issue', lang: Lang): string {
  if (what === 'check') return lang === 'en' ? `${n} check${n === 1 ? '' : 's'}` : n === 1 ? '1 जाँच' : `${n} जाँचें`;
  return lang === 'en' ? `${n} issue${n === 1 ? '' : 's'}` : `${n} इश्यू`;
}

/** The page's main landmark, the scope of the links under the words. */
const main = (page: Page): Locator => page.locator(SEL.main);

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

/** The state message of the kit, with its three parts. */
async function expectState(page: Page, lang: Lang, parts: { what: Pin; todo?: Pin; button?: Pin }): Promise<Locator> {
  const state = page.locator(SEL.state);
  await expect(state, 'one state message').toHaveCount(1);
  await expect(state.locator(SEL.stateWhat)).toHaveText(said(parts.what, lang));
  if (parts.todo) await expect(state.getByText(said(parts.todo, lang), { exact: true })).toBeVisible();
  if (parts.button) await expect(act(state, parts.button, lang), `the button "${said(parts.button, lang)}"`).toBeVisible();
  return state;
}

for (const lang of LANGS) {
  test(`the start page states the job and offers two ways in (${lang})`, async ({ page }) => {
    await chooseLang(page, lang);
    const errors = watchErrors(page);
    await page.goto('/');
    await expect(page.locator(SEL.main)).toBeVisible();
    await expectShell(page, lang, 'phone');

    // The job, the way in, what was measured, and the four lines of what it is and is not.
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(said(P.job, lang));
    await expect(main(page).getByText(said(P.how, lang), { exact: true })).toBeVisible();
    await expect(main(page).getByText(said(P.measured, lang), { exact: true })).toBeVisible();
    for (const line of [W.limitVisual, P.isJudge, P.isSeverity, P.isPerson]) {
      await expect(main(page).getByText(said(line, lang), { exact: true }), `the line "${said(line, lang)}"`).toBeVisible();
    }
    await expect(page.locator(SEL.more), 'four lines, each opening to what was measured').toHaveCount(4);
    // Each line opens to its body; the first one is read here.
    const first = page.locator(SEL.more).first();
    await expect(first).not.toHaveAttribute('open', /.*/);
    await first.getByText(said(W.limitVisual, lang), { exact: true }).click();
    await expect(first).toHaveAttribute('open', /.*/);
    await expect(first.getByText(like(P.isVisualBody, lang))).toBeVisible();

    // The mode notice says no model; nothing on the page says the retired words.
    await expect(page.locator(SEL.notice).filter({ hasText: said(W.noModelHead, lang) })).toBeVisible();
    const text = await page.locator('body').innerText();
    for (const word of RETIRED) expect(text, `the start page does not say "${word}"`).not.toContain(word);
    expect(text.toLowerCase()).not.toContain('placeholder');

    // The foot band: the virtual site on top and main, the drawing below it and outlined.
    const stack = page.locator(SEL.footStack);
    await expect(stack).toHaveCount(1);
    const controls = stack.getByRole('link');
    await expect(controls).toHaveCount(2);
    await expect(controls.nth(0)).toHaveText(said(P.tryVirtualSite, lang));
    await expect(controls.nth(0)).toHaveAttribute('href', '/site');
    await expect(controls.nth(0)).not.toHaveClass(/(^|\s)btn--alt(\s|$)/);
    await expect(controls.nth(1)).toHaveText(said(P.drawing, lang));
    await expect(controls.nth(1)).toHaveAttribute('href', '/new');
    await expect(controls.nth(1)).toHaveClass(/(^|\s)btn--alt(\s|$)/);
    const top = await controls.nth(0).boundingBox();
    const below = await controls.nth(1).boundingBox();
    expect(top, 'the main button has a box').not.toBeNull();
    expect(below, 'the other button has a box').not.toBeNull();
    expect(top!.y + top!.height, 'the virtual site is above the drawing').toBeLessThanOrEqual(below!.y + 0.5);

    // The links the old top bar and footer held, by their words, and the sample job's three.
    for (const [pin, href] of [
      [P.checks, '/checks'],
      [P.model, '/model/shanti-a'],
      [P.settings, '/privacy'],
      [P.qrSheets, `/sheets/${PLANT.project}`],
      [P.units, `/units/${PLANT.project}/${PLANT.sheet}`],
      [P.records, `/records/${PLANT.project}`],
    ] as const) {
      await expect(act(main(page), pin, lang), `the link "${said(pin, lang)}"`).toHaveAttribute('href', href);
    }
    await expect(main(page).getByText(said(P.plant, lang), { exact: true })).toBeVisible();
    await expect(main(page).getByText(said(W.sample, lang), { exact: true })).toBeVisible();

    await page.waitForLoadState('networkidle');
    expect(errors, 'the start page reports no error').toEqual([]);
  });
}

test('a returning person is offered their project first', async ({ page }) => {
  const session = await useSession(page);
  const made = await page.request.post('/api/projects', { headers: { 'x-session': session }, data: PROJECT_BODY });
  expect(made.status(), 'POST /api/projects').toBe(201);
  const project = (await made.json()) as { id: string; name: string };
  // What the project form leaves in the browser after saving: the id and the name, newest first (web/src/lib/project.ts).
  await page.addInitScript(
    ([key, id, name]) => {
      try {
        localStorage.setItem(key as string, JSON.stringify([{ id, name }]));
      } catch {
        /* private mode: the page then offers the virtual site first */
      }
    },
    [PROJECTS_KEY, project.id, project.name],
  );
  await page.goto('/');
  await expect(page.locator(SEL.main)).toBeVisible();

  const stack = page.locator(SEL.footStack);
  const controls = stack.getByRole('link');
  await expect(controls).toHaveCount(2);
  await expect(controls.nth(0)).toHaveText(said(P.continue, 'en', { name: project.name }));
  await expect(controls.nth(0)).toHaveAttribute('href', `/sheets/${project.id}`);
  await expect(controls.nth(0)).not.toHaveClass(/(^|\s)btn--alt(\s|$)/);
  await expect(controls.nth(1)).toHaveText(said(P.tryVirtualSite, 'en'));
  await expect(controls.nth(1)).toHaveAttribute('href', '/site');
  await expect(controls.nth(1)).toHaveClass(/(^|\s)btn--alt(\s|$)/);

  // The drawing is a link under the words now, and the model link opens their project.
  await expect(act(main(page), P.drawing, 'en')).toHaveAttribute('href', '/new');
  await expect(act(main(page), P.model, 'en')).toHaveAttribute('href', `/model/${project.id}`);
});

test.describe('on a laptop', () => {
  test.use({ viewport: { width: FRAME.width, height: FRAME.height }, hasTouch: false });

  test('the start page on a laptop: the picture on the left, the two buttons on the right, no scrolling', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator(SEL.main)).toBeVisible();
    await expectShell(page, 'en', 'wide');

    const pic = page.locator(SEL.widePic);
    await expect(pic).toHaveCount(1);
    await expect(pic.locator(SEL.limits)).toHaveText([said(W.limitSim, 'en')]);

    const buttons = page.locator(SEL.wideAct);
    await expect(buttons).toHaveCount(1);
    const site = act(buttons, P.tryVirtualSite, 'en');
    const drawing = act(buttons, P.drawing, 'en');
    await expect(site).toHaveAttribute('href', '/site');
    await expect(site).not.toHaveClass(/(^|\s)btn--alt(\s|$)/);
    await expect(drawing).toHaveAttribute('href', '/new');

    const picBox = await pic.boundingBox();
    const sideBox = await page.locator(SEL.wideSide).boundingBox();
    const siteBox = await site.boundingBox();
    const drawingBox = await drawing.boundingBox();
    expect(picBox, 'the picture has a box').not.toBeNull();
    expect(sideBox, 'the right column has a box').not.toBeNull();
    expect(siteBox, 'the main button has a box').not.toBeNull();
    expect(drawingBox, 'the other button has a box').not.toBeNull();
    expect(picBox!.x, 'the picture is at the left edge').toBeLessThan(sideBox!.x);
    expect(picBox!.x + picBox!.width, 'the picture ends where the right column starts').toBeLessThanOrEqual(sideBox!.x + 0.5);
    for (const [name, box] of [['the main button', siteBox!], ['the other button', drawingBox!]] as const) {
      expect(box.x, `${name} is in the right column`).toBeGreaterThanOrEqual(sideBox!.x - 0.5);
    }

    await page.waitForLoadState('networkidle');
    const size = await page.evaluate(() => ({
      scrollHeight: document.documentElement.scrollHeight,
      scrollWidth: document.documentElement.scrollWidth,
      height: window.innerHeight,
      width: window.innerWidth,
    }));
    expect(size.scrollHeight, 'the page does not scroll down').toBeLessThanOrEqual(size.height);
    expect(size.scrollWidth, 'the page does not scroll sideways').toBeLessThanOrEqual(size.width);
  });
});

test('settings: language, what is kept, and erasing asks first', async ({ page }) => {
  test.setTimeout(120_000);
  const session = await useSession(page);
  await page.goto('/privacy');
  await expect(page.locator(SEL.main)).toBeVisible();
  await expectShell(page, 'en', 'phone');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(said(P.settings, 'en'));

  // The language: a two-word switch, the pressed one is the page's language, and pressing the other changes the page.
  const choices = page.locator(SEL.switchButton);
  await expect(choices).toHaveCount(2);
  await expect(choices.nth(0)).toHaveText(said(W.english, 'en'));
  await expect(choices.nth(1)).toHaveText(said(W.hindi, 'en'));
  await expect(choices.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(choices.nth(1)).toHaveAttribute('aria-pressed', 'false');
  await choices.nth(1).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(said(P.settings, 'hi'));
  await expect(choices.nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect(choices.nth(0)).toHaveAttribute('aria-pressed', 'false');
  await choices.nth(0).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(said(P.settings, 'en'));

  // What is kept: five lines, the days and the provider from what the server reports.
  const { health } = await held(page, session);
  await expect(page.getByRole('heading', { level: 2, name: said(P.kept, 'en') })).toBeVisible();
  const lines = page.locator(S.keptLines);
  await expect(lines).toHaveCount(5);
  const modelLine: string =
    health.mode !== 'live'
      ? said(P.keptNoModel, 'en')
      : said(P.keptSentTo, 'en', {
          api: said(health.provider === 'gemini' ? P.apiGemini : health.provider === 'anthropic' ? P.apiAnthropic : fail(`The server reports a live model with the provider "${health.provider}".`), 'en'),
        });
  await expect(lines).toHaveText([
    said(P.keptNoAccount, 'en'),
    said(P.keptReencoded, 'en'),
    said(P.keptLive, 'en'),
    said(P.keptDays, 'en', { days: health.retentionDays }),
    modelLine,
  ]);
  await expect(foot(page), 'no foot band before anything is asked').toHaveCount(0);

  // One check in the session; the page is reloaded so that it counts it.
  await seedPhotoCheck(page, MEASURED, session);
  const now = await held(page, session);
  const c = counted(now.checks.length, 'check', 'en');
  const i = counted(now.issues.length, 'issue', 'en');
  await page.reload();
  await expect(page.locator(SEL.main)).toBeVisible();

  // Pressing it asks first: Keep is the main button on the right and has the focus; Erase now is outlined on the left.
  await act(page, P.eraseOpen, 'en').click();
  await expect(foot(page)).toBeVisible();
  await expect(page.locator(SEL.footAsk)).toHaveText(said(P.eraseAsk, 'en', { c, i }));
  await expectFootOrder(page);
  await expect(act(foot(page), P.keep, 'en')).toBeFocused();
  await expect(act(foot(page), P.eraseNow, 'en')).toHaveClass(/(^|\s)btn--alt(\s|$)/);

  // Keep: the band goes and the check is still listed.
  await act(foot(page), P.keep, 'en').click();
  await expect(foot(page)).toHaveCount(0);
  await expect(act(page, P.eraseOpen, 'en')).toBeVisible();
  expect((await held(page, session)).checks, 'Keep erased nothing').toHaveLength(now.checks.length);
  await page.goto('/checks');
  await expect(page.locator(SEL.checkRow)).toHaveCount(now.checks.length);

  // Again, and this time Erase now: a notice says what was erased, and nothing is left.
  await page.goto('/privacy');
  await act(page, P.eraseOpen, 'en').click();
  await expect(page.locator(SEL.footAsk)).toHaveText(said(P.eraseAsk, 'en', { c, i }));
  await act(foot(page), P.eraseNow, 'en').click();
  await expect(page.locator(S.erasedNotice)).toHaveText(said(P.erased, 'en', { c, i }));
  await expect(foot(page)).toHaveCount(0);
  await expect(act(page, P.eraseOpen, 'en'), 'the erase button is gone once it is done').toHaveCount(0);
  expect((await held(page, session)).checks, 'the server holds no check of this browser').toEqual([]);
  await page.goto('/checks');
  await expect(page.locator(SEL.stateWhat)).toHaveText(said(P.noChecks, 'en'));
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
  await act(page, P.eraseOpen, 'hi').click();
  await expect(page.locator(SEL.footAsk)).toHaveText(said(P.eraseAsk, 'hi', { c: counted(now.checks.length, 'check', 'hi'), i: counted(now.issues.length, 'issue', 'hi') }));
  await expectFootOrder(page);
  await expect(act(foot(page), P.keep, 'hi')).toBeFocused();
  await switchLang(page, 'en');
  await expect(page.locator(SEL.footAsk)).toHaveText(said(P.eraseAsk, 'en', { c: counted(now.checks.length, 'check', 'en'), i: counted(now.issues.length, 'issue', 'en') }));
});

for (const lang of LANGS) {
  test(`no checks yet (${lang})`, async ({ page }) => {
    await chooseLang(page, lang);
    await useSession(page);
    await page.goto('/checks');
    const state = await expectState(page, lang, { what: P.noChecks, todo: P.noChecksDo, button: P.tryVirtualSite });
    await expect(state, 'an empty list is said, not announced as an alert').not.toHaveAttribute('role', 'alert');
    await expect(state.getByRole('link'), 'one button').toHaveCount(1);
    await expect(state.getByRole('button')).toHaveCount(0);
    await expect(act(state, P.tryVirtualSite, lang)).toHaveAttribute('href', '/site');
    await expectShell(page, lang, 'phone');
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
    await expect(page.locator(SEL.stateWhat)).toHaveText(said(P.noChecks, lang));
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
    await expect(page.locator(SEL.stateWhat)).toHaveText(said(P.noChecks, lang));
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

    // A check this browser does not own: the screen turns the 404 into its own "Page not found" and says why.
    await page.goto('/checks/0123456789abcdef0123');
    await expect(page.locator(SEL.stateWhat)).toHaveText(said(P.notFound, lang));
    await expect(page.locator(SEL.state).getByText(said(P.onlyThisBrowser, lang), { exact: true })).toBeVisible();
    await expect(act(page.locator(SEL.state), P.goToStart, lang)).toHaveAttribute('href', '/');
    await expect(page.getByText(said(P.serverWhat, lang), { exact: true })).toHaveCount(0);
    await expect(page.locator(SEL.state).getByRole('button'), 'asking again would not make the check exist').toHaveCount(0);

    // An unknown project on the camera page and on the planned-units page: the server's sentence, as it is, marked as English.
    for (const route of ['/a/notaproject/P1', `/units/notaproject/${PLANT.sheet}`]) {
      await page.goto(route);
      const what = page.locator(SEL.stateWhat);
      await expect(what, `${route} shows the server's sentence`).toHaveText(said(P.serverNoProject, 'en'));
      await expect(what).toHaveAttribute('lang', 'en');
      await expect(page.locator(SEL.state)).toHaveAttribute('role', 'alert');
      await expect(page.getByText(said(P.serverWhat, lang), { exact: true })).toHaveCount(0);
      await expect(act(page.locator(SEL.state), P.goToStart, lang)).toHaveAttribute('href', '/');
    }

    // The model and the sheets of a project that does not exist end on the kit's "Page not found".
    for (const route of ['/model/notaproject', '/sheets/notaproject']) {
      await page.goto(route);
      await expect(page.locator(SEL.stateWhat), `${route} ends on Page not found`).toHaveText(said(P.notFound, lang));
      await expect(page.getByText(said(P.serverWhat, lang), { exact: true })).toHaveCount(0);
    }

    // A sheet that the project does not have is said in the page's language, with the way to its sheets.
    await page.goto('/a/shanti-a/P9');
    await expect(page.locator(SEL.stateWhat)).toHaveText(said(P.noSheet, lang, { id: 'P9' }));
    await expect(act(page.locator(SEL.state), P.seeSheets, lang)).toHaveAttribute('href', '/sheets/shanti-a');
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
      await expectShell(page, lang, 'phone');
    }
    await act(page.locator(SEL.state), P.goToStart, lang).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(said(P.job, lang));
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
    await expect(busy.locator(SEL.stateWhat)).toHaveText(said(P.loading, lang));
    await expect(busy.getByRole('button'), 'no button while loading').toHaveCount(0);
    await expect(busy.getByRole('link'), 'no link while loading').toHaveCount(0);
    expect(await page.evaluate(() => document.getAnimations().length), 'nothing is animated while loading').toBe(0);

    // The list follows once the answer has come.
    await expect(page.locator(SEL.stateWhat)).toHaveText(said(P.noChecks, lang), { timeout: 15_000 });
    await expect(page.locator(S.busy)).toHaveCount(0);
  });
}

/** Stops the test with a sentence; used where a value of the server's has no words in the pins, never to stand in for one. */
function fail(reason: string): never {
  throw new Error(reason);
}
