import type { CSSProperties, ReactNode } from 'react';
import { floorSheetPrint } from '../../../../shared/place/sheet';
import type { Anchor, Project } from '../../../../shared/types';
import { useT } from '../../lib/i18n';
import { QrCode } from '../QrCode';
import { FloorSheetGroup } from './FloorSheetDrawing';
import { useKeepScale } from './keep';
import { SK_H, SK_SHEET, SK_W, sketchGeometry } from './sketch';
import './floor.css';
import './sketch.css';

const r1 = (v: number): number => Math.round(v * 10) / 10;
const style = (v: Record<string, string>): CSSProperties => v as CSSProperties;
const cls = (animate: boolean, ...names: string[]): string => names.filter((n) => animate || !n.startsWith('a-')).join(' ');

/** A phone as a hand holds it, pointing up, drawn at the origin: the lens dot at the sighting end, a screen inside and a home bar on the solid one. */
function PhoneBody({ ghost = false }: { ghost?: boolean }) {
  return (
    <>
      <rect className="ph" x={-12} y={-25} width={24} height={50} />
      {!ghost && <path className="ph-l" d="M-9 -16h18v32h-18zM-4 21h8" />}
      <circle className="lens" cy={-20.5} r={2.2} />
    </>
  );
}

const at = (p: { at: [number, number]; turn: number }): string => `translate(${p.at[0]} ${p.at[1]}) rotate(${p.turn})`;

/**
 * The sheet lying flat at 1:1 and, the first time on a phone, the setting-out sketch: two stations at one distance from
 * the code, at equal angles either side of its centre line, each phone turned along its own sight line. The broken-line
 * phone is the walker: it peels off the solid phone and turns about the code to station 2, where it stays.
 */
export function StationSketch({
  project,
  anchor,
  link,
  stations,
  animate = true,
  print,
}: {
  project: Project;
  anchor: Anchor;
  link: string;
  /** first time on this phone: the two stations are drawn */
  stations: boolean;
  animate?: boolean;
  /** the Print tab hung from the sheet's lower left corner: where it leads and its pictogram (a 28 px svg). The page gives it only on a laptop, and only when the page was not reached from the sheet's own code */
  print?: { href: string; icon: ReactNode };
}) {
  const { t } = useT();
  const ref = useKeepScale<SVGSVGElement>();
  const p = floorSheetPrint(project, anchor);
  const g = sketchGeometry([p.code.x + p.code.width / 2, p.code.y + p.code.height / 2]);
  const { code, s1, s2, arc, arrow } = g;
  const station = (s: [number, number], n: string, side: number) => (
    <g className="stn" transform={`translate(${s[0]} ${s[1]})`}>
      <path className="st" d="M0 -17L17 12H-17z" />
      <circle className="sd" cy={2} r={3} />
      <text className="sn" x={side * 34} y={2}>
        {n}
      </text>
    </g>
  );
  return (
    <svg
      ref={ref}
      className="sk fsheet keep"
      viewBox={stations ? `0 0 ${SK_W} ${SK_H}` : `${SK_SHEET.x - 14} ${SK_SHEET.y - 12} 328 ${r1(210 * SK_SHEET.scale) + (print ? 56 : 0) + 24}`}
      role="group"
      aria-label={stations ? t(`Sheet ${anchor.id}, stations 1 and 2`, `शीट ${anchor.id}, स्टेशन 1 और 2`) : t(`Sheet ${anchor.id}`, `शीट ${anchor.id}`)}
    >
      <g transform={`translate(${SK_SHEET.x} ${SK_SHEET.y}) scale(${SK_SHEET.scale})`}>
        <FloorSheetGroup project={project} anchor={anchor} link={link} />
      </g>
      {print && (
        <a className="ptab" href={print.href} aria-label={t('Print this sheet', 'यह शीट प्रिंट करें')}>
          <g transform={`translate(${g.tab.x} ${g.tab.y})`}>
            <g className="fix">
              <rect x={0} y={0} width={116} height={56} />
              <g transform="translate(10 14)">{print.icon}</g>
              <text x={48} y={29}>
                {t('Print', 'प्रिंट')}
              </text>
            </g>
          </g>
        </a>
      )}
      {stations && (
        <g
          className="first"
          role="img"
          aria-label={t(
            `Floor sheet ${anchor.id} lying flat. Look at its code from station 1 on the left, then from station 2 on the right.`,
            `फ़्लोर शीट ${anchor.id}, सपाट रखी हुई। इसके कोड को पहले बाईं ओर के स्टेशन 1 से, फिर दाईं ओर के स्टेशन 2 से देखें।`,
          )}
        >
          <path
            className={cls(animate, 'ray1', 'a-draw')}
            {...(animate ? { pathLength: 1, style: style({ '--d': '300ms', '--t': '520ms' }) } : {})}
            d={`M${g.lens1[0]} ${g.lens1[1]}L${code[0]} ${code[1]}`}
          />
          <path
            className={cls(animate, 'ray2', 'a-wipe-u')}
            {...(animate ? { style: style({ '--d': '2500ms', '--t': '420ms' }) } : {})}
            d={`M${g.lens2[0]} ${g.lens2[1]}L${code[0]} ${code[1]}`}
          />
          <g className={cls(animate, 'dot', 'a-appear')} {...(animate ? { style: style({ '--d': '820ms', '--t': '120ms' }) } : {})}>
            <circle className="dc" cx={code[0]} cy={code[1]} r={8} />
            <circle className="dd" cx={code[0]} cy={code[1]} r={5} />
          </g>
          <path
            className={cls(animate, 'arc', 'a-draw')}
            {...(animate ? { pathLength: 1, style: style({ '--d': '1200ms', '--t': '1200ms' }) } : {})}
            d={`M${arc.from[0]} ${arc.from[1]}A${arc.r} ${arc.r} 0 0 0 ${arc.to[0]} ${arc.to[1]}`}
          />
          <g transform={`translate(${arrow.at[0]} ${arrow.at[1]}) rotate(${arrow.rotate})`}>
            <path className={cls(animate, 'arw', 'a-appear')} {...(animate ? { style: style({ '--d': '2350ms', '--t': '100ms' }) } : {})} d="M0 0l-16 -7v14z" />
          </g>
          {station(s1, '1', -1)}
          {station(s2, '2', 1)}
          {animate ? (
            <g className="walker" style={style({ transformOrigin: `${code[0]}px ${code[1]}px`, '--a': `${g.walk}deg` })}>
              <g className="ghost a-appear" style={style({ '--d': '1200ms' })} transform={at(g.phone1)}>
                <PhoneBody ghost />
              </g>
            </g>
          ) : (
            <g className="ghost" transform={at(g.phone2)}>
              <PhoneBody ghost />
            </g>
          )}
          <g className="solid" transform={at(g.phone1)}>
            <PhoneBody />
          </g>
        </g>
      )}
    </svg>
  );
}

/** The sheet's mark at poster size. */
export function SheetMark({ id }: { id: string }) {
  const { t } = useT();
  return (
    <p className="t-mark" role="img" aria-label={t(`Sheet ${id}`, `शीट ${id}`)}>
      {id}
    </p>
  );
}

/** The sheet's own code, in a 4 px ink frame, for a laptop: it hands the page to a phone. */
export function PhoneHandoff({ link }: { link: string }) {
  const { t } = useT();
  return (
    <div className="tophone">
      <QrCode className="tpq" text={link} label={t('Open on phone: scan this code', 'फ़ोन पर खोलें: यह कोड स्कैन करें')} />
    </div>
  );
}
