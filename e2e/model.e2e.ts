import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import type { CheckRun } from '../shared/api';
import type { BuildingElement, Project } from '../shared/types';
import { DEMO, FRAME } from './env';
import { MEASURED, REVIEW_ORDER } from './fixtures/measured';
import { chooseLang, expectShell, newSession, runSiteCheck, shownName, type Lang } from './helpers';
import { S, W } from './pins/model';
import { numberOf, seedPhotoCheck } from './seed';
import { SEL } from './selectors';
import { OUTCOME, RETIRED, said, W as SHARED, type Pin } from './words';

/**
 * The model page (`/model/:project`): one sheet that opens with a part sighted. The part is the worst open finding of the last
 * check, else the first ground-floor column; its tag (grid mark and level) stands on the model, a leader runs from it to the
 * schedule entry, and the title block names it (its name, its floor) and carries the plate of the last check on it. The entry is
 * a schedule: the section, two symbols (Concrete, Steel), the ruled rows. The floors are a staff, the model turns and zooms by
 * the four keys of the rail, the parts are a list for the keyboard, and the question is a field in the title block that stands
 * only while a model is connected. The page says nothing about itself: no caption, no hint, no sentence about the last check.
 * Written by reading the finished `web/src/ui/Viewer.tsx`, `ModelView.tsx`, `setup/ScheduleEntry.tsx`, `setup/FloorStaff.tsx`,
 * `setup/ModelTools.tsx`, `setup/AskRow.tsx`, `setup/sighting.ts` and `server/app.ts` (`/api/ask`), and not run.
 *
 * A part is sighted from the start by a motion of about two seconds (the cue). A test that opens the page with no `el` asks for
 * less motion, so that the sighted state stands from the first frame; a test with `?el=` has no cue by the page's own rule and
 * is left as it is. The WebGL canvas itself cannot be read by a test: what is asserted is that it is there, and the sheet around
 * it. Every expectation is worked out from the project's own data (`GET /api/projects/shanti-a`), never typed.
 */

const LANGS: readonly Lang[] = ['en', 'hi'];
const PROJECT = DEMO.project;
/** Ground-floor column C2 passes in the measured fixture; second-floor column B3 is not built. */
const C2 = 'COL-S0-C2';
const B3 = 'COL-S2-B3';
/** The key the product keeps the id of the last check under (`remember('lastRun', ...)`, prefix from `shared/brand.ts`). */
const LAST_RUN = 'setout.lastRun';

test.use({ viewport: { width: 360, height: 800 }, hasTouch: true });

const modelAddress = (element?: string): string => `/model/${PROJECT}${element ? `?el=${element}` : ''}`;
const escapeRe = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
/** A level in the one format of the product: sign, then three decimals ("+6.450"). */
const levelOf = (m: number): string => (m < 0 ? '-' : '+') + Math.abs(m).toFixed(3);
/** A name as the title block writes it: a hyphen between two grid marks is a non-breaking one. */
const plainHyphen = (text: string): string => text.replace(/‑/g, '-');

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

/** The first ground-floor column: the part the page sights when there is no check (`firstElement` in `web/src/ui/setup/sighting.ts`). */
function firstColumn(project: Project): BuildingElement {
  const found = project.elements.find((e) => e.kind === 'column' && e.storey === 0);
  if (!found) throw new Error('The sample project has no ground-floor column.');
  return found;
}

/** The storeys that have a part, lowest first. */
function storeysOf(project: Project): number[] {
  return [...new Set(project.elements.map((e) => e.storey))].sort((a, b) => a - b);
}

/** The words of a floor in the page's language: the sample building has a ground, a first and a second floor. */
function floorPin(storey: number): Pin {
  const pin = [W.groundFloor, W.firstFloor, W.secondFloor][storey];
  if (!pin) throw new Error(`The test has no words for storey ${storey}.`);
  return pin;
}

