import type { ReactNode } from 'react';
import { BOARD_ROWS, buildBoard } from '../../../eval/core/board';
import { cellLines, listedText } from '../../../eval/core/cells';
import { ResultFileSchema, isBoardFile, type ResultFile } from '../../../eval/core/result';
import { SealFileSchema, type SealFile } from '../../../eval/core/seal';
import { PASS_WORDS_THEN } from '../../../eval/core/builds';
import { VIEW_IDS, type ViewId } from '../../../eval/core/case';
import { repairLead, repairRows, shiftMm, REPAIR_DEFECTS, type RepairCell } from '../../../eval/core/repair';
import { BOARD_WORDS, REPAIR_WORDS } from '../../../eval/core/words';
import { FLOOR_SCALE } from '../../../shared/place/sheet';
import { placeWords } from '../../../shared/place/words';
import { dayMonth } from '../../../shared/records';
import { WORDS, elementName, splitLabel, whereText } from '../../../shared/words';
import { useQuery } from '../lib/router';
import { useT } from '../lib/i18n';
import { getDemo } from '../lib/project';
import { KeyPlan, planGrid, planMarkOf } from './draw';
import { Answer, Header, Notice, WidePage, rupees } from './kit';
import { useStatusText } from './status-words';
import './scoreboard.css';

