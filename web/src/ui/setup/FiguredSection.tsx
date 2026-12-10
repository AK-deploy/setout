import { type CSSProperties, Fragment, type SyntheticEvent } from 'react';
import { useT } from '../../lib/i18n';
import { type FigureKind, MAX_STOREYS, figureWrong } from '../../lib/specForm';
import { SectionFiguresDrawing } from '../draw/FrameDrawings';
import { sectionFigures } from '../draw/frame-figures';
import { FigureField } from '../kit/FigureField';
import { Pictogram } from '../kit/Pictogram';
import { cx } from '../kit/cx';
import { figId, sectionDelay } from './figures';
import { S8_WORDS } from './s8-words';
import { FIELD_LONG } from './words';

export type HeightKey = 'slab' | 'storeyHeight' | 'plinth';

export interface FiguredSectionProps {
  /** The storeys the section draws, 1 to 8. */
  storeys: number;
  slab: string;
  storeyHeight: string;
  plinth: string;
  /** The ids of the figures that stand in the red-pen box; 'f-storeys' puts the query key beside the steppers. */
  boxed: ReadonlySet<string>;
  /** A reading has just come: the red line crosses once and each figure is left behind it. */
  reveal?: boolean;
  onFigure: (key: HeightKey, value: string) => void;
  /** A storey is added or the top one removed: the new count. */
  onStoreys: (count: number) => void;
  /** The query key beside the steppers was pressed: the count drawn is right. */
  onStoreysSeen: () => void;
  /** A figure was focused or pressed. */
  onTouch: (id: string) => void;
}

/** A height in millimetres for the drawing: its figure when it is written and can be right, else undefined (the drawing then letters no level). */
const mm = (kind: FigureKind, text: string): number | undefined => {
  const s = text.trim();
  return s !== '' && !figureWrong(kind, s) ? Number(s) : undefined;
};

/** The section as the form of the heights. */
export function FiguredSection(props: FiguredSectionProps) {
  const { t } = useT();
  const figures = sectionFigures({ storeys: props.storeys, storeyHeight: mm('storeyHeight', props.storeyHeight), plinth: mm('plinth', props.plinth) });
  const touched = (e: SyntheticEvent) => {
    const el = (e.target as HTMLElement).closest('input.figf');
    if (el?.id) props.onTouch(el.id);
  };
  const beside = figures.buttons.find((b) => b.key === 'removeStorey') ?? figures.buttons.find((b) => b.key === 'addStorey');

  return (
    <section className="view v-sec">
      <div className="dw dw-sec" style={{ aspectRatio: `${figures.width} / ${figures.height}` }} onFocus={touched} onPointerDown={touched}>
        <SectionFiguresDrawing figures={figures} />
        {figures.fields.map((slot) => {
          const key = slot.key as HeightKey;
          const id = figId(key);
          const value = props[key];
          const wrong = figureWrong(key, value);
          const unsure = !wrong && props.boxed.has(id);
          const at = { left: `${slot.left}%`, top: `${slot.top}%` };
          const delay = props.reveal ? ({ '--d': sectionDelay(slot.top) } as CSSProperties) : undefined;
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
        {figures.buttons.map((slot) => (
          <button
            key={slot.key}
            type="button"
            className={cx('bayb', slot.key === 'addStorey' ? 'b-add' : 'b-rm')}
            style={{ left: `${slot.left}%`, top: `${slot.top}%` }}
            aria-label={t(...slot.name)}
            onClick={() => props.onStoreys(slot.key === 'addStorey' ? Math.min(MAX_STOREYS, props.storeys + 1) : Math.max(1, props.storeys - 1))}
          />
        ))}
        {props.boxed.has(figId('storeys')) && beside ? (
          <button
            type="button"
            id={figId('storeys')}
            className="uq uq--key"
            style={{ left: `${beside.left}%`, top: `${beside.top}%` }}
            aria-label={t(...FIELD_LONG.storeys)}
            aria-describedby="np-chk"
            onClick={props.onStoreysSeen}
          >
            <Pictogram name="query" />
          </button>
        ) : null}
        {props.reveal ? <i className="scan" aria-hidden="true" /> : null}
      </div>
      <div className="vt">
        <h2 className="t-title">{t(...S8_WORDS.section)}</h2>
      </div>
    </section>
  );
}
