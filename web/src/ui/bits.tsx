import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { Finding, FindingStatus } from '../../../shared/findings';
import { api } from '../lib/api';
import { useT } from '../lib/i18n';
import { ConfidenceMeter } from './ConfidenceMeter';
import { LoadingSheet } from './States';
import { SeverityBox, Status } from './Status';

export { STATUS_HI, SEVERITY_TEXT, useStatusText } from './status-words';

// Names the screens used before the Field Ledger components existed. They draw the new components and are deleted
// once every screen imports Status, SeverityBox and ConfidenceMeter directly.
export function StatusChip({ status }: { status: FindingStatus }) {
  return <Status kind={status} />;
}
export const SeverityChip = SeverityBox;
export const Confidence = ConfidenceMeter;

/**
 * The colours painted onto 3D elements and the boxes drawn over a picture when a finding is shown. They are kept out
 * of the UI tokens on purpose (docs/DESIGN.md section 9): the scene is not part of the design, and the numbered marker
 * and the corner frame are what carry the signal, not the paint. `different` is the one token blue, not a magenta.
 */
export const STATUS_SCENE: Record<FindingStatus, string> = {
  as_designed: '#15803d',
  missing: '#dc2626',
  shifted: '#ea580c',
  different: '#1e3a8a',
  cannot_judge: '#a16207',
  not_assessed: '#64748b',
};
/** The old name of STATUS_SCENE. */
export const STATUS_COLOUR = STATUS_SCENE;

export function offsetText(f: Finding, t: (en: string, hi: string) => string): string {
  if (f.status !== 'shifted' || !f.offsetCm) return '';
  const dir: Record<string, [string, string]> = {
    left: ['to the left', 'बाईं ओर'],
    right: ['to the right', 'दाईं ओर'],
    up: ['higher', 'ऊपर'],
    down: ['lower', 'नीचे'],
    nearer: ['nearer the camera', 'कैमरे की ओर'],
    farther: ['farther from the camera', 'कैमरे से दूर'],
  };
  const d = f.direction ? dir[f.direction] : undefined;
  return t(`About ${f.offsetCm} cm ${d ? d[0] : 'off'}`, `लगभग ${f.offsetCm} सेमी ${d ? d[1] : 'हटा हुआ'}`);
}

/** A picture stored with a check. It is fetched with the session header, so a plain <img src> cannot load it. */
export function useStoredImage(path: string | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!path) return;
    let alive = true;
    let made: string | undefined;
    api
      .image(path)
      .then((u) => {
        made = u;
        if (alive) setUrl(u);
        else URL.revokeObjectURL(u);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
      setUrl(undefined);
    };
  }, [path]);
  return url;
}

/** A picture with the evidence boxes of findings drawn over it. */
export function Evidence({ src, findings, active, onPick, alt }: { src: string | undefined; findings: Finding[]; active?: number | undefined; onPick?: (n: number) => void; alt: string }) {
  if (!src)
    return (
      <div className="evidence loading">
        <LoadingSheet compact rows={2} />
      </div>
    );
  return (
    <div className="evidence">
      <img src={src} alt={alt} />
      {findings.map((f) => {
        if (!f.box) return null;
        const [l, t, r, b] = f.box;
        return (
          <button
            key={f.n}
            type="button"
            className={`evidence-box${active === f.n ? ' active' : ''}${t < 0.07 ? ' low-label' : ''}`}
            style={{ left: `${l * 100}%`, top: `${t * 100}%`, width: `${(r - l) * 100}%`, height: `${(b - t) * 100}%`, borderColor: STATUS_SCENE[f.status] }}
            onClick={() => onPick?.(f.n)}
            aria-label={`${f.n}: ${f.label}`}
          >
            <span style={{ background: STATUS_SCENE[f.status] }}>{f.n}</span>
          </button>
        );
      })}
    </div>
  );
}

/** A modal dialog on the native element, so focus trapping and Escape come from the browser. */
export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} className={`dialog${wide ? ' wide' : ''}`} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <header>
        <h2>{title}</h2>
        <button type="button" className="icon" onClick={onClose} aria-label="Close">
          ×
        </button>
      </header>
      <div className="dialog-body">{children}</div>
    </dialog>
  );
}

type NoticeTone = 'info' | 'warn' | 'error' | 'ok';

const NOTICE_GLYPH: Record<NoticeTone, ReactNode> = {
  info: (
    <>
      <circle cx="10" cy="10" r="8.5" />
      <path d="M10 9v5.5M10 5.8v.1" strokeLinecap="round" />
    </>
  ),
  warn: (
    <>
      <path d="M10 2.2L18.5 17H1.5z" />
      <path d="M10 7.8v4.4M10 14.4v.1" strokeLinecap="round" />
    </>
  ),
  error: (
    <>
      <rect x="2" y="2" width="16" height="16" />
      <path d="M10 6v5M10 13.7v.1" strokeLinecap="round" />
    </>
  ),
  ok: (
    <>
      <circle cx="10" cy="10" r="8.5" />
      <path d="M5.8 10.3l2.8 2.8 5.6-6.2" />
    </>
  ),
};

/**
 * A full-width outlined box with a glyph and a word, in the normal flow and never dismissed (docs/DESIGN.md 4.3).
 * The tone is a left rule, a glyph and a leading word, so it never depends on colour alone.
 */
export function Notice({ tone = 'info', children }: { tone?: NoticeTone; children: ReactNode }) {
  const { t } = useT();
  const word = { info: t('Note', 'ध्यान दें'), warn: t('Check this', 'इसे देखें'), error: t('Problem', 'समस्या'), ok: t('OK', 'ठीक है') }[tone];
  return (
    <div className={`notice ${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <svg className="glyph" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="miter" aria-hidden="true" focusable="false">
        {NOTICE_GLYPH[tone]}
      </svg>
      <div className="notice-body">
        <strong className="notice-word">{word}:</strong> {children}
      </div>
    </div>
  );
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** A WhatsApp share link. Site teams in India run on WhatsApp groups, so this is the export that gets used. */
export function whatsappLink(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function rupees(value: number): string {
  return `₹${value < 10 ? value.toFixed(2) : Math.round(value).toLocaleString('en-IN')}`;
}
