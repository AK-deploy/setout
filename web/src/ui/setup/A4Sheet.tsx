import type { Anchor, Project } from '../../../../shared/types';
import { gridLetter } from '../../../../shared/types';
import { plain } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { QrCode } from '../QrCode';
import { cx } from '../kit';
import './print.css';
import { SHEET_WORDS, atWords, deskLayout, fixWords, printedWords } from './sheet';
import type { Two } from './two';

/** One line in English and, when there is one, the Hindi under it. A printed sheet carries both whatever the page is set to. */
function Both({ words }: { words: readonly [string] | Two }) {
  return (
    <>
      <span lang="en">{words[0]}</span>
      {words[1] !== undefined && <span lang="hi">{words[1]}</span>}
    </>
  );
}

const ARROW = (
  <svg className="qs-arrow" width="34" height="46" viewBox="0 0 34 46" aria-hidden="true">
    <path d="M17 0 34 20H22V46H12V20H0Z" />
  </svg>
);

/** A dimension line with end ticks and its label in a gap in the line. `vertical` runs it up the page, label turned. */
function Dim({ from, to, at, label, vertical = false }: { from: number; to: number; at: number; label: string; vertical?: boolean }) {
  const mid = (from + to) / 2;
  const gap = label.length * 0.95 + 1;
  const tick = (p: number) => (vertical ? <line x1={at - 0.9} y1={p + 0.9} x2={at + 0.9} y2={p - 0.9} /> : <line x1={p - 0.9} y1={at + 0.9} x2={p + 0.9} y2={at - 0.9} />);
  const room = Math.abs(to - from) / 2 > gap + 1;
  const run = (a: number, b: number) => (vertical ? <line x1={at} y1={a} x2={at} y2={b} /> : <line x1={a} y1={at} x2={b} y2={at} />);
  return (
    <g className="dim" strokeWidth={0.25}>
      {room ? (
        <>
          {run(from, mid - gap)}
          {run(mid + gap, to)}
        </>
      ) : (
        run(from, to)
      )}
      {tick(from)}
      {tick(to)}
      <text className="qs-plan-text" x={vertical ? at : mid} y={vertical ? mid : at} transform={vertical ? `rotate(-90 ${at} ${mid})` : undefined} fontSize={2.6} textAnchor="middle" dominantBaseline="central">
        {label}
      </text>
    </g>
  );
}

/** The footprint at 1:100 as a dimensioned plan: grid bubbles at the line ends, 0.25 mm grid lines, bay and overall dimensions. */
function Plan({ project, anchor }: { project: Project; anchor: Anchor }) {
  const { t } = useT();
  const k = 1000 / anchor.scaleDown;
  const xs = project.gridX.map((x) => x * k);
  const zs = project.gridZ.map((z) => z * k);
  const { width: w, depth: d } = deskLayout(project, anchor).footprint;
  // The 10 mm of padding below the footprint and the zone's 10 mm above the code are the 20 mm of deskLayout's gapMm.
  const pad = { l: 10, t: 10, r: 10, b: 10 };
  // A length on the page times the scale is the length in the building, in millimetres.
  const mmOf = (a: number, b: number) => String(Math.round((b - a) * anchor.scaleDown));
  const bubble = (x: number, y: number, text: string) => (
    <g key={`${x}-${y}`}>
      <circle cx={x} cy={y} r={3} fill="none" strokeWidth={0.25} />
      <text className="qs-plan-text" x={x} y={y} fontSize={3.2} textAnchor="middle" dominantBaseline="central">
        {text}
      </text>
    </g>
  );
  return (
    <svg className="qs-plan" style={{ width: `${w + pad.l + pad.r}mm`, height: `${d + pad.t + pad.b}mm` }} viewBox={`${-pad.l} ${-pad.t} ${w + pad.l + pad.r} ${d + pad.t + pad.b}`} role="img" aria-label={t('Where the building stands on the page', 'पेज पर इमारत कहाँ खड़ी होगी')}>
      <g className="qs-plan-line">
        {xs.map((x, i) => (
          <line key={`gx${i}`} x1={x} y1={-3} x2={x} y2={d + 2} strokeWidth={0.25} />
        ))}
        {zs.map((z, i) => (
          <line key={`gz${i}`} x1={-3} y1={z} x2={w + 2} y2={z} strokeWidth={0.25} />
        ))}
        <rect className="qs-plan-outline" x={0} y={0} width={w} height={d} strokeWidth={0.4} />
        {xs.map((x, i) => bubble(x, -6, String(i + 1)))}
        {zs.map((z, i) => bubble(-6, z, gridLetter(i)))}
        {xs.slice(1).map((x, i) => (
          <Dim key={`bx${i}`} from={xs[i] ?? 0} to={x} at={d + 3.5} label={mmOf(xs[i] ?? 0, x)} />
        ))}
        <Dim from={0} to={w} at={d + 7.5} label={mmOf(0, w)} />
        {zs.slice(1).map((z, i) => (
          <Dim key={`bz${i}`} from={zs[i] ?? 0} to={z} at={w + 3.5} label={mmOf(zs[i] ?? 0, z)} vertical />
        ))}
        <Dim from={0} to={d} at={w + 7.5} label={mmOf(0, d)} vertical />
      </g>
    </svg>
  );
}

