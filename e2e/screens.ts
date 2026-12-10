import path from 'node:path';
import { expect, type Page } from '@playwright/test';
import type { CheckRun } from '../shared/api';
import { DEMO, PLANT, STORAGE } from './env';
import { HARD } from './fixtures/hard';
import { ALL_PASS, MEASURED, REVIEW_ORDER } from './fixtures/measured';
import { CLEAN, MIXED, type ReadReply } from './fixtures/reading';
import { act, CHECK_URL, chooseLang, openCheck, runSiteCheck, storeFocal, titleBlock, useSession, type Lang } from './helpers';
import { S as FLOW, W as F } from './pins/flow';
import { W as FIND } from './pins/finding';
import { S as LIVE, W as L } from './pins/live';
import { S as MODEL } from './pins/model';
import { S as PHOTO, W as P } from './pins/photo';
import { figureOf, gradeOf, S as PROJECT, W as PJ } from './pins/project';
import { S as SCREEN } from './pins/screens';
import { S as SENDING, W as SEND } from './pins/sending';
import { S as START, W as ST } from './pins/start';
import { S as UNIT } from './pins/unit';
import { answerNextCheck, numberOf, seedPhotoCheck, seedUnitCheck, type AnswerSet, type UnitSeed } from './seed';
import { SEL } from './selectors';
import { said, W } from './words';

/**
 * Every screen and state a browser test can reach, each tied to the working screen of the redesign it is held against
 * (`/Users/akashkumar/pramaan-best-design/final/redesign/final/mocks/<ref>.html`), and the working screens that are not on the
 * list with the reason. Three lists, and every file of that folder is in exactly one of them (or is `PRINTED`): `SCREENS[].refs`,
 * `NOT_BUILT` or `NOT_REACHED`. The option `--screens` of `static-check.ts` reads a `screens.json`, which the redesign does not
 * have, so that part of the static check is not run this round; the list is held to the mocks by reading.
 *
 * One markup serves the phone and the laptop, so there is one entry a screen. `open(page, lang)` brings a fresh page to the state
 * and returns when the state is on the screen. It chooses the language and the session itself (so no language block shows; the
 * entry `language` is the one that does not). It does not set the size of the window: the walkers open an entry at a phone size
 * (360 x 800) and, unless `wideToo` is false, at a laptop size (1280 x 720).
 * Every answer a check holds comes from `e2e/fixtures` (model name `e2e-fixture`), a reading served to the drawing reader is
 * `MIXED` or `CLEAN`, and a screen with no model is the real server with none connected; nothing is made up for a screen.
 */
export interface Screen {
  /** The name of the entry; unique. It names the test and, with the language, the proof screenshot. */
  name: string;
  /** File names of the redesign's mocks without `.html`: the working screens this state is held against. Empty when there is none. */
  refs: readonly string[];
  /** The state needs a camera, so only the `live` project can open it. */
  needs?: 'camera';
  /** Default true: the walkers open the entry at a phone size and at a laptop size. False for a state that exists on a phone only, with the reason in a comment. */
  wideToo?: boolean;
  open(page: Page, lang: Lang): Promise<void>;
}

/** The two printed pages of the design. They are not screens: `proof.e2e.ts` writes them as PDFs, so they count as covered. */
export const PRINTED: readonly string[] = ['sheet-a4', 'check-a4'];

// the elements the screens are opened on
const B3 = REVIEW_ORDER[3];
const CHAJJA = REVIEW_ORDER[4];
const GROUND_C2 = 'COL-S0-C2';
const STARTER_A1 = 'STB-S2-A1';

