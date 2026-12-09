import { Suspense, lazy } from 'react';
import { useT } from './lib/i18n';
import { useRoute } from './lib/router';
import { useLook } from './styles/look';
import { Footer } from './ui/Footer';
import { Home } from './ui/Home';
import { ErrorBoundary, LoadingState, NotFoundState, StatePage } from './ui/kit';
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
const UnitsLive = lazy(() => import('./ui/unit/UnitsLive').then((m) => ({ default: m.UnitsLive })));
const UnitCheck = lazy(() => import('./ui/unit/UnitCheck').then((m) => ({ default: m.UnitCheck })));
const Records = lazy(() => import('./ui/unit/Records').then((m) => ({ default: m.Records })));
const Scoreboard = lazy(() => import('./ui/Scoreboard').then((m) => ({ default: m.Scoreboard })));
// Development only: `import.meta.env.DEV` is the constant false in a production build, so this import and the page are
// dropped from the bundle and there is no chunk for it.
const Design = import.meta.env.DEV ? lazy(() => import('./ui/Design').then((m) => ({ default: m.Design }))) : undefined;

export function App() {
  const route = useRoute();
  const { t } = useT();
  const look = useLook();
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
      case 'units':
        return <UnitsLive key={`${route.project}/${route.anchor}`} projectId={route.project} anchorId={route.anchor} />;
      case 'unit':
        return <UnitCheck key={route.id} id={route.id} />;
      case 'records':
        return <Records key={route.project} projectId={route.project} />;
      case 'scoreboard':
        return <Scoreboard />;
      case 'design':
        return Design ? <Design /> : <StatePage><NotFoundState /></StatePage>;
      default:
        return <StatePage><NotFoundState /></StatePage>;
    }
  })();
  return (
    <>
      <a className="skip" href="#main">
        {t('Skip to content', 'सीधे सामग्री पर जाएँ')}
      </a>
      {look === 'old' ? <TopBar /> : null}
      <div id={look === 'old' ? 'main' : undefined}>
        <ErrorBoundary key={location.pathname}>
          <Suspense
            fallback={
              <StatePage>
                <LoadingState />
              </StatePage>
            }
          >
            {page}
          </Suspense>
        </ErrorBoundary>
      </div>
      {look === 'old' && route.page !== 'live' ? <Footer /> : null}
    </>
  );
}
