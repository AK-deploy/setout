import { type Locator, type Page, expect, test } from '@playwright/test';
import type { DrawingReading, ReadField } from '../shared/reading';
import type { Anchor, Project } from '../shared/types';
import { FIXTURE_MODEL, FRAME, PLANT } from './env';
import { CLEAN, MIXED, type ReadReply } from './fixtures/reading';
import { act, chooseLang, expectShell } from './helpers';
import { S, W, rowOf } from './pins/project';
import { SEL } from './selectors';
import { type Lang, type Pin, like, said } from './words';

/**
 * A project typed in, the plan of bays that places the sheets, the sheets screen, the printed sheet as the printer gets it, and the
 * floor sheet, and the drawing reader. These screens are drawn wide only, so every test runs at 1280 x 720.
 *
 * The tests of one project run in order: the first makes the project and the others open it. Nothing here is typed that the
 * stored project can give: the count of sheets, where a sheet is fixed and the size of a code are read from `/api/projects/<id>`.
 */
test.use({ viewport: FRAME });
test.describe.configure({ mode: 'serial' });

const LANGS: readonly Lang[] = ['en', 'hi'];

/** What a person types for a small three-storey frame. The first bay field holds a bay that cannot be one until it is corrected. */
const VALUES = {
  baysX: '3600, 400',
  baysZ: '4200, 3600',
  storeys: '3',
  storeyHeight: '3000',
  plinth: '450',
  columnX: '300',
  columnZ: '450',
  beamWidth: '230',
  beamDepth: '450',
  slab: '150',
  concreteGrade: 'M25',
  steelGrade: 'Fe 500',
  columnBars: '4 bars of 16 mm',
} as const;
const GOOD_BAYS_X = '3000, 3600, 3000';
const NAME = 'Wing B test block';
const PLACE = 'Plot 12';

/** The input of each of the thirteen rows. */
const INPUT: Record<keyof typeof VALUES, string> = {
  baysX: S.inBaysX,
  baysZ: S.inBaysZ,
  storeys: S.inStoreys,
  storeyHeight: S.inStoreyHeight,
  plinth: S.inPlinth,
  columnX: S.inColumnX,
  columnZ: S.inColumnZ,
  beamWidth: S.inBeamWidth,
  beamDepth: S.inBeamDepth,
  slab: S.inSlab,
  concreteGrade: S.inConcreteGrade,
  steelGrade: S.inSteelGrade,
  columnBars: S.inColumnBars,
};

/** The screen's own sheet: 160 mm is the size the camera's pose is solved from; the floor sheet's code is 60 mm. */
const CODE_MM = 160;
const FLOOR_CODE_MM = 60;
/** A4 landscape. */
const PAGE_LAND_MM = { width: 297, height: 210 } as const;

/** A length on paper in CSS pixels: 96 to the inch, 25.4 mm to the inch. Half a pixel is allowed in every measure. */
const mm = (n: number): number => (n * 96) / 25.4;
const HALF_PX = 0.5;

/** The id of the project the first test makes. */
let projectId = '';

const escapeRe = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A button that may carry a second line (the reason it is blocked): found by the start of its name. */
function startingWith(page: Page, pin: Pin, lang: Lang): Locator {
  return page.getByRole('button', { name: new RegExp(`^${escapeRe(said(pin, lang))}`) });
}

async function typeValues(page: Page, values: Record<keyof typeof VALUES, string>): Promise<void> {
  for (const key of Object.keys(INPUT) as (keyof typeof VALUES)[]) await page.locator(INPUT[key]).fill(values[key]);
}

/** The four facts of what stands today, each chosen from its select. */
async function chooseStands(page: Page, lang: Lang): Promise<void> {
  const total = Number(VALUES.storeys);
  const pick = (pin: Pin) => page.getByRole('combobox', { name: said(pin, lang), exact: true });
  await pick(W.cast).selectOption({ label: said(W.of, lang, { n: 2, total }) });
  await pick(W.brick).selectOption({ label: said(W.of, lang, { n: 1, total }) });
  await pick(W.edge).selectOption({ label: said(W.up, lang) });
  await pick(W.scaffold).selectOption({ label: said(W.rearFace, lang) });
}

/** The stored project, as the server sends it to anyone who has its id. */
async function projectOf(page: Page, id: string): Promise<Project> {
  const res = await page.request.get(`/api/projects/${id}`);
  expect(res.status(), `GET /api/projects/${id}`).toBe(200);
  return (await res.json()) as Project;
}

