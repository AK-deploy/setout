import path from 'node:path';
import { expect, type Page } from '@playwright/test';
import type { CheckRun } from '../shared/api';
import { DEMO, PLANT, STORAGE } from './env';
import { HARD } from './fixtures/hard';
import { ALL_PASS, MEASURED, REVIEW_ORDER } from './fixtures/measured';
import { CLEAN, MIXED, type ReadReply } from './fixtures/reading';
import { act, CHECK_URL, chooseLang, foot, openCheck, runSiteCheck, useSession, type Lang } from './helpers';
import { S as FLOW, W as F } from './pins/flow';
import { W as FIND } from './pins/finding';
import { S as LIVE, W as L } from './pins/live';
import { S as MODEL } from './pins/model';
import { S as PHOTO, W as P } from './pins/photo';
import { rowOf, S as PROJECT, W as PJ } from './pins/project';
import { S as SCREEN } from './pins/screens';
import { S as SENDING, W as SEND } from './pins/sending';
import { S as START, W as ST } from './pins/start';
import { S as UNIT } from './pins/unit';
import { answerNextCheck, numberOf, seedPhotoCheck, seedUnitCheck, type AnswerSet, type UnitSeed } from './seed';
import { SEL } from './selectors';
import { said, W } from './words';

/**
 * Every screen and state a browser test can reach, each tied to its reference page in `W/final/ui/screens.json`, and the reference
 * pages that are not on the list with the reason. Three lists, and every page of `screens.json` is in exactly one of them (or is
 * one of the two printed pages, `PRINTED`): `npx tsx e2e/static-check.ts --screens <screens.json>` holds the lists to that.
 *
 * `open(page, lang)` brings a fresh page to the state and returns when the state is on the screen. It chooses the language and the
 * session itself. It does not set the size of the window: the caller sets the entry's frame first (360 x 800 for `phone`,
 * 1280 x 720 for `wide`), because some states (a unit check, the model) are the same address on both frames.
 * Every answer a check holds comes from `e2e/fixtures` (model name `e2e-fixture`), a reading served to the drawing reader is
 * `MIXED` or `CLEAN`, and a screen with no model is the real server with none connected; nothing is made up for a screen.
 */
export interface Screen {
  /** The name of the entry; unique. It names the test and, with the language, the proof screenshot. */
  name: string;
  /** File names of `screens.json` without `.html`: the reference pages this state is held against. Empty when there is none. */
  refs: readonly string[];
  frame: 'phone' | 'wide';
  /** A wide screen the design draws in one frame, with no scrolling: it must fit 1280 x 720. */
  fits?: boolean;
  /** The state needs a camera, so only the `live` project can open it. */
  needs?: 'camera';
  open(page: Page, lang: Lang): Promise<void>;
}

/** The two printed pages of `screens.json`. They are not screens: BT-23 writes them as PDFs (`proof.e2e.ts`), so the static check counts them as covered. */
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

/** The language chosen and a session of its own, so a list starts empty. */
async function begin(page: Page, lang: Lang): Promise<string> {
  await chooseLang(page, lang);
  return useSession(page);
}

/** The result of a check is on the screen, on a phone or on a laptop. */
async function resultShown(page: Page): Promise<void> {
  await expect(page.locator(SEL.resultPage).or(page.locator(SEL.wideResult)).first()).toBeVisible();
}

/** A check made from a sample photograph with the answers of `set`, opened at `query`. The session is the page's. */
async function openSeeded(page: Page, lang: Lang, set: AnswerSet, query = ''): Promise<{ run: CheckRun; session: string }> {
  await chooseLang(page, lang);
  const seeded = await seedPhotoCheck(page, set);
  await openCheck(page, seeded.run.id, query);
  return seeded;
}

/** One finding of a seeded check, opened on a phone. */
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
  await act(foot(page), FIND.draftIssue, lang).click();
  await expect(page).toHaveURL(new RegExp(`/checks/${seeded.run.id}\\?n=${seeded.n}&issue=1$`));
  await expect(page.locator(SEL.messageText), 'the draft is shown').toBeVisible();
  return seeded;
}

/** The list of checks, on a phone or on a laptop, with one check that has answers and a newer one made with no model. */
async function openChecks(page: Page, lang: Lang): Promise<void> {
  await chooseLang(page, lang);
  await seedPhotoCheck(page, MEASURED);
  await runSiteCheck(page, lang);
  await page.goto('/checks');
  // a row of the phone's list, or on a laptop the picked row of the table (the table's rows have no class of their own)
  await expect(page.locator(SEL.checkRow).or(page.locator(SEL.wideListPicked)).first()).toBeVisible();
}