/** The four corners of the zone: where a corner tick starts (nested svg x and y), and which way its two strokes run. */
const TICKS: readonly (readonly [string, string, 1 | -1, 1 | -1])[] = [
  ['0', '0', 1, 1],
  ['100%', '0', -1, 1],
  ['0', '100%', 1, -1],
  ['100%', '100%', -1, -1],
];

/** The code at its true size with 10 mm of white round it and a tick at each corner of that white, so a person can square it. */
function Zone({ anchor, link }: { anchor: Anchor; link: string }) {
  const mm = Math.round(anchor.codeSize * 1000);
  return (
    <div className="qs-zone">
      <svg className="qs-ticks" aria-hidden="true">
        {TICKS.map(([x, y, sx, sy]) => (
          <svg key={`${x}${y}`} x={x} y={y} overflow="visible">
            <line x1="0" y1="0" x2={`${4 * sx}mm`} y2="0" />
            <line x1="0" y1="0" x2="0" y2={`${4 * sy}mm`} />
          </svg>
        ))}
      </svg>
      <div className="qs-code" style={{ width: `${mm}mm`, height: `${mm}mm` }}>
        <QrCode text={link} label={`QR code, ${mm} mm`} />
      </div>
    </div>
  );
}

/** The printed QR sheet: one A4 page, black on white, English with Hindi under it. The upright sheet and the desk sheet (D1). */
export function A4Sheet({ project, anchor, link, printed, current }: { project: Project; anchor: Anchor; link: string; printed: Date; current?: boolean }) {
  const desk = anchor.kind === 'desk';
  return (
    <section className={cx('a4', 'qs', desk && 'qs--desk')} data-sheet={anchor.id} data-current={current ? '' : undefined} aria-label={plain(anchor.label)}>
      <div className="qs-top">
        <p className="qs-id">{anchor.id}</p>
        <div className="qs-proj">
          <p lang="en">{plain(project.name)}</p>
          <div className="qs-where">
            <div>
              <Both words={atWords(anchor)} />
            </div>
            <div>
              <span lang="en">{project.place}</span>
            </div>
          </div>
        </div>
      </div>
      {!desk && (
        <div className="qs-up">
          {ARROW}
          <p>
            <Both words={SHEET_WORDS.up} />
          </p>
          {ARROW}
        </div>
      )}
      {desk ? (
        <div className="qs-desk">
          <Plan project={project} anchor={anchor} />
          <Zone anchor={anchor} link={link} />
        </div>
      ) : (
        <Zone anchor={anchor} link={link} />
      )}
      <dl className="qs-facts">
        <dt>
          <Both words={SHEET_WORDS.fix} />
        </dt>
        <dd>
          <Both words={fixWords(anchor)} />
        </dd>
        {!desk && (
          <>
            <dt>
              <Both words={SHEET_WORDS.how} />
            </dt>
            <dd>
              <Both words={SHEET_WORDS.howText} />
            </dd>
          </>
        )}
        <dt>
          <Both words={SHEET_WORDS.use} />
        </dt>
        <dd>
          <Both words={desk ? SHEET_WORDS.useDesk : SHEET_WORDS.useText} />
        </dd>
      </dl>
      <div className="qs-foot">
        <svg className="qs-bar" viewBox="0 0 100 4" aria-hidden="true">
          <rect className="qs-bar-edge" x=".15" y=".15" width="99.7" height="3.7" />
          {[0, 20, 40, 60, 80].map((x) => (
            <rect key={x} className="qs-bar-on" x={x} width="10" height="4" />
          ))}
        </svg>
        <p className="qs-barline">
          <Both words={SHEET_WORDS.bar} />
        </p>
        <p className="qs-last">
          <span>{link}</span>
          <span className="qs-date">
            <Both words={printedWords(printed)} />
          </span>
        </p>
      </div>
    </section>
  );
}
