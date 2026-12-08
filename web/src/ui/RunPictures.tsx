import { useState } from 'react';
import type { CheckRun } from '../../../shared/api';
import type { Finding } from '../../../shared/findings';
import { useT } from '../lib/i18n';
import { MarkedPicture, NumbersLegend, itemsFromFindings } from './Marker';
import { Figure } from './Provenance';
import { useStoredImage } from './bits';

type Kind = 'photo' | 'design';

/**
 * The two pictures of a check as figures (docs/DESIGN.md 4.11, K20): FIG. 1 the site view, FIG. 2 the drawing from the
 * same spot. Each carries the numbered markers of MarkedPicture, a caption saying what it is (and, for the simulated
 * view, that it is not a photo), the not-to-scale line, and the legend "Numbers match the list below". The marker of
 * the selected finding is shared with the list: pressing either selects the other.
 *
 *   <RunPictures run kinds? active? onActive? />
 *     kinds   which pictures to offer, default both as tabs; a page that shows one figure per picture passes one kind.
 *     all, onAll   the "Show all outlines" switch as a controlled value, for a page that draws both pictures and owns one
 *                  switch for them (the check page). Without them each picture keeps its own.
 *     compact      the check page's pair: no tab row, no switch and no legend lines inside; the page says them once.
 *   The dimension line is drawn on FIG. 1 only, for a selected `shifted` finding that has offsetCm and a direction.
 *   The picture keeps its stored aspect ratio, so the frames land on the element at any width.
 */
interface Props {
  run: CheckRun;
  kinds?: readonly Kind[];
  active?: number | undefined;
  onActive?: (n: number) => void;
  all?: boolean;
  onAll?: (all: boolean) => void;
  compact?: boolean;
}

export function RunPictures({ run, kinds = ['photo', 'design'], active, onActive, all: allProp, onAll, compact = false }: Props) {
  const { t } = useT();
  const [kind, setKind] = useState<Kind>(kinds[0] ?? 'photo');
  const [allOwn, setAllOwn] = useState(false);
  const all = allProp ?? allOwn;
  const setAll = (v: boolean) => (onAll ? onAll(v) : setAllOwn(v));
  const src = useStoredImage(run.images[kind]);
  const virtual = run.source === 'virtual';
  const labels: Record<Kind, string> = { photo: virtual ? t('Site view', 'साइट का दृश्य') : t('Site photo', 'साइट फ़ोटो'), design: t('Drawing from the same spot', 'उसी जगह से ड्रॉइंग') };
  const open = (f: Finding) => f.status !== 'as_designed';
  const shownFindings = run.findings.filter((f) => all || f.n === active || open(f));
  const items = itemsFromFindings(shownFindings, run.marks).map((m) => (kind === 'design' ? { ...m, offsetCm: undefined, direction: undefined } : m));
  const figure = kind === 'photo' ? 1 : 2;

  return (
    <div className="run-pictures">
      {!(compact && kinds.length < 2) && (
        <div className="tabs">
          {/* The tab list holds only tabs: the outlines toggle beside it is not a tab, and a tablist may not contain it. */}
          {kinds.length > 1 && (
            <div className="tab-list" role="tablist" aria-label={t('Pictures of this check', 'इस जाँच की तस्वीरें')}>
              {kinds.map((k) => (
                <button key={k} type="button" role="tab" aria-selected={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>
                  {labels[k]}
                </button>
              ))}
            </div>
          )}
          {!compact && (
            <label className="toggle compact">
              <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
              {t(`Show all ${run.marks.length} outlines`, `सभी ${run.marks.length} रूपरेखाएँ दिखाएँ`)}
            </label>
          )}
        </div>
      )}
      <Figure
        n={figure}
        notToScale={kind === 'design' || virtual}
        caption={
          kind === 'photo'
            ? virtual
              ? `${t('The site view this check was made from.', 'वह साइट का दृश्य जिससे यह जाँच बनी।')} ${t('Simulated view, drawn by code. Not a photo of a real site.', 'कोड से बना नक़ली दृश्य। किसी असली साइट की फ़ोटो नहीं।')}`
              : t('The site photo this check was made from.', 'वह साइट की फ़ोटो जिससे यह जाँच बनी।')
            : t('The drawing from the same spot, each element where the design puts it.', 'उसी जगह से ड्रॉइंग, हर हिस्सा वहाँ जहाँ डिज़ाइन उसे रखता है।')
        }
      >
        {src ? (
          <MarkedPicture ratio={`${run.width} / ${run.height}`} items={items} active={active} onPick={onActive}>
            <img src={src} alt={labels[kind]} />
          </MarkedPicture>
        ) : (
          <div className="picture loading" style={{ aspectRatio: `${run.width} / ${run.height}` }} aria-busy="true">
            <span className="loading-word">{t('Loading', 'लोड हो रहा है')}</span>
          </div>
        )}
      </Figure>
      {!compact && <NumbersLegend />}
      {!compact && <p className="fine">{t('Each outline is where the drawing puts that element. Tap one to see its finding.', 'हर रूपरेखा वह जगह है जहाँ ड्रॉइंग उस हिस्से को रखती है। नतीजा देखने के लिए किसी पर टैप करें।')}</p>}
    </div>
  );
}
