import { useEffect, useState } from 'react';
import type { Health } from '../../../shared/api';
import { api } from '../lib/api';
import { useT } from '../lib/i18n';
import { Link } from '../lib/router';

/**
 * Footer (docs/DESIGN.md 4.13): a 2 px ink rule, the mode line and the privacy link, nothing else. When no model is
 * connected the mode line says so. Its space is reserved from the first paint, so it never pops in and
 * moves the page.
 */
export function Footer() {
  const { t } = useT();
  const [health, setHealth] = useState<Health>();
  useEffect(() => {
    api.health().then(setHealth).catch(() => undefined);
  }, []);
  return (
    <footer className="site-foot">
      <div className="site-foot-mode">
        {health?.mode === 'live' ? (
          <p>{t(`Checks run on ${health.model}. Photos and checks are deleted after ${health.retentionDays} days.`, `जाँच ${health.model} पर चलती है। फ़ोटो और जाँच ${health.retentionDays} दिन बाद हटा दी जाती हैं।`)}</p>
        ) : health ? (
          <p>{t(`No AI model is connected. Photos and checks are deleted after ${health.retentionDays} days.`, `कोई AI मॉडल नहीं जुड़ा है। फ़ोटो और जाँच ${health.retentionDays} दिन बाद हटा दी जाती हैं।`)}</p>
        ) : null}
      </div>
      <p className="site-foot-link">
        <Link to="/privacy">{t('Privacy and your data', 'निजता और आपका डेटा')}</Link>
      </p>
    </footer>
  );
}