/** Colours of the two tokens as the page computes them: ink for text and drawing lines, paper for the ground. */
async function inkAndPaper(page: Page): Promise<{ ink: string; paper: string }> {
  return page.evaluate(() => {
    const resolve = (token: string, property: 'color' | 'backgroundColor'): string => {
      const probe = document.createElement('i');
      probe.style[property] = `var(${token})`;
      document.body.append(probe);
      const value = getComputedStyle(probe)[property];
      probe.remove();
      return value;
    };
    return { ink: resolve('--ink', 'color'), paper: resolve('--paper', 'backgroundColor') };
  });
}

/** The box of a locator is the given size in millimetres, within half a pixel. */
async function expectMm(loc: Locator, what: string, width: number, height?: number): Promise<void> {
  const box = await loc.boundingBox();
  expect(box, `${what} has a box`).not.toBeNull();
  expect(Math.abs(box!.width - mm(width)), `${what} is ${width} mm wide (${box!.width} px)`).toBeLessThanOrEqual(HALF_PX);
  if (height !== undefined) expect(Math.abs(box!.height - mm(height)), `${what} is ${height} mm high (${box!.height} px)`).toBeLessThanOrEqual(HALF_PX);
}

/** Types the values, goes on to the plan of the bays, and returns once it is on screen. The first bay field holds `baysX`. */
async function toPlanStep(page: Page, lang: Lang, baysX: string): Promise<void> {
  await page.goto('/new');
  await typeValues(page, { ...VALUES, baysX });
  await act(page, W.next, lang).click();
  await expect(page).toHaveURL(/\/new\?step=sheets$/);
  await expect(page.getByRole('group', { name: said(W.planAria, lang) })).toBeVisible();
}

test('a project typed in: the bays, the sheets on the plan, what stands today', async ({ page }) => {
  await chooseLang(page, 'en');
  await page.goto('/new');
  await expectShell(page, 'en', 'wide');

  // Nothing is chosen for the person: the way on is blocked and says which value is missing.
  const next = startingWith(page, W.next, 'en');
  await expect(next).toHaveAttribute('aria-disabled', 'true');
  await expect(next).toContainText(said(W.baysXLong, 'en'));

  await typeValues(page, VALUES);
  await act(page, W.next, 'en').click();
  await expect(page).toHaveURL(/\/new\?step=sheets$/);
  await expectShell(page, 'en', 'wide');
  await expect(page.locator(S.planTitle)).toHaveText(said(W.next, 'en'));

  // Saving with no name is refused: the button is blocked and names what is missing; pressing it goes nowhere.
  const save = startingWith(page, W.save, 'en');
  await expect(save).toHaveAttribute('aria-disabled', 'true');
  await expect(save).toContainText(said(W.name, 'en'));
  // a blocked button is `aria-disabled`, which Playwright's click waits out for ever: the press is forced, as a person's finger is
  await save.click({ force: true });
  await expect(page).toHaveURL(/\/new\?step=sheets$/);

  // The plan of the bays is named, and "What stands today" has its four selects.
  await expect(page.getByRole('group', { name: said(W.planAria, 'en') })).toBeVisible();
  await expect(page.locator(S.sideTitle)).toHaveText(said(W.today, 'en'));
  for (const pin of [W.cast, W.brick, W.edge, W.scaffold]) await expect(page.getByRole('combobox', { name: said(pin, 'en'), exact: true })).toBeVisible();
  await expect(page.getByText(said(W.link, 'en'), { exact: true })).toBeVisible();

  // A bay that cannot be one gives the sentence of the product's own rule. It needs every value and fact, so it shows once the facts are chosen.
  const bayError = said(W.bayError, 'en', { what: 'Bay width', min: 1.5, max: 12 });
  const refusal = page.locator(SEL.notice).filter({ hasText: bayError });
  await expect(refusal).toHaveCount(0);
  await chooseStands(page, 'en');
  await expect(refusal).toBeVisible();

  // Back to the values: what was typed is kept. The corrected bays clear the sentence.
  await act(page, W.back, 'en').click();
  await expect(page).toHaveURL(/\/new$/);
  await expect(page.locator(S.inBaysX)).toHaveValue(VALUES.baysX);
  await page.locator(S.inBaysX).fill(GOOD_BAYS_X);
  await act(page, W.next, 'en').click();
  await expect(page).toHaveURL(/\/new\?step=sheets$/);
  await expect(page.getByRole('combobox', { name: said(W.cast, 'en'), exact: true })).not.toHaveValue('');
  await expect(refusal).toHaveCount(0);

  await page.getByLabel(said(W.name, 'en'), { exact: true }).fill(NAME);
  await page.getByLabel(said(W.place, 'en'), { exact: true }).fill(PLACE);

  // Press a column and a sheet is put on it; press another and there are two, each with its face and height.
  const rows = page.locator(S.sheetForm);
  await expect(rows).toHaveCount(0);
  const a1 = act(page, W.column, 'en', { grid: 'A1' });
  const b2 = act(page, W.column, 'en', { grid: 'B2' });
  await expect(a1).toHaveAttribute('aria-pressed', 'false');
  await expect(b2).toHaveAttribute('aria-pressed', 'false');
  await a1.click();
  await expect(a1).toHaveAttribute('aria-pressed', 'true');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('P1');
  await b2.click();
  await expect(b2).toHaveAttribute('aria-pressed', 'true');
  await expect(rows).toHaveCount(2);
  const second = rows.nth(1);
  await expect(second).toContainText('P2');
  await expect(second).toContainText(said(W.column, 'en', { grid: 'B2' }));
  await expect(second.getByLabel(said(W.face, 'en'), { exact: true })).toBeVisible();
  await expect(second.getByLabel(said(W.height, 'en'), { exact: true })).toBeVisible();
  await second.getByLabel(said(W.face, 'en'), { exact: true }).selectOption({ label: said(W.rightFace, 'en') });

  // Nothing is blocked now: saving leads to the sheets of the new project.
  await expect(save).not.toHaveAttribute('aria-disabled', 'true');
  await act(page, W.save, 'en').click();
  await expect(page).toHaveURL(/\/sheets\/[a-z0-9]{8}$/);
  projectId = page.url().split('/').pop() as string;

  // What was typed is what was stored: two upright sheets, on the columns pressed, and the desk sheet.
  const project = await projectOf(page, projectId);
  expect(project.name).toBe(NAME);
  expect(project.place).toBe(PLACE);
  expect(project.anchors.filter((a) => a.kind === 'upright').map((a) => a.id)).toEqual(['P1', 'P2']);
  expect(project.anchors.filter((a) => a.kind === 'desk').map((a) => a.id)).toEqual(['D1']);
});

