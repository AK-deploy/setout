import { type Locator, type Page, expect, test } from '@playwright/test';
import type { DrawingReading, ReadField } from '../shared/reading';
import type { Anchor, Project } from '../shared/types';
import { FIXTURE_MODEL, FRAME, PLANT } from './env';
import { CLEAN, MIXED, type ReadReply } from './fixtures/reading';
import { act, chooseLang, expectShell, titleBlock } from './helpers';
import { S, W, figureOf, gradeOf } from './pins/project';
import { SEL } from './selectors';
import { type Lang, type Pin, like, said } from './words';

/**
 * The new project (the drawing is the form: a figure a bay, a column to press for a QR sheet), the QR sheets page, the printed
 * sheet as the printer gets it, and the floor sheet, and the drawing reader. One markup serves every width; the file is run at
 * 1280 x 720.
 *
 * The tests of one project run in order: the first makes the project and the others open it. Nothing here is typed that the
 * stored project can give: the count of sheets, where a sheet is fixed and the size of a code are read from `/api/projects/<id>`.
 */
test.use({ viewport: FRAME });
test.describe.configure({ mode: 'serial' });

const LANGS: readonly Lang[] = ['en', 'hi'];

/** What a person writes on the drawing for a small three-storey frame: a figure a bay, four figures for the bars, a grade pressed. */
interface Drawn {
  name: string;
  baysX: string[];
  baysZ: string[];
  storeys: number;
  slab: string;
  storeyHeight: string;
  plinth: string;
  columnX: string;
  columnZ: string;
  beamWidth: string;
  beamDepth: string;
  bars: string[];
  concreteGrade: string;
  steelGrade: string;
}
const DRAWN: Readonly<Drawn> = {
  name: 'Wing B test block',
  baysX: ['3000', '3600', '3000'],
  baysZ: ['4200', '3600'],
  storeys: 3,
  slab: '150',
  storeyHeight: '3000',
  plinth: '450',
  columnX: '300',
  columnZ: '450',
  beamWidth: '230',
  beamDepth: '450',
  bars: ['4', '16', '4', '12'],
  concreteGrade: 'M25',
  steelGrade: 'Fe 500',
};
/** The first numbered string a person tries: its second bay cannot be one (the least a bay can be is 1500 mm). */
const SHORT_BAYS_X = ['3600', '400'];
const PLACE = 'Plot 12';
/** The two columns the sheets are put on, and the square the first of them is on. */
const COLUMNS = ['A1', 'B2'] as const;

/** The screen's own sheet: 160 mm is the size the camera's pose is solved from; the floor sheet's code is 60 mm. */
const CODE_MM = 160;
const FLOOR_CODE_MM = 60;
/** The bar under the printed QR sheet is 100 mm long and lettered so. */
const BAR_MM = 100;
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

/** A column square of the plan of step two by its grid reference: its name starts with the column, pressed or not. */
function columnOnPlan(page: Page, lang: Lang, grid: string): Locator {
  return page.locator(S.columnButton).and(page.getByRole('button', { name: new RegExp(`^${escapeRe(said(W.column, lang, { grid }))},`) }));
}

/** A plus or a minus on the drawing, found by its name (a pin with `{last}` is matched whole). */
function drawingButton(page: Page, lang: Lang, kind: 'add' | 'remove', pin: Pin): Locator {
  const name = new RegExp(`^${like(pin, lang).source}$`);
  return page.locator(kind === 'add' ? S.addBay : S.removeBay).and(page.getByRole('button', { name }));
}

/** One string of bays: the figures stand one a bay, so the plus is pressed until the string has as many figures as the bays. */
async function writeBays(page: Page, lang: Lang, key: 'baysX' | 'baysZ', bays: readonly string[]): Promise<void> {
  const plus = drawingButton(page, lang, 'add', key === 'baysX' ? W.addBay : W.addBayZ);
  for (let i = 1; i < bays.length; i += 1) {
    if ((await page.locator(figureOf(key, i)).count()) === 0) await plus.click();
    await expect(page.locator(figureOf(key, i)), `the figure of bay ${i + 1} of ${key}`).toHaveCount(1);
  }
  for (const [i, bay] of bays.entries()) await page.locator(figureOf(key, i)).fill(bay);
}

