import { type CSSProperties, Fragment, type KeyboardEvent, type ReactNode, type SyntheticEvent } from 'react';
import { useT } from '../../lib/i18n';
import { figureWrong } from '../../lib/specForm';
import { PlanDrawing } from '../draw/PlanDrawing';
import { planFigures } from '../draw/plan-figures';
import { FigureField } from '../kit/FigureField';
import { Pictogram } from '../kit/Pictogram';
import { cx } from '../kit/cx';
import { figId, planDelay } from './figures';
import { S8_WORDS } from './s8-words';

export type BayKey = 'baysX' | 'baysZ';

export interface FiguredPlanProps {
  /** The figures of the numbered string, one a bay; '' is a bay not written yet. */
  baysX: readonly string[];
  /** The figures of the lettered string. */
  baysZ: readonly string[];
  /** The ids of the figures that stand in the red-pen box. */
  boxed: ReadonlySet<string>;
  /** A reading has just come: the red line crosses once and each figure is left behind it. */
  reveal?: boolean;
  /** A drawing is being read: the red line travels down the plan and rests at its foot. */
  waiting?: boolean;
  onFigure: (key: BayKey, index: number, value: string) => void;
  onAdd: (key: BayKey) => void;
  onRemove: (key: BayKey) => void;
  /** A figure was focused or pressed. */
  onTouch: (id: string) => void;
  /** What stands under the drawing and above its title: the open chain of a string that does not add up. */
  below?: ReactNode;
}

/** A bay's width for the drawing: its figure in millimetres when it is written and can be right, else undefined (the drawing then gives every bay of that string the same width). */
export function bayMm(text: string): number | undefined {
  const s = text.trim();
  return s !== '' && !figureWrong('bay', s) ? Number(s) : undefined;
}

/** The plan as the form of the bays. */
export function FiguredPlan(props: FiguredPlanProps) {
  const { t } = useT();
  const figures = planFigures(props.baysX.map(bayMm), props.baysZ.map(bayMm));
  const touched = (e: SyntheticEvent) => {
    const el = (e.target as HTMLElement).closest('input.figf');
    if (el?.id) props.onTouch(el.id);
  };
  const stepKeys = (key: BayKey) => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === '+') {
      e.preventDefault();
      props.onAdd(key);
    } else if (e.key === '-') {
      e.preventDefault();
      props.onRemove(key);
    }
  };

  return (
    <section className="view v-plan">
      <div className="dw dw-plan" style={{ aspectRatio: `${figures.width} / ${figures.height}`, minWidth: figures.width, '--nw': `${figures.width}px` } as CSSProperties} onFocus={touched} onPointerDown={touched}>
        <PlanDrawing figures={figures} />
        {figures.fields.map((slot) => {
          const key = slot.key as BayKey;
          const i = slot.index ?? 0;
          const id = figId(key, i);
          const value = (key === 'baysX' ? props.baysX : props.baysZ)[i] ?? '';
          const wrong = figureWrong('bay', value);
          const unsure = !wrong && props.boxed.has(id);
          const at = { left: `${slot.left}%`, top: `${slot.top}%` };
          const delay = props.reveal ? ({ '--d': planDelay(slot) } as CSSProperties) : undefined;
          return (
            <Fragment key={id}>
              <FigureField
                id={id}
                name={t(...slot.name)}
                value={value}
                state={wrong ? 'wrong' : unsure ? 'unsure' : undefined}
                describedBy={unsure ? 'np-chk' : undefined}
                className={cx(key === 'baysX' && 'top', props.reveal && 'a-appear')}
                style={{ ...at, width: slot.width, ...delay }}
                onChange={(v) => props.onFigure(key, i, v)}
                onKeyDown={stepKeys(key)}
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
            className={cx('bayb', slot.key.startsWith('add') ? 'b-add' : 'b-rm')}
            style={{ left: `${slot.left}%`, top: `${slot.top}%` }}
            aria-label={t(...slot.name)}
            onClick={() => (slot.key === 'addX' ? props.onAdd('baysX') : slot.key === 'addZ' ? props.onAdd('baysZ') : slot.key === 'removeX' ? props.onRemove('baysX') : props.onRemove('baysZ'))}
          />
        ))}
        {props.waiting ? <i className="scan scan--wait" aria-hidden="true" /> : props.reveal ? <i className="scan" aria-hidden="true" /> : null}
      </div>
      {props.below}
      <div className="vt">
        <h2 className="t-title">{t(...S8_WORDS.plan)}</h2>
      </div>
    </section>
  );
}
