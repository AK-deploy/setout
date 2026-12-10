import { type ReactNode, useCallback, useEffect, useState } from 'react';
import type { Health } from '../../../shared/api';
import { WORDS } from '../../../shared/words';
import { ApiFailure, api } from '../lib/api';
import { type UiLanguage, useT } from '../lib/i18n';
import { forget, forgetSession } from '../lib/session';
import { Link, paths, useQuery } from '../lib/router';
import { Cut, Key, Notice, Pictogram, Sheet, TitleBlock } from './kit';
import { countPhrase } from './setup/privacy';
// The extension is written out: measured.ts and Measured.tsx differ only in case, and on a case-insensitive disk './start/Measured' names measured.ts.
// @ts-expect-error TS5097: an import path may not end with .tsx (it names the file exactly)
import { Measured } from './start/Measured.tsx';
import { MEASURED_PATH, MEASURED_TITLE } from './start/measured';
import { Wordmark } from './start/Wordmark';
import './start/settings.css';

type Counts = { state: 'loading' } | { state: 'ready'; checks: number; issues: number } | { state: 'failed'; failure: unknown };
type Step = 'idle' | 'asking' | 'erasing' | 'done';

/** `/privacy`: Settings, or with `?view=measured` the sheet of what was measured. */
export function Privacy() {
  const q = useQuery();
  return q.get('view') === 'measured' ? <Measured /> : <Settings />;
}

