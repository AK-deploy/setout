import { useRef } from 'react';
import { ApiFailure } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { Key } from '../kit/Key';
import { Notice } from '../kit/Notice';
import { S8_WORDS } from './s8-words';
import { NEW_WORDS } from './words';

export interface ReadKeysProps {
  /** No AI model is connected: there is nothing to read a drawing with. */
  noModel: boolean;
  /** A drawing is being read. */
  busy: boolean;
  /** What went wrong with the last reading. An ApiFailure is shown in the server's own words; anything else is thrown. */
  failure?: unknown;
  onFile: (file: File) => void;
  onSample: () => void;
  sampleFailed: boolean;
}

/** The two ways to fill the drawing from a sheet: read one, or get the sample to read. Both are paper keys; the page's one inked key is the title block's. */
export function ReadKeys({ noModel, busy, failure, onFile, onSample, sampleFailed }: ReadKeysProps) {
  const { t } = useT();
  const input = useRef<HTMLInputElement>(null);
  if (failure !== undefined && !(failure instanceof ApiFailure)) throw failure;

  return (
    <>
      <div className="np-keys">
        <Key pictogram="read" disabled={noModel || busy} describedBy={noModel ? 'np-nomodel' : undefined} onClick={() => input.current?.click()}>
          {t(...S8_WORDS.read)}
        </Key>
        {noModel ? null : (
          <Key pictogram="plan" aria-label={t(...S8_WORDS.sampleName)} onClick={onSample}>
            {t(...S8_WORDS.sample)}
          </Key>
        )}
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          hidden
          disabled={busy || noModel}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onFile(file);
            // Cleared so that the same file can be read again.
            e.target.value = '';
          }}
        />
      </div>
      <p className="sr" role="status">
        {busy ? t(...S8_WORDS.reading) : ''}
      </p>
      {noModel ? (
        <p className="sr" id="np-nomodel">
          {t(...S8_WORDS.noModel)}
        </p>
      ) : null}
      {failure instanceof ApiFailure ? (
        failure.status === 0 ? (
          <Notice alert>{t(...NEW_WORDS.noConnection)}</Notice>
        ) : (
          <Notice alert>
            <span lang="en">{failure.message}</span>
          </Notice>
        )
      ) : null}
      {sampleFailed ? <Notice alert>{t(...S8_WORDS.sampleFailed)}</Notice> : null}
    </>
  );
}