const P1 = DEMO.sheets[0];
const SITE_LINK = `/a/${DEMO.project}/${P1}`;
/** The virtual camera's focal length as a share of the frame's long side, as the live tests give it to a calibrated phone. */
const FOCAL = (0.78 * 1600 * (720 / 1200)) / 1280;
/** A picture with no sheet in it, which the photo route refuses. */
const NO_SHEET = path.resolve('examples/column-layout-shanti-a.png');
/** A one-pixel picture: the reader shows the file it was given, and the reading is what the test serves. */
const SHEET_FILE = {
  name: 'column-layout.png',
  mimeType: 'image/png',
  buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'),
};

// What every opening shares

/** The job a phone holds on its returning start page: the built-in plant job, stored as the project form and the opened pages store a job (`{ id, name }` under `setout.jobs`). */
const HELD_JOB = { id: PLANT.project, name: 'Plant building, sample job' } as const;

/** The language chosen and a session of its own, so a list starts empty. No language block shows. */
async function begin(page: Page, lang: Lang): Promise<string> {
  await chooseLang(page, lang);
  return useSession(page);
}

/** The result of a check is on the screen (one sheet, on a phone or on a laptop). */
async function resultShown(page: Page): Promise<void> {
  await expect(page.locator(SEL.resultPage)).toBeVisible();
}

/** One finding of a check is on the screen. */
async function findingShown(page: Page): Promise<void> {
  await expect(page.locator(SEL.findingPage)).toBeVisible();
}

/** The virtual site's scene is on the screen, named as the sheet names it. */
async function siteShown(page: Page, lang: Lang): Promise<void> {
  await expect(page.getByRole('application', { name: said(F.sceneName, lang) })).toBeVisible();
}

/** A check made from a sample photograph with the answers of `set`, opened at `query`. The session is the page's. */
async function openSeeded(page: Page, lang: Lang, set: AnswerSet, query = ''): Promise<{ run: CheckRun; session: string }> {
  await chooseLang(page, lang);
  const seeded = await seedPhotoCheck(page, set);
  await openCheck(page, seeded.run.id, query);
  return seeded;
}

/** One finding of a seeded check. */
async function openFinding(page: Page, lang: Lang, set: AnswerSet, element: string, query = ''): Promise<{ run: CheckRun; session: string; n: number }> {
  await chooseLang(page, lang);
  const seeded = await seedPhotoCheck(page, set);
  const n = numberOf(seeded.run, element);
  await openCheck(page, seeded.run.id, `?n=${n}${query}`);
  return { ...seeded, n };
}

/** A decision, made through the API as a person's press would make it. */
async function decide(page: Page, session: string, run: CheckRun, n: number, verdict: 'confirmed' | 'dismissed'): Promise<void> {
  const res = await page.request.post(`/api/checks/${run.id}/findings/${n}/decision`, { headers: { 'x-session': session }, data: { verdict } });
  expect(res.status(), `the ${verdict} decision of finding ${n}`).toBe(200);
}

/** The finding of column B3 of `MEASURED` confirmed, and the chajja called a false alarm, as a day of work leaves them. */
async function seedDecided(page: Page, lang: Lang): Promise<{ run: CheckRun; session: string; n: number }> {
  await chooseLang(page, lang);
  const seeded = await seedPhotoCheck(page, MEASURED);
  const n = numberOf(seeded.run, B3);
  await decide(page, seeded.session, seeded.run, n, 'confirmed');
  await decide(page, seeded.session, seeded.run, numberOf(seeded.run, CHAJJA), 'dismissed');
  return { ...seeded, n };
}

/** From the finding, through "Draft the issue", to the issue page with the draft shown (the way a person goes, so that going back leads to the finding). */
async function openIssue(page: Page, lang: Lang): Promise<{ run: CheckRun; session: string; n: number }> {
  const seeded = await seedDecided(page, lang);
  await openCheck(page, seeded.run.id, `?n=${seeded.n}`);
  await act(titleBlock(page), FIND.draftIssue, lang).click();
  await expect(page).toHaveURL(new RegExp(`/checks/${seeded.run.id}\\?n=${seeded.n}&issue=1$`));
  await expect(page.locator(SEL.messageText), 'the draft is shown').toBeVisible();
  return seeded;
}

