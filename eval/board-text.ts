// The scoreboard as text for a terminal or the README (measurement.md section 4): `npx tsx eval/board-text.ts [--markdown]`.
// The table is worked out from the files in eval/results each time and printed whole, so that the README's table is pasted
// and never typed. Every sentence is a pair of BOARD_WORDS; every figure comes from a result file.
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { dayMonth } from '../shared/records.js';
import { FLOOR_SCALE } from '../shared/place/sheet.js';
import { placeWords } from '../shared/place/words.js';
import { say, type Lang } from '../shared/words.js';
import { BOARD_ROWS, buildBoard, type Board, type Cell } from './core/board.js';
import { cellLines, listedText } from './core/cells.js';
import { SealFileSchema, type SealFile } from './core/seal.js';
import { BOARD_WORDS } from './core/words.js';
import { loadAllResults } from './io/results.js';
import { SEAL_FILE } from './io/seal.js';

const LANG: Lang = 'en';

/** The product's own rupee format (web/src/ui/kit/format.ts) is not imported here: eval does not read the web kit. */
function rupees(value: number): string {
  return `₹${value < 10 ? value.toFixed(2) : Math.round(value).toLocaleString('en-IN')}`;
}

function cellText(cell: Cell): string[] {
  switch (cell.kind) {
    case 'not_measured':
      return [say(BOARD_WORDS.notMeasured, LANG)];
    case 'could_not_be_asked':
      return [say(BOARD_WORDS.couldNotBeAsked, LANG)];
    case 'not_planned':
      return [say(BOARD_WORDS.notRun, LANG)];
    default:
      return cellLines(cell, LANG, { rupees });
  }
}

function cannotWord(): string {
  const outcome = placeWords({ status: 'cannot_place', reason: 'no_sheet_in_view' }).outcome;
  if (outcome === undefined) throw new Error('The place words give no outcome for "cannot place".');
  return outcome[LANG];
}

/** The lines under the table, in the page's order. */
function underLines(board: Board): string[] {
  const lines: string[] = [];
  const rec = board.record;
  if (rec !== undefined && rec.confidences.length > 0) {
    const date = dayMonth(rec.at.slice(0, 10), LANG);
    const first = rec.confidences[0]!;
    const same = rec.confidences.every((c) => c === first);
    lines.push(
      same
        ? say(BOARD_WORDS.recordEach, LANG, { view: rec.view, date, k: rec.passedWrongly, n: rec.planted, c: first.toFixed(2) })
        : say(BOARD_WORDS.recordAt, LANG, { view: rec.view, date, k: rec.passedWrongly, n: rec.planted, c: rec.confidences.map((c) => c.toFixed(2)).join(', ') }),
    );
  }
  if (board.models.length > 0) lines.push(say(BOARD_WORDS.model, LANG, { model: board.models.join(', ') }));
  lines.push(say(BOARD_WORDS.structurePublic, LANG));
  if (board.anySealedRun) lines.push(say(BOARD_WORDS.listed, LANG, { list: listedText(board.listed, LANG) }));
  lines.push(say(BOARD_WORDS.loose, LANG));
  if (board.seal !== undefined) {
    lines.push(say(BOARD_WORDS.sealed, LANG, { date: dayMonth(board.seal.sealedAt.slice(0, 10), LANG) }));
    lines.push(say(BOARD_WORDS.hash, LANG, { hash: board.seal.manifestSha256 }));
  }
  return lines;
}

/** The board in English: the title and its sentence, the table, then the lines under the table. */
export function boardText(board: Board, form: 'text' | 'markdown'): string {
  const cannot = cannotWord();
  const heads = board.builds.map((b) => {
    const date = b.committedAt === undefined ? '' : ` (${dayMonth(b.committedAt.slice(0, 10), LANG)})`;
    return `${form === 'markdown' ? `\`${b.id}\`` : b.id}${date}`;
  });
  const names = BOARD_ROWS.map((r) => say(BOARD_WORDS[r.words], LANG, { cannot }));
  const out: string[] = [];
  const title = say(BOARD_WORDS.title, LANG);
  const rest = say(BOARD_WORDS.rest, LANG, { scale: FLOOR_SCALE });
  if (form === 'markdown') {
    out.push(`**${title} ${rest}**`, '');
    out.push(`| ${say(BOARD_WORDS.measure, LANG)} | ${heads.join(' | ')} |`);
    out.push(`|---|${heads.map(() => '---|').join('')}`);
    board.rows.forEach((row, i) => {
      const cells = board.builds.map((b) => cellText(row.cells[b.id]).join('; '));
      out.push(`| ${names[i]} | ${cells.join(' | ')} |`);
    });
    out.push('', ...underLines(board).flatMap((l) => [`- ${l}`]));
  } else {
    out.push(title, rest, '');
    board.rows.forEach((row, i) => {
      out.push(names[i]!);
      board.builds.forEach((b, j) => {
        const [first, ...more] = cellText(row.cells[b.id]);
        out.push(`  ${heads[j]}: ${first}`);
        for (const line of more) out.push(`    ${line}`);
      });
    });
    out.push('', ...underLines(board));
  }
  return `${out.join('\n')}\n`;
}

async function readSeal(): Promise<SealFile | undefined> {
  let text: string;
  try {
    text = await readFile(SEAL_FILE, 'utf8');
  } catch (error) {
    if (typeof error === 'object' && error !== null && (error as { code?: string }).code === 'ENOENT') return undefined;
    throw new Error(`${SEAL_FILE} could not be read: ${error instanceof Error ? error.message : String(error)}`);
  }
  const parsed = SealFileSchema.safeParse(JSON.parse(text));
  if (!parsed.success) throw new Error(`${SEAL_FILE} is not a seal file: ${parsed.error.issues[0]?.message ?? 'it does not fit'}.`);
  return parsed.data;
}

async function main(): Promise<void> {
  const markdown = process.argv.includes('--markdown');
  const board = buildBoard(await loadAllResults(), await readSeal());
  process.stdout.write(boardText(board, markdown ? 'markdown' : 'text'));
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  });
}
