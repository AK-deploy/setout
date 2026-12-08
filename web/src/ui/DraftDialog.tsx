import { type ReactNode, useEffect, useId, useRef } from 'react';
import { CREW_LANGUAGES } from '../../../shared/languages';
import { useT } from '../lib/i18n';

/**
 * The dialogs of a check as drafts (docs/DESIGN.md 4.15, K23). They stay on the native <dialog> opened with
 * showModal(), so the focus trap and Escape come from the browser. The look is a draft on a card ground: 2 px ink
 * border, radius 4, no shadow, a plain backdrop; a header with the title and an outlined "Draft" stamp; a body that
 * scrolls; and a footer that stays in view with the one primary (56 px) and the secondary actions (48 px), Close last.
 *
 *   <DraftDialog title onClose footer wide?>   `footer` is the row of actions, Close included, so a screen decides which
 *                                              action is the primary. Pressing the backdrop closes it.
 *   <DraftNote strip>text</DraftNote>          an honesty sentence of the draft (a template, not the model; a draft to
 *                                              edit) as one ruled stamp row in the body, never a toast.
 *   <LanguageChips label value onChange />     the twelve crew languages as a chip row, native-script name first.
 *   <CountedField ...>                         a labelled textarea with a mono "n / max" character count under it.
 */
export function DraftDialog({ title, onClose, footer, children, wide }: { title: string; onClose: () => void; footer: ReactNode; children: ReactNode; wide?: boolean }) {
  const { t } = useT();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} className={`draft-dialog${wide ? ' wide' : ''}`} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()} aria-label={title}>
      <header className="draft-head">
        <h2>{title}</h2>
        <span className="draft-stamp">
          <span className="draft-stamp-mark" aria-hidden="true" />
          {t('Draft', 'मसौदा')}
        </span>
      </header>
      <div className="draft-body">{children}</div>
      <footer className="draft-foot">{footer}</footer>
    </dialog>
  );
}

/** One sentence about the draft, in a ruled stamp row: the strip is hatched when the words were not written by the model. */
export function DraftNote({ strip = 'empty', children }: { strip?: 'hatch' | 'empty'; children: ReactNode }) {
  return (
    <div className="stamp draft-note">
      <p className={`stamp-row strip-${strip}`}>
        <span className="stamp-strip" aria-hidden="true" />
        <span className="stamp-mark" aria-hidden="true" />
        <span className="stamp-text">{children}</span>
      </p>
    </div>
  );
}

/**
 * The language of a draft as a row of chips. Each chip shows the language in its own script first and its English name
 * after it. The twelve names are drawn with the system fonts of the phone: Plex covers Latin and Devanagari only, and
 * every phone and laptop this app targets ships fonts for the other scripts, so no extra font package is loaded.
 */
export function LanguageChips({ label, value, onChange }: { label: string; value: string; onChange: (code: string) => void }) {
  const id = useId();
  return (
    <div className="field chips-field" role="group" aria-labelledby={id}>
      <span id={id}>{label}</span>
      <div className="chips-row">
        {CREW_LANGUAGES.map((l) => (
          <button key={l.code} type="button" className="chip-btn" aria-pressed={value === l.code} onClick={() => onChange(l.code)}>
            <span className="chip-native" lang={l.code}>
              {l.native}
            </span>
            {l.native !== l.name ? <span className="chip-en">{l.name}</span> : null}
          </button>
        ))}
      </div>
    </div>
  );
}

/** A labelled multi-line field with a mono character count under it, linked with aria-describedby. */
export function CountedField({ label, value, max, rows, onChange }: { label: string; value: string; max: number; rows: number; onChange: (value: string) => void }) {
  const { t } = useT();
  const id = useId();
  return (
    <div className="field counted">
      <label htmlFor={id}>{label}</label>
      <textarea id={id} value={value} onChange={(e) => onChange(e.target.value)} rows={rows} maxLength={max} aria-describedby={`${id}-count`} />
      <span className="field-count" id={`${id}-count`}>
        <span className="mono">
          {value.length} / {max}
        </span>{' '}
        {t('characters', 'अक्षर')}
      </span>
    </div>
  );
}