/** The list of checks, with one check that has answers and a newer one made with no model. */
async function openChecks(page: Page, lang: Lang): Promise<void> {
  await chooseLang(page, lang);
  await seedPhotoCheck(page, MEASURED);
  await runSiteCheck(page, lang);
  await page.goto('/checks');
  await expect(page.locator(FLOW.checkRow).first()).toBeVisible();
}

/** The check made on the virtual site is answered with the fixture, and the page ends on its result. */
async function openSiteResult(page: Page, lang: Lang): Promise<void> {
  await begin(page, lang);
  await answerNextCheck(page, MEASURED);
  await page.goto('/site');
  await siteShown(page, lang);
  await act(page, W.check, lang).click();
  await expect(page).toHaveURL(CHECK_URL, { timeout: 45_000 });
  await resultShown(page);
}

/** A page that holds one kit state message, with the states' loading word gone. */
async function stateShown(page: Page): Promise<void> {
  await expect(page.locator(SEL.state)).toHaveCount(1);
  await expect(page.locator(SCREEN.busy)).toHaveCount(0);
}

/** The upload screen, reached the way a person reaches it: the key "Check a photo" in the title block of the camera's first page. */
async function openUpload(page: Page, lang: Lang): Promise<void> {
  await chooseLang(page, lang);
  await page.goto(SITE_LINK);
  await act(titleBlock(page), P.uploadHead, lang).click();
  await expect(page).toHaveURL(new RegExp(`/a/${DEMO.project}/${P1}\\?(.*&)?photo=1`));
  await expect(page.locator(PHOTO.fileInput)).toHaveCount(1);
  await expect(act(titleBlock(page), P.checkThis, lang)).toBeVisible();
}

/** A unit check of the sample job made from a checked-in still, opened on its own address (one markup at every width). */
async function openUnit(page: Page, lang: Lang, what: UnitSeed, query = ''): Promise<void> {
  await chooseLang(page, lang);
  const { check } = await seedUnitCheck(page, what);
  await page.goto(`/unit/${check.id}${query}`);
}

/** The unit answer is on the screen: the sheet's top carries the outcome. */
async function unitAnswerShown(page: Page): Promise<void> {
  await expect(page.locator(UNIT.answerTop)).toBeVisible();
}

/** The model viewer with column C2 picked through the address. */
async function openModel(page: Page, lang: Lang): Promise<void> {
  await chooseLang(page, lang);
  await page.goto(`/model/${DEMO.project}?el=${GROUND_C2}`);
  await expect(page.locator(SEL.main)).toBeVisible();
  await expect(page.locator(MODEL.canvas)).toHaveCount(1);
  await expect(page.locator(MODEL.view)).toBeVisible();
}

/**
 * The drawing reader with a model said to be connected and a reading served, and a file chosen; returns once the reader has read
 * it: the first bay figure holds what was read.
 */
async function openReader(page: Page, lang: Lang, reply: ReadReply): Promise<void> {
  await chooseLang(page, lang);
  // The page offers the reading only while the server says a model is connected; the test server has none, so the reply of the
  // server's own health route is changed in its mode alone, and the reading is served by the test.
  await page.route('**/api/health', async (route) => {
    const res = await route.fetch();
    const health = (await res.json()) as Record<string, unknown>;
    await route.fulfill({ status: res.status(), json: { ...health, mode: 'live' } });
  });
  await page.route('**/api/drawings/read', (route) => route.fulfill({ status: 200, json: reply }));
  await page.goto('/new');
  await expect(act(page, PJ.readDrawing, lang)).toBeEnabled();
  await page.locator(PROJECT.fileInput).setInputFiles(SHEET_FILE);
  await expect(page.locator(figureOf('baysX', 0))).not.toHaveValue('');
}