/** The value of a ruled row as the page writes it: in Hindi the units the sample uses (`nos.`, `near joints`) are Hindi (`valueHi` in `setup/element.ts`). */
function inUnits(value: string, lang: Lang): string {
  return lang === 'hi' ? value.replace(/nos\./g, 'नग').replace(/near joints/, 'जोड़ के पास') : value;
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
        /* private mode: the page then has no last check */
      }
    },
    [LAST_RUN, JSON.stringify({ id: run.id, projectId: run.projectId })],
  );
}

/**
 * Opens the model page in a language and waits until its entry stands. With no `element` the page picks the part itself and plays
 * its sighting; the test asks for less motion so that the picked state stands from the first frame. With an element the address
 * names the part and there is no sighting.
 */
async function open(page: Page, lang: Lang, element?: string): Promise<void> {
  await chooseLang(page, lang);
  if (!element) await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(modelAddress(element));
  await expect(page.locator(SEL.main)).toBeVisible();
  await expect(page.locator(S.canvas)).toHaveCount(1);
  await expect(page.locator(S.entry)).toBeVisible();
}

/** The part is named in the title block: its name (the kind word and its grid mark) on the first line, its floor on the second. */
async function expectTitle(page: Page, element: BuildingElement, lang: Lang): Promise<void> {
  const split = element.label.split(' · ');
  const where = split[1];
  if (where === undefined) throw new Error(`The label of ${element.id} has no place.`);
  const first = page.locator(SEL.tbTitle);
  await expect(first).toBeVisible();
  const text = plainHyphen(await first.innerText());
  expect(text, 'the first line of the title block is the part\'s name').toContain(element.grid);
  if (element.kind === 'column') expect(text).toBe(`${said(W.kindColumn, lang)} ${element.grid}`);
  const floor = [W.groundFloor, W.firstFloor, W.secondFloor].find((pin) => pin.en === where);
  if (floor) await expect(page.locator(SEL.tbSub), 'the second line is its floor').toHaveText(said(floor, lang));
}

/** The entry of a column: its section named by its two sides, the two symbols with their grades, the ruled rows with the project's own values. */
async function expectColumnEntry(page: Page, column: BuildingElement, lang: Lang): Promise<void> {
  const entry = page.locator(S.entry);
  await expect(entry).toHaveCount(1);
  const sides = /^(\d+) × (\d+) mm$/.exec(String(column.props.Size));
  const [a, b] = [sides?.[1], sides?.[2]];
  if (!a || !b) throw new Error(`The size of ${column.id} is "${String(column.props.Size)}", not two sides in mm.`);
  await expect(entry.locator(S.section), 'the section is drawn and named by its sides').toHaveAttribute('aria-label', new RegExp(`^${escapeRe(said(W.section, lang, { a, b }))}`));

  // two symbols, then the ruled rows: the size is the section and the level is in the tag, so neither is a row
  const labels = [W.propConcrete, W.propSteel, W.propMainBars, W.propTies, W.propClearCover].map((pin) => said(pin, lang));
  const values = [
    String(column.props.Concrete),
    String(column.props.Steel),
    inUnits(String(column.props['Main bars']), lang),
    inUnits(String(column.props.Ties), lang),
    String(column.props['Clear cover']),
  ];
  await expect(entry.locator(S.entryLabel)).toHaveText(labels);
  await expect(entry.locator(S.entryValue)).toHaveText(values);
  if (lang === 'hi') expect(values[2], 'a Hindi page writes the bars in Hindi units').not.toBe(String(column.props['Main bars']));
}

/** The sheet says nothing about itself: nothing of the retired words, no caption, no hint, no sentence about the last check or the model's limits. */
async function expectSaysNothing(page: Page): Promise<void> {
  const sheet = page.locator(SEL.page);
  for (const word of RETIRED) await expect(sheet, `the page does not say "${word}"`).not.toContainText(word);
  await expect(sheet, 'no caption, no hint').not.toContainText(/not to scale|schedule data/i);
}

