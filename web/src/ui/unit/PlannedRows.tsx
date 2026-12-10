import { Link } from '../../lib/router';
import { useT } from '../../lib/i18n';
import { Pictogram, Row, Rows, Tag } from '../kit';
import { EndMark } from './AnswerHead';
import './answer.css';
import type { UnitRow } from './rows';

/** The red arrow of the drawing: the unit goes there. */
const ARROW = (
  <svg className="rarr" viewBox="0 0 24 16" aria-hidden="true" focusable="false">
    <path className="r" d="M1 8h13" />
    <path className="rs" d="M24 8l-10 -5.5v11z" />
  </svg>
);

/**
 * What is planned, as ruled rows: a pictogram leads each row, then its tag, its words and a figure, and a tick or a cross ends it.
 * The word of a pictogram and the product's own sentence are for a screen reader.
 */
export function PlannedRows({ rows }: { rows: readonly UnitRow[] }) {
  const { t, w } = useT();
  if (rows.length === 0) return null;
  return (
    <Rows as="dl" className="u-rows">
      {rows.map((r) => {
        const words = r.words ? <span className={r.pen ? 'pen' : undefined}>{t(...r.words)}</span> : null;
        const value = (
          <>
            {r.tag ? (
              <span className="tgc">
                <Tag>{r.tag}</Tag>
              </span>
            ) : null}
            {words && r.to ? (
              <Link className="u-link" to={r.to}>
                {words}
              </Link>
            ) : (
              words
            )}
            {r.fig ? <span className="fig">{t(...r.fig)}</span> : null}
            {r.said ? <span className="sr">{w(r.said)}</span> : null}
          </>
        );
        return (
          <Row
            key={r.key}
            label={
              <>
                <span className="ic">
                  <Pictogram name={r.icon} />
                </span>
                {r.arrow ? ARROW : null}
              </>
            }
            labelName={t(...r.name)}
            value={value}
            {...(r.end ? { end: <EndMark match={r.end === 'tick'} /> } : {})}
          />
        );
      })}
    </Rows>
  );
}