/** The check made on the virtual site is answered with the fixture, and the page ends on its result. */
async function openSiteResult(page: Page, lang: Lang): Promise<void> {
  await begin(page, lang);
  await answerNextCheck(page, MEASURED);
  await page.goto('/site');
  await expect(page.getByRole('application', { name: said(F.siteAria, lang) })).toBeVisible();
  await act(page, W.check, lang).click();
  await expect(page).toHaveURL(CHECK_URL, { timeout: 45_000 });
  await resultShown(page);
}

/** A page that holds one kit state message, with the states' loading word gone. */
async function stateShown(page: Page): Promise<void> {
  await expect(page.locator(SEL.state)).toHaveCount(1);
  await expect(page.locator(SCREEN.busy)).toHaveCount(0);
}

/** The upload screen, reached the way a person reaches it: "Check a photo instead". */
async function openUpload(page: Page, lang: Lang): Promise<void> {
  await chooseLang(page, lang);
  await page.goto(SITE_LINK);
  await act(foot(page), L.photoInstead, lang).click();
  await expect(page).toHaveURL(new RegExp(`/a/${DEMO.project}/${P1}\\?(.*&)?photo=1`));
  await expect(page.locator(SEL.answer)).toHaveText(said(P.uploadHead, lang));
}

/** A unit check of the sample job made from a checked-in still, opened on its own address; `frame` decides which of its screens is drawn. */
async function openUnit(page: Page, lang: Lang, what: UnitSeed): Promise<void> {
  await chooseLang(page, lang);
  const { check } = await seedUnitCheck(page, what);
  await page.goto(`/unit/${check.id}`);
  // a phone page marks its root with the answer; the room view of a laptop marks its heading
  await expect(page.locator(UNIT.unitPage).or(page.locator(SEL.answer)).first()).toBeVisible();
}

/** The model viewer with column C2 picked through the address. */
async function openModel(page: Page, lang: Lang): Promise<void> {
  await chooseLang(page, lang);
  await page.goto(`/model/${DEMO.project}?el=${GROUND_C2}`);
  await expect(page.locator(SEL.main)).toBeVisible();
  await expect(page.locator(MODEL.canvas)).toHaveCount(1);
  await expect(page.locator(MODEL.elName)).toBeVisible();
}

/** The drawing reader with a model said to be connected and a reading served, and a file chosen; returns once the reader has read it. */
async function openReader(page: Page, lang: Lang, reply: ReadReply): Promise<void> {
  await chooseLang(page, lang);
  // The page offers the upload only while the server says a model is connected; the test server has none, so the reply of the
  // server's own health route is changed in its mode alone, and the reading is served by the test.
  await page.route('**/api/health', async (route) => {
    const res = await route.fetch();
    const health = (await res.json()) as Record<string, unknown>;
    await route.fulfill({ status: res.status(), json: { ...health, mode: 'live' } });
  });
  await page.route('**/api/drawings/read', (route) => route.fulfill({ status: 200, json: reply }));
  await page.goto('/new');
  await expect(page.getByText(said(PJ.upload, lang), { exact: true })).toBeVisible();
  await page.locator(PROJECT.fileInput).setInputFiles(SHEET_FILE);
  await expect(page.locator(PROJECT.head)).toBeVisible();
  await expect(page.getByRole('img', { name: said(PJ.sheetAlt, lang) })).toBeVisible();
}

/** The values of a three-storey frame typed in, as the project test types them (every value is a person's, none is a default). */
const TYPED: readonly (readonly [string, string])[] = [
  [PROJECT.inBaysX, '3000, 3600, 3000'],
  [PROJECT.inBaysZ, '4200, 3600'],
  [PROJECT.inStoreys, '3'],
  [PROJECT.inStoreyHeight, '3000'],
  [PROJECT.inPlinth, '450'],
  [PROJECT.inColumnX, '300'],
  [PROJECT.inColumnZ, '450'],
  [PROJECT.inBeamWidth, '230'],
  [PROJECT.inBeamDepth, '450'],
  [PROJECT.inSlab, '150'],
  [PROJECT.inConcreteGrade, 'M25'],
  [PROJECT.inSteelGrade, 'Fe 500'],
  [PROJECT.inColumnBars, '4 bars of 16 mm'],
];

const phone = (name: string, refs: readonly string[], open: Screen['open'], extra: Pick<Screen, 'needs'> = {}): Screen => ({ name, refs, frame: 'phone', open, ...extra });
const wide = (name: string, refs: readonly string[], open: Screen['open'], fits = false): Screen => ({ name, refs, frame: 'wide', ...(fits ? { fits: true } : {}), open });

