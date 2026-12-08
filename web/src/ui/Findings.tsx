import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { CheckRun } from '../../../shared/api';
import { type Box, type Finding, isDeviation, reviewList, reviewOrder } from '../../../shared/findings';
import { ApiFailure, api } from '../lib/api';
import { useT } from '../lib/i18n';
import { IssueDialog } from './IssueDialog';
import { MarkerDisc } from './Marker';
import { Provenance } from './Provenance';
import { NotASurveyRow, StampBox } from './Stamp';
import { SeverityBox, Status } from './Status';
import { Confidence, Notice, offsetText } from './bits';
import { SECOND_LOOK_TEXT, secondLookWords } from './status-words';

/**
 * The findings of one check as ledger rows (docs/DESIGN.md 4.5), the one inverted "For a person" block (4.8) and the
 * two-looks box (K17). The rows are the same on /site, /checks/:id and /live.
 *
 * Contract for the screens that use it:
 *   <Findings run onRun active onActive onlyOpen />
 *     `active` is the selected number, shared with the picture (MarkedPicture). Selecting a row calls `onActive(n)`;
 *     a number selected from outside (a marker, the summary links) opens its row and brings it into view.
 *     Rows keep id="finding-<n>", and `jumpToFinding(n)` scrolls to a row and puts focus on its head.
 *   <HandoffBlock findings onJump />   the one inverted block, also usable on its own.
 *   <TwoLooks look />                  the outlined second-look box.
 *   <FindingRow ... />                 is internal; rows are not meant to be used alone.
 */

const SECOND_LOOK: Record<Finding['secondLook'], [string, string] | undefined> = {
  none: undefined,
  agreed: ['Two looks agree', 'दोनों जाँच सहमत'],
  cleared: ['Settled on the second look', 'दूसरी जाँच में तय हुआ'],
  unsure: SECOND_LOOK_TEXT.notSettled,
  disagreed: SECOND_LOOK_TEXT.disagreed,
  unfinished: SECOND_LOOK_TEXT.notSettled,
  raised: ['Raised on the second look', 'दूसरी जाँच में मिला'],
};

/** The glyphs of the two-looks box: two squares joined, two squares apart, a tick and a plus for the second look. */
const LOOK_GLYPH: Record<Exclude<Finding['secondLook'], 'none'>, ReactNode> = {
  // agree: two squares sharing an edge
  agreed: (
    <>
      <rect x="1.5" y="5" width="9" height="10" />
      <rect x="9.5" y="5" width="9" height="10" />
    </>
  ),
  // disagree: two squares offset, with a gap between them (also the look that did not settle)
  disagreed: (
    <>
      <rect x="1.5" y="2.5" width="8" height="9" />
      <rect x="10.5" y="8.5" width="8" height="9" />
    </>
  ),
  unfinished: (
    <>
      <rect x="1.5" y="2.5" width="8" height="9" />
      <rect x="10.5" y="8.5" width="8" height="9" />
    </>
  ),
  unsure: (
    <>
      <rect x="1.5" y="2.5" width="8" height="9" />
      <rect x="10.5" y="8.5" width="8" height="9" />
    </>
  ),
  // settled: two squares and a tick
  cleared: (
    <>
      <rect x="1.5" y="9" width="7" height="8" />
      <path d="M8 6.5l3.2 3.2 6.3-7" />
    </>
  ),
  // raised: two squares and a plus
  raised: (
    <>
      <rect x="1.5" y="9" width="7" height="8" />
      <path d="M13.5 2.5v10M8.5 7.5h10" />
    </>
  ),
};

/** The second look as an outlined box with a two-square glyph and the existing words. */
export function TwoLooks({ look }: { look: Finding['secondLook'] }) {
  const { t } = useT();
  const words = SECOND_LOOK[look];
  if (look === 'none' || !words) return null;
  return (
    <p className={`looks looks-${look}`}>
      <span className="looks-strip" aria-hidden="true" />
      <svg className="glyph" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="miter" aria-hidden="true" focusable="false">
        {LOOK_GLYPH[look]}
      </svg>
      <span className="looks-word">{t(words[0], words[1])}</span>
    </p>
  );
}

const THIRDS = (v: number) => (v < 1 / 3 ? 0 : v > 2 / 3 ? 2 : 1);
const WHERE: [string, string][][] = [
  [['upper left', 'ऊपर बाईं ओर'], ['top centre', 'ऊपर बीच में'], ['upper right', 'ऊपर दाईं ओर']],
  [['middle left', 'बीच में बाईं ओर'], ['the centre', 'ठीक बीच में'], ['middle right', 'बीच में दाईं ओर']],
  [['lower left', 'नीचे बाईं ओर'], ['bottom centre', 'नीचे बीच में'], ['lower right', 'नीचे दाईं ओर']],
];

