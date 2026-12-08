import { expect, type Page } from '@playwright/test';

/** Shared by the proof tests. Not a test file: playwright.config.ts only runs *.e2e.ts and *.setup.ts. */

export type Lang = 'en' | 'hi';

/** The six words of docs/DESIGN.md 4.4, English and Hindi, from STATUS_LABEL and STATUS_HI. */
export const STATUS_WORDS: Record<string, Record<Lang, string>> = {
  as_designed: { en: 'Matches the drawing', hi: 'ड्रॉइंग के अनुसार' },
  missing: { en: 'Not built', hi: 'नहीं बना' },
  shifted: { en: 'Out of position', hi: 'जगह से हटा हुआ' },
  different: { en: 'Differs from the drawing', hi: 'ड्रॉइंग से अलग' },
  cannot_judge: { en: 'Can’t judge from this photo', hi: 'इस फ़ोटो से तय नहीं' },
  not_assessed: { en: 'Not assessed', hi: 'जाँचा नहीं गया' },
};

export const CHECK_BUTTON: Record<Lang, string> = { en: 'Check as-built', hi: 'निर्माण की जाँच करें' };

/** Choose the interface language the way a person does: with the toggle, which remembers it for reloads. */
export async function chooseLang(page: Page, lang: Lang) {
  await page.addInitScript((l) => {
    try {
      if (!localStorage.getItem('pramaan.lang')) localStorage.setItem('pramaan.lang', JSON.stringify(l));
    } catch {
      /* private mode */
    }
  }, lang);
}

/** Open /site, run the stand-in check and wait for the findings. Returns the check id from the link to Checks. */
export async function runCheck(page: Page, lang: Lang = 'en') {
  await page.goto('/site');
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: CHECK_BUTTON[lang] }).click();
  await expect(page.locator('.finding').first()).toBeVisible({ timeout: 45_000 });
  await page.waitForLoadState('networkidle');
}

/** Open the first check this browser session made, at /checks/<id>. A check must have been run in this page's context. */
export async function openFirstCheck(page: Page) {
  await page.goto('/checks');
  await page.waitForLoadState('networkidle');
  const first = page.locator('.run-card a, a.run-card').first();
  await first.click();
  await expect(page).toHaveURL(/\/checks\/[0-9a-f]{20}$/);
  await page.waitForLoadState('networkidle');
}

/**
 * Where the review screenshots are written (K34): PROOF_DIR, or the review folder of this working session. They are
 * for a person to look at and are not committed.
 */
export const PROOF_DIR = process.env.PROOF_DIR ?? '/private/tmp/claude-501/s/031820826382/scratchpad/proof';
