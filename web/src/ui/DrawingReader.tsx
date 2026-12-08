import { Fragment, type ReactNode, useEffect, useRef, useState } from 'react';
import { DEMO_SPEC } from '../../../shared/demo';
import { drawingSvg } from '../../../shared/drawing';
import type { FrameSpec } from '../../../shared/frame';
import { type DrawingReading, FIELD_KEYS, type FieldKey, type ReadField, type Trust } from '../../../shared/reading';
import { ApiFailure, api } from '../lib/api';
import { useT } from '../lib/i18n';
import { Provenance } from './Provenance';
import { StatusGlyph } from './Status';
import { Notice, rupees } from './bits';

/** Turn an SVG drawing into a PNG file and hand it to the browser to save. */
export async function downloadDrawing(spec: FrameSpec, title: string, place: string, filename: string): Promise<void> {
  const svg = drawingSvg(spec, { title, place });
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('The drawing could not be made.'));
      image.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = 2400;
    canvas.height = Math.round((2400 * image.height) / image.width);
    canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('The drawing could not be made.');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** What the reader returned for one drawing, and whether its values went into the draft form. */
export interface ReadResult {
  reading: DrawingReading;
  model: string;
  seconds: number;
  costInr: number;
  applied: boolean;
}

/**
 * Step 1: upload a drawing. The model reads; code checks each value against the text it was read from and the bays
 * against the overall dimension; the person confirms in step 2 before anything is saved. This part only reads and
 * hands the result up: the table that shows it is `ReadingTable`.
 */
