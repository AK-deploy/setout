/**
 * What is sent from a phone (360 x 800, touch): the issue of one finding (`/checks/:id?n=<n>&issue=1`), the same issue in the
 * crew's language, what the page says once WhatsApp was opened (`?n=<n>&sent=1`) and the day report (`/checks?report=<project>`).
 * Written by reading the finished code (`web/src/ui/sending/`: `IssuePage.tsx`, `SentPage.tsx`, `ReportPage.tsx`, `Draft.tsx`,
 * `links.ts`, `sent.ts`; `shared/messages.ts`; `server/text.ts`; `shared/languages.ts`) and `W/final/words/messages.md`, and not run.
 *
 * The test server has no model, so every draft is the fixed template and the page says so. Every check is seeded with the answers
 * of `MEASURED`; column B3 is confirmed and the chajja is dismissed through the API, and the messages are expected line by line,
 * with every figure and name worked out from the record that was seeded. The WhatsApp link is never followed: its address is read,
 * its text decoded, and where the page has to be taken to the sent state the click is let through with the address refused.
 * Nothing here says that a message was sent: the product knows only that WhatsApp was opened, and a person says the rest.
 */
import { expect, test, type Page } from '@playwright/test';
import type { CheckRun } from '../shared/api';
import type { Finding } from '../shared/findings';
import { DEMO } from './env';
import { MEASURED, REVIEW_ORDER } from './fixtures/measured';
import { act, chooseLang, expectFootOrder, expectShell, foot, inFlow, openCheck, runSiteCheck, type Lang } from './helpers';
import { W as FIND } from './pins/finding';
import { CREW, EN_MONTHS, OLD_NAME, S, STOP, W } from './pins/sending';
import { numberOf, seedPhotoCheck, storedRun, tally } from './seed';
import { SEL } from './selectors';
import { like, OUTCOME, RETIRED, said, W as SHARED, type Pin } from './words';

test.use({ viewport: { width: 360, height: 800 }, hasTouch: true });

const LANGS: readonly Lang[] = ['en', 'hi'];
const langName = (lang: Lang): string => (lang === 'en' ? 'English' : 'Hindi');

/** The two elements the tests decide: column B3 is confirmed and the chajja is called a false alarm. */
const COLUMN = REVIEW_ORDER[3];
const CHAJJA = REVIEW_ORDER[4];

const CLOCK = '\\d{1,2}:\\d{2} (?:am|pm)';
const WA = 'https://wa.me/?text=';
const DEVANAGARI = /[ऀ-ॿ]/;
const DEVANAGARI_DIGIT = /[०-९]/;
/** The words that would say a message was sent, by the language of the page. */
const SAYS_SENT: Record<Lang, RegExp> = { en: /\bsent\b/i, hi: /भेजा|भेज दिया|भेज दी/ };

// What a seeded and decided check holds

interface Decided {
  /** The record as the server stores it after the two decisions. */
  run: CheckRun;
  session: string;
  col: Finding;
  chajja: Finding;
  /** A finding that passed. */
  pass: Finding;
}

function findingOf(run: CheckRun, elementId: string): Finding {
  const n = numberOf(run, elementId);
  const f = run.findings.find((x) => x.n === n);
  if (!f) throw new Error(`Check ${run.id} holds no finding numbered ${n} for ${elementId}.`);
  return f;
}

async function decide(page: Page, session: string, run: CheckRun, n: number, verdict: 'confirmed' | 'dismissed'): Promise<void> {
  const res = await page.request.post(`/api/checks/${run.id}/findings/${n}/decision`, { headers: { 'x-session': session }, data: { verdict } });
  expect(res.status(), `the ${verdict} decision of finding ${n}`).toBe(200);
}

