import { useRef } from 'react';
import { ApiFailure } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { Button } from '../kit/Button';
import { Notice } from '../kit/Notice';
import './project.css';

export interface ReaderStartProps {
  /** No AI model is connected: there is nothing to upload to. */
  noModel: boolean;
  /** A drawing is being read. */
  busy: boolean;
  /** The seconds that have passed since the reading began, counted by the page. */
  seconds: number;
  /** What went wrong with the last reading. An ApiFailure is shown in the server's own words; anything else is thrown. */
  failure?: unknown;
  /** The sheet that was read, once there is one. */
  sheet?: { url: string; pdf: boolean };
  onFile: (file: File) => void;
  onSample: () => void;
  sampleFailed: boolean;
}

/** The way in to the reader: the upload sentence with its two buttons, or the line that says no model is connected; once a sheet was read, the sheet. */
export function ReaderStart({ noModel, busy, seconds, failure, sheet, onFile, onSample, sampleFailed }: ReaderStartProps) {
  const { t } = useT();
  const input = useRef<HTMLInputElement>(null);
  if (failure !== undefined && !(failure instanceof ApiFailure)) throw failure;

  if (sheet) {
    const words = t('The column layout plan that was read.', 'कॉलम लेआउट प्लान, जो पढ़ा गया।');
    return sheet.pdf ? <iframe className="rd-sheet rd-sheet--pdf" src={sheet.url} title={words} /> : <img className="rd-sheet" src={sheet.url} alt={words} />;
  }

  if (noModel) {
    return (
      <div className="rd-start">
        <Notice>{t('No AI model is connected: type the values in.', 'कोई AI मॉडल नहीं जुड़ा है: वैल्यू टाइप करें।')}</Notice>
      </div>
    );
  }

  return (
    <div className="rd-start">
      <p>{t('Upload the column layout plan (photo, scan or PDF) or type the values. Sizes in mm.', 'कॉलम लेआउट प्लान अपलोड करें (फ़ोटो, स्कैन या PDF) या वैल्यू टाइप करें। नाप mm में।')}</p>
      <div className="rd-start-act">
        <label
          className="btn rd-upload"
          tabIndex={0}
          aria-disabled={busy || undefined}
          onKeyDown={(e) => {
            if (busy || (e.key !== 'Enter' && e.key !== ' ')) return;
            e.preventDefault();
            input.current?.click();
          }}
        >
          {busy ? t('Reading the drawing…', 'ड्रॉइंग पढ़ी जा रही है…') : t('Upload a drawing', 'ड्रॉइंग अपलोड करें')}
          {busy ? <small>{seconds} s</small> : null}
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            hidden
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onFile(file);
            }}
          />
        </label>
        <Button kind="paper" onClick={onSample}>
          {t('Get a sample drawing', 'सैंपल ड्रॉइंग लें')}
        </Button>
      </div>
      {failure instanceof ApiFailure ? (
        failure.status === 0 ? (
          <Notice alert>{t('No connection.', 'कनेक्शन नहीं है।')}</Notice>
        ) : (
          <Notice alert>
            <span lang="en">{failure.message}</span>
          </Notice>
        )
      ) : null}
      {sampleFailed ? <Notice alert>{t('The sample could not be made.', 'नमूना नहीं बन सका।')}</Notice> : null}
    </div>
  );
}