/**
 * The drawing of a frame filled in as the project test fills it: the name, two bays along one string and three along the other,
 * one value in each figure, the bars as four figures, the two grades pressed. Every value is a person's, none is a default; the
 * storey count is the one the section draws.
 */
async function fillDrawing(page: Page): Promise<void> {
  await page.locator(PROJECT.nameInput).fill('Shanti Residency Block A');
  // the first plus is the numbered string's, the second the lettered string's
  const plus = page.locator(PROJECT.addBay);
  await plus.nth(0).click();
  await plus.nth(0).click();
  await plus.nth(1).click();
  const bays: readonly (readonly [string, number, string])[] = [
    ['baysX', 0, '3000'],
    ['baysX', 1, '3600'],
    ['baysX', 2, '3000'],
    ['baysZ', 0, '4200'],
    ['baysZ', 1, '3600'],
  ];
  for (const [key, index, value] of bays) await page.locator(figureOf(key, index)).fill(value);
  const single: readonly (readonly [string, string])[] = [
    ['slab', '150'],
    ['storeyHeight', '3000'],
    ['plinth', '450'],
    ['columnX', '300'],
    ['columnZ', '450'],
    ['beamWidth', '230'],
    ['beamDepth', '450'],
  ];
  for (const [key, value] of single) await page.locator(figureOf(key)).fill(value);
  const bars = ['4', '16', '4', '12'];
  for (const [index, value] of bars.entries()) await page.locator(figureOf('columnBars', index)).fill(value);
  await page.locator(gradeOf('concreteGrade')).getByRole('radio', { name: 'M25', exact: true }).click();
  await page.locator(gradeOf('steelGrade')).getByRole('radio', { name: 'Fe 500', exact: true }).click();
}

/** An entry. One markup serves every width, so there is no frame; `wideToo: false` marks a state that exists on a phone only. */
function screen(name: string, refs: readonly string[], open: Screen['open'], opts: Pick<Screen, 'needs' | 'wideToo'> = {}): Screen {
  return { name, refs, open, ...opts };
}