test('the project form speaks Hindi, with the same parts', async ({ page }) => {
  await chooseLang(page, 'hi');
  await toPlanStep(page, 'hi', GOOD_BAYS_X);
  await expectShell(page, 'hi', 'wide');
  await expect(page.locator(S.planTitle)).toHaveText(said(W.next, 'hi'));
  await expect(page.locator(S.sideTitle)).toHaveText(said(W.today, 'hi'));
  await expect(page.getByLabel(said(W.name, 'hi'), { exact: true })).toBeVisible();
  await expect(page.getByLabel(said(W.place, 'hi'), { exact: true })).toBeVisible();
  for (const pin of [W.cast, W.brick, W.edge, W.scaffold]) await expect(page.getByRole('combobox', { name: said(pin, 'hi'), exact: true })).toBeVisible();
  await expect(page.getByText(said(W.link, 'hi'), { exact: true })).toBeVisible();
  const save = startingWith(page, W.save, 'hi');
  await expect(save).toHaveAttribute('aria-disabled', 'true');
  await expect(save).toContainText(said(W.name, 'hi'));
  const a1 = act(page, W.column, 'hi', { grid: 'A1' });
  await a1.click();
  await expect(a1).toHaveAttribute('aria-pressed', 'true');
  const row = page.locator(S.sheetForm).first();
  await expect(row.getByLabel(said(W.face, 'hi'), { exact: true })).toBeVisible();
  await expect(row.getByLabel(said(W.height, 'hi'), { exact: true })).toBeVisible();
});