export const SCREENS: readonly Screen[] = [
  // The start, the settings and the states
  phone('start', ['start-phone'], async (page, lang) => {
    await chooseLang(page, lang);
    await page.goto('/');
    await expect(page.locator(SEL.main)).toBeVisible();
    await expect(page.locator(SEL.footStack)).toBeVisible();
  }),
  phone('settings', ['settings-phone'], async (page, lang) => {
    await begin(page, lang);
    await page.goto('/privacy');
    await expect(page.locator(START.keptLines).first()).toBeVisible();
  }),
  phone('settings-confirm', ['settings-phone'], async (page, lang) => {
    await chooseLang(page, lang);
    await seedPhotoCheck(page, MEASURED);
    await page.goto('/privacy');
    await act(page, ST.eraseOpen, lang).click();
    await expect(page.locator(SEL.footAsk)).toBeVisible();
  }),
  phone('state-none', ['states-phone'], async (page, lang) => {
    await begin(page, lang);
    await page.goto('/checks');
    await expect(page.locator(SEL.stateWhat)).toHaveText(said(ST.noChecks, lang));
    await stateShown(page);
  }),
  phone('state-offline', ['states-phone'], async (page, lang) => {
    await begin(page, lang);
    // only this one request fails: the page itself loads
    await page.route('**/api/checks', (route) => route.abort('internetdisconnected'));
    await page.goto('/checks');
    await expect(page.locator(SEL.stateWhat)).toHaveText(said(ST.offlineWhat, lang));
    await stateShown(page);
  }),
  phone('state-server', ['states-phone'], async (page, lang) => {
    await begin(page, lang);
    // a 503 with no body of the server's own, as a proxy sends it
    await page.route('**/api/checks', (route) => route.fulfill({ status: 503, contentType: 'text/html', body: '<h1>Service Unavailable</h1>' }));
    await page.goto('/checks');
    await expect(page.locator(SEL.stateWhat)).toHaveText(said(ST.serverWhat, lang));
    await stateShown(page);
  }),
  phone('state-not-found', ['states-phone'], async (page, lang) => {
    await chooseLang(page, lang);
    await page.goto('/nowhere');
    await expect(page.locator(SEL.stateWhat)).toHaveText(said(ST.notFound, lang));
    await stateShown(page);
  }),

  // The virtual site, the wait and the result of a check
  phone('site', [], async (page, lang) => {
    await begin(page, lang);
    await page.goto('/site');
    await expect(page.getByRole('application', { name: said(F.siteAria, lang) })).toBeVisible();
  }),
  phone('wait', ['wait-phone'], async (page, lang) => {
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
    await expect(page.getByRole('application', { name: said(F.siteAria, lang) })).toBeVisible();
    await act(page, W.check, lang).click();
    await expect(page.locator(FLOW.waitLine)).toBeVisible();
  }),
  phone('result-no-model', ['result-standin-phone'], async (page, lang) => {
    await begin(page, lang);
    await runSiteCheck(page, lang);
    await expect(page.locator(SEL.resultNoModel)).toBeVisible();
  }),
  phone('result-site', ['result-site-phone'], openSiteResult),
  phone('result', ['result-phone', 'result-repaired-phone'], async (page, lang) => {
    await openSeeded(page, lang, MEASURED);
    await resultShown(page);
  }),
  phone('result-hard', ['result-hard-phone'], async (page, lang) => {
    await openSeeded(page, lang, HARD);
    await resultShown(page);
  }),
  phone('result-none', ['result-none-phone'], async (page, lang) => {
    await openSeeded(page, lang, ALL_PASS);
    await expect(page.locator(SEL.resultNone)).toBeVisible();
  }),

  // One finding
  phone('finding', ['finding-phone', 'finding-repaired-phone'], async (page, lang) => {
    await openFinding(page, lang, MEASURED, B3);
    await expect(page.locator(SEL.findingTop)).toBeVisible();
  }),
  phone('finding-cannot', ['finding-cannot-phone'], async (page, lang) => {
    await openFinding(page, lang, HARD, STARTER_A1);
    await expect(page.locator(SEL.findingTop)).toBeVisible();
  }),
  phone('finding-decided', ['finding-decided-phone'], async (page, lang) => {
    await chooseLang(page, lang);
    const seeded = await seedPhotoCheck(page, MEASURED);
    const n = numberOf(seeded.run, B3);
    await decide(page, seeded.session, seeded.run, n, 'confirmed');
    await openCheck(page, seeded.run.id, `?n=${n}`);
    await expect(page.locator(SEL.decided)).toBeVisible();
  }),
  phone('finding-pass', ['finding-pass-phone', 'pass-repaired-phone'], async (page, lang) => {
    await openFinding(page, lang, MEASURED, GROUND_C2);
    await expect(page.locator(SEL.findingTop)).toBeVisible();
  }),

  // Sending
  phone('issue', ['issue-phone'], async (page, lang) => {
    await openIssue(page, lang);
  }),
  phone('issue-hindi', ['issue-hindi-phone'], async (page, lang) => {
    await openIssue(page, lang);
    await page.getByRole('combobox', { name: said(SEND.crewLanguage, lang) }).selectOption('hi');
    await expect(page.locator(SEL.messageText)).toHaveAttribute('lang', 'hi');
  }),
  phone('sent', ['sent-phone'], async (page, lang) => {
    const { run, n } = await openIssue(page, lang);
    // the link is let through to the browser and refused there: nothing is opened, and no other site is visited
    await page.context().route('https://wa.me/**', (route) => route.abort());
    const [tab] = await Promise.all([page.context().waitForEvent('page'), act(foot(page), SEND.sendWhatsApp, lang).click()]);
    await tab.close();
    await expect(page).toHaveURL(new RegExp(`/checks/${run.id}\\?n=${n}&sent=1$`));
    await expect(page.locator(SENDING.sentLines).first()).toBeVisible();
  }),
  phone('report', ['report-phone'], async (page, lang) => {
    await seedDecided(page, lang);
    await page.goto(`/checks?report=${DEMO.project}`);
    await expect(page.locator(SEL.messageText)).toBeVisible();
  }),
  phone('checks', ['checks-phone'], openChecks),

  // The camera
  phone('live-start', ['live-start-phone'], async (page, lang) => {
    await chooseLang(page, lang);
    await page.goto(SITE_LINK);
    await expect(act(foot(page), L.startCamera, lang)).toBeVisible();
  }),
  phone(
    'live-locked',
    ['live-locked-phone'],
    async (page, lang) => {
      await chooseLang(page, lang);
      // the camera sees the virtual site from P1; a calibrated phone has its focal length stored
      await page.addInitScript(([key, focal]) => localStorage.setItem(key as string, JSON.stringify(focal)), [STORAGE.focal, FOCAL] as const);
      await page.goto(SITE_LINK);
      await act(page, L.startCamera, lang).click();
      await expect(page.locator(LIVE.locked)).toBeVisible({ timeout: 20_000 });
    },
    { needs: 'camera' },
  ),
  phone('upload', ['upload-phone'], openUpload),
  phone('refused', ['refused-phone'], async (page, lang) => {
    await openUpload(page, lang);
    await page.locator(PHOTO.fileInput).setInputFiles(NO_SHEET);
    await act(foot(page), P.checkThis, lang).click();
    await expect(page.locator(PHOTO.problem)).toBeVisible();
  }),

  // The model, the planned units and the unit checks
  phone('model', ['model-phone'], openModel),
  phone('unit-start', [], async (page, lang) => {
    await chooseLang(page, lang);
    await page.goto(`/units/${PLANT.project}/${PLANT.sheet}`);
    await expect(page.locator(SEL.answer)).toBeVisible();
  }),
  phone('unit-right', ['unit-right-phone'], (page, lang) => openUnit(page, lang, 'right')),
  phone('unit-elsewhere', ['unit-result-phone'], (page, lang) => openUnit(page, lang, 'elsewhere')),
  phone('unit-no-order', ['unit-noorder-phone'], (page, lang) => openUnit(page, lang, 'no_order')),
  phone('unit-cannot-read', ['unit-cannot-phone'], (page, lang) => openUnit(page, lang, 'cannot_read')),
  phone('place-no-sheet', ['place-nosheet-phone'], (page, lang) => openUnit(page, lang, 'no_sheet')),

  // The laptop
  wide('start-wide', ['start-wide'], async (page, lang) => {
    await chooseLang(page, lang);
    await page.goto('/');
    await expect(page.locator(SEL.wideAct)).toBeVisible();
  }),
  wide('result-wide', ['result-wide'], async (page, lang) => {
    await openSeeded(page, lang, MEASURED);
    await expect(page.locator(SEL.wideResult)).toBeVisible();
  }, true),
  wide('result-site-wide', ['result-site-wide'], openSiteResult, true),
  wide('record-wide', ['record-wide'], async (page, lang) => {
    await chooseLang(page, lang);
    const seeded = await seedPhotoCheck(page, MEASURED);
    await openCheck(page, seeded.run.id, `?n=${numberOf(seeded.run, REVIEW_ORDER[0])}&view=record`);
    await expect(page.locator(SEL.wideRecord)).toBeVisible();
  }, true),
  wide('checks-wide', ['checks-wide'], openChecks, true),
  wide('reader-start', ['reader-start-wide'], async (page, lang) => {
    await chooseLang(page, lang);
    await page.goto('/new');
    await expect(page.locator(SEL.main)).toBeVisible();
    await expect(page.locator(PROJECT.row).first()).toBeVisible();
  }),
  wide('reader', ['reader-wide'], (page, lang) => openReader(page, lang, MIXED)),
  wide('reader-clean', ['reader-clean-wide'], (page, lang) => openReader(page, lang, CLEAN)),
  wide('project', ['project-wide'], async (page, lang) => {
    await chooseLang(page, lang);
    await page.goto('/new');
    for (const [selector, value] of TYPED) await page.locator(selector).fill(value);
    await act(page, PJ.next, lang).click();
    await expect(page).toHaveURL(/\/new\?step=sheets$/);
    await expect(page.locator(PROJECT.planTitle)).toBeVisible();
  }),
  wide('sheets', ['sheets-wide'], async (page, lang) => {
    await chooseLang(page, lang);
    await page.goto(`/sheets/${DEMO.project}`);
    await expect(page.locator(PROJECT.sheetRow).first()).toBeVisible();
  }),
  wide('model-wide', ['model-wide'], openModel, true),
  wide('unit-room', ['unit-room-wide'], (page, lang) => openUnit(page, lang, 'elsewhere')),
  wide('records', ['records-wide'], async (page, lang) => {
    await chooseLang(page, lang);
    await page.goto(`/records/${PLANT.project}`);
    await expect(page.locator(SEL.answer)).toBeVisible();
  }),
  wide('scoreboard', ['scoreboard-wide'], async (page, lang) => {
    await chooseLang(page, lang);
    await page.goto('/scoreboard');
    await expect(page.locator(SEL.answer)).toBeVisible();
  }),
  wide('repair', ['repair-wide'], async (page, lang) => {
    await chooseLang(page, lang);
    await page.goto('/scoreboard?show=repair');
    await expect(page.locator(SCREEN.repairLead)).toBeVisible();
  }),
];