/** Settings: a title block of three rows (the language, what was measured, erasing with a question first). */
function Settings() {
  const { t, w, lang, setLang } = useT();
  const [health, setHealth] = useState<Health>();
  const [counts, setCounts] = useState<Counts>({ state: 'loading' });
  const [step, setStep] = useState<Step>('idle');
  const [erased, setErased] = useState<{ checks: number; issues: number }>();
  const [failure, setFailure] = useState<unknown>();
  const [wantedCounts, setWantedCounts] = useState(false);
  // A failure that is not the server's answer is thrown again, from render, so the error boundary shows it.
  const [crash, setCrash] = useState<unknown>();
  if (crash !== undefined) throw crash;

  const loadHealth = useCallback(() => {
    api
      .health()
      .then(setHealth)
      .catch((e: unknown) => {
        // The build number is the only thing taken from it: a number that is not known is not shown.
        if (!(e instanceof ApiFailure)) setCrash(e);
      });
  }, []);
  const loadCounts = useCallback(() => {
    setCounts({ state: 'loading' });
    Promise.all([api.checks(), api.issues()])
      .then(([checks, issues]) => setCounts({ state: 'ready', checks: checks.length, issues: issues.length }))
      .catch((e: unknown) => {
        if (e instanceof ApiFailure) setCounts({ state: 'failed', failure: e });
        else setCrash(e);
      });
  }, []);
  useEffect(() => {
    loadHealth();
    loadCounts();
  }, [loadHealth, loadCounts]);
  useEffect(() => {
    if (step === 'asking') document.querySelector<HTMLElement>('.set-keep')?.focus();
  }, [step]);

  const ask = () => {
    if (counts.state === 'ready') setStep('asking');
    else if (counts.state === 'failed') setWantedCounts(true);
  };
  const keep = () => {
    setFailure(undefined);
    setStep('idle');
  };
  const tryCountsAgain = () => {
    setWantedCounts(false);
    loadCounts();
  };
  const erase = async () => {
    setStep('erasing');
    setFailure(undefined);
    try {
      const r = await api.erase();
      forgetSession();
      forget('lastRun');
      forget('sent');
      setErased({ checks: r.checks, issues: r.issues });
      setStep('done');
    } catch (e) {
      if (!(e instanceof ApiFailure)) {
        setCrash(e);
        return;
      }
      setFailure(e);
      setStep('asking');
    }
  };

  /** A failure the person sees: no connection (the request may have left, so nothing is claimed about it), or the server's own sentence. */
  const failureNotice = (f: unknown, retry: () => void): ReactNode => {
    if (!(f instanceof ApiFailure)) throw f;
    if (f.status === 0) {
      return (
        <>
          <Notice alert>{w(WORDS.offline)}</Notice>
          <Key size="tool" onClick={retry}>{w(WORDS.tryAgain)}</Key>
        </>
      );
    }
    return (
      <Notice alert>
        <span lang="en">{f.message}</span>
      </Notice>
    );
  };

  const barred = step === 'asking' || step === 'erasing';
  const checksWords = counts.state === 'ready' ? countPhrase(counts.checks, 'check') : undefined;
  const issuesWords = counts.state === 'ready' ? countPhrase(counts.issues, 'issue') : undefined;
  const doneChecks = erased ? countPhrase(erased.checks, 'check') : undefined;
  const doneIssues = erased ? countPhrase(erased.issues, 'issue') : undefined;
  const checksAndIssues = t('Checks and issues', 'जाँचें और इश्यू');

  let eraser: ReactNode = null;
  if (step === 'idle') {
    eraser = (
      <li>
        <span className="t-title">{checksAndIssues}</span>
        <div className="set-cell set-cell--key">
          <Key size="tool" className="set-erase" onClick={ask} disabled={counts.state === 'loading'}>
            {t('Erase', 'मिटाएँ')}
          </Key>
        </div>
      </li>
    );
  } else if (barred && checksWords && issuesWords) {
    eraser = (
      <li>
        <span className="t-title">{t(`${checksWords[0]}, ${issuesWords[0]}`, `${checksWords[1]}, ${issuesWords[1]}`)}</span>
        <span className="set-cell" />
      </li>
    );
  } else if (step === 'done' && doneChecks && doneIssues) {
    eraser = (
      <li>
        <span className="t-title">{checksAndIssues}</span>
        <span className="set-cell set-done" role="status">
          <Pictogram name="tick" />
          <span className="sr">{t(`Erased ${doneChecks[0]} and ${doneIssues[0]}.`, `${doneChecks[1]} और ${doneIssues[1]} मिटाए गए।`)}</span>
        </span>
      </li>
    );
  }

  const field = (
    <>
      <div className="set-top">
        <Wordmark />
      </div>
      {wantedCounts && counts.state === 'failed' ? failureNotice(counts.failure, tryCountsAgain) : null}
      {barred && failure !== undefined ? failureNotice(failure, erase) : null}
    </>
  );

  const panel = (
    <ul className="rows set">
      <li>
        <span className="t-title">{w(WORDS.language)}</span>
        <div className="set-cell">
          <Cut<UiLanguage>
            label={w(WORDS.language)}
            options={[
              { value: 'en', label: 'English', lang: 'en' },
              { value: 'hi', label: 'हिन्दी', lang: 'hi' },
            ]}
            value={lang}
            onChange={setLang}
          />
        </div>
      </li>
      <li>
        <Link className="set-go" to={MEASURED_PATH}>
          <span className="t-title">{t(...MEASURED_TITLE)}</span>
          <span className="set-cell">
            <Pictogram name="next" />
          </span>
        </Link>
      </li>
      {eraser}
    </ul>
  );

  const foot = (
    <TitleBlock
      back={paths.home}
      title={t('Settings', 'सेटिंग')}
      {...(health ? { mark: health.version, markName: t(`Version ${health.version}`, `वर्शन ${health.version}`) } : {})}
    >
      {barred ? (
        <>
          <Key onClick={erase} disabled={step === 'erasing'}>
            {t('Erase now', 'अभी मिटाएँ')}
          </Key>
          <Key kind="ink" className="set-keep" onClick={keep}>
            {t('Keep', 'रहने दें')}
          </Key>
        </>
      ) : null}
    </TitleBlock>
  );

  return <Sheet className="settings" title={t('Settings', 'सेटिंग')} h1={t('Settings', 'सेटिंग')} field={field} panel={panel} foot={foot} />;
}