/** Where in the picture the element is, in words, from its box. */
function whereWords(box: Box, t: (en: string, hi: string) => string): string {
  const [en, hi] = WHERE[THIRDS((box[1] + box[3]) / 2)]?.[THIRDS((box[0] + box[2]) / 2)] ?? ['', ''];
  return t(`the ${en} of the picture`, `तस्वीर में ${hi}`);
}

/** Bring a row into view and put focus on its head. The summary links and the markers use it. */
export function jumpToFinding(n: number): void {
  const row = document.getElementById(`finding-${n}`);
  if (!row) return;
  row.scrollIntoView({ block: 'start' });
  row.querySelector<HTMLElement>('.finding-head')?.focus({ preventScroll: true });
}

/** How many findings the block lists before "Show the other N". The count in the sentence is always the full count. */
const LISTED = 4;

/**
 * The one inverted block of a screen. It counts the findings that need a person, gives the next step first, and lists
 * every one by its disc number. The wording of each ask stays in its own row, so a fact is stated once in a row.
 */
export function HandoffBlock({ findings, onJump }: { findings: Finding[]; onJump?: (n: number) => void }) {
  const { t } = useT();
  const [all, setAll] = useState(false);
  const waiting = reviewList(findings).filter((f) => !f.decision);
  const first = waiting[0];
  if (!first?.handoff) return null;
  return (
    <section className="handoff-block" aria-label={t('For a person', 'इंसान के लिए')}>
      <h3 className="handoff-title">
        <span className="handoff-mark" aria-hidden="true" />
        <span>{t('For a person:', 'इंसान के लिए:')}</span>
      </h3>
      <p className="handoff-first">{first.handoff.ask}</p>
      {waiting.length > 1 && (
        <>
          <p className="handoff-count">{t(`${waiting.length} findings need a person, most serious first:`, `${waiting.length} नतीजों के लिए किसी इंसान की ज़रूरत है, सबसे गंभीर पहले:`)}</p>
          <ul className="handoff-list">
            {(all ? waiting : waiting.slice(0, LISTED)).map((f) => (
              <li key={f.n}>
                <button
                  type="button"
                  className="handoff-jump"
                  onClick={() => {
                    onJump?.(f.n);
                    jumpToFinding(f.n);
                  }}
                >
                  <span className="mark on-ink" aria-hidden="true">
                    {f.n}
                  </span>
                  <span className="handoff-jump-label">{f.label}</span>
                </button>
              </li>
            ))}
          </ul>
          {waiting.length > LISTED && (
            <button type="button" className="btn ghost-dark" aria-expanded={all} onClick={() => setAll((v) => !v)}>
              {all ? t('Show fewer', 'कम दिखाएँ') : t(`Show the other ${waiting.length - LISTED}`, `बाकी ${waiting.length - LISTED} दिखाएँ`)}
            </button>
          )}
        </>
      )}
    </section>
  );
}

interface Props {
  run: CheckRun;
  onRun: (run: CheckRun) => void;
  active?: number | undefined;
  onActive?: (n: number) => void;
  /** Show only what needs a person: deviations and unsure answers. */
  onlyOpen?: boolean;
}