for (const lang of LANGS) {
  test(`the sheets screen: the rule, the notice, the preview, two ways to print (${lang})`, async ({ page }) => {
    // The page prints nothing here: a click on a print button only marks which sheets the printer is to get.
    await page.addInitScript(() => {
      window.print = () => undefined;
    });
    await chooseLang(page, lang);
    await page.goto(`/sheets/${projectId}`);
    await expectShell(page, lang, 'wide');

    const project = await projectOf(page, projectId);
    const n = project.anchors.length;
    const upright = project.anchors.filter((a: Anchor) => a.kind === 'upright');
    const desk = project.anchors.filter((a: Anchor) => a.kind === 'desk');
    expect(n, 'the upright sheets and the desk sheet are all there is').toBe(upright.length + desk.length);

    // The count, and the rule that goes with it.
    await expect(page.locator(SEL.answer)).toHaveText(said(W.count, lang, { n }));
    await expect(page.locator(SEL.rest)).toHaveText(said(W.fit, lang));

    // The address is this computer's, so a code printed from here leads nowhere from a phone.
    await expect(page.locator(S.localNotice)).toHaveText(said(W.local, lang));

    // One row for every sheet, the first one chosen.
    const sheetRows = page.locator(S.sheetRow);
    await expect(sheetRows).toHaveCount(n);
    for (const [i, anchor] of project.anchors.entries()) await expect(sheetRows.nth(i).locator(S.rowId)).toHaveText(anchor.id);
    await expect(sheetRows.first()).toHaveAttribute('aria-current', 'true');
    await expect(sheetRows.nth(1)).not.toHaveAttribute('aria-current', /.*/);

    // The preview is named for its sheet and says it is not to scale.
    const first = project.anchors[0]!.id;
    await expect(page.getByRole('img', { name: said(W.previewOf, lang, { id: first }) })).toBeVisible();
    await expect(page.locator(S.previewNote)).toHaveText(said(W.notToScale, lang));

    // Two ways to print.
    await expect(act(page, W.printAll, lang, { n })).toBeVisible();
    await expect(act(page, W.printOne, lang)).toBeVisible();

    // Choosing another row changes the preview and the address.
    const second = project.anchors[1]!.id;
    await sheetRows.nth(1).click();
    await expect(page).toHaveURL(new RegExp(`/sheets/${projectId}\\?s=${second}$`));
    await expect(page.getByRole('img', { name: said(W.previewOf, lang, { id: second }) })).toBeVisible();
    await expect(page.getByRole('img', { name: said(W.previewOf, lang, { id: first }) })).toHaveCount(0);
    await expect(sheetRows.nth(1)).toHaveAttribute('aria-current', 'true');
    await expect(sheetRows.first()).not.toHaveAttribute('aria-current', /.*/);

    // The desk sheet has its own preview.
    const deskId = desk[0]!.id;
    await sheetRows.last().click();
    await expect(page).toHaveURL(new RegExp(`/sheets/${projectId}\\?s=${deskId}$`));
    await expect(page.getByRole('img', { name: said(W.previewOf, lang, { id: deskId }) })).toBeVisible();

    // "Print this one" marks the chosen sheet alone; "Print all" marks them all. The printer then gets exactly those.
    const printed = () => page.locator(S.printed).evaluateAll((els) => els.filter((el) => getComputedStyle(el).display !== 'none').map((el) => (el as HTMLElement).dataset.sheet));
    await act(page, W.printOne, lang).click();
    await expect(page.locator(S.printBox)).toHaveAttribute('data-print', 'one');
    await page.emulateMedia({ media: 'print' });
    expect(await printed()).toEqual([deskId]);
    await page.emulateMedia({ media: 'screen' });
    await act(page, W.printAll, lang, { n }).click();
    await expect(page.locator(S.printBox)).toHaveAttribute('data-print', 'all');
    await page.emulateMedia({ media: 'print' });
    expect(await printed()).toEqual(project.anchors.map((a) => a.id));
  });
}