/** The section's storeys: the top storey is taken off until one is left, then the plus is pressed once for every storey more. */
async function writeStoreys(page: Page, lang: Lang, storeys: number): Promise<void> {
  const minus = page.getByRole('button', { name: said(W.removeStorey, lang), exact: true });
  for (let guard = 0; guard < 8 && (await minus.count()) > 0; guard += 1) await minus.click();
  const plus = page.getByRole('button', { name: said(W.addStorey, lang), exact: true });
  for (let i = 1; i < storeys; i += 1) await plus.click();
  await expect(minus, 'a section of more than one storey can lose its top one').toHaveCount(storeys > 1 ? 1 : 0);
}

/** Writes every figure of the drawing of step one: the name, the bays of both strings, the storeys, the heights, the column and the beam, the four bar figures, the two grades. */
async function fillDrawing(page: Page, lang: Lang, drawn: Drawn): Promise<void> {
  await page.locator(S.nameInput).fill(drawn.name);
  await writeBays(page, lang, 'baysX', drawn.baysX);
  await writeBays(page, lang, 'baysZ', drawn.baysZ);
  await writeStoreys(page, lang, drawn.storeys);
  for (const key of ['slab', 'storeyHeight', 'plinth', 'columnX', 'columnZ', 'beamWidth', 'beamDepth'] as const) await page.locator(figureOf(key)).fill(drawn[key]);
  for (const [i, figure] of drawn.bars.entries()) await page.locator(figureOf('columnBars', i)).fill(figure);
  for (const key of ['concreteGrade', 'steelGrade'] as const) await page.locator(gradeOf(key)).getByRole('radio', { name: drawn[key], exact: true }).click();
}

/** The drawing as a person finishes it: the bays that a person first tried are replaced by these. */
const drawnWith = (baysX: readonly string[]): Drawn => ({ ...DRAWN, baysX: [...baysX] });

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

