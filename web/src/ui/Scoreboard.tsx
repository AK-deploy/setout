import type { ReactNode } from 'react';
import { BOARD_ROWS, buildBoard } from '../../../eval/core/board';
import { cellLines, listedText } from '../../../eval/core/cells';
import { ResultFileSchema, isBoardFile, type ResultFile } from '../../../eval/core/result';
import { SealFileSchema, type SealFile } from '../../../eval/core/seal';
import { BOARD_WORDS } from '../../../eval/core/words';
import { FLOOR_SCALE } from '../../../shared/place/sheet';
import { placeWords } from '../../../shared/place/words';
import { dayMonth } from '../../../shared/records';
import { useT } from '../lib/i18n';
import { Answer, Header, Notice, WidePage, rupees } from './kit';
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

/** The route's page: the result files and the seal as they stood when the page was built. */
export function Scoreboard() {
  const results = readResultModules(RESULT_MODULES);
  const sealed = readSealModules(SEAL_MODULES);
  return <ScoreboardView files={results.files} unreadable={[...results.unreadable, ...sealed.unreadable]} {...(sealed.seal === undefined ? {} : { seal: sealed.seal })} />;
}