/** A check made from the sample photograph with the answers of `MEASURED`, with column B3 confirmed and the chajja dismissed. */
async function seedDecided(page: Page, lang: Lang): Promise<Decided> {
  await chooseLang(page, lang);
  const { run: seeded, session } = await seedPhotoCheck(page, MEASURED);
  await decide(page, session, seeded, numberOf(seeded, COLUMN), 'confirmed');
  await decide(page, session, seeded, numberOf(seeded, CHAJJA), 'dismissed');
  const run = await storedRun(session, seeded.id);
  const pass = run.findings.find((f) => f.status === 'as_designed');
  if (!pass) throw new Error(`Check ${run.id} holds no pass.`);
  return { run, session, col: findingOf(run, COLUMN), chajja: findingOf(run, CHAJJA), pass };
}

// The messages, line by line, as messages.md lays them out

const escapeRe = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const exact = (line: string): RegExp => new RegExp(`^${escapeRe(line)}$`);
const plainName = (name: string): string => name.replace(/\s*·\s*/g, ' ');

/** "Column B3 · second floor" as the product splits it: what, then where. */
function splitLabel(label: string): { what: string; where: string } {
  const at = label.indexOf(' · ');
  return at < 0 ? { what: label, where: '' } : { what: label.slice(0, at), where: label.slice(at + 3) };
}

/** The grid reference of an element, the last word of its name ("Column B3" is B3): Latin in both languages. */
const gridOf = (f: Pick<Finding, 'label'>): string => splitLabel(f.label).what.split(/\s+/).at(-1) ?? '';

/** "IS 456:2000 (plain and reinforced concrete); IS 13920:2016 (ductile detailing)" as "IS 456:2000, IS 13920:2016". */
const standardsOf = (reference: string): string =>
  reference
    .split(';')
    .map((x) => x.replace(/\s*\(.*?\)\s*/g, '').trim())
    .filter((x) => x.length > 0)
    .join(', ');

const MARK = '\u0001';

/** The day of a moment as the page writes it: this machine's local day, "9 Dec 2026" or, in Hindi, the day, a month word and the year. */
function dateSource(iso: string, lang: Lang): string {
  const at = new Date(iso);
  return lang === 'en' ? `${at.getDate()} ${EN_MONTHS[at.getMonth()]} ${at.getFullYear()}` : `${at.getDate()}\\s\\S+\\s${at.getFullYear()}`;
}

/** The first line of a message: the pin with the product's name, the project's name without its middle dot, and the day. */
function headLine(pin: Pin, crew: Lang, project: string, iso: string): RegExp {
  const filled = said(pin, crew, { name: said(SHARED.name, crew), project: plainName(project), date: MARK });
  return new RegExp(`^${escapeRe(filled).replace(MARK, dateSource(iso, crew))}$`);
}

/** The state of a finding in the message: confirmed by a person, or not yet. */
const stateOf = (f: Pick<Finding, 'decision'>, crew: Lang): string => said(f.decision?.verdict === 'confirmed' ? W.confirmedState : W.notConfirmedState, crew);

/** Column B3: the issue as messages.md section 1 lays it out, in English or Hindi, with the draft the server's template writes. */
function issueLines(run: CheckRun, f: Finding, crew: Lang, assignee = ''): RegExp[] {
  const stop = STOP[crew];
  const title = `${said(FIND.kindColumn, crew)} ${gridOf(f)}, ${said(FIND.secondFloor, crew)}: ${said(OUTCOME[f.status], crew)}${stop}`;
  const lines = [
    headLine(W.siteCheck, crew, run.projectName, run.createdAt),
    exact(title),
    exact(said(W.seenMissing, crew)),
    // a column that is not there is high severity in the rule table
    exact(`${said(W.severityHigh, crew)}${stop} ${said(W.standard, crew)}${standardsOf(f.reference)}${stop}`),
    exact(stateOf(f, crew)),
    exact(`${said(W.todo, crew)}${said(W.actToday, crew)}`),
  ];
  if (assignee) lines.push(exact(`${said(W.assignLine, crew)}${assignee}`));
  lines.push(exact(`${said(SHARED.limitVisual, crew)} ${said(W.confirmOnSite, crew)}`), exact(said(W.checkId, crew, { id: run.id.slice(0, 8) })));
  return lines;
}