/** The findings of one check, ordered for review, each with Confirm, Dismiss and Draft issue. */
export function Findings({ run, onRun, active, onActive, onlyOpen = false }: Props) {
  const { t } = useT();
  const [busy, setBusy] = useState<number>();
  const [error, setError] = useState<string>();
  const [issueFor, setIssueFor] = useState<Finding>();
  const [showAll, setShowAll] = useState(!onlyOpen);
  const fromHead = useRef(false);

  const ordered = reviewOrder(run.findings);
  const open = ordered.filter((f) => f.status !== 'as_designed');
  const shown = showAll ? ordered : open;
  const passed = ordered.length - open.length;

  // A number chosen anywhere else (a marker on the picture, a link in the summary) brings its row into view.
  useEffect(() => {
    if (active === undefined) return;
    if (fromHead.current) {
      fromHead.current = false;
      return;
    }
    document.getElementById(`finding-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  // Every row already shows its why and its reference; the head only picks the row, so the picture marks the same element.
  const pick = (n: number) => {
    fromHead.current = active !== n;
    onActive?.(n);
  };

  const decide = async (f: Finding, verdict: 'confirmed' | 'dismissed') => {
    setBusy(f.n);
    setError(undefined);
    try {
      onRun(await api.decide(run.id, f.n, verdict));
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : t('The decision could not be saved.', 'निर्णय सहेजा नहीं जा सका।'));
    } finally {
      setBusy(undefined);
    }
  };

  return (
    <div className="findings">
      {error && <Notice tone="error">{error}</Notice>}
      {shown.length === 0 && <Notice>{t('No difference seen in any numbered element. That is not a sign‑off.', 'किसी भी नंबर वाले हिस्से में कोई अंतर नहीं दिखा। यह मंज़ूरी नहीं है।')}</Notice>}
      <HandoffBlock findings={shown} {...(onActive ? { onJump: onActive } : {})} />
      <ol className="finding-list">
        {shown.map((f) => {
          const offset = offsetText(f, t);
          const actionable = isDeviation(f.status) || f.status === 'cannot_judge';
          const isActive = active === f.n;
          const looks = secondLookWords(f);
          return (
            <li key={f.n} id={`finding-${f.n}`} className={`finding sev-${f.severity}${isActive ? ' active' : ''} status-${f.status}`}>
              <button type="button" className="finding-head" onClick={() => pick(f.n)} aria-current={isActive || undefined}>
                <MarkerDisc n={f.n} active={isActive} />
                <span className="finding-title">{f.label}</span>
              </button>
              <div className="finding-marks">
                <Status kind={f.status} quiet={f.status === 'as_designed'} />
                {f.severity !== 'none' && <SeverityBox severity={f.severity} />}
              </div>
              {offset && <p className="offset">{offset}</p>}
              <Provenance label={t('Look at', 'देखें')}>
                {f.box ? `${whereWords(f.box, t)}, ` : ''}
                {t('element', 'हिस्सा')} <span className="mono">{f.elementId}</span>
              </Provenance>
              {looks && (
                <p className="looks">
                  <span className="looks-word">{t(looks[0], looks[1])}</span>
                </p>
              )}
              {f.status !== 'not_assessed' && (
                <div className="finding-meter">
                  <Confidence value={f.confidence} />
                </div>
              )}
              {f.note && <Provenance label={t('Model saw', 'मॉडल ने देखा')}>{f.note}</Provenance>}
              <div className="finding-more">
                {f.why && <Provenance label={t('Why it matters', 'क्यों मायने रखता है')}>{f.why}</Provenance>}
                {f.reference && <Provenance label={t('See', 'देखें')}>{f.reference}</Provenance>}
              </div>
              {f.handoff && !f.decision && (
                <p className="next-step">
                  <span className="by">{t('For a person:', 'इंसान के लिए:')}</span> {f.handoff.ask}
                </p>
              )}
              {f.decision ? (
                <p className={`decided ${f.decision.verdict}`}>
                  <span className="decided-word">{f.decision.verdict === 'confirmed' ? t('Confirmed in this browser', 'इस ब्राउज़र से पुष्टि हुई') : t('False alarm, off the day report', 'ग़लत चेतावनी, रिपोर्ट से बाहर')}</span>{' '}
                  <span className="mono">{new Date(f.decision.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                </p>
              ) : null}
              {actionable && (
                <div className="actions">
                  <button type="button" className="btn ghost" disabled={busy === f.n || f.decision?.verdict === 'confirmed'} onClick={() => decide(f, 'confirmed')}>
                    {t('Confirm finding', 'पुष्टि करें')}
                  </button>
                  <button type="button" className="btn ghost" disabled={busy === f.n || f.decision?.verdict === 'dismissed'} onClick={() => decide(f, 'dismissed')}>
                    {t('Dismiss as false alarm', 'ग़लत चेतावनी')}
                  </button>
                  <button type="button" className="btn ghost" onClick={() => setIssueFor(f)}>
                    {t('Draft issue', 'इश्यू का मसौदा')}
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {onlyOpen && passed > 0 && (
        <button type="button" className="btn ghost show-matches" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll}>
          {showAll ? t('Hide them', 'इन्हें छिपाएँ') : t(`Show the ${passed} with no difference seen`, `बिना अंतर वाले ${passed} दिखाएँ`)}
        </button>
      )}
      <StampBox className="not-a-survey">
        <NotASurveyRow />
      </StampBox>
      {issueFor && <IssueDialog run={run} finding={issueFor} onClose={() => setIssueFor(undefined)} />}
    </div>
  );
}
