import { type ReactNode, useId, useMemo, useState } from 'react';
import type { CheckRun } from '../../../shared/api';
import { FINDING_STATUSES, type Finding } from '../../../shared/findings';
import { useT } from '../lib/i18n';
import { useSun } from '../lib/sun';
import { ConfidenceMeter } from './ConfidenceMeter';
import { HandoffBlock, TwoLooks } from './Findings';
import { MarkedPicture, MarkerDisc, NumbersLegend, itemsFromFindings } from './Marker';
import { Provenance, Figure } from './Provenance';
import { StatStrip } from './RunSummary';
import { SegmentedControl } from './SegmentedControl';
import { NotASurveyRow, SampleRow, SimulatedPlate, SimulatedRow, StampBox, StandInGeneralRow, StandInResultRow } from './Stamp';
import { EmptyState, ErrorSheet, LoadingSheet } from './States';
import { Status, SeverityBox } from './Status';
import { Disclosure, Panel, Section } from './Surface';
import { Notice } from './bits';

/**
 * The design preview (K39, docs/DESIGN.md section 8). Development only: the route exists when `import.meta.env.DEV` is
 * true and is not in a production build. One page that draws every token, component and state, in English and Hindi
 * (the page's own switch, which is the app's language) and in light and Sun mode (the page's own switch, which is the
 * same switch as the top bar). Axe, the greyscale test and the proof screenshots run against it.
 *
 * The samples are fixtures. Nothing here talks to the server, and nothing here is a real check.
 */

type Say = (en: string, hi: string) => string;

/* ---------- colour tokens ---------- */

/** Token, what it is for (English, Hindi). The values are read from the page, so they follow the mode. */
const COLOUR_TOKENS: [string, string, string][] = [
  ['paper', 'Page ground', 'पेज की ज़मीन'],
  ['paper-2', 'Recessed ground: readouts, disabled, can’t judge', 'दबी हुई ज़मीन: रीडआउट, बंद, तय नहीं'],
  ['card', 'Raised ground for rows, panels, bars', 'पंक्तियों, पैनलों और बार की ऊँची ज़मीन'],
  ['ink', 'Text, rules, section edges', 'लिखावट, रेखाएँ, खंड की किनारियाँ'],
  ['ink-2', 'Secondary text', 'दूसरे दर्जे की लिखावट'],
  ['ink-3', 'Provenance, captions, unsure text', 'स्रोत, कैप्शन, अनिश्चित लिखावट'],
  ['accent', 'The one action: primary fill, active underline, focus ring', 'एक ही कार्रवाई: मुख्य बटन, चालू रेखा, फ़ोकस घेरा'],
  ['accent-press', 'Pressed and hover fill', 'दबा हुआ और होवर भराव'],
  ['accent-soft', 'Highlight ground for a quoted match', 'उद्धृत मिलान की हाइलाइट ज़मीन'],
  ['edge', '2 px edge of every control', 'हर नियंत्रण की 2 px किनारी'],
  ['rule', '1 px divider between rows', 'पंक्तियों के बीच की 1 px रेखा'],
  ['ok-ink', 'Matches the drawing: text and border', 'ड्रॉइंग से मेल: लिखावट और किनारी'],
  ['ok-bg', 'Matches the drawing: tint', 'ड्रॉइंग से मेल: हल्की ज़मीन'],
  ['bad-ink', 'Not built, errors: text, border, danger fill', 'नहीं बना, त्रुटि: लिखावट, किनारी, ख़तरे का भराव'],
  ['bad-bg', 'Not built: tint', 'नहीं बना: हल्की ज़मीन'],
  ['warn-ink', 'Out of position: text and border', 'जगह से हटा: लिखावट और किनारी'],
  ['warn-bg', 'Out of position: tint', 'जगह से हटा: हल्की ज़मीन'],
  ['diff-ink', 'Differs from the drawing: text and border', 'ड्रॉइंग से अलग: लिखावट और किनारी'],
  ['diff-bg', 'Differs from the drawing: tint', 'ड्रॉइंग से अलग: हल्की ज़मीन'],
  ['amber', 'Top edge of the handoff block, focus ring on ink', 'हैंडऑफ़ ब्लॉक का ऊपरी किनारा, स्याही पर फ़ोकस घेरा'],
  ['white', 'Text on ink, marker disc, QR ground', 'स्याही पर लिखावट, मार्कर डिस्क, QR की ज़मीन'],
  ['black', 'Camera ground and print sheet text only', 'सिर्फ़ कैमरे की ज़मीन और छपी शीट की लिखावट'],
];

