import { type CSSProperties, Fragment, type SyntheticEvent, useEffect, useState } from 'react';
import { useT } from '../../lib/i18n';
import { type BarFigures as Bars, NO_BARS, barsFigures, barsText, figureWrong } from '../../lib/specForm';
import { MemberDrawing } from '../draw/FrameDrawings';
import { memberFigures } from '../draw/frame-figures';
import { FigureField } from '../kit/FigureField';
import { Pictogram } from '../kit/Pictogram';
import { cx } from '../kit/cx';
import { barDelay, figId, memberDelay, memberKey } from './figures';
import { S8_WORDS } from './s8-words';
import type { Two } from './two';

export interface FiguredMemberProps {
  kind: 'column' | 'beam';
  width: string;
  depth: string;
  /** Column only: how many main bars the schedule states, for the dots; absent when it states none. */
  bars?: number;
  /** The ids of the figures that stand in the red-pen box. */
  boxed: ReadonlySet<string>;
  /** A reading has just come: each figure is left behind the section's line. */
  reveal?: boolean;
  onFigure: (key: 'columnX' | 'columnZ' | 'beamWidth' | 'beamDepth', value: string) => void;
  /** A figure was focused or pressed. */
  onTouch: (id: string) => void;
}

/** A member's section with its width and depth as figures on its strings, and its name under it. */
export function FiguredMember(props: FiguredMemberProps) {
  const { t } = useT();
  const figures = memberFigures(props.kind);
  const order = props.kind === 'column' ? 0 : 1;
  const title: Two = props.kind === 'column' ? S8_WORDS.column : S8_WORDS.beam;
  const touched = (e: SyntheticEvent) => {
    const el = (e.target as HTMLElement).closest('input.figf');
    if (el?.id) props.onTouch(el.id);
  };

  return (
    <div className="mem">
      <div className="dw dw-mem" style={{ aspectRatio: `${figures.width} / ${figures.height}` }} onFocus={touched} onPointerDown={touched}>
        <MemberDrawing figures={figures} bars={props.kind === 'column' && props.bars !== undefined ? { total: props.bars } : undefined} />
        {figures.fields.map((slot) => {
          const which = slot.key as 'width' | 'depth';
          const key = memberKey(props.kind, which);
          const id = figId(key);
          const value = which === 'width' ? props.width : props.depth;
          const wrong = figureWrong(key, value);
          const unsure = !wrong && props.boxed.has(id);
          const at = { left: `${slot.left}%`, top: `${slot.top}%` };
          const delay = props.reveal ? ({ '--d': memberDelay(order, which) } as CSSProperties) : undefined;
          return (
            <Fragment key={id}>
              <FigureField
                id={id}
                name={t(...slot.name)}
                value={value}
                state={wrong ? 'wrong' : unsure ? 'unsure' : undefined}
                describedBy={unsure ? 'np-chk' : undefined}
                className={cx(props.reveal && 'a-appear')}
                style={{ ...at, width: slot.width, ...delay }}
                onChange={(v) => props.onFigure(key, v)}
              />
              {unsure ? (
                <span className={cx('uq', props.reveal && 'a-appear')} aria-hidden="true" style={{ ...at, '--bw': `${slot.width ?? 56}px`, ...delay } as CSSProperties}>
                  <Pictogram name="query" />
                </span>
              ) : null}
            </Fragment>
          );
        })}
      </div>
      <div className="vt">
        <h2 className="t-title">{t(...title)}</h2>
      </div>
    </div>
  );
}

export interface BarFiguresProps {
  /** The form's text: 'N nos. D mm + N nos. D mm', other words as a drawing gave them, or ''. */
  text: string;
  /** The ids of the figures that stand in the red-pen box. */
  boxed: ReadonlySet<string>;
  /** A reading has just come: each figure is left behind the section's line. */
  reveal?: boolean;
  onChange: (text: string) => void;
  /** A figure was focused or pressed. */
  onTouch: (id: string) => void;
}

/** The column's main bars as four figures: corner bars (how many, diameter), middle bars (how many, diameter). */
export function BarFigures({ text, boxed, reveal, onChange, onTouch }: BarFiguresProps) {
  const { t } = useT();
  const parsed = barsFigures(text);
  const [figs, setFigs] = useState<Bars>(parsed ?? NO_BARS);
  // The four figures live here while a pair is half written, because the form's text is '' until the figures say a schedule line; a new text from a reading replaces them.
  useEffect(() => {
    const next = barsFigures(text);
    if (next && barsText(figs) !== text) setFigs(next);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps

  if (parsed === undefined) {
    const id = figId('columnBars');
    const isBoxed = boxed.has(id);
    return (
      <div className="bars" role="group" aria-label={t(...S8_WORDS.bars)}>
        <input
          className={cx('fld', reveal && 'a-appear')}
          id={id}
          aria-label={t(...S8_WORDS.bars)}
          aria-describedby={isBoxed ? 'np-chk' : undefined}
          autoComplete="off"
          value={text}
          style={reveal ? ({ '--d': barDelay(0) } as CSSProperties) : undefined}
          onFocus={() => onTouch(id)}
          onChange={(e) => onChange(e.target.value)}
        />
        {isBoxed ? (
          <span className="uq" aria-hidden="true">
            <Pictogram name="query" />
          </span>
        ) : null}
      </div>
    );
  }

  const NAMES: readonly Two[] = [S8_WORDS.cornerN, S8_WORDS.cornerD, S8_WORDS.middleN, S8_WORDS.middleD];
  const set = (i: number, v: string) => {
    const next = figs.map((x, k) => (k === i ? v : x)) as unknown as Bars;
    setFigs(next);
    onChange(barsText(next));
  };
  const touched = (e: SyntheticEvent) => {
    const el = (e.target as HTMLElement).closest('input.figf');
    if (el?.id) onTouch(el.id);
  };
  const bf = (i: number) => {
    const id = figId('columnBars', i);
    const value = figs[i] ?? '';
    const wrong = value.trim() !== '' && !/^[1-9]\d?$/.test(value.trim());
    const unsure = !wrong && boxed.has(id);
    return (
      <FigureField
        key={id}
        id={id}
        name={t(...NAMES[i]!)}
        value={value}
        state={wrong ? 'wrong' : unsure ? 'unsure' : undefined}
        describedBy={unsure ? 'np-chk' : undefined}
        className={cx('sm', reveal && 'a-appear')}
        style={reveal ? ({ '--d': barDelay(i) } as CSSProperties) : undefined}
        onChange={(v) => set(i, v)}
      />
    );
  };

  return (
    <div className="bars" role="group" aria-label={t(...S8_WORDS.bars)} onFocus={touched} onPointerDown={touched}>
      {bf(0)}
      <span className="fig">×</span>
      <span className="fig dia">⌀</span>
      {bf(1)}
      <span className="fig pl">+</span>
      {bf(2)}
      <span className="fig">×</span>
      <span className="fig dia">⌀</span>
      {bf(3)}
      {[0, 1, 2, 3].some((i) => boxed.has(figId('columnBars', i))) ? (
        <span className="uq" aria-hidden="true">
          <Pictogram name="query" />
        </span>
      ) : null}
    </div>
  );
}