/**
 * The line of one finding in the day report: "Column B3, second floor: Not built. Confirmed by a person." In English the whole
 * line; in Hindi the kind word is the product's and not pinned here, so the line is held by its grid reference, its outcome and
 * its state.
 */
function findingLine(f: Finding, crew: Lang): RegExp {
  const { what, where } = splitLabel(f.label);
  const outcome = said(OUTCOME[f.status], crew);
  if (crew === 'en') return exact(`${what}, ${where}: ${outcome}${STOP.en} ${stateOf(f, crew)}`);
  return new RegExp(`^.+ ${escapeRe(gridOf(f))}, .+: ${escapeRe(outcome)}${STOP.hi} ${escapeRe(stateOf(f, crew))}$`);
}

/**
 * The day report of the seeded check as messages.md section 2 lays it out. The dismissed chajja is not counted and has no line;
 * the two that stand under Safety (a slab and a guardrail that are not there) and the two under Differences are the first four
 * of the review order; the figures are the seeded record's own, counted without the dismissed finding.
 */
function reportLines(run: CheckRun, crew: Lang): RegExp[] {
  const stop = STOP[crew];
  const live = run.findings.filter((f) => f.decision?.verdict !== 'dismissed');
  const t = tally({ ...run, findings: live });
  if (t.notAssessed !== 0 || live.some((f) => f.status === 'cannot_judge')) throw new Error('The seeded check was meant to hold neither a cannot-judge nor a not-assessed finding.');
  const safety = REVIEW_ORDER.slice(0, 2).map((id) => findingOf(run, id));
  const differences = REVIEW_ORDER.slice(2, 4).map((id) => findingOf(run, id));
  return [
    headLine(W.dayHead, crew, run.projectName, run.createdAt),
    exact(`${said(W.checked, crew, { n: live.length })} ${said(SHARED.need, crew, { n: t.need.length, total: live.length })}${stop}`),
    exact(said(W.safetyCount, crew, { n: safety.length })),
    ...safety.map((f) => findingLine(f, crew)),
    exact(said(W.differencesCount, crew, { n: differences.length })),
    ...differences.map((f) => findingLine(f, crew)),
    // no "Cannot judge" line: both counts are 0
    exact(said(W.passBuilt, crew, { n: t.same })),
    exact(`${said(W.todo, crew)}${said(W.actBarricade, crew)}`),
    exact(`${said(W.todo, crew)}${said(W.actStructural, crew)}`),
    exact(`${said(SHARED.limitVisual, crew)} ${said(W.confirmOnSite, crew)}`),
  ];
}

function expectLines(text: string | null, expected: readonly RegExp[], what: string): void {
  expect(text, `${what} has text`).not.toBeNull();
  const lines = text!.split('\n');
  expect(lines, `${what}: one line for each line of messages.md (${lines.join(' | ')})`).toHaveLength(expected.length);
  expected.forEach((line, i) => expect(lines[i], `${what}, line ${i + 1}`).toMatch(line));
}

/** No message holds a retired word, the old name of the product, or the sign-off the first build wrote. */
function expectClean(text: string, what: string): void {
  for (const word of [...RETIRED, ...OLD_NAME]) expect(text, `${what} does not say "${word}"`).not.toContain(word);
}

// The page

const messageOf = async (page: Page): Promise<string | null> => page.locator(SEL.messageText).textContent();

/** The text the WhatsApp link would open, read from its address; the link is never followed. */
async function whatsappText(page: Page, lang: Lang): Promise<string> {
  const href = await act(foot(page), W.sendWhatsApp, lang).getAttribute('href');
  expect(href, 'the link is to WhatsApp, with the text in its address').not.toBeNull();
  expect(href!.startsWith(WA), `${href} starts with ${WA}`).toBe(true);
  return decodeURIComponent(href!.slice(WA.length));
}

const issueUrl = (run: CheckRun, n: number): RegExp => new RegExp(`/checks/${run.id}\\?n=${n}&issue=1$`);
const sentUrl = (run: CheckRun, n: number): RegExp => new RegExp(`/checks/${run.id}\\?n=${n}&sent=1$`);
const findingUrl = (run: CheckRun, n: number): RegExp => new RegExp(`/checks/${run.id}\\?n=${n}$`);

