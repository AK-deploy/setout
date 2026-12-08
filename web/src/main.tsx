import '@fontsource-variable/anek-latin/wght.css';
import '@fontsource-variable/anek-devanagari/wght.css';
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '@fontsource/ibm-plex-sans/latin-700.css';
import '@fontsource/ibm-plex-sans-devanagari/devanagari-500.css';
import '@fontsource/ibm-plex-sans-devanagari/devanagari-600.css';
import '@fontsource/ibm-plex-sans-devanagari/devanagari-700.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '@fontsource/ibm-plex-mono/latin-600.css';
import oldCss from './styles/old.css?inline';
import tokensCss from './styles/tokens.css?inline';
import systemCss from './styles/system.css?inline';
import { mountLooks } from './styles/look';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { LanguageProvider } from './lib/i18n';
import { BRAND } from '../../shared/brand';

mountLooks({ old: oldCss, next: `${tokensCss}\n${systemCss}` });
document.title = `${BRAND.name}: ${BRAND.line.en}`;
const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <LanguageProvider>
        <App />
      </LanguageProvider>
    </StrictMode>,
  );
}
