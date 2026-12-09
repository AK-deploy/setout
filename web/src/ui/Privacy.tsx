import { Fragment, type ReactNode, useCallback, useEffect, useState } from 'react';
import type { Health } from '../../../shared/api';
import { WORDS, sentences } from '../../../shared/words';
import { ApiFailure, api } from '../lib/api';
import { type UiLanguage, useT } from '../lib/i18n';
import { forget, forgetSession } from '../lib/session';
import { Button, FootBand, Header, More, Notice, PhonePage, Switch, TextButton } from './kit';
import { countPhrase, providerNames } from './setup/privacy';
import './setup/shell.css';

type Counts = { state: 'loading' } | { state: 'ready'; checks: number; issues: number } | { state: 'failed'; failure: unknown };
type Step = 'idle' | 'asking' | 'erasing' | 'done';

/** Settings: the language, what is kept and not kept for the mode and provider the server reports, and erasing with a question first. */
export function Privacy() {
  const { t, w, lang, setLang } = useT();
  const [health, setHealth] = useState<Health>();
  const [healthFailure, setHealthFailure] = useState<unknown>();
  const [counts, setCounts] = useState<Counts>({ state: 'loading' });
  const [step, setStep] = useState<Step>('idle');
  const [erased, setErased] = useState<{ checks: number; issues: number }>();
  const [failure, setFailure] = useState<unknown>();
  const [wantedCounts, setWantedCounts] = useState(false);
  // A failure that is not the server's answer is thrown again, from render, so the error boundary shows it.
  const [crash, setCrash] = useState<unknown>();
  if (crash !== undefined) throw crash;

  const loadHealth = useCallback(() => {
    setHealthFailure(undefined);
    api
      .health()
      .then(setHealth)
      .catch((e: unknown) => {
        if (e instanceof ApiFailure) setHealthFailure(e);
        else setCrash(e);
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
    if (step === 'asking') document.querySelector<HTMLElement>('.sh-keep')?.focus();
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
          <TextButton onClick={retry}>{t('Try again', 'फिर कोशिश करें')}</TextButton>
        </>
      );
    }
    return (
      <Notice alert>
        <span lang="en">{f.message}</span>
      </Notice>
    );
  };

  const days = health?.retentionDays;
  const region = health && health.region !== 'local' ? health.region : undefined;
  const live = health?.mode === 'live';
  const names = providerNames(health?.provider);
  const api2 = t(...names.api);
  const who = t(...names.who);

  const keptLines: ReactNode[] = [
    t('No account, name or location.', 'कोई अकाउंट, नाम या लोकेशन नहीं।'),
    t('Photos are re-encoded on arrival.', 'फ़ोटो पहुँचते ही दोबारा एनकोड होती है।'),
    t('The live view never leaves the phone, only the frame you send.', 'लाइव व्यू फ़ोन से बाहर नहीं जाता, सिर्फ़ वह फ़्रेम जो आप भेजते हैं।'),
    days !== undefined
      ? t(`Checks are deleted after ${days} days.`, `जाँचें ${days} दिन बाद मिट जाती हैं।`)
      : t(
          'Checks and pictures are stored by this service and deleted after a fixed number of days. The number has not loaded.',
          'जाँच और तस्वीरें यह सेवा रखती है और तय दिनों के बाद हटा देती है। दिनों की संख्या अभी लोड नहीं हुई है।',
        ),
  ];
  if (health) {
    keptLines.push(
      live
        ? t(`To make a check, close-ups cut from your photo and from the design picture are sent to ${api2}.`, `जाँच के लिए आपकी फ़ोटो और डिज़ाइन के चित्र से काटे गए टुकड़े ${api2} को भेजे जाते हैं।`)
        : t('On this server no AI model is connected, so no picture is sent anywhere.', 'इस सर्वर से कोई AI मॉडल नहीं जुड़ा है, इसलिए कोई तस्वीर कहीं नहीं भेजी जाती।'),
    );
  }

  const checksWords = counts.state === 'ready' ? countPhrase(counts.checks, 'check') : undefined;
  const issuesWords = counts.state === 'ready' ? countPhrase(counts.issues, 'issue') : undefined;
  const askSentence =
    checksWords && issuesWords
      ? t(
          `Erase ${checksWords[0]} and ${issuesWords[0]} now. Projects stay, so printed sheets keep working.`,
          `${checksWords[1]} और ${issuesWords[1]} अभी मिटाएँ। प्रोजेक्ट रहेंगे, ताकि छपी शीट काम करती रहें।`,
        )
      : undefined;
  const band =
    askSentence !== undefined ? (
      <FootBand
        ask={sentences(askSentence).map((s, i) => (
          <Fragment key={i}>
            {i > 0 ? ' ' : null}
            <span>{s}</span>
          </Fragment>
        ))}
        main={
          <Button className="sh-keep" onClick={keep}>
            {t('Keep', 'रहने दें')}
          </Button>
        }
        other={
          <Button kind="alt" blocked={step === 'erasing'} onClick={erase}>
            {step === 'erasing' ? t('Erasing…', 'मिटा रहे हैं…') : t('Erase now', 'अभी मिटाएँ')}
          </Button>
        }
      />
    ) : undefined;
  const barred = step === 'asking' || step === 'erasing';
  const doneChecks = erased ? countPhrase(erased.checks, 'check') : undefined;
  const doneIssues = erased ? countPhrase(erased.issues, 'issue') : undefined;

  return (
    <PhonePage title={t('Settings', 'सेटिंग')} className="sh-settings" mainClassName="sh-main" header={<Header />} foot={barred ? band : undefined}>
      <h1 className="sh-h">{t('Settings', 'सेटिंग')}</h1>
      <section className="sh-sec">
        <span className="q">{w(WORDS.language)}</span>
        <Switch<UiLanguage>
          label={w(WORDS.language)}
          options={[
            { value: 'en', label: 'English', lang: 'en' },
            { value: 'hi', label: 'हिन्दी', lang: 'hi' },
          ]}
          value={lang}
          onChange={setLang}
        />
      </section>
      <section className="sh-sec">
        <h2 className="q">{t('Kept and not kept', 'क्या रखा जाता है, क्या नहीं')}</h2>
        <ul className="sh-kept">
          {keptLines.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
        {healthFailure !== undefined ? failureNotice(healthFailure, loadHealth) : null}
      </section>
      <More summary={t('What is kept', 'क्या रखा जाता है')}>
        <ul>
          <li>
            {t(
              'The two pictures of each check (your photo, and the design drawn from the same spot), the findings, and your decisions on them.',
              'हर जाँच की दो तस्वीरें (आपकी फ़ोटो, और उसी जगह से बना डिज़ाइन का चित्र), नतीजे और उन पर आपके फ़ैसले।',
            )}
          </li>
          <li>{t('Issues you save.', 'आपके सहेजे गए इश्यू।')}</li>
          <li>
            {t('Projects you create: the grid, sizes and sheet positions you typed in.', 'आपके बनाए प्रोजेक्ट: आपका भरा हुआ ग्रिड, नाप और शीट की जगहें।')}
            {days !== undefined ? ` ${t(`Projects are not deleted after ${days} days.`, `प्रोजेक्ट ${days} दिन बाद नहीं हटाए जाते।`)}` : null}
          </li>
          <li>
            {t(
              'A photo sent through the MCP address is stored under the session id that the sender gives.',
              'MCP पते से भेजी गई फ़ोटो उसी सेशन आईडी के नाम पर रखी जाती है जो भेजने वाला देता है।',
            )}
          </li>
        </ul>
      </More>
      <More summary={t('What is not kept', 'क्या नहीं रखा जाता')}>
        <ul>
          <li>
            {t(
              'No name, phone number, email or account. This browser holds a random id; that id is all that links your checks together.',
              'कोई नाम, फ़ोन नंबर, ईमेल या खाता नहीं। इस ब्राउज़र में एक रैंडम आईडी है; बस वही आपकी जाँचों को जोड़ती है।',
            )}
          </li>
          <li>
            {t(
              'No location. Every photo is re-encoded on arrival, which removes GPS position and device details from it.',
              'कोई लोकेशन नहीं। हर फ़ोटो पहुँचते ही दोबारा एन्कोड होती है, जिससे उसमें से GPS स्थिति और डिवाइस की जानकारी हट जाती है।',
            )}
          </li>
          <li>
            {t(
              'The live camera view never leaves your phone. Only the one frame you send with “Check as-built” is uploaded.',
              'लाइव कैमरा दृश्य आपके फ़ोन से बाहर नहीं जाता। सिर्फ़ वह एक फ़्रेम अपलोड होता है जो आप “निर्माण की जाँच करें” से भेजते हैं।',
            )}
          </li>
        </ul>
      </More>
      <More summary={t('Where it goes', 'यह कहाँ जाता है')}>
        <p className="sh-more">
          {region
            ? t(`Checks and pictures are stored by this service in the ${region} region.`, `जाँच और तस्वीरें यह सेवा ${region} क्षेत्र में रखती है।`)
            : t('Checks and pictures are stored by this service.', 'जाँच और तस्वीरें यह सेवा रखती है।')}
          {live ? (
            <>
              {' '}
              {t(`To make a check, close-ups cut from your photo and from the design picture are sent to ${api2}.`, `जाँच के लिए आपकी फ़ोटो और डिज़ाइन के चित्र से काटे गए टुकड़े ${api2} को भेजे जाते हैं।`)}{' '}
              {t(
                `A drawing you upload to be read is sent to it too. So is the text for an issue, a day report or a question. ${who} processes them outside this service and may do so outside India. The model has no tools and cannot change anything here.`,
                `पढ़ने के लिए अपलोड की गई ड्रॉइंग भी वहीं जाती है। इश्यू, दिन की रिपोर्ट या सवाल का पाठ भी वहीं जाता है। ${who} इन्हें इस सेवा के बाहर, और संभव है भारत के बाहर, प्रोसेस करता है। मॉडल के पास कोई टूल नहीं है और वह यहाँ कुछ बदल नहीं सकता।`,
              )}
            </>
          ) : null}{' '}
          {t(
            'People who appear in a site photo are part of that photo. Avoid close-ups of faces, and do not photograph documents or screens.',
            'साइट फ़ोटो में दिखने वाले लोग उस फ़ोटो का हिस्सा होते हैं। चेहरों की क़रीबी तस्वीर से बचें, और दस्तावेज़ों या स्क्रीन की फ़ोटो न लें।',
          )}
        </p>
      </More>
      <section className="sh-apart">
        {step === 'idle' ? (
          <Button kind="paper" onClick={ask} blocked={counts.state === 'loading'} sub={counts.state === 'loading' ? w(WORDS.loading) : undefined}>
            {t('Erase my checks and issues', 'मेरी जाँचें और इश्यू मिटाएँ')}
          </Button>
        ) : null}
        {wantedCounts && counts.state === 'failed' ? failureNotice(counts.failure, tryCountsAgain) : null}
        {barred && failure !== undefined ? failureNotice(failure, erase) : null}
        {step === 'done' && doneChecks && doneIssues ? (
          <div role="status">
            <Notice>
              {t(`Erased ${doneChecks[0]} and ${doneIssues[0]}.`, `${doneChecks[1]} और ${doneIssues[1]} मिटाए गए।`)}
            </Notice>
          </div>
        ) : null}
      </section>
    </PhonePage>
  );
}
