import { DEMO_PROJECT_ID } from '../../../shared/demo';
import { useT } from '../lib/i18n';
import { Link, useRoute } from '../lib/router';
import { BrandMark } from './BrandMark';
import { SegmentedControl } from './SegmentedControl';
import { SunSwitch } from './SunSwitch';

/**
 * Top bar (docs/DESIGN.md 4.13): 56 px on a phone and 64 px on a laptop, card ground, 2 px ink rule below. On a phone
 * the four links are a row of 48 px cells under the bar (two lines allowed, no bottom tab bar, nothing scrolls
 * sideways); on a laptop they sit inline. The current page is `aria-current` and carries a 3 px accent underline.
 */
export function TopBar() {
  const { t, lang, setLang } = useT();
  const route = useRoute();
  const here = (pages: string[]) => (pages.includes(route.page) ? ('page' as const) : undefined);
  return (
    <header className="topbar">
      <Link to="/" className="brand">
        <BrandMark />
        <span className="brand-name">
          <span className="brand-word">Pramaan</span>
          <small lang="hi">प्रमाण</small>
        </span>
      </Link>
      <nav aria-label={t('Main', 'मुख्य')}>
        <Link to="/site" aria-current={here(['site'])}>
          {t('Virtual site', 'नक़ली साइट')}
        </Link>
        <Link to={`/model/${DEMO_PROJECT_ID}`} aria-current={here(['model'])}>
          {t('Model', 'मॉडल')}
        </Link>
        <Link to="/checks" aria-current={here(['checks', 'check'])}>
          {t('Checks', 'जाँचें')}
        </Link>
        <Link to="/new" aria-current={here(['new', 'sheets'])}>
          {t('Your project', 'आपका प्रोजेक्ट')}
        </Link>
      </nav>
      <div className="topbar-tools">
        <SunSwitch />
        <SegmentedControl
          className="lang"
          size="toggle"
          label={t('Language', 'भाषा')}
          value={lang}
          onChange={setLang}
          options={[
            { value: 'en', label: 'EN' },
            { value: 'hi', label: 'हिं', lang: 'hi' },
          ]}
        />
      </div>
    </header>
  );
}