/** From the finding, through "Draft the issue", to the issue page, with the draft shown. */
async function openIssue(page: Page, d: Decided, lang: Lang): Promise<void> {
  await openCheck(page, d.run.id, `?n=${d.col.n}`);
  await act(foot(page), FIND.draftIssue, lang).click();
  await expect(page).toHaveURL(issueUrl(d.run, d.col.n));
  await expect(page.locator(SEL.messageText), 'the draft is shown').toBeVisible();
}

const crewSelect = (page: Page, lang: Lang) => page.getByRole('combobox', { name: said(W.crewLanguage, lang) });

/** The time in `text` is this machine's time now, within two minutes (the clock wraps at midnight). */
function expectNow(text: string): void {
  const m = /(\d{1,2}):(\d{2}) (am|pm)/.exec(text);
  if (!m) throw new Error(`No time of the form "3:42 pm" in "${text}".`);
  const at = ((Number(m[1]) % 12) + (m[3] === 'pm' ? 12 : 0)) * 60 + Number(m[2]);
  const now = new Date();
  const apart = Math.abs(at - (now.getHours() * 60 + now.getMinutes()));
  expect(Math.min(apart, 1440 - apart), `"${text}" is within two minutes of now`).toBeLessThanOrEqual(2);
}

// The issue

for (const lang of LANGS) {
  test(`the issue is read first, and says who wrote it (${langName(lang)})`, async ({ page }) => {
    const d = await seedDecided(page, lang);
    await openIssue(page, d, lang);
    await expectShell(page, lang, 'phone');

    // a page, not a dialog, with one heading and the number of the finding
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(said(W.issueTitle, lang));
    await expect(page.locator(SEL.main).locator(SEL.plate)).toHaveText(String(d.col.n));

    // the message, in the crew's language (English until another is chosen), laid out as messages.md section 1
    const message = page.locator(SEL.messageText);
    await expect(message).toHaveAttribute('lang', 'en');
    const text = await messageOf(page);
    expectLines(text, issueLines(d.run, d.col, 'en'), 'the issue');
    expectClean(text!, 'the issue');
    expect(text, 'a check from a photograph is not called simulated').not.toContain(said(SHARED.limitSim, 'en'));
    // the message is read as text: no frame of a kit card, and a field's edge only because it can be edited
    await expect(page.locator(SEL.message)).toHaveCount(1);
    await expect(page.locator(SEL.message).locator('textarea')).toHaveCount(0);

    // who wrote it, in the flow of the page
    const template = page.getByText(said(W.template, lang), { exact: true });
    await expect(template).toHaveCount(1);
    await inFlow(template, 'the line that says who wrote the draft');
    await expect(page.locator(S.under)).toHaveText(said(W.template, lang));

    // crew language: one select, the twelve languages, English chosen
    const crew = crewSelect(page, lang);
    await expect(crew).toHaveCount(1);
    await expect(crew).toHaveValue('en');
    await expect(crew.locator('option')).toHaveText(CREW.map((c) => c.label));
    expect(await crew.locator('option').evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value))).toEqual(CREW.map((c) => c.code));

    // assign to: empty, and optional
    const assign = page.getByRole('textbox', { name: said(W.assignTo, lang) });
    await expect(assign).toHaveCount(1);
    await expect(assign).toHaveValue('');
    await expect(assign).toHaveAttribute('placeholder', said(W.optional, lang));
    await expect(assign).not.toHaveAttribute('required', /.*/);

    // the foot band: Send on WhatsApp is the main control, Copy the outlined one, and the line that nothing is sent yet
    await expectFootOrder(page);
    const band = foot(page);
    await expect(band.locator(SEL.mainButton)).toHaveText(said(W.sendWhatsApp, lang));
    await expect(band.locator(SEL.altButton)).toHaveText(said(W.copy, lang));
    await expect(band.locator(SEL.footAfter)).toHaveText(said(SHARED.nothingSent, lang));
    const link = act(band, W.sendWhatsApp, lang);
    await expect(link).toHaveAttribute('target', '_blank');

    // the text the link carries is the message, first line included
    const sent = await whatsappText(page, lang);
    expect(sent, 'the link carries the message that is read on the page').toBe(text);
    expect(sent.split('\n')[0], 'the first line is in the link').toMatch(headLine(W.siteCheck, 'en', d.run.projectName, d.run.createdAt));
    expectClean(sent, 'the text of the link');
  });
}

