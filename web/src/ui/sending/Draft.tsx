import { useEffect, useRef, useState } from 'react';
import type { ModelFailure } from '../../../../shared/api';
import { CREW_LANGUAGES, languageLabel } from '../../../../shared/languages';
import { WORDS } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { remember } from '../../lib/session';
import { Key, Message, Notice, copyText, whatsappLink } from '../kit';
import './sheet.css';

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

/** Edit, then Done: the one small key above the message. */
export function EditKey({ editing, onToggle }: { editing: boolean; onToggle: () => void }) {
  const { t } = useT();
  return (
    <div className="sd-bar">
      <button type="button" className="key key--tool" aria-pressed={editing} onClick={onToggle}>
        <span>{editing ? t('Done', 'हो गया') : t('Edit', 'एडिट करें')}</span>
      </button>
    </div>
  );
}

/** Why the model gave no answer, when it gave none: the server's own sentence. Nothing when it answered; never the model's name. */
export function DraftNote({ failure }: { failure?: ModelFailure }) {
  return failure ? (
    <Notice>
      <span lang="en">{failure.message}</span>
    </Notice>
  ) : null;
}

/** One native select of the twelve crew languages, as a field with a writing rule. */
export function CrewLanguage({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  const { t } = useT();
  return (
    <label className="fldl">
      <span className="lab">{t('Crew language', 'क्रू की भाषा')}</span>
      <select
        className="fld"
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
    </label>
  );
}

/** The two keys of a message's title block: Copy on paper, Send inked and last. Send opens WhatsApp with the text, in a new tab; 'Copied' is said only after the clipboard took the text. Give them to `TitleBlock` as its children. */
export function SendKeys({ text, onOpened }: { text: string; onOpened?: () => void }) {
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
    <>
      <Key onClick={copy}>{copied ? t('Copied', 'कॉपी हो गया') : w(WORDS.copy)}</Key>
      <Key kind="ink" href={whatsappLink(text)} target="_blank" onClick={onOpened}>
        {t('Send', 'भेजें')}
      </Key>
      <p className="sr" aria-live="polite">
        {copied ? t('Copied', 'कॉपी हो गया') : ''}
      </p>
    </>
  );
}