/** The files of eval/results and the seal are read when the page is built, with no request and no server. */
const RESULT_MODULES = import.meta.glob('../../../eval/results/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;
const SEAL_MODULES = import.meta.glob('../../../eval/seal.json', { eager: true, import: 'default' }) as Record<string, unknown>;

/** The name of a file as the person knows it: the last part of its path. */
function fileName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

/** Each module through the result schema. A file that does not parse is named and not used. */
export function readResultModules(modules: Record<string, unknown>): { files: ResultFile[]; unreadable: string[] } {
  const files: ResultFile[] = [];
  const unreadable: string[] = [];
  for (const [path, value] of Object.entries(modules)) {
    const parsed = ResultFileSchema.safeParse(value);
    if (parsed.success) files.push(parsed.data);
    else unreadable.push(fileName(path));
  }
  return { files, unreadable };
}

/** The seal through its schema, the same way. A seal that does not parse is named and not used. */
export function readSealModules(modules: Record<string, unknown>): { seal?: SealFile; unreadable: string[] } {
  const unreadable: string[] = [];
  let seal: SealFile | undefined;
  for (const [path, value] of Object.entries(modules)) {
    const parsed = SealFileSchema.safeParse(value);
    if (parsed.success) seal = parsed.data;
    else unreadable.push(fileName(path));
  }
  return { ...(seal === undefined ? {} : { seal }), unreadable };
}

export function ScoreboardView(props: { files: readonly ResultFile[]; seal?: SealFile; unreadable?: readonly string[] }) {
  const { files, seal, unreadable = [] } = props;
  const { w, lang } = useT();
  const board = buildBoard(files, seal);

  // The word "Cannot place" is place's: it is read from there and never restated.
  const outcome = placeWords({ status: 'cannot_place', reason: 'no_sheet_in_view' }).outcome;
  if (outcome === undefined) throw new Error('The place words give no outcome for "cannot place".');
  const cannot = outcome[lang];

  const none = (text: string, dash: boolean): ReactNode => (
    <>
      {dash ? <b aria-hidden="true">—</b> : null}
      {text}
    </>
  );

  // A date stands over a column only when a sealed run of that build is on the board: an open run changes nothing on the page.
  const dated = new Set<string>(files.filter(isBoardFile).map((f) => f.build.id));

  const record = board.record;
  let recordLine: string | undefined;
  if (record !== undefined && record.confidences.length > 0) {
    const first = record.confidences[0]!;
    const same = record.confidences.every((c) => c === first);
    const common = { view: record.view, date: dayMonth(record.at.slice(0, 10), lang), k: record.passedWrongly, n: record.planted };
    recordLine = same
      ? w(BOARD_WORDS.recordEach, { ...common, c: first.toFixed(2) })
      : w(BOARD_WORDS.recordAt, { ...common, c: record.confidences.map((c) => c.toFixed(2)).join(', ') });
  }

  return (
    <WidePage
      title={w(BOARD_WORDS.title)}
      className="sb-page"
      mainIn="pic"
      pic={
        <>
          <Header className="sb-hdr" />
          <Answer rest={w(BOARD_WORDS.rest, { scale: FLOOR_SCALE })}>{w(BOARD_WORDS.title)}</Answer>
          <table className="tbl sb-table">
            <colgroup>
              <col className="sb-m" />
              <col />
              <col />
              <col />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">{w(BOARD_WORDS.measure)}</th>
                {board.builds.map((b) => (
                  <th key={b.id} scope="col" data-build={b.id}>
                    {b.id}
                    {b.committedAt === undefined || !dated.has(b.id) ? null : <span className="q">{dayMonth(b.committedAt.slice(0, 10), lang)}</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {board.rows.map((row, i) => (
                <tr key={row.id} data-row={row.id}>
                  <th scope="row">{w(BOARD_WORDS[BOARD_ROWS[i]!.words], { cannot })}</th>
                  {board.builds.map((b) => {
                    const cell = row.cells[b.id];
                    if (cell.kind === 'not_measured') {
                      return (
                        <td key={b.id} className="sb-no" data-build={b.id} data-cell={cell.kind}>
                          {none(w(BOARD_WORDS.notMeasured), true)}
                        </td>
                      );
                    }
                    if (cell.kind === 'could_not_be_asked' || cell.kind === 'not_planned') {
                      return (
                        <td key={b.id} className="sb-no" data-build={b.id} data-cell={cell.kind}>
                          {none(w(cell.kind === 'could_not_be_asked' ? BOARD_WORDS.couldNotBeAsked : BOARD_WORDS.notRun), false)}
                        </td>
                      );
                    }
                    return (
                      <td key={b.id} data-build={b.id} data-cell={cell.kind}>
                        {cellLines(cell, lang, { rupees }).map((line, j) => (
                          <span key={j}>{line}</span>
                        ))}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="sb-under">
            {unreadable.map((name) => (
              <Notice key={name} alert>
                {w(BOARD_WORDS.unreadable, { name })}
              </Notice>
            ))}
            {recordLine === undefined ? null : <p>{recordLine}</p>}
            {board.models.length > 0 ? <p>{w(BOARD_WORDS.model, { model: board.models.join(', ') })}</p> : null}
            <p>{w(BOARD_WORDS.structurePublic)}</p>
            {board.anySealedRun ? <p>{w(BOARD_WORDS.listed, { list: listedText(board.listed, lang) })}</p> : null}
            <p className="sb-loose">{w(BOARD_WORDS.loose)}</p>
            {board.seal === undefined ? null : (
              <p className="sb-seal">
                <span>{w(BOARD_WORDS.sealed, { date: dayMonth(board.seal.sealedAt.slice(0, 10), lang) })}</span>
                <span>{w(BOARD_WORDS.hash, { hash: board.seal.manifestSha256 })}</span>
              </p>
            )}
          </div>
        </>
      }
    >
      {null}
    </WidePage>
  );
}

/** One cell of the repair table: what a build said of one planted defect, or that no file says. */
function RepairCellView(props: { cell: RepairCell; column: 'before' | 'after' }) {
  const { cell, column } = props;
  const { w, lang } = useT();
  const statusText = useStatusText();
  const className = column === 'after' ? 'sb-after' : undefined;
  if (cell.kind === 'not_measured') {
    return (
      <td className={className === undefined ? 'sb-no' : `sb-no ${className}`}>
        <b aria-hidden="true">—</b>
        {w(BOARD_WORDS.notMeasured)}
      </td>
    );
  }
  if (cell.kind === 'not_in_view') return <td className={className === undefined ? 'sb-no' : `sb-no ${className}`}>{w(REPAIR_WORDS.notInView)}</td>;
  const confidence = w(REPAIR_WORDS.confidence, { v: cell.confidence.toFixed(2) });
  if (cell.status === 'as_designed') {
    if (cell.claim === 'presence') return <td className={className}>{w(WORDS.passSeen)}</td>;
    if (column === 'before') {
      const then = PASS_WORDS_THEN.round1;
      if (then === undefined) throw new Error('The Round 1 words for a pass are not known.');
      return (
        <td className={className}>
          <q>{then[lang]}</q>, {confidence}
        </td>
      );
    }
    return (
      <td className={className}>
        {statusText(cell.status)}, {confidence}
      </td>
    );
  }
  return <td className={className}>{statusText(cell.status)}</td>;
}

/** The planted position and size defects of one view: what the Round 1 build said of each and what the final build says. */
export function RepairView(props: { files: readonly ResultFile[]; view: ViewId }) {
  const { files, view } = props;
  const { w, lang } = useT();
  const project = getDemo();
  const anchor = project.anchors.find((a) => a.id === view);
  if (anchor === undefined) throw new Error(`The sample job has no sheet for view ${view}.`);
  const rows = repairRows(files, view);
  const lead = repairLead(rows);
  const grid = planGrid(project);

  return (
    <WidePage
      title={w(REPAIR_WORDS.repairTitle)}
      className="sb-page sb-page--repair"
      mainIn="pic"
      pic={
        <>
          <Header project={project.name} place={anchor.label} className="sb-hdr" />
          <h1 className="sb-lead">
            {lead.passed > 0 ? w(REPAIR_WORDS.lead, { n: lead.passed }) : w(REPAIR_WORDS.repairTitle)}
            {lead.passed > 0 && lead.stopsClaiming ? ` ${w(REPAIR_WORDS.leadRest)}` : null}
          </h1>
          <table className="tbl sb-repair">
            <colgroup>
              <col style={{ width: '36%' }} />
              <col style={{ width: '28%' }} />
              <col style={{ width: '36%' }} />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">{w(REPAIR_WORDS.planted)}</th>
                <th scope="col">{w(REPAIR_WORDS.round1)}</th>
                <th scope="col">{w(REPAIR_WORDS.after)}</th>
              </tr>
            </thead>
            <tbody>
              {REPAIR_DEFECTS.map((defect, i) => {
                const element = project.elements.find((e) => e.id === defect.elementId);
                if (element === undefined) throw new Error(`The sample job has no element ${defect.elementId}.`);
                const sentence = REPAIR_WORDS.defect[defect.id];
                if (sentence === undefined) throw new Error(`The repair words have no sentence for ${defect.id}.`);
                const label = splitLabel(element.label);
                const row = rows[i]!;
                return (
                  <tr key={defect.id} data-defect={defect.id}>
                    <th scope="row">
                      <span className="sb-el">
                        <span>
                          {w(sentence, { mm: shiftMm(defect) ?? '' })}
                          <span className="q">
                            {elementName(element.kind, label.what, lang)}, {whereText(label.where, lang)}
                          </span>
                        </span>
                        <KeyPlan {...grid} mark={planMarkOf(element)} grid={element.grid} size={44} />
                      </span>
                    </th>
                    <RepairCellView cell={row.before} column="before" />
                    <RepairCellView cell={row.after} column="after" />
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="sb-foot">{w(REPAIR_WORDS.foot)}</p>
        </>
      }
    >
      {null}
    </WidePage>
  );
}

/** The route's page: the result files and the seal as they stood when the page was built. With `?show=repair` it is the repair page of one view. */
export function Scoreboard() {
  const query = useQuery();
  const results = readResultModules(RESULT_MODULES);
  if (query.get('show') === 'repair') {
    const asked = query.get('view');
    const view = (VIEW_IDS as readonly string[]).includes(asked ?? '') ? (asked as ViewId) : 'P1';
    return <RepairView files={results.files} view={view} />;
  }
  const sealed = readSealModules(SEAL_MODULES);
  return <ScoreboardView files={results.files} unreadable={[...results.unreadable, ...sealed.unreadable]} {...(sealed.seal === undefined ? {} : { seal: sealed.seal })} />;
}