for (const lang of LANGS) {
  test(`the model opens with a part sighted and says nothing about itself (${lang})`, async ({ page, request }) => {
    const thrown = watchErrors(page);
    const project = await projectOf(request);
    const column = firstColumn(project);
    await open(page, lang);
    await expectShell(page, lang);

    // the sheet of the model: one h1 hidden, the model a focusable application with a name, the canvas in it
    await expect(page.locator(S.page)).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`${said(W.modelTitle, lang)}, ${shownName(project.name)}`);
    const view = page.locator(S.view);
    await expect(view).toHaveAttribute('role', 'application');
    await expect(view).toHaveAttribute('aria-label', said(W.viewName, lang));
    await expect(page.locator(S.canvas)).toBeVisible();

    // with no check in this browser the first ground-floor column is sighted: the address names no part, yet the entry stands with it
    expect(new URL(page.url()).searchParams.has('el'), 'the address does not name the part').toBe(false);
    await expect(page.locator(S.sightMark), 'its tag holds its grid mark').toHaveText(column.grid);
    await expect(page.locator(S.sightLevel), 'and its level').toHaveText(levelOf(project.levels[column.storey] as number));
    await expect(page.locator(S.leader), 'a leader runs from the tag to the entry').toHaveCount(1);
    await expectTitle(page, column, lang);
    await expectColumnEntry(page, column, lang);
    // no check, no plate: neither in the entry nor in the mark cell of the title block
    await expect(page.locator(S.entry).locator(SEL.plate)).toHaveCount(0);
    await expect(page.locator(SEL.tbMark).locator(SEL.plate)).toHaveCount(0);

    // the floors are a staff: a radio group, one cell a floor (the highest on top) with its level, then All; All is the one chosen
    const staff = page.locator(SEL.staff);
    await expect(staff).toHaveAttribute('role', 'radiogroup');
    const storeys = storeysOf(project).reverse();
    expect(storeys.length, 'a staff needs two floors').toBeGreaterThanOrEqual(2);
    const cells = page.locator(SEL.staffCell);
    await expect(cells).toHaveCount(storeys.length + 1);
    for (const [i, storey] of storeys.entries()) {
      const name = said(W.floorName, lang, { floor: capital(said(floorPin(storey), lang)), level: levelOf(project.levels[storey] as number) });
      await expect(cells.nth(i), `the cell of storey ${storey}`).toHaveAttribute('aria-label', name);
    }
    const all = cells.nth(storeys.length);
    await expect(all).toHaveText(said(W.all, lang));
    await expect(page.locator(SEL.staff).getByRole('radio', { checked: true }), 'one cell is chosen').toHaveCount(1);
    await expect(all).toHaveAttribute('aria-checked', 'true');

    // the staff switches floors: one cell chosen at a time
    const top = cells.first();
    await top.click();
    await expect(top).toHaveAttribute('aria-checked', 'true');
    await expect(all).toHaveAttribute('aria-checked', 'false');
    await expect(page.locator(SEL.staff).getByRole('radio', { checked: true })).toHaveCount(1);
    await all.click();
    await expect(all).toHaveAttribute('aria-checked', 'true');

    // the rail: four keys, each a mark with a name
    const rail = page.locator(S.rail).getByRole('button');
    await expect(rail).toHaveCount(4);
    for (const [i, pin] of [W.turnLeft, W.turnRight, W.zoomIn, W.zoomOut].entries()) await expect(rail.nth(i)).toHaveAttribute('aria-label', said(pin, lang));

    // and nothing is said about the model, the drawing or the schedule
    await expectSaysNothing(page);
    expect(thrown).toEqual([]);
  });
}