export const SCREENS: readonly Screen[] = [
  // The first landing, the start, the settings and the states
  // No stored language: the block that asks stands over the page the person came to, and no helper chooses a language here.
  screen('language', ['s0'], async (page) => {
    await page.goto(`/units/${PLANT.project}/${PLANT.sheet}`);
    await expect(page.locator(SEL.langBlock)).toBeVisible();
  }),
  screen('start', ['s1'], async (page, lang) => {
    await chooseLang(page, lang);
    await page.goto('/');
    await expect(page.locator(SEL.main)).toBeVisible();
    await expect(page.locator(START.hero)).toBeVisible();
  }),
  screen('start-returning', ['s1-returning'], async (page, lang) => {
    await begin(page, lang);
    // one job held on this phone, stored as the product stores a job
    await page.addInitScript(([key, job]) => localStorage.setItem(key as string, JSON.stringify([job])), [STORAGE.jobs, HELD_JOB] as const);
    await page.goto('/');
    await expect(page.locator(START.job).first()).toBeVisible();
  }),
  screen('settings', ['settings'], async (page, lang) => {
    await begin(page, lang);
    await page.goto('/privacy');
    await expect(page.locator(START.settingsRows).first()).toBeVisible();
  }),
  screen('settings-erase', ['settings'], async (page, lang) => {
    await chooseLang(page, lang);
    await seedPhotoCheck(page, MEASURED);
    await page.goto('/privacy');
    await act(page, ST.erase, lang).click();
    await expect(act(titleBlock(page), ST.eraseNow, lang)).toBeVisible();
  }),
  screen('measured', [], async (page, lang) => {
    await begin(page, lang);
    await page.goto('/privacy?view=measured');
    await expect(page.locator(START.notesTitle).first()).toBeVisible();
  }),
  // with no check the list is the empty ruled table (its ghost rows) and one key, not a state message
  screen('state-none', ['checks'], async (page, lang) => {
    await begin(page, lang);
    await page.goto('/checks');
    await expect(page.locator(START.ghostRow).first()).toBeVisible();
    await expect(page.locator(FLOW.checkRow)).toHaveCount(0);
  }),
  screen('state-offline', [], async (page, lang) => {
    await begin(page, lang);
    // only this one request fails: the page itself loads
    await page.route('**/api/checks', (route) => route.abort('internetdisconnected'));
    await page.goto('/checks');
    await expect(page.locator(SEL.stateWhat)).toHaveText(said(ST.offlineWhat, lang));
    await stateShown(page);
  }),
  screen('state-server', [], async (page, lang) => {
    await begin(page, lang);
    // a 503 with no body of the server's own, as a proxy sends it
    await page.route('**/api/checks', (route) => route.fulfill({ status: 503, contentType: 'text/html', body: '<h1>Service Unavailable</h1>' }));
    await page.goto('/checks');
    await expect(page.locator(SEL.stateWhat)).toHaveText(said(ST.serverWhat, lang));
    await stateShown(page);
  }),
  screen('state-not-found', [], async (page, lang) => {
    await chooseLang(page, lang);
    await page.goto('/nowhere');
    await expect(page.locator(SEL.stateWhat)).toHaveText(said(ST.notFound, lang));
    await stateShown(page);
  }),

  // The virtual site, the wait and the result of a check
  screen('site', ['s2'], async (page, lang) => {
    await begin(page, lang);
    await page.goto('/site');
    await siteShown(page, lang);
  }),
  screen('wait', ['s2-wait'], async (page, lang) => {
    await begin(page, lang);
    // the answer is held, so the wait stays on the screen; a request that comes back late is let through and its failure is not the test's
    await page.route('**/api/checks', async (route) => {
      if (route.request().method() !== 'POST') {
        await route.continue();
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 60_000));
      await route.continue().catch(() => undefined);
    });
    await page.goto('/site');
    await siteShown(page, lang);
    await act(page, W.check, lang).click();
    await expect(page.locator(SCREEN.waitStatus)).toBeVisible();
  }),
  screen('result-no-model', [], async (page, lang) => {
    await begin(page, lang);
    await runSiteCheck(page, lang);
    await expect(page.locator(SEL.state)).toBeVisible();
  }),
  screen('result-site', ['s3'], openSiteResult),
  screen('result', ['s3'], async (page, lang) => {
    await openSeeded(page, lang, MEASURED);
    await resultShown(page);
  }),
  screen('result-hard', ['s3'], async (page, lang) => {
    await openSeeded(page, lang, HARD);
    await resultShown(page);
  }),
  screen('result-none', [], async (page, lang) => {
    await openSeeded(page, lang, ALL_PASS);
    await resultShown(page);
    await expect(page.locator(SEL.count)).toBeVisible();
  }),

  // One finding and the Details sheets
  screen('finding', ['s4'], async (page, lang) => {
    await openFinding(page, lang, MEASURED, B3);
    await findingShown(page);
  }),
  screen('finding-cannot', ['s4-cannot'], async (page, lang) => {
    await openFinding(page, lang, HARD, STARTER_A1);
    await findingShown(page);
  }),
  screen('finding-decided', ['s4-confirmed'], async (page, lang) => {
    await chooseLang(page, lang);
    const seeded = await seedPhotoCheck(page, MEASURED);
    const n = numberOf(seeded.run, B3);
    await decide(page, seeded.session, seeded.run, n, 'confirmed');
    await openCheck(page, seeded.run.id, `?n=${n}`);
    await findingShown(page);
    await expect(page.locator(SEL.stamp).first()).toBeVisible();
  }),
  screen('finding-pass', [], async (page, lang) => {
    await openFinding(page, lang, MEASURED, GROUND_C2);
    await findingShown(page);
  }),
  // a finding's Details (`?n=<n>&view=record`) and a check's Details (`?view=record`)
  screen('details-finding', [], async (page, lang) => {
    await chooseLang(page, lang);
    const seeded = await seedPhotoCheck(page, MEASURED);
    await openCheck(page, seeded.run.id, `?n=${numberOf(seeded.run, REVIEW_ORDER[0])}&view=record`);
    await expect(page.locator(SEL.detailsPage)).toBeVisible();
  }),
  screen('details-check', [], async (page, lang) => {
    await openSeeded(page, lang, MEASURED, '?view=record');
    await expect(page.locator(SEL.detailsPage)).toBeVisible();
  }),

  // Sending
  screen('issue', [], async (page, lang) => {
    await openIssue(page, lang);
  }),
  screen('issue-hindi', [], async (page, lang) => {
    await openIssue(page, lang);
    await page.getByRole('combobox', { name: said(SEND.crewLanguage, lang) }).selectOption('hi');
    await expect(page.locator(SEL.messageText)).toHaveAttribute('lang', 'hi');
  }),
  screen('sent', [], async (page, lang) => {
    const { run, n } = await openIssue(page, lang);
    // the link is let through to the browser and refused there: nothing is opened, and no other site is visited
    await page.context().route('https://wa.me/**', (route) => route.abort());
    const [tab] = await Promise.all([page.context().waitForEvent('page'), act(titleBlock(page), SEND.send, lang).click()]);
    await tab.close();
    await expect(page).toHaveURL(new RegExp(`/checks/${run.id}\\?n=${n}&sent=1$`));
    await expect(page.locator(SENDING.sentRows).first()).toBeVisible();
  }),
  screen('report', [], async (page, lang) => {
    await seedDecided(page, lang);
    await page.goto(`/checks?report=${DEMO.project}`);
    await expect(page.locator(SEL.messageText)).toBeVisible();
  }),
  screen('checks', ['checks'], openChecks),

  // The camera
  screen('live-start', [], async (page, lang) => {
    await chooseLang(page, lang);
    await page.goto(SITE_LINK);
    await expect(act(titleBlock(page), L.startCamera, lang)).toBeVisible();
  }),
  screen(
    'live-locked',
    [],
    async (page, lang) => {
      await chooseLang(page, lang);
      // the camera sees the virtual site from P1; a calibrated phone has its focal length stored
      await storeFocal(page, FOCAL);
      await page.goto(SITE_LINK);
      await act(titleBlock(page), L.startCamera, lang).click();
      await expect(page.locator(LIVE.camLocked)).toBeVisible({ timeout: 20_000 });
    },
    { needs: 'camera' },
  ),
  screen('upload', [], openUpload),
  screen('refused', [], async (page, lang) => {
    await openUpload(page, lang);
    await page.locator(PHOTO.fileInput).setInputFiles(NO_SHEET);
    await act(titleBlock(page), P.checkThis, lang).click();
    await expect(page.locator(SCREEN.alert)).toBeVisible();
  }),

  // The model, the planned units and the unit checks
  screen('model', ['s5-picked'], openModel),
  screen('unit-start', ['s6'], async (page, lang) => {
    await chooseLang(page, lang);
    await page.goto(`/units/${PLANT.project}/${PLANT.sheet}`);
    await expect(page.locator(UNIT.unitStart)).toBeVisible();
  }),
  screen('unit-right', ['s7-right'], async (page, lang) => {
    await openUnit(page, lang, 'right');
    await unitAnswerShown(page);
  }),
  screen('unit-elsewhere', ['s7-elsewhere'], async (page, lang) => {
    await openUnit(page, lang, 'elsewhere');
    await unitAnswerShown(page);
  }),
  screen('unit-no-order', ['s7-noorder'], async (page, lang) => {
    await openUnit(page, lang, 'no_order');
    await unitAnswerShown(page);
  }),
  screen('unit-cannot-read', ['s7-noplate'], async (page, lang) => {
    await openUnit(page, lang, 'cannot_read');
    await unitAnswerShown(page);
  }),
  screen('place-no-sheet', ['s7-cannot'], async (page, lang) => {
    await openUnit(page, lang, 'no_sheet');
    await unitAnswerShown(page);
  }),
  // a unit check's Details sheet
  screen('unit-details', [], async (page, lang) => {
    await openUnit(page, lang, 'elsewhere', '?show=record');
    await expect(page.getByRole('heading', { name: said(W.details, lang), level: 1 }).first()).toBeVisible();
  }),

  // The new project, the QR sheets, the records
  screen('new-project', ['s8'], async (page, lang) => {
    await chooseLang(page, lang);
    await page.goto('/new');
    await expect(page.locator(SEL.main)).toBeVisible();
    await expect(page.locator(PROJECT.figure).first()).toBeVisible();
  }),
  screen('new-project-read', ['s8-read'], (page, lang) => openReader(page, lang, MIXED)),
  screen('new-project-clean', [], (page, lang) => openReader(page, lang, CLEAN)),
  // step two: the drawing filled in, then the key that places the sheets
  screen('new-project-sheets', ['s8-qr'], async (page, lang) => {
    await chooseLang(page, lang);
    await page.goto('/new');
    await fillDrawing(page);
    await act(titleBlock(page), PJ.placeSheets, lang).click();
    await expect(page).toHaveURL(/\/new\?step=sheets$/);
    await expect(page.locator(PROJECT.columnButton).first()).toBeVisible();
  }),
  screen('sheets', ['sheets'], async (page, lang) => {
    await chooseLang(page, lang);
    await page.goto(`/sheets/${DEMO.project}`);
    await expect(page.locator(PROJECT.sheetOne).first()).toBeVisible();
  }),
  screen('records', ['records'], async (page, lang) => {
    await chooseLang(page, lang);
    await page.goto(`/records/${PLANT.project}`);
    await expect(page.locator(UNIT.schedule)).toBeVisible();
  }),
  screen('scoreboard', [], async (page, lang) => {
    await chooseLang(page, lang);
    await page.goto('/scoreboard');
    await expect(page.locator(UNIT.boardTable)).toBeVisible();
  }),
  screen('repair', [], async (page, lang) => {
    await chooseLang(page, lang);
    await page.goto('/scoreboard?show=repair');
    await expect(page.locator(SCREEN.repairLead)).toBeVisible();
  }),
];

