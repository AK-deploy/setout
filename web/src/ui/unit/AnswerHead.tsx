import type { CSSProperties, ReactNode } from 'react';
import { useT } from '../../lib/i18n';
import { Pictogram, cx } from '../kit';
import './answer.css';

export type AnswerKind = 'right' | 'elsewhere' | 'noOrder' | 'noPlate' | 'cannot';

/** An answer in at most two lines, broken after its first comma: 'Right unit,' and 'right place'. An answer with no comma is one line. */
export function answerLines(words: string): string[] {
  const at = words.indexOf(',');
  return at < 0 ? [words] : [words.slice(0, at + 1), words.slice(at + 1).trim()];
}

const BUBBLE_RUN = { '--bx': '-23px' } as CSSProperties;

/** The body and window of a level, with its two hairlines. */
function Level({ dashed }: { dashed?: boolean }) {
  return (
    <>
      <rect className="vbody" x={1.5} y={1.5} width={93} height={29} strokeDasharray={dashed ? '7 5' : undefined} />
      <rect className="t vwin" x={16} y={8} width={64} height={16} rx={8} />
      <path className="t" d="M38 8v16M58 8v16" />
    </>
  );
}

/** The mark of an answer: a spirit level, or a struck plate, in one 96 by 48 box. */
export function AnswerMark({ kind }: { kind: AnswerKind }) {
  const { t } = useT();
  const box = '0 -8 96 48';
  if (kind === 'right') {
    return (
      <svg className="vial vial--right" viewBox={box} role="img" aria-label={t('Level: the unit is where it is planned', 'लेवल: यूनिट अपनी तय जगह पर है')}>
        <Level />
        <ellipse className="s vb" style={BUBBLE_RUN} cx={48} cy={16} rx={8} ry={4.5} />
      </svg>
    );
  }
  if (kind === 'elsewhere') {
    return (
      <svg className="vial vial--elsewhere" viewBox={box} role="img" aria-label={t('Level: the unit is not where it is planned', 'लेवल: यूनिट अपनी तय जगह पर नहीं है')}>
        <Level />
        <ellipse className="s vb" style={BUBBLE_RUN} cx={71} cy={16} rx={8} ry={4.5} />
        <g className="varr">
          <path className="r" d="M64 38h20" />
          <path className="rs" d="M57 38l9-4.5v9z" />
        </g>
      </svg>
    );
  }
  if (kind === 'cannot') {
    return (
      <svg className="vial vial--cannot" viewBox={box} role="img" aria-label={t('Level: no reading', 'लेवल: कोई रीडिंग नहीं')}>
        <Level dashed />
        <path className="r vx" d="M42 10l12 12M54 10L42 22" />
      </svg>
    );
  }
  if (kind === 'noOrder') {
    return (
      <svg className="vial vial--noOrder" viewBox={box} role="img" aria-label={t('Level: no order for this unit', 'लेवल: इस यूनिट का कोई ऑर्डर नहीं')}>
        <Level />
        <g className="vx">
          <path className="vk" d="M36 -4L60 36M60 -4L36 36" />
          <path className="r" d="M36 -4L60 36M60 -4L36 36" />
        </g>
      </svg>
    );
  }
  return (
    <svg className="vial vial--noPlate" viewBox={box} role="img" aria-label={t('Plate cannot be read', 'प्लेट पढ़ी नहीं जा सकी')}>
      <path d="M22 1h52v30H22z" />
      <path d="M30 11h36" />
      <path className="t" d="M30 21h20" />
      <g className="vx">
        <path className="vk" d="M16 35L80 -3" />
        <path className="r" d="M16 35L80 -3" />
      </g>
    </svg>
  );
}

const MARK_STEP = { '--d': '200ms' } as CSSProperties;

/**
 * The head of a unit answer: the answer in at most two lines, its faulty half in red pen, and its mark.
 * The words are the product's fixed vocabulary and are passed in.
 */
export function AnswerHead(props: {
  words: string;
  /** the mark; absent for a state that is not one of the five answers */
  kind?: AnswerKind;
  /** which part names the fault: 'last' the second line, 'all' the whole answer, 'cj' the whole answer with the broken underline of cannot tell */
  pen?: 'last' | 'all' | 'cj';
  /** a decision set down (a `Stamp`) */
  stamp?: ReactNode;
}) {
  const { words, kind, pen, stamp } = props;
  const [first = words, second] = answerLines(words);
  const pu = (text: string, on: boolean): ReactNode =>
    on ? <span className={cx('pu', pen === 'cj' && 'pu--cj')}>{text}</span> : text;
  const body: ReactNode =
    second !== undefined ? (
      <>
        <span className="l">{pu(first, pen === 'all' || pen === 'cj')}</span>{' '}
        <span className="l">{pu(second, pen !== undefined)}</span>
      </>
    ) : (
      pu(first, pen !== undefined)
    );
  return (
    <div className="u-head">
      <h1 className="t-answer">{body}</h1>
      {kind ? (
        <div className="u-mark a-appear" style={MARK_STEP}>
          <AnswerMark kind={kind} />
        </div>
      ) : null}
      {stamp}
    </div>
  );
}

/** The mark that ends a row or an order line: a tick that says 'matches', a cross that says 'does not match'. */
export function EndMark({ match }: { match: boolean }) {
  const { t } = useT();
  return match ? (
    <span className="ok">
      <Pictogram name="tick" label={t('matches', 'मेल खाता है')} />
    </span>
  ) : (
    <span className="no">
      <Pictogram name="cross" label={t('does not match', 'मेल नहीं खाता')} />
    </span>
  );
}
