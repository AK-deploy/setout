import { Suspense, lazy } from 'react';
import { useT } from './lib/i18n';
import { Link, useRoute } from './lib/router';
import './lib/sun';
import { Footer } from './ui/Footer';
import { Home } from './ui/Home';
import { SunHint } from './ui/SunSwitch';
import { LoadingSheet } from './ui/States';
import { TopBar } from './ui/TopBar';

// The 3D pages carry three.js; the start page should not wait for it.
const VirtualSite = lazy(() => import('./ui/VirtualSite').then((m) => ({ default: m.VirtualSite })));
const Viewer = lazy(() => import('./ui/Viewer').then((m) => ({ default: m.Viewer })));
const Live = lazy(() => import('./ui/Live').then((m) => ({ default: m.Live })));
const Checks = lazy(() => import('./ui/Checks').then((m) => ({ default: m.Checks })));
const CheckPage = lazy(() => import('./ui/Checks').then((m) => ({ default: m.CheckPage })));
const NewProject = lazy(() => import('./ui/NewProject').then((m) => ({ default: m.NewProject })));
const Sheets = lazy(() => import('./ui/Sheets').then((m) => ({ default: m.Sheets })));
const Privacy = lazy(() => import('./ui/Privacy').then((m) => ({ default: m.Privacy })));
// Development only: `import.meta.env.DEV` is the constant false in a production build, so this import and the page are
// dropped from the bundle and there is no chunk for it.
const Design = import.meta.env.DEV ? lazy(() => import('./ui/Design').then((m) => ({ default: m.Design }))) : undefined;

function Lost() {
  const { t } = useT();
  return (
    <main className="page narrow">
      <h1>{t('This page does not exist', 'यह पेज मौजूद नहीं है')}</h1>
      <p>{t('The link may be mistyped, or the QR sheet may belong to a project that was removed.', 'लिंक ग़लत हो सकता है, या QR शीट किसी हटाए गए प्रोजेक्ट की हो सकती है।')}</p>
      <Link className="btn" to="/">
        {t('Go to the start page', 'शुरुआती पेज पर जाएँ')}
      </Link>
    </main>
  );
}

export function App() {
  const route = useRoute();
  const { t } = useT();
  const page = (() => {
    switch (route.page) {
      case 'home':
        return <Home />;
      case 'site':
        return <VirtualSite />;
      case 'live':
        return <Live key={`${route.project}/${route.anchor}`} projectId={route.project} anchorId={route.anchor} />;
      case 'model':
        return <Viewer key={route.project} projectId={route.project} />;
      case 'checks':
        return <Checks />;
      case 'check':
        return <CheckPage key={route.id} id={route.id} />;
      case 'new':
        return <NewProject />;
      case 'sheets':
        return <Sheets key={route.project} projectId={route.project} />;
      case 'privacy':
        return <Privacy />;
      case 'design':
        return Design ? <Design /> : <Lost />;
      default:
        return <Lost />;
    }
  })();
  return (
    <>
      <a className="skip" href="#main">
        {t('Skip to content', 'सीधे सामग्री पर जाएँ')}
      </a>
      <TopBar />
      <SunHint />
      <div id="main">
        <Suspense
          fallback={
            <div className="page narrow">
              <LoadingSheet />
            </div>
          }
        >
          {page}
        </Suspense>
      </div>
      {route.page !== 'live' && <Footer />}
    </>
  );
}
