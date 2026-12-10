import { useState } from 'react';
import type { Finding } from '../../../../shared/findings';
import { isEquipmentKind, type Project } from '../../../../shared/types';
import { kindCount, WORDS } from '../../../../shared/words';
import { useT } from '../../lib/i18n';
import { Link } from '../../lib/router';
import { FoldRow, Key, Pictogram, Plate, Rows } from '../kit';
import { KeyPlan } from '../draw/KeyPlanView';
import { planGrid, planMarkOf } from '../draw/run';
import { useStatusText } from '../status-words';
import { findingNames, type notAssessedWhy, type ResultView } from './model';
import { plateKind } from './PlateStrip';
import { confirmedStamp, detailsWord, needParts, notAssessedWords, plateName, seenName, seenWords } from './sheet-words';
import './s3.css';

/** The headline of a result: the count as a poster numeral, the rest of the sentence beside it. One h1; its name is the whole sentence. */
export function Count({ n, total }: { n: number; total: number }) {
  const { t } = useT();
  const words = needParts(n, total, t);
  return (
    <h1 className="count" aria-label={words.name}>
      <span className="t-mark" aria-hidden="true">
        {n}
      </span>
      <span className="cw" aria-hidden="true">
        <span className="t-title">{words.of}</span>
        <span className="t-title">{words.need}</span>
      </span>
    </h1>
  );
}

function ElementLinks(props: { items: readonly Finding[]; hrefFor: (n: number) => string }) {
  const { items, hrefFor } = props;
  const { lang } = useT();
  return (
    <ul className="elinks">
      {items.map((f) => {
        const { what, where } = findingNames(f, lang);
        return (
          <li key={f.n}>
            <Link to={hrefFor(f.n)}>
              <span className="t-label">{what}</span>
              {where ? <span className="t-min">{where}</span> : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** What a pass means, in one ruled row: the eye, the number seen built, a plus that opens them by kind. The eye's name says the whole sentence; none is visible. Nothing when no element was seen built. */
export function SeenRow(props: { view: ResultView; hrefFor: (n: number) => string }) {
  const { view, hrefFor } = props;
  const { t, lang } = useT();
  const [open, setOpen] = useState(false);
  if (view.same.length === 0) return null;
  const kinds = view.sameByKind.flatMap((g) => (isEquipmentKind(g.kind) ? [] : [{ kind: g.kind, items: g.items }]));
  return (
    <div className="seenfold">
      <button type="button" className="seenrow" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span className="seen" role="img" aria-label={seenName(t)}>
          <Pictogram name="eye" />
        </span>
        <span className="t-title">
          <span className="fig">{view.same.length}</span> {seenWords(t)}
        </span>
        <Pictogram name={open ? 'minus' : 'plus'} className="end" />
      </button>
      {open ? (
        <Rows className="seen-body">
          {kinds.map((g) => (
            <FoldRow key={g.kind} summary={kindCount(g.kind, g.items.length, lang)}>
              <ElementLinks items={g.items} hrefFor={hrefFor} />
            </FoldRow>
          ))}
        </Rows>
      ) : null}
    </div>
  );
}

/** What was not assessed: how many, why (the server's own count of unanswered calls and the provider's sentences, which are English), the way to check again, and the elements behind a plus. Nothing when every element was assessed. */
export function NotAssessedRow(props: {
  items: readonly Finding[];
  why?: NonNullable<ReturnType<typeof notAssessedWhy>>;
  again: string;
  hrefFor: (n: number) => string;
}) {
  const { items, why, again, hrefFor } = props;
  const { t, w } = useT();
  const [open, setOpen] = useState(false);
  if (items.length === 0) return null;
  return (
    <div className="seenfold na">
      <button type="button" className="seenrow" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span className="t-title">
          <span className="fig">{items.length}</span> {notAssessedWords(t)}
        </span>
        <Pictogram name={open ? 'minus' : 'plus'} className="end" />
      </button>
      {why?.failed !== undefined && why.calls !== undefined ? <p className="why">{w(WORDS.notAssessedCalls, { f: why.failed, c: why.calls })}</p> : null}
      {why?.reasons.map((reason, i) => (
        <p key={i} className="why" lang="en">
          {reason}
        </p>
      ))}
      <Key size="tool" to={again}>
        {w(WORDS.checkAgain)}
      </Key>
      {open ? <ElementLinks items={items} hrefFor={hrefFor} /> : null}
    </div>
  );
}

/** The findings that need a person, worst first, one group for each answer with its count. A row: the plate, the name and place, a small key plan with the element in red (decoration: the row's name says it). A confirmed row carries a tick; a row dismissed as a false alarm has its plate in ink, struck through. */
export function FindingList(props: { view: ResultView; project?: Project; hrefFor: (n: number) => string }) {
  const { view, project, hrefFor } = props;
  const { t, w, lang } = useT();
  const statusText = useStatusText();
  return (
    <>
      {view.groups.flatMap((g) => [
        <h2 className="gh" key={`h-${g.status}`}>
          <span className="t-title">{statusText(g.status)}</span>
          <span className="fig">{g.items.length}</span>
        </h2>,
        <ul className="flist" key={`l-${g.status}`}>
          {g.items.map((f) => {
            const { what, where } = findingNames(f, lang);
            const element = project?.elements.find((e) => e.id === f.elementId);
            const verdict = f.decision?.verdict;
            const said = verdict === 'confirmed' ? confirmedStamp(t) : verdict === 'dismissed' ? w(WORDS.falseAlarm) : undefined;
            const name = plateName(f.n, what, where, statusText(f.status), lang) + (said ? `, ${said}` : '');
            return (
              <li key={f.n}>
                <Link className="frow" to={hrefFor(f.n)} aria-label={name} data-n={f.n} {...(verdict ? { 'data-decided': verdict } : {})}>
                  <Plate n={f.n} kind={verdict === 'dismissed' ? 'ok' : plateKind(f)} {...(verdict === 'dismissed' ? { className: 'is-off' } : {})} />
                  <span className="fn">
                    <span className="t-title">{what}</span>
                    <span className="t-min">{where}</span>
                    {verdict === 'confirmed' ? <Pictogram name="tick" className="fdec" /> : null}
                  </span>
                  {project && element ? <KeyPlan {...planGrid(project)} mark={planMarkOf(element)} grid={element.grid} size={66} decorative /> : null}
                </Link>
              </li>
            );
          })}
        </ul>,
      ])}
    </>
  );
}

/** The way to the Details sheet (the record of the check: model, time, cost, sources), at the end of the page, off the main path. */
export function DetailsRow({ to }: { to: string }) {
  const { t } = useT();
  return (
    <div className="r-end rows">
      <Link className="recrow" to={to}>
        <Pictogram name="doc" />
        <span className="t-title">{detailsWord(t)}</span>
      </Link>
    </div>
  );
}
