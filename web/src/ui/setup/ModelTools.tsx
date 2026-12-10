import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useT } from '../../lib/i18n';
import { cx, PRESS_HOLD_MS, Pictogram } from '../kit';
import '../model.css';

/** One turn mark: an orbit seen from above with one arrowhead (not among the 37 pictograms). */
function TurnMark(props: { dir: -1 | 1 }) {
  const right = props.dir === 1;
  return (
    <svg className="pg" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <path d={right ? 'M4 14c1 11 23 11 24 0' : 'M28 14c-1 11 -23 11 -24 0'} />
      <path className="s" d={right ? 'M28 6l-5 9h10z' : 'M4 6l-5 9h10z'} />
    </svg>
  );
}

/**
 * The rail along the top of the model: turn left, turn right, zoom in, zoom out, four keys that are marks with
 * names for a screen reader. It turns and zooms nothing itself: the page calls the model's handle.
 */
export function ViewRail(props: { onTurn: (dir: -1 | 1) => void; onZoom: (dir: -1 | 1) => void }) {
  const { onTurn, onZoom } = props;
  const { t } = useT();
  const [down, setDown] = useState<number | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const keys: { name: string; mark: ReactNode; act: () => void }[] = [
    { name: t('Turn left', 'बाएँ घुमाएँ'), mark: <TurnMark dir={-1} />, act: () => onTurn(-1) },
    { name: t('Turn right', 'दाएँ घुमाएँ'), mark: <TurnMark dir={1} />, act: () => onTurn(1) },
    { name: t('Zoom in', 'ज़ूम बढ़ाएँ'), mark: <Pictogram name="plus" />, act: () => onZoom(1) },
    { name: t('Zoom out', 'ज़ूम घटाएँ'), mark: <Pictogram name="minus" />, act: () => onZoom(-1) },
  ];
  const press = (i: number, act: () => void) => {
    // A press is a step held for PRESS_HOLD_MS (140 ms), not an animation.
    setDown(i);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setDown(undefined), PRESS_HOLD_MS);
    act();
  };
  return (
    <div className="tools" role="group" aria-label={t('View', 'व्यू')}>
      {keys.map((k, i) => (
        <button key={i} type="button" className={cx('tk', down === i && 'is-down')} aria-label={k.name} onClick={() => press(i, k.act)}>
          {k.mark}
        </button>
      ))}
    </div>
  );
}

/**
 * The parts of the model as a list of buttons, kept out of sight until one has the focus (the sheet's style
 * shows it as a bar over the top). One tab stop; the arrow keys step through the parts, round the ends.
 */
export function PartsList(props: { parts: readonly { id: string; name: string }[]; onPick: (id: string) => void }) {
  const { parts, onPick } = props;
  const { t } = useT();
  const [at, setAt] = useState(0);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) return;
    const buttons = e.currentTarget.querySelectorAll('button');
    if (buttons.length === 0) return;
    e.preventDefault();
    const here = Array.from(buttons).findIndex((b) => b === document.activeElement);
    const from = here >= 0 ? here : at;
    buttons[(from + step + buttons.length) % buttons.length]?.focus();
  };
  return (
    <div className="plist" role="group" aria-label={t('Parts', 'हिस्से')} onKeyDown={onKey}>
      {parts.map((p, i) => (
        <button key={p.id} type="button" data-id={p.id} tabIndex={i === at ? 0 : -1} onFocus={() => setAt(i)} onClick={() => onPick(p.id)}>
          {p.name}
        </button>
      ))}
    </div>
  );
}
