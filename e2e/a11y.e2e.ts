import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { FRAME } from './env';
import { act, chooseLang, foot, type Lang, useSession } from './helpers';
import { S as FLOW } from './pins/flow';
import { W as FIND } from './pins/finding';
import { W as PJ } from './pins/project';
import { S as SCREEN } from './pins/screens';
import { W as ST } from './pins/start';
import { landmarks } from './probes';
import { SCREENS, type Screen } from './screens';
import { SEL } from './selectors';
import { said, W } from './words';

/**
 * Automated accessibility checks on every screen and state of `e2e/screens.ts`, in English and Hindi: axe with the WCAG 2.2 A and AA
 * rules, then the landmarks of the page (one `main#main`, one `h1`, every `nav` named, at most one foot band, every picture with a
 * text alternative), and the language switch with its name. No rule is turned off. Written by reading the finished code and not run.
 *
 * The file runs in the `laptop` and in the `phone` project. A wide screen is not opened in the `phone` project (a phone device is
 * not a laptop); a phone screen is opened at 360 x 800 in both. The entries that need a camera are the `live` project's, and
 * that project runs `live.e2e.ts` only: the status word of the camera view (`role="status"`) is asserted there.
 */

const LANGS: readonly Lang[] = ['en', 'hi'];
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const SIZE = { phone: { width: 360, height: 800 }, wide: { width: FRAME.width, height: FRAME.height } } as const;

/**
 * What a violation is, in one line: the rule, how many places, and the first one. No rule is turned off.
 *
 * `target-size` (WCAG 2.5.8) is looked at twice. axe measures a target by the part of it that no other control covers, with the
 * page where it stands, and the foot band is sticky: a list row or a summary that shows only its top edge above the band at
 * the top of the page is reported as a small target, though the row is 64 px and the summary 48 px (held by `smallTargets` in
 * probes.ts) and the page scrolls it clear of the band (the page ends above the band; held by `underFoot`). So each place the
 * rule names is brought to the middle of the screen and the rule is run on it again: it is a violation only if it fails there too.
 */
async function violations(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const out: string[] = [];
  for (const v of results.violations) {
    let nodes = v.nodes;
    if (v.id === 'target-size') {
      const still: typeof v.nodes = [];
      for (const node of v.nodes) {
        const target = String(node.target[0]);
        await page.locator(target).first().evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }));
        const again = await new AxeBuilder({ page }).include(target).withRules(['target-size']).analyze();
        if (again.violations.length > 0) still.push(node);
      }
      await page.evaluate(() => window.scrollTo(0, 0));
      nodes = still;
    }
    if (nodes.length > 0) out.push(`${v.id}: ${v.help} (${nodes.length}) e.g. ${nodes[0]?.target.join(' ')}`);
  }
  return out;
}

for (const frame of ['phone', 'wide'] as const) {
  test.describe(`${frame} screens`, () => {
    test.use({ viewport: SIZE[frame], hasTouch: frame === 'phone' });
    // some screens seed a check, make a request and wait for the page that follows
    test.describe.configure({ timeout: 120_000 });

    const entries: readonly Screen[] = SCREENS.filter((s) => s.frame === frame && s.needs === undefined);
    for (const screen of entries) {
      for (const lang of LANGS) {
        test(`${screen.name} has no accessibility violations and one set of landmarks (${lang})`, async ({ page }, testInfo) => {
          test.skip(frame === 'wide' && testInfo.project.name === 'phone', 'a wide screen is not opened on the phone device');
          await screen.open(page, lang);
          await expect(page.locator('html'), 'html carries the language').toHaveAttribute('lang', lang);

          expect(await violations(page), 'accessibility violations axe can find').toEqual([]);
          expect(await landmarks(page), 'the landmarks and names of the page').toEqual([]);
          // the language switch is the one navigation every screen has, and it is named in the page's language
          await expect(page.locator(SEL.lang), 'one language switch').toHaveCount(1);
          await expect(page.locator(SEL.lang)).toHaveAccessibleName(said(W.language, lang));
        });
      }
    }
  });
}

