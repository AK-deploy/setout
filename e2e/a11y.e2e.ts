import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { FRAME } from './env';
import { act, chooseLang, titleBlock, type Lang, useSession } from './helpers';
import { W as FIND } from './pins/finding';
import { S as FOCUS } from './pins/focus';
import { W as PJ } from './pins/project';
import { S as SCREEN } from './pins/screens';
import { W as ST } from './pins/start';
import { landmarks } from './probes';
import { SCREENS } from './screens';
import { SEL } from './selectors';
import { said, W } from './words';

/**
 * Automated accessibility checks on every screen and state of `e2e/screens.ts`, in English and Hindi: axe with the WCAG 2.2 A and AA
 * rules, then the landmarks of the page (one `main#main`, one `h1`, every `nav` named, at most one title block, every picture with a
 * text alternative). No rule is turned off. Written by reading the finished code and not run.
 *
 * The list is one list: the sheet is one markup at every width, so each entry is opened at 360 x 800 and, unless `wideToo` is
 * false, at 1280 x 720. The wide size is not opened in the `phone` project (a phone device is not a laptop). The entries that need
 * a camera are the `live` project's, and that project runs `live.e2e.ts` only: the status word of the camera view
 * (`role="status"`) is asserted there. The language is chosen once and changed in Settings, so no screen holds a language switch;
 * `language` is the first landing's block, which is checked with the block up.
 */

const LANGS: readonly Lang[] = ['en', 'hi'];
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const SIZE = { phone: { width: 360, height: 800 }, wide: { width: FRAME.width, height: FRAME.height } } as const;