for (const lang of LANGS) {
  test(`one element: its schedule data, and no check yet (${lang})`, async ({ page, request }) => {
    const thrown = watchErrors(page);
    const project = await projectOf(request);
    const column = elementOf(project, B3);
    expect(column.storey, 'the part of this test is on the second floor').toBe(2);
    await open(page, lang, B3);
    await expectShell(page, lang);

    // the address names the part: it is picked, and the sighting does not play
    await expect(page.locator(S.page)).not.toHaveClass(/(^|\s)is-cue(\s|$)/);
    await expect(page.locator(S.sightMark)).toHaveText(column.grid);
    await expect(page.locator(S.sightLevel)).toHaveText(levelOf(project.levels[column.storey] as number));
    await expectTitle(page, column, lang);
    await expect(page.locator(SEL.tbSub)).toHaveText(said(W.secondFloor, lang));

    // the entry: the section, the two symbols with M25 and Fe 500D, and the three ruled rows
    await expectColumnEntry(page, column, lang);
    await expect(page.locator(S.entry).locator(S.entryValue).nth(0)).toHaveText('M25');
    await expect(page.locator(S.entry).locator(S.entryValue).nth(1)).toHaveText('Fe 500D');

    // no check: no plate in the entry, no first line, and the mark cell of the title block is empty
    await expect(page.locator(S.entryLast)).toHaveCount(0);
    await expect(page.locator(S.entry).locator(SEL.plate)).toHaveCount(0);
    await expect(page.locator(SEL.tbMark).locator(SEL.plate)).toHaveCount(0);
    await expect(page.locator(SEL.tbMark).locator(S.noMark)).toHaveCount(1);
    await expect(page.locator(SEL.tbMark)).toHaveText('');

    await expectSaysNothing(page);
    expect(thrown).toEqual([]);
  });
}

for (const lang of LANGS) {
  test(`a wrapped value of the schedule shows every line once the wipe has run (${lang})`, async ({ page }) => {
    await open(page, lang, B3);
    await page.waitForTimeout(600);
    const clips = await page.locator('.s5 .sw-in').evaluateAll((els) => els.map((el) => getComputedStyle(el).clipPath));
    expect(clips.length).toBeGreaterThan(0);
    for (const clip of clips) expect(clip).toBe('none');
  });
}