/** The text of a locator is set in one of the three families of the design: the computed `font-family` begins with it. */
async function expectFont(loc: Locator, what: string, face: 'Khand' | 'Hind' | 'National Park'): Promise<void> {
  const family = await loc.first().evaluate((el) => getComputedStyle(el).fontFamily);
  expect(family.replace(/^"/, '').startsWith(face), `${what} is set in ${face} (the page computes ${family})`).toBe(true);
}

/** Types the drawing, goes on to the plan of the sheets, and returns once step two is on screen. */
async function toSheetsStep(page: Page, lang: Lang, drawn: Drawn): Promise<void> {
  await page.goto('/new');
  await fillDrawing(page, lang, drawn);
  await act(page, W.placeSheets, lang).click();
  await expect(page).toHaveURL(/\/new\?step=sheets$/);
  await expect(page.getByRole('heading', { name: said(W.plan, lang), exact: true })).toBeVisible();
}

test('a project typed in: the drawing, the sheets on the plan, what stands today', async ({ page }) => {
  await chooseLang(page, 'en');
  await page.goto('/new');
  await expectShell(page, 'en');

  // The sheet is the form: one heading, the title block with the unit of every figure, the three steps, the four parts of the drawing.
  await expect(page.getByRole('heading', { level: 1, name: said(W.title, 'en') })).toHaveCount(1);
  await expect(page.locator(SEL.tbTitle)).toHaveText(said(W.title, 'en'));
  await expect(page.locator(SEL.tbMark).getByRole('img', { name: said(W.mmName, 'en') })).toBeVisible();
  const steps = page.locator(S.steps);
  await expect(steps).toHaveCount(3);
  await expect(steps.nth(0)).toHaveAttribute('aria-current', 'step');
  await expect(steps.nth(1)).not.toHaveAttribute('aria-current', /.*/);
  for (const pin of [W.plan, W.section, W.columnTitle, W.beam]) await expect(page.getByRole('heading', { name: said(pin, 'en'), exact: true })).toBeVisible();

  // Nothing is written for the person: every figure of the drawing is empty, and no sentence stands where they would be written.
  expect(await page.locator(S.figure).evaluateAll((els) => els.map((el) => (el as HTMLInputElement).value))).toEqual(Array<string>(13).fill(''));
  await expect(page.locator(S.unsure)).toHaveCount(0);
  await expect(page.locator(S.scan)).toHaveCount(0);

  // No model is connected: the read key is hatched and says why to a screen reader only; the sample key is not offered.
  await expect(page.locator(S.keys)).toBeVisible();
  const read = act(page, W.readDrawing, 'en');
  await expect(read).toHaveAttribute('aria-disabled', 'true');
  await expect(read).toHaveAccessibleDescription(said(W.noModel, 'en'));
  await expect(act(page, W.sample, 'en')).toHaveCount(0);

  // The key to the next step is hatched until every figure is written; pressed, it takes the person to the first figure that is missing.
  const place = act(page, W.placeSheets, 'en');
  await expect(place).toHaveAttribute('aria-disabled', 'true');
  // a hatched key is `aria-disabled`, which Playwright's click waits out for ever: the press is forced, as a person's finger is
  await place.click({ force: true });
  await expect(page).toHaveURL(/\/new$/);
  await expect(page.locator(figureOf('baysX', 0))).toBeFocused();

  // A bay that cannot be one is boxed in the pen colour and the way on stays shut; the person is taken to that figure.
  await fillDrawing(page, 'en', drawnWith(SHORT_BAYS_X));
  await expect(page.locator(S.wrong)).toHaveCount(1);
  await expect(page.locator(figureOf('baysX', 1))).toHaveAttribute('aria-invalid', 'true');
  await expect(place).toHaveAttribute('aria-disabled', 'true');
  await place.click({ force: true });
  await expect(page.locator(figureOf('baysX', 1))).toBeFocused();

  // Corrected, and a third bay added on the numbered string with the plus of its drawing: the figures are what was written.
  await writeBays(page, 'en', 'baysX', DRAWN.baysX);
  await expect(page.locator(S.wrong)).toHaveCount(0);
  for (const [i, bay] of DRAWN.baysX.entries()) await expect(page.locator(figureOf('baysX', i))).toHaveValue(bay);
  await expect(place).not.toHaveAttribute('aria-disabled', 'true');
  await place.click();
  await expect(page).toHaveURL(/\/new\?step=sheets$/);
  await expectShell(page, 'en');

  // Step two: the plan with its columns to press (four numbered lines and three lettered make twelve), the bay figures lettered, the section gone.
  await expect(steps.nth(1)).toHaveAttribute('aria-current', 'step');
  await expect(page.getByRole('heading', { name: said(W.plan, 'en'), exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: said(W.section, 'en'), exact: true })).toHaveCount(0);
  expect(await page.locator(S.figure).evaluateAll((els) => els.map((el) => (el as HTMLInputElement).value))).toEqual([...DRAWN.baysX, ...DRAWN.baysZ]);
  await expect(page.locator(S.columnButton)).toHaveCount((DRAWN.baysX.length + 1) * (DRAWN.baysZ.length + 1));

  // Saving is refused while a fact is missing: the key is hatched, names it to a screen reader, and pressing it goes to its figure.
  const save = act(page, W.saveKey, 'en');
  await expect(save).toHaveAttribute('aria-disabled', 'true');
  await expect(save).toHaveAccessibleDescription(said(W.cast, 'en'));
  await save.click({ force: true });
  await expect(page).toHaveURL(/\/new\?step=sheets$/);
  await expect(page.locator(figureOf('castStoreys'))).toBeFocused();

  // What stands today: four facts and a tick, each in its own ruled row, none chosen for the person. More storeys cast than drawn is boxed as wrong.
  await expect(page.locator(S.todayRows)).toBeVisible();
  await expect(page.getByRole('list', { name: said(W.today, 'en') })).toHaveCount(1);
  await page.getByLabel(said(W.place, 'en'), { exact: true }).fill(PLACE);
  const cast = page.locator(figureOf('castStoreys'));
  await expect(cast).toHaveValue('');
  await cast.fill(String(DRAWN.storeys + 2));
  await expect(page.locator(S.wrong)).toHaveCount(1);
  await cast.fill('2');
  await expect(page.locator(S.wrong)).toHaveCount(0);
  await page.locator(figureOf('brickworkStoreys')).fill('1');
  const edge = page.getByRole('radiogroup', { name: said(W.edge, 'en') });
  await expect(edge.getByRole('radio', { checked: true })).toHaveCount(0);
  await edge.getByRole('radio', { name: said(W.up, 'en'), exact: true }).click();
  await expect(edge.getByRole('radio', { name: said(W.up, 'en'), exact: true })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('combobox', { name: said(W.scaffold, 'en'), exact: true }).selectOption({ label: said(W.rearFace, 'en') });
  const tick = page.getByRole('checkbox', { name: said(W.columnsAbove, 'en') });
  await expect(tick).not.toBeChecked();
  await page.locator(S.nextTick).click();
  await expect(tick).toBeChecked();

  // Nothing is chosen for the person here either: no sheet yet, so the schedule is not drawn and the key stays hatched, naming the sheets.
  await expect(page.locator(S.schedule)).toHaveCount(0);
  await expect(save).toHaveAttribute('aria-disabled', 'true');
  await expect(save).toHaveAccessibleDescription(said(W.sheetsTitle, 'en'));

  // Press a column and a sheet is put on it, and the column carries the sheet's name; press another and there are two.
  const [first, second] = COLUMNS;
  const a1 = columnOnPlan(page, 'en', first);
  const b2 = columnOnPlan(page, 'en', second);
  await expect(a1).toHaveAccessibleName(said(W.columnPress, 'en', { grid: first }));
  await expect(a1).toHaveAttribute('aria-pressed', 'false');
  await expect(b2).toHaveAttribute('aria-pressed', 'false');
  await a1.click();
  await expect(a1).toHaveAttribute('aria-pressed', 'true');
  await expect(a1).toHaveAccessibleName(said(W.columnPlaced, 'en', { grid: first, sheet: 'P1' }));
  const rows = page.locator(S.schedule).locator(SEL.fold);
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('P1');
  await expect(rows.first().getByRole('img', { name: said(W.onColumn, 'en', { grid: first }) })).toBeVisible();
  await b2.click();
  await expect(b2).toHaveAttribute('aria-pressed', 'true');
  await expect(b2).toHaveAccessibleName(said(W.columnPlaced, 'en', { grid: second, sheet: 'P2' }));
  await expect(rows).toHaveCount(2);
  const row2 = rows.nth(1);
  await expect(row2).toContainText('P2');
  await expect(row2.getByRole('img', { name: said(W.onColumn, 'en', { grid: second }) })).toBeVisible();

  // A sheet's face and height are behind the plus of its row: closed, they are not in the page; opened, they are there to choose.
  await expect(page.getByLabel(said(W.face, 'en'), { exact: true })).toHaveCount(0);
  await expect(page.getByLabel(said(W.height, 'en'), { exact: true })).toHaveCount(0);
  const head2 = row2.locator(SEL.foldHead);
  await expect(head2).toHaveAttribute('aria-expanded', 'false');
  await head2.click();
  await expect(head2).toHaveAttribute('aria-expanded', 'true');
  await expect(row2.getByLabel(said(W.face, 'en'), { exact: true })).toBeVisible();
  await expect(row2.getByLabel(said(W.height, 'en'), { exact: true })).toBeVisible();
  await row2.getByLabel(said(W.face, 'en'), { exact: true }).selectOption({ label: said(W.rightFace, 'en') });

  // Nothing is blocked now: saving leads to the QR sheets of the new project.
  await expect(save).not.toHaveAttribute('aria-disabled', 'true');
  await save.click();
  await expect(page).toHaveURL(/\/sheets\/[a-z0-9]{8}$/);
  projectId = page.url().split('/').pop() as string;

  // What was written is what was stored: the name and the place, the grid lines of the bays, the storeys, and two upright sheets on the columns pressed, with the desk sheet.
  const project = await projectOf(page, projectId);
  expect(project.name).toBe(DRAWN.name);
  expect(project.place).toBe(PLACE);
  const along = (bays: readonly string[]): number[] => bays.reduce<number[]>((grid, bay) => [...grid, Math.round(((grid[grid.length - 1] ?? 0) + Number(bay) / 1000) * 1000) / 1000], [0]);
  expect(project.gridX, 'the numbered grid lines are the bays added up').toEqual(along(DRAWN.baysX));
  expect(project.gridZ, 'the lettered grid lines are the bays added up').toEqual(along(DRAWN.baysZ));
  expect(project.levels, 'the plinth, then one level for every storey').toHaveLength(DRAWN.storeys + 1);
  expect(project.levels[0]).toBeCloseTo(Number(DRAWN.plinth) / 1000, 3);
  const uprights = project.anchors.filter((a) => a.kind === 'upright');
  expect(uprights.map((a) => a.id)).toEqual(['P1', 'P2']);
  expect(uprights[0]!.where).toContain(`On column ${first}`);
  expect(uprights[1]!.where).toContain(`On column ${second}`);
  expect(uprights[1]!.yaw, 'the second sheet is on the right face, the first on the front').not.toBe(uprights[0]!.yaw);
  expect(project.anchors.filter((a) => a.kind === 'desk').map((a) => a.id)).toEqual(['D1']);
});

test('the project form speaks Hindi, with the same parts', async ({ page }) => {
  await chooseLang(page, 'hi');
  await page.goto('/new');
  await expectShell(page, 'hi');

  // Step one by its Hindi names: the four parts of the drawing, the keys, the unit of the figures.
  await expect(page.getByRole('heading', { level: 1, name: said(W.title, 'hi') })).toHaveCount(1);
  for (const pin of [W.plan, W.section, W.columnTitle, W.beam]) await expect(page.getByRole('heading', { name: said(pin, 'hi'), exact: true })).toBeVisible();
  await expect(page.locator(SEL.tbMark).getByRole('img', { name: said(W.mmName, 'hi') })).toBeVisible();
  const read = act(page, W.readDrawing, 'hi');
  await expect(read).toHaveAttribute('aria-disabled', 'true');
  await expect(read).toHaveAccessibleDescription(said(W.noModel, 'hi'));
  await expect(act(page, W.placeSheets, 'hi')).toHaveAttribute('aria-disabled', 'true');
  await expect(page.locator(S.steps)).toHaveCount(3);

  // Step two: the same parts.
  await toSheetsStep(page, 'hi', drawnWith(DRAWN.baysX));
  await expectShell(page, 'hi');
  await expect(page.getByLabel(said(W.name, 'hi'), { exact: true })).toHaveValue(DRAWN.name);
  await expect(page.getByLabel(said(W.place, 'hi'), { exact: true })).toBeVisible();
  await expect(page.getByRole('list', { name: said(W.today, 'hi') })).toHaveCount(1);
  for (const pin of [W.cast, W.brick]) await expect(page.getByLabel(said(pin, 'hi'), { exact: true })).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: said(W.edge, 'hi') })).toBeVisible();
  await expect(page.getByRole('combobox', { name: said(W.scaffold, 'hi'), exact: true })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: said(W.columnsAbove, 'hi') })).toHaveCount(1);
  const save = act(page, W.saveKey, 'hi');
  await expect(save).toHaveAttribute('aria-disabled', 'true');
  await expect(save).toHaveAccessibleDescription(said(W.cast, 'hi'));
  const a1 = columnOnPlan(page, 'hi', COLUMNS[0]);
  await expect(a1).toHaveAccessibleName(said(W.columnPress, 'hi', { grid: COLUMNS[0] }));
  await a1.click();
  await expect(a1).toHaveAttribute('aria-pressed', 'true');
  const row = page.locator(S.schedule).locator(SEL.fold).first();
  await expect(row.getByRole('img', { name: said(W.onColumn, 'hi', { grid: COLUMNS[0] }) })).toBeVisible();
  await row.locator(SEL.foldHead).click();
  await expect(row.getByLabel(said(W.face, 'hi'), { exact: true })).toBeVisible();
  await expect(row.getByLabel(said(W.height, 'hi'), { exact: true })).toBeVisible();
});

