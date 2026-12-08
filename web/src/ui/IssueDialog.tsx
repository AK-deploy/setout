import { useEffect, useState } from 'react';
import type { CheckRun, Issue, IssueFields } from '../../../shared/api';
import type { Finding } from '../../../shared/findings';
import { ApiFailure, api } from '../lib/api';
import { useT } from '../lib/i18n';
import { recall, remember } from '../lib/session';
import { CountedField, DraftDialog, DraftNote, LanguageChips } from './DraftDialog';
import { Notice } from './bits';
import { copyText, whatsappLink } from './kit';
import { BRAND } from '../../../shared/brand';

export function issueText(issue: IssueFields & { assignee?: string | undefined }): string {
  return [`*${issue.title}*`, `Location: ${issue.location}`, '', issue.description, '', `Action: ${issue.action}`, issue.assignee ? `Assigned to: ${issue.assignee}` : '', '', `Sent from ${BRAND.name}. Visual check from a photo; confirm on site.`]
    .filter((line, i, all) => line !== '' || all[i - 1] !== '')
    .join('\n')
    .trim();
}

/**
 * Draft an issue for one finding, let a person edit it, then send it on WhatsApp, save it or copy it (K23). The dialog is
 * a draft: the language is a chip row, the long fields carry a character count, and the footer holds Send (the one
 * primary), the secondary actions and Close. Saving is never switched off for a missing field: pressing it with a gap
 * says what to fix, directly above the footer.
 */
export function IssueDialog({ run, finding, onClose }: { run: CheckRun; finding: Finding; onClose: () => void }) {
  const { t } = useT();
  const [language, setLanguage] = useState(() => recall<string>('crewLanguage') ?? 'en');
  const [fields, setFields] = useState<IssueFields>();
  const [by, setBy] = useState<'model' | 'template'>();
  const [assignee, setAssignee] = useState('');
  const [state, setState] = useState<'drafting' | 'ready' | 'saving'>('drafting');
  const [error, setError] = useState<string>();
  const [gap, setGap] = useState(false);
  const [saved, setSaved] = useState<Issue>();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    setState('drafting');
    setError(undefined);
    setGap(false);
    setSaved(undefined);
    api
      .draftIssue(run.id, finding.n, language)
      .then((r) => {
        if (!alive) return;
        setFields(r.draft);
        setBy(r.by);
        setState('ready');
      })
      .catch((e) => {
        if (!alive) return;
        setError(e instanceof ApiFailure ? e.message : t('The draft could not be made.', 'मसौदा नहीं बन सका।'));
        setState('ready');
      });
    return () => {
      alive = false;
    };
  }, [run.id, finding.n, language]);

  const set = (key: keyof IssueFields) => (value: string) => setFields((f) => (f ? { ...f, [key]: value } : f));
  const complete = fields !== undefined && [fields.title, fields.description, fields.action, fields.location].every((v) => v.trim());

  const save = async () => {
    if (!fields || state === 'saving') return;
    if (!complete) {
      setGap(true);
      return;
    }
    setGap(false);
    setState('saving');
    setError(undefined);
    try {
      setSaved(await api.saveIssue({ ...fields, runId: run.id, n: finding.n, language, ...(assignee.trim() ? { assignee: assignee.trim() } : {}) }));
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : t('The issue could not be saved.', 'इश्यू सहेजा नहीं जा सका।'));
    } finally {
      setState('ready');
    }
  };

  const text = fields ? issueText({ ...fields, assignee: assignee.trim() || undefined }) : '';
  const ready = fields !== undefined && state !== 'drafting';

  return (
    <DraftDialog
      title={t('Draft issue', 'इश्यू का मसौदा')}
      onClose={onClose}
      footer={
        <>
          {ready && (
            <a className="btn big whatsapp" href={whatsappLink(text)} target="_blank" rel="noreferrer noopener">
              {t('Send on WhatsApp', 'WhatsApp पर भेजें')}
            </a>
          )}
          {ready && (
            <button type="button" className="btn ghost" aria-disabled={state === 'saving' || undefined} onClick={save}>
              {state === 'saving' ? t('Saving…', 'सहेज रहे हैं…') : t('Save issue', 'इश्यू सहेजें')}
            </button>
          )}
          {ready && (
            <button type="button" className="btn ghost" onClick={async () => setCopied(await copyText(text))}>
              {copied ? t('Copied', 'कॉपी हो गया') : t('Copy issue', 'कॉपी करें')}
            </button>
          )}
          <button type="button" className="btn ghost" onClick={onClose}>
            {t('Close', 'बंद करें')}
          </button>
        </>
      }
    >
      <p className="draft-about">
        <span className="mono">{finding.n}</span> {finding.label}
      </p>
      <LanguageChips
        label={t('Language for the crew', 'टीम की भाषा')}
        value={language}
        onChange={(code) => {
          setLanguage(code);
          remember('crewLanguage', code);
        }}
      />
      {state === 'drafting' && <Notice>{t('Drafting…', 'मसौदा बन रहा है…')}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      {ready && fields && (
        <>
          {by === 'template' && <DraftNote strip="hatch">{t('This draft is a fixed template, not written by the model. Edit it as needed.', 'यह मसौदा तय टेम्पलेट से बना है, मॉडल ने नहीं लिखा। ज़रूरत के अनुसार बदलें।')}</DraftNote>}
          <label className="field">
            <span>{t('Title', 'शीर्षक')}</span>
            <input value={fields.title} onChange={(e) => set('title')(e.target.value)} maxLength={160} aria-invalid={gap && !fields.title.trim() ? true : undefined} />
          </label>
          <label className="field">
            <span>{t('Location', 'स्थान')}</span>
            <input value={fields.location} onChange={(e) => set('location')(e.target.value)} maxLength={200} aria-invalid={gap && !fields.location.trim() ? true : undefined} />
          </label>
          <CountedField label={t('Description', 'विवरण')} value={fields.description} max={1200} rows={5} onChange={set('description')} />
          <CountedField label={t('Action', 'कार्रवाई')} value={fields.action} max={600} rows={3} onChange={set('action')} />
          <label className="field">
            <span>{t('Assign to (optional)', 'किसे सौंपें (वैकल्पिक)')}</span>
            <input value={assignee} onChange={(e) => setAssignee(e.target.value)} maxLength={80} placeholder={t('Name of the supervisor or contractor', 'सुपरवाइज़र या ठेकेदार का नाम')} />
          </label>
          {gap && !complete && (
            <p className="form-error" role="alert">
              <strong>{t('Fix this:', 'यह ठीक करें:')}</strong> {t('Fill in the title, location, description and action before saving.', 'सहेजने से पहले शीर्षक, स्थान, विवरण और कार्रवाई भरें।')}
            </p>
          )}
          {saved && <Notice tone="ok">{t('Saved. It is listed under Checks.', 'सहेजा गया। यह “जाँचें” में दिखेगा।')}</Notice>}
        </>
      )}
    </DraftDialog>
  );
}
