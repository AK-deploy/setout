import { useState } from 'react';
import { useT } from '../lib/i18n';
import { recall, remember } from '../lib/session';
import { useSun } from '../lib/sun';

/** A sun: a disc and eight rays, stroked in currentColor like every other glyph. */
function SunGlyph() {
  return (
    <svg className="glyph" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="butt" aria-hidden="true" focusable="false">
      <circle cx="10" cy="10" r="3.6" />
      <path d="M10 1.5v3M10 15.5v3M1.5 10h3M15.5 10h3M4 4l2.1 2.1M13.9 13.9L16 16M16 4l-2.1 2.1M6.1 13.9L4 16" />
    </svg>
  );
}

/**
 * The Sun switch in the top bar (docs/DESIGN.md 6.9, K33): a 48 px toggle with a sun glyph and the word. It is a real
 * button with `aria-pressed`. Pressed is drawn like a selected segment (ink fill, white text, a triangle at the
 * bottom edge), so the state survives greyscale and sun glare. It is a person's choice: nothing turns it on by itself.
 */
export function SunSwitch() {
  const { t } = useT();
  const [sun, setSun] = useSun();
  return (
    <button type="button" className="sun-switch" aria-pressed={sun} aria-label={t('Sun mode', 'धूप मोड')} onClick={() => setSun(!sun)}>
      <SunGlyph />
      <span className="sun-word" aria-hidden="true">
        {t('Sun', 'धूप')}
      </span>
    </button>
  );
}

const HINT_KEY = 'sun-hint-seen';

function wantsMoreContrast(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-contrast: more)').matches;
}

/**
 * When the device asks for more contrast (`prefers-contrast: more`) and Sun mode is off, say so once and offer the
 * switch. It is a suggestion in the page, not a toast: it stays until the person turns Sun mode on or says not now,
 * and it never changes the mode itself. Whether to show it is decided on the first render, so the page does not move.
 */
export function SunHint() {
  const { t } = useT();
  const [sun, setSun] = useSun();
  const [seen, setSeen] = useState(() => recall<boolean>(HINT_KEY) === true);
  const [asked] = useState(wantsMoreContrast);
  if (!asked || sun || seen) return null;
  return (
    <div className="sun-hint" role="region" aria-label={t('Contrast', 'कंट्रास्ट')}>
      <p>{t('Your device asks for more contrast. Sun mode makes the page plainer and darker to read. It stays off until you turn it on.', 'आपका डिवाइस ज़्यादा कंट्रास्ट माँग रहा है। धूप मोड पेज को सादा और पढ़ने में गहरा बना देता है। यह तब तक बंद रहता है जब तक आप इसे चालू न करें।')}</p>
      <div className="sun-hint-actions">
        <button type="button" className="btn" onClick={() => setSun(true)}>
          {t('Turn on Sun mode', 'धूप मोड चालू करें')}
        </button>
        <button
          type="button"
          className="btn ghost"
          onClick={() => {
            remember(HINT_KEY, true);
            setSeen(true);
          }}
        >
          {t('Not now', 'अभी नहीं')}
        </button>
      </div>
    </div>
  );
}
