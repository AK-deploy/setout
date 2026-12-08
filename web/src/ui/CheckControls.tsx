import { useEffect, useId, useState } from 'react';
import { storeyName } from '../../../shared/types';
import type { Project } from '../../../shared/types';
import { SCOPES, type Scope } from '../../../shared/check/marks';
import type { Stage } from '../check/run';
import { useT } from '../lib/i18n';

const SCOPE_HI: Record<string, string> = {
  auto: 'दिख रहा सब कुछ',
  structure: 'ढाँचा (कॉलम, बीम, स्लैब)',
  safety: 'सुरक्षा और अस्थायी काम',
  masonry: 'ईंट का काम और छज्जे',
};

export function scopeLabel(scope: Scope, t: (en: string, hi: string) => string): string {
  return t(scope.label, SCOPE_HI[scope.id] ?? scope.label);
}

export function storeyLabel(storey: number | 'all', t: (en: string, hi: string) => string): string {
  return storey === 'all' ? t('All floors', 'सभी मंज़िलें') : storeyName(storey).replace(/^./, (c) => c.toUpperCase());
}

/**
 * "What to check" and "Floor" as one ruled summary row with a 48 px Change button (docs/DESIGN.md 5, K14). Press
 * Change and the two selects open under it, one to a line so "Everything in view" is never clipped; press it again
 * (the button says Done) and they close. The summary line always shows what is chosen, so nothing is hidden.
 */
export function CheckOptions({ project, scope, storey, onScope, onStorey, disabled }: { project: Project; scope: Scope; storey: number | 'all'; onScope: (s: Scope) => void; onStorey: (s: number | 'all') => void; disabled?: boolean }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="options-row">
      <div className="options-summary">
        <p className="options-text">
          <span className="options-label">{t('What to check', 'क्या जाँचना है')}:</span> {scopeLabel(scope, t)}
          <br />
          <span className="options-label">{t('Floor', 'मंज़िल')}:</span> {storeyLabel(storey, t)}
        </p>
        <button type="button" className="btn ghost" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
          {open ? t('Done', 'हो गया') : t('Change', 'बदलें')}
        </button>
      </div>
      <div id={id} className="options-pick" hidden={!open}>
        <ScopePicker project={project} scope={scope} storey={storey} onScope={onScope} onStorey={onStorey} disabled={disabled} />
      </div>
    </div>
  );
}

export function ScopePicker({ project, scope, storey, onScope, onStorey, disabled }: { project: Project; scope: Scope; storey: number | 'all'; onScope: (s: Scope) => void; onStorey: (s: number | 'all') => void; disabled?: boolean }) {
  const { t } = useT();
  const storeys = [...new Set(project.elements.map((e) => e.storey))].sort((a, b) => a - b);
  return (
    <div className="scope-pick">
      <label className="field">
        <span>{t('What to check', 'क्या जाँचना है')}</span>
        <select value={scope.id} disabled={disabled} onChange={(e) => onScope(SCOPES.find((s) => s.id === e.target.value) ?? scope)}>
          {SCOPES.map((s) => (
            <option key={s.id} value={s.id}>
              {t(s.label, SCOPE_HI[s.id] ?? s.label)}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>{t('Floor', 'मंज़िल')}</span>
        <select value={String(storey)} disabled={disabled} onChange={(e) => onStorey(e.target.value === 'all' ? 'all' : Number(e.target.value))}>
          <option value="all">{t('All floors', 'सभी मंज़िलें')}</option>
          {storeys.map((s) => (
            <option key={s} value={s}>
              {storeyName(s).replace(/^./, (c) => c.toUpperCase())}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

/** What a running check is doing, with the seconds so far. A check takes long enough that silence reads as a hang. */
export function Progress({ stage, marks }: { stage: Stage; marks: number }) {
  const { t } = useT();
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const id = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 500);
    return () => clearInterval(id);
  }, []);
  const steps: [Stage, string][] = [
    ['pictures', t(`Found ${marks} elements of the drawing in this view`, `इस दृश्य में ड्रॉइंग के ${marks} हिस्से मिले`)],
    ['upload', t('The model is judging each element on its own close-up, then looking again, wider, at anything it flagged', 'मॉडल हर हिस्से को उसकी अपनी क़रीबी तस्वीर पर जाँच रहा है, फिर संदिग्ध हिस्सों को चौड़े दृश्य में दोबारा देखेगा')],
  ];
  const at = stage === 'pictures' ? 0 : 1;
  return (
    <div className="progress" role="status" aria-live="polite">
      <ol>
        {steps.map(([key, text], i) => (
          <li key={key} className={i < at ? 'done' : i === at ? 'doing' : ''}>
            {text}
          </li>
        ))}
      </ol>
      <p className="fine">
        {t(`${seconds} s. A check of a full view usually takes 20 to 60 seconds.`, `${seconds} से.। पूरे दृश्य की जाँच में आम तौर पर 20 से 60 सेकंड लगते हैं।`)}
      </p>
    </div>
  );
}
