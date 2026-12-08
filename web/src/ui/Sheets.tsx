import { type ReactNode, useMemo, useState } from 'react';
import { anchorLink } from '../../../shared/qr/link';
import type { Anchor, Project } from '../../../shared/types';
import { gridLetter } from '../../../shared/types';
import { useT } from '../lib/i18n';
import { useProject } from '../lib/project';
import { Link } from '../lib/router';
import { QrCode } from './QrCode';
import { StampBox, StampRow } from './Stamp';
import { Notice } from './bits';

/**
 * A printed sheet carries both languages, English first and the Hindi line under it, whatever the page is set to: the
 * sheet is fixed to a column and read by whoever stands there. The screen preview is the same markup, so what you see
 * is what prints.
 */
function Bi({ en, hi }: { en: ReactNode; hi: string }) {
  return (
    <>
      <span className="bi-en">{en}</span>
      <span className="bi-hi" lang="hi">
        {hi}
      </span>
    </>
  );
}

/** The 100 mm scale bar and the instruction that goes with it. */
function Ruler() {
  return (
    <div className="ruler">
      <div className="ruler-bar" />
      <p>
        <Bi en="Print at 100% (“actual size”), not “fit to page”. This bar must measure 100 mm." hi="100% (“वास्तविक आकार”) पर छापें, “पेज में फ़िट” पर नहीं। यह पट्टी 100 मिमी होनी चाहिए।" />
      </p>
    </div>
  );
}

/** Column, face and height as the sheet's `where` sentence states them; undefined when it is worded otherwise. */
function placeOf(where: string): { column: string; face: string; height: string } | undefined {
  const m = /^On column (\S+), (.+), code centre (\d+) mm above the plinth$/.exec(where);
  if (!m?.[1] || !m[2] || !m[3]) return undefined;
  return { column: m[1], face: m[2], height: m[3] };
}

/** The title block of a printed sheet: only fields the project has. The last row is left blank for a person. */
function TitleBlock({ project, anchor, printed }: { project: Project; anchor: Anchor; printed: string }) {
  const place = anchor.kind === 'upright' ? placeOf(anchor.where) : undefined;
  return (
    <dl className="titleblock">
      <div>
        <dt>
          <Bi en="Project" hi="प्रोजेक्ट" />
        </dt>
        <dd>{project.name}</dd>
      </div>
      <div className="half">
        <dt>
          <Bi en="Sheet" hi="शीट" />
        </dt>
        <dd className="mono">{anchor.id}</dd>
      </div>
      <div className="half">
        <dt>
          <Bi en="Date" hi="तारीख" />
        </dt>
        <dd>{printed}</dd>
      </div>
      {place && (
        <>
          <div>
            <dt>
              <Bi en="Column and face" hi="कॉलम और चेहरा" />
            </dt>
            <dd>
              <span className="mono">{place.column}</span>, {place.face}
            </dd>
          </div>
          <div>
            <dt>
              <Bi en="Height above plinth" hi="प्लिंथ से ऊँचाई" />
            </dt>
            <dd className="mono">{place.height} mm</dd>
          </div>
        </>
      )}
      <div className="sign">
        <dt>
          <Bi en="Checked by" hi="जाँचने वाला" />
        </dt>
        <dd />
      </div>
    </dl>
  );
}

/** The double frame (0.6 mm outer, 0.25 mm inner, 2 mm apart) every sheet sits in. */
function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="sheet-outer">
      <div className="sheet-inner">{children}</div>
    </div>
  );
}

/** The code with its 10 mm quiet zone and a tick at each corner of the zone, so a person can square it to the column. */
function CodeZone({ anchor, link }: { anchor: Anchor; link: string }) {
  const mm = Math.round(anchor.codeSize * 1000);
  return (
    <div className="code-zone">
      <span className="tick tl" aria-hidden="true" />
      <span className="tick tr" aria-hidden="true" />
      <span className="tick bl" aria-hidden="true" />
      <span className="tick br" aria-hidden="true" />
      <div className="sheet-code" style={{ width: `${mm}mm`, height: `${mm}mm` }}>
        <QrCode text={link} label={`QR ${anchor.id}`} />
      </div>
    </div>
  );
}

function SheetHead({ project, anchor, up }: { project: Project; anchor: Anchor; up?: boolean }) {
  return (
    <header>
      <span className="sheet-id">{anchor.id}</span>
      <div className="sheet-name">
        <h2>{project.name}</h2>
        <p>{anchor.label}</p>
      </div>
      {up && (
        <p className="sheet-up">
          <Bi en="▲ THIS WAY UP ▲" hi="▲ यह सिरा ऊपर ▲" />
        </p>
      )}
    </header>
  );
}