for (const lang of LANGS) {
  test(`what the last check said, never more (${lang})`, async ({ page, request }) => {
    const thrown = watchErrors(page);
    const project = await projectOf(request);
    await chooseLang(page, lang);
    const { run } = await seedPhotoCheck(page, MEASURED);
    await rememberLastRun(page, run);
    const checkPath = `/checks/${run.id}`;
    const noMore = /%|confidence|two looks|दोनों जाँच/i;

    // the page opens, with no part in the address, on the worst open finding's part: its plate with the finding's number and the outcome word
    const worstId = REVIEW_ORDER[0];
    const worst = elementOf(project, worstId);
    const n = numberOf(run, worstId);
    await open(page, lang);
    expect(new URL(page.url()).searchParams.has('el'), 'the address names no part').toBe(false);
    await expectTitle(page, worst, lang);
    await expect(page.locator(S.sightMark)).toHaveText(worst.grid);
    const line = page.locator(S.entryLast);
    await expect(line).toHaveCount(1);
    await expect(line.locator(SEL.plateNb), 'a part that is not built has a red plate').toHaveText(String(n));
    await expect(line).toContainText(said(OUTCOME.missing, lang));
    // the same plate stands in the mark cell of the title block
    await expect(page.locator(SEL.tbMark).locator(SEL.plateNb)).toHaveText(String(n));
    await expect(page.locator(SEL.tbMark).locator(SEL.plateOk)).toHaveCount(0);
    await expect(page.locator(SEL.tbMark).locator(SEL.plateCj)).toHaveCount(0);
    // the plate leads to the check it comes from, and says its number and its word
    const link = page.locator(S.entryLink);
    await expect(link).toHaveCount(1);
    await expect(link).toHaveAttribute('href', checkPath);
    await expect(link).toHaveAttribute('aria-label', `${n}, ${said(OUTCOME.missing, lang)}`);
    await expect(page.locator(S.entry), 'no confidence, no second look').not.toContainText(noMore);

    // a column that was not built: the same, with its own number
    await page.goto(modelAddress(B3));
    await expect(page.locator(S.entryLast).locator(SEL.plateNb)).toHaveText(String(numberOf(run, B3)));
    await expect(page.locator(S.entryLast)).toContainText(said(OUTCOME.missing, lang));
    await expect(page.locator(SEL.tbMark).locator(SEL.plateNb)).toHaveText(String(numberOf(run, B3)));
    await expect(page.locator(S.entryLink)).toHaveAttribute('href', checkPath);

    // a pass: the plate with an ink edge, the eye that says what was seen, and "Seen built"; no outcome of a deviation
    await page.goto(modelAddress(C2));
    const pass = page.locator(S.entryLast);
    await expect(pass.locator(SEL.plateOk)).toHaveText(String(numberOf(run, C2)));
    await expect(pass.locator(S.entrySeen).getByRole('img', { name: said(SHARED.seenName, lang) })).toBeVisible();
    await expect(pass).toContainText(said(W.seenBuilt, lang));
    await expect(page.locator(SEL.tbMark).locator(SEL.plateOk)).toHaveText(String(numberOf(run, C2)));
    await expect(page.locator(SEL.tbMark).locator(SEL.plateNb)).toHaveCount(0);
    await expect(page.locator(S.entryLink)).toHaveAttribute('href', checkPath);
    await expect(page.locator(S.entry), 'no confidence, no second look').not.toContainText(noMore);

    // a part the last check did not look at: no plate and no link, and nothing said in its place
    const inView = new Set(run.marks.map((m) => m.elementId));
    const outOfView = project.elements.find((e) => !inView.has(e.id) && e.kind === 'column');
    if (!outOfView) throw new Error(`Every column of ${PROJECT} is in view P1, so there is none the last check did not look at.`);
    await page.goto(modelAddress(outOfView.id));
    await expect(page.locator(S.entry)).toBeVisible();
    await expect(page.locator(S.entryLast)).toHaveCount(0);
    await expect(page.locator(S.entryLink)).toHaveCount(0);
    await expect(page.locator(SEL.tbMark).locator(SEL.plate)).toHaveCount(0);

    expect(thrown).toEqual([]);
  });
}

for (const lang of LANGS) {
  test(`when the last check had no model the entry shows no plate (${lang})`, async ({ page, request }) => {
    const thrown = watchErrors(page);
    const project = await projectOf(request);
    await chooseLang(page, lang);
    // a check made in the page, on a server with no model: stored with no findings, and remembered as the last check
    await runSiteCheck(page, lang);

    // the page is sighted as with no check at all: the first ground-floor column, and nothing of the check on it
    await open(page, lang);
    await expectTitle(page, firstColumn(project), lang);
    const entry = page.locator(S.entry);
    for (const pin of Object.values(OUTCOME)) await expect(entry, `no outcome word "${pin.en}" in the entry`).not.toContainText(said(pin, lang));
    await expect(page.locator(S.entryLast)).toHaveCount(0);
    await expect(entry.locator(SEL.plate)).toHaveCount(0);
    await expect(page.locator(SEL.tbMark).locator(SEL.plate)).toHaveCount(0);
    await expect(page.locator(S.entryLink), 'no link to a check that said nothing').toHaveCount(0);
    // and no sentence about it: the page does not say that no model was connected
    await expect(page.locator(SEL.page)).not.toContainText(said(SHARED.noModelHead, lang));
    await expect(page.locator(SEL.notice)).toHaveCount(0);

    expect(thrown).toEqual([]);
  });
}

