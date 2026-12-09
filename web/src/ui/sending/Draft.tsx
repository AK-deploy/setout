import { useEffect, useRef, useState } from 'react';
import type { ModelFailure } from '../../../../shared/api';
import { CREW_LANGUAGES, languageLabel } from '../../../../shared/languages';
import { WORDS } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { remember } from '../../lib/session';
import { Button, Field, FootBand, Message, copyText, whatsappLink } from '../kit';
import './sending.css';

/** The text of the message: the drafted one, or the person's own once they edited it. An emptied field is no edit: the draft comes back. */
export function useDraftText(composed: string): { text: string; editing: boolean; edited: boolean; value: string; setValue: (value: string) => void; toggle: () => void } {
  const [edit, setEdit] = useState<string | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');

  const toggle = () => {
    if (!editing) {
      setValue(edit ?? composed);
      setEditing(true);
      return;
    }
    setEditing(false);
    setEdit(value.trim() === '' || value === composed ? undefined : value);
  };

  return { text: editing ? value : (edit ?? composed), editing, edited: edit !== undefined, value, setValue, toggle };
}

export function EditButton(props: { editing: boolean; onToggle: () => void }) {
  const { editing, onToggle } = props;
  const { t } = useT();
  return (
    <button type="button" className="btn-text" aria-pressed={editing} onClick={onToggle}>
      {editing ? t('Done', 'हो गया') : t('Edit', 'एडिट करें')}
    </button>
  );
}

/** The message as one field, read first and edited on request. It holds exactly the text that is sent. */
export function DraftField(props: { text: string; lang: string; label: string; editing: boolean; value: string; onChange: (value: string) => void }) {
  const { text, lang, label, editing, value, onChange } = props;
  return (
    <Message field>
      {editing ? (
        <textarea className="sd-edit" lang={lang} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} autoFocus />
      ) : (
        <p className="msg-text sd-text" lang={lang}>
          {text}
        </p>
      )}
    </Message>
  );
}

/** Who wrote the message, and, when the model gave no answer, why. */
export function WrittenBy(props: { by: 'model' | 'template'; model: string; failure?: ModelFailure }) {
  const { by, model, failure } = props;
  const { t } = useT();
  return (
    <div className="sd-under">
      <p>{by === 'template' ? t('Fixed template, not written by a model.', 'तय टेम्पलेट, किसी मॉडल ने नहीं लिखा।') : model}</p>
      {failure ? <p lang="en">{failure.message}</p> : null}
    </div>
  );
}

/** One native select of the twelve crew languages. */
export function CrewLanguageField(props: { value: string; onChange: (code: string) => void }) {
  const { value, onChange } = props;
  const { t } = useT();
  return (
    <Field label={t('Crew language', 'क्रू की भाषा')}>
      <select
        name="crew"
        value={value}
        onChange={(e) => {
          remember('crewLanguage', e.target.value);
          onChange(e.target.value);
        }}
      >
        {CREW_LANGUAGES.map((l) => (
          <option key={l.code} value={l.code} lang={l.code}>
            {languageLabel(l)}
          </option>
        ))}
      </select>
    </Field>
  );
}

/** Send on WhatsApp and Copy. "Copied" is said only after the clipboard took the text. */
export function SendFoot(props: { text: string; onOpened?: () => void }) {
  const { text, onOpened } = props;
  const { t, w } = useT();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    if (!(await copyText(text))) return;
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);
  };

  return (
    <FootBand
      className="sd-foot"
      after={w(WORDS.nothingSent)}
      main={
        <Button href={whatsappLink(text)} target="_blank" onClick={onOpened}>
          {w(WORDS.sendWhatsApp)}
        </Button>
      }
      other={
        <Button kind="alt" onClick={copy}>
          {copied ? t('Copied', 'कॉपी हो गया') : w(WORDS.copy)}
        </Button>
      }
    >
      <p className="sd-live" aria-live="polite">
        {copied ? t('Copied', 'कॉपी हो गया') : ''}
      </p>
    </FootBand>
  );
}
