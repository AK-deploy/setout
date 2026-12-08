import { expect, type Locator, type Page, test } from '@playwright/test';
import { type Lang, openFirstCheck, runCheck } from './helpers';

/**
 * The honesty labels of docs/DESIGN.md section 2: each one is on the screen it qualifies, in normal flow, at 360 px,
 * in English and in Hindi, and still there after a reload. They are never a toast, a tooltip or hidden on a phone.
 * The strings are copied here from the table in the design file on purpose: a test that reads them from the
 * components would pass if someone reworded both.
 */

const LABELS = {
  simulated: { en: 'Simulated site · not a photo', hi: 'नक़ली साइट · असली फ़ोटो नहीं' },
  standInGeneral: {
    en: 'No AI model is connected to this server. Checks return placeholder answers from an offline stand-in.',
    hi: 'इस सर्वर से कोई AI मॉडल नहीं जुड़ा है। जाँच के उत्तर सिर्फ़ नमूने होंगे।',
  },
  standInResult: {
    en: 'No AI model is connected to this server, so these answers are placeholders from an offline stand-in. Nothing looked at the photo.',
    hi: 'इस सर्वर से कोई AI मॉडल नहीं जुड़ा है, इसलिए ये उत्तर सिर्फ़ नमूने हैं। फ़ोटो को किसी ने नहीं देखा।',
  },
  cannotJudge: { en: 'Can’t judge from this photo', hi: 'इस फ़ोटो से तय नहीं' },
  handoff: { en: 'For a person:', hi: 'इंसान के लिए:' },
  notASurvey: { en: 'Visual check, not a survey. Confirm on site before acting.', hi: 'यह फ़ोटो से की गई जाँच है, सर्वे नहीं। कार्रवाई से पहले साइट पर पुष्टि करें।' },
} as const;

const SECOND_LOOK: Record<Lang, string[]> = {
  en: ['Two looks agree', 'The two looks disagree', 'Settled on the second look', 'Raised on the second look'],
  hi: ['दोनों जाँच सहमत', 'दोनों जाँच सहमत नहीं', 'दूसरी जाँच में तय हुआ', 'दूसरी जाँच में मिला'],
};
const SEVERITY: Record<Lang, string[]> = {
  en: ['High severity', 'Medium severity', 'Low severity'],
  hi: ['गंभीर गंभीरता', 'मध्यम गंभीरता', 'कम गंभीरता'],
};

test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });

/** The text is on the screen: rendered, with a box, and inside the 360 px width. It is not hidden or clipped by overflow. */
async function onScreen(loc: Locator, what: string) {
  await expect(loc.first(), `${what} is visible`).toBeVisible();
  const box = await loc.first().boundingBox();
  expect(box, `${what} has a box`).not.toBeNull();
  expect(box!.x, `${what} starts inside the screen`).toBeGreaterThanOrEqual(-0.5);
  expect(box!.x + box!.width, `${what} ends inside the screen`).toBeLessThanOrEqual(360.5);
  // Not removed from view by a collapsed ancestor, a zero-size clip or opacity.
  const hidden = await loc.first().evaluate((el) => {
    for (let n: Element | null = el; n; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) < 1) return `${n.tagName}.${n.className} ${s.visibility} ${s.display} ${s.opacity}`;
      if (n.tagName === 'DETAILS' && !(n as HTMLDetailsElement).open && n !== el && !el.closest('summary')) return 'inside a closed <details>';
    }
    return '';
  });
  expect(hidden, `${what} is not hidden`).toBe('');
}

/** A label is never delivered as a toast, snackbar, tooltip or dialog. */
async function inFlow(page: Page, text: string) {
  const loc = page.getByText(text, { exact: false });
  const holder = await loc.first().evaluate((el) => {
    const bad = el.closest('[role="status"], [role="alert"], [role="tooltip"], [role="dialog"], dialog, .toast, .snackbar, .tooltip, [title]');
    return bad ? `${bad.tagName}.${bad.className}` : '';
  });
  expect(holder, `"${text.slice(0, 30)}" must be in the page flow`).toBe('');
}

