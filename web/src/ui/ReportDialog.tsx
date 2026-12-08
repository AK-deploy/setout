import { useState } from 'react';
import type { Report } from '../../../shared/api';
import { ApiFailure, api } from '../lib/api';
import { useT } from '../lib/i18n';
import { recall, remember } from '../lib/session';
import { DraftDialog, DraftNote, LanguageChips } from './DraftDialog';
import { Notice } from './bits';
import { copyText, whatsappLink } from './kit';
import { BRAND } from '../../../shared/brand';

function localDay(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function reportText(report: Report, about: { project: string; day: string; weather?: string; labour?: string }): string {
  const section = (title: string, items: string[]) => (items.length ? [`*${title}*`, ...items.map((i) => `- ${i}`), ''] : []);
  return [
    '*Daily Progress Report, site checks*',
    `${about.project}, ${about.day}`,
    about.weather ? `Weather: ${about.weather}` : '',
    about.labour ? `Labour: ${about.labour}` : '',
    '',
    report.headline,
    '',
    ...section('Safety', report.safety),
    ...section('Deviations from drawings', report.deviations),
    ...section('No difference seen', report.progress),
    ...section('Actions', report.actions),
    `Sent from ${BRAND.name}. Visual checks from photos; confirm on site.`,
  ]
    .filter((line, i, all) => line !== '' || all[i - 1] !== '')
    .join('\n')
    .trim();
}

/** Today's checks written up as the site-check part of a Daily Progress Report. */
export function ReportDialog({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const { t } = useT();
  const [language, setLanguage] = useState(() => recall<string>('crewLanguage') ?? 'en');
  const [day, setDay] = useState(localDay);
  const [weather, setWeather] = useState('');
  const [labour, setLabour] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [result, setResult] = useState<Awaited<ReturnType<typeof api.report>>>();
  const [copied, setCopied] = useState(false);

  const write = async () => {
    if (busy || !day) return;
    setBusy(true);
    setError(undefined);
    setCopied(false);
    try {
      setResult(
        await api.report({ projectId, language, day, tzOffsetMinutes: new Date().getTimezoneOffset(), ...(weather.trim() ? { weather: weather.trim() } : {}), ...(labour.trim() ? { labour: labour.trim() } : {}) }),
      );
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : t('The report could not be written.', 'रिपोर्ट नहीं बन सकी।'));
    } finally {
      setBusy(false);
    }
  };

  const text = result ? reportText(result.report, { project: result.project, day: result.day, ...(weather.trim() ? { weather: weather.trim() } : {}), ...(labour.trim() ? { labour: labour.trim() } : {}) }) : '';
  const lists: [string, string[]][] = result
    ? [
        [t('Safety', 'सुरक्षा'), result.report.safety],
        [t('Deviations from drawings', 'ड्रॉइंग से अंतर'), result.report.deviations],
        [t('No difference seen', 'कोई अंतर नहीं दिखा'), result.report.progress],
        [t('Actions', 'कार्रवाई'), result.report.actions],
      ]
    : [];

  return (
    <DraftDialog
      title={t('Daily Progress Report', 'दैनिक प्रगति रिपोर्ट (DPR)')}
      onClose={onClose}
      wide
      footer={
        <>
          {result ? (
            <a className="btn big whatsapp" href={whatsappLink(text)} target="_blank" rel="noreferrer noopener">
              {t('Send on WhatsApp', 'WhatsApp पर भेजें')}
            </a>
          ) : (
            <button type="button" className="btn big" aria-disabled={busy || !day || undefined} onClick={write}>
              {busy ? t('Writing…', 'लिख रहे हैं…') : t('Write the report', 'रिपोर्ट लिखें')}
            </button>
          )}
          {result && (
            <button type="button" className="btn ghost" aria-disabled={busy || !day || undefined} onClick={write}>
              {busy ? t('Writing…', 'लिख रहे हैं…') : t('Write again', 'दोबारा लिखें')}
            </button>
          )}
          {result && (
            <button type="button" className="btn ghost" onClick={async () => setCopied(await copyText(text))}>
              {copied ? t('Copied', 'कॉपी हो गया') : t('Copy report', 'रिपोर्ट कॉपी करें')}
            </button>
          )}
          <button type="button" className="btn ghost" onClick={onClose}>
            {t('Close', 'बंद करें')}
          </button>
        </>
      }
    >
      <DraftNote>{t('A draft for the site engineer to edit. It covers only what was checked today.', 'साइट इंजीनियर के संपादन के लिए मसौदा। इसमें सिर्फ़ आज की जाँच शामिल है।')}</DraftNote>
      <LanguageChips
        label={t('Language', 'भाषा')}
        value={language}
        onChange={(code) => {
          setLanguage(code);
          remember('crewLanguage', code);
        }}
      />
      <div className="grid-2">
        <label className="field">
          <span>{t('Date', 'तारीख़')}</span>
          <input type="date" value={day} max={localDay()} onChange={(e) => setDay(e.target.value)} aria-invalid={!day ? true : undefined} />
        </label>
        <label className="field">
          <span>{t('Weather (optional)', 'मौसम (वैकल्पिक)')}</span>
          <input value={weather} onChange={(e) => setWeather(e.target.value)} maxLength={80} placeholder={t('Clear, 31 °C', 'साफ़, 31 °C')} />
        </label>
        <label className="field span-2">
          <span>{t('Labour on site (optional)', 'साइट पर मज़दूर (वैकल्पिक)')}</span>
          <input value={labour} onChange={(e) => setLabour(e.target.value)} maxLength={200} placeholder={t('8 masons, 14 helpers, 4 bar benders', '8 मिस्त्री, 14 हेल्पर, 4 बार बेंडर')} />
        </label>
      </div>
      {!day && (
        <p className="form-error" role="alert">
          <strong>{t('Fix this:', 'यह ठीक करें:')}</strong> {t('Choose the date of the report.', 'रिपोर्ट की तारीख़ चुनें।')}
        </p>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      {result && (
        <article className="report">
          {result.by === 'template' && result.facts.checks > 0 && (
            <DraftNote strip="hatch">{t('Written from a fixed template, not by the model.', 'तय टेम्पलेट से लिखी गई, मॉडल ने नहीं लिखी।')}</DraftNote>
          )}
          <h3>
            {result.project}, {result.day}
          </h3>
          <p className="lead">{result.report.headline}</p>
          {lists.map(([title, items]) =>
            items.length ? (
              <section key={title}>
                <h4>{title}</h4>
                <ul>
                  {items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </section>
            ) : null,
          )}
        </article>
      )}
    </DraftDialog>
  );
}