for (const lang of LANGS) {
  test(`the QR sheets page: each sheet as it prints, with its caption, and one key (${lang})`, async ({ page }) => {
    // The page prints nothing here: the key only calls the browser's print, which the test counts.
    await page.addInitScript(() => {
      const count = { calls: 0 };
      (window as unknown as { printCalls: typeof count }).printCalls = count;
      window.print = () => {
        count.calls += 1;
      };
    });
    await chooseLang(page, lang);
    await page.goto(`/sheets/${projectId}`);
    await expectShell(page, lang);

    const project = await projectOf(page, projectId);
    const n = project.anchors.length;
    expect(n, 'the two upright sheets and the desk sheet are all there is').toBe(3);

    // The sheet's own parts: one heading, the title block (QR sheets, the job, the count in the mark cell) and one inked key.
    await expect(page.getByRole('heading', { level: 1, name: said(W.sheetsTitle, lang) })).toHaveCount(1);
    await expect(page.locator(SEL.tbTitle)).toHaveText(said(W.sheetsTitle, lang));
    await expect(page.locator(SEL.tbSub)).toHaveText(project.name);
    await expect(page.locator(SEL.tbMark).getByRole('img', { name: said(W.count, lang, { n }) })).toHaveText(String(n));
    const keys = titleBlock(page).locator(SEL.tbAct).locator(SEL.key);
    await expect(keys).toHaveCount(1);
    await expect(keys).toHaveClass(/(^|\s)key--ink(\s|$)/);
    await expect(act(page, W.print, lang)).toBeVisible();
    // No sentence stands on the page: not the rule of the print size, not a note on the preview, no choice of one sheet or all.
    await expect(page.getByText(/100\s*%/)).toHaveCount(0);

    // The address is this computer's, so a code printed from here leads nowhere from a phone.
    await expect(page.locator(S.localNotice)).toContainText(said(W.local, lang));

    // One sheet for every sheet of the project, in the project's order: its mark, where it goes, and a link to its page.
    const sheets = page.locator(S.sheetOne);
    await expect(sheets).toHaveCount(n);
    for (const [i, anchor] of project.anchors.entries()) {
      const one = sheets.nth(i);
      await expect(one.locator(S.sheetMark), `the mark of sheet ${anchor.id}`).toHaveText(anchor.id);
      const go = one.locator(S.sheetGo);
      await expect(go).toHaveAttribute('href', `/a/${projectId}/${anchor.id}`);
      await expect(go).toHaveAccessibleName(said(W.sheetLink, lang, { id: anchor.id }));
      // where it goes: the Hindi when the product has it, else the English, marked as English
      const place = one.locator(S.sheetPlace);
      if (anchor.kind === 'desk') {
        await expect(place).toHaveText(said(W.deskWhere, lang));
        await expect(place).toHaveAttribute('lang', lang);
        // the desk sheet is drawn at 1:100 and says so under its drawing
        await expect(one.locator(SEL.scaleBar)).toHaveAttribute('aria-label', said(W.scaleOne, lang, { n: anchor.scaleDown }));
        await expect(one.locator(SEL.scaleBar)).toContainText(`1:${anchor.scaleDown}`);
      } else {
        await expect(place).toHaveText(anchor.label.split(' · ')[1] as string);
        await expect(place).toHaveAttribute('lang', 'en');
        await expect(one.locator(SEL.scaleBar)).toHaveCount(0);
      }
    }

    // The sheets that print are not on the screen, and there is no choice between them: the address stays as it is.
    expect(await page.locator(S.printed).count()).toBe(n);
    await expect(page.locator(S.printBox)).toBeHidden();

    // One key prints; the page asks the browser once, and the address is the page's own.
    await act(page, W.print, lang).click();
    expect(await page.evaluate(() => (window as unknown as { printCalls: { calls: number } }).printCalls.calls)).toBe(1);
    await expect(page).toHaveURL(new RegExp(`/sheets/${projectId}$`));

    // The printer then gets every sheet, in the project's order, and nothing of the screen.
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator(SEL.page)).toBeHidden();
    await expect(page.locator(S.printBox)).toBeVisible();
    const printed = await page.locator(S.printed).evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.sheet));
    expect(printed).toEqual(project.anchors.map((a: Anchor) => a.id));
  });
}