/** Working screens of the redesign the product does not build, with the reason. None this round: every mock has its screen. */
export const NOT_BUILT: Record<string, string> = {};

/** Working screens the product builds that a test cannot bring about, with the reason. Every one is a gap in the browser tests. */
export const NOT_REACHED: Record<string, string> = {
  's0-chosen': 'a moment between two frames: the chosen language cell inks and the block lifts, and the page is on the next frame before a test can stop on it',
  's5': 'the first frames of the cue, before the part is sighted; the cue is a motion of the first second and the model page ends on the sighted frame (s5-picked)',
  's5-beam': 'the cue\'s beam needs a pick on the canvas, and a test cannot aim a pick at a part of a drawn scene by a stated position',
  's6-cam-search': 'a state of a live camera: a still picture played as the camera shows the code from the first frame and never searches',
  's6-cam-found': 'a state of a live camera; `live-locked` covers the found state in the live project',
  's6-cam-held': 'a state of a live camera: a still picture played as the camera never loses the code, so it never holds one',
  's6-cam-lost': 'a state of a live camera: a still picture played as the camera never loses the code',
  's6-cam-first': 'a state of a live camera: the first station of a measure needs the code seen from two stations, which a still camera never gives',
  's6-camera': 'a state of a live camera: the camera view of a floor sheet needs footage of the floor sheet; the live project plays footage of the housing sheet only',
  's6-cam-done': 'a state of a live camera: the finished measure needs the code seen from both stations, which a still camera never gives',
};