for (const lang of LANGS) {
  test(`the printed sheet, as the printer gets it (${lang})`, async ({ page }) => {
    await chooseLang(page, lang);
    await page.emulateMedia({ media: 'print' });
    await page.goto(`/sheets/${projectId}`);

    const project = await projectOf(page, projectId);
    const anchor = project.anchors[0]!;
    expect(anchor.id).toBe('P1');
    expect(Math.round(anchor.codeSize * 1000), 'the code is 160 mm: the camera is solved from it').toBe(CODE_MM);

    // The printer gets the sheets and nothing of the screen.
    await expect(page.locator(SEL.wide)).toBeHidden();
    await expect(page.locator(S.printed)).toHaveCount(project.anchors.length);
    const sheet = page.locator(S.printed).first();
    await expect(sheet).toHaveAttribute('data-sheet', 'P1');

    // The code is 160 mm wide and high, named so.
    const code = sheet.locator(S.sheetCode);
    await expectMm(code, 'the code square', CODE_MM, CODE_MM);
    await expect(sheet.getByRole('img', { name: said(W.code, 'en', { mm: CODE_MM }) })).toBeVisible();

    // "This way up", written so and not in capitals, English with the Hindi under it whatever the page's language.
    const upEn = sheet.getByText(said(W.wayUp, 'en'), { exact: true });
    const upHi = sheet.getByText(said(W.wayUp, 'hi'), { exact: true });
    await expect(upEn).toHaveText(said(W.wayUp, 'en'), { useInnerText: true });
    expect(await upEn.evaluate((el) => getComputedStyle(el).textTransform)).toBe('none');
    const englishBox = await upEn.boundingBox();
    const hindiBox = await upHi.boundingBox();
    expect(englishBox, 'the English line has a box').not.toBeNull();
    expect(hindiBox, 'the Hindi line has a box').not.toBeNull();
    expect(hindiBox!.y, 'the Hindi is under the English').toBeGreaterThan(englishBox!.y);

    // "Fix it here" with where, in both languages.
    const facts = sheet.locator(S.sheetFacts);
    await expect(facts).toContainText(said(W.fix, 'en'));
    await expect(facts).toContainText(said(W.fix, 'hi'));
    await expect(facts).toContainText(anchor.where);

    // The bar is 100 mm long, with the rule beside it in both languages.
    await expectMm(sheet.locator(S.sheetBar), 'the 100 mm bar', 100);
    const rule = sheet.locator(S.sheetBarLine);
    await expect(rule).toContainText(said(W.bar, 'en'));
    await expect(rule).toContainText(said(W.bar, 'hi'));

    // The link is printed as text, and it is the sheet's own.
    const origin = new URL(page.url()).origin;
    const link = `${origin}/a/${projectId}/P1`;
    await expect(sheet.locator(S.sheetLast).getByText(link, { exact: true })).toBeVisible();

    // Ink on paper: the ground is the paper token, and every written line is the ink token.
    const { ink, paper } = await inkAndPaper(page);
    expect(await sheet.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(paper);
    const notInk = await sheet.evaluate((el, expected) => {
      const wrong: string[] = [];
      for (const node of [el, ...Array.from(el.querySelectorAll('*'))]) {
        const written = Array.from(node.childNodes).some((child) => child.nodeType === 3 && (child.textContent ?? '').trim() !== '');
        const colour = getComputedStyle(node).color;
        if (written && colour !== expected) wrong.push(`${node.tagName.toLowerCase()} ${colour}`);
      }
      return wrong;
    }, ink);
    expect(notInk, 'every written line of the sheet is ink').toEqual([]);
  });
}

test('a floor sheet prints at its own size', async ({ page }) => {
  await page.emulateMedia({ media: 'print' });
  await page.goto(`/sheets/${PLANT.project}`);

  const project = await projectOf(page, PLANT.project);
  const anchor = project.anchors.find((a) => a.id === PLANT.sheet);
  expect(anchor, `the sample job has sheet ${PLANT.sheet}`).toBeDefined();
  expect(Math.round(anchor!.codeSize * 1000), 'the floor sheet code is 60 mm').toBe(FLOOR_CODE_MM);

  // One landscape A4 page at true millimetres: never the desk sheet's layout.
  const sheet = page.locator(S.floorSheet);
  await expect(sheet).toHaveCount(1);
  await expect(sheet).toHaveAttribute('data-sheet', PLANT.sheet);
  await expect(sheet).toHaveClass(/(^|\s)a4--land(\s|$)/);
  await expectMm(sheet, 'the floor sheet', PAGE_LAND_MM.width, PAGE_LAND_MM.height);
  await expect(page.locator(S.sheetCode)).toHaveCount(0);

  // The code is 60 mm wide and high, named so.
  await expectMm(sheet.locator(S.floorCode), 'the floor sheet code', FLOOR_CODE_MM, FLOOR_CODE_MM);
  await expect(sheet.getByRole('img', { name: said(W.code, 'en', { mm: FLOOR_CODE_MM }) })).toBeVisible();
});

test('the project opens from its link alone', async ({ browser }, testInfo) => {
  // A browser that knows nothing of the project: no session, nothing stored.
  const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL, viewport: FRAME });
  try {
    const page = await context.newPage();
    const stored = await projectOf(page, projectId);
    await page.goto(`/model/${projectId}`);
    await expect(page.locator(SEL.projectLink)).toHaveText(stored.name);
    await page.goto(`/a/${projectId}/P2`);
    await expect(act(page, W.startCamera, 'en')).toBeVisible();
  } finally {
    await context.close();
  }
});

/**
 * The drawing reader. The test server has no model, so a reading is served to the page by the test (`MIXED` and `CLEAN` of
 * `fixtures/reading.ts`, readings made by the product's reader code); nothing here calls a model. These tests do not depend on the
 * project made above, so they do not wait for it.
 */
