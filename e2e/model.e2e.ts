import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import type { CheckRun } from '../shared/api';
import type { BuildingElement, Project } from '../shared/types';
import { DEMO, FRAME } from './env';
import { MEASURED } from './fixtures/measured';
import { act, chooseLang, expectShell, foot, newSession, runSiteCheck, type Lang } from './helpers';
import { S, W } from './pins/model';
import { seedPhotoCheck } from './seed';
import { SEL } from './selectors';
import { OUTCOME, said, W as SHARED } from './words';

/**
 * The model viewer (`/model/:project`): the design model drawn plain with its caption, the floor control, the data of one
 * element, what the last check said of it, and the question field that is not there when no model is connected. Written by
 * reading the finished `web/src/ui/Viewer.tsx`, `ModelView.tsx`, `setup/FloorControl.tsx`, `setup/element.ts` and `server/app.ts`
 * (`/api/ask`), and not run.
 *
 * The element is picked through the address (`?el=<id>`), as the viewer reads it, so every element can be reached without a
 * pointer on the canvas. The WebGL canvas itself cannot be read by a test: what is asserted is that it is there, and the page
 * around it. The sample building has three floors (0, 1, 2), so the floor control reads All, G, 1, 2; the names are worked out
 * from the project's own elements, never typed.
 */

const LANGS: readonly Lang[] = ['en', 'hi'];
const PROJECT = DEMO.project;
/** Ground-floor column C2 passes in the measured fixture; second-floor column B3 is not built (and its column is a planted defect). */
const C2 = 'COL-S0-C2';
const B3 = 'COL-S2-B3';
/** The key the product keeps the id of the last check under (`remember('lastRun', ...)`, prefix from `shared/brand.ts`). */
const LAST_RUN = 'setout.lastRun';

test.use({ viewport: { width: 360, height: 800 }, hasTouch: true });

const modelAddress = (element?: string): string => `/model/${PROJECT}${element ? `?el=${element}` : ''}`;

async function projectOf(request: APIRequestContext): Promise<Project> {
  const res = await request.get(`/api/projects/${PROJECT}`);
  expect(res.status(), `GET /api/projects/${PROJECT}`).toBe(200);
  return (await res.json()) as Project;
}

function elementOf(project: Project, id: string): BuildingElement {
  const element = project.elements.find((e) => e.id === id);
  if (!element) throw new Error(`The sample project has no element ${id}.`);
  return element;
}

/** The floors the control offers: All, then one per storey that has an element, lowest first, the ground storey called G. */
function floorNames(project: Project): string[] {
  const storeys = [...new Set(project.elements.map((e) => e.storey))].sort((a, b) => a - b);
  return storeys.map((s) => (s === 0 ? 'G' : String(s)));
}

/** Errors the page throws while the test runs; a test ends by asserting there are none. */
function watchErrors(page: Page): string[] {
  const thrown: string[] = [];
  page.on('pageerror', (e) => thrown.push(e.message));
  return thrown;
}

/** Makes the page remember `run` as the last check made from this browser, the way a check made in the page does. */
async function rememberLastRun(page: Page, run: CheckRun): Promise<void> {
  await page.addInitScript(
    ([key, value]) => {
      try {
        localStorage.setItem(key as string, value as string);
      } catch {
        /* private mode: the viewer then has no last check to show */
      }
    },
    [LAST_RUN, JSON.stringify({ id: run.id, projectId: run.projectId })],
  );
}

/** Opens the viewer in a language, with the element the address names, and waits until the page has left its loading state. */
async function open(page: Page, lang: Lang, element?: string): Promise<void> {
  await chooseLang(page, lang);
  await page.goto(modelAddress(element));
  await expect(page.locator(SEL.main)).toBeVisible();
  await expect(page.locator(S.canvas)).toHaveCount(1);
  if (element) await expect(page.locator(S.elName)).toBeVisible();
}