for (const lang of LANGS) {
  test(`Edit turns the message into a field and Done turns it back, and the link carries what is in it (${langName(lang)})`, async ({ page }) => {
    const d = await seedDecided(page, lang);
    await openIssue(page, d, lang);
    const text = (await messageOf(page))!;

    const edit = act(page, W.edit, lang);
    await expect(edit).toHaveCount(1);
    await expect(edit).toHaveAttribute('aria-pressed', 'false');
    await edit.click();

    // the text stands in a field: the message and nothing else, in the crew's language
    const editor = page.locator(S.editor);
    await expect(editor).toHaveCount(1);
    await expect(editor).toHaveValue(text);
    await expect(editor).toHaveAttribute('lang', 'en');
    await expect(page.locator(SEL.messageText)).toHaveCount(0);
    await expect(act(page, W.edit, lang), 'the control now says Done').toHaveCount(0);
    await expect(act(page, W.done, lang)).toHaveAttribute('aria-pressed', 'true');

    // what is typed is what the link carries, before Done as after it
    const edited = `${text}\nBarricade the opening before anything else.`;
    await editor.fill(edited);
    expect(await whatsappText(page, lang), 'the link carries the field').toBe(edited);
    await act(page, W.done, lang).click();
    await expect(page.locator(S.editor)).toHaveCount(0);
    await expect(page.locator(SEL.messageText)).toHaveText(edited);
    expect(await whatsappText(page, lang), 'the link carries the edited message').toBe(edited);
    await expect(act(page, W.edit, lang)).toHaveAttribute('aria-pressed', 'false');
  });
}

test('an assignee is optional and goes into the message after the "To do" line', async ({ page }) => {
  const d = await seedDecided(page, 'en');
  await openIssue(page, d, 'en');
  const before = await messageOf(page);
  expect(before!.includes(said(W.assignLine, 'en')), 'no "Assign to" line while the field is empty').toBe(false);

  const assignee = 'Site foreman';
  await page.getByRole('textbox', { name: said(W.assignTo, 'en') }).fill(assignee);
  await expect(page.locator(SEL.messageText)).toContainText(`${said(W.assignLine, 'en')}${assignee}`);
  expectLines(await messageOf(page), issueLines(d.run, d.col, 'en', assignee), 'the issue with an assignee');
  expect(await whatsappText(page, 'en')).toBe(await messageOf(page));
});

// The crew's language

for (const lang of LANGS) {
  test(`the crew's language changes the message, not the page (${langName(lang)})`, async ({ page }) => {
    const d = await seedDecided(page, lang);
    await openIssue(page, d, lang);

    await crewSelect(page, lang).selectOption('hi');
    const message = page.locator(SEL.messageText);
    await expect(message, 'the message is marked as Hindi').toHaveAttribute('lang', 'hi');
    const text = await messageOf(page);
    expectLines(text, issueLines(d.run, d.col, 'hi'), 'the issue in Hindi');
    expectClean(text!, 'the Hindi issue');
    expect(text, 'Devanagari').toMatch(DEVANAGARI);
    // the grid reference and the standards stay in Latin letters and Latin digits
    expect(text).toContain(gridOf(d.col));
    expect(text).toContain('IS 456:2000');
    expect(text).not.toMatch(DEVANAGARI_DIGIT);

    // the page and its buttons stay in the language of the page
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await expectShell(page, lang, 'phone');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(said(W.issueTitle, lang));
    await expect(act(foot(page), W.sendWhatsApp, lang)).toBeVisible();
    await expect(act(foot(page), W.copy, lang)).toBeVisible();
    await expect(page.locator(S.under)).toHaveText(said(W.template, lang));
    await expect(crewSelect(page, lang)).toHaveValue('hi');

    // the link carries the Hindi message
    expect(await whatsappText(page, lang)).toBe(text);

    // and back to English
    await crewSelect(page, lang).selectOption('en');
    await expect(message).toHaveAttribute('lang', 'en');
    expectLines(await messageOf(page), issueLines(d.run, d.col, 'en'), 'the issue in English again');
  });
}