for (const lang of LANGS) {
  test(`a floor sheet on the QR sheets page leads to its unit page, drawn at 1 to 50 (${lang})`, async ({ page }) => {
    await chooseLang(page, lang);
    await page.goto(`/sheets/${PLANT.project}`);
    await expectShell(page, lang);

    const project = await projectOf(page, PLANT.project);
    const floors = project.anchors.filter((a) => a.floor !== undefined);
    expect(floors.map((a) => a.id), `the sample job has the floor sheet ${PLANT.sheet}`).toContain(PLANT.sheet);
    const sheets = page.locator(S.sheetOne);
    for (const [i, anchor] of project.anchors.entries()) {
      if (anchor.floor === undefined) continue;
      const one = sheets.nth(i);
      await expect(one.locator(S.sheetMark)).toHaveText(anchor.id);
      // a floor sheet opens at its unit page, marked as opened from inside the product
      await expect(one.locator(S.sheetGo)).toHaveAttribute('href', `/units/${PLANT.project}/${anchor.id}?from=home`);
      await expect(one.locator(S.sheetGo)).toHaveAccessibleName(said(W.floorLink, lang, { id: anchor.id }));
      await expect(one.locator(SEL.scaleBar)).toHaveAttribute('aria-label', said(W.scaleOne, lang, { n: 50 }));
      await expect(one.locator(S.sheetPlace)).not.toHaveText('');
    }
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
    await expect(page.locator(SEL.page)).toBeHidden();
    await expect(page.locator(S.printBox)).toBeVisible();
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

    // The bar is 100 mm long and lettered so: no sentence stands beside it.
    await expectMm(sheet.locator(S.sheetBar), 'the 100 mm bar', BAR_MM);
    await expect(sheet.locator(S.sheetBarFigure)).toHaveText(said(W.barLetter, lang, { n: BAR_MM }));
    await expect(sheet.getByText(/100\s*%/)).toHaveCount(0);

    // The link is printed as text, and it is the sheet's own.
    const origin = new URL(page.url()).origin;
    const link = `${origin}/a/${projectId}/P1`;
    await expect(sheet.locator(S.sheetLast).getByText(link, { exact: true })).toBeVisible();

    // The three families of the design: the sheet's mark and the bar's figure in National Park, the way up in Khand, the place in Hind.
    await expectFont(sheet.locator(S.sheetId), 'the sheet mark', 'National Park');
    await expectFont(upEn, 'the way up', 'Khand');
    await expectFont(sheet.locator(S.sheetWhere), 'where the sheet goes', 'Hind');
    await expectFont(sheet.locator(S.sheetBarFigure), 'the length under the bar', 'National Park');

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
  await chooseLang(page, 'en');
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

  // The sheet's mark is lettered in National Park, its captions in Khand.
  await expect(sheet.locator(S.floorMark)).toHaveText(PLANT.sheet);
  await expectFont(sheet.locator(S.floorMark), 'the floor sheet mark', 'National Park');
  await expectFont(sheet.locator(S.floorText), 'the floor sheet captions', 'Khand');
});

test('the project opens from its link alone', async ({ browser }, testInfo) => {
  // A browser that knows nothing of the project: no session, nothing stored.
  const context = await browser.newContext({ baseURL: testInfo.project.use.baseURL, viewport: FRAME });
  try {
    const page = await context.newPage();
    await chooseLang(page, 'en');
    const stored = await projectOf(page, projectId);
    await page.goto(`/model/${projectId}`);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(stored.name);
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