/** The allowed text and edge pairs of the front matter: foreground, background, minimum ratio. */
const PAIRS: [string, string, number][] = [
  ['ink', 'paper', 7],
  ['ink', 'card', 7],
  ['ink-2', 'paper', 7],
  ['ink-3', 'paper', 7],
  ['ink-3', 'paper-2', 7],
  ['ok-ink', 'ok-bg', 7],
  ['bad-ink', 'bad-bg', 7],
  ['warn-ink', 'warn-bg', 7],
  ['diff-ink', 'diff-bg', 7],
  ['white', 'accent', 6],
  ['white', 'ink', 7],
  ['amber', 'ink', 7],
  ['edge', 'paper', 3],
  ['rule', 'paper', 3],
  ['accent', 'paper', 4.5],
];

/** Colours that are only ever a line or a fill, never text: their sample is a line, so no text sits at 3:1. */
const LINE_ONLY = new Set(['edge', 'rule', 'accent']);

function readToken(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
}

function channel(hex: string, at: number): number {
  const c = parseInt(hex.slice(at, at + 2), 16) / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance of `#rrggbb`. */
function luminance(hex: string): number {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

function ratio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const isHex = (v: string) => /^#[0-9a-f]{6}$/i.test(v);

function Colours({ t, sun }: { t: Say; sun: boolean }) {
  // Re-read when the mode changes: `sun` is in the dependency list for that reason.
  const values = useMemo(() => Object.fromEntries(COLOUR_TOKENS.map(([name]) => [name, readToken(name)])), [sun]);
  const pairs = useMemo(
    () =>
      PAIRS.map(([fg, bg, min]) => {
        const a = readToken(fg);
        const b = readToken(bg);
        const r = isHex(a) && isHex(b) ? ratio(a, b) : undefined;
        return { fg, bg, min, r };
      }),
    [sun],
  );
  return (
    <>
      <div className="dz-table" role="table" aria-label={t('Colour tokens', 'रंग टोकन')}>
        <div className="dz-row dz-head" role="row">
          <span role="columnheader">{t('Swatch', 'नमूना')}</span>
          <span role="columnheader">{t('Token and value', 'टोकन और मान')}</span>
          <span role="columnheader">{t('Use', 'उपयोग')}</span>
        </div>
        {COLOUR_TOKENS.map(([name, en, hi]) => (
          <div className="dz-row" role="row" key={name}>
            <span role="cell">
              <span className="dz-swatch" style={{ background: `var(--${name})` }} />
            </span>
            <span role="cell">
              <span className="mono">--{name}</span>
              <br />
              <span className="mono dz-value">{values[name]}</span>
            </span>
            <span role="cell">{t(en, hi)}</span>
          </div>
        ))}
      </div>
      <h3>{t('Allowed pairs and their contrast', 'अनुमत जोड़ियाँ और उनका कंट्रास्ट')}</h3>
      <ul className="dz-pairs">
        {pairs.map((p) => (
          <li key={`${p.fg}-${p.bg}`} className={p.r !== undefined && p.r < p.min ? 'dz-fail' : undefined}>
            {LINE_ONLY.has(p.fg) ? (
              <span className="dz-sample dz-line" style={{ background: `var(--${p.bg})` }} aria-hidden="true">
                <span style={{ borderTopColor: `var(--${p.fg})` }} />
              </span>
            ) : (
              <span className="dz-sample" style={{ color: `var(--${p.fg})`, background: `var(--${p.bg})` }}>
                Aa 12
              </span>
            )}
            <span className="mono">
              {p.fg} / {p.bg}
            </span>
            <span className="dz-ratio">
              {p.r === undefined ? t('not a plain colour', 'सादा रंग नहीं') : `${p.r.toFixed(2)} : 1`}
              {' '}
              {p.r !== undefined && p.r < p.min ? t(`needs ${p.min}`, `${p.min} चाहिए`) : t(`needs ${p.min}, passes`, `${p.min} चाहिए, पूरा`)}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

/* ---------- fixtures ---------- */

function sampleFindings(t: Say): Finding[] {
  const base = { elementId: 'C-B2-0', kind: 'column' as const, note: '', why: '', reference: '', secondLook: 'none' as const, box: [0.2, 0.2, 0.4, 0.8] as [number, number, number, number] };
  return [
    {
      ...base,
      n: 1,
      elementId: 'C-B2-0',
      label: t('Column B2, ground floor', 'कॉलम B2, ज़मीनी मंज़िल'),
      status: 'missing',
      confidence: 0.91,
      severity: 'high',
      secondLook: 'agreed',
      handoff: { reason: '', ask: t('Confirm Column B2 on site today, then take it to the structural engineer or safety officer.', 'कॉलम B2 को आज साइट पर जाँचें, फिर स्ट्रक्चरल इंजीनियर या सेफ़्टी ऑफ़िसर को दिखाएँ।') },
    },
    {
      ...base,
      n: 2,
      elementId: 'C-C2-0',
      label: t('Column C2, ground floor', 'कॉलम C2, ज़मीनी मंज़िल'),
      status: 'shifted',
      confidence: 0.7,
      severity: 'medium',
      offsetCm: 20,
      direction: 'left',
      box: [0.5, 0.25, 0.68, 0.8],
      secondLook: 'agreed',
      handoff: { reason: '', ask: t('Confirm Column C2 on site before the next trade starts.', 'अगला काम शुरू होने से पहले कॉलम C2 को साइट पर जाँचें।') },
    },
    { ...base, n: 3, elementId: 'C-D2-0', label: t('Column D2, ground floor', 'कॉलम D2, ज़मीनी मंज़िल'), status: 'cannot_judge', confidence: 0.42, severity: 'low', secondLook: 'unsure', box: [0.74, 0.3, 0.9, 0.8] },
    { ...base, n: 4, elementId: 'C-A2-0', label: t('Column A2, ground floor', 'कॉलम A2, ज़मीनी मंज़िल'), status: 'as_designed', confidence: 0.93, severity: 'none', secondLook: 'cleared', box: [0.02, 0.3, 0.14, 0.8] },
  ];
}

function sampleRun(findings: Finding[]): CheckRun {
  return {
    id: 'sample',
    createdAt: '2026-12-08T00:00:00.000Z',
    projectId: 'sample',
    projectName: 'Sample',
    anchorId: 'P1',
    source: 'virtual',
    mode: 'standin',
    model: 'offline-stand-in',
    appVersion: 'dev',
    durationMs: 0,
    usage: { calls: 0, inputTokens: 0, outputTokens: 0 },
    costUsd: 0,
    costInr: 0,
    width: 1200,
    height: 900,
    marks: [],
    findings,
    warnings: [],
    hashes: { photo: '', design: '' },
    images: { photo: '', design: '' },
  };
}

/* ---------- layout helpers ---------- */

function Specimen({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <div className="dz-specimen">
      <h3>{title}</h3>
      {note ? <p className="fine">{note}</p> : null}
      {children}
    </div>
  );
}

/** A row of states, each captioned with its name in mono. */
function States({ items }: { items: [string, ReactNode][] }) {
  return (
    <div className="dz-states">
      {items.map(([name, node]) => (
        <div key={name} className="dz-state">
          <div className="dz-state-body">{node}</div>
          <span className="mono dz-state-name">{name}</span>
        </div>
      ))}
    </div>
  );
}

export function Design() {
  const { t, lang, setLang } = useT();
  const [sun, setSun] = useSun();
  const [spot, setSpot] = useState('P1');
  const [filter, setFilter] = useState('all');
  const [active, setActive] = useState(1);
  const nameId = useId();
  const errId = useId();
  const findings = useMemo(() => sampleFindings(t), [lang]);
  const run = useMemo(() => sampleRun(findings), [findings]);
  const items = useMemo(() => itemsFromFindings(findings), [findings]);

  return (
    <main className="page design" id="design">
      <h1>{t('Design preview', 'डिज़ाइन प्रीव्यू')}</h1>
      <p className="dz-lede">{t('Every token, component and state of the interface on one page. It exists in development only. Use the switches to see it in English, Hindi, light and Sun mode.', 'इंटरफ़ेस का हर टोकन, कंपोनेंट और स्थिति एक पेज पर। यह सिर्फ़ डेवलपमेंट में मौजूद है। अंग्रेज़ी, हिंदी, सामान्य और धूप मोड में देखने के लिए स्विच इस्तेमाल करें।')}</p>

      <div className="dz-controls">
        <SegmentedControl
          label={t('Language', 'भाषा')}
          value={lang}
          onChange={setLang}
          options={[
            { value: 'en', label: 'English' },
            { value: 'hi', label: 'हिंदी', lang: 'hi' },
          ]}
        />
        <SegmentedControl
          label={t('Mode', 'मोड')}
          value={sun ? 'sun' : 'light'}
          onChange={(v) => setSun(v === 'sun')}
          options={[
            { value: 'light', label: t('Light', 'सामान्य') },
            { value: 'sun', label: t('Sun', 'धूप') },
          ]}
        />
      </div>

      <Section title={t('Colour', 'रंग')}>
        <Colours t={t} sun={sun} />
      </Section>

      <Section title={t('Type', 'अक्षर')}>
        <Specimen title={t('Scale', 'पैमाना')}>
          <div className="dz-type">
            <p className="dz-type-h1">{t('Check the build against the drawing', 'निर्माण को ड्रॉइंग से मिलाकर जाँचें')}</p>
            <p className="dz-type-h2">{t('Findings to review', 'देखने लायक नतीजे')}</p>
            <p className="dz-type-h3">{t('Column B2, ground floor', 'कॉलम B2, ज़मीनी मंज़िल')}</p>
            <p>{t('Body, 17 px. The check looks at the photo and the drawing from the same spot and says what differs.', 'मुख्य पाठ, 17 px। जाँच फ़ोटो और उसी जगह के ड्रॉइंग को देखकर बताती है कि क्या अलग है।')}</p>
            <p className="dz-type-claim">{t('Claim line, 19 px: the next step first.', 'दावे की पंक्ति, 19 px: पहले अगला क़दम।')}</p>
            <p className="dz-type-label">{t('Label, 14 px, sentence case', 'लेबल, 14 px, सामान्य वाक्य शैली')}</p>
            <p className="fine">{t('Fine print and captions, 14 px: the floor.', 'बारीक पाठ और कैप्शन, 14 px: यही सबसे छोटा आकार है।')}</p>
            <p>
              <span className="mono">C-B2-0, +20 cm</span>
            </p>
            <p className="dz-readout">
              <span className="dz-num">6</span> <span className="fine">{t('of 9 match the drawing', '9 में से मेल खाते हैं')}</span>
            </p>
          </div>
        </Specimen>
      </Section>

      <Section title={t('Lines, shape and space', 'रेखाएँ, आकार और जगह')}>
        <Specimen title={t('Rule weights', 'रेखा की मोटाई')} note={t('Weight carries meaning: 4 high severity, 3 selected or focused, 2 structure and controls, 1 rows.', 'मोटाई का मतलब होता है: 4 गंभीर, 3 चुना हुआ या फ़ोकस, 2 ढाँचा और नियंत्रण, 1 पंक्तियाँ।')}>
          <div className="dz-weights">
            {[1, 2, 3, 4].map((w) => (
              <div key={w} className="dz-weight">
                <span className="dz-weight-line" style={{ borderTopWidth: w }} />
                <span className="mono">{w} px</span>
              </div>
            ))}
          </div>
        </Specimen>
        <Specimen title={t('Shape', 'आकार')}>
          <div className="dz-shapes">
            <span className="dz-shape r0">r-0</span>
            <span className="dz-shape r4">r-4</span>
            <span className="dz-shape disc">r-disc</span>
          </div>
        </Specimen>
        <Specimen title={t('Hatch', 'हैच')} note={t('The one gradient: what is unsure or not finished.', 'इकलौता ग्रेडिएंट: जो अनिश्चित या अधूरा है।')}>
          <div className="dz-hatch" />
        </Specimen>
        <Specimen title={t('Spacing scale', 'दूरी का पैमाना')}>
          <div className="dz-space">
            {[4, 8, 12, 16, 24, 32, 48].map((s) => (
              <div key={s} className="dz-space-item">
                <span className="dz-space-box" style={{ width: s, height: s }} />
                <span className="mono">{s}</span>
              </div>
            ))}
          </div>
        </Specimen>
        <Specimen title={t('Motion', 'गति')} note={t('Only two durations exist. With reduced motion both are 0 ms.', 'सिर्फ़ दो अवधियाँ हैं। कम गति चुनने पर दोनों 0 ms हो जाती हैं।')}>
          <dl className="dz-motion">
            <dt className="mono">--dur-1</dt>
            <dd>{t('120 ms: colour and press on controls', '120 ms: नियंत्रणों पर रंग और दबाव')}</dd>
            <dt className="mono">--dur-2</dt>
            <dd>{t('200 ms: the dimension line drawing in on selection', '200 ms: चुनने पर माप रेखा का खिंचना')}</dd>
          </dl>
        </Specimen>
      </Section>

      <Section title={t('Buttons', 'बटन')}>
        <States
          items={[
            ['primary', <button key="a" type="button" className="btn">{t('Compare with the design', 'डिज़ाइन से मिलाएँ')}</button>],
            ['primary hover', <button key="b" type="button" className="btn is-hover">{t('Compare with the design', 'डिज़ाइन से मिलाएँ')}</button>],
            ['primary pressed', <button key="c" type="button" className="btn is-pressed">{t('Compare with the design', 'डिज़ाइन से मिलाएँ')}</button>],
            ['primary focus', <button key="d" type="button" className="btn is-focus">{t('Compare with the design', 'डिज़ाइन से मिलाएँ')}</button>],
            ['primary big, 56 px', <button key="e" type="button" className="btn big">{t('Check as-built', 'निर्माण की जाँच करें')}</button>],
            ['secondary', <button key="f" type="button" className="btn ghost">{t('Draft issue', 'इश्यू का मसौदा')}</button>],
            ['secondary hover', <button key="g" type="button" className="btn ghost is-hover">{t('Draft issue', 'इश्यू का मसौदा')}</button>],
            ['secondary pressed', <button key="h" type="button" className="btn ghost is-pressed">{t('Draft issue', 'इश्यू का मसौदा')}</button>],
            ['danger', <button key="i" type="button" className="btn danger">{t('Erase my data', 'मेरा डेटा मिटाएँ')}</button>],
            [
              'disabled',
              <div key="j">
                <button type="button" className="btn" aria-disabled="true" aria-describedby={`${nameId}-why`}>
                  {t('Save and get the QR sheets', 'सहेजें और QR शीट पाएँ')}
                </button>
                <p className="action-reason" id={`${nameId}-why`}>
                  {t('Give the project a name first.', 'पहले प्रोजेक्ट को एक नाम दें।')}
                </p>
              </div>,
            ],
          ]}
        />
        <div className="dz-ink">
          <States
            items={[
              ['on ink', <button key="k" type="button" className="btn ghost-dark">{t('Show fewer', 'कम दिखाएँ')}</button>],
              ['on ink pressed', <button key="l" type="button" className="btn ghost-dark is-pressed">{t('Show fewer', 'कम दिखाएँ')}</button>],
            ]}
          />
        </div>
      </Section>

      <Section title={t('Segmented controls', 'खंडों वाले नियंत्रण')}>
        <Specimen title={t('Spot selector', 'जगह चुनने वाला')}>
          <SegmentedControl
            label={t('Spot', 'जगह')}
            value={spot}
            onChange={setSpot}
            options={['P1', 'P2', 'P3', 'P4'].map((p, i) => ({ value: p, label: <span className="mono">{p}</span>, note: [t('Front', 'सामने'), t('Left corner', 'बायाँ कोना'), t('Rear', 'पीछे'), t('Right corner', 'दायाँ कोना')][i] }))}
          />
        </Specimen>
        <Specimen title={t('Filter with counts', 'गिनती वाला फ़िल्टर')}>
          <SegmentedControl
            label={t('Filter', 'फ़िल्टर')}
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: `${t('All', 'सभी')} 9` },
              { value: 'open', label: `${t('Open', 'खुले')} 3` },
              { value: 'person', label: `${t('For a person', 'इंसान के लिए')} 2` },
              { value: 'done', label: `${t('Done', 'पूरे')} 4` },
            ]}
          />
        </Specimen>
      </Section>

      <Section title={t('Status and severity', 'स्थिति और गंभीरता')}>
        <Specimen title={t('Six statuses, with the word', 'छह स्थितियाँ, शब्द के साथ')}>
          <div className="dz-wrap">
            {FINDING_STATUSES.map((k) => (
              <Status key={k} kind={k} />
            ))}
          </div>
        </Specimen>
        <Specimen title={t('Large', 'बड़ा')}>
          <div className="dz-wrap">
            {FINDING_STATUSES.map((k) => (
              <Status key={k} kind={k} size="lg" />
            ))}
          </div>
        </Specimen>
        <Specimen title={t('Quiet, for a match inside a list', 'शांत, सूची के भीतर मेल के लिए')}>
          <Status kind="as_designed" quiet />
        </Specimen>
        <Specimen title={t('Severity', 'गंभीरता')}>
          <div className="dz-wrap">
            <SeverityBox severity="high" />
            <SeverityBox severity="medium" />
            <SeverityBox severity="low" />
          </div>
        </Specimen>
        <Specimen title={t('The two looks', 'दो जाँचें')}>
          <div className="dz-stack">
            <TwoLooks look="agreed" />
            <TwoLooks look="unsure" />
            <TwoLooks look="cleared" />
            <TwoLooks look="raised" />
          </div>
        </Specimen>
      </Section>

      <Section title={t('Honesty labels', 'ईमानदारी वाले लेबल')}>
        <Specimen title={t('One box, one ruled row each', 'एक डिब्बा, हर लेबल की अपनी पंक्ति')}>
          <StampBox>
            <SimulatedRow />
            <StandInResultRow />
            <NotASurveyRow />
          </StampBox>
        </Specimen>
        <Specimen title={t('General stand-in line, and a sample tag', 'सामान्य स्टैंड-इन पंक्ति, और नमूना टैग')}>
          <StampBox>
            <StandInGeneralRow />
            <SampleRow />
          </StampBox>
        </Specimen>
        <Specimen title={t('Plate over a picture', 'तस्वीर पर लगी पट्टी')}>
          <div className="dz-picture-plate">
            <SimulatedPlate />
          </div>
        </Specimen>
      </Section>

      <Section title={t('Confidence meter', 'भरोसे का मीटर')}>
        <div className="dz-stack">
          {[0.91, 0.7, 0.42, 0].map((v) => (
            <ConfidenceMeter key={v} value={v} />
          ))}
        </div>
      </Section>

      <Section title={t('Findings, handoff and the numbers', 'नतीजे, हैंडऑफ़ और संख्याएँ')}>
        <Specimen title={t('Numbered marker and the picture it sits on', 'क्रमांकित मार्कर और जिस तस्वीर पर वह है')}>
          <div className="dz-wrap">
            <MarkerDisc n={1} />
            <MarkerDisc n={2} active />
          </div>
          <Figure n={1} caption={t('A placeholder picture with its markers.', 'मार्करों के साथ एक ख़ाली तस्वीर।')} notToScale>
            <MarkedPicture ratio="4 / 3" items={items} active={active} onPick={setActive}>
              <div className="dz-blank-picture" />
            </MarkedPicture>
          </Figure>
          <NumbersLegend />
        </Specimen>
        <Specimen title={t('Handoff block, the one inverted block', 'हैंडऑफ़ ब्लॉक, इकलौता उलटा ब्लॉक')}>
          <HandoffBlock findings={findings} />
        </Specimen>
        <Specimen title={t('Stat strip', 'आँकड़ों की पट्टी')}>
          <StatStrip run={run} />
        </Specimen>
        <Specimen title={t('Provenance line', 'स्रोत की पंक्ति')}>
          <Provenance label={t('look at', 'यहाँ देखें')} value="C-B2-0" />
          <Provenance>{t('model-reported, not a measurement', 'मॉडल का बताया हुआ, नाप नहीं')}</Provenance>
        </Specimen>
      </Section>

      <Section title={t('Forms', 'फ़ॉर्म')}>
        <div className="dz-form">
          <label className="field">
            <span>{t('Project name', 'प्रोजेक्ट का नाम')}</span>
            <input type="text" placeholder={t('Sai Heights, Wing B', 'साई हाइट्स, विंग B')} autoComplete="off" />
          </label>
          <div className="field-wrap">
            <label className="field">
              <span>{t('Place', 'जगह')}</span>
              <input type="text" aria-invalid="true" aria-describedby={errId} defaultValue="" />
            </label>
            <p className="np-error" id={errId}>
              <strong>{t('Fix this:', 'यह ठीक करें:')}</strong> {t('Give the place a name.', 'जगह को एक नाम दें।')}
            </p>
          </div>
          <label className="field">
            <span>{t('Floor', 'मंज़िल')}</span>
            <select defaultValue="all">
              <option value="all">{t('All floors', 'सभी मंज़िलें')}</option>
              <option value="0">{t('Ground floor', 'ज़मीनी मंज़िल')}</option>
            </select>
          </label>
          <label className="field">
            <span>{t('Not editable', 'बदला नहीं जा सकता')}</span>
            <input type="text" disabled defaultValue="C-B2-0" />
          </label>
        </div>
      </Section>

      <Section title={t('Notices', 'सूचनाएँ')}>
        <Notice tone="info">{t('Anyone with a sheet’s link can open the model.', 'शीट का लिंक जिसके पास है वह मॉडल खोल सकता है।')}</Notice>
        <Notice tone="warn">{t('This value could not be read clearly.', 'यह मान साफ़ पढ़ा नहीं जा सका।')}</Notice>
        <Notice tone="error">{t('The project could not be saved.', 'प्रोजेक्ट सहेजा नहीं जा सका।')}</Notice>
        <Notice tone="ok">{t('Saved. It is listed under Checks.', 'सहेजा गया। यह “जाँचें” में दिखेगा।')}</Notice>
      </Section>

      <Section title={t('Loading, empty and error', 'लोड होना, ख़ाली और त्रुटि')}>
        <Specimen title={t('Loading: ruled rows, no spinner', 'लोड होना: रेखाओं वाली पंक्तियाँ, घूमता चक्र नहीं')}>
          <LoadingSheet />
        </Specimen>
        <Specimen title={t('Empty: how to fill it', 'ख़ाली: इसे कैसे भरें')}>
          <EmptyState
            title={t('No checks yet', 'अभी कोई जाँच नहीं')}
            how={t('Open the virtual site and press Check as-built. The result is listed here.', 'नक़ली साइट खोलें और निर्माण की जाँच करें दबाएँ। नतीजा यहाँ सूचीबद्ध होगा।')}
            action={<span className="btn big">{t('Open the virtual site', 'नक़ली साइट खोलें')}</span>}
            note={t('A check compares one picture with the drawing from the same spot.', 'जाँच एक तस्वीर को उसी जगह के ड्रॉइंग से मिलाती है।')}
          />
        </Specimen>
        <Specimen title={t('Error: what failed and what to do', 'त्रुटि: क्या बिगड़ा और क्या करें')}>
          <ErrorSheet what={t('The checks could not be loaded.', 'जाँचें लोड नहीं हो सकीं।')} fix={t('Check your connection and try again.', 'अपना कनेक्शन देखें और फिर कोशिश करें।')} onRetry={() => undefined} />
        </Specimen>
      </Section>

      <Section title={t('Sections and disclosures', 'खंड और खुलने वाली पंक्तियाँ')}>
        <Panel>
          <p className="dz-panel">{t('A panel: a 2 px ink edge and square corners.', 'पैनल: 2 px की स्याही वाली किनारी और चौकोर कोने।')}</p>
        </Panel>
        <Disclosure title={t('Open by default: honesty text', 'पहले से खुला: ईमानदारी वाला पाठ')}>
          <p>{t('Honesty text is open by default.', 'ईमानदारी वाला पाठ पहले से खुला रहता है।')}</p>
        </Disclosure>
        <Disclosure title={t('Closed by default: technical detail', 'पहले से बंद: तकनीकी ब्योरा')} defaultOpen={false}>
          <p>{t('Long technical detail is closed.', 'लंबा तकनीकी ब्योरा बंद रहता है।')}</p>
        </Disclosure>
      </Section>
    </main>
  );
}
