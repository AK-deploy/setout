import { cx } from './cx';

const X = [6, 40, 74, 108];

/**
 * A dimension string of three bays; no digit, no word. Not drawn on a result, a finding or a
 * unit answer (the owner's decision 5); the Record sheet may draw it. It writes no colour.
 */
export function Confidence(props: { steps: 1 | 2 | 3; agree?: boolean; name: string; className?: string }) {
  const { steps, agree, name, className } = props;
  return (
    <svg className={cx('conf', className)} viewBox="0 0 114 24" role="img" aria-label={name}>
      <path className="t" d={agree ? 'M2 12h110M2 17h110' : 'M2 12h110'} />
      {X.slice(0, steps).map((x, i) => (
        <path key={`bay${x}`} className="h" d={`M${x} 12H${X[i + 1]}`} />
      ))}
      {X.map((v) => (
        <path key={`tick${v}`} d={`M${v - 4} ${agree ? 21 : 17}l8 -${agree ? 14 : 10}`} />
      ))}
    </svg>
  );
}