test('a language with no worded template gets the fixed lines in English, and the page says the draft is a template', async ({ page }) => {
  const d = await seedDecided(page, 'en');
  await openIssue(page, d, 'en');
  await crewSelect(page, 'en').selectOption('mr');
  await expect(crewSelect(page, 'en')).toHaveValue('mr');
  await expect(page.locator(S.under)).toHaveText(said(W.template, 'en'));
  // the lines are the English ones, marked as English, because no model wrote the rest
  const message = page.locator(SEL.messageText);
  await expect(message).toHaveAttribute('lang', 'en');
  await expect(message).toHaveText(new RegExp(`^${escapeRe(said(SHARED.name, 'en'))}`));
  expectLines(await messageOf(page), issueLines(d.run, d.col, 'en'), 'the issue for a crew language with no worded lines');
});

// After WhatsApp was opened

for (const lang of LANGS) {
  test(`after WhatsApp was opened the page says that, and never that it was sent (${langName(lang)})`, async ({ page }) => {
    const d = await seedDecided(page, lang);
    await openIssue(page, d, lang);

    // the link is let through to the browser and refused there: nothing is opened, and no other site is visited
    await page.context().route('https://wa.me/**', (route) => route.abort());
    const [tab] = await Promise.all([page.context().waitForEvent('page'), act(foot(page), W.sendWhatsApp, lang).click()]);
    await tab.close();
    await expect(page).toHaveURL(sentUrl(d.run, d.col.n));
    await expectShell(page, lang, 'phone');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // the finding's own lines, then what this browser knows: when it was confirmed and when WhatsApp was opened
    const nextN = numberOf(d.run, CHAJJA);
    const lines = page.locator(S.sentLines);
    const confirmed = new RegExp(`^${like(FIND.confirmedAt, lang).source.replace('.+?', CLOCK)}$`);
    const opened = new RegExp(`^${like(W.opened, lang).source.replace('.+?', CLOCK)}$`);
    await expect(lines).toHaveText([confirmed, opened]);
    expectNow((await lines.nth(1).textContent())!);

    // the page never says the message was sent: only the person's own button says "sent"
    const mark = act(page, W.markSent, lang);
    await expect(mark).toHaveCount(1);
    await expect(mark, 'a text button').toHaveClass(/(^|\s)btn-text(\s|$)/);
    const mainText = (await page.locator(SEL.main).innerText()).replace(said(W.markSent, lang), '');
    expect(mainText, 'the page does not say the message was sent').not.toMatch(SAYS_SENT[lang]);
    await expect(page.locator(SEL.main)).not.toContainText(said(W.markedSent, lang));

    // the way on: the next one that needs a person, worked out from the review order of the fixture
    await expect(act(foot(page), FIND.next, lang, { n: nextN })).toBeVisible();
    await expect(act(foot(page), W.sendWhatsApp, lang), 'WhatsApp is not offered again here').toHaveCount(0);

    // a person marks it, and the page says whose mark it is
    await mark.click();
    await expect(lines).toHaveText([confirmed, opened, said(W.markedSent, lang)]);
    await expect(act(page, W.markSent, lang)).toHaveCount(0);

    // after a reload the page still knows what this browser knows, and no more
    await page.reload();
    await expect(lines).toHaveText([confirmed, opened, said(W.markedSent, lang)]);
    await expect(act(page, W.markSent, lang)).toHaveCount(0);
  });
}

