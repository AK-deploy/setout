import type { ReactNode } from 'react';
import { useT } from '../../lib/i18n';
import { Link } from '../../lib/router';
import { Cells, Key, Pictogram, cx, type PictogramName } from '../kit';
import './start.css';

/** A job as a title block: its picture and its name over two thirds, the cell that acts in the third (the children). `lead`: the job the page leads with; `old`: a job under it. With `onPick` the name cell is a link to the start page that makes this job the lead. */
export function JobBlock(props: { pic?: ReactNode; name: string; sub?: string; lead?: boolean; old?: boolean; to?: string; onPick?: () => void; children?: ReactNode }) {
  const { pic, name, sub, lead, old, to, onPick, children } = props;
  const id = (
    <>
      <span className="jobb-pic">{pic}</span>
      <span className="jobb-name">
        <span className="t-title">{name}</span>
        {sub ? <span className="t-min">{sub}</span> : null}
      </span>
    </>
  );
  return (
    <section className={cx('jobb', lead && 'is-lead', old && 'jobb--old')}>
      <div className="jobb-top">
        {to !== undefined ? (
          <Link className="jobb-id" to={to} onClick={onPick ? () => onPick() : undefined}>
            {id}
          </Link>
        ) : (
          <p className="jobb-id">{id}</p>
        )}
        {children}
      </div>
    </section>
  );
}

/** The cell that checks: the camera with 'Check a unit', or (`alone`) the camera alone, named 'Check'; the lead job (`ink`) with no floor sheet keeps the word 'Check'. Inked only for the lead job of a returning phone. */
export function JobGo({ to, ink, alone }: { to: string; ink?: boolean; alone?: boolean }) {
  const { t } = useT();
  return alone && !ink ? (
    <Key kind="paper" className="jobb-go jobb-cam" pictogram="camera" to={to} aria-label={t('Check', 'जाँच करें')} />
  ) : alone ? (
    <Key kind="ink" className="jobb-go" pictogram="camera" to={to}>
      {t('Check', 'जाँचें')}
    </Key>
  ) : (
    <Key kind={ink ? 'ink' : 'paper'} className="jobb-go" pictogram="camera" to={to}>
      {t('Check a unit', 'यूनिट जाँचें')}
    </Key>
  );
}

/** A sheet's mark as a job's picture ('F3', 28 px, lettered). */
export function JobMark({ id }: { id: string }) {
  const { t } = useT();
  return (
    <span className="jobb-mark" role="img" aria-label={t(`Sheet ${id}`, `शीट ${id}`)}>
      {id}
    </span>
  );
}

export type PlaceKey = 'sheets' | 'units' | 'records' | 'checks' | 'model' | 'settings';

const PLACE: Record<PlaceKey, { pictogram: PictogramName; words: readonly [string, string] }> = {
  sheets: { pictogram: 'qrsheet', words: ['QR sheets', 'QR शीट'] },
  units: { pictogram: 'unit', words: ['Units', 'यूनिट'] },
  records: { pictogram: 'record', words: ['Records', 'रिकॉर्ड'] },
  checks: { pictogram: 'checks', words: ['Checks', 'पिछली जाँचें'] },
  model: { pictogram: 'model', words: ['3D model', '3D मॉडल'] },
  settings: { pictogram: 'settings', words: ['Settings', 'सेटिंग'] },
};

/** One ruled row of three places, each cell a title block cell: the pictogram at the top, its word on the lower line. `kind` 'job': a job's own (named 'This job'); 'app': the application's (named 'Places'). A row with fewer than three places keeps its empty cells ruled. */
export function Places({ kind, cells }: { kind: 'job' | 'app'; cells: readonly { key: PlaceKey; to: string }[] }) {
  const { t } = useT();
  return (
    <Cells as="nav" label={kind === 'job' ? t('This job', 'यह जॉब') : t('Places', 'जगहें')} className={cx('s1tbl', `s1tbl--${kind}`, cells.length === 1 && 's1tbl--one')}>
      {cells.map((c) => (
        <Link key={c.key} to={c.to}>
          <Pictogram name={PLACE[c.key].pictogram} />
          <span>{t(...PLACE[c.key].words)}</span>
        </Link>
      ))}
      {cells.length > 1
        ? Array.from({ length: Math.max(0, 3 - cells.length) }, (_, i) => <span key={`e${i}`} aria-hidden="true" />)
        : null}
    </Cells>
  );
}