for (const lang of LANGS) {
  test(`no model, no question field (${lang})`, async ({ page, request }) => {
    const thrown = watchErrors(page);
    await open(page, lang, C2);

    // with no model connected the title block holds no action: no field, no key, no sentence in their place
    await expect(page.locator(S.askRow)).toHaveCount(0);
    await expect(page.getByLabel(said(W.askField, lang))).toHaveCount(0);
    await expect(page.getByText(said(W.askField, lang), { exact: true })).toHaveCount(0);
    await expect(page.getByRole('textbox')).toHaveCount(0);
    await expect(page.locator(S.askKey)).toHaveCount(0);
    await expect(page.locator(SEL.tbAct)).toHaveCount(0);

    // the server refuses a question the same way: a typed answer with its reason, not an invented reply
    const res = await request.post('/api/ask', {
      headers: { 'x-session': newSession() },
      data: { projectId: PROJECT, elementId: C2, question: 'What is the concrete grade?', language: lang },
    });
    expect(res.status(), 'POST /api/ask with no model').toBe(503);
    expect(await res.json()).toMatchObject({ error: 'no_model', message: SHARED.noModelHead.en });

    expect(thrown).toEqual([]);
  });

  test(`with a model connected the question is one field and one key, set aside while it is empty (${lang})`, async ({ page }) => {
    const thrown = watchErrors(page);
    // the health reply is the server's own, changed only in `mode: 'live'`: the field stands only while a model is connected
    await page.route('**/api/health', async (route) => {
      const res = await route.fetch();
      const health = (await res.json()) as Record<string, unknown>;
      await route.fulfill({ status: res.status(), json: { ...health, mode: 'live' } });
    });
    await open(page, lang, C2);

    const field = page.getByLabel(said(W.askField, lang));
    const key = page.locator(S.askKey);
    await expect(page.locator(S.askRow)).toHaveCount(1);
    await expect(page.locator(SEL.tbAct)).toHaveCount(1);
    await expect(field).toHaveCount(1);
    await expect(field, 'a writing rule, no placeholder').not.toHaveAttribute('placeholder', /.*/);
    await expect(field).toHaveValue('');

    // empty: the key is set aside, and pressing it only takes the person to the field
    await expect(key).toHaveAttribute('aria-disabled', 'true');
    await expect(key).not.toHaveClass(/(^|\s)key--ink(\s|$)/);
    await key.click();
    await expect(field).toBeFocused();

    // a question: the key is inked and no longer set aside; emptied again, it is set aside again. Nothing is sent here.
    await field.fill('What is the cover?');
    await expect(key).not.toHaveAttribute('aria-disabled', 'true');
    await expect(key).toHaveClass(/(^|\s)key--ink(\s|$)/);
    await field.fill('');
    await expect(key).toHaveAttribute('aria-disabled', 'true');

    expect(thrown).toEqual([]);
  });
}