test('an address of the sent state with no record that WhatsApp was opened goes back to the finding', async ({ page }) => {
  const d = await seedDecided(page, 'en');
  await page.goto(`/checks/${d.run.id}?n=${d.col.n}&sent=1`);
  await expect(page).toHaveURL(findingUrl(d.run, d.col.n));
  await expect(page.locator(SEL.findingTop)).toBeVisible();
  await expect(page.locator(SEL.main)).not.toContainText(said(W.markSent, 'en'));
  await expect(page.locator(S.sentLines)).toHaveCount(0);
});

// A finding with no issue

test('a pass cannot be drafted as an issue, and a dismissed finding cannot either', async ({ page }) => {
  const d = await seedDecided(page, 'en');
  const draft = (n: number) => page.request.post('/api/issues/draft', { headers: { 'x-session': d.session }, data: { runId: d.run.id, n, language: 'en' } });

  const pass = await draft(d.pass.n);
  expect(pass.status(), 'a pass answers 400').toBe(400);
  expect(await pass.json()).toMatchObject({ error: 'nothing_to_report', message: said(W.nothingPass, 'en') });

  const dismissed = await draft(d.chajja.n);
  expect(dismissed.status(), 'a false alarm answers 400').toBe(400);
  expect(await dismissed.json()).toMatchObject({ error: 'nothing_to_report', message: said(W.nothingDismissed, 'en') });

  // a finding to report is drafted, by the fixed template, and the reply says so
  const reported = await draft(d.col.n);
  expect(reported.status()).toBe(200);
  const body = (await reported.json()) as { by: string; language: string; failure?: unknown };
  expect(body.by, 'no model is connected, so the template wrote it').toBe('template');
  expect(body.language).toBe('en');
  expect(body.failure, 'no model was asked, so none failed').toBeUndefined();
});

test('the issue of a finding that has none goes back to the finding', async ({ page }) => {
  const d = await seedDecided(page, 'en');
  for (const f of [d.pass, d.chajja]) {
    await page.goto(`/checks/${d.run.id}?n=${f.n}&issue=1`);
    await expect(page, `the issue of finding ${f.n} is not offered`).toHaveURL(findingUrl(d.run, f.n));
    await expect(page.locator(SEL.messageText)).toHaveCount(0);
  }
});

// The day report

for (const lang of LANGS) {
  test(`the day report counts as the result does and leaves out the false alarm (${langName(lang)})`, async ({ page }) => {
    const d = await seedDecided(page, lang);

    // from the Checks page
    await page.goto('/checks');
    await act(foot(page), W.dayReport, lang).click();
    await expect(page).toHaveURL(new RegExp(`/checks\\?report=${DEMO.project}`));
    await expect(page.locator(SEL.messageText), 'the report is shown').toBeVisible();
    await expectShell(page, lang, 'phone');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(said(W.dayReport, lang));

    // the date, shown in the page's language, and the crew language, English until another is chosen
    await expect(page.locator(S.dateShown)).toHaveText(new RegExp(`^${dateSource(d.run.createdAt, lang)}$`));
    await expect(crewSelect(page, lang)).toHaveValue('en');

    // the report as messages.md section 2 lays it out, in English, from the seeded record
    const message = page.locator(SEL.messageText);
    await expect(message).toHaveAttribute('lang', 'en');
    const text = await messageOf(page);
    expectLines(text, reportLines(d.run, 'en'), 'the day report');
    expectClean(text!, 'the day report');
    expect(text, 'the false alarm is not in the report').not.toContain(splitLabel(d.chajja.label).what);
    expect(text, 'a pass is never called a match').not.toMatch(/match/i);
    expect(text, 'the first build\'s pass line is gone').not.toContain('No difference seen');

    // who wrote it, and nothing about a check made with no model, because none was made
    await expect(page.locator(S.under)).toHaveText(said(W.template, lang));
    await inFlow(page.locator(S.under), 'the line that says who wrote the report');
    await expect(page.locator(SEL.notice)).toHaveCount(0);

    // the foot band: Send on WhatsApp and Copy, then the line that nothing is sent yet
    await expectFootOrder(page);
    await expect(foot(page).locator(SEL.mainButton)).toHaveText(said(W.sendWhatsApp, lang));
    await expect(foot(page).locator(SEL.altButton)).toHaveText(said(W.copy, lang));
    await expect(foot(page).locator(SEL.footAfter)).toHaveText(said(SHARED.nothingSent, lang));
    expect(await whatsappText(page, lang), 'the link carries the report').toBe(text);
  });
}