test.describe('the pages that answer to a person', () => {
  test.use({ viewport: SIZE.phone, hasTouch: true });
  test.describe.configure({ timeout: 120_000 });

  for (const lang of LANGS) {
    test(`the issue page is a page: one heading, and Back returns to the finding (${lang})`, async ({ page }) => {
      const issue = SCREENS.find((s) => s.name === 'issue');
      if (!issue) throw new Error('e2e/screens.ts has no entry named "issue".');
      // The page is reached from the finding by "Draft the issue", so the way back is the finding in the page's history.
      await issue.open(page, lang);
      const at = new URL(page.url());
      const n = at.searchParams.get('n');
      expect(n, 'the address of the issue names the finding').not.toBeNull();
      expect(at.searchParams.get('issue'), 'the address of the issue').toBe('1');
      await expect(page.getByRole('dialog'), 'no dialog stands over the page').toHaveCount(0);
      await expect(page.getByRole('heading', { level: 1 }), 'one heading').toHaveCount(1);
      expect(await violations(page), 'accessibility violations axe can find').toEqual([]);

      // The finished issue page has no control called Back (the kit's header leads to the start), so Back is the browser's: the page
      // before it is the finding of the same number.
      await page.goBack();
      await expect(page).toHaveURL(new RegExp(`/checks/[0-9a-f]{20}\\?n=${n}$`));
      await expect(page.locator(SCREEN.findingName), 'the finding has its heading').toBeVisible();
      await expect(page.getByRole('heading', { level: 1 }), 'one heading').toHaveCount(1);
      await expect(act(foot(page), FIND.draftIssue, lang), 'the way to the issue is offered again').toBeVisible();
    });
  }

  for (const lang of LANGS) {
    test(`a blocked control can be reached and says why (${lang})`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name === 'phone', 'the new project is drawn for a laptop; a phone device does not open it');
      // Without a camera the page that blocks a control is the new project: the way on is blocked until the bay widths are typed.
      // (The camera view blocks "Check" with "Lock first" when another sheet's code is seen; live.e2e.ts asserts that in the `live` project.)
      await page.setViewportSize(SIZE.wide);
      await chooseLang(page, lang);
      await useSession(page);
      await page.goto('/new');
      await expect(page.locator(SEL.main)).toBeVisible();

      const blocked = page.getByRole('button', { name: new RegExp(`^${said(PJ.next, lang).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) });
      await expect(blocked, 'one blocked control').toHaveCount(1);
      await expect(blocked).toHaveAttribute('aria-disabled', 'true');
      await expect(blocked, 'it says why, as text inside itself').toContainText(said(PJ.baysXLong, lang));

      // It is not removed and not `disabled`: Tab reaches it.
      for (let i = 0; i < 80; i += 1) {
        if (await blocked.evaluate((el) => el === document.activeElement)) break;
        await page.keyboard.press('Tab');
      }
      await expect(blocked, 'Tab reaches the blocked control').toBeFocused();

      // Pressing it does nothing: the page stays where it is.
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(/\/new$/);
    });
  }

  for (const lang of LANGS) {
    test(`states are announced (${lang})`, async ({ page }) => {
      await chooseLang(page, lang);
      await useSession(page);

      // no connection: announced as an alert, and the list is not shown
      await page.route('**/api/checks', (route) => route.abort('internetdisconnected'));
      await page.goto('/checks');
      await expect(page.locator(SEL.stateWhat)).toHaveText(said(ST.offlineWhat, lang));
      await expect(page.locator(SCREEN.alert), 'no connection is an alert').toHaveCount(1);
      await page.unroute('**/api/checks');

      // a server that cannot be reached: announced as an alert too
      await page.route('**/api/checks', (route) => route.fulfill({ status: 503, contentType: 'text/html', body: '<h1>Service Unavailable</h1>' }));
      await page.goto('/checks');
      await expect(page.locator(SEL.stateWhat)).toHaveText(said(ST.serverWhat, lang));
      await expect(page.locator(SCREEN.alert), 'a server that cannot be reached is an alert').toHaveCount(1);
      await page.unroute('**/api/checks');

      // loading: busy while the answer is held, and the word is the only thing in it
      await page.route('**/api/checks', async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        await route.continue().catch(() => undefined);
      });
      await page.goto('/checks', { waitUntil: 'commit' });
      await expect(page.locator(SCREEN.busy), 'loading is busy').toHaveCount(1);
      await expect(page.locator(SEL.stateWhat)).toHaveText(said(ST.loading, lang));
      await expect(page.locator(SCREEN.busy)).toHaveCount(0, { timeout: 15_000 });
      await page.unroute('**/api/checks');

      // what a check in progress says is a status; the camera view's own status word is asserted in live.e2e.ts
      const wait = SCREENS.find((s) => s.name === 'wait');
      if (!wait) throw new Error('e2e/screens.ts has no entry named "wait".');
      await wait.open(page, lang);
      await expect(page.locator(FLOW.waitLine)).toHaveAttribute('role', 'status');
      await expect(page.locator(SCREEN.waitStatus)).toHaveCount(1);
    });
  }
});