/** "Not built. Two looks agree." as the viewer joins an outcome and the second look. */
function sentence(lang: Lang, ...parts: string[]): string {
  const stop = lang === 'hi' ? '।' : '.';
  return parts.map((p) => `${p}${stop}`).join(' ');
}

for (const lang of LANGS) {
  test(`the model is a drawing and says so (${lang})`, async ({ page, request }) => {
    const thrown = watchErrors(page);
    const project = await projectOf(request);
    const names = floorNames(project);
    expect(names.length, 'a floor control needs two floors').toBeGreaterThanOrEqual(2);
    expect(names[0]).toBe('G');
    await open(page, lang);
    await expectShell(page, lang, 'phone');

    // the canvas is there and named, and the figure says what it is
    await expect(page.locator(S.canvas)).toBeVisible();
    await expect(page.getByRole('img', { name: said(W.modelLabel, lang) })).toBeVisible();
    await expect(page.locator(S.figure).locator(SEL.limits)).toHaveText([said(W.caption, lang)]);
    await expect(page.locator(SEL.main), 'the page tells a person with nothing picked what to do').toContainText(said(W.tapHint, lang));
    await expect(foot(page), 'with no model there is nothing to ask, so no foot band').toHaveCount(0);

    // the floor control: a group named "Floor" with All and one button per floor, one pressed
    const group = page.getByRole('group', { name: said(W.floor, lang) });
    await expect(group).toBeVisible();
    const labels = [said(W.all, lang), ...names];
    await expect(group.getByRole('button')).toHaveText(labels);
    await expect(group.getByRole('button', { pressed: true }), 'one button is pressed').toHaveCount(1);
    await expect(group.getByRole('button', { name: said(W.all, lang), exact: true })).toHaveAttribute('aria-pressed', 'true');

    const second = names[1];
    if (second === undefined) throw new Error('The control has no second floor to press.');
    await group.getByRole('button', { name: second, exact: true }).click();
    await expect(group.getByRole('button', { pressed: true }), 'still one pressed').toHaveCount(1);
    await expect(group.getByRole('button', { name: second, exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(group.getByRole('button', { name: said(W.all, lang), exact: true })).toHaveAttribute('aria-pressed', 'false');
    await group.getByRole('button', { name: said(W.all, lang), exact: true }).click();
    await expect(group.getByRole('button', { name: said(W.all, lang), exact: true })).toHaveAttribute('aria-pressed', 'true');

    expect(thrown, 'turning the floor control throws nothing').toEqual([]);
  });
}

for (const lang of LANGS) {
  test(`one element: its schedule data, and no check yet (${lang})`, async ({ page, request }) => {
    const thrown = watchErrors(page);
    const project = await projectOf(request);
    const column = elementOf(project, C2);
    await open(page, lang, C2);
    await expectShell(page, lang, 'phone');

    // the name and the floor
    await expect(page.locator(S.elName)).toHaveText(`${said(W.kindColumn, lang)} ${column.grid}`);
    await expect(page.locator(S.elWhere)).toHaveText(said(W.groundFloor, lang));

    // four schedule values first, in this order, with the values the project holds
    const first = [
      [W.propSize, 'Size'],
      [W.propMainBars, 'Main bars'],
      [W.propConcrete, 'Concrete'],
      [W.propSteel, 'Steel'],
    ] as const;
    await expect(page.locator(S.term)).toHaveText(first.map(([pin]) => said(pin, lang)));
    await expect(page.locator(S.value)).toHaveText(first.map(([, key]) => String(column.props[key])));

    // the rest is behind one closed line, and opens to the other four with their values
    const more = page.locator(SEL.more);
    await expect(more).toHaveCount(1);
    await expect(more).not.toHaveAttribute('open', /.*/);
    await more.getByText(said(W.moreData, lang), { exact: true }).click();
    const rest = [
      [W.propTies, String(column.props.Ties)],
      [W.propClearCover, String(column.props['Clear cover'])],
      [W.propTopLevel, String(column.props['Top level'])],
      [W.propGrid, column.grid],
    ] as const;
    await expect(page.locator(S.moreTerm)).toHaveText(rest.map(([pin]) => said(pin, lang)));
    await expect(page.locator(S.moreValue)).toHaveText(rest.map(([, value]) => value));

    // in a fresh browser there is no last check, and the page says that, not that the element was absent from one
    await expect(page.getByText(said(W.lastCheck, lang), { exact: true })).toBeVisible();
    await expect(page.locator(S.last)).toHaveText(said(W.noCheck, lang));
    await expect(page.locator(S.last)).not.toContainText(said(W.notIn, lang));
    await expect(act(page, W.openCheck, lang), 'no check, no link to one').toHaveCount(0);

    expect(thrown).toEqual([]);
  });
}

for (const lang of LANGS) {
  test(`what the last check said, never more (${lang})`, async ({ page, request }) => {
    const thrown = watchErrors(page);
    const project = await projectOf(request);
    await chooseLang(page, lang);
    const { run } = await seedPhotoCheck(page, MEASURED);
    await rememberLastRun(page, run);

    // a pass: seen built, and the limit of what a photograph says about it
    await page.goto(modelAddress(C2));
    await expect(page.locator(S.last)).toHaveText(said(W.passSeen, lang));
    await expect(page.locator(S.last)).not.toContainText(/[0-9०-९]/);
    const link = act(page, W.openCheck, lang);
    await expect(link).toHaveCount(1);
    await expect(link).toHaveAttribute('href', `/checks/${run.id}`);

    // an element that was not built: the outcome word and the second look, and no more
    await page.goto(modelAddress(B3));
    await expect(page.locator(S.elWhere)).toHaveText(said(W.secondFloor, lang));
    await expect(page.locator(S.last)).toHaveText(sentence(lang, said(OUTCOME.missing, lang), said(W.twoLooksAgree, lang)));
    await expect(page.locator(S.last)).not.toContainText(/[0-9०-९]/);
    await expect(act(page, W.openCheck, lang)).toHaveAttribute('href', `/checks/${run.id}`);

    // an element the last check did not look at: said so, with no link to a finding
    const inView = new Set(run.marks.map((m) => m.elementId));
    const outOfView = project.elements.find((e) => !inView.has(e.id));
    if (!outOfView) throw new Error(`Every element of ${PROJECT} is in view P1, so there is none the last check did not look at.`);
    await page.goto(modelAddress(outOfView.id));
    await expect(page.locator(S.last)).toHaveText(said(W.notIn, lang));
    await expect(act(page, W.openCheck, lang)).toHaveCount(0);

    expect(thrown).toEqual([]);
  });
}

for (const lang of LANGS) {
  test(`when the last check had no model the viewer says so (${lang})`, async ({ page }) => {
    const thrown = watchErrors(page);
    await chooseLang(page, lang);
    // a check made in the page, on a server with no model: stored with no findings, and remembered as the last check
    await runSiteCheck(page, lang);

    await page.goto(modelAddress(C2));
    await expect(page.locator(S.elName)).toBeVisible();

    // the notice stands above the model, in the page flow
    const banner = page.locator(S.noModelBanner);
    await expect(banner).toHaveText(`${said(SHARED.noModelHead, lang)} ${said(SHARED.noModelRest, lang)}`);
    const bannerBox = await banner.boundingBox();
    const canvasBox = await page.locator(S.canvasBox).boundingBox();
    expect(bannerBox, 'the notice has a box').not.toBeNull();
    expect(canvasBox, 'the model has a box').not.toBeNull();
    expect(bannerBox!.y + bannerBox!.height, 'the notice ends above the model').toBeLessThanOrEqual(canvasBox!.y + 0.5);

    // no finding is marked: the element's last-check line is the same sentence, with no outcome word and no link to a check
    await expect(page.locator(S.last)).toHaveText(said(W.noModelLast, lang));
    await expect(act(page, W.openCheck, lang)).toHaveCount(0);
    for (const pin of Object.values(OUTCOME)) await expect(page.locator(S.panel)).not.toContainText(said(pin, lang));

    expect(thrown).toEqual([]);
  });
}

for (const lang of LANGS) {
  test(`no model, no question field (${lang})`, async ({ page, request }) => {
    const thrown = watchErrors(page);
    await open(page, lang, C2);

    // the page says no model is connected where the field would be, and holds no field and no button for a question
    await expect(page.locator(SEL.notice).filter({ hasText: said(SHARED.noModelHead, lang) })).toBeVisible();
    await expect(page.getByLabel(said(W.askField, lang))).toHaveCount(0);
    await expect(page.getByText(said(W.askField, lang), { exact: true })).toHaveCount(0);
    await expect(page.getByRole('textbox')).toHaveCount(0);
    await expect(act(page, W.ask, lang)).toHaveCount(0);
    await expect(foot(page)).toHaveCount(0);

    // the server refuses a question the same way: a typed answer with its reason, not an invented reply
    const res = await request.post('/api/ask', {
      headers: { 'x-session': newSession() },
      data: { projectId: PROJECT, elementId: C2, question: 'What is the concrete grade?', language: lang },
    });
    expect(res.status(), 'POST /api/ask with no model').toBe(503);
    expect(await res.json()).toMatchObject({ error: 'no_model', message: SHARED.noModelHead.en });

    expect(thrown).toEqual([]);
  });
}

test.describe('on a laptop', () => {
  test.use({ viewport: { width: FRAME.width, height: FRAME.height }, hasTouch: false });

  for (const lang of LANGS) {
    test(`the viewer on a laptop fits one frame (${lang})`, async ({ page, request }) => {
      const thrown = watchErrors(page);
      const project = await projectOf(request);
      const column = elementOf(project, C2);
      await open(page, lang, C2);
      await expectShell(page, lang, 'wide');

      // the drawing at the left, with its caption and the floor control; the element at the right
      const pic = await page.locator(SEL.widePic).boundingBox();
      const side = await page.locator(SEL.wideSide).boundingBox();
      expect(pic, 'the drawing side has a box').not.toBeNull();
      expect(side, 'the element side has a box').not.toBeNull();
      expect(pic!.x + pic!.width, 'the drawing ends where the element side starts').toBeLessThanOrEqual(side!.x + 0.5);
      await expect(page.locator(SEL.widePic).locator(S.canvas)).toBeVisible();
      await expect(page.locator(SEL.widePic).locator(SEL.limits)).toHaveText([said(W.caption, lang)]);
      await expect(page.locator(SEL.widePic).getByRole('group', { name: said(W.floor, lang) })).toBeVisible();
      await expect(page.locator(SEL.wideSide).locator(S.elName)).toHaveText(`${said(W.kindColumn, lang)} ${column.grid}`);
      await expect(page.locator(SEL.wideSide).locator(S.last)).toHaveText(said(W.noCheck, lang));

      // the model has room: it is not squeezed to a strip
      const canvas = await page.locator(S.canvasBox).boundingBox();
      expect(canvas, 'the model has a box').not.toBeNull();
      expect(canvas!.height, 'the model is tall enough to read').toBeGreaterThan(FRAME.height / 2);

      // one frame, no scrolling
      const size = await page.evaluate(() => ({ w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight }));
      expect(size.w, 'no sideways scroll').toBeLessThanOrEqual(FRAME.width);
      expect(size.h, 'the page fits the frame').toBeLessThanOrEqual(FRAME.height);
      // the frame hides what overflows it, so each side must hold its own content
      for (const [name, side] of [['the drawing side', SEL.widePic], ['the element side', SEL.wideSide]] as const) {
        const held = await page.locator(side).evaluate((el) => ({ scroll: el.scrollHeight, client: el.clientHeight }));
        expect(held.scroll, `${name} holds all its content`).toBeLessThanOrEqual(held.client + 1);
      }

      expect(thrown).toEqual([]);
    });
  }
});