function UprightSheet({ project, anchor, link, printed, off }: { project: Project; anchor: Anchor; link: string; printed: string; off: boolean }) {
  return (
    <section className={`sheet${off ? ' off' : ''}`} aria-label={anchor.label}>
      <Frame>
        <SheetHead project={project} anchor={anchor} up />
        <CodeZone anchor={anchor} link={link} />
        <div className="sheet-band">
          <div className="sheet-rows">
            <dl>
              <div>
                <dt>
                  <Bi en="Fix it here" hi="यहाँ लगाएँ" />
                </dt>
                <dd>{anchor.where}</dd>
              </div>
              <div>
                <dt>
                  <Bi en="How" hi="कैसे" />
                </dt>
                <dd>
                  <Bi
                    en="Flat, plumb and taped on all four edges. The centre of the code is the reference point. A sheet that flaps in the wind moves the model with it."
                    hi="सपाट, सीधा (साहुल में) और चारों किनारों से टेप लगाकर। कोड का केंद्र ही संदर्भ बिंदु है। हवा में हिलती शीट के साथ मॉडल भी हिलेगा।"
                  />
                </dd>
              </div>
              <div>
                <dt>
                  <Bi en="Use" hi="उपयोग" />
                </dt>
                <dd>
                  <Bi
                    en="Scan with the phone camera from about 1 m, wait for “Locked”, then step back and look around."
                    hi="क़रीब 1 मीटर से फ़ोन कैमरे से स्कैन करें, “लॉक” आने तक रुकें, फिर पीछे हटकर चारों ओर देखें।"
                  />
                </dd>
              </div>
            </dl>
            <Ruler />
            <footer className="mono">{link}</footer>
          </div>
          <TitleBlock project={project} anchor={anchor} printed={printed} />
        </div>
      </Frame>
    </section>
  );
}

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
      <text x={vertical ? at : mid} y={vertical ? mid : at} transform={vertical ? `rotate(-90 ${at} ${mid})` : undefined} fontSize={2.6} textAnchor="middle" dominantBaseline="central" stroke="none" fill="currentColor">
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
  const w = xs[xs.length - 1] ?? 0;
  const d = zs[zs.length - 1] ?? 0;
  const pad = { l: 10, t: 10, r: 10, b: 10 };
  // A length on the page times the scale is the length in the building, in millimetres.
  const mmOf = (a: number, b: number) => String(Math.round((b - a) * anchor.scaleDown));
  const bubble = (cx: number, cy: number, text: string) => (
    <g key={`${cx}-${cy}`}>
      <circle cx={cx} cy={cy} r={3} fill="none" strokeWidth={0.25} />
      <text x={cx} y={cy} fontSize={3.2} textAnchor="middle" dominantBaseline="central" stroke="none" fill="currentColor">
        {text}
      </text>
    </g>
  );
  return (
    <svg className="footprint" style={{ width: `${w + pad.l + pad.r}mm`, height: `${d + pad.t + pad.b}mm` }} viewBox={`${-pad.l} ${-pad.t} ${w + pad.l + pad.r} ${d + pad.t + pad.b}`} role="img" aria-label={t('Where the building stands on the page', 'पेज पर इमारत कहाँ खड़ी होगी')}>
      <g stroke="currentColor" fill="none">
        {xs.map((x, i) => (
          <line key={`gx${i}`} x1={x} y1={-3} x2={x} y2={d + 2} strokeWidth={0.25} />
        ))}
        {zs.map((z, i) => (
          <line key={`gz${i}`} x1={-3} y1={z} x2={w + 2} y2={z} strokeWidth={0.25} />
        ))}
        <rect x={0} y={0} width={w} height={d} strokeWidth={0.4} strokeDasharray="2 1.2" />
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

function DeskSheet({ project, anchor, link, printed, off }: { project: Project; anchor: Anchor; link: string; printed: string; off: boolean }) {
  return (
    <section className={`sheet desk${off ? ' off' : ''}`} aria-label={anchor.label}>
      <Frame>
        <SheetHead project={project} anchor={anchor} />
        <div className="desk-stack">
          <Plan project={project} anchor={anchor} />
          <CodeZone anchor={anchor} link={link} />
        </div>
        <div className="sheet-band">
          <div className="sheet-rows">
            <dl>
              <div>
                <dt>
                  <Bi en="Use" hi="उपयोग" />
                </dt>
                <dd>
                  <Bi
                    en="Lay the sheet flat on a table and scan the code. The building stands on the dashed outline at 1:100. Walk the phone round it."
                    hi="शीट को मेज़ पर सपाट रखें और कोड स्कैन करें। इमारत बिंदीदार रेखा पर 1:100 में खड़ी दिखेगी। फ़ोन को उसके चारों ओर घुमाएँ।"
                  />
                </dd>
              </div>
            </dl>
            <Ruler />
            <footer className="mono">{link}</footer>
          </div>
          <TitleBlock project={project} anchor={anchor} printed={printed} />
        </div>
      </Frame>
    </section>
  );
}

/** Printable A4 sheets for a project: one per upright anchor, and the desk sheet. */
export function Sheets({ projectId }: { projectId: string }) {
  const { t } = useT();
  const loaded = useProject(projectId);
  const [picked, setPicked] = useState<string>();
  const printed = useMemo(() => new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }), []);
  if (loaded.state === 'loading')
    return (
      <main className="page narrow" aria-busy="true">
        <p>{t('Loading…', 'लोड हो रहा है…')}</p>
      </main>
    );
  if (loaded.state === 'error')
    return (
      <main className="page narrow">
        <Notice tone="error">{loaded.message}</Notice>
      </main>
    );
  const project = loaded.project;
  const local = /^(localhost|127\.|\[::1\])/.test(location.hostname);
  const shown = project.anchors.find((a) => a.id === picked)?.id ?? project.anchors[0]?.id;
  return (
    <main className="page sheets">
      <header className="page-head no-print">
        <div>
          <h1>{t('QR sheets', 'QR शीट')}</h1>
          <p>
            <strong>{project.name}</strong>. {t(`${project.anchors.length} A4 sheets. Print them at 100% and fix each where it says.`, `${project.anchors.length} A4 शीट। इन्हें 100% पर छापें और हर शीट बताई गई जगह पर लगाएँ।`)}
          </p>
        </div>
      </header>
      <div className="sheet-actions no-print">
        <button type="button" className="btn big" onClick={() => window.print()}>
          {t('Print the sheets', 'शीट छापें')}
        </button>
        <Link className="btn ghost" to={`/model/${project.id}`}>
          {t('Open the model', 'मॉडल खोलें')}
        </Link>
      </div>
      {local && (
        <div className="no-print">
          <Notice tone="warn">{t('This page is open on this computer’s own address, which a phone cannot reach. Open the app on its public address before printing, or the codes will lead nowhere.', 'यह पेज इसी कंप्यूटर के पते पर खुला है, जहाँ फ़ोन नहीं पहुँच सकता। छापने से पहले ऐप को उसके सार्वजनिक पते पर खोलें, वरना कोड कहीं नहीं ले जाएँगे।')}</Notice>
        </div>
      )}
      <section className="sheet-picker no-print" aria-labelledby="sheet-picker-title">
        <h2 id="sheet-picker-title">{t('Sheets in this project', 'इस प्रोजेक्ट की शीटें')}</h2>
        <ul>
          {project.anchors.map((a) => (
            <li key={a.id} className={a.id === shown ? 'on' : undefined}>
              <button type="button" aria-pressed={a.id === shown} onClick={() => setPicked(a.id)}>
                <span className="pick-id mono">{a.id}</span>
                <span className="pick-text">
                  <span className="pick-label">{a.label}</span>
                  <span className="pick-where">{a.where}</span>
                </span>
                {a.id === shown && <span className="pick-now">{t('Shown below', 'नीचे दिखाई गई')}</span>}
              </button>
              <Link className="pick-open" to={`/a/${project.id}/${a.id}`}>
                {t('Open this sheet’s page', 'इस शीट का पेज खोलें')}
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <div className="no-print sheet-stamp">
        <StampBox>
          <StampRow strip="empty">{t('Not to scale on screen. The printed sheet is exact at 100%.', 'स्क्रीन पर पैमाने के अनुसार नहीं। छपी शीट 100% पर सटीक होती है।')}</StampRow>
        </StampBox>
      </div>
      <div className="sheet-stack">
        {project.anchors.map((a) => {
          const link = anchorLink(location.origin, project.id, a.id);
          const off = a.id !== shown;
          return a.kind === 'desk' ? <DeskSheet key={a.id} project={project} anchor={a} link={link} printed={printed} off={off} /> : <UprightSheet key={a.id} project={project} anchor={a} link={link} printed={printed} off={off} />;
        })}
      </div>
    </main>
  );
}