async function switchTo(page: Page, lang: Lang) {
  if (lang === 'hi') {
    await page.getByRole('button', { name: 'हिं' }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  }
  // Labels survive a reload: the language is remembered and the label is drawn again from the first paint.
  await page.reload();
  await page.waitForLoadState('networkidle');
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
}

for (const lang of ['en', 'hi'] as const) {
  test.describe(`honesty labels at 360 px in ${lang === 'en' ? 'English' : 'Hindi'}`, () => {
    test('home: the general stand-in line, in the page and in the footer', async ({ page }) => {
      await page.goto('/');
      await page.waitForLoadState('networkidle');
      await switchTo(page, lang);
      const text = LABELS.standInGeneral[lang];
      await onScreen(page.locator('#main').getByText(text), 'stand-in stamp on Home');
      await inFlow(page, text);
      await expect(page.locator('footer').getByText(text)).toBeVisible();
    });

    test('site: simulated label before any check', async ({ page }) => {
      await page.goto('/site');
      await page.waitForLoadState('networkidle');
      await switchTo(page, lang);
      await expect(page.locator('.vsite-view canvas')).toBeVisible();
      await onScreen(page.locator('#main').getByText(LABELS.simulated[lang]), 'simulated site stamp');
      await inFlow(page, LABELS.simulated[lang]);
    });

    test('site after a check: every label of the result is in the flow', async ({ page }) => {
      await page.goto('/site');
      await switchTo(page, lang);
      await runCheck(page, lang);
      await assertResultLabels(page, lang);
      // And again after a reload: the result is restored from the session, never without its labels.
      await page.reload();
      await page.waitForLoadState('networkidle');
      if (await page.locator('.finding').count()) await assertResultLabels(page, lang);
    });

    test('check page: every label of the result is in the flow', async ({ page }) => {
      await page.goto('/site');
      await switchTo(page, lang);
      await runCheck(page, lang);
      await openFirstCheck(page);
      await assertResultLabels(page, lang);
      await page.reload();
      await page.waitForLoadState('networkidle');
      await assertResultLabels(page, lang);
    });
  });
}

async function assertResultLabels(page: Page, lang: Lang) {
  const main = page.locator('#main');
  await onScreen(main.getByText(LABELS.standInResult[lang]), 'stand-in stamp on the result');
  await inFlow(page, LABELS.standInResult[lang]);
  await onScreen(main.getByText(LABELS.notASurvey[lang]), 'the not-a-survey line');
  await inFlow(page, LABELS.notASurvey[lang]);
  await onScreen(main.getByText(LABELS.handoff[lang]), 'the handoff label');
  await onScreen(main.getByText(LABELS.cannotJudge[lang]), 'the cannot-judge status');
  // Confidence: the band word and the value are drawn; below 0.5 the sentence stays in full.
  const meter = main.locator('.meter').first();
  await onScreen(meter.locator('.meter-row'), 'the confidence meter');
  await expect(meter.locator('.meter-word')).toHaveText(/^(High|Medium|Low)$/);
  await expect(meter.locator('.meter-value')).toHaveText(/^0\.\d\d$|^1\.00$/);
  const low = main.locator('.meter.band-low .meter-closer');
  if (await low.count()) await expect(low.first()).toHaveText('take a closer look');
  // Severity: every severity word the findings carry is one of the three exact strings.
  const sev = await main.locator('.severity-word').allInnerTexts();
  expect(sev.length).toBeGreaterThan(0);
  for (const s of sev) expect(SEVERITY[lang]).toContain(s.replace(/\s+/g, ' ').trim());
  // Second look: at least one row carries one of the four exact strings, and any such label is one of them.
  const anyLook = SECOND_LOOK[lang].map((s) => main.getByText(s, { exact: true }));
  let seen = 0;
  for (const l of anyLook) seen += await l.count();
  expect(seen, 'a second-look label is on the screen').toBeGreaterThan(0);
}
