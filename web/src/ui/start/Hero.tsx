import { Fragment, useEffect, useState, type CSSProperties } from 'react';
import { BRAND } from '../../../../shared/brand';
import { useT } from '../../lib/i18n';
import { cx, useK, useWide } from '../kit';
import { HERO_IMAGE, HERO_PEGS, HERO_RING, HERO_SHEET, HERO_STOREYS, HERO_TIMES, HERO_VIEW, heroWindow, pegsShown } from './hero';
import picture from './p1-start.jpg';
import './hero.css';

const SEEN_KEY = `${BRAND.slug}.hero`;

function heroSeen(): boolean {
  try {
    return sessionStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markHeroSeen(): void {
  try {
    sessionStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* private browsing may refuse it: the motion then plays again on the next visit */
  }
}

/** The start picture. `onReady` is called once the photograph is in (or cannot be had), so that the sheet starts its motion then. */
export function Hero({ onReady }: { onReady?: () => void }) {
  const { t } = useT();
  const [animate] = useState(() => !heroSeen());
  const [loaded, setLoaded] = useState<'wait' | 'in' | 'failed'>('wait');
  const [shown, setShown] = useState<number[]>(() => pegsShown(undefined));
  const wide = useWide();
  const ref = useK<SVGSVGElement>();
  const view = wide ? HERO_VIEW.wide : HERO_VIEW.phone;
  const a = animate;

  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      setLoaded('in');
      onReady?.();
    };
    img.onerror = () => {
      setLoaded('failed');
      onReady?.();
    };
    img.src = picture;
    return () => {
      img.onload = null;
      img.onerror = null;
    };
    // the picture is one asset: it is asked for once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (loaded === 'in') markHeroSeen();
  }, [loaded]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = (): void => setShown(pegsShown(heroWindow(view, el.getBoundingClientRect(), wide)));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [wide, view, ref]);

  const st = (d: number, takes?: number): CSSProperties | undefined =>
    a ? ({ '--d': `${d}ms`, ...(takes !== undefined ? { '--t': `${takes}ms` } : {}) } as CSSProperties) : undefined;

  const s = HERO_SHEET;
  const ticks = `M${s.x0} ${s.y0 + s.arm}V${s.y0}h${s.arm}M${s.x1 - s.arm} ${s.y0}h${s.arm}v${s.arm}M${s.x1} ${s.y1 - s.arm}v${s.arm}h${-s.arm}M${s.x0 + s.arm} ${s.y1}h${-s.arm}v${-s.arm}`;
  const r = HERO_RING;
  const marks = loaded !== 'failed' && (loaded === 'in' || a);

  return (
    <svg
      ref={ref}
      className="hero over keep"
      viewBox={view.join(' ')}
      preserveAspectRatio={wide ? 'xMidYMid slice' : 'xMinYMid meet'}
      role="img"
      aria-label={t(
        'The virtual site from view P1, with the drawing laid over the building. Column B3 on the second floor is ringed, number 19: not built.',
        'वर्चुअल साइट, व्यू P1 से, बिल्डिंग पर ड्रॉइंग के साथ। दूसरी मंज़िल का कॉलम B3 घेरे में है, नंबर 19: नहीं बना।',
      )}
    >
      {loaded !== 'failed' ? <image className="is-grey" href={picture} width={HERO_IMAGE.width} height={HERO_IMAGE.height} /> : null}
      {marks ? (
        <>
          <g className={cx('find', a && 'a-appear')} style={st(HERO_TIMES.ticks, 200)}>
            <path className="fc" d={ticks} />
            <path className="fl" d={ticks} />
          </g>
          {HERO_PEGS.filter((p) => shown.includes(p.n)).map((p) => (
            <g key={p.n} className={cx('peg', a && 'a-appear')} style={st(p.at, 140)}>
              <path className="pc" d={`M${p.x1} ${p.y1}L${p.x2} ${p.y2}`} />
              <path className="pl" d={`M${p.x1} ${p.y1}L${p.x2} ${p.y2}`} />
              <g transform={`translate(${p.x2} ${p.y2})`}>
                <g className="fix">
                  <circle className="pb" r={14} />
                  <text className="pt" y={1}>{p.n}</text>
                </g>
              </g>
            </g>
          ))}
          {HERO_STOREYS.map((storey) =>
            storey.paths.map((d, i) => (
              <Fragment key={`${storey.at}-${i}`}>
                <path className={cx('hull-case', a && 'a-draw')} pathLength={1} style={st(storey.at, HERO_TIMES.storey)} d={d} />
                <path className={cx('hull', a && 'a-draw')} pathLength={1} style={st(storey.at, HERO_TIMES.storey)} d={d} />
              </Fragment>
            )),
          )}
          <g className="ring">
            <rect className={cx('case', a && 'a-draw')} pathLength={1} style={st(HERO_TIMES.ring, HERO_TIMES.ringTakes)} x={r.x} y={r.y} width={r.w} height={r.h} rx={r.rx} />
            <rect className={cx('lite', a && 'a-draw')} pathLength={1} style={st(HERO_TIMES.ring, HERO_TIMES.ringTakes)} x={r.x} y={r.y} width={r.w} height={r.h} rx={r.rx} />
          </g>
          <g transform={`translate(${r.x + r.w} ${r.y})`}>
            <g className="fix">
              <g className={cx('hp', a && 'a-land')} style={st(HERO_TIMES.plate)}>
                <path className="hl" d="M0 0L16 -16" />
                <rect x={14} y={-54} width={42} height={40} />
                <text x={35} y={-33}>{r.n}</text>
              </g>
            </g>
          </g>
        </>
      ) : null}
    </svg>
  );
}