test.describe('on a laptop', () => {
  test.use({ viewport: { width: FRAME.width, height: FRAME.height }, hasTouch: false });

  for (const lang of LANGS) {
    test(`the viewer on a laptop fits one frame (${lang})`, async ({ page, request }) => {
      const thrown = watchErrors(page);
      const project = await projectOf(request);
      const column = firstColumn(project);
      await open(page, lang);
      await expectShell(page, lang);

      const box = async (loc: Locator, what: string) => {
        const b = await loc.first().boundingBox();
        expect(b, `${what} has a box`).not.toBeNull();
        return b!;
      };
      // the model fills the left of the sheet; the strip at its right holds the head, the entry and the title block
      const sheet = await box(page.locator(SEL.sheet), 'the sheet');
      const main = await box(page.locator(SEL.main), 'the model side');
      const panel = await box(page.locator(SEL.panel), 'the strip');
      const head = await box(page.locator(SEL.head), 'the head');
      const entry = await box(page.locator(S.entry), 'the entry');
      const block = await box(page.locator(SEL.titleBlock), 'the title block');
      const view = await box(page.locator(S.view), 'the model');
      expect(main.x + main.width, 'the model side ends where the strip starts').toBeLessThanOrEqual(panel.x + 1);
      expect(view.width, 'the model has the room of the left, wider than the strip').toBeGreaterThan(panel.width);
      expect(view.height, 'the model is tall enough to read').toBeGreaterThan(FRAME.height / 2);
      expect(main.width, 'the model side takes the left of the sheet').toBeGreaterThan(sheet.width / 2);
      for (const [name, part] of [['the head', head], ['the entry', entry], ['the title block', block]] as const) {
        expect(part.x, `${name} is in the strip`).toBeGreaterThanOrEqual(panel.x - 1);
        expect(part.x + part.width, `${name} ends with the strip`).toBeLessThanOrEqual(panel.x + panel.width + 1);
      }
      expect(block.y + block.height, 'the title block is at the foot of the sheet').toBeGreaterThan(entry.y + entry.height - 1);

      // the part is sighted and named, as on the phone
      await expect(page.locator(S.sightMark)).toHaveText(column.grid);
      await expectTitle(page, column, lang);

      // one frame, no scrolling
      const size = await page.evaluate(() => ({ w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight }));
      expect(size.w, 'no sideways scroll').toBeLessThanOrEqual(FRAME.width);
      expect(size.h, 'the page fits the frame').toBeLessThanOrEqual(FRAME.height);
      // the frame hides what overflows it, so each side must hold its own content
      for (const [name, side] of [['the model side', SEL.main], ['the strip', SEL.panel]] as const) {
        const held = await page.locator(side).evaluate((el) => ({ scroll: el.scrollHeight, client: el.clientHeight }));
        expect(held.scroll, `${name} holds all its content`).toBeLessThanOrEqual(held.client + 1);
      }

      expect(thrown).toEqual([]);
    });
  }
});

for (const lang of LANGS) {
  test(`the model can be worked with no drag: the parts list picks, the rail turns (${lang})`, async ({ page, request }) => {
    const thrown = watchErrors(page);
    const project = await projectOf(request);
    const first = firstColumn(project);
    const at = project.elements.findIndex((e) => e.id === first.id);
    const next = project.elements[at + 1];
    if (!next || next.kind !== 'column') throw new Error(`The part after ${first.id} in the schedule is not a column.`);
    const picked = (id: string): RegExp => new RegExp(`[?&]el=${escapeRe(id)}(&|$)`);
    await open(page, lang);
    await expectTitle(page, first, lang);

    // the arrow key on the focused model steps to the next part in the schedule's order: the address gains it, and the part changes
    await page.locator(S.view).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page).toHaveURL(picked(next.id));
    await expectTitle(page, next, lang);
    await expect(page.locator(S.sightMark)).toHaveText(next.grid);
    await expectColumnEntry(page, next, lang);

    // the other arrow goes back
    await page.locator(S.view).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(page).toHaveURL(picked(first.id));
    await expectTitle(page, first, lang);

    // the parts list: a button for each part, named by its kind, grid mark and floor; the key on one picks it
    const second = elementOf(project, B3);
    const list = page.locator(S.partsList);
    await expect(list.getByRole('button')).toHaveCount(project.elements.length);
    const button = list.getByRole('button', { name: `${said(W.kindColumn, lang)} ${second.grid}, ${said(W.secondFloor, lang)}`, exact: true });
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(picked(second.id));
    await expectTitle(page, second, lang);
    await expect(page.locator(S.sightMark)).toHaveText(second.grid);

    // the rail turns and zooms the model with no drag: the part stays, and nothing is thrown
    const rail = page.locator(S.rail);
    const title = await page.locator(SEL.tbTitle).innerText();
    for (const pin of [W.turnLeft, W.turnRight, W.zoomIn, W.zoomOut]) {
      await rail.getByRole('button', { name: said(pin, lang), exact: true }).click();
      await expect(page).toHaveURL(picked(second.id));
      await expect(page.locator(SEL.tbTitle)).toHaveText(title);
    }
    await expectColumnEntry(page, second, lang);

    expect(thrown).toEqual([]);
  });
}
