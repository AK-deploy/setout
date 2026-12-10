import './plumb.css';
import { WaitString } from '../draw/WaitString';
import { useT } from '../../lib/i18n';
import { SITE } from './site-words';
import { tell } from './words';

/** The wait of a check as one drawing: a plumb bob on a string from a nail, settling on a peg that stands on the timing string. No digit and no visible word; the status element is for a screen reader. */
export function PlumbWait({
  expectedMs,
  done,
  onClosed,
}: {
  /** the expected length of this check in ms (useExpectedCheckMs) */
  expectedMs: number;
  /** the answer is in: the rest of the string inks in 240 ms */
  done?: boolean;
  /** called once, when the string has closed: the sheet may change */
  onClosed?: () => void;
}) {
  const { t } = useT();
  return (
    <div className="wait" role="status">
      <span className="sr">{tell(t, done ? SITE.answerReady : SITE.checking)}</span>
      <i className="bob-n" aria-hidden="true" />
      <div className="bob-s1" aria-hidden="true">
        <i className="bob-l" />
        <svg className="bob" viewBox="0 0 40 96" aria-hidden="true" focusable="false">
          <path className="bob-w" d="M12 0h16v10h12v26L20 96L0 36V10h12z" />
          <path className="bob-hl" d="M9 17v17" />
        </svg>
      </div>
      <WaitString expectedMs={expectedMs} {...(done ? { done: true } : {})} {...(onClosed ? { onClosed } : {})}>
        <svg className="peg" viewBox="0 0 56 44" aria-hidden="true" focusable="false">
          <path className="bob-pg" d="M1.25 9V44M54.75 9V44" />
          <ellipse className="bob-pt" cx="28" cy="9" rx="26.75" ry="7.75" />
          <path className="bob-x" d="M17 9h22M28 4.5v9" />
        </svg>
      </WaitString>
    </div>
  );
}