/** Reference pages the product does not build, with the reason. */
export const NOT_BUILT: Record<string, string> = {
  'proposal-wide': 'the finished code has no wide page of the delivery-issue proposal with the proposal as JSON; the wide frame of that check is the room view (unit-room-wide), and the JSON stands on the drop-off page only',
  'result-recorded-phone': 'needs the owner\'s yes: no real model check is recorded anywhere in the repository, and the answers of the browser tests are composed (model name e2e-fixture)',
  'twoshot-phone': 'the feature was not built: TWO_PHOTO_PLACE is false in shared/place/carry.ts',
  'whatsapp-phone': 'not a product screen: it shows the two messages as the crew reads them; their text is asserted in sending.e2e.ts',
};

/** Reference pages the product builds that a test cannot bring about on a server with no model and a still camera, with the reason. Every one is a gap in the browser tests. */
export const NOT_REACHED: Record<string, string> = {
  'live-search-phone': 'a still picture played as the camera shows the code from the first frame and never moves',
  'live-held-phone': 'a still picture played as the camera shows the code from the first frame and never moves',
  'live-lost-phone': 'a still picture played as the camera shows the code from the first frame and never moves',
  'unit-live-phone': 'needs camera footage of the floor sheet; the live project plays footage of the housing sheet only',
  'unit-pad-phone': 'needs a still of the table aimed at an empty pad; the two checked-in stills are aimed at CH-01 on pad P-1 and at no sheet',
  'place-between-phone': 'needs a still that stands across the line between two pads; no checked-in still does',
  'dropoff-phone': 'needs a unit other than the booked one (G-01) read by a model on pad P-1, which is booked for D-013; e2e/seed.ts has no such seeded unit check',
  'dropoff-withdrawn-phone': 'needs the drop-off proposal raised by a seeded unit check of G-01 on pad P-1 and then withdrawn by a later check of G-01 elsewhere; e2e/seed.ts has neither',
  'dropoff-wide': 'needs a unit other than the booked one (G-01) read by a model on pad P-1, which is booked for D-013; e2e/seed.ts has no such seeded unit check',
};