for (const lang of LANGS) {
  test(`the day report in Hindi for the crew, with the page in ${langName(lang)}`, async ({ page }) => {
    const d = await seedDecided(page, lang);
    await page.goto(`/checks?report=${DEMO.project}`);
    await expect(page.locator(SEL.messageText)).toBeVisible();
    await crewSelect(page, lang).selectOption('hi');
    await expect(page.locator(SEL.messageText)).toHaveAttribute('lang', 'hi');
    const text = await messageOf(page);
    expectLines(text, reportLines(d.run, 'hi'), 'the day report in Hindi');
    expectClean(text!, 'the Hindi day report');
    expect(text).toMatch(DEVANAGARI);
    expect(text, 'Latin digits').not.toMatch(DEVANAGARI_DIGIT);
    // the page stays in its own language
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(said(W.dayReport, lang));
    await expect(act(foot(page), W.sendWhatsApp, lang)).toBeVisible();
    expect(await whatsappText(page, lang)).toBe(text);
  });
}

test('a check made with no model is left out of the day report and counted apart', async ({ page }) => {
  test.setTimeout(120_000);
  const d = await seedDecided(page, 'en');
  await runSiteCheck(page, 'en');

  // how many checks of this project and day were made with no model, from the server's own list
  const res = await page.request.get('/api/checks', { headers: { 'x-session': d.session } });
  expect(res.status()).toBe(200);
  const { checks } = (await res.json()) as { checks: CheckRun[] };
  const without = checks.filter((c) => c.mode !== 'live' && c.projectId === d.run.projectId).length;
  expect(without, 'the check made on the virtual site holds no model answer').toBeGreaterThan(0);

  await page.goto(`/checks?report=${DEMO.project}`);
  await expect(page.locator(SEL.messageText)).toBeVisible();
  // the report is the seeded check's, as before: the check with no model adds no element and no line
  const text = await messageOf(page);
  expectLines(text, reportLines(d.run, 'en'), 'the day report with a check made with no model the same day');
  expect(text, 'the simulated-site line is for a day of live checks on the virtual site only').not.toContain(said(SHARED.limitSim, 'en'));
  // and the page says how many it left out, beside the message and not in it
  await expect(page.locator(SEL.notice)).toHaveText(said(W.noModelCount, 'en', { n: without }));
  expect(text).not.toContain(said(W.noModelCount, 'en', { n: without }));
});

test('another day is chosen on the report page, and a day with no checks says so', async ({ page }) => {
  const d = await seedDecided(page, 'en');
  await page.goto(`/checks?report=${DEMO.project}`);
  await expect(page.locator(SEL.messageText)).toBeVisible();

  // the day before: local calendar day as YYYY-MM-DD, the same day the input holds
  const before = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const pad = (v: number): string => String(v).padStart(2, '0');
  const day = `${before.getFullYear()}-${pad(before.getMonth() + 1)}-${pad(before.getDate())}`;
  await page.getByLabel(said(W.date, 'en')).fill(day);

  await expect(page).toHaveURL(new RegExp(`day=${day}`));
  await expect(page.locator(S.dateShown)).toHaveText(new RegExp(`^${dateSource(before.toISOString(), 'en')}$`));
  const lines = [
    headLine(W.dayHead, 'en', d.run.projectName, before.toISOString()),
    exact(said(W.checked, 'en', { n: 0 })),
    exact(`${said(SHARED.limitVisual, 'en')} ${said(W.confirmOnSite, 'en')}`),
  ];
  await expect.poll(async () => (await messageOf(page))?.split('\n').length, { message: 'the report of the day before has three lines' }).toBe(lines.length);
  expectLines(await messageOf(page), lines, 'the report of a day with no checks');
  await expect(page.locator(SEL.notice)).toHaveCount(0);
});