test.describe('the drawing reader', () => {
  test.describe.configure({ mode: 'default' });
  // The 1280 x 720 frame of the whole file applies: the reader is drawn wide.

  /** A one-pixel picture: the page shows the file it was given beside the values, and the reading is what the test serves. */
  const SHEET_FILE = {
    name: 'column-layout.png',
    mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'),
  };
  /** The name the page gives the picture it makes of the sample sheet (`sampleDrawing` in `web/src/ui/DrawingReader.tsx`). */
  const SAMPLE_FILE = 'column-layout-sample.png';

  /**
   * Serves a reading to the page, and says a model is connected. The page offers the upload only while `GET /api/health` says a
   * model is connected (`ReaderStart`), and the test server has none, so without the second route there would be no upload to use.
   * The health reply is the server's own, changed only in `mode: 'live'`.
   */
  async function serveReading(page: Page, reply: ReadReply | undefined): Promise<void> {
    await page.route('**/api/health', async (route) => {
      const res = await route.fetch();
      const health = (await res.json()) as Record<string, unknown>;
      await route.fulfill({ status: res.status(), json: { ...health, mode: 'live' } });
    });
    if (reply) await page.route('**/api/drawings/read', (route) => route.fulfill({ status: 200, json: reply }));
  }

  /** Opens the page with a model connected and a reading served, and chooses a file; returns once the page has read it. */
  async function readSheet(page: Page, lang: Lang, reply: ReadReply): Promise<void> {
    await chooseLang(page, lang);
    await serveReading(page, reply);
    await page.goto('/new');
    await expect(page.getByText(said(W.upload, lang), { exact: true })).toBeVisible();
    await page.locator(S.fileInput).setInputFiles(SHEET_FILE);
    await expect(page.locator(S.head)).toBeVisible();
    await expect(page.getByRole('img', { name: said(W.sheetAlt, lang) })).toBeVisible();
  }

  /**
   * The values that need a person, counted the way the reader counts: a field it is unsure of, a bay chain that does not close
   * against the overall figure printed on the sheet (within the reader's own tolerance, which has already made such a field
   * unsure), and a value the sheet did not give.
   */
  function needKeys(reading: DrawingReading): string[] {
    const open = (f: ReadField): boolean => {
      if (f.trust === 'unsure') return true;
      if (f.overallMm === undefined) return false;
      const sum = f.value.split(/[\s,]+/).reduce((total, bay) => total + Number(bay), 0);
      return Math.abs(sum - f.overallMm) > Math.max(2, f.overallMm * 0.002);
    };
    return [...new Set([...reading.fields.filter(open).map((f) => f.key as string), ...reading.missing])];
  }
  /** Every one of the thirteen values is either a field or a gap. */
  const totalOf = (reading: DrawingReading): number => reading.fields.length + reading.missing.length;
  const fieldOf = (reading: DrawingReading, key: string): ReadField => {
    const field = reading.fields.find((f) => f.key === key);
    if (!field) throw new Error(`the fixture has no field ${key}`);
    return field;
  };
  /** A bay field as the chain is drawn from it: the bays, their sum, and the overall printed on the sheet. */
  function chainFigures(field: ReadField): { bays: string; sum: string; overall: number; gap: number } {
    if (field.overallMm === undefined) throw new Error(`the fixture gives no overall for ${field.key}`);
    const bays = field.value.split(/[\s,]+/).map(Number);
    const total = bays.reduce((sum, bay) => sum + bay, 0);
    return { bays: bays.join(', '), sum: `${bays.join(' + ')} = ${total}`, overall: field.overallMm, gap: field.overallMm - total };
  }

  /** The rows and the group headings of the list, in the order of the page. */
  async function order(page: Page): Promise<{ rows: { key: string; need: boolean }[]; groups: { title: string; keys: string[] }[] }> {
    const items = await page.locator(S.rowOrGroup).evaluateAll((els) =>
      els.map((el): { group: string } | { key: string; need: boolean } => (el.tagName === 'H2' ? { group: (el.textContent ?? '').trim() } : { key: (el as HTMLElement).dataset.key ?? '', need: el.hasAttribute('data-need') })),
    );
    const rows: { key: string; need: boolean }[] = [];
    const groups: { title: string; keys: string[] }[] = [];
    for (const item of items) {
      if ('group' in item) groups.push({ title: item.group, keys: [] });
      else {
        rows.push(item);
        groups[groups.length - 1]?.keys.push(item.key);
      }
    }
    return { rows, groups };
  }

  /** The rows that were read quietly sit under the group of their trust: the heading is there exactly when there are such rows. */
  async function expectGroups(page: Page, lang: Lang, reading: DrawingReading): Promise<void> {
    const { groups, rows } = await order(page);
    expect(rows.length, 'one row for each of the thirteen values').toBe(totalOf(reading));
    const wanted: [Pin, string[]][] = [
      [W.checkedGroup, reading.fields.filter((f) => f.trust === 'checked').map((f) => f.key)],
      [W.readGroup, reading.fields.filter((f) => f.trust === 'read').map((f) => f.key)],
    ];
    const shown = wanted.filter(([, keys]) => keys.length > 0);
    expect(
      groups.map((g) => g.title),
      'the headings of the quiet rows',
    ).toEqual(shown.map(([pin]) => said(pin, lang)));
    shown.forEach(([pin, keys], i) => {
      expect([...groups[i]!.keys].sort(), `the rows under "${said(pin, lang)}"`).toEqual([...keys].sort());
    });
  }

  for (const lang of LANGS) {
    test(`before any reading, with no model: type the values in (${lang})`, async ({ page }) => {
      await chooseLang(page, lang);
      await page.goto('/new');
      await expectShell(page, lang, 'wide');
      await expect(page.locator(SEL.projectLink)).toHaveText(said(W.title, lang));

      // The server has no model: the line that says so stands where the upload would be, and there is no way to upload.
      const noModel = page.locator(SEL.notice).filter({ hasText: said(W.noModel, lang) });
      await expect(noModel).toBeVisible();
      await expect(page.locator(S.fileInput)).toHaveCount(0);
      await expect(page.getByText(said(W.upload, lang), { exact: true })).toHaveCount(0);
      await expect(page.getByText(said(W.uploadSentence, lang), { exact: true })).toHaveCount(0);
      // The sample sheet is a way to try the upload; with nothing to upload to, the page does not offer it.
      await expect(act(page, W.sample, lang)).toHaveCount(0);

      // The thirteen values are there to type, every one empty: nothing is filled with a default.
      await expect(page.locator(S.row)).toHaveCount(Object.keys(INPUT).length);
      for (const key of Object.keys(INPUT) as (keyof typeof VALUES)[]) await expect(page.locator(INPUT[key]), `the value ${key} starts empty`).toHaveValue('');
      await expect(page.locator(S.head)).toHaveCount(0);
      await expect(page.locator(S.needRow)).toHaveCount(0);
      await expect(startingWith(page, W.next, lang)).toHaveAttribute('aria-disabled', 'true');
    });
  }

  test('with a model connected the reader offers the upload and the sample sheet', async ({ page }) => {
    await chooseLang(page, 'en');
    await serveReading(page, undefined);
    await page.goto('/new');
    await expect(page.getByText(said(W.uploadSentence, 'en'), { exact: true })).toBeVisible();
    await expect(page.getByText(said(W.upload, 'en'), { exact: true })).toBeVisible();
    await expect(page.locator(SEL.notice).filter({ hasText: said(W.noModel, 'en') })).toHaveCount(0);

    // The sample sheet is the sample project's column layout plan, made as a picture in the page.
    const [download] = await Promise.all([page.waitForEvent('download'), act(page, W.sample, 'en').click()]);
    expect(download.suggestedFilename()).toBe(SAMPLE_FILE);
  });

  for (const lang of LANGS) {
    test(`a mixed reading: what needs a person comes first (${lang})`, async ({ page }) => {
      const reading = MIXED.reading;
      const need = needKeys(reading);
      const total = totalOf(reading);
      const loud = reading.fields.filter((f) => f.trust === 'unsure');
      expect(need.length, 'the fixture is a sheet with values to check').toBeGreaterThan(1);

      await readSheet(page, lang, MIXED);
      await expectShell(page, lang, 'wide');
      await expect(page.getByText(said(W.upload, lang), { exact: true })).toHaveCount(0);

      // The head counts the values that need a person; the action counts them again.
      const head = page.locator(S.head);
      const go = page.getByRole('link', { name: new RegExp(`^${escapeRe(said(W.next, lang))}`) });
      await expect(head).toHaveText(said(W.need, lang, { n: need.length, total }));
      await expect(go).toContainText(said(W.stillNeed, lang, { n: need.length }));
      await expect(page.locator(S.needRow)).toHaveCount(need.length);

      // What needs a person comes first, and the rows read quietly follow, under their heading.
      const { rows } = await order(page);
      expect(
        rows.slice(0, need.length).map((r) => r.key).sort(),
        'the first rows are the ones that need a person',
      ).toEqual([...need].sort());
      expect(rows.slice(0, need.length).every((r) => r.need), 'each of them is marked as needing a person').toBe(true);
      expect(rows.slice(need.length).some((r) => r.need), 'none of the others is').toBe(false);
      await expectGroups(page, lang, reading);

      // The values read are in their rows; the one the sheet did not give stays empty and says so.
      for (const field of reading.fields) await expect(page.locator(rowOf(field.key)).getByRole('textbox'), `${field.key} holds what was read`).toHaveValue(field.value);
      for (const key of reading.missing) {
        await expect(page.locator(rowOf(key)), `${key} says it was not read`).toContainText(said(W.notRead, lang));
        await expect(page.locator(rowOf(key)).getByRole('textbox'), `${key} is not filled with a default`).toHaveValue('');
        await expect(act(page.locator(rowOf(key)), W.confirm, lang), `${key} has nothing to confirm`).toHaveCount(0);
      }

      // The bay chain that does not add up is drawn open, with the gap and the arithmetic in words.
      const bays = fieldOf(reading, 'baysX');
      const figures = chainFigures(bays);
      expect(figures.gap, 'the fixture chain falls short of the overall').toBeGreaterThan(0);
      const chains = page.locator(SEL.chain);
      await expect(chains).toHaveCount(1);
      await expect(chains).toHaveAttribute('data-state', 'short');
      await expect(chains.getByText(said(W.short, lang, { n: figures.gap }), { exact: true })).toBeVisible();
      await expect(page.getByRole('img', { name: `${said(W.chainAria, lang, { bays: figures.bays })}, ${said(W.chainOverall, lang, { n: figures.overall })}` })).toBeVisible();
      await expect(page.locator(S.openSay)).toHaveText(said(W.sum, lang, { sum: figures.sum, overall: figures.overall, gap: figures.gap }));

      // The other values to check say what the code found, in words; the notes of the sheet follow in the reader's English.
      const quoted = fieldOf(reading, 'storeyHeight');
      expect(quoted.said, 'the fixture floor height has the number the model reported').toBeDefined();
      await expect(page.locator(S.say).filter({ hasText: said(W.modelSaid, lang, { said: quoted.said as number, quoted: quoted.value }) })).toBeVisible();
      for (const field of loud.filter((f) => f.key !== 'baysX' && f.said === undefined && f.note)) await expect(page.locator(S.say).filter({ hasText: field.note as string })).toBeVisible();
      for (const note of reading.notes) await expect(page.getByText(note, { exact: true })).toBeVisible();

      // Each value to check can be confirmed; a value that was not read can only be typed.
      const confirm = page.getByRole('button', { name: said(W.confirm, lang), exact: true });
      await expect(confirm).toHaveCount(loud.length);
      for (const field of loud) await expect(act(page.locator(rowOf(field.key)), W.confirm, lang)).toBeVisible();

      // Who read it, and that nothing is kept yet.
      await expect(page.locator(S.run)).toContainText(FIXTURE_MODEL);
      await expect(page.locator(S.run)).toHaveText(like(W.run, lang));
      await expect(page.locator(S.foot).getByText(said(W.unsaved, lang), { exact: true })).toBeVisible();

      // One Confirm lowers both counts by one, and that row says it was confirmed.
      await act(page.locator(rowOf('baysX')), W.confirm, lang).click();
      await expect(head).toHaveText(said(W.need, lang, { n: need.length - 1, total }));
      await expect(go).toContainText(said(W.stillNeed, lang, { n: need.length - 1 }));
      await expect(page.locator(S.needRow)).toHaveCount(need.length - 1);
      await expect(page.locator(rowOf('baysX')).locator(S.done)).toHaveText(said(W.confirmed, lang));
      await expect(confirm).toHaveCount(loud.length - 1);
    });
  }

  for (const lang of LANGS) {
    test(`a clean reading still asks to compare (${lang})`, async ({ page }) => {
      const reading = CLEAN.reading;
      const total = totalOf(reading);
      expect(needKeys(reading), 'the fixture is a sheet with nothing to check').toEqual([]);

      await readSheet(page, lang, CLEAN);
      await expectShell(page, lang, 'wide');

      // Everything was read and both chains add up; the head still sends the person to the sheet.
      await expect(page.locator(S.head)).toHaveText(`${said(W.read, lang, { n: reading.fields.length, total })} ${said(W.chains, lang)}`);
      await expect(page.locator(S.foot).getByText(said(W.compare, lang), { exact: true })).toBeVisible();

      // Both bay chains are drawn closed, each with its overall figure.
      const chains = page.locator(S.closedChains).locator(SEL.chain);
      await expect(chains).toHaveCount(2);
      await expect(page.locator(SEL.chain)).toHaveCount(2);
      for (const [i, key] of (['baysX', 'baysZ'] as const).entries()) {
        const figures = chainFigures(fieldOf(reading, key));
        expect(figures.gap, `the fixture chain ${key} closes`).toBe(0);
        await expect(chains.nth(i)).toHaveAttribute('data-state', 'closed');
        await expect(chains.nth(i)).toHaveAccessibleName(`${said(W.chainAria, lang, { bays: figures.bays })}, ${said(W.chainOverall, lang, { n: figures.overall })}`);
      }
      await expect(page.locator(SEL.chain).getByText(like(W.short, lang))).toHaveCount(0);

      // The rows are under the group of their trust; none needs a person, none can be confirmed.
      await expectGroups(page, lang, reading);
      await expect(page.locator(S.needRow)).toHaveCount(0);
      await expect(act(page, W.confirm, lang)).toHaveCount(0);
      await expect(page.getByText(said(W.notRead, lang), { exact: true })).toHaveCount(0);

      // The action carries no count.
      const go = act(page, W.next, lang);
      await expect(go).toBeVisible();
      await expect(go).not.toContainText(like(W.stillNeed, lang));
      await expect(page.locator(S.run)).toContainText(FIXTURE_MODEL);
      await expect(page.locator(S.foot).getByText(said(W.unsaved, lang), { exact: true })).toBeVisible();
    });
  }
});