export function DrawingUpload({ onResult, onApply }: { onResult: (result: ReadResult | undefined) => void; onApply: (values: Partial<Record<FieldKey, string>>, title: string) => void }) {
  const { t } = useT();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const read = async (file: File | undefined) => {
    if (!file || busy) return;
    setBusy(true);
    setError(undefined);
    onResult(undefined);
    try {
      const r = await api.readDrawing(file);
      const applied = r.reading.fields.length > 0;
      onResult({ ...r, applied });
      if (applied) onApply(Object.fromEntries(r.reading.fields.map((f) => [f.key, f.value])), r.reading.title);
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : t('The drawing could not be read.', 'ड्रॉइंग पढ़ी नहीं जा सकी।'));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <div className="reader" aria-label={t('Read a drawing', 'ड्रॉइंग पढ़ें')} role="group">
      <p>
        {t(
          'Upload a photo, scan or PDF of the column layout plan. The grid, sizes and grades are read off it and filled in below, each with the text it was read from. You check them before saving.',
          'कॉलम लेआउट प्लान की फ़ोटो, स्कैन या PDF अपलोड करें। ग्रिड, नाप और ग्रेड उससे पढ़कर नीचे भर दिए जाएँगे, हर एक के साथ वह लिखावट जिससे वह पढ़ा गया। सहेजने से पहले आप इन्हें जाँचते हैं।',
        )}
      </p>
      <div className="actions">
        <label className={`btn ghost${busy ? ' disabled' : ''}`}>
          {busy ? t('Reading the drawing…', 'ड्रॉइंग पढ़ी जा रही है…') : t('Upload a drawing', 'ड्रॉइंग अपलोड करें')}
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="visually-hidden" disabled={busy} onChange={(e) => read(e.target.files?.[0])} />
        </label>
        <button type="button" className="btn ghost" onClick={() => downloadDrawing(DEMO_SPEC, 'Shanti Residency · Block A', 'Baner, Pune', 'column-layout-sample.png').catch(() => setError(t('The sample could not be made.', 'नमूना नहीं बन सका।')))}>
          {t('Get a sample drawing to try', 'आज़माने के लिए नमूना ड्रॉइंग लें')}
        </button>
      </div>
      {busy && (
        <p className="fine" role="status">
          {t('This takes 10 to 40 seconds.', 'इसमें 10 से 40 सेकंड लगते हैं।')}
        </p>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}

/** One row of the reader table: a value read, or a field the drawing did not give. */
interface Row {
  key: FieldKey;
  field?: ReadField;
}

/** What a row can be marked as: the three words the reader already used, and two for what the person did. */
type Mark = Trust | 'typed' | 'corrected';

/** The stamp for how far a value can be trusted, each with its own glyph so it reads without colour. */
function TrustStamp({ mark }: { mark: Mark }) {
  const { t } = useT();
  const kind = { checked: 'as_designed', read: 'not_assessed', unsure: 'cannot_judge', typed: 'different', corrected: 'different' }[mark] as 'as_designed' | 'not_assessed' | 'cannot_judge' | 'different';
  const word = {
    checked: t('Checked by arithmetic', 'गणना से पुष्ट'),
    read: t('Read from the sheet', 'शीट से पढ़ा'),
    unsure: t('Check this', 'इसे जाँचें'),
    typed: t('Typed by you', 'आपने भरा'),
    corrected: t('Corrected by you', 'आपने सुधारा'),
  }[mark];
  return (
    <span className={`trust-stamp mark-${mark}`}>
      <StatusGlyph kind={kind} />
      <span className="status-word">{word}</span>
    </span>
  );
}

/** The quote with the text that matched the value wrapped in <mark>; the whole quote when no part of it can be told apart. */
function Quote({ readAs, value }: { readAs: string; value: string }) {
  const tokens = [...new Set(value.split(/[\s,]+/).filter(Boolean))];
  const whole = (tok: string) => new RegExp(`(?<![\\d.])${tok}(?!\\d)`);
  if (tokens.length === 0 || !tokens.every((tok) => /^\d+$/.test(tok) && whole(tok).test(readAs))) return <mark>{readAs}</mark>;
  const parts = readAs.split(new RegExp(`((?<![\\d.])(?:${tokens.join('|')})(?!\\d))`, 'g'));
  return (
    <>
      {parts.map((part, i) => (i % 2 === 1 ? <mark key={i}>{part}</mark> : <Fragment key={i}>{part}</Fragment>))}
    </>
  );
}

/**
 * Step 2: the values the reader found, as a table a person reviews. Underneath it is a real table (caption, `th scope`);
 * on a phone each row is a two-line ledger row, so nothing scrolls sideways. A value the reader could not read is the
 * literal `Not read`, never blank and never guessed. `Correct` edits the value in the draft form; nothing is saved
 * until the person presses the save button.
 */
export function ReadingTable({ result, onCorrect }: { result: ReadResult; onCorrect: (key: FieldKey, value: string) => void }) {
  const { t } = useT();
  const [editing, setEditing] = useState<FieldKey>();
  const [draft, setDraft] = useState('');
  const [edits, setEdits] = useState<Partial<Record<FieldKey, string>>>({});
  const backTo = useRef<FieldKey | undefined>(undefined);
  const buttons = useRef(new Map<FieldKey, HTMLButtonElement>());
  const field = useRef<HTMLInputElement>(null);

  // A new reading is a new table: nothing is carried over from the last one.
  useEffect(() => {
    setEdits({});
    setEditing(undefined);
  }, [result]);

  // The row you corrected is where you land again, so a long table never loses your place.
  useEffect(() => {
    if (editing) {
      field.current?.focus();
      field.current?.select();
    }
    else if (backTo.current) {
      buttons.current.get(backTo.current)?.focus();
      backTo.current = undefined;
    }
  }, [editing]);

  const name = (key: FieldKey): string =>
    ({
      baysX: t('Bay widths along the numbered grid', 'अंकों वाले ग्रिड की बे की चौड़ाई'),
      baysZ: t('Bay widths along the lettered grid', 'अक्षरों वाले ग्रिड की बे की चौड़ाई'),
      storeys: t('Number of storeys', 'मंज़िलों की संख्या'),
      storeyHeight: t('Floor to floor height', 'फ़र्श से फ़र्श की ऊँचाई'),
      plinth: t('Plinth height', 'प्लिंथ की ऊँचाई'),
      columnX: t('Column size along the numbered grid', 'अंकों वाले ग्रिड की दिशा में कॉलम का नाप'),
      columnZ: t('Column size along the lettered grid', 'अक्षरों वाले ग्रिड की दिशा में कॉलम का नाप'),
      beamWidth: t('Beam width', 'बीम की चौड़ाई'),
      beamDepth: t('Beam depth', 'बीम की गहराई'),
      slab: t('Slab thickness', 'स्लैब की मोटाई'),
      concreteGrade: t('Concrete grade', 'कंक्रीट का ग्रेड'),
      steelGrade: t('Steel grade', 'स्टील का ग्रेड'),
      columnBars: t('Column main bars', 'कॉलम की मुख्य छड़ें'),
    })[key];

  const read = new Map(result.reading.fields.map((f) => [f.key, f]));
  const rows: Row[] = FIELD_KEYS.filter((k) => read.has(k) || result.reading.missing.includes(k)).map((key) => ({ key, field: read.get(key) }));
  const isMm = (key: FieldKey) => !['storeys', 'concreteGrade', 'steelGrade', 'columnBars'].includes(key);

  const finish = (key: FieldKey, save: boolean) => {
    if (save) {
      const next = draft.trim();
      const was = edits[key] ?? read.get(key)?.value;
      if (next !== '' && next !== was) {
        setEdits((e) => ({ ...e, [key]: next }));
        onCorrect(key, next);
      }
    }
    backTo.current = key;
    setEditing(undefined);
  };

  const body = (row: Row, n: number): ReactNode => {
    const { key, field: f } = row;
    const mine = edits[key];
    const shown = mine ?? f?.value;
    const changed = f !== undefined && mine !== undefined && mine !== f.value;
    const mark: Mark = mine !== undefined ? (f ? 'corrected' : 'typed') : f ? f.trust : 'unsure';
    const label = name(key);
    return (
      <tr key={key} className={`rt-row mark-${mark}`}>
        <th scope="row" className="rt-name">
          <span className="rt-field">{label}</span>
        </th>
        <td className="rt-value">
          {editing === key ? (
            <div className="rt-edit">
              <input
                ref={field}
                className="mono"
                value={draft}
                inputMode={key === 'storeys' || key === 'plinth' ? 'numeric' : 'text'}
                autoComplete="off"
                aria-label={`${t('New value for', 'नया मान:')} ${label}`}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    finish(key, true);
                  }
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    finish(key, false);
                  }
                }}
              />
              {isMm(key) && <span className="rt-unit mono">mm</span>}
              <div className="rt-edit-actions">
                <button type="button" className="btn ghost" onClick={() => finish(key, true)}>
                  {t('Use this value', 'यह मान रखें')}
                  <span className="visually-hidden"> {label}</span>
                </button>
                <button type="button" className="btn ghost" onClick={() => finish(key, false)}>
                  {t('Leave it as it was', 'जैसा था वैसा रहने दें')}
                  <span className="visually-hidden"> {label}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="rt-line">
              <span className="rt-val">
                {shown === undefined ? (
                  <span className="rt-none">{t('Not read', 'पढ़ा नहीं गया')}</span>
                ) : changed && f ? (
                  <>
                    <span className="visually-hidden">{t('Was', 'पहले')} </span>
                    <del className="mono">{f.value}</del> <span className="visually-hidden">{t('Now', 'अब')} </span>
                    <ins className="mono">{shown}</ins>
                  </>
                ) : (
                  <span className="mono">{shown}</span>
                )}
                {shown !== undefined && isMm(key) && <span className="rt-unit mono"> mm</span>}
                {f && <span className="rt-ref mono"> [{n}]</span>}
              </span>
              <button
                type="button"
                className="btn ghost"
                aria-label={`${t('Correct', 'सुधारें')} ${label}`}
                ref={(el) => {
                  if (el) buttons.current.set(key, el);
                  else buttons.current.delete(key);
                }}
                onClick={() => {
                  setDraft(shown ?? '');
                  setEditing(key);
                }}
              >
                {t('Correct', 'सुधारें')}
              </button>
            </div>
          )}
          {f && (
            <p className="rt-quote">
              <span className="mono">[{n}]</span> {t('read from', 'यहाँ से पढ़ा')}: <span className="mono">“<Quote readAs={f.readAs} value={f.value} />”</span>
            </p>
          )}
          {f?.note && mine === undefined && <p className="rt-note">{f.note}</p>}
          {!f && mine === undefined && <p className="rt-note">{t('Not found on the drawing. Type it in.', 'ड्रॉइंग पर नहीं मिला। ख़ुद भरें।')}</p>}
        </td>
        <td className="rt-trust">
          <TrustStamp mark={mark} />
        </td>
      </tr>
    );
  };

  const needsEye = result.reading.needsReview;
  return (
    <div className="reading">
      {result.reading.fields.length === 0 ? (
        <Notice tone="warn">{result.reading.notes[0]}</Notice>
      ) : (
        <>
          <Notice tone={needsEye ? 'warn' : 'ok'}>
            {needsEye
              ? t('Some values need your eye before you save. They are marked “Check this”.', 'सहेजने से पहले कुछ मान आपको देखने होंगे। उन पर “इसे जाँचें” लिखा है।')
              : t('Every value was read cleanly and the grid adds up. Still compare it with the sheet.', 'हर मान साफ़ पढ़ा गया और ग्रिड का जोड़ मिलता है। फिर भी शीट से मिला लें।')}
            {result.applied ? ` ${t('The form below has been filled in.', 'नीचे का फ़ॉर्म भर दिया गया है।')}` : ''}
          </Notice>
          <div className="box rt-box">
            <table className="rt">
              <caption>{t('Values read from the drawing, each with the text it was read from', 'ड्रॉइंग से पढ़े गए मान, हर एक के साथ वह लिखावट जिससे वह पढ़ा गया')}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('Field', 'फ़ील्ड')}</th>
                  <th scope="col">{t('Value', 'मान')}</th>
                  <th scope="col">{t('Trust', 'भरोसा')}</th>
                </tr>
              </thead>
              <tbody>{rows.map((row, i) => body(row, i + 1))}</tbody>
            </table>
          </div>
        </>
      )}
      {result.reading.fields.length > 0 && result.reading.notes.map((n) => <p className="fine" key={n}>{n}</p>)}
      <Provenance label={t('Read by', 'पढ़ने वाला मॉडल')} value={`${result.model}, ${result.seconds} s, ${rupees(result.costInr)}`} />
      {result.reading.title ? <Provenance label={t('Title on the drawing', 'ड्रॉइंग पर शीर्षक')} value={result.reading.title} /> : null}
    </div>
  );
}
