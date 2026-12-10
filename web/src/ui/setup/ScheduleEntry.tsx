import { Fragment, type CSSProperties, type Ref } from 'react';
import type { BuildingElement } from '../../../../shared/types';
import { useT } from '../../lib/i18n';
import { Link } from '../../lib/router';
import { SectionDrawing } from '../draw/SectionDrawing';
import { HATCH, Pictogram, Plate, Row, Rows, cx } from '../kit';
import '../model.css';
import { SYMBOL_WORDS, entryRows, entrySig, lastMark, propLabel, terms, valueText, type LastCheck } from './element';

/** The swatch that leads a symbol row: the concrete hatch, or the bar with its ribs. */
function Swatch({ kind }: { kind: 'Concrete' | 'Steel' }) {
  return (
    <svg className="sw" viewBox="0 0 32 24" aria-hidden="true" focusable="false">
      {kind === 'Concrete' ? (
        <rect className="sw-box" x={1.25} y={2.25} width={29.5} height={19.5} fill={HATCH.concrete} />
      ) : (
        <>
          <path className="sw-bar" d="M1 12h30" />
          <path className="sw-rib" d="M6 8l3 8M13 8l3 8M20 8l3 8M27 8l3 8" />
        </>
      )}
    </svg>
  );
}

/**
 * The schedule entry of a part (S5): its dimensioned section, the last check as a plate, the two grades led by
 * their symbols, then the ruled rows. A part of the same kind changes only its values, in place; a part of another
 * kind is a new entry, drawn again.
 */
export function ScheduleEntry(props: {
  element: BuildingElement;
  last: LastCheck;
  /** the corner the leader of the model ends on: the top left of the side column, where the plate stands */
  anchor?: Ref<HTMLDivElement>;
  /** draw the entry in: the section's lines, then the rows by a wipe; false: it stands at once */
  animate?: boolean;
  /** ms before the drawing starts (in the cue the leader lands first) */
  delay?: number;
  /** where the plate of the last check leads: the check's page */
  checkPath?: string;
}) {
  const { element, last, anchor, animate, delay, checkPath } = props;
  const { t, lang } = useT();
  const mark = lastMark(last);
  const { symbols, rows } = entryRows(element);
  const sig = entrySig(element, mark);
  const d = (ms: number): CSSProperties | undefined => (animate ? ({ '--d': `calc(var(--b, 0ms) + ${ms}ms)` } as CSSProperties) : undefined);
  const a = animate ? 'a-wipe-r' : undefined;

  let lastLine = null;
  if (mark) {
    const word = t(mark.word[0], mark.word[1]);
    const plate = <Plate n={mark.n} kind={mark.kind} />;
    lastLine = (
      <p className={cx('ent-last', a)} style={animate ? ({ ...d(0), '--t': '160ms' } as CSSProperties) : undefined}>
        <span className="sr">{t('Last check', 'पिछली जाँच')}</span>
        {checkPath ? (
          <Link className="ent-plate" to={checkPath} aria-label={`${mark.n}, ${word}`}>
            {plate}
          </Link>
        ) : (
          plate
        )}
        {mark.eye ? (
          <span className="seen">
            <Pictogram name="eye" label={t('Seen built. Position and size not checked.', 'बना दिखा। जगह और साइज़ की जाँच नहीं हुई।')} />
          </span>
        ) : null}
        <span className="t-title sw-in" key={word}>
          {word}
        </span>
      </p>
    );
  }

  const symbolRows = symbols.length ? (
    <Rows as="dl" className="ent-sym">
      {symbols.map((s, i) => (
        <Row
          key={s.key}
          className={a}
          style={d(150 + i * 25)}
          label={<Swatch kind={s.key} />}
          labelName={t(SYMBOL_WORDS[s.key][0], SYMBOL_WORDS[s.key][1])}
          value={
            <span className="sw-in" key={s.value}>
              {s.value}
            </span>
          }
        />
      ))}
    </Rows>
  ) : null;

  const ruledRows = rows.length ? (
    <Rows as="dl" className="ent-rows">
      {rows.map(([key, value], i) => {
        const shown = valueText(value, lang);
        return (
          <Row
            key={key}
            className={a}
            style={d(200 + i * 25)}
            label={propLabel(key, lang)}
            value={
              <span className="sw-in" key={shown}>
                {terms(shown).map((term, j) => (
                  <Fragment key={j}>
                    {j > 0 ? ' ' : null}
                    <span className="nw">{term}</span>
                  </Fragment>
                ))}
              </span>
            }
          />
        );
      })}
    </Rows>
  ) : null;

  return (
    <div className="ent" key={sig} style={{ '--b': `${delay ?? 0}ms` } as CSSProperties}>
      <div className="ent-top">
        <SectionDrawing element={element} animate={Boolean(animate)} />
        <div className="ent-side" ref={anchor}>
          {lastLine}
          {symbolRows}
        </div>
      </div>
      {ruledRows}
    </div>
  );
}