/**
 * What a violation is, in one line: the rule, how many places, and the first one. No rule is turned off.
 *
 * `target-size` (WCAG 2.5.8) is looked at twice. axe measures a target by the part of it that no other control covers, with the
 * page where it stands, and the title block is sticky: a list row or a fold head that shows only its top edge above the block at
 * the top of the page is reported as a small target, though the row is 56 px and the head 48 px (held by `smallTargets` in
 * probes.ts) and the page scrolls it clear of the block (the page ends above the block; held by `underFoot`). So each place the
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


test.describe('every screen and state', () => {
  // some screens seed a check, make a request and wait for the page that follows
  test.describe.configure({ timeout: 120_000 });

  for (const size of ['phone', 'wide'] as const) {
    test.describe(`at ${SIZE[size].width} by ${SIZE[size].height}`, () => {
      test.use({ viewport: SIZE[size], hasTouch: size === 'phone' });

      for (const screen of SCREENS.filter((s) => s.needs === undefined && (size === 'phone' || s.wideToo !== false))) {
        for (const lang of LANGS) {
          test(`${screen.name} has no accessibility violations and one set of landmarks (${lang})`, async ({ page }, testInfo) => {
            test.skip(size === 'wide' && testInfo.project.name === 'phone', 'a wide screen is not opened on the phone device');
            test.skip(screen.name === 'language' && lang === 'hi', 'the first landing has no stored language: the block is one page, whatever the language of the test');
            await screen.open(page, lang);

            if (screen.name === 'language') {
              // the block is modal: a dialog with a name, the page behind it inert
              await expect(page.locator(SEL.langBlock)).toHaveAttribute('role', 'dialog');
              await expect(page.locator(SEL.langBlock)).toHaveAttribute('aria-modal', 'true');
              await expect(page.locator(SEL.langBlock), 'the dialog has a name').toHaveAccessibleName(/\S/);
              await expect(page.locator(FOCUS.behindBlock), 'the page behind the block is inert').toHaveCount(1);
            } else {
              await expect(page.locator('html'), 'html carries the language').toHaveAttribute('lang', lang);
              await expect(page.locator(SEL.langBlock), 'no language block once a language is stored').toHaveCount(0);
            }

            expect(await violations(page), 'accessibility violations axe can find').toEqual([]);
            expect(await landmarks(page), 'the landmarks and names of the page').toEqual([]);
          });
        }
      }
    });
  }
});

test.describe('the pages that answer to a person', () => {
  test.use({ viewport: SIZE.phone, hasTouch: true });
  test.describe.configure({ timeout: 120_000 });

  for (const lang of LANGS) {
    test(`the issue page is a page: one heading, and Back returns to the finding (${lang})`, async ({ page }) => {
      const issue = SCREENS.find((s) => s.name === 'issue');
      if (!issue) throw new Error('e2e/screens.ts has no entry named "issue".');
      // The page is reached from the finding by "Draft the issue", so the way back is the finding.
      await issue.open(page, lang);
      const at = new URL(page.url());
      const n = at.searchParams.get('n');
      expect(n, 'the address of the issue names the finding').not.toBeNull();
      expect(at.searchParams.get('issue'), 'the address of the issue').toBe('1');
      await expect(page.getByRole('dialog'), 'no dialog stands over the page').toHaveCount(0);
      await expect(page.getByRole('heading', { level: 1 }), 'one heading').toHaveCount(1);
      expect(await violations(page), 'accessibility violations axe can find').toEqual([]);

      // Back is the first cell of the title block: a link to the finding of the same number.
      const back = act(titleBlock(page), W.back, lang);
      await expect(back, 'one way back, in the title block').toHaveCount(1);
      await back.click();
      await expect(page).toHaveURL(new RegExp(`/checks/[0-9a-f]{20}\\?n=${n}$`));
      await expect(page.locator(SEL.findingPage), 'the finding is on the screen').toBeVisible();
      await expect(page.getByRole('heading', { level: 1 }), 'one heading').toHaveCount(1);
      await expect(act(titleBlock(page), FIND.draftIssue, lang), 'the way to the issue is offered again').toBeVisible();
    });
  }

  for (const lang of LANGS) {
    test(`a blocked control can be reached and says why (${lang})`, async ({ page }) => {
      // The new project's key "Place QR sheets" is hatched until the drawing is complete; the drawing is blank here.
      await chooseLang(page, lang);
      await useSession(page);
      await page.goto('/new');
      await expect(page.locator(SEL.main)).toBeVisible();

      const blocked = act(titleBlock(page), PJ.placeSheets, lang);
      await expect(blocked, 'one blocked control').toHaveCount(1);
      await expect(blocked, 'it is the hatched key').toHaveAttribute('aria-disabled', 'true');
      await expect(titleBlock(page).locator(SEL.hatchedKey), 'the hatched key of the title block is the only one').toHaveCount(1);
      // It is not removed and not `disabled`: Tab reaches it, and it names what is missing.
      await expect(blocked).not.toHaveAttribute('disabled', /.*/);
      await expect(blocked, 'it is described by an element').toHaveAttribute('aria-describedby', /\S/);
      const gap = await blocked.evaluate((el) => document.getElementById(el.getAttribute('aria-describedby') ?? '')?.textContent?.trim() ?? '');
      expect(gap, 'the element that describes it names what is missing').not.toBe('');
      await expect(blocked).toHaveAccessibleDescription(gap);

      for (let i = 0; i < 120; i += 1) {
        if (await blocked.evaluate((el) => el === document.activeElement)) break;
        await page.keyboard.press('Tab');
      }
      await expect(blocked, 'Tab reaches the blocked control').toBeFocused();

      // Pressing it does not leave the page: the focus goes to the first figure that is missing.
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(/\/new$/);
      await expect(blocked, 'the focus has left the key').not.toBeFocused();
      const onFigure = await page.evaluate((figure) => document.activeElement?.matches(figure) ?? false, SEL.figure);
      expect(onFigure, 'the focus is on a figure of the drawing').toBe(true);
    });
  }

  for (const lang of LANGS) {
    test(`states are announced (${lang})`, async ({ page, context }) => {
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

      // a check in progress is a status that says it is checking (to a screen reader only; the camera view's own status word is asserted in live.e2e.ts)
      const wait = SCREENS.find((s) => s.name === 'wait');
      if (!wait) throw new Error('e2e/screens.ts has no entry named "wait".');
      await wait.open(page, lang);
      await expect(page.locator(SCREEN.waitStatus), 'the wait is a status').toHaveCount(1);
      await expect(page.locator(SCREEN.waitStatus)).toContainText(said(W.checking, lang));

      // a decision is a stamp, and the stamp is a status
      const finding = SCREENS.find((s) => s.name === 'finding');
      if (!finding) throw new Error('e2e/screens.ts has no entry named "finding".');
      const decided = await context.newPage();
      try {
        await finding.open(decided, lang);
        await expect(decided.locator(SEL.stamp), 'nothing is decided yet').toHaveCount(0);
        await act(titleBlock(decided), W.confirm, lang).click();
        await expect(decided.locator(SEL.stamp), 'the stamp after Confirm is a status').toHaveAttribute('role', 'status');
        await expect(decided.locator(SEL.stamp)).toHaveText(said(FIND.confirmed, lang));
      } finally {
        await decided.close();
      }
    });
  }
});
