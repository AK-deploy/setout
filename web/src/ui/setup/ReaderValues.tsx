import type { DrawingReading, FieldKey, ReadField } from '../../../../shared/reading';
import { useT } from '../../lib/i18n';
import { DimensionChain } from '../draw/DimensionChain';
import { Button } from '../kit/Button';
import { MM_FIELDS, type ReaderRow, chainOf, droppedChars, gridEnds, isClean, needed, readerRows } from './reader';
import { fieldLabel } from './words';
import './project.css';

export interface ReaderValuesProps {
  reading?: DrawingReading;
  values: Readonly<Record<FieldKey, string>>;
  confirmed: ReadonlySet<FieldKey>;
  onChange: (key: FieldKey, value: string) => void;
  onConfirm: (key: FieldKey) => void;
}

/** Fill the {names} of a sentence. A name with no figure is a mistake in the caller, not something to hide. */
function fill(text: string, figures: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (_all, name: string) => {
    const figure = figures[name];
    if (figure === undefined) throw new Error(`No figure for {${name}}.`);
    return String(figure);
  });
}

/** The characters a value was read from, the one the code dropped marked in red pen. The dots the reader joins bays with are shown as written. */
function Characters({ field }: { field: ReadField }) {
  const split = droppedChars(field);
  return (
    <span className="rd-q">
      <q className="rd-chars">
        {split ? (
          <>
            {split.kept}
            <b>{split.dropped}</b>
          </>
        ) : (
          field.readAs
        )}
      </q>
    </span>
  );
}

/** The list of the thirteen values: what was read, what code found in words, Confirm, and the marks. */
export function ReaderValues({ reading, values, confirmed, onChange, onConfirm }: ReaderValuesProps) {
  const { t } = useT();
  const rows = readerRows(reading);
  const ends = gridEnds(values.baysX, values.baysZ);
  const need = new Set<FieldKey>(needed(rows, values, confirmed));

  const found = (field: ReadField) => {
    const chain = chainOf(field);
    if (chain && chain.overall !== undefined && chain.gap !== 0) {
      const sum = `${chain.bays.join(' + ')} = ${chain.sum}`;
      const gap = Math.abs(chain.gap);
      const sentence =
        chain.gap > 0
          ? t('{sum}. The sheet prints {overall} overall, {gap} more.', '{sum}। शीट पर कुल {overall} छपा है, {gap} ज़्यादा।')
          : t('{sum}. The sheet prints {overall} overall, {gap} less.', '{sum}। शीट पर कुल {overall} छपा है, {gap} कम।');
      return (
        <div className="rd-open">
          <DimensionChain bays={chain.bays} overall={chain.overall} width={300} letters={field.key === 'baysZ'} sameWithin={chain.sameWithin} />
          <p>{fill(sentence, { sum, overall: chain.overall, gap })}</p>
        </div>
      );
    }
    if (field.said !== undefined) {
      const sentence = t('The model said {said}; the characters it quoted say {quoted}. Using {quoted}.', 'मॉडल ने {said} कहा; उसके बताए अक्षर {quoted} कहते हैं। {quoted} लिया गया।');
      return <p className="rd-say">{fill(sentence, { said: field.said, quoted: field.value })}</p>;
    }
    if (field.note) {
      return (
        <p className="rd-say" lang="en">
          {field.note}
        </p>
      );
    }
    return null;
  };

  const row = (r: ReaderRow) => {
    const { key, kind, field } = r;
    const value = values[key];
    const label = t(...fieldLabel(key, ends));
    const needsPerson = need.has(key);
    const mm = MM_FIELDS.has(key);
    const loud = kind === 'loud' || kind === 'none';
    const classes = ['rd-row', loud ? 'loud' : '', kind === 'form' ? 'form' : ''].filter(Boolean).join(' ');
    return (
      <div key={key} className={classes} data-key={key} data-need={needsPerson ? '' : undefined}>
        <span className="rd-label">
          {kind === 'loud' && needsPerson ? <i className="mark" /> : null}
          {kind === 'none' && value.trim() === '' ? <i className="mark mark--none" /> : null}
          {label}
        </span>
        <span className="rd-val">
          <input
            type="text"
            name={key}
            value={value}
            aria-label={label}
            inputMode={mm && key !== 'baysX' && key !== 'baysZ' ? 'numeric' : 'text'}
            autoComplete="off"
            onChange={(e) => onChange(key, e.target.value)}
          />
          {mm ? <span className="rd-unit">mm</span> : null}
        </span>
        {kind === 'none' ? (
          <span className="rd-note">
            {value.trim() === '' ? t('Not read: type it in', 'पढ़ा नहीं गया: टाइप करें') : <span className="rd-done">{t('Typed by you', 'आपने भरा')}</span>}
          </span>
        ) : null}
        {kind === 'loud' || kind === 'quiet' ? (field ? <Characters field={field} /> : null) : null}
        {kind === 'loud' ? (
          <span className="rd-act1">
            {confirmed.has(key) ? (
              <span className="rd-done">{t('Confirmed in this browser', 'इस ब्राउज़र से पुष्टि हुई')}</span>
            ) : (
              <Button kind="paper" className="rd-confirm" onClick={() => onConfirm(key)}>
                {t('Confirm', 'पुष्टि करें')}
              </Button>
            )}
          </span>
        ) : null}
      </div>
    );
  };

  const closed = reading && isClean(reading) ? (['baysX', 'baysZ'] as const).map((key) => ({ key, field: reading.fields.find((f) => f.key === key) })) : [];

  return (
    <div className="rd-list">
      {rows.loud.map((r) => (
        <div key={r.key}>
          {row(r)}
          {r.field ? found(r.field) : null}
        </div>
      ))}
      {rows.none.map(row)}
      {closed.length > 0 ? (
        <div className="rd-chains">
          {closed.map(({ key, field }) => {
            const chain = field ? chainOf(field) : undefined;
            return chain && chain.overall !== undefined ? (
              <DimensionChain key={key} bays={chain.bays} overall={chain.overall} width={key === 'baysX' ? 310 : 234} letters={key === 'baysZ'} sameWithin={chain.sameWithin} />
            ) : null;
          })}
        </div>
      ) : null}
      {rows.checked.length > 0 ? <h2 className="rd-group">{t('Checked by arithmetic', 'जोड़ से जाँचा गया')}</h2> : null}
      {rows.checked.map(row)}
      {rows.read.length > 0 ? <h2 className="rd-group">{t('Read from the sheet', 'शीट से पढ़ा गया')}</h2> : null}
      {rows.read.map(row)}
      {rows.form.map(row)}
      {(reading?.notes ?? []).map((note, i) => (
        <p key={i} className="rd-say" lang="en">
          {note}
        </p>
      ))}
    </div>
  );
}
