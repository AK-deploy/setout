import { useRef } from 'react';
import { useT } from '../../lib/i18n';
import { cx, Pictogram } from '../kit';
import { WaitString } from '../draw/WaitString';
import '../model.css';

/**
 * The two cells of the model page's action row: the question field (a writing rule, no placeholder, a caret
 * tick while it is empty) and the send key (a paper cell set aside until there is a question, inked after).
 */
export function AskRow(props: {
  value: string;
  onChange: (value: string) => void;
  onAsk: () => void;
  /** a question is out: the key cannot send and the wait's string is drawn */
  busy?: boolean;
}) {
  const { t } = useT();
  const input = useRef<HTMLInputElement>(null);
  const ready = props.value.trim().length >= 2 && !props.busy;
  return (
    <>
      <label className={cx('ask', props.value === '' && 'is-empty')}>
        <span className="sr">{t('Ask about this part', 'इस हिस्से के बारे में पूछें')}</span>
        <span className="ask-in">
          <input
            ref={input}
            className="fld"
            type="text"
            autoComplete="off"
            enterKeyHint="send"
            maxLength={300}
            value={props.value}
            onChange={(e) => props.onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (ready) props.onAsk();
              }
            }}
          />
        </span>
        {props.busy ? (
          <span className="ask-wait">
            <WaitString />
          </span>
        ) : null}
        <span className="sr" role="status">
          {props.busy ? t('Asking…', 'पूछ रहे हैं…') : ''}
        </span>
      </label>
      <button
        type="button"
        className={cx('key', 'send', ready && 'key--ink')}
        aria-disabled={ready ? undefined : true}
        aria-label={t('Ask', 'पूछें')}
        onClick={() => (ready ? props.onAsk() : input.current?.focus())}
      >
        <span className="qk">
          <Pictogram name="query" />
        </span>
      </button>
    </>
  );
}
